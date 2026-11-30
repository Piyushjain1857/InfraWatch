# InfraWatch — Smart Infrastructure Monitoring System

**Tagline:** *Report. Monitor. Resolve.*

InfraWatch is a full-stack civic infrastructure reporting, triage, geospatial monitoring, and resolution tracking platform connecting citizens with municipal infrastructure departments.

---

## Architecture & Technology Stack

- **Frontend:** React 18, Vite, JavaScript (ES6+), Regular CSS (custom civic design tokens), React Router DOM, Axios, Lucide React, Recharts, Leaflet + OpenStreetMap (`leaflet.markercluster`)
- **Backend:** Node.js, Express.js (ES Modules), REST API (`/api/v1`), Prisma ORM, Zod validation, Multer + Sharp (magic-byte inspection, image re-encoding, EXIF stripping), Argon2id password hashing, Swagger/OpenAPI
- **Database:** PostgreSQL (local PostgreSQL 15/16+ or cloud Neon PostgreSQL)
- **Storage:** Private local filesystem (`UPLOAD_DIR`) for development; S3-compatible object storage (`STORAGE_PROVIDER=s3`) for production

---

## Project Structure

```text
InfraWatch/
├── frontend/
│   ├── src/
│   │   ├── components/    # Reusable dialogs, responsive tables, Leaflet maps, badges
│   │   ├── pages/         # Public, auth, citizen, admin, and super-admin views
│   │   ├── layouts/       # PublicLayout and DashboardLayout (with mobile drawer)
│   │   ├── context/       # AuthContext, NotificationContext (SSE + polling), ToastContext
│   │   ├── services/      # Axios client with in-memory CSRF + auto token refresh
│   │   ├── hooks/         # useDebounce
│   │   ├── styles/        # tokens.css, global.css, components.css
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── package.json
│   └── .env.example
├── backend/
│   ├── src/
│   │   ├── controllers/
│   │   ├── routes/
│   │   ├── middleware/
│   │   ├── services/
│   │   ├── validators/
│   │   ├── utils/
│   │   ├── app.js
│   │   └── server.js
│   ├── prisma/
│   │   ├── schema.prisma
│   │   ├── migrations/
│   │   └── seed.js
│   ├── tests/
│   ├── package.json
│   └── .env.example
├── docker-compose.yml
├── .gitignore
├── package.json
└── README.md
```

---

## Local Development Setup

### 1. Install Prerequisites (Node.js & PostgreSQL)

#### macOS (Homebrew)
```bash
brew install node@22 postgresql@16
brew services start postgresql@16
```

#### Windows
1. Install Node.js LTS (>= 20) from https://nodejs.org/
2. Install PostgreSQL 16 from https://www.postgresql.org/download/windows/ (remember the `postgres` password you choose during setup, or run Docker Desktop with `docker compose up -d`).

#### Linux (Ubuntu / Debian)
```bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs postgresql postgresql-contrib
sudo systemctl enable --now postgresql
```

#### Optional: Docker Compose for PostgreSQL
```bash
docker compose up -d
```
This starts PostgreSQL 16 on `localhost:5432` with database `infrawatch`, user `infrawatch`, and password `infrawatch_dev_password`.

---

### 2. Install Project Dependencies
From the repository root:
```bash
npm install
```

### 3. Create the PostgreSQL Database
If using local PostgreSQL directly (not Docker):
```bash
psql -U postgres -c "CREATE DATABASE infrawatch;"
```
*(On macOS Homebrew, replace `-U postgres` with your macOS username if `postgres` role does not exist.)*

### 4. Configure Environment Variables
Copy the example environment files and populate secrets:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Generate strong random secrets (32+ bytes) for `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, and `CSRF_SECRET` in `backend/.env`:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Configure `DATABASE_URL` and initial Super Administrator credentials in `backend/.env`:
```env
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/infrawatch?schema=public
SUPER_ADMIN_EMAIL=superadmin@infrawatch.gov
SUPER_ADMIN_PASSWORD=ChooseAStrongPassword!2026
```

### 5. Run Prisma Client Generation & Database Migrations
```bash
npm run db:generate
npm run db:migrate
```

### 6. Seed Default Categories, Departments & Initial Super Administrator
```bash
npm run db:seed
```
This idempotently seeds:
- **11 Infrastructure Categories** (Damaged roads, Potholes, Broken streetlights, Blocked drains, Water leakage, Garbage accumulation, Damaged footpaths, Damaged public facilities, Traffic signal problems, Sewerage problems, Other infrastructure issues)
- **6 Municipal Departments** (Road Maintenance, Electricity, Water Supply, Sanitation, Public Works, Municipal Infrastructure)
- **Default Platform Settings**
- **Initial Super Administrator** (only if `SUPER_ADMIN_EMAIL` and `SUPER_ADMIN_PASSWORD` are set in `.env`; no fake complaints or random users are generated).

### 7. Start Frontend & Backend
```bash
npm run dev
```

### 8. Access the Application
- **Frontend:** http://localhost:5173
- **Backend API:** http://localhost:5000/api/v1/health
- **Swagger / OpenAPI Docs (development mode):** http://localhost:5000/api-docs

---

## Automated Tests

Ensure a test PostgreSQL database exists (default `infrawatch_test`, or set `TEST_DATABASE_URL`):
```bash
psql -U postgres -c "CREATE DATABASE infrawatch_test;"
```

Run both backend and frontend test suites:
```bash
npm test
```

Run individually:
```bash
npm run test:backend
npm run test:frontend
```

---

## Security Mechanisms Implemented

1. **Authentication & Sessions:** Argon2id password hashing, short-lived `HttpOnly` JWT access cookies (15m) + rotating `HttpOnly` refresh cookies (7d), automatic refresh-token family revocation on reuse detection, account lockout after 5 failed logins, single-use SHA-256 hashed password reset tokens.
2. **CSRF Protection:** HMAC-signed double-submit CSRF tokens verified with `crypto.timingSafeEqual` + strict CORS and `Origin` allowlist checks on all cookie-authenticated mutations. No tokens or records stored in `localStorage`.
3. **Authorization & IDOR Prevention:** Server-side role guards (`CITIZEN`, `ADMIN`, `SUPER_ADMIN`), ownership verification on complaint details/history/images/feedback, immutable status history, and protection against deactivating/demoting the last active `SUPER_ADMIN`.
4. **File Upload Hardening:** Memory-buffered Multer uploads (max 5 files, 5 MB each), binary magic-byte inspection (`JPEG`, `PNG`, `WebP`), `sharp` pixel-bound verification & re-encoding with EXIF/GPS metadata stripped, randomized UUID filenames, path-traversal protection, private storage with authorized retrieval (`X-Content-Type-Options: nosniff`).
5. **API & DB Safety:** Helmet headers, rate limiting (`authLimiter`, `apiLimiter`, `uploadLimiter`), Zod schema validation preventing mass assignment, Prisma parameterized queries, transaction boundaries around complaint creation/updates/audit logs/notifications, and CSV formula-injection escaping.

---

## Deployment Readiness (Neon + Render + Vercel + S3)

1. **PostgreSQL (Neon):**
   - Provision a Neon PostgreSQL database and set `DATABASE_URL` in Render backend environment variables (`?sslmode=require`).
   - Run `npm run db:migrate:deploy` and `npm run db:seed` in your release step.
2. **Backend (Render Web Service):**
   - Root/build command: `npm install && npm run db:generate && npm run db:migrate:deploy`
   - Start command: `npm run start`
   - Health check path: `/api/v1/health`
   - Set `NODE_ENV=production`, `FRONTEND_URL=https://your-frontend-domain.vercel.app`, `COOKIE_SAME_SITE=none`, `STORAGE_PROVIDER=s3`, and S3 credentials (`S3_ENDPOINT`, `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`).
3. **Frontend (Vercel or Render Static Site):**
   - Build command: `npm --workspace=frontend run build`
   - Output directory: `frontend/dist`
   - Set `VITE_API_URL=https://your-backend.onrender.com/api/v1`.

---

## Troubleshooting

- **`Invalid environment configuration: DATABASE_URL: Required`**: Ensure `backend/.env` exists and `DATABASE_URL`, `JWT_ACCESS_SECRET`, and `JWT_REFRESH_SECRET` (32+ chars) are configured.
- **PostgreSQL connection refused (`P1001`)**: Verify PostgreSQL service is running (`pg_isready`) and matches port `5432` in `DATABASE_URL`.
- **Port 5000 already in use on macOS (`EADDRINUSE :::5000`)**: macOS AirPlay Receiver (`ControlCenter`) listens on port `5000` by default. Either disable AirPlay Receiver in macOS System Settings or set `PORT=5001` in `backend/.env` (and update `VITE_API_URL=http://localhost:5001/api/v1` in `frontend/.env` and `frontend/vite.config.js` proxy target).
- **Cross-origin cookie issues in production**: Verify `FRONTEND_URL` matches the exact deployed frontend origin (`https://...`) and `NODE_ENV=production` / `COOKIE_SAME_SITE=none` over HTTPS.
- **Map tiles not visible**: Confirm internet access to `tile.openstreetmap.org` and that Leaflet CSS is bundled without CSP blocks.
