export class AppError extends Error {
  constructor(statusCode, message, code = 'APP_ERROR', details = null) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
  }
}

export const badRequest = (message, details = null, code = 'BAD_REQUEST') =>
  new AppError(400, message, code, details);

export const unauthorized = (message = 'Authentication required', code = 'UNAUTHORIZED') =>
  new AppError(401, message, code);

export const forbidden = (message = 'You do not have permission to perform this action', code = 'FORBIDDEN') =>
  new AppError(403, message, code);

export const notFound = (message = 'Resource not found', code = 'NOT_FOUND') =>
  new AppError(404, message, code);

export const conflict = (message, code = 'CONFLICT') =>
  new AppError(409, message, code);

export const tooManyRequests = (message = 'Too many requests. Please try again later.', code = 'RATE_LIMITED') =>
  new AppError(429, message, code);
