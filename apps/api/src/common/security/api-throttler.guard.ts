import { ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  InjectThrottlerOptions,
  InjectThrottlerStorage,
  ThrottlerException,
  ThrottlerGuard,
} from '@nestjs/throttler';
import type {
  ThrottlerLimitDetail,
  ThrottlerModuleOptions,
  ThrottlerStorage,
} from '@nestjs/throttler';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class ApiThrottlerGuard extends ThrottlerGuard {
  constructor(
    @InjectThrottlerOptions() options: ThrottlerModuleOptions,
    @InjectThrottlerStorage() storage: ThrottlerStorage,
    reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {
    super(options, storage, reflector);
  }

  protected async throwThrottlingException(
    context: ExecutionContext,
    throttlerLimitDetail: ThrottlerLimitDetail,
  ): Promise<void> {
    const { req } = this.getRequestResponse(context);

    try {
      await this.prisma.auditLog.create({
        data: {
          action: 'SECURITY_RATE_LIMIT_BLOCKED',
          entityType: 'Security',
          entityId: throttlerLimitDetail.key,
          userId: String(req.user?.sub || req.user?.id || 'ANON'),
          userEmail: String(req.user?.email || req.body?.email || 'anonymous@local'),
          schoolId: req.user?.schoolId || undefined,
          actorType: 'SYSTEM',
          ip: req.ip,
          userAgent: req.headers?.['user-agent'],
          details: JSON.stringify({
            path: req.originalUrl,
            method: req.method,
            limit: throttlerLimitDetail.limit,
            ttl: throttlerLimitDetail.ttl,
            totalHits: throttlerLimitDetail.totalHits,
            timeToExpire: throttlerLimitDetail.timeToExpire,
            timeToBlockExpire: throttlerLimitDetail.timeToBlockExpire,
            tracker: throttlerLimitDetail.tracker,
          }),
        },
      });
    } catch {
      // Keep throttling even if audit persistence fails.
    }

    throw new ThrottlerException(
      "Trop de requetes. Reessayez plus tard.",
    );
  }
}
