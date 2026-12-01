# Deployment Guide, Hosting Limitations & Demo Walkthrough

## 1. Recommended Cloud Topology & Service Constraints

| Component | Recommended Host | Key Requirements & Limitations |
| --- | --- | --- |
| **Frontend SPA** | **Vercel** or **Cloudflare Pages** | Build command `npm run build`, output `frontend/dist`. Add SPA rewrite (`/(.*) -> /index.html`). Set `VITE_API_URL` to your HTTPS backend `/api/v1` origin. Cross-origin cookie auth requires HTTPS + matching `COOKIE_SAME_SITE=none` and `ALLOWED_ORIGINS` on backend. |
| **Backend API + Socket.IO** | **Render Web Service**, **Fly.io**, or **Railway** | **Do not deploy the Express backend to Vercel Serverless Functions** (Socket.IO long-lived WebSockets, BullMQ background loops, and Sharp native binaries require a persistent Node process). Run `npx prisma migrate deploy && node prisma/seed.js && node src/server.js`. |
| **PostgreSQL + PostGIS** | **Neon**, **Supabase PostgreSQL**, or **RDS PostgreSQL** | Verify `postgis` is supported (`postgis/postgis` or Neon/Supabase with PostGIS enabled). If deploying onto a plain Postgres host without PostGIS, InfraWatch's SQL migration skips the extension cleanly and `geoService.js` switches to Haversine calculations automatically. |
| **Redis (Cache + BullMQ)** | **Upstash Redis** or **Render Key Value** | Supports `rediss://` TLS URLs via `ioredis`. Note: Upstash free tiers enforce daily command limits (~10k/day); increase `SLA_CHECK_INTERVAL_MS` (e.g. `300000` / 5 min) in low-traffic environments to conserve Redis commands. |
| **Media Object Storage** | **Cloudflare R2** or **AWS S3** | Ephemeral PaaS disks wipe `uploads/` on redeploy. Set `STORAGE_PROVIDER=r2` along with `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `R2_BUCKET_NAME`. |

---

## 2. Production Environment Checklist

Before enabling live public traffic:

1. Generate strong 64-character random secrets for `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CSRF_SECRET`, and `MFA_ENCRYPTION_KEY`.
2. Set `NODE_ENV=production` and leave `ALLOW_DEMO_SEED` unset so `demoSeed.js` cannot populate test credentials in production.
3. Set `ALLOWED_ORIGINS` strictly to your deployed HTTPS frontend origin(s).
4. Keep `GEMINI_API_KEY` strictly in backend secrets — **never** prefix it with `VITE_`.
5. Change the seeded `SUPER_ADMIN_PASSWORD` immediately and enable TOTP MFA under **Profile & MFA** (`REQUIRE_PRIVILEGED_MFA=true` recommended).

---

## 3. Guided Hackathon / Jury Demo Walkthrough

Seed local demonstration data first (`NODE_ENV=development`):

```bash
npm run db:migrate:deploy
npm run db:seed:demo
npm run dev
```

Demo account credentials seeded by `backend/prisma/demoSeed.js` (default demo password: `DemoPass#2026!`, or `DEMO_ACCOUNT_PASSWORD` if customized; Super Admin uses `SUPER_ADMIN_EMAIL` / `SUPER_ADMIN_PASSWORD` from `.env`):

| Role | Demo Account | Portal Route |
| --- | --- | --- |
| `CITIZEN` | `citizen.demo@infrawatch.local` | `/citizen` |
| `FIELD_WORKER` | `worker.roads@infrawatch.local` | `/worker` |
| `DEPARTMENT_MANAGER` | `manager.roads@infrawatch.local` | `/admin` (Dept Scoped) |
| `ADMIN` | `admin.demo@infrawatch.local` | `/admin` (City-Wide Command) |
| `AUDITOR` | `auditor.demo@infrawatch.local` | `/auditor` (Read-Only) |
| `SUPER_ADMIN` | *(from `SUPER_ADMIN_EMAIL`)* | `/admin/security`, `/admin/sla-zones`, `/admin/users` |

### End-to-End 5-Minute Presentation Flow

1. **Public Landing & Transparency (`/`, `/transparency`, `/issues-map`):** Highlight live KPI cards, Open Transparency charts, generalized privacy-safe markers, and EN/HI header toggle.
2. **Citizen AI Reporting & Duplicate Prevention (`citizen.demo@infrawatch.local` -> `/citizen/report`):** Upload a road/pothole image to inspect Gemini AI classification + editable description, review pre-submission nearby duplicate candidates, or submit to generate an auto-scored priority (`priorityScore` 0–100) and SLA deadline.
3. **Command Center, Duplicates & Dispatch (`admin.demo@infrawatch.local` -> `/admin`):** Inspect real-time KPIs, hotspot heatmap (`/admin/map`), duplicate adjudication (`/admin/duplicates`), predictive asset risk (`/admin/predictive`), and dispatch a work order (`/admin/work-orders` or complaint detail page).
4. **Mobile Field Worker Repair Execution (`worker.roads@infrawatch.local` -> `/worker`):** Toggle explicit location sharing consent, Accept task, Start (uploading before/on-site photo), Log Progress, and Complete with repair photograph.
5. **AI Before/After Verification & Resolution (`manager.roads@infrawatch.local` -> `/admin/complaints/:id`):** Run AI Repair Verification to compare before/progress/after photos, inspect supervisor evidence, and verify work order to transition complaint to `RESOLVED`.
6. **Compliance & Security Oversight (`auditor.demo@infrawatch.local` -> `/auditor`, `SUPER_ADMIN` -> `/admin/security`):** Demonstrate read-only timeline verification + CSV/PDF export in `/auditor/reports`, and live session revocation + TOTP MFA + runtime feature flag toggles in Super Admin.
