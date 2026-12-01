# Database Architecture, PostGIS & Backup Strategy

## 1. Entity Relationship Overview

The Prisma schema (`backend/prisma/schema.prisma`) models 6 distinct user roles, spatial administrative hierarchies, multi-stage civic workflows, AI governance logs, and immutable audit trails across PostgreSQL 16 + PostGIS:

```mermaid
erDiagram
    User ||--o{ Session : "holds"
    User ||--o{ Complaint : "submits"
    User ||--o| FieldWorkerProfile : "extends"
    Role ||--o{ RolePermission : "grants"
    Permission ||--o{ RolePermission : "bound_to"
    GeographicZone ||--o{ Ward : "contains"
    Department ||--o{ Complaint : "handles"
    ComplaintCategory ||--o{ Complaint : "classifies"
    InfrastructureAsset ||--o{ Complaint : "linked_to"
    Complaint ||--o{ ComplaintImage : "evidenced_by"
    Complaint ||--o{ ComplaintStatusHistory : "audited_in"
    Complaint ||--o{ ComplaintSupport : "supported_by"
    Complaint ||--o{ WorkOrder : "repaired_via"
    WorkOrder ||--o{ WorkOrderActivity : "logs"
    Complaint ||--o{ SLAEscalation : "escalated_as"
    Complaint ||--o{ AIAnalysis : "advised_by"
    InfrastructureAsset ||--o{ AssetInspection : "inspected_by"
    InfrastructureAsset ||--o{ MaintenanceRecord : "serviced_in"
```

---

## 2. Migrations & Spatial Indexing

1. **`20261130165000_infrawatch_v2` (Prisma Migration):** Creates core relational schema, enums (`UserRole`, `ComplaintLifecycleStatus`, `WorkOrderStatus`, `AssetCategory`, `AssetCondition`, `DuplicateStatus`, `AIAnalysisType`, `AIReviewStatus`, `NotificationType`), indexes, and foreign-key constraints.
2. **`20261130170000_postgis_geospatial` (Custom SQL Migration):**
   - Attempts `CREATE EXTENSION IF NOT EXISTS postgis;` gracefully inside a `DO $$ ... EXCEPTION` block.
   - When PostGIS is available:
     - Adds `location geography(Point, 4326)` columns to `Complaint`, `InfrastructureAsset`, `GeographicZone`, `Ward`, and `FieldWorkerProfile`.
     - Installs trigger `sync_point_geography_from_lat_lng()` to keep `location` synchronized automatically with `(latitude, longitude)` inserts/updates.
     - Creates GiST spatial indexes (`Complaint_location_gix`, `InfrastructureAsset_location_gix`, `Ward_location_gix`, etc.).
   - Always creates GIN full-text search index `Complaint_search_fts_idx` on `title || ' ' || description || ' ' || locality || ' ' || city`.

---

## 3. Data Integrity & Indexing Highlights

- **Perceptual Image Deduplication:** `ComplaintImage.perceptualHash` stores a 64-bit hex dHash computed via Sharp (`9x8` grayscale resize) to compare citizen uploads safely without re-running heavy vision inference on every candidate.
- **Idempotent Background Escalations:** `SLAEscalation.idempotencyKey` (`unique`) guarantees repeated BullMQ retries or multi-worker sweeps never emit duplicate SLA alerts for the same complaint deadline window (`P2002` safely ignored).
- **Tamper-Evident Logs:** `AuditLog`, `SecurityEvent`, `AIUsageLog`, and `ComplaintStatusHistory` append records transactionally with IP/actor attribution.

---

## 4. Backup, Restore & Disaster Recovery

- **Automated Logical Backups (Recommended Daily):**

```bash
pg_dump --format=custom --no-owner --no-privileges \
  "$DATABASE_URL" > "infrawatch-$(date +%Y%m%d).dump"
```

- **Point-in-Time Recovery (Managed PostgreSQL / Neon / RDS):** Enable WAL archiving + 7–30 day PITR retention window alongside object-storage bucket versioning on Cloudflare R2 (`R2_BUCKET_NAME`) so uploaded before/after evidence cannot be orphaned by partial rollbacks.
- **Safe Restoration Verification:** Restore dumps into an isolated staging database (`infrawatch_staging`), verify `npx prisma migrate status` and row counts, and inspect PostGIS GiST index health before promoting.
