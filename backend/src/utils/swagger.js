export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'InfraWatch API',
    version: '1.0.0',
    description:
      'Smart Infrastructure Monitoring System (Report. Monitor. Resolve.) REST API documentation. Cookie-based JWT + CSRF authentication.',
  },
  servers: [
    {
      url: '/api/v1',
      description: 'Version 1 API',
    },
  ],
  components: {
    securitySchemes: {
      cookieAuth: {
        type: 'apiKey',
        in: 'cookie',
        name: 'iw_access',
      },
      csrfHeader: {
        type: 'apiKey',
        in: 'header',
        name: 'X-CSRF-Token',
      },
    },
  },
  tags: [
    { name: 'Health', description: 'Service readiness and health probes' },
    { name: 'Public', description: 'Public landing metrics, tracking, and anonymized issue map' },
    { name: 'Auth', description: 'Registration, login, token rotation, password reset' },
    { name: 'Profile', description: 'Authenticated user profile and password management' },
    { name: 'Complaints', description: 'Citizen complaint submission, tracking, and feedback' },
    { name: 'Notifications', description: 'Database-backed real-time notifications' },
    { name: 'Admin', description: 'Administrative complaint triage, analytics, maps, and CSV reports' },
    { name: 'SuperAdmin', description: 'Account management, categories, departments, audit logs, settings' },
  ],
  paths: {
    '/health': {
      get: {
        tags: ['Health'],
        summary: 'API & Database Health Check',
        responses: { 200: { description: 'Healthy' }, 503: { description: 'Database unavailable' } },
      },
    },
    '/public/stats': {
      get: {
        tags: ['Public'],
        summary: 'Aggregate platform statistics and anonymized recent resolved complaints',
        responses: { 200: { description: 'Stats retrieved' } },
      },
    },
    '/public/track/{trackingId}': {
      get: {
        tags: ['Public'],
        summary: 'Public complaint status tracking by tracking ID (PII excluded)',
        parameters: [{ name: 'trackingId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Tracking summary' }, 404: { description: 'Not found' } },
      },
    },
    '/public/map': {
      get: {
        tags: ['Public'],
        summary: 'Anonymized map markers for public infrastructure overview',
        responses: { 200: { description: 'Map markers' } },
      },
    },
    '/categories': {
      get: {
        tags: ['Public'],
        summary: 'List active infrastructure categories',
        responses: { 200: { description: 'Categories list' } },
      },
    },
    '/departments': {
      get: {
        tags: ['Public'],
        summary: 'List active departments',
        responses: { 200: { description: 'Departments list' } },
      },
    },
    '/auth/csrf-token': {
      get: {
        tags: ['Auth'],
        summary: 'Issue signed CSRF cookie and token',
        responses: { 200: { description: 'CSRF token issued' } },
      },
    },
    '/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Register a new CITIZEN account',
        responses: { 201: { description: 'Registered' }, 400: { description: 'Validation error' } },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Authenticate user and set HttpOnly JWT & refresh cookies',
        responses: { 200: { description: 'Authenticated' }, 401: { description: 'Invalid credentials' } },
      },
    },
    '/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Revoke refresh token and clear session cookies',
        security: [{ cookieAuth: [], csrfHeader: [] }],
        responses: { 200: { description: 'Logged out' } },
      },
    },
    '/auth/refresh': {
      post: {
        tags: ['Auth'],
        summary: 'Rotate refresh token and issue new access token',
        responses: { 200: { description: 'Tokens rotated' }, 401: { description: 'Invalid or reused token' } },
      },
    },
    '/auth/forgot-password': {
      post: {
        tags: ['Auth'],
        summary: 'Request password reset link',
        responses: { 200: { description: 'Generic confirmation' } },
      },
    },
    '/auth/reset-password': {
      post: {
        tags: ['Auth'],
        summary: 'Reset password using single-use reset token',
        responses: { 200: { description: 'Password reset' }, 400: { description: 'Invalid or expired token' } },
      },
    },
    '/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Get current authenticated user session',
        security: [{ cookieAuth: [] }],
        responses: { 200: { description: 'Current user' }, 401: { description: 'Unauthorized' } },
      },
    },
    '/complaints': {
      post: {
        tags: ['Complaints'],
        summary: 'Submit new complaint with up to 5 validated images (multipart/form-data)',
        security: [{ cookieAuth: [], csrfHeader: [] }],
        responses: { 201: { description: 'Complaint created' } },
      },
    },
    '/complaints/my': {
      get: {
        tags: ['Complaints'],
        summary: 'List citizen own complaints with filtering & pagination',
        security: [{ cookieAuth: [] }],
        responses: { 200: { description: 'Paginated complaints' } },
      },
    },
    '/complaints/{id}': {
      get: {
        tags: ['Complaints'],
        summary: 'Get complaint detail (owner or admin)',
        security: [{ cookieAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Complaint detail' }, 403: { description: 'Forbidden' } },
      },
    },
    '/complaints/{id}/history': {
      get: {
        tags: ['Complaints'],
        summary: 'Get immutable status history for a complaint',
        security: [{ cookieAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Status history' } },
      },
    },
    '/complaints/{id}/feedback': {
      post: {
        tags: ['Complaints'],
        summary: 'Submit citizen feedback after resolution',
        security: [{ cookieAuth: [], csrfHeader: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 201: { description: 'Feedback saved' } },
      },
    },
    '/admin/complaints': {
      get: {
        tags: ['Admin'],
        summary: 'Paginated, searchable, filterable administrative complaint list',
        security: [{ cookieAuth: [] }],
        responses: { 200: { description: 'Complaint list' }, 403: { description: 'Forbidden' } },
      },
    },
    '/admin/complaints/{id}/status': {
      patch: {
        tags: ['Admin'],
        summary: 'Update complaint status (requires resolution remark when RESOLVED)',
        security: [{ cookieAuth: [], csrfHeader: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Status updated' } },
      },
    },
    '/admin/complaints/bulk-status': {
      patch: {
        tags: ['Admin'],
        summary: 'Bulk update complaint statuses with audit logging',
        security: [{ cookieAuth: [], csrfHeader: [] }],
        responses: { 200: { description: 'Bulk updated' } },
      },
    },
    '/admin/complaints/{id}/priority': {
      patch: {
        tags: ['Admin'],
        summary: 'Update complaint priority',
        security: [{ cookieAuth: [], csrfHeader: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Priority updated' } },
      },
    },
    '/admin/complaints/{id}/assign': {
      patch: {
        tags: ['Admin'],
        summary: 'Assign complaint to a department',
        security: [{ cookieAuth: [], csrfHeader: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'Assigned' } },
      },
    },
    '/admin/complaints/{id}/remarks': {
      post: {
        tags: ['Admin'],
        summary: 'Add public or internal administrative remark',
        security: [{ cookieAuth: [], csrfHeader: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 201: { description: 'Remark added' } },
      },
    },
    '/admin/complaints/{id}/resolution-images': {
      post: {
        tags: ['Admin'],
        summary: 'Upload resolution evidence photos',
        security: [{ cookieAuth: [], csrfHeader: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 201: { description: 'Images uploaded' } },
      },
    },
    '/admin/dashboard': {
      get: {
        tags: ['Admin'],
        summary: 'Administrative dashboard KPI summary',
        security: [{ cookieAuth: [] }],
        responses: { 200: { description: 'KPI stats' } },
      },
    },
    '/admin/analytics': {
      get: {
        tags: ['Admin'],
        summary: 'Database-driven charts and trend analytics',
        security: [{ cookieAuth: [] }],
        responses: { 200: { description: 'Analytics data' } },
      },
    },
    '/admin/reports/export': {
      get: {
        tags: ['Admin'],
        summary: 'Export filtered complaint records as CSV',
        security: [{ cookieAuth: [] }],
        responses: { 200: { description: 'CSV file download' } },
      },
    },
    '/super-admin/users': {
      get: {
        tags: ['SuperAdmin'],
        summary: 'List all users and administrators',
        security: [{ cookieAuth: [] }],
        responses: { 200: { description: 'Users list' } },
      },
    },
    '/super-admin/admins': {
      post: {
        tags: ['SuperAdmin'],
        summary: 'Create new administrator or super administrator account',
        security: [{ cookieAuth: [], csrfHeader: [] }],
        responses: { 201: { description: 'Admin created' } },
      },
    },
    '/super-admin/users/{id}': {
      patch: {
        tags: ['SuperAdmin'],
        summary: 'Update user role, department assignment, or activation status',
        security: [{ cookieAuth: [], csrfHeader: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: 'User updated' } },
      },
    },
    '/super-admin/audit-logs': {
      get: {
        tags: ['SuperAdmin'],
        summary: 'Query immutable system audit logs',
        security: [{ cookieAuth: [] }],
        responses: { 200: { description: 'Audit logs' } },
      },
    },
  },
};
