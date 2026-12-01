-- CreateEnum
CREATE TYPE "ComplaintLifecycleStatus" AS ENUM ('SUBMITTED', 'UNDER_REVIEW', 'VERIFIED', 'ASSIGNED', 'IN_PROGRESS', 'REPAIR_COMPLETED', 'QUALITY_VERIFICATION', 'RESOLVED', 'REOPENED', 'DUPLICATE', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "DuplicateReviewStatus" AS ENUM ('PENDING_REVIEW', 'CONFIRMED_DUPLICATE', 'DISMISSED');

-- CreateEnum
CREATE TYPE "WorkOrderStatus" AS ENUM ('ASSIGNED', 'ACCEPTED', 'IN_PROGRESS', 'PAUSED', 'COMPLETED', 'VERIFIED', 'REJECTED');

-- CreateEnum
CREATE TYPE "AssetCategory" AS ENUM ('ROAD', 'STREETLIGHT', 'DRAINAGE', 'TRAFFIC_SIGNAL', 'PUBLIC_PARK', 'WATER_PIPELINE', 'PUBLIC_BUILDING', 'FOOTPATH', 'SANITATION_FACILITY');

-- CreateEnum
CREATE TYPE "AssetCondition" AS ENUM ('GOOD', 'FAIR', 'POOR', 'CRITICAL', 'DECOMMISSIONED');

-- CreateEnum
CREATE TYPE "MaintenanceType" AS ENUM ('ROUTINE', 'CORRECTIVE', 'PREVENTIVE', 'EMERGENCY');

-- CreateEnum
CREATE TYPE "AIAnalysisType" AS ENUM ('DAMAGE_DETECTION', 'REPAIR_VERIFICATION', 'PRIORITY_EXPLANATION', 'TRANSLATION', 'PREDICTIVE_SUMMARY');

-- CreateEnum
CREATE TYPE "AIReviewStatus" AS ENUM ('PENDING_REVIEW', 'APPROVED', 'MODIFIED', 'REJECTED');

-- CreateEnum
CREATE TYPE "AIUsageStatus" AS ENUM ('SUCCESS', 'FALLBACK', 'FAILED', 'RATE_LIMITED');

-- CreateEnum
CREATE TYPE "SecuritySeverity" AS ENUM ('INFO', 'LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ImageType" ADD VALUE 'PROGRESS_EVIDENCE';
ALTER TYPE "ImageType" ADD VALUE 'SUPPORT_EVIDENCE';
ALTER TYPE "ImageType" ADD VALUE 'VERIFICATION_EVIDENCE';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'COMPLAINT_REOPENED';
ALTER TYPE "NotificationType" ADD VALUE 'COMPLAINT_SUPPORTED';
ALTER TYPE "NotificationType" ADD VALUE 'WORK_ORDER_ASSIGNED';
ALTER TYPE "NotificationType" ADD VALUE 'WORK_ORDER_UPDATED';
ALTER TYPE "NotificationType" ADD VALUE 'SLA_WARNING';
ALTER TYPE "NotificationType" ADD VALUE 'SLA_BREACHED';
ALTER TYPE "NotificationType" ADD VALUE 'DUPLICATE_DETECTED';
ALTER TYPE "NotificationType" ADD VALUE 'REPAIR_VERIFICATION_READY';
ALTER TYPE "NotificationType" ADD VALUE 'SECURITY_ALERT';

-- AlterEnum
ALTER TYPE "StorageProvider" ADD VALUE 'R2';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "UserRole" ADD VALUE 'FIELD_WORKER';
ALTER TYPE "UserRole" ADD VALUE 'DEPARTMENT_MANAGER';
ALTER TYPE "UserRole" ADD VALUE 'AUDITOR';

-- AlterTable
ALTER TABLE "AuditLog" ADD COLUMN     "correlationId" VARCHAR(64);

-- AlterTable
ALTER TABLE "Complaint" ADD COLUMN     "aiRecommendedPriority" "ComplaintPriority",
ADD COLUMN     "assetId" UUID,
ADD COLUMN     "deletedAt" TIMESTAMP(3),
ADD COLUMN     "escalationLevel" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "isDemoData" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "lifecycleStatus" "ComplaintLifecycleStatus" NOT NULL DEFAULT 'SUBMITTED',
ADD COLUMN     "originalLanguage" VARCHAR(10) NOT NULL DEFAULT 'en',
ADD COLUMN     "priorityFactors" JSONB,
ADD COLUMN     "priorityOverriddenById" UUID,
ADD COLUMN     "priorityOverrideReason" VARCHAR(500),
ADD COLUMN     "priorityScore" INTEGER NOT NULL DEFAULT 40,
ADD COLUMN     "slaBreachedAt" TIMESTAMP(3),
ADD COLUMN     "slaDueAt" TIMESTAMP(3),
ADD COLUMN     "slaPolicyId" UUID,
ADD COLUMN     "supportCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "translatedDescription" TEXT,
ADD COLUMN     "translatedTitle" VARCHAR(200),
ADD COLUMN     "verifiedAt" TIMESTAMP(3),
ADD COLUMN     "verifiedById" UUID,
ADD COLUMN     "wardId" UUID,
ADD COLUMN     "zoneId" UUID;

-- AlterTable
ALTER TABLE "ComplaintCategory" ADD COLUMN     "code" VARCHAR(60),
ADD COLUMN     "defaultDepartmentId" UUID;

-- AlterTable
ALTER TABLE "ComplaintImage" ADD COLUMN     "height" INTEGER,
ADD COLUMN     "perceptualHash" VARCHAR(64),
ADD COLUMN     "width" INTEGER,
ADD COLUMN     "workOrderId" UUID;

-- AlterTable
ALTER TABLE "ComplaintStatusHistory" ADD COLUMN     "evidenceImageIds" JSONB,
ADD COLUMN     "fromLifecycleStatus" "ComplaintLifecycleStatus",
ADD COLUMN     "toLifecycleStatus" "ComplaintLifecycleStatus";

-- AlterTable
ALTER TABLE "Department" ADD COLUMN     "code" VARCHAR(30);

-- AlterTable
ALTER TABLE "Feedback" ADD COLUMN     "reopenRequested" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "satisfactionConfirmed" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "surveyResponses" JSONB;

-- AlterTable
ALTER TABLE "RefreshToken" ADD COLUMN     "sessionId" UUID;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "mfaBackupCodes" JSONB,
ADD COLUMN     "mfaEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "mfaSecret" VARCHAR(255),
ADD COLUMN     "mfaVerifiedAt" TIMESTAMP(3),
ADD COLUMN     "preferredLocale" VARCHAR(10) NOT NULL DEFAULT 'en',
ADD COLUMN     "roleId" UUID,
ADD COLUMN     "wardId" UUID;

-- CreateTable
CREATE TABLE "Role" (
    "id" UUID NOT NULL,
    "code" "UserRole" NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "description" VARCHAR(400),
    "isSystem" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Permission" (
    "id" UUID NOT NULL,
    "code" VARCHAR(100) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" VARCHAR(400),
    "module" VARCHAR(60) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Permission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RolePermission" (
    "id" UUID NOT NULL,
    "roleId" UUID NOT NULL,
    "permissionId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RolePermission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GeographicZone" (
    "id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "description" VARCHAR(500),
    "city" VARCHAR(100) NOT NULL,
    "state" VARCHAR(100) NOT NULL,
    "centerLat" DOUBLE PRECISION NOT NULL,
    "centerLng" DOUBLE PRECISION NOT NULL,
    "boundaryGeoJson" JSONB,
    "departmentId" UUID,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GeographicZone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Ward" (
    "id" UUID NOT NULL,
    "zoneId" UUID,
    "name" VARCHAR(120) NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "wardNumber" INTEGER,
    "city" VARCHAR(100) NOT NULL,
    "state" VARCHAR(100) NOT NULL,
    "centerLat" DOUBLE PRECISION NOT NULL,
    "centerLng" DOUBLE PRECISION NOT NULL,
    "radiusMeters" INTEGER NOT NULL DEFAULT 1500,
    "boundaryGeoJson" JSONB,
    "population" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Ward_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ComplaintSupport" (
    "id" UUID NOT NULL,
    "complaintId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "comment" VARCHAR(500),
    "evidenceImageId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ComplaintSupport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ComplaintDuplicate" (
    "id" UUID NOT NULL,
    "sourceComplaintId" UUID NOT NULL,
    "targetComplaintId" UUID NOT NULL,
    "similarityScore" DOUBLE PRECISION NOT NULL,
    "distanceMeters" DOUBLE PRECISION,
    "reasons" JSONB NOT NULL,
    "status" "DuplicateReviewStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
    "reviewedById" UUID,
    "reviewedAt" TIMESTAMP(3),
    "reviewNote" VARCHAR(500),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ComplaintDuplicate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FieldWorkerProfile" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "badgeNumber" VARCHAR(40) NOT NULL,
    "specialization" VARCHAR(120),
    "skills" JSONB,
    "vehicleCode" VARCHAR(40),
    "zoneId" UUID,
    "maxActiveTasks" INTEGER NOT NULL DEFAULT 5,
    "isAvailable" BOOLEAN NOT NULL DEFAULT true,
    "locationConsentGranted" BOOLEAN NOT NULL DEFAULT false,
    "lastKnownLat" DOUBLE PRECISION,
    "lastKnownLng" DOUBLE PRECISION,
    "lastLocationUpdatedAt" TIMESTAMP(3),
    "completedTasksCount" INTEGER NOT NULL DEFAULT 0,
    "avgCompletionHours" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FieldWorkerProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkOrder" (
    "id" UUID NOT NULL,
    "workOrderNumber" VARCHAR(36) NOT NULL,
    "complaintId" UUID NOT NULL,
    "departmentId" UUID NOT NULL,
    "assignedWorkerId" UUID NOT NULL,
    "assignedById" UUID NOT NULL,
    "status" "WorkOrderStatus" NOT NULL DEFAULT 'ASSIGNED',
    "instructions" TEXT,
    "difficultyNotes" TEXT,
    "completionRemarks" TEXT,
    "estimatedHours" DOUBLE PRECISION,
    "dueAt" TIMESTAMP(3),
    "acceptedAt" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "pausedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "verifiedAt" TIMESTAMP(3),
    "verifiedById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkOrderActivity" (
    "id" UUID NOT NULL,
    "workOrderId" UUID NOT NULL,
    "actorId" UUID NOT NULL,
    "action" VARCHAR(80) NOT NULL,
    "previousStatus" "WorkOrderStatus",
    "newStatus" "WorkOrderStatus",
    "remarks" VARCHAR(1000),
    "evidenceImageIds" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkOrderActivity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InfrastructureAsset" (
    "id" UUID NOT NULL,
    "assetCode" VARCHAR(40) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "category" "AssetCategory" NOT NULL,
    "departmentId" UUID,
    "wardId" UUID,
    "zoneId" UUID,
    "address" VARCHAR(300) NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "installationDate" TIMESTAMP(3),
    "condition" "AssetCondition" NOT NULL DEFAULT 'GOOD',
    "qrToken" VARCHAR(64) NOT NULL,
    "lastInspectedAt" TIMESTAMP(3),
    "nextMaintenanceAt" TIMESTAMP(3),
    "specifications" JSONB,
    "isDemoData" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "InfrastructureAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AssetInspection" (
    "id" UUID NOT NULL,
    "assetId" UUID NOT NULL,
    "inspectorId" UUID NOT NULL,
    "condition" "AssetCondition" NOT NULL,
    "findings" TEXT NOT NULL,
    "recommendedAction" VARCHAR(500),
    "inspectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AssetInspection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MaintenanceRecord" (
    "id" UUID NOT NULL,
    "assetId" UUID NOT NULL,
    "complaintId" UUID,
    "performedById" UUID,
    "maintenanceType" "MaintenanceType" NOT NULL DEFAULT 'CORRECTIVE',
    "summary" TEXT NOT NULL,
    "costEstimate" DOUBLE PRECISION,
    "performedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "nextScheduledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MaintenanceRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SLAPolicy" (
    "id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "categoryId" UUID,
    "departmentId" UUID,
    "priority" "ComplaintPriority" NOT NULL,
    "responseTargetMinutes" INTEGER NOT NULL,
    "resolutionTargetMinutes" INTEGER NOT NULL,
    "escalationThresholdPct" INTEGER NOT NULL DEFAULT 80,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SLAPolicy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SLAEscalation" (
    "id" UUID NOT NULL,
    "complaintId" UUID NOT NULL,
    "slaPolicyId" UUID,
    "level" INTEGER NOT NULL DEFAULT 1,
    "reason" VARCHAR(500) NOT NULL,
    "notifiedUserIds" JSONB NOT NULL,
    "idempotencyKey" VARCHAR(160) NOT NULL,
    "escalatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SLAEscalation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIAnalysis" (
    "id" UUID NOT NULL,
    "complaintId" UUID,
    "analysisType" "AIAnalysisType" NOT NULL,
    "model" VARCHAR(80) NOT NULL,
    "promptVersion" VARCHAR(30) NOT NULL DEFAULT 'v1',
    "structuredResult" JSONB NOT NULL,
    "confidence" DOUBLE PRECISION,
    "humanReviewRequired" BOOLEAN NOT NULL DEFAULT false,
    "humanReviewed" BOOLEAN NOT NULL DEFAULT false,
    "reviewStatus" "AIReviewStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
    "reviewedById" UUID,
    "reviewedAt" TIMESTAMP(3),
    "reviewNote" VARCHAR(500),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AIAnalysis_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIConversation" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "roleContext" "UserRole" NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "messages" JSONB NOT NULL,
    "lastMessageAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AIConversation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AIUsageLog" (
    "id" UUID NOT NULL,
    "userId" UUID,
    "feature" VARCHAR(80) NOT NULL,
    "model" VARCHAR(80) NOT NULL,
    "status" "AIUsageStatus" NOT NULL,
    "inputTokens" INTEGER,
    "outputTokens" INTEGER,
    "latencyMs" INTEGER,
    "errorCode" VARCHAR(80),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AIUsageLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "familyId" UUID NOT NULL,
    "deviceInfo" VARCHAR(200),
    "userAgent" VARCHAR(300),
    "ipAddress" VARCHAR(64),
    "mfaVerified" BOOLEAN NOT NULL DEFAULT false,
    "lastActiveAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revokedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SecurityEvent" (
    "id" UUID NOT NULL,
    "userId" UUID,
    "eventType" VARCHAR(80) NOT NULL,
    "severity" "SecuritySeverity" NOT NULL DEFAULT 'INFO',
    "ipAddress" VARCHAR(64),
    "userAgent" VARCHAR(300),
    "details" JSONB,
    "resolved" BOOLEAN NOT NULL DEFAULT false,
    "resolvedById" UUID,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SecurityEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Role_code_key" ON "Role"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Role_name_key" ON "Role"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Permission_code_key" ON "Permission"("code");

-- CreateIndex
CREATE INDEX "RolePermission_permissionId_idx" ON "RolePermission"("permissionId");

-- CreateIndex
CREATE UNIQUE INDEX "RolePermission_roleId_permissionId_key" ON "RolePermission"("roleId", "permissionId");

-- CreateIndex
CREATE UNIQUE INDEX "GeographicZone_name_key" ON "GeographicZone"("name");

-- CreateIndex
CREATE UNIQUE INDEX "GeographicZone_code_key" ON "GeographicZone"("code");

-- CreateIndex
CREATE INDEX "GeographicZone_city_isActive_idx" ON "GeographicZone"("city", "isActive");

-- CreateIndex
CREATE INDEX "GeographicZone_departmentId_idx" ON "GeographicZone"("departmentId");

-- CreateIndex
CREATE UNIQUE INDEX "Ward_code_key" ON "Ward"("code");

-- CreateIndex
CREATE INDEX "Ward_city_isActive_idx" ON "Ward"("city", "isActive");

-- CreateIndex
CREATE INDEX "Ward_zoneId_idx" ON "Ward"("zoneId");

-- CreateIndex
CREATE INDEX "ComplaintSupport_userId_createdAt_idx" ON "ComplaintSupport"("userId", "createdAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "ComplaintSupport_complaintId_userId_key" ON "ComplaintSupport"("complaintId", "userId");

-- CreateIndex
CREATE INDEX "ComplaintDuplicate_status_similarityScore_idx" ON "ComplaintDuplicate"("status", "similarityScore" DESC);

-- CreateIndex
CREATE INDEX "ComplaintDuplicate_targetComplaintId_idx" ON "ComplaintDuplicate"("targetComplaintId");

-- CreateIndex
CREATE UNIQUE INDEX "ComplaintDuplicate_sourceComplaintId_targetComplaintId_key" ON "ComplaintDuplicate"("sourceComplaintId", "targetComplaintId");

-- CreateIndex
CREATE UNIQUE INDEX "FieldWorkerProfile_userId_key" ON "FieldWorkerProfile"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "FieldWorkerProfile_badgeNumber_key" ON "FieldWorkerProfile"("badgeNumber");

-- CreateIndex
CREATE INDEX "FieldWorkerProfile_isAvailable_zoneId_idx" ON "FieldWorkerProfile"("isAvailable", "zoneId");

-- CreateIndex
CREATE UNIQUE INDEX "WorkOrder_workOrderNumber_key" ON "WorkOrder"("workOrderNumber");

-- CreateIndex
CREATE INDEX "WorkOrder_assignedWorkerId_status_idx" ON "WorkOrder"("assignedWorkerId", "status");

-- CreateIndex
CREATE INDEX "WorkOrder_departmentId_status_idx" ON "WorkOrder"("departmentId", "status");

-- CreateIndex
CREATE INDEX "WorkOrder_complaintId_idx" ON "WorkOrder"("complaintId");

-- CreateIndex
CREATE INDEX "WorkOrder_dueAt_idx" ON "WorkOrder"("dueAt");

-- CreateIndex
CREATE INDEX "WorkOrderActivity_workOrderId_createdAt_idx" ON "WorkOrderActivity"("workOrderId", "createdAt" ASC);

-- CreateIndex
CREATE UNIQUE INDEX "InfrastructureAsset_assetCode_key" ON "InfrastructureAsset"("assetCode");

-- CreateIndex
CREATE UNIQUE INDEX "InfrastructureAsset_qrToken_key" ON "InfrastructureAsset"("qrToken");

-- CreateIndex
CREATE INDEX "InfrastructureAsset_category_condition_idx" ON "InfrastructureAsset"("category", "condition");

-- CreateIndex
CREATE INDEX "InfrastructureAsset_departmentId_idx" ON "InfrastructureAsset"("departmentId");

-- CreateIndex
CREATE INDEX "InfrastructureAsset_wardId_idx" ON "InfrastructureAsset"("wardId");

-- CreateIndex
CREATE INDEX "InfrastructureAsset_latitude_longitude_idx" ON "InfrastructureAsset"("latitude", "longitude");

-- CreateIndex
CREATE INDEX "AssetInspection_assetId_inspectedAt_idx" ON "AssetInspection"("assetId", "inspectedAt" DESC);

-- CreateIndex
CREATE INDEX "MaintenanceRecord_assetId_performedAt_idx" ON "MaintenanceRecord"("assetId", "performedAt" DESC);

-- CreateIndex
CREATE INDEX "MaintenanceRecord_complaintId_idx" ON "MaintenanceRecord"("complaintId");

-- CreateIndex
CREATE INDEX "SLAPolicy_priority_isActive_idx" ON "SLAPolicy"("priority", "isActive");

-- CreateIndex
CREATE UNIQUE INDEX "SLAPolicy_categoryId_priority_key" ON "SLAPolicy"("categoryId", "priority");

-- CreateIndex
CREATE UNIQUE INDEX "SLAEscalation_idempotencyKey_key" ON "SLAEscalation"("idempotencyKey");

-- CreateIndex
CREATE INDEX "SLAEscalation_complaintId_escalatedAt_idx" ON "SLAEscalation"("complaintId", "escalatedAt" DESC);

-- CreateIndex
CREATE INDEX "AIAnalysis_complaintId_analysisType_createdAt_idx" ON "AIAnalysis"("complaintId", "analysisType", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "AIAnalysis_reviewStatus_humanReviewRequired_idx" ON "AIAnalysis"("reviewStatus", "humanReviewRequired");

-- CreateIndex
CREATE INDEX "AIConversation_userId_lastMessageAt_idx" ON "AIConversation"("userId", "lastMessageAt" DESC);

-- CreateIndex
CREATE INDEX "AIUsageLog_feature_createdAt_idx" ON "AIUsageLog"("feature", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "AIUsageLog_userId_createdAt_idx" ON "AIUsageLog"("userId", "createdAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "Session_familyId_key" ON "Session"("familyId");

-- CreateIndex
CREATE INDEX "Session_userId_revokedAt_idx" ON "Session"("userId", "revokedAt");

-- CreateIndex
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");

-- CreateIndex
CREATE INDEX "SecurityEvent_eventType_createdAt_idx" ON "SecurityEvent"("eventType", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "SecurityEvent_severity_resolved_createdAt_idx" ON "SecurityEvent"("severity", "resolved", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "SecurityEvent_userId_createdAt_idx" ON "SecurityEvent"("userId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "AuditLog_correlationId_idx" ON "AuditLog"("correlationId");

-- CreateIndex
CREATE INDEX "Complaint_lifecycleStatus_priorityScore_idx" ON "Complaint"("lifecycleStatus", "priorityScore" DESC);

-- CreateIndex
CREATE INDEX "Complaint_wardId_status_idx" ON "Complaint"("wardId", "status");

-- CreateIndex
CREATE INDEX "Complaint_assetId_idx" ON "Complaint"("assetId");

-- CreateIndex
CREATE INDEX "Complaint_latitude_longitude_idx" ON "Complaint"("latitude", "longitude");

-- CreateIndex
CREATE INDEX "Complaint_slaDueAt_status_idx" ON "Complaint"("slaDueAt", "status");

-- CreateIndex
CREATE INDEX "Complaint_isDemoData_idx" ON "Complaint"("isDemoData");

-- CreateIndex
CREATE UNIQUE INDEX "ComplaintCategory_code_key" ON "ComplaintCategory"("code");

-- CreateIndex
CREATE INDEX "ComplaintImage_workOrderId_idx" ON "ComplaintImage"("workOrderId");

-- CreateIndex
CREATE UNIQUE INDEX "Department_code_key" ON "Department"("code");

-- CreateIndex
CREATE INDEX "RefreshToken_sessionId_idx" ON "RefreshToken"("sessionId");

-- CreateIndex
CREATE INDEX "User_wardId_idx" ON "User"("wardId");

-- AddForeignKey
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "Permission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_wardId_fkey" FOREIGN KEY ("wardId") REFERENCES "Ward"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GeographicZone" ADD CONSTRAINT "GeographicZone_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Ward" ADD CONSTRAINT "Ward_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "GeographicZone"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComplaintCategory" ADD CONSTRAINT "ComplaintCategory_defaultDepartmentId_fkey" FOREIGN KEY ("defaultDepartmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Complaint" ADD CONSTRAINT "Complaint_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Complaint" ADD CONSTRAINT "Complaint_priorityOverriddenById_fkey" FOREIGN KEY ("priorityOverriddenById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Complaint" ADD CONSTRAINT "Complaint_wardId_fkey" FOREIGN KEY ("wardId") REFERENCES "Ward"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Complaint" ADD CONSTRAINT "Complaint_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "GeographicZone"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Complaint" ADD CONSTRAINT "Complaint_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "InfrastructureAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Complaint" ADD CONSTRAINT "Complaint_slaPolicyId_fkey" FOREIGN KEY ("slaPolicyId") REFERENCES "SLAPolicy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComplaintImage" ADD CONSTRAINT "ComplaintImage_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComplaintSupport" ADD CONSTRAINT "ComplaintSupport_complaintId_fkey" FOREIGN KEY ("complaintId") REFERENCES "Complaint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComplaintSupport" ADD CONSTRAINT "ComplaintSupport_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComplaintDuplicate" ADD CONSTRAINT "ComplaintDuplicate_sourceComplaintId_fkey" FOREIGN KEY ("sourceComplaintId") REFERENCES "Complaint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComplaintDuplicate" ADD CONSTRAINT "ComplaintDuplicate_targetComplaintId_fkey" FOREIGN KEY ("targetComplaintId") REFERENCES "Complaint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ComplaintDuplicate" ADD CONSTRAINT "ComplaintDuplicate_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FieldWorkerProfile" ADD CONSTRAINT "FieldWorkerProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FieldWorkerProfile" ADD CONSTRAINT "FieldWorkerProfile_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "GeographicZone"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_complaintId_fkey" FOREIGN KEY ("complaintId") REFERENCES "Complaint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_assignedWorkerId_fkey" FOREIGN KEY ("assignedWorkerId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_assignedById_fkey" FOREIGN KEY ("assignedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_verifiedById_fkey" FOREIGN KEY ("verifiedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrderActivity" ADD CONSTRAINT "WorkOrderActivity_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkOrderActivity" ADD CONSTRAINT "WorkOrderActivity_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InfrastructureAsset" ADD CONSTRAINT "InfrastructureAsset_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InfrastructureAsset" ADD CONSTRAINT "InfrastructureAsset_wardId_fkey" FOREIGN KEY ("wardId") REFERENCES "Ward"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "InfrastructureAsset" ADD CONSTRAINT "InfrastructureAsset_zoneId_fkey" FOREIGN KEY ("zoneId") REFERENCES "GeographicZone"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssetInspection" ADD CONSTRAINT "AssetInspection_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "InfrastructureAsset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssetInspection" ADD CONSTRAINT "AssetInspection_inspectorId_fkey" FOREIGN KEY ("inspectorId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaintenanceRecord" ADD CONSTRAINT "MaintenanceRecord_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "InfrastructureAsset"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaintenanceRecord" ADD CONSTRAINT "MaintenanceRecord_complaintId_fkey" FOREIGN KEY ("complaintId") REFERENCES "Complaint"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaintenanceRecord" ADD CONSTRAINT "MaintenanceRecord_performedById_fkey" FOREIGN KEY ("performedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SLAPolicy" ADD CONSTRAINT "SLAPolicy_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "ComplaintCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SLAPolicy" ADD CONSTRAINT "SLAPolicy_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "Department"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SLAEscalation" ADD CONSTRAINT "SLAEscalation_complaintId_fkey" FOREIGN KEY ("complaintId") REFERENCES "Complaint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SLAEscalation" ADD CONSTRAINT "SLAEscalation_slaPolicyId_fkey" FOREIGN KEY ("slaPolicyId") REFERENCES "SLAPolicy"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAnalysis" ADD CONSTRAINT "AIAnalysis_complaintId_fkey" FOREIGN KEY ("complaintId") REFERENCES "Complaint"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIAnalysis" ADD CONSTRAINT "AIAnalysis_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIConversation" ADD CONSTRAINT "AIConversation_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AIUsageLog" ADD CONSTRAINT "AIUsageLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RefreshToken" ADD CONSTRAINT "RefreshToken_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "Session"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SecurityEvent" ADD CONSTRAINT "SecurityEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SecurityEvent" ADD CONSTRAINT "SecurityEvent_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

