import { Module } from '@nestjs/common';
import { ExportService } from './export.service';
import { ExportController } from './export.controller';
import { SchoolsModule } from '../schools/schools.module';
import { StudentsModule } from '../students/students.module';

@Module({
  imports: [SchoolsModule, StudentsModule],
  providers: [ExportService],
  controllers: [ExportController],
  exports: [ExportService],
})
export class ExportModule {}
