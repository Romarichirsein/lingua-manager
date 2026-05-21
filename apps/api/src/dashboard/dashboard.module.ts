import { Module } from '@nestjs/common';
import { DashboardService } from './dashboard.service';
import { DashboardController } from './dashboard.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { MonitoringModule } from '../monitoring/monitoring.module';
import { AlertRulesService } from './alert-rules.service';
import { SuperadminController } from './superadmin.controller';

@Module({
  imports: [PrismaModule, MonitoringModule],
  controllers: [DashboardController, SuperadminController],
  providers: [DashboardService, AlertRulesService],
  exports: [AlertRulesService],
})
export class DashboardModule {}
