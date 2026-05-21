import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { KnowledgeBaseController } from './knowledge-base.controller';
import { KnowledgeBaseService } from './knowledge-base.service';
import { SchoolSupportController } from './school-support.controller';
import { SchoolKnowledgeBaseController } from './school-knowledge-base.controller';
import { SupportAdminAliasController } from './support-admin-alias.controller';
import { SupportController } from './support.controller';
import { SupportService } from './support.service';

@Module({
  imports: [AuditModule],
  controllers: [
    SupportController,
    SupportAdminAliasController,
    SchoolSupportController,
    KnowledgeBaseController,
    SchoolKnowledgeBaseController,
  ],
  providers: [SupportService, KnowledgeBaseService],
})
export class SupportModule {}
