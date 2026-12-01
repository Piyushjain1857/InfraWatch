import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { env } from '../utils/env.js';
import { badRequest } from '../utils/errors.js';

const MAX_DIMENSION = 12000;
const OUTPUT_MAX_DIMENSION = 2048;

let s3Client = null;
function getS3Client() {
  if (!s3Client) {
    s3Client = new S3Client({
      region: env.S3_REGION || 'us-east-1',
      ...(env.S3_ENDPOINT ? { endpoint: env.S3_ENDPOINT, forcePathStyle: true } : {}),
      credentials: {
        accessKeyId: env.S3_ACCESS_KEY_ID,
        secretAccessKey: env.S3_SECRET_ACCESS_KEY,
      },
    });
  }
  return s3Client;
}

function detectImageSignature(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return null;

  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { format: 'jpeg', mimeType: 'image/jpeg', ext: '.jpg' };
  }

  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { format: 'png', mimeType: 'image/png', ext: '.png' };
  }

  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { format: 'webp', mimeType: 'image/webp', ext: '.webp' };
  }

  return null;
}

/**
 * Compute a 64-bit difference hash (dHash) from an image buffer for duplicate similarity comparison.
 */
export async function computePerceptualHash(buffer) {
  try {
    const raw = await sharp(buffer)
      .grayscale()
      .resize(9, 8, { fit: 'fill' })
      .raw()
      .toBuffer();

    let bits = '';
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const left = raw[y * 9 + x];
        const right = raw[y * 9 + x + 1];
        bits += left > right ? '1' : '0';
      }
    }
    return BigInt(`0b${bits}`).toString(16).padStart(16, '0');
  } catch {
    return null;
  }
}

export function computeHashSimilarity(hashA, hashB) {
  if (!hashA || !hashB || hashA.length !== 16 || hashB.length !== 16) return 0;
  try {
    const xor = BigInt(`0x${hashA}`) ^ BigInt(`0x${hashB}`);
    let dist = 0;
    let v = xor;
    while (v > 0n) {
      dist += Number(v & 1n);
      v >>= 1n;
    }
    return Number((1 - dist / 64).toFixed(3));
  } catch {
    return 0;
  }
}

export async function sanitizeAndReencodeImage(file) {
  if (!file || !Buffer.isBuffer(file.buffer)) {
    throw badRequest('Invalid image payload', null, 'INVALID_IMAGE');
  }

  if (file.buffer.length === 0 || file.buffer.length > env.MAX_FILE_SIZE) {
    throw badRequest('Image file size is outside permitted bounds (max 5 MB)', null, 'INVALID_FILE_SIZE');
  }

  const detected = detectImageSignature(file.buffer);
  if (!detected) {
    throw badRequest(
      'Invalid image signature. Only genuine JPEG, PNG, and WebP photographs are allowed.',
      null,
      'INVALID_SIGNATURE'
    );
  }

  let metadata;
  try {
    metadata = await sharp(file.buffer, { limitInputPixels: MAX_DIMENSION * MAX_DIMENSION }).metadata();
  } catch {
    throw badRequest('Corrupted or unsupported image file', null, 'CORRUPT_IMAGE');
  }

  if (!metadata?.width || !metadata?.height || metadata.width > MAX_DIMENSION || metadata.height > MAX_DIMENSION) {
    throw badRequest('Image dimensions exceed safe limits', null, 'INVALID_DIMENSIONS');
  }

  if (metadata.format !== detected.format) {
    throw badRequest('Image file signature does not match internal image format', null, 'FORMAT_MISMATCH');
  }

  // Re-encode without .withMetadata() to strip EXIF, GPS, XMP, and embedded comments
  let pipeline = sharp(file.buffer).rotate().resize({
    width: OUTPUT_MAX_DIMENSION,
    height: OUTPUT_MAX_DIMENSION,
    fit: 'inside',
    withoutEnlargement: true,
  });

  if (detected.format === 'jpeg') {
    pipeline = pipeline.jpeg({ quality: 84, mozjpeg: true });
  } else if (detected.format === 'png') {
    pipeline = pipeline.png({ compressionLevel: 8 });
  } else {
    pipeline = pipeline.webp({ quality: 84 });
  }

  const cleanBuffer = await pipeline.toBuffer();
  const cleanMeta = await sharp(cleanBuffer).metadata().catch(() => ({}));
  const perceptualHash = await computePerceptualHash(cleanBuffer);
  const storageKey = `${crypto.randomUUID()}${detected.ext}`;

  return {
    buffer: cleanBuffer,
    storageKey,
    mimeType: detected.mimeType,
    byteSize: cleanBuffer.length,
    width: cleanMeta.width || metadata.width || null,
    height: cleanMeta.height || metadata.height || null,
    perceptualHash,
  };
}

function resolveLocalSafePath(storageKey) {
  const safeName = path.basename(storageKey);
  if (safeName !== storageKey || !/^[0-9a-f-]+\.(jpg|png|webp)$/i.test(safeName)) {
    throw badRequest('Invalid storage key', null, 'INVALID_STORAGE_KEY');
  }
  const baseDir = env.RESOLVED_UPLOAD_DIR;
  const fullPath = path.resolve(baseDir, safeName);
  if (!fullPath.startsWith(baseDir + path.sep)) {
    throw badRequest('Invalid storage path', null, 'PATH_TRAVERSAL');
  }
  return fullPath;
}

export async function storeProcessedImages(files) {
  const sanitizedList = [];
  for (const file of files || []) {
    const clean = await sanitizeAndReencodeImage(file);
    sanitizedList.push(clean);
  }

  const stored = [];
  const isRemoteS3 = env.STORAGE_PROVIDER === 's3' || env.STORAGE_PROVIDER === 'r2';
  const dbProvider = env.STORAGE_PROVIDER === 'r2' ? 'R2' : env.STORAGE_PROVIDER === 's3' ? 'S3' : 'LOCAL';

  try {
    for (const item of sanitizedList) {
      if (isRemoteS3) {
        const client = getS3Client();
        await client.send(
          new PutObjectCommand({
            Bucket: env.S3_BUCKET,
            Key: `complaints/${item.storageKey}`,
            Body: item.buffer,
            ContentType: item.mimeType,
          })
        );
        stored.push({
          storageKey: item.storageKey,
          mimeType: item.mimeType,
          byteSize: item.byteSize,
          width: item.width,
          height: item.height,
          perceptualHash: item.perceptualHash,
          storageProvider: dbProvider,
          buffer: item.buffer,
        });
      } else {
        await fs.mkdir(env.RESOLVED_UPLOAD_DIR, { recursive: true, mode: 0o750 });
        const targetPath = resolveLocalSafePath(item.storageKey);
        await fs.writeFile(targetPath, item.buffer, { mode: 0o640 });
        stored.push({
          storageKey: item.storageKey,
          mimeType: item.mimeType,
          byteSize: item.byteSize,
          width: item.width,
          height: item.height,
          perceptualHash: item.perceptualHash,
          storageProvider: 'LOCAL',
          buffer: item.buffer,
        });
      }
    }
    return stored;
  } catch (err) {
    await deleteStoredImages(stored).catch(() => {});
    throw err;
  }
}

export async function readStoredImage(imageRecord) {
  if (imageRecord.storageProvider === 'S3' || imageRecord.storageProvider === 'R2') {
    const client = getS3Client();
    const response = await client.send(
      new GetObjectCommand({
        Bucket: env.S3_BUCKET,
        Key: `complaints/${imageRecord.storageKey}`,
      })
    );
    const chunks = [];
    for await (const chunk of response.Body) {
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  }

  const targetPath = resolveLocalSafePath(imageRecord.storageKey);
  return fs.readFile(targetPath);
}

export async function deleteStoredImages(images) {
  for (const img of images || []) {
    if (img.storageProvider === 'S3' || img.storageProvider === 'R2') {
      const client = getS3Client();
      await client
        .send(
          new DeleteObjectCommand({
            Bucket: env.S3_BUCKET,
            Key: `complaints/${img.storageKey}`,
          })
        )
        .catch(() => {});
    } else {
      const targetPath = resolveLocalSafePath(img.storageKey);
      await fs.unlink(targetPath).catch(() => {});
    }
  }
}
