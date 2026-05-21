import { Module } from '@nestjs/common';
import { SchoolsModule } from '../schools/schools.module';
import { DocumentsController } from './documents.controller';

@Module({
  imports: [SchoolsModule],
  controllers: [DocumentsController],
})
export class DocumentsModule {}
