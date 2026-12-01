import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { prisma } from '../utils/prisma.js';
import { env } from '../utils/env.js';
import { conflict, forbidden, notFound } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';
import { recordAuditLog } from '../services/auditService.js';
import { findNearbyAssets } from '../services/geoService.js';

export async function listAssets(req, res, next) {
  try {
    const category = req.query.category || undefined;
    const condition = req.query.condition || undefined;
    const search = String(req.query.search || '').trim();
    const departmentId =
      req.user?.role === 'DEPARTMENT_MANAGER' && req.user.departmentId
        ? req.user.departmentId
        : req.query.departmentId || undefined;

    const where = {
      ...(category ? { category } : {}),
      ...(condition ? { condition } : {}),
      ...(departmentId ? { departmentId } : {}),
      ...(search
        ? {
            OR: [
              { assetCode: { contains: search, mode: 'insensitive' } },
              { name: { contains: search, mode: 'insensitive' } },
              { address: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const assets = await prisma.infrastructureAsset.findMany({
      where,
      orderBy: [{ condition: 'desc' }, { updatedAt: 'desc' }],
      take: 300,
      include: {
        department: { select: { id: true, name: true } },
        ward: { select: { id: true, name: true, code: true } },
        zone: { select: { id: true, name: true, code: true } },
        _count: { select: { complaints: true, inspections: true, maintenanceRecords: true } },
      },
    });

    return sendSuccess(res, 200, 'Infrastructure assets retrieved', { assets });
  } catch (err) {
    return next(err);
  }
}

export async function getNearbyAssets(req, res, next) {
  try {
    const { latitude, longitude, radiusMeters, limit } = req.validatedQuery;
    const assets = await findNearbyAssets({ latitude, longitude, radiusMeters, limit });
    return sendSuccess(res, 200, 'Nearby assets retrieved', { assets });
  } catch (err) {
    return next(err);
  }
}

export async function getAssetById(req, res, next) {
  try {
    const { id } = req.params;
    const asset = await prisma.infrastructureAsset.findUnique({
      where: { id },
      include: {
        department: { select: { id: true, name: true, contactEmail: true } },
        ward: { select: { id: true, name: true, code: true } },
        zone: { select: { id: true, name: true, code: true } },
        inspections: {
          orderBy: { inspectedAt: 'desc' },
          take: 10,
          include: { inspector: { select: { id: true, fullName: true, role: true } } },
        },
        maintenanceRecords: {
          orderBy: { performedAt: 'desc' },
          take: 10,
          include: { performedBy: { select: { id: true, fullName: true } } },
        },
        complaints: {
          orderBy: { createdAt: 'desc' },
          take: 10,
          select: {
            id: true,
            trackingId: true,
            title: true,
            status: true,
            lifecycleStatus: true,
            priority: true,
            createdAt: true,
          },
        },
      },
    });

    if (!asset) {
      throw notFound('Infrastructure asset not found');
    }

    return sendSuccess(res, 200, 'Asset detail retrieved', { asset });
  } catch (err) {
    return next(err);
  }
}

export async function createAsset(req, res, next) {
  try {
    const data = req.body;
    const assetCode =
      data.assetCode || `AST-${data.category.slice(0, 3)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;

    const existing = await prisma.infrastructureAsset.findUnique({ where: { assetCode } });
    if (existing) {
      throw conflict('An infrastructure asset with this asset code already exists');
    }

    if (req.user.role === 'DEPARTMENT_MANAGER' && req.user.departmentId && data.departmentId && data.departmentId !== req.user.departmentId) {
      throw forbidden('Department managers can only register assets for their own department');
    }

    const asset = await prisma.$transaction(async (tx) => {
      const created = await tx.infrastructureAsset.create({
        data: {
          assetCode,
          name: data.name,
          category: data.category,
          departmentId:
            req.user.role === 'DEPARTMENT_MANAGER'
              ? req.user.departmentId || data.departmentId
              : data.departmentId,
          wardId: data.wardId,
          zoneId: data.zoneId,
          address: data.address,
          latitude: data.latitude,
          longitude: data.longitude,
          installationDate: data.installationDate ? new Date(data.installationDate) : null,
          condition: data.condition || 'GOOD',
          qrToken: `qr-${crypto.randomUUID()}`,
          nextMaintenanceAt: data.nextMaintenanceAt ? new Date(data.nextMaintenanceAt) : null,
          specifications: data.specifications ?? undefined,
        },
        include: {
          department: { select: { id: true, name: true } },
          ward: { select: { id: true, name: true } },
        },
      });

      await recordAuditLog(tx, {
        actorId: req.user.id,
        action: 'ASSET_CREATED',
        entityType: 'InfrastructureAsset',
        entityId: created.id,
        details: { assetCode: created.assetCode, category: created.category },
        req,
      });

      return created;
    });

    return sendSuccess(res, 201, 'Infrastructure asset registered', { asset });
  } catch (err) {
    return next(err);
  }
}

export async function generateAssetQr(req, res, next) {
  try {
    const { id } = req.params;
    const asset = await prisma.infrastructureAsset.findUnique({ where: { id } });
    if (!asset) {
      throw notFound('Infrastructure asset not found');
    }

    const frontendOrigin = env.ALLOWED_ORIGINS[0] || 'http://localhost:5173';
    const publicUrl = `${frontendOrigin}/asset/${encodeURIComponent(asset.qrToken)}`;
    const qrDataUrl = await QRCode.toDataURL(publicUrl, { width: 260, margin: 1 });

    return sendSuccess(res, 200, 'Asset QR code generated', {
      assetCode: asset.assetCode,
      qrToken: asset.qrToken,
      publicUrl,
      qrDataUrl,
    });
  } catch (err) {
    return next(err);
  }
}

export async function addAssetInspection(req, res, next) {
  try {
    const { id } = req.params;
    const { condition, findings, recommendedAction } = req.body;

    const asset = await prisma.infrastructureAsset.findUnique({ where: { id } });
    if (!asset) throw notFound('Infrastructure asset not found');

    const inspection = await prisma.$transaction(async (tx) => {
      const created = await tx.assetInspection.create({
        data: {
          assetId: id,
          inspectorId: req.user.id,
          condition,
          findings,
          recommendedAction: recommendedAction || null,
        },
        include: { inspector: { select: { id: true, fullName: true, role: true } } },
      });

      await tx.infrastructureAsset.update({
        where: { id },
        data: {
          condition,
          lastInspectedAt: new Date(),
        },
      });

      await recordAuditLog(tx, {
        actorId: req.user.id,
        action: 'ASSET_INSPECTED',
        entityType: 'AssetInspection',
        entityId: created.id,
        details: { assetCode: asset.assetCode, condition },
        req,
      });

      return created;
    });

    return sendSuccess(res, 201, 'Asset inspection recorded', { inspection });
  } catch (err) {
    return next(err);
  }
}

export async function addMaintenanceRecord(req, res, next) {
  try {
    const { id } = req.params;
    const { complaintId, maintenanceType, summary, costEstimate, nextScheduledAt } = req.body;

    const asset = await prisma.infrastructureAsset.findUnique({ where: { id } });
    if (!asset) throw notFound('Infrastructure asset not found');

    const record = await prisma.$transaction(async (tx) => {
      const created = await tx.maintenanceRecord.create({
        data: {
          assetId: id,
          complaintId: complaintId || null,
          performedById: req.user.id,
          maintenanceType,
          summary,
          costEstimate: costEstimate ?? null,
          nextScheduledAt: nextScheduledAt ? new Date(nextScheduledAt) : null,
        },
      });

      if (nextScheduledAt) {
        await tx.infrastructureAsset.update({
          where: { id },
          data: { nextMaintenanceAt: new Date(nextScheduledAt) },
        });
      }

      await recordAuditLog(tx, {
        actorId: req.user.id,
        action: 'ASSET_MAINTENANCE_LOGGED',
        entityType: 'MaintenanceRecord',
        entityId: created.id,
        details: { assetCode: asset.assetCode, maintenanceType },
        req,
      });

      return created;
    });

    return sendSuccess(res, 201, 'Maintenance record logged', { record });
  } catch (err) {
    return next(err);
  }
}

export async function listZonesAndWards(_req, res, next) {
  try {
    const [zones, wards] = await Promise.all([
      prisma.geographicZone.findMany({
        where: { isActive: true },
        orderBy: { name: 'asc' },
        include: {
          department: { select: { id: true, name: true } },
          _count: { select: { wards: true, complaints: true, assets: true } },
        },
      }),
      prisma.ward.findMany({
        where: { isActive: true },
        orderBy: [{ wardNumber: 'asc' }, { name: 'asc' }],
        include: {
          zone: { select: { id: true, name: true, code: true } },
          _count: { select: { complaints: true, assets: true } },
        },
      }),
    ]);

    return sendSuccess(res, 200, 'Zones and wards retrieved', { zones, wards });
  } catch (err) {
    return next(err);
  }
}
