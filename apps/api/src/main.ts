import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { PrismaService } from './prisma/prisma.service';
import { ApiResponseInterceptor } from './common/http/api-response.interceptor';
import { ApiExceptionFilter } from './common/http/api-exception.filter';

const SUPPORTED_LOCALES = ['fr', 'en', 'es', 'de'];
const DEFAULT_LOCALE = process.env.DEFAULT_LOCALE || 'fr';
const DEFAULT_TIMEZONE = process.env.DEFAULT_TIMEZONE || 'Africa/Douala';
const API_GLOBAL_PREFIX = 'api';
const LEGACY_API_ROUTE_PREFIXES = [
  'auth',
  'schools',
  'subscriptions',
  'students',
  'enrollments',
  'courses',
  'payments',
  'documents',
  'sessions',
  'users',
  'reports',
  'settings',
  'support',
  'dashboard',
  'transactions',
  'notifications',
  'exports',
  'monitoring',
  'search',
  'plans',
  'audit',
  'audit-logs',
  'billing',
  'templates',
  'verify',
  'admin',
  'superadmin',
];
const SUSPICIOUS_PATTERNS = [
  /union\s+select/i,
  /select\s+.+\s+from/i,
  /drop\s+table/i,
  /delete\s+from/i,
  /insert\s+into/i,
  /update\s+\w+\s+set/i,
  /or\s+1=1/i,
  /'\s*or\s*'1'='1/i,
  /--/,
  /\/\*/,
  /\*\//,
  /%27|%22|%3b|%2d%2d/i,
];

function collectStrings(input: unknown, bucket: string[] = []): string[] {
  if (input == null) {
    return bucket;
  }

  if (typeof input === 'string') {
    bucket.push(input);
    return bucket;
  }

  if (Array.isArray(input)) {
    for (const item of input) {
      collectStrings(item, bucket);
    }
    return bucket;
  }

  if (typeof input === 'object') {
    for (const value of Object.values(input as Record<string, unknown>)) {
      collectStrings(value, bucket);
    }
  }

  return bucket;
}

function detectLocale(request: Request) {
  const explicit = request.headers['x-user-locale'];
  const source = Array.isArray(explicit)
    ? explicit[0]
    : explicit || request.headers['accept-language'] || '';
  const value = String(source).toLowerCase();

  for (const locale of SUPPORTED_LOCALES) {
    if (value.includes(locale)) {
      return locale;
    }
  }

  return DEFAULT_LOCALE;
}

function detectSuspiciousPayload(request: Request) {
  const candidates = collectStrings({
    query: request.query,
    params: request.params,
    body: request.body,
  });

  for (const raw of candidates) {
    const value = String(raw || '').trim();
    if (!value || value.length < 4) {
      continue;
    }

    for (const pattern of SUSPICIOUS_PATTERNS) {
      if (pattern.test(value)) {
        return {
          pattern: pattern.toString(),
          sample: value.slice(0, 200),
        };
      }
    }
  }

  return null;
}

function resolveRouteKey(request: Request) {
  const routePath = (request as any).route?.path;
  const baseUrl = request.baseUrl || '';
  const originalPath = request.originalUrl.split('?')[0];

  if (routePath) {
    return `${request.method} ${baseUrl}${routePath}`;
  }

  return `${request.method} ${originalPath}`;
}

function shouldRewriteLegacyApiPath(request: Request) {
  const pathname = String(request.url || '').split('?')[0];
  if (!pathname || pathname === '/') {
    return false;
  }

  if (pathname === `/${API_GLOBAL_PREFIX}` || pathname.startsWith(`/${API_GLOBAL_PREFIX}/`)) {
    return false;
  }

  return LEGACY_API_ROUTE_PREFIXES.some(
    (prefix) => pathname === `/${prefix}` || pathname.startsWith(`/${prefix}/`),
  );
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const prisma = app.get(PrismaService);
  const expressApp = app.getHttpAdapter().getInstance();
  const corsOrigins = String(
    process.env.CORS_ORIGIN ||
      process.env.FRONTEND_URL ||
      'http://localhost:3000,http://localhost:3001,http://localhost:3002,http://127.0.0.1:3000,http://127.0.0.1:3001,http://127.0.0.1:3002',
  )
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  expressApp.set('trust proxy', 1);
  expressApp.use((req: Request, _res: Response, next: NextFunction) => {
    if (shouldRewriteLegacyApiPath(req)) {
      req.url = `/${API_GLOBAL_PREFIX}${req.url}`;
    }
    next();
  });

  app.use(helmet({
    hsts: process.env.NODE_ENV === 'production'
      ? {
          maxAge: 31536000,
          includeSubDomains: true,
          preload: true,
        }
      : false,
  }));

  app.use(async (req: Request, res: Response, next: NextFunction) => {
    const locale = detectLocale(req);
    const timezoneHeader = req.headers['x-timezone'];
    const timezone = String(
      Array.isArray(timezoneHeader) ? timezoneHeader[0] : timezoneHeader || DEFAULT_TIMEZONE,
    );
    const suspicious = detectSuspiciousPayload(req);
    const startedAt = Date.now();

    (req as any).locale = locale;
    (req as any).timezone = timezone;
    res.setHeader('Content-Language', locale);
    res.setHeader('X-Lingua-Timezone', timezone);
    res.setHeader('Vary', 'Accept-Language');

    if (process.env.NODE_ENV === 'production') {
      const forwardedProto = req.headers['x-forwarded-proto'];
      if (forwardedProto && String(forwardedProto).toLowerCase() !== 'https') {
        return res.redirect(308, `https://${req.headers.host}${req.originalUrl}`);
      }
    }

    if (suspicious) {
      try {
        await prisma.auditLog.create({
          data: {
            action: 'SECURITY_SQLI_BLOCKED',
            entityType: 'Security',
            userId: 'ANON',
            userEmail: String((req.body as any)?.email || 'anonymous@local'),
            actorType: 'SYSTEM',
            ip: req.ip,
            userAgent: req.headers['user-agent'],
            details: JSON.stringify({
              path: req.originalUrl,
              method: req.method,
              pattern: suspicious.pattern,
              sample: suspicious.sample,
            }),
          },
        });
      } catch {
        // Keep blocking even if audit persistence fails.
      }

      return res.status(403).json({
        success: false,
        error: {
          code: 'SECURITY_REQUEST_BLOCKED',
          message: 'Requete bloquee par la protection de securite.',
          details: {
            path: req.originalUrl,
            method: req.method,
          },
        },
      });
    }

    res.on('finish', async () => {
      const durationMs = Date.now() - startedAt;
      const shouldPersistMetric = durationMs >= 500 || res.statusCode >= 400;
      const shouldWriteAudit = durationMs >= 1500 || res.statusCode >= 500;
      if (!shouldPersistMetric && !shouldWriteAudit) {
        return;
      }

      const user = (req as any).user || {};
      const routeKey = resolveRouteKey(req);
      const metricPayload = {
        method: req.method,
        path: req.originalUrl.split('?')[0],
        routeKey,
        statusCode: res.statusCode,
        durationMs,
        actorType: user?.role || 'ANONYMOUS',
        userId: user?.sub || user?.id || null,
        schoolId: user?.schoolId || null,
        ip: req.ip,
        userAgent: req.headers['user-agent'],
      };

      try {
        await Promise.allSettled([
          ...(shouldWriteAudit
            ? [
                prisma.auditLog.create({
                  data: {
                    action:
                      res.statusCode >= 500
                        ? 'API_ERROR_RESPONSE'
                        : res.statusCode >= 400
                          ? 'API_CLIENT_ERROR'
                          : 'API_SLOW_RESPONSE',
                    entityType: 'System',
                    entityId: req.originalUrl,
                    userId: 'SYSTEM',
                    userEmail: 'system@linguamanager.local',
                    actorType: 'SYSTEM',
                    ip: req.ip,
                    userAgent: req.headers['user-agent'],
                    details: JSON.stringify({
                      method: req.method,
                      path: req.originalUrl,
                      routeKey,
                      statusCode: res.statusCode,
                      durationMs,
                    }),
                  },
                }),
              ]
            : []),
          ...(shouldPersistMetric
            ? [
                (prisma as any).apiRequestMetric
                  .create({
                    data: metricPayload,
                  })
                  .catch(() => undefined),
              ]
            : []),
        ]);
      } catch {
        // Do not fail request finalization on telemetry errors.
      }
    });

    next();
  });

  app.enableCors({
    origin: (origin, callback) => {
      if (!origin || corsOrigins.includes(origin)) {
        callback(null, true);
      } else {
        console.warn(`[CORS] Origin ${origin} not allowed`);
        callback(new Error('Not allowed by CORS'));
      }
    },
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );
  app.useGlobalInterceptors(new ApiResponseInterceptor());
  app.useGlobalFilters(new ApiExceptionFilter());
  app.setGlobalPrefix(API_GLOBAL_PREFIX);

  const port = process.env.API_PORT || process.env.PORT || 4000;
  await app.listen(port);
  console.log(`Application is running on: http://localhost:${port}`);
}
bootstrap();
