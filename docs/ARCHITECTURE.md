# InfraWatch AI — System Architecture

## 1. High-Level Topology

```mermaid
flowchart LR
    Browser["React 18 SPA (Citizen, Field Worker, Manager, Admin, Super Admin, Auditor)"]
    Nginx["Vite Dev / Nginx Reverse Proxy"]
    API["Node.js + Express REST API"]
    WS["Socket.IO Gateway (Room-Scoped)"]
    Workers["BullMQ SLA Worker / Local Interval Fallback"]
    PG[("PostgreSQL 16 + PostGIS")]
    Redis[("Redis 7 (Cache + BullMQ + Pub/Sub)")]
    Gemini["Google Gemini API (@google/genai)"]
    Storage["Local Uploads / Cloudflare R2 (S3 SDK)"]

    Browser -->|HTTP + Cookies + X-CSRF-Token| Nginx
    Browser <-->|WebSocket| WS
    Nginx --> API
    API --> PG
    API --> Redis
    API --> Gemini
    API --> Storage
    API --> WS
    Workers --> Redis
    Workers --> PG
    Workers --> WS
```

---

## 2. Backend Module Boundaries (`backend/src`)

- **`controllers/` & `routes/`**: Strict thin HTTP controllers delegating validation to `validators/` (Zod) and business workflows to `services/`:
  - `authController` / `authRoutes`: Registration, Argon2id login, TOTP MFA setup/enable/verify-login/disable, refresh-token rotation + reuse detection, active session management, password reset.
  - `complaintController` / `complaintRoutes`: Pre-submission duplicate preview, nearby PostGIS lookup, complaint creation with priority intelligence & ward assignment, citizen support voting, before/after feedback, reopen flow, protected image streaming.
  - `workOrderController` / `workOrderRoutes`: Dispatch to field workers, Accept / Start / Pause / Progress / Complete repair lifecycle, supervisor verification, shift location consent toggle, worker workload statistics.
  - `assetController` / `assetRoutes`: Asset registry, nearby spatial asset lookup, QR generation, condition inspections, corrective/preventive maintenance logging.
  - `aiController` / `aiRoutes`: Damage image diagnostics, before/after repair verification, EN/HI translation, predictive risk intelligence, role-scoped Copilot chat.
  - `adminController` & `superAdminController`: Command Center metrics, GIS hotspots/clustering, duplicate candidate adjudication, AI review status, priority override with mandatory audit reason, SLA policy rules, zones/wards, Security Operations telemetry, feature flags.
  - `reportController` / `reportRoutes`: Real-time filtered operational previews, CSV export, PDFKit executive exports.
  - `publicController`: General public KPIs, Open Transparency portal, tracking ID lookup, generalized-coordinate public map markers, asset QR landing lookup.

---

## 3. 12-Stage Infrastructure Lifecycle State Machine

Implemented in `backend/src/services/lifecycleService.js`:

| Current State | Permitted Next States | Citizen Summary |
| --- | --- | --- |
| `SUBMITTED` | `UNDER_REVIEW`, `VERIFIED`, `ASSIGNED`, `DUPLICATE`, `REJECTED`, `CANCELLED` | `PENDING` |
| `UNDER_REVIEW` | `VERIFIED`, `ASSIGNED`, `DUPLICATE`, `REJECTED`, `CANCELLED` | `PENDING` |
| `VERIFIED` | `ASSIGNED`, `IN_PROGRESS`, `DUPLICATE`, `REJECTED`, `CANCELLED` | `PENDING` |
| `ASSIGNED` | `IN_PROGRESS`, `VERIFIED`, `CANCELLED` | `IN_PROGRESS` |
| `IN_PROGRESS` | `REPAIR_COMPLETED`, `ASSIGNED`, `CANCELLED` | `IN_PROGRESS` |
| `REPAIR_COMPLETED` | `QUALITY_VERIFICATION`, `IN_PROGRESS`, `RESOLVED` | `IN_PROGRESS` |
| `QUALITY_VERIFICATION` | `RESOLVED`, `IN_PROGRESS`, `REOPENED` | `IN_PROGRESS` |
| `RESOLVED` | `REOPENED` | `RESOLVED` |
| `REOPENED` | `UNDER_REVIEW`, `VERIFIED`, `ASSIGNED`, `IN_PROGRESS` | `PENDING` |
| `DUPLICATE` | `UNDER_REVIEW` | `RESOLVED` |
| `REJECTED` | `UNDER_REVIEW` | `RESOLVED` |
| `CANCELLED` | *(terminal)* | `RESOLVED` |

Every transition atomically records `ComplaintStatusHistory`, updates simplified `status`, clears/sets timestamps, records `AuditLog`, creates persistent `Notification` rows, and emits Socket.IO events to authorized rooms.

---

## 4. Real-Time Communication Model

`backend/src/services/socketService.js` authenticates WebSocket handshakes using the signed HTTP-only `iw_access` cookie, checks session revocation in PostgreSQL, and restricts room joins:

- `user:<id>`: Personal notifications for the authenticated user.
- `role:<ROLE>`: Broadcast channel for role notifications (e.g. critical alerts).
- `department:<deptId>`: Operational feed scoped exclusively to staff assigned to that department (or cross-department Admins/Super Admins/Auditors).
- `complaint:<id>`: Authorized upon ownership, department match, work-order assignment, or city-wide oversight role.

---

## 5. Graceful Local Fallbacks

| Capability | Production Infrastructure | Local Development Fallback |
| --- | --- | --- |
| Geospatial Distance & Clustering | PostGIS `geography(Point, 4326)` + GiST index (`ST_DWithin`, `ST_SnapToGrid`) | Bounding-box + SQL Haversine computation + rounded lat/lng grouping |
| Caching & BullMQ SLA Jobs | Redis (`REDIS_URL`) + BullMQ queue/worker | No-op cache bypass + `setInterval` SLA evaluation with `SLAEscalation.idempotencyKey` |
| Object Storage | Cloudflare R2 / S3 (`@aws-sdk/client-s3`) | Disk-backed `UPLOAD_DIR` with path-traversal protection |
| Gemini Multimodal AI | `@google/genai` server-side client | Structured heuristic triage & deterministic summary fallback (`aiPowered: false`) |
