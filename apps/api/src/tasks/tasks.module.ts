import { Module } from '@nestjs/common';
import { TasksService } from './tasks.service';
import { NotificationsModule } from '../notifications/notifications.module';
import { PrismaModule } from '../prisma/prisma.module';
import { SchoolsModule } from '../schools/schools.module';
import { ExportModule } from '../export/export.module';
import { MonitoringModule } from '../monitoring/monitoring.module';
import { StorageModule } from '../storage/storage.module';

@Module({
  imports: [
    PrismaModule,
    NotificationsModule,
    SchoolsModule,
    ExportModule,
    MonitoringModule,
    StorageModule,
  ],
  providers: [TasksService],
  exports: [TasksService],
})
export class TasksModule {}
