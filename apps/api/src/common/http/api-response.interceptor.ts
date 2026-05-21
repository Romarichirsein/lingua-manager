import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

@Injectable()
export class ApiResponseInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const response = context.switchToHttp().getResponse();

    return next.handle().pipe(
      map((data) => {
        if (data instanceof StreamableFile) {
          return data;
        }

        if (Buffer.isBuffer(data)) {
          return data;
        }

        if (isObject(data) && typeof data.success === 'boolean') {
          return data;
        }

        if (isObject(data) && ('data' in data || 'pagination' in data || 'message' in data)) {
          return {
            success: true,
            ...data,
          };
        }

        const messageHeader = response.getHeader('X-Lingua-Message');
        return {
          success: true,
          data,
          ...(typeof messageHeader === 'string' && messageHeader.trim()
            ? { message: messageHeader }
            : {}),
        };
      }),
    );
  }
}
