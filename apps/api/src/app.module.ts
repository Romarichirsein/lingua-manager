import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthModule } from './auth/auth.module';
import { PrismaModule } from './prisma/prisma.module';
import { SchoolsModule } from './schools/schools.module';
import { PlansModule } from './plans/plans.module';
import { SubscriptionsModule } from './subscriptions/subscriptions.module';
import { ThrottlerModule } from '@nestjs/throttler';
import { AuditModule } from './audit/audit.module';
import { SettingsModule } from './settings/settings.module';
import { ExportModule } from './export/export.module';
import { NotificationsModule } from './notifications/notifications.module';
import { StudentsModule } from './students/students.module';
import { PaymentsModule } from './payments/payments.module';
import { ReportsModule } from './reports/reports.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { TransactionsModule } from './transactions/transactions.module';
import { ScheduleModule } from '@nestjs/schedule';
import { TasksModule } from './tasks/tasks.module';
import { BullModule } from '@nestjs/bullmq';
import { MonitoringModule } from './monitoring/monitoring.module';
import { SearchModule } from './search/search.module';
import { TemplatesModule } from './templates/templates.module';
import { BillingModule } from './billing/billing.module';
import { SupportModule } from './support/support.module';
import { SessionsModule } from './sessions/sessions.module';
import { EnrollmentsModule } from './enrollments/enrollments.module';
import { CoursesModule } from './courses/courses.module';
import { UsersModule } from './users/users.module';
import { DocumentsModule } from './documents/documents.module';
import { StorageModule } from './storage/storage.module';
import { SubscriptionDomainModule } from './subscriptions/subscription-domain.module';
import { ApiThrottlerGuard } from './common/security/api-throttler.guard';
import { SystemCacheModule } from './common/cache/system-cache.service';
import { MaintenanceModeGuard } from './settings/maintenance-mode.guard';
import { MailModule } from './common/mail/mail.module';

const bullmqEnabled =
  process.env.NODE_ENV !== 'test' && process.env.DISABLE_BULLMQ !== 'true';
const defaultThrottleTtl = parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10);
const defaultThrottleLimit = parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100', 10);

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    ...(bullmqEnabled
      ? [
          BullModule.forRoot({
            connection: {
              host: process.env.REDIS_HOST || 'localhost',
              port: parseInt(process.env.REDIS_PORT || '6379'),
              password: process.env.REDIS_PASSWORD || undefined,
            },
          }),
        ]
      : []),
    ThrottlerModule.forRoot([
      {
        name: 'default',
        ttl: Number.isFinite(defaultThrottleTtl) ? defaultThrottleTtl : 60000,
        limit: Number.isFinite(defaultThrottleLimit) ? defaultThrottleLimit : 100,
        blockDuration: Number.isFinite(defaultThrottleTtl) ? defaultThrottleTtl : 60000,
      },
    ]),
    PrismaModule,
    StorageModule,
    SubscriptionDomainModule,
    SystemCacheModule,
    MailModule,
    AuthModule,
    SchoolsModule,
    PlansModule,
    SubscriptionsModule,
    StudentsModule,
    PaymentsModule,
    TransactionsModule,
    AuditModule,
    MonitoringModule,
    SearchModule,
    SettingsModule,
    ExportModule,
    NotificationsModule,
    BillingModule,
    SupportModule,
    ReportsModule,
    DashboardModule,
    TasksModule,
    TemplatesModule,
    SessionsModule,
    EnrollmentsModule,
    CoursesModule,
    UsersModule,
    DocumentsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    {
      provide: APP_GUARD,
      useClass: ApiThrottlerGuard,
    },
    {
      provide: APP_GUARD,
      useClass: MaintenanceModeGuard,
    },
  ],
})
export class AppModule { }
