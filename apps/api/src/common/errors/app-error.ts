import { HttpException } from '@nestjs/common';

export class AppError extends HttpException {
  constructor(
    public readonly code: string,
    message: string,
    statusCode = 400,
    public readonly field?: string,
    public readonly details?: unknown,
  ) {
    super(
      {
        success: false,
        error: {
          code,
          message,
          ...(field ? { field } : {}),
          ...(details !== undefined ? { details } : {}),
        },
      },
      statusCode,
    );
  }
}

export class ValidationError extends AppError {
  constructor(message: string, field?: string, details?: unknown) {
    super('VALIDATION_ERROR', message, 400, field, details);
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string) {
    super('NOT_FOUND', `${resource} introuvable`, 404);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Non authentifie') {
    super('UNAUTHORIZED', message, 401);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Acces refuse') {
    super('FORBIDDEN', message, 403);
  }
}

export class ConflictError extends AppError {
  constructor(message: string, field?: string) {
    super('CONFLICT', message, 409, field);
  }
}
