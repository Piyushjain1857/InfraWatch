import multer from 'multer';
import { env } from '../utils/env.js';
import { badRequest } from '../utils/errors.js';

const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp)$/i;

export const imageUploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.MAX_FILE_SIZE,
    files: 5,
    fields: 30,
    fieldSize: 64 * 1024,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES.has(file.mimetype) || !ALLOWED_EXTENSIONS.test(file.originalname || '')) {
      return cb(badRequest('Only JPEG, PNG, and WebP photographs are accepted', null, 'INVALID_FILE_TYPE'));
    }
    return cb(null, true);
  },
});
