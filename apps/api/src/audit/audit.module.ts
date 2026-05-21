import { Module, Global } from '@nestjs/common';
import { AuditService } from './audit.service';
import { AuditController } from './audit.controller';
import { AuditLogsController } from './audit-logs.controller';

@Global()
@Module({
  providers: [AuditService],
  controllers: [AuditController, AuditLogsController],
  exports: [AuditService],
})
export class AuditModule {}
