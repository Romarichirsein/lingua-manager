import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { AuditModule } from '../audit/audit.module';
import { StudentsService } from './students.service';
import { StudentsController } from './students.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { SchoolsModule } from '../schools/schools.module';
import { StudentImportProcessor } from './student-import.processor';

const bullmqEnabled =
  process.env.NODE_ENV !== 'test' && process.env.DISABLE_BULLMQ !== 'true';

@Module({
  imports: [
    PrismaModule,
    SchoolsModule,
    AuditModule,
    ...(bullmqEnabled
      ? [
          BullModule.registerQueue({
            name: 'student-imports',
          }),
        ]
      : []),
  ],
  controllers: [StudentsController],
  providers: [StudentsService, ...(bullmqEnabled ? [StudentImportProcessor] : [])],
  exports: [StudentsService],
})
export class StudentsModule {}
