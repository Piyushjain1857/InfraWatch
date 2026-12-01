import { prisma } from '../utils/prisma.js';
import { findNearbyComplaints, getGeographicHotspots } from './geoService.js';
import { generateStructuredNarrative, sanitizePromptInput } from './aiService.js';
import { isFeatureEnabled } from './featureFlagService.js';

async function gatherAuthorizedContext(user, message) {
  const lower = message.toLowerCase();
  const role = user.role;

  if (role === 'CITIZEN') {
    const [myComplaints, departments, categories] = await Promise.all([
      prisma.complaint.findMany({
        where: { citizenId: user.id, deletedAt: null },
        orderBy: { createdAt: 'desc' },
        take: 6,
        select: {
          id: true,
          trackingId: true,
          title: true,
          status: true,
          lifecycleStatus: true,
          priority: true,
          city: true,
          locality: true,
          latitude: true,
          longitude: true,
          slaDueAt: true,
          department: { select: { name: true } },
          category: { select: { name: true } },
        },
      }),
      prisma.department.findMany({ where: { isActive: true }, select: { name: true, description: true } }),
      prisma.complaintCategory.findMany({ where: { isActive: true }, select: { name: true, defaultPriority: true } }),
    ]);

    let nearbyPublic = [];
    if (lower.includes('nearby') || lower.includes('similar')) {
      const ref = myComplaints[0];
      if (ref) {
        nearbyPublic = await findNearbyComplaints({
          latitude: ref.latitude,
          longitude: ref.longitude,
          radiusMeters: 500,
          excludeComplaintId: ref.id,
          limit: 5,
        });
      }
    }

    return {
      scope: 'CITIZEN_OWN_AND_PUBLIC',
      citizenComplaints: myComplaints.map((c) => ({
        trackingId: c.trackingId,
        title: c.title,
        status: c.status,
        lifecycleStatus: c.lifecycleStatus,
        priority: c.priority,
        department: c.department?.name || 'Pending assignment',
        category: c.category?.name,
        locality: c.locality,
      })),
      nearbyPublicReports: nearbyPublic.map((n) => ({
        trackingId: n.trackingId,
        title: n.title,
        status: n.status,
        distanceMeters: n.distanceMeters,
        supportCount: n.supportCount,
      })),
      departments: departments.map((d) => ({ name: d.name, scope: d.description })),
      categories: categories.map((c) => c.name),
    };
  }

  if (role === 'FIELD_WORKER') {
    const tasks = await prisma.workOrder.findMany({
      where: { assignedWorkerId: user.id },
      orderBy: [{ dueAt: 'asc' }, { createdAt: 'desc' }],
      take: 10,
      include: {
        complaint: {
          select: {
            id: true,
            trackingId: true,
            title: true,
            description: true,
            priority: true,
            locality: true,
            city: true,
            address: true,
            category: { select: { name: true } },
          },
        },
      },
    });

    return {
      scope: 'FIELD_WORKER_ASSIGNED_TASKS',
      assignedWorkOrders: tasks.map((t) => ({
        workOrderNumber: t.workOrderNumber,
        status: t.status,
        instructions: t.instructions,
        dueAt: t.dueAt,
        trackingId: t.complaint?.trackingId,
        title: t.complaint?.title,
        category: t.complaint?.category?.name,
        priority: t.complaint?.priority,
        location: `${t.complaint?.address}, ${t.complaint?.locality}`,
      })),
    };
  }

  // Admin / Department Manager / Super Admin / Auditor scoped telemetry
  const deptWhere = role === 'DEPARTMENT_MANAGER' && user.departmentId ? { departmentId: user.departmentId } : {};
  const startOfToday = new Date();
  startOfToday.setUTCHours(0, 0, 0, 0);
  const sevenDaysAgo = new Date(Date.now() - 7 * 86400000);

  const [todayCount, openCount, overdueCount, criticalItems, deptCounts, hotspots] = await Promise.all([
    prisma.complaint.count({ where: { ...deptWhere, deletedAt: null, createdAt: { gte: startOfToday } } }),
    prisma.complaint.count({ where: { ...deptWhere, deletedAt: null, status: { not: 'RESOLVED' } } }),
    prisma.complaint.count({
      where: {
        ...deptWhere,
        deletedAt: null,
        status: { not: 'RESOLVED' },
        slaDueAt: { lt: new Date() },
      },
    }),
    prisma.complaint.findMany({
      where: { ...deptWhere, deletedAt: null, priority: 'CRITICAL', status: { not: 'RESOLVED' } },
      orderBy: { createdAt: 'desc' },
      take: 6,
      select: {
        id: true,
        trackingId: true,
        title: true,
        lifecycleStatus: true,
        city: true,
        locality: true,
        slaDueAt: true,
        department: { select: { name: true } },
      },
    }),
    prisma.complaint.groupBy({
      by: ['departmentId'],
      where: { ...deptWhere, deletedAt: null, status: { not: 'RESOLVED' }, slaDueAt: { lt: new Date() } },
      _count: { _all: true },
    }),
    getGeographicHotspots({ precision: 3, limit: 5, publicSafe: false }),
  ]);

  const weeklyResolved = await prisma.complaint.count({
    where: { ...deptWhere, deletedAt: null, status: 'RESOLVED', resolvedAt: { gte: sevenDaysAgo } },
  });

  const depts = await prisma.department.findMany({ select: { id: true, name: true } });
  const deptMap = new Map(depts.map((d) => [d.id, d.name]));

  const suggestedActions = [];
  if (['ADMIN', 'SUPER_ADMIN', 'DEPARTMENT_MANAGER'].includes(role) && criticalItems.length > 0 && !criticalItems[0].department) {
    suggestedActions.push({
      type: 'REVIEW_CRITICAL_UNASSIGNED',
      label: `Review unassigned critical complaint ${criticalItems[0].trackingId}`,
      complaintId: criticalItems[0].id,
      requiresHumanConfirmation: true,
    });
  }

  return {
    scope: role === 'DEPARTMENT_MANAGER' ? 'DEPARTMENT_OPERATIONS' : 'CITYWIDE_OPERATIONS',
    summary: {
      complaintsToday: todayCount,
      totalOpen: openCount,
      overdueSlaCount: overdueCount,
      resolvedLast7Days: weeklyResolved,
    },
    overdueByDepartment: deptCounts.map((row) => ({
      department: deptMap.get(row.departmentId) || 'Unassigned',
      overdueCount: row._count._all,
    })),
    openCriticalIncidents: criticalItems,
    topHotspots: hotspots,
    suggestedActions,
  };
}

function buildDeterministicCopilotReply(user, message, ctx) {
  const lower = message.toLowerCase();
  if (user.role === 'CITIZEN') {
    if (lower.includes('report') || lower.includes('pothole')) {
      return `To report a pothole or civic defect: open "Report an Issue", upload clear photographs for automatic Gemini damage analysis, verify the map pin, review any nearby duplicate matches, and submit to receive your INF tracking ID.`;
    }
    if (lower.includes('status') || lower.includes('my complaint')) {
      if (!ctx.citizenComplaints?.length) {
        return `You haven't filed any complaints yet. Use "Report an Issue" to submit your first report.`;
      }
      const lines = ctx.citizenComplaints
        .slice(0, 3)
        .map((c) => `- ${c.trackingId}: "${c.title}" — ${c.lifecycleStatus.replace(/_/g, ' ')} (${c.department})`);
      return `Here are your latest complaints:\n${lines.join('\n')}`;
    }
    if (lower.includes('streetlight') || lower.includes('department')) {
      return `Streetlights and traffic signals are handled by the Electricity Department. Roads and potholes go to Road Maintenance, water leaks to Water Supply, drains to Public Works, and sanitation/garbage to the Sanitation Department.`;
    }
    if (lower.includes('evidence') || lower.includes('support')) {
      return `Open any complaint detail page (or review suggested duplicates during submission) to submit supporting evidence photographs or add your citizen endorsement.`;
    }
    return `You currently have ${ctx.citizenComplaints?.length || 0} logged complaint(s). Ask me about complaint statuses, nearby reports, department routing, or uploading evidence.`;
  }

  if (user.role === 'FIELD_WORKER') {
    const tasks = ctx.assignedWorkOrders || [];
    if (lower.includes('draft') || lower.includes('remark') || lower.includes('completion')) {
      const first = tasks[0];
      return first
        ? `Draft completion remark for ${first.workOrderNumber} (${first.trackingId}):\n"Inspected ${first.category || 'infrastructure'} site at ${first.location}. Completed required repair work, cleared debris, verified site safety, and uploaded before/after photographic evidence for quality verification."`
        : `No active work orders found to draft completion remarks for.`;
    }
    if (!tasks.length) {
      return `You currently have no assigned repair work orders in your queue.`;
    }
    return `You have ${tasks.length} assigned work order(s):\n${tasks
      .slice(0, 4)
      .map((t) => `- ${t.workOrderNumber} [${t.status}]: ${t.title} (${t.location})`)
      .join('\n')}`;
  }

  const s = ctx.summary || {};
  const overdueDept = (ctx.overdueByDepartment || [])
    .map((d) => `${d.department}: ${d.overdueCount}`)
    .join(', ');
  return `Operational Summary (${ctx.scope.replace(/_/g, ' ')}):\n- New complaints today: ${s.complaintsToday ?? 0}\n- Total open incidents: ${s.totalOpen ?? 0}\n- Overdue SLA breaches: ${s.overdueSlaCount ?? 0}${overdueDept ? ` (${overdueDept})` : ''}\n- Resolved in last 7 days: ${s.resolvedLast7Days ?? 0}\n- Active hotspots detected: ${ctx.topHotspots?.length || 0}`;
}

export async function askCopilot({ user, message, conversationId = null }) {
  const enabled = await isFeatureEnabled('feature_ai_copilot');
  if (!enabled) {
    return {
      enabled: false,
      reply: 'InfraWatch AI Copilot is currently disabled by platform administrators.',
      conversationId: null,
      suggestedActions: [],
    };
  }

  const cleanMessage = sanitizePromptInput(message, 1500);
  const contextData = await gatherAuthorizedContext(user, cleanMessage);
  const fallbackReply = buildDeterministicCopilotReply(user, cleanMessage, contextData);

  const aiResult = await generateStructuredNarrative({
    feature: 'ai_copilot',
    userId: user.id,
    fallbackText: fallbackReply,
    prompt: `You are InfraWatch AI Copilot assisting a user with role ${user.role}. Answer concisely, factually, and strictly using ONLY the authorized database context below. Never invent statistics, never claim to execute SQL, and never authorize repairs without human review.\n\nUser Question: "${cleanMessage}"\n\nAuthorized Context JSON:\n${JSON.stringify(contextData)}`,
  });

  let conversation = null;
  if (conversationId) {
    conversation = await prisma.aIConversation.findFirst({
      where: { id: conversationId, userId: user.id },
    });
  }

  const prevMessages = Array.isArray(conversation?.messages) ? conversation.messages : [];
  const nextMessages = [
    ...prevMessages.slice(-14),
    { role: 'user', content: cleanMessage, timestamp: new Date().toISOString() },
    { role: 'assistant', content: aiResult.text, aiPowered: aiResult.aiPowered, timestamp: new Date().toISOString() },
  ];

  if (conversation) {
    conversation = await prisma.aIConversation.update({
      where: { id: conversation.id },
      data: { messages: nextMessages, lastMessageAt: new Date() },
    });
  } else {
    conversation = await prisma.aIConversation.create({
      data: {
        userId: user.id,
        roleContext: user.role,
        title: cleanMessage.slice(0, 80) || 'Copilot Session',
        messages: nextMessages,
        lastMessageAt: new Date(),
      },
    });
  }

  return {
    enabled: true,
    conversationId: conversation.id,
    reply: aiResult.text,
    aiPowered: aiResult.aiPowered,
    suggestedActions: contextData.suggestedActions || [],
    messages: nextMessages,
  };
}
