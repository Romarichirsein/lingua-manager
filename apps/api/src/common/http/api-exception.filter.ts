import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Response } from 'express';

type ErrorEnvelope = {
  success: false;
  error: {
    code: string;
    message: string;
    field?: string;
    details?: unknown;
  };
};

function toErrorCode(status: number) {
  switch (status) {
    case HttpStatus.BAD_REQUEST:
      return 'BAD_REQUEST';
    case HttpStatus.UNAUTHORIZED:
      return 'UNAUTHORIZED';
    case HttpStatus.FORBIDDEN:
      return 'FORBIDDEN';
    case HttpStatus.NOT_FOUND:
      return 'NOT_FOUND';
    case HttpStatus.CONFLICT:
      return 'CONFLICT';
    case HttpStatus.UNPROCESSABLE_ENTITY:
      return 'UNPROCESSABLE_ENTITY';
    case HttpStatus.TOO_MANY_REQUESTS:
      return 'RATE_LIMITED';
    case HttpStatus.SERVICE_UNAVAILABLE:
      return 'SERVICE_UNAVAILABLE';
    default:
      return 'INTERNAL_SERVER_ERROR';
  }
}

@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      const envelope = this.normalizePrismaKnownError(exception);
      return response.status(envelope.status).json(envelope.body);
    }

    if (exception instanceof Prisma.PrismaClientValidationError) {
      return response.status(HttpStatus.BAD_REQUEST).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Donnees invalides.',
        },
      });
    }

    if (exception instanceof SyntaxError && 'body' in (exception as any)) {
      return response.status(HttpStatus.BAD_REQUEST).json({
        success: false,
        error: {
          code: 'INVALID_JSON',
          message: 'JSON invalide.',
        },
      });
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const payload = exception.getResponse();

      if (
        typeof payload === 'object' &&
        payload !== null &&
        'success' in payload &&
        (payload as any).success === false
      ) {
        return response.status(status).json(payload);
      }

      const envelope = this.normalizeHttpException(
        status,
        payload as string | Record<string, unknown>,
      );
      return response.status(status).json(envelope);
    }

    const envelope: ErrorEnvelope = {
      success: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Une erreur interne est survenue.',
      },
    };

    return response.status(HttpStatus.INTERNAL_SERVER_ERROR).json(envelope);
  }

  private normalizePrismaKnownError(error: Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') {
      const field = Array.isArray(error.meta?.target)
        ? String(error.meta?.target?.[0] || 'field')
        : undefined;
      return {
        status: HttpStatus.CONFLICT,
        body: {
          success: false,
          error: {
            code: 'DUPLICATE_ENTRY',
            message: `Cette valeur existe deja${field ? ` (${field})` : ''}.`,
            ...(field ? { field } : {}),
          },
        },
      };
    }

    if (error.code === 'P2003') {
      return {
        status: HttpStatus.BAD_REQUEST,
        body: {
          success: false,
          error: {
            code: 'INVALID_REFERENCE',
            message: 'Reference invalide.',
          },
        },
      };
    }

    if (error.code === 'P2025') {
      return {
        status: HttpStatus.NOT_FOUND,
        body: {
          success: false,
          error: {
            code: 'NOT_FOUND',
            message: 'Ressource introuvable.',
          },
        },
      };
    }

    return {
      status: HttpStatus.BAD_REQUEST,
      body: {
        success: false,
        error: {
          code: 'DATABASE_ERROR',
          message: error.message,
        },
      },
    };
  }

  private normalizeHttpException(
    status: number,
    payload: string | Record<string, unknown>,
  ): ErrorEnvelope {
    if (typeof payload === 'string') {
      return {
        success: false,
        error: {
          code: toErrorCode(status),
          message: payload,
        },
      };
    }

    const rawMessage = payload?.message;
    const details = payload?.details;
    const field = typeof payload?.field === 'string' ? payload.field : undefined;
    const code =
      typeof payload?.code === 'string' && payload.code.trim()
        ? payload.code
        : toErrorCode(status);

    return {
      success: false,
      error: {
        code,
        message: Array.isArray(rawMessage)
          ? rawMessage.join(', ')
          : typeof rawMessage === 'string' && rawMessage.trim()
            ? rawMessage
            : 'Une erreur est survenue.',
        ...(field ? { field } : {}),
        ...(details !== undefined ? { details } : Array.isArray(rawMessage) ? { details: rawMessage } : {}),
      },
    };
  }
}
