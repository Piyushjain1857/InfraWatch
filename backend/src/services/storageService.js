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

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { format: 'jpeg', mimeType: 'image/jpeg', ext: '.jpg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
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

  // WebP: "RIFF" + 4 bytes + "WEBP"
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { format: 'webp', mimeType: 'image/webp', ext: '.webp' };
  }

  return null;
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
  const storageKey = `${crypto.randomUUID()}${detected.ext}`;

  return {
    buffer: cleanBuffer,
    storageKey,
    mimeType: detected.mimeType,
    byteSize: cleanBuffer.length,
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
  try {
    for (const item of sanitizedList) {
      if (env.STORAGE_PROVIDER === 's3') {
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
          storageProvider: 'S3',
        });
      } else {
        await fs.mkdir(env.RESOLVED_UPLOAD_DIR, { recursive: true, mode: 0o750 });
        const targetPath = resolveLocalSafePath(item.storageKey);
        await fs.writeFile(targetPath, item.buffer, { mode: 0o640 });
        stored.push({
          storageKey: item.storageKey,
          mimeType: item.mimeType,
          byteSize: item.byteSize,
          storageProvider: 'LOCAL',
        });
      }
    }
    return stored;
  } catch (err) {
    // Cleanup any partially written blobs on error
    await deleteStoredImages(stored).catch(() => {});
    throw err;
  }
}

export async function readStoredImage(imageRecord) {
  if (imageRecord.storageProvider === 'S3') {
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
    if (img.storageProvider === 'S3') {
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
