import { GoogleGenAI, Type } from '@google/genai';
import { z } from 'zod';
import { prisma } from '../utils/prisma.js';
import { env } from '../utils/env.js';
import { isFeatureEnabled } from './featureFlagService.js';
import { tooManyRequests } from '../utils/errors.js';

const DAMAGE_CATEGORY_ENUM = [
  'POTHOLE',
  'ROAD_CRACK',
  'BROKEN_STREETLIGHT',
  'BROKEN_FOOTPATH',
  'WATER_LEAKAGE',
  'BLOCKED_DRAINAGE',
  'GARBAGE',
  'TRAFFIC_SIGNAL',
  'PUBLIC_PROPERTY',
  'STRUCTURAL_DETERIORATION',
  'OTHER',
];

const SEVERITY_ENUM = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'];

export const damageDetectionOutputSchema = z.object({
  category: z.enum(DAMAGE_CATEGORY_ENUM),
  visibleCharacteristics: z.array(z.string().max(160)).min(1).max(6),
  severity: z.enum(SEVERITY_ENUM),
  confidence: z.number().min(0).max(1),
  recommendedPriority: z.enum(SEVERITY_ENUM),
  suggestedDepartment: z.string().min(2).max(120),
  suggestedTitle: z.string().min(5).max(160),
  description: z.string().min(10).max(1200),
  riskAssessment: z.string().min(5).max(600),
  recommendedAction: z.string().min(5).max(400),
  humanReviewRequired: z.boolean().optional(),
});

export const repairVerificationOutputSchema = z.object({
  visibleChangeSummary: z.string().min(10).max(1000),
  repairCompletenessScore: z.number().min(0).max(1),
  verificationStatus: z.enum(['LIKELY_RESOLVED', 'NEEDS_INSPECTION', 'INCOMPLETE', 'INSUFFICIENT_EVIDENCE']),
  flags: z.array(
    z.enum([
      'UNCLEAR_PHOTO',
      'INCOMPLETE_REPAIR',
      'MISMATCHED_LOCATION_OR_SUBJECT',
      'INSUFFICIENT_VISUAL_EVIDENCE',
    ])
  ),
  recommendedAction: z.string().min(5).max(400),
});

let customAiClientFactory = null;
export function setAiClientFactoryForTest(factory) {
  customAiClientFactory = factory;
}

function getAiClient() {
  if (customAiClientFactory) {
    return customAiClientFactory();
  }
  if (!env.GEMINI_API_KEY) {
    return null;
  }
  return new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
}

export function sanitizePromptInput(text = '', maxLength = 2000) {
  return String(text || '')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[REDACTED_EMAIL]')
    .replace(/\b(?:\+?\d[\d\s-]{7,15}\d)\b/g, '[REDACTED_PHONE]')
    .replace(/ignore\s+(?:all\s+)?previous\s+instructions/gi, '[FILTERED]')
    .replace(/system\s*prompt|developer\s*message|execute\s+sql|drop\s+table/gi, '[FILTERED]')
    .trim()
    .slice(0, maxLength);
}

async function checkAndLogUsage({ userId, feature, model, status, inputTokens = null, outputTokens = null, latencyMs = null, errorCode = null }) {
  try {
    await prisma.aIUsageLog.create({
      data: {
        userId: userId || null,
        feature,
        model,
        status,
        inputTokens,
        outputTokens,
        latencyMs,
        errorCode,
      },
    });
  } catch {
    // Non-fatal logging guard
  }
}

async function enforceUserAiQuota(userId) {
  if (!userId) return;
  const startOfDay = new Date();
  startOfDay.setUTCHours(0, 0, 0, 0);
  const countToday = await prisma.aIUsageLog.count({
    where: {
      userId,
      createdAt: { gte: startOfDay },
      status: { in: ['SUCCESS', 'FALLBACK'] },
    },
  });
  if (countToday >= env.AI_DAILY_USER_LIMIT) {
    await checkAndLogUsage({
      userId,
      feature: 'quota_check',
      model: env.GEMINI_MODEL,
      status: 'RATE_LIMITED',
      errorCode: 'DAILY_AI_QUOTA_EXCEEDED',
    });
    throw tooManyRequests('Daily AI usage limit reached for your account. Core features remain fully available.', 'AI_QUOTA_EXCEEDED');
  }
}

const CATEGORY_TO_DEPT = {
  POTHOLE: 'Road Maintenance Department',
  ROAD_CRACK: 'Road Maintenance Department',
  BROKEN_FOOTPATH: 'Road Maintenance Department',
  BROKEN_STREETLIGHT: 'Electricity Department',
  TRAFFIC_SIGNAL: 'Electricity Department',
  WATER_LEAKAGE: 'Water Supply Department',
  BLOCKED_DRAINAGE: 'Public Works Department',
  GARBAGE: 'Sanitation Department',
  PUBLIC_PROPERTY: 'Municipal Infrastructure Department',
  STRUCTURAL_DETERIORATION: 'Public Works Department',
  OTHER: 'Municipal Infrastructure Department',
};

function buildDamageFallback({ categoryHint = '', notes = '' }) {
  const combined = `${categoryHint} ${notes}`.toLowerCase();
  let category = 'OTHER';
  if (combined.includes('pothole')) category = 'POTHOLE';
  else if (combined.includes('crack') || combined.includes('road')) category = 'ROAD_CRACK';
  else if (combined.includes('light') || combined.includes('lamp')) category = 'BROKEN_STREETLIGHT';
  else if (combined.includes('footpath') || combined.includes('sidewalk')) category = 'BROKEN_FOOTPATH';
  else if (combined.includes('water') || combined.includes('pipe') || combined.includes('leak')) category = 'WATER_LEAKAGE';
  else if (combined.includes('drain') || combined.includes('clog') || combined.includes('flood')) category = 'BLOCKED_DRAINAGE';
  else if (combined.includes('garbage') || combined.includes('waste') || combined.includes('trash')) category = 'GARBAGE';
  else if (combined.includes('signal') || combined.includes('traffic')) category = 'TRAFFIC_SIGNAL';
  else if (combined.includes('structur') || combined.includes('bridge') || combined.includes('sewer')) category = 'STRUCTURAL_DETERIORATION';
  else if (combined.includes('bench') || combined.includes('park') || combined.includes('public')) category = 'PUBLIC_PROPERTY';

  const isCritical = category === 'TRAFFIC_SIGNAL' || category === 'STRUCTURAL_DETERIORATION';
  const severity = isCritical ? 'HIGH' : category === 'OTHER' ? 'MEDIUM' : 'HIGH';

  return {
    category,
    visibleCharacteristics: [
      'Photographic evidence uploaded for municipal review',
      category === 'OTHER' ? 'General surface or fixture defect' : `Suspected ${category.toLowerCase().replace(/_/g, ' ')} condition`,
    ],
    severity,
    confidence: 0.55,
    recommendedPriority: severity,
    suggestedDepartment: CATEGORY_TO_DEPT[category] || 'Municipal Infrastructure Department',
    suggestedTitle: `Reported ${category.toLowerCase().replace(/_/g, ' ')} requiring inspection`,
    description: notes
      ? `Preliminary assessment based on citizen notes: ${sanitizePromptInput(notes, 300)}`
      : 'Infrastructure issue captured via citizen photograph awaiting field verification.',
    riskAssessment: 'Potential pedestrian or commuter safety risk until verified on site.',
    recommendedAction: 'Schedule municipal field inspection and confirm exact scope.',
    humanReviewRequired: true,
    aiPowered: false,
    fallbackReason: env.GEMINI_API_KEY ? 'AI temporarily unavailable' : 'Gemini API key not configured; structured triage fallback applied',
    disclaimer:
      'AI assessment is advisory only. Citizens may edit all fields before submission, and authorized human reviewers must certify safety and authorize repairs.',
  };
}

export async function analyzeInfrastructureDamage({
  imageBuffer,
  mimeType,
  categoryHint = '',
  notes = '',
  userId = null,
}) {
  const enabled = await isFeatureEnabled('feature_ai_damage_detection');
  await enforceUserAiQuota(userId);
  const start = Date.now();
  const model = env.GEMINI_MODEL;

  const client = enabled ? getAiClient() : null;
  if (!client) {
    const fallback = buildDamageFallback({ categoryHint, notes });
    await checkAndLogUsage({
      userId,
      feature: 'damage_detection',
      model: 'fallback-heuristic',
      status: 'FALLBACK',
      latencyMs: Date.now() - start,
      errorCode: enabled ? 'GEMINI_UNCONFIGURED' : 'FEATURE_DISABLED',
    });
    return fallback;
  }

  try {
    const safeHint = sanitizePromptInput(categoryHint, 120);
    const safeNotes = sanitizePromptInput(notes, 600);

    const response = await client.models.generateContent({
      model,
      contents: [
        {
          role: 'user',
          parts: [
            {
              inlineData: {
                mimeType,
                data: imageBuffer.toString('base64'),
              },
            },
            {
              text: `Inspect this civic infrastructure photograph carefully. Optional citizen category hint: "${safeHint}". Optional citizen notes: "${safeNotes}". Return strictly structured JSON classifying the visible infrastructure damage, severity, risk, suggested title, concise neutral description, recommended department from [Road Maintenance Department, Electricity Department, Water Supply Department, Sanitation Department, Public Works Department, Municipal Infrastructure Department], and recommended inspection/repair action. Do NOT certify structural safety or fabricate unseen hazards.`,
            },
          ],
        },
      ],
      config: {
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            category: { type: Type.STRING, enum: DAMAGE_CATEGORY_ENUM },
            visibleCharacteristics: { type: Type.ARRAY, items: { type: Type.STRING } },
            severity: { type: Type.STRING, enum: SEVERITY_ENUM },
            confidence: { type: Type.NUMBER },
            recommendedPriority: { type: Type.STRING, enum: SEVERITY_ENUM },
            suggestedDepartment: { type: Type.STRING },
            suggestedTitle: { type: Type.STRING },
            description: { type: Type.STRING },
            riskAssessment: { type: Type.STRING },
            recommendedAction: { type: Type.STRING },
            humanReviewRequired: { type: Type.BOOLEAN },
          },
          required: [
            'category',
            'visibleCharacteristics',
            'severity',
            'confidence',
            'recommendedPriority',
            'suggestedDepartment',
            'suggestedTitle',
            'description',
            'riskAssessment',
            'recommendedAction',
          ],
        },
      },
    });

    const rawText = typeof response.text === 'string' ? response.text : response?.candidates?.[0]?.content?.parts?.[0]?.text;
    const parsedJson = JSON.parse(rawText || '{}');
    const validated = damageDetectionOutputSchema.parse(parsedJson);

    const requiresHumanReview =
      validated.humanReviewRequired ||
      validated.severity === 'CRITICAL' ||
      validated.severity === 'HIGH' ||
      validated.category === 'STRUCTURAL_DETERIORATION' ||
      validated.category === 'TRAFFIC_SIGNAL';

    await checkAndLogUsage({
      userId,
      feature: 'damage_detection',
      model,
      status: 'SUCCESS',
      inputTokens: response?.usageMetadata?.promptTokenCount || null,
      outputTokens: response?.usageMetadata?.candidatesTokenCount || null,
      latencyMs: Date.now() - start,
    });

    return {
      ...validated,
      humanReviewRequired: requiresHumanReview,
      aiPowered: true,
      model,
      disclaimer:
        'AI suggestions are decision-support estimates only. Critical safety classifications require human inspection and never independently certify safety.',
    };
  } catch (err) {
    await checkAndLogUsage({
      userId,
      feature: 'damage_detection',
      model,
      status: 'FALLBACK',
      latencyMs: Date.now() - start,
      errorCode: String(err?.code || err?.name || 'GEMINI_ERROR').slice(0, 75),
    });
    return buildDamageFallback({ categoryHint, notes });
  }
}

export async function verifyRepairBeforeAfter({
  beforeImages = [],
  progressImages = [],
  afterImages = [],
  complaintTitle = '',
  categoryName = '',
  userId = null,
}) {
  await enforceUserAiQuota(userId);
  const start = Date.now();
  const model = env.GEMINI_MODEL;
  const enabled = await isFeatureEnabled('feature_ai_damage_detection');
  const client = enabled ? getAiClient() : null;

  if (afterImages.length === 0 || beforeImages.length === 0) {
    const insufficient = {
      visibleChangeSummary:
        afterImages.length === 0
          ? 'No final repair photographs have been uploaded yet to compare against initial damage evidence.'
          : 'No original complaint photographs exist to compare against final repair photographs.',
      repairCompletenessScore: 0.25,
      verificationStatus: 'INSUFFICIENT_EVIDENCE',
      flags: ['INSUFFICIENT_VISUAL_EVIDENCE'],
      recommendedAction: 'Upload clear before-and-after photographs from the same angle before quality approval.',
      humanVerificationRequired: true,
      aiPowered: false,
      disclaimer: 'Automated comparison is an advisory aid and never replaces certified engineering inspection.',
    };
    await checkAndLogUsage({
      userId,
      feature: 'repair_verification',
      model: 'evidence-check',
      status: 'FALLBACK',
      latencyMs: Date.now() - start,
      errorCode: 'INSUFFICIENT_IMAGES',
    });
    return insufficient;
  }

  if (!client) {
    const heuristic = {
      visibleChangeSummary: `Collected ${beforeImages.length} original evidence photo(s), ${progressImages.length} progress photo(s), and ${afterImages.length} completion photo(s) for "${sanitizePromptInput(complaintTitle, 120)}". Ready for supervisor visual inspection.`,
      repairCompletenessScore: 0.72,
      verificationStatus: 'NEEDS_INSPECTION',
      flags: [],
      recommendedAction: 'Supervisor should visually confirm surface integrity and site cleanup before closing.',
      humanVerificationRequired: true,
      aiPowered: false,
      disclaimer: 'Advisory verification summary generated without Gemini API key; human sign-off is mandatory.',
    };
    await checkAndLogUsage({
      userId,
      feature: 'repair_verification',
      model: 'fallback-heuristic',
      status: 'FALLBACK',
      latencyMs: Date.now() - start,
      errorCode: 'GEMINI_UNCONFIGURED',
    });
    return heuristic;
  }

  try {
    const parts = [
      {
        text: `Compare the BEFORE damage photographs and AFTER repair photographs for municipal issue "${sanitizePromptInput(complaintTitle, 140)}" (Category: ${sanitizePromptInput(categoryName, 80)}). Check for visible completion, unclear images, mismatched location/subject, or incomplete repair. Never certify engineering safety.`,
      },
    ];

    for (const img of beforeImages.slice(0, 2)) {
      parts.push({ text: 'BEFORE REPAIR PHOTO:' });
      parts.push({ inlineData: { mimeType: img.mimeType, data: img.buffer.toString('base64') } });
    }
    for (const img of progressImages.slice(0, 1)) {
      parts.push({ text: 'IN-PROGRESS REPAIR PHOTO:' });
      parts.push({ inlineData: { mimeType: img.mimeType, data: img.buffer.toString('base64') } });
    }
    for (const img of afterImages.slice(0, 2)) {
      parts.push({ text: 'AFTER REPAIR PHOTO:' });
      parts.push({ inlineData: { mimeType: img.mimeType, data: img.buffer.toString('base64') } });
    }

    const response = await client.models.generateContent({
      model,
      contents: [{ role: 'user', parts }],
      config: {
        temperature: 0.2,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            visibleChangeSummary: { type: Type.STRING },
            repairCompletenessScore: { type: Type.NUMBER },
            verificationStatus: {
              type: Type.STRING,
              enum: ['LIKELY_RESOLVED', 'NEEDS_INSPECTION', 'INCOMPLETE', 'INSUFFICIENT_EVIDENCE'],
            },
            flags: {
              type: Type.ARRAY,
              items: {
                type: Type.STRING,
                enum: [
                  'UNCLEAR_PHOTO',
                  'INCOMPLETE_REPAIR',
                  'MISMATCHED_LOCATION_OR_SUBJECT',
                  'INSUFFICIENT_VISUAL_EVIDENCE',
                ],
              },
            },
            recommendedAction: { type: Type.STRING },
          },
          required: ['visibleChangeSummary', 'repairCompletenessScore', 'verificationStatus', 'flags', 'recommendedAction'],
        },
      },
    });

    const rawText = typeof response.text === 'string' ? response.text : response?.candidates?.[0]?.content?.parts?.[0]?.text;
    const validated = repairVerificationOutputSchema.parse(JSON.parse(rawText || '{}'));

    await checkAndLogUsage({
      userId,
      feature: 'repair_verification',
      model,
      status: 'SUCCESS',
      inputTokens: response?.usageMetadata?.promptTokenCount || null,
      outputTokens: response?.usageMetadata?.candidatesTokenCount || null,
      latencyMs: Date.now() - start,
    });

    return {
      ...validated,
      humanVerificationRequired: true,
      aiPowered: true,
      model,
      disclaimer:
        'AI visual comparison supports quality review and is not a certified structural or civil engineering inspection.',
    };
  } catch (err) {
    await checkAndLogUsage({
      userId,
      feature: 'repair_verification',
      model,
      status: 'FALLBACK',
      latencyMs: Date.now() - start,
      errorCode: String(err?.code || 'GEMINI_ERROR').slice(0, 75),
    });
    return {
      visibleChangeSummary: 'Automatic visual comparison temporarily unavailable; please inspect uploaded before-and-after photos directly.',
      repairCompletenessScore: 0.5,
      verificationStatus: 'NEEDS_INSPECTION',
      flags: [],
      recommendedAction: 'Review uploaded repair photos manually before closing the complaint.',
      humanVerificationRequired: true,
      aiPowered: false,
      disclaimer: 'Human supervisor verification is mandatory prior to final resolution.',
    };
  }
}

export async function translateComplaintText({ text, targetLocale = 'hi', userId = null }) {
  const safeText = sanitizePromptInput(text, 2500);
  if (!safeText) return { translatedText: '', aiPowered: false };

  await enforceUserAiQuota(userId);
  const start = Date.now();
  const model = env.GEMINI_MODEL;
  const client = env.AI_ENABLED ? getAiClient() : null;
  if (!client) {
    await checkAndLogUsage({
      userId,
      feature: 'translation',
      model: 'fallback-passthrough',
      status: 'FALLBACK',
      latencyMs: Date.now() - start,
      errorCode: 'GEMINI_UNCONFIGURED',
    });
    return {
      translatedText: safeText,
      targetLocale,
      aiPowered: false,
      note: 'Original text preserved; live Gemini translation requires GEMINI_API_KEY.',
    };
  }

  try {
    const langName = targetLocale === 'hi' ? 'Hindi (Devanagari script)' : 'English';
    const response = await client.models.generateContent({
      model,
      contents: `Translate the following municipal infrastructure report accurately into ${langName} without adding or omitting facts:\n\n${safeText}`,
      config: { temperature: 0.1 },
    });
    const out = (response.text || safeText).trim();
    await checkAndLogUsage({
      userId,
      feature: 'translation',
      model,
      status: 'SUCCESS',
      latencyMs: Date.now() - start,
    });
    return { translatedText: out, targetLocale, aiPowered: true, model };
  } catch {
    await checkAndLogUsage({
      userId,
      feature: 'translation',
      model,
      status: 'FALLBACK',
      latencyMs: Date.now() - start,
      errorCode: 'TRANSLATION_ERROR',
    });
    return { translatedText: safeText, targetLocale, aiPowered: false };
  }
}

export async function generateStructuredNarrative({ feature, prompt, fallbackText, userId = null }) {
  const start = Date.now();
  const model = env.GEMINI_MODEL;
  const client = env.AI_ENABLED ? getAiClient() : null;

  if (!client) {
    await checkAndLogUsage({
      userId,
      feature,
      model: 'statistical-summary',
      status: 'FALLBACK',
      latencyMs: Date.now() - start,
      errorCode: 'GEMINI_UNCONFIGURED',
    });
    return { text: fallbackText, aiPowered: false };
  }

  try {
    const response = await client.models.generateContent({
      model,
      contents: sanitizePromptInput(prompt, 4500),
      config: { temperature: 0.3 },
    });
    const text = (response.text || fallbackText).trim();
    await checkAndLogUsage({
      userId,
      feature,
      model,
      status: 'SUCCESS',
      inputTokens: response?.usageMetadata?.promptTokenCount || null,
      outputTokens: response?.usageMetadata?.candidatesTokenCount || null,
      latencyMs: Date.now() - start,
    });
    return { text, aiPowered: true, model };
  } catch {
    await checkAndLogUsage({
      userId,
      feature,
      model,
      status: 'FALLBACK',
      latencyMs: Date.now() - start,
      errorCode: 'NARRATIVE_ERROR',
    });
    return { text: fallbackText, aiPowered: false };
  }
}
