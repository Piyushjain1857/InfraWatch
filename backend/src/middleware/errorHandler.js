import { ZodError } from 'zod';
import multer from 'multer';
import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';

export function notFoundHandler(req, res) {
  return res.status(404).json({
    success: false,
    code: 'NOT_FOUND',
    message: `Route ${req.method} ${req.originalUrl} not found`,
  });
}

export function errorHandler(err, req, res, _next) {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      code: err.code,
      message: err.message,
      ...(err.details ? { details: err.details } : {}),
    });
  }

  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
    return res.status(400).json({
      success: false,
      code: 'VALIDATION_ERROR',
      message: details[0]?.message || 'Request validation failed',
      details,
    });
  }

  if (err instanceof multer.MulterError) {
    let message = 'File upload error';
    if (err.code === 'LIMIT_FILE_SIZE') {
      message = 'One or more images exceed the maximum allowed size of 5 MB';
    } else if (err.code === 'LIMIT_FILE_COUNT') {
      message = 'Maximum of 5 photographs allowed per upload';
    } else if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      message = 'Unexpected upload field name';
    }
    return res.status(400).json({
      success: false,
      code: 'UPLOAD_ERROR',
      message,
    });
  }

  if (err?.code === 'P2002') {
    return res.status(409).json({
      success: false,
      code: 'DUPLICATE_RECORD',
      message: 'A record with this unique value already exists',
    });
  }

  if (err?.code === 'P2025') {
    return res.status(404).json({
      success: false,
      code: 'NOT_FOUND',
      message: 'Requested record was not found',
    });
  }

  if (err?.name === 'JsonWebTokenError' || err?.name === 'TokenExpiredError') {
    return res.status(401).json({
      success: false,
      code: 'INVALID_TOKEN',
      message: 'Authentication session is invalid or expired',
    });
  }

  if (err?.message === 'Not allowed by CORS') {
    return res.status(403).json({
      success: false,
      code: 'CORS_FORBIDDEN',
      message: 'Origin not allowed',
    });
  }

  logger.error('Unhandled server error', {
    path: req.originalUrl,
    method: req.method,
    error: err,
  });

  return res.status(500).json({
    success: false,
    code: 'INTERNAL_SERVER_ERROR',
    message: 'An unexpected server error occurred',
  });
}
