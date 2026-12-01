import { prisma } from '../utils/prisma.js';
import { badRequest, forbidden, notFound } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';
import {
  analyzeInfrastructureDamage,
  translateComplaintText,
  verifyRepairBeforeAfter,
} from '../services/aiService.js';
import { askCopilot } from '../services/copilotService.js';
import { generatePredictiveMaintenanceInsights } from '../services/predictiveService.js';
import { readStoredImage, sanitizeAndReencodeImage } from '../services/storageService.js';
import { recordAuditLog } from '../services/auditService.js';

export async function analyzeDamageImage(req, res, next) {
  try {
    const file = req.file || req.files?.[0];
    if (!file) {
      throw badRequest('Please upload a photograph to analyze', null, 'IMAGE_REQUIRED');
    }

    const sanitized = await sanitizeAndReencodeImage(file);
    const categoryHint = req.body?.categoryHint || '';
    const notes = req.body?.notes || '';

    const analysis = await analyzeInfrastructureDamage({
      imageBuffer: sanitized.buffer,
      mimeType: sanitized.mimeType,
      categoryHint,
      notes,
      userId: req.user.id,
    });

    const categories = await prisma.complaintCategory.findMany({
      where: { isActive: true },
      select: { id: true, name: true, code: true },
    });
    const matchedCategory =
      categories.find((c) => c.code === analysis.category) ||
      categories.find((c) => c.name.toLowerCase().includes(analysis.category.toLowerCase().replace('_', ' '))) ||
      null;

    const record = await prisma.aIAnalysis.create({
      data: {
        analysisType: 'DAMAGE_DETECTION',
        model: analysis.model || (analysis.aiPowered ? 'gemini' : 'fallback'),
        structuredResult: analysis,
        confidence: analysis.confidence,
        humanReviewRequired: Boolean(analysis.humanReviewRequired),
        reviewStatus: 'PENDING_REVIEW',
      },
    });

    return sendSuccess(res, 200, 'Image analysis completed', {
      analysisId: record.id,
      matchedCategoryId: matchedCategory?.id || null,
      matchedCategoryName: matchedCategory?.name || null,
      analysis,
    });
  } catch (err) {
    return next(err);
  }
}

export async function verifyComplaintRepair(req, res, next) {
  try {
    const { id } = req.params;
    const complaint = await prisma.complaint.findUnique({
      where: { id },
      include: {
        category: { select: { name: true } },
        images: true,
      },
    });

    if (!complaint || complaint.deletedAt) {
      throw notFound('Complaint not found');
    }

    if (req.user.role === 'DEPARTMENT_MANAGER' && complaint.departmentId !== req.user.departmentId) {
      throw forbidden('Department managers can only verify repairs within their department');
    }

    const beforeRecords = complaint.images.filter((i) => i.imageType === 'CITIZEN_EVIDENCE');
    const progressRecords = complaint.images.filter((i) => i.imageType === 'PROGRESS_EVIDENCE');
    const afterRecords = complaint.images.filter((i) => i.imageType === 'RESOLUTION_EVIDENCE');

    const loadBuffers = async (records) => {
      const loaded = [];
      for (const rec of records.slice(0, 2)) {
        try {
          const buffer = await readStoredImage(rec);
          loaded.push({ buffer, mimeType: rec.mimeType });
        } catch {
          // Ignore missing blob in test/local cleanups
        }
      }
      return loaded;
    };

    const [beforeImages, progressImages, afterImages] = await Promise.all([
      loadBuffers(beforeRecords),
      loadBuffers(progressRecords),
      loadBuffers(afterRecords),
    ]);

    const result = await verifyRepairBeforeAfter({
      beforeImages,
      progressImages,
      afterImages,
      complaintTitle: complaint.title,
      categoryName: complaint.category?.name || '',
      userId: req.user.id,
    });

    const record = await prisma.aIAnalysis.create({
      data: {
        complaintId: complaint.id,
        analysisType: 'REPAIR_VERIFICATION',
        model: result.model || (result.aiPowered ? 'gemini' : 'fallback'),
        structuredResult: result,
        confidence: result.repairCompletenessScore,
        humanReviewRequired: true,
        reviewStatus: 'PENDING_REVIEW',
      },
    });

    await recordAuditLog(prisma, {
      actorId: req.user.id,
      action: 'AI_REPAIR_VERIFICATION_RUN',
      entityType: 'AIAnalysis',
      entityId: record.id,
      details: { complaintId: complaint.id, status: result.verificationStatus },
      req,
    });

    return sendSuccess(res, 200, 'Before-and-after repair verification completed', {
      analysisId: record.id,
      verification: result,
    });
  } catch (err) {
    return next(err);
  }
}

export async function translateTextHandler(req, res, next) {
  try {
    const { text, targetLocale, complaintId } = req.body;
    const translated = await translateComplaintText({
      text,
      targetLocale,
      userId: req.user.id,
    });

    if (complaintId && targetLocale === 'hi') {
      await prisma.complaint
        .update({
          where: { id: complaintId },
          data: { translatedDescription: translated.translatedText },
        })
        .catch(() => {});
    }

    return sendSuccess(res, 200, 'Translation completed', translated);
  } catch (err) {
    return next(err);
  }
}

export async function copilotChatHandler(req, res, next) {
  try {
    const { message, conversationId } = req.body;
    const result = await askCopilot({
      user: req.user,
      message,
      conversationId,
    });
    return sendSuccess(res, 200, 'Copilot response generated', result);
  } catch (err) {
    return next(err);
  }
}

export async function listCopilotConversations(req, res, next) {
  try {
    const conversations = await prisma.aIConversation.findMany({
      where: { userId: req.user.id },
      orderBy: { lastMessageAt: 'desc' },
      take: 15,
    });
    return sendSuccess(res, 200, 'Copilot conversations retrieved', { conversations });
  } catch (err) {
    return next(err);
  }
}

export async function getPredictiveMaintenanceHandler(req, res, next) {
  try {
    const departmentId =
      req.user.role === 'DEPARTMENT_MANAGER'
        ? req.user.departmentId
        : req.query.departmentId || null;

    const insights = await generatePredictiveMaintenanceInsights({
      departmentId,
      userId: req.user.id,
    });
    return sendSuccess(res, 200, 'Predictive maintenance intelligence retrieved', insights);
  } catch (err) {
    return next(err);
  }
}
