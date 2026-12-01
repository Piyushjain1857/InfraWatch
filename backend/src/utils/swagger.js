export const openApiSpec = {
  openapi: "3.0.3",
  info: {
    title: "InfraWatch AI API",
    version: "2.0.0",
    description:
      "InfraWatch AI — Smarter Infrastructure. Safer Cities. Enterprise civic infrastructure intelligence platform REST API with cookie-based JWT + MFA + CSRF authentication, PostGIS geospatial intelligence, Gemini AI damage analysis, SLA escalation, and role-scoped workflows.",
  },
  servers: [{ url: "/api/v1", description: "Version 1 API" }],
  components: {
    securitySchemes: {
      cookieAuth: { type: "apiKey", in: "cookie", name: "iw_access" },
      csrfHeader: { type: "apiKey", in: "header", name: "X-CSRF-Token" },
    },
  },
  tags: [
    { name: "Health", description: "Health, readiness, and dependency probes" },
    {
      name: "Public",
      description:
        "Transparency portal, tracking lookup, generalized map, and asset QR scan",
    },
    {
      name: "Auth",
      description:
        "Registration, login, TOTP MFA, session revocation, token rotation",
    },
    {
      name: "Complaints",
      description:
        "Submission, duplicate check, support endorsement, reopening, feedback",
    },
    {
      name: "AI",
      description:
        "Gemini damage detection, repair verification, translation, copilot, predictive risk",
    },
    {
      name: "WorkOrders",
      description:
        "Field worker work order dispatch, execution, and quality verification",
    },
    {
      name: "Assets",
      description:
        "Infrastructure asset registry, QR codes, inspections, and maintenance",
    },
    {
      name: "Admin",
      description:
        "Command center, lifecycle state machine, duplicates, priority override, SLA",
    },
    {
      name: "Reports",
      description: "CSV, PDF, and executive summary reporting",
    },
    {
      name: "SuperAdmin",
      description:
        "RBAC, users, zones/wards, SLA policies, security ops, audit logs, settings",
    },
  ],
  paths: {
    "/health": {
      get: {
        tags: ["Health"],
        summary: "Liveness probe (DB, PostGIS, Redis, Jobs)",
      },
    },
    "/ready": { get: { tags: ["Health"], summary: "Readiness probe" } },
    "/public/stats": {
      get: {
        tags: ["Public"],
        summary: "Public aggregate statistics & categories",
      },
    },
    "/public/transparency": {
      get: {
        tags: ["Public"],
        summary: "Public transparency ward/department performance",
      },
    },
    "/public/track/{trackingId}": {
      get: {
        tags: ["Public"],
        summary: "Privacy-safe complaint status lookup",
      },
    },
    "/public/map": {
      get: {
        tags: ["Public"],
        summary: "Generalized public markers & hotspots",
      },
    },
    "/public/assets/qr/{qrToken}": {
      get: { tags: ["Public"], summary: "Resolve scanned asset QR token" },
    },
    "/auth/register": {
      post: { tags: ["Auth"], summary: "Register CITIZEN account" },
    },
    "/auth/login": {
      post: {
        tags: ["Auth"],
        summary: "Sign in (with optional MFA challenge)",
      },
    },
    "/auth/mfa/setup": {
      post: { tags: ["Auth"], summary: "Initialize TOTP MFA QR secret" },
    },
    "/auth/mfa/enable": {
      post: {
        tags: ["Auth"],
        summary: "Confirm TOTP MFA and generate backup codes",
      },
    },
    "/auth/sessions": {
      get: { tags: ["Auth"], summary: "List current active sessions" },
    },
    "/complaints/check-duplicates": {
      post: {
        tags: ["Complaints"],
        summary: "PostGIS-assisted duplicate preview",
      },
    },
    "/complaints/nearby": {
      get: {
        tags: ["Complaints"],
        summary: "Find nearby complaints by radius",
      },
    },
    "/complaints": {
      post: {
        tags: ["Complaints"],
        summary: "Submit complaint with validated images",
      },
    },
    "/complaints/{id}/support": {
      post: {
        tags: ["Complaints"],
        summary: "Endorse & add evidence to existing complaint",
      },
    },
    "/complaints/{id}/reopen": {
      post: { tags: ["Complaints"], summary: "Reopen resolved complaint" },
    },
    "/ai/analyze-damage": {
      post: {
        tags: ["AI"],
        summary: "Gemini multimodal infrastructure damage analysis",
      },
    },
    "/ai/complaints/{id}/verify-repair": {
      post: {
        tags: ["AI"],
        summary: "Before-and-after repair visual verification",
      },
    },
    "/ai/copilot": {
      post: { tags: ["AI"], summary: "Role-scoped InfraWatch AI Copilot" },
    },
    "/ai/predictive-maintenance": {
      get: {
        tags: ["AI"],
        summary: "Predictive maintenance risk intelligence",
      },
    },
    "/work-orders": {
      get: {
        tags: ["WorkOrders"],
        summary: "List role-scoped field work orders",
      },
      post: {
        tags: ["WorkOrders"],
        summary: "Assign work order to field worker",
      },
    },
    "/assets": {
      get: { tags: ["Assets"], summary: "List infrastructure assets" },
      post: { tags: ["Assets"], summary: "Register infrastructure asset" },
    },
    "/assets/{id}/qr": {
      get: { tags: ["Assets"], summary: "Generate asset QR code" },
    },
    "/admin/dashboard": {
      get: { tags: ["Admin"], summary: "Command center KPIs & live feed" },
    },
    "/admin/complaints/{id}/lifecycle": {
      patch: {
        tags: ["Admin"],
        summary: "12-stage lifecycle state transition",
      },
    },
    "/admin/duplicates": {
      get: { tags: ["Admin"], summary: "Duplicate candidate review queue" },
    },
    "/reports/preview": {
      get: {
        tags: ["Reports"],
        summary: "Generate operational report preview",
      },
    },
    "/reports/pdf": {
      get: { tags: ["Reports"], summary: "Download PDF operational report" },
    },
    "/reports/csv": {
      get: { tags: ["Reports"], summary: "Download CSV operational report" },
    },
    "/super-admin/security/overview": {
      get: { tags: ["SuperAdmin"], summary: "Security operations dashboard" },
    },
    "/super-admin/sla-policies": {
      get: { tags: ["SuperAdmin"], summary: "List SLA policies" },
      post: { tags: ["SuperAdmin"], summary: "Create or update SLA policy" },
    },
  },
};
