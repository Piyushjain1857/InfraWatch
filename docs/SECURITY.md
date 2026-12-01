# Security Architecture & Threat Controls

InfraWatch AI follows OWASP API Security Top 10 and defense-in-depth practices across authentication, authorization, media ingestion, AI orchestration, and privacy.

---

## 1. Identity, Sessions & MFA

- **Password Hashing:** Argon2id (`memoryCost: 65536`, `timeCost: 3`, `parallelism: 1`). Strict complexity enforcement via Zod (`strongPasswordSchema`).
- **Session & Refresh Token Rotation:** JWT access cookies (`iw_access`, 15 min) and refresh cookies (`iw_refresh`, 7 days) are bound to a persisted `Session` row (`sessionId`, IP, device user-agent). Refresh tokens rotate on every use inside a family ID; token reuse immediately revokes the entire session family and writes a `CRITICAL` `SecurityEvent`.
- **Two-Factor TOTP Authentication:** Optional (and configurable via `REQUIRE_PRIVILEGED_MFA` recommendation flag) RFC 6238 TOTP MFA. Secrets are encrypted at rest using AES-256-GCM (`MFA_ENCRYPTION_KEY`), and 6 recovery backup codes are stored as SHA-256 hashes.
- **Brute-Force Lockout:** 5 failed login attempts lock the account for 15 minutes and trigger `ACCOUNT_LOCKED` audit + security telemetry.
- **CSRF Double-Submit Protection:** Every state-changing request carrying auth cookies requires a cryptographically matched `iw_csrf` cookie + `X-CSRF-Token` header verified via timing-safe comparison (`csrfMiddleware.js`), alongside `Origin` allowlist checks.

---

## 2. Authorization & Role Boundaries

Implemented across middleware (`authMiddleware.js`) and database queries (`scopeWhereForUser`):

| Role | Access Enforcement |
| --- | --- |
| `CITIZEN` | Access only own complaints (`citizenId === req.user.id`), public nearby issues, support voting, feedback, and reopen on resolved own complaints. Blocked (`403`) from `/admin`, `/work-orders`, `/reports`, `/super-admin`. |
| `FIELD_WORKER` | Sees only `WorkOrder` tasks assigned to `assignedWorkerId === req.user.id`; shift coordinates update only when `locationConsentGranted === true`. |
| `DEPARTMENT_MANAGER` | Strictly scoped to `departmentId === req.user.departmentId` across complaint reads, lifecycle transitions, priority overrides, work order dispatch, and analytics (`403` on cross-department mutations). |
| `ADMIN` | City-wide operational authority (assign departments, verify repairs, adjudicate duplicates, manage assets). Restricted from `/super-admin` security/settings/user-role controls. |
| `SUPER_ADMIN` | Full user/role/department/zone/SLA governance, runtime feature flags, and Security Operations Center (active session revocation, security event triage). |
| `AUDITOR` | Strictly **read-only** (`GET`) access to compliance dashboards, analytics, audit logs, duplicate queues, complaint timelines, and CSV/PDF reports. All `POST`/`PATCH`/`DELETE` routes return `403`. |

---

## 3. Media, AI & Privacy Safeguards

- **File Upload Hardening (`uploadMiddleware.js` & `storageService.js`):** Files are held in memory, verified via magic bytes (JPEG, PNG, WebP) ignoring spoofed filenames, re-encoded through `sharp` to strip EXIF/GPS metadata and neutralize embedded payloads, and written via UUID storage keys protected against path traversal (`path.relative` verification).
- **Server-Side AI Isolation:** `GEMINI_API_KEY` exists strictly in backend environment configuration. Citizen notes passed to Gemini are scrubbed via `sanitizePromptInput` (stripping emails, phone numbers, and prompt-injection patterns like `ignore previous instructions`), constrained to strict `Type.OBJECT` response schemas (`zod`), metered via daily per-user quotas (`AI_DAILY_USER_LIMIT`), and logged in `AIUsageLog`.
- **Human-in-the-Loop AI Policy:** AI damage classifications (`humanReviewRequired: true`) and repair comparisons are strictly advisory decision-support tools and cannot auto-resolve complaints, auto-merge duplicates, or certify structural safety.
- **Public Map Coordinate Generalization:** `geoService.js#generalizeCoordinates` rounds public latitude/longitude to ~110m precision (`3` decimal places) and excludes reporter names, emails, phones, and raw house addresses on public routes.

---

## 4. Known Residual Risks & Hardening Roadmap

1. **Redis Single-Node Failover:** In local development without Redis, rate limiters fall back to process memory (`express-rate-limit` default store) and SLA checks use local `setInterval`. Commercial multi-instance deployments **must** attach managed TLS Redis (`REDIS_URL`) so rate-limit counters and BullMQ locks are shared across pods.
2. **Email / SMS Alert Delivery:** Without `SMTP_*` credentials, password resets and SLA escalations rely on in-app notifications, Socket.IO, and audit logs. Configure a transactional SMTP provider (Postmark/SES/Resend SMTP) in production.
3. **Storage Persistence on Ephemeral Containers:** Always configure `STORAGE_PROVIDER=r2` (or `s3`) on serverless/container PaaS providers so uploaded repair evidence persists across container restarts.
