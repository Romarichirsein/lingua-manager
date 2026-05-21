import { Controller, Get, Param } from '@nestjs/common';
import { SchoolGeneratedDocumentsService } from './school-generated-documents.service';

@Controller('verify')
export class VerifyController {
  constructor(
    private readonly schoolGeneratedDocumentsService: SchoolGeneratedDocumentsService,
  ) {}

  @Get(':number')
  verify(@Param('number') number: string) {
    return this.schoolGeneratedDocumentsService.verifyDocument(number);
  }
}
