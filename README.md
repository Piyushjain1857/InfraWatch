# InfraWatch AI

**Smarter Infrastructure. Safer Cities.**

InfraWatch AI is an enterprise-grade, AI-assisted Smart City Infrastructure Intelligence and Management Platform. It upgrades traditional civic grievance portals into a closed-loop urban operations system combining multimodal Gemini photo analysis, PostGIS spatial duplicate prevention, weighted 0–100 priority scoring, 12-stage lifecycle state governance, mobile-first field dispatch, automated SLA escalation, infrastructure asset QR registries, predictive maintenance risk scoring, bilingual English/Hindi support, and live Socket.IO + public transparency views.

---

## Core Capabilities

| Domain | Implemented Modules |
| --- | --- |
| **6-Role Access Architecture** | `CITIZEN`, `FIELD_WORKER`, `DEPARTMENT_MANAGER`, `ADMIN`, `SUPER_ADMIN`, `AUDITOR` (strictly read-only compliance verification) |
| **AI Decision Support (`@google/genai`)** | Multimodal damage detection from citizen photos, before/after repair comparison, contextual role-scoped Copilot assistant, automated EN/HI translation, predictive & report narratives, plus deterministic heuristic fallback when `AI_ENABLED=false` or `GEMINI_API_KEY` is omitted |
| **Geospatial Intelligence** | PostGIS `geography(Point, 4326)` columns + GiST spatial indexes (`ST_DWithin`, `ST_Distance`, `ST_SnapToGrid`) with automated Haversine SQL fallback when PostGIS extension is absent |
| **Duplicate Prevention** | Pre-submission radius + category + text + 64-bit dHash perceptual image similarity check, "Support Existing Complaint" boost, and manual Administrative Duplicate Review queue (never auto-merged) |
| **Priority Recommendation Engine** | Transparent 0–100 scoring across category severity, citizen support count, age, safety keywords, ward/asset vulnerability, department backlog, and SLA proximity, with audited admin override |
| **12-Stage Lifecycle State Machine** | Server-enforced transition graph (`SUBMITTED` → `UNDER_REVIEW` → `VERIFIED` → `ASSIGNED` → `IN_PROGRESS` → `REPAIR_COMPLETED` → `QUALITY_VERIFICATION` → `RESOLVED` → `REOPENED`, plus `DUPLICATE` / `REJECTED` / `CANCELLED`) while preserving simplified `PENDING` / `IN_PROGRESS` / `RESOLVED` summaries |
| **Field Worker Operations** | Mobile-first repair console with task queue, OpenStreetMap navigation links, Accept / Start / Pause / Progress / Complete flows, before/after photos, workload stats, and explicit opt-in shift location consent |
| **SLA & Escalation Engine** | Category/priority SLA policy rules (`CRITICAL` 4h, `HIGH` 24h, `MEDIUM` 72h, `LOW` 7d demo defaults), BullMQ + Redis repeatable worker with idempotent `SLAEscalation` keys and local `setInterval` fallback |
| **Asset Registry & QR Reporting** | City asset catalog (`ROAD`, `STREETLIGHT`, `DRAINAGE`, `TRAFFIC_SIGNAL`, etc.), inspection/maintenance history, scannable QR generation (`qrcode`), and public `/asset/:qrToken` complaint prefill |
| **Reporting & Real-Time UI** | Socket.IO live workspace updates + SSE/polling fallback, CSV & formatted PDF operational exports (`pdfkit`), offline IndexedDB complaint draft sync, Light/Dark/System theme parity, and public transparency portal |

---

## Strict Technology Stack

- **Frontend:** React 18, Vite, JavaScript ES6+, custom design-token CSS (no Tailwind/Bootstrap/TypeScript), React Router DOM, TanStack Query, Axios, Lucide React, Recharts, Leaflet (`leaflet.markercluster`, `leaflet.heat`), `socket.io-client`.
- **Backend:** Node.js (ES Modules), Express.js, Prisma ORM, Zod, Socket.IO, BullMQ, Redis (`ioredis`), Argon2id, Multer, Sharp, `qrcode`, `pdfkit`, Swagger UI (`swagger-ui-express`).
- **Database & Storage:** PostgreSQL 16 + PostGIS, Prisma migrations + custom SQL spatial/FTS migrations, Local filesystem storage adapter + S3 / Cloudflare R2-compatible adapter.
- **AI:** Server-side Google Gemini SDK (`@google/genai`) with Zod structured-output validation and `AIUsageLog` audit tracking.

---

## Quick Start (Local Development)

### Prerequisites

- Node.js `>= 20`
- PostgreSQL 16 (PostGIS optional locally; automatic Haversine SQL fallback activates if extension is unavailable)
- Redis 7+ (optional locally; BullMQ queues automatically fall back to local interval SLA checks when `REDIS_URL` is omitted or unreachable)

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment

Copy `backend/.env.example` to `backend/.env` and customize secrets, DB URL, optional `REDIS_URL`, and optional `GEMINI_API_KEY`:

```bash
cp backend/.env.example backend/.env
```

Ensure `frontend/.env` points to your backend origin (default port `5001` on macOS where AirPlay occupies `5000`):

```env
VITE_API_URL=http://localhost:5001/api/v1
```

### 3. Migrate & Seed Database

```bash
npm run db:generate
npm run db:migrate:deploy
npm run db:seed
```

To load realistic non-production demonstration data across all 6 roles, wards, assets, work orders, duplicate candidates, and SLA escalations (guarded by `NODE_ENV !== 'production'` or `ALLOW_DEMO_SEED=true`):

```bash
npm run db:seed:demo
```

### 4. Start Application

```bash
npm run dev
```

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5001/api/v1`
- Swagger UI (non-production): `http://localhost:5001/api-docs`
- OpenAPI 3.0 Spec: `http://localhost:5001/api/v1/openapi.json`

---

## Full Stack via Docker Compose (PostgreSQL + PostGIS + Redis)

```bash
docker compose up --build
```

- Web Portal & API Reverse Proxy: `http://localhost:8080`
- Direct API port: `http://localhost:5001`

---

## Verification Commands

```bash
npm run lint          # ESLint across backend + frontend
npm test              # Backend integration/security tests + Frontend Vitest suite
npm run build         # Production Vite bundle check
```

---

## Further Documentation

- [System Architecture](docs/ARCHITECTURE.md)
- [Database Schema, PostGIS & Backups](docs/DATABASE.md)
- [Security Posture & Threat Controls](docs/SECURITY.md)
- [Deployment Guide, Limits & Demo Walkthrough](docs/DEPLOYMENT.md)
