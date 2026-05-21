import { Module } from '@nestjs/common';
import { SchoolsService } from './schools.service';
import { SchoolFeaturesService } from './school-features.service';
import { SchoolsController } from './schools.controller';
import { AnalyticsService } from './analytics.service';
import { ImpersonationProcessor } from './impersonation.processor';
import { AnalyticsController } from './analytics.controller';
import { SchoolRegistryService } from './school-registry.service';
import { SchoolTeachersService } from './school-teachers.service';
import { SchoolTeachersController } from './school-teachers.controller';
import { SchoolGeneratedDocumentsService } from './school-generated-documents.service';
import { SchoolGeneratedDocumentsController } from './school-generated-documents.controller';
import { VerifyController } from './verify.controller';

import { AuthModule } from '../auth/auth.module';
import { PrismaModule } from '../prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { BullModule } from '@nestjs/bullmq';

const bullmqEnabled =
  process.env.NODE_ENV !== 'test' && process.env.DISABLE_BULLMQ !== 'true';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    AuditModule,
    ...(bullmqEnabled
      ? [
          BullModule.registerQueue({
            name: 'impersonation',
          }),
        ]
      : []),
  ],
  controllers: [
    SchoolsController,
    AnalyticsController,
    SchoolTeachersController,
    SchoolGeneratedDocumentsController,
    VerifyController,
  ],
  providers: [
    SchoolsService,
    SchoolFeaturesService,
    AnalyticsService,
    ...(bullmqEnabled ? [ImpersonationProcessor] : []),
    SchoolRegistryService,
    SchoolTeachersService,
    SchoolGeneratedDocumentsService,
  ],
  exports: [
    SchoolsService,
    SchoolFeaturesService,
    AnalyticsService,
    SchoolRegistryService,
    SchoolTeachersService,
    SchoolGeneratedDocumentsService,
  ],
})
export class SchoolsModule { }

