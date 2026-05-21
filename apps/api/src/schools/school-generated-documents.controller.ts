import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '@prisma/client';
import type { Response } from 'express';
import { SchoolGeneratedDocumentsService } from './school-generated-documents.service';
import { GenerateSchoolDocumentDto } from './dto/generate-school-document.dto';
import { GenerateSchoolDocumentsBatchDto } from './dto/generate-school-documents-batch.dto';
import { SendSchoolDocumentDto } from './dto/send-school-document.dto';
import { UpdateSchoolDocumentMetadataDto } from './dto/update-school-document-metadata.dto';

@Controller('schools/:id/generated-documents')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SchoolGeneratedDocumentsController {
  constructor(
    private readonly schoolGeneratedDocumentsService: SchoolGeneratedDocumentsService,
  ) {}

  @Get()
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  getLibrary(@Param('id') schoolId: string, @Req() req: any) {
    this.assertSchoolAccess(schoolId, req.user);
    return this.schoolGeneratedDocumentsService.getLibrary(schoolId);
  }

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY)
  generate(
    @Param('id') schoolId: string,
    @Body() dto: GenerateSchoolDocumentDto,
    @Req() req: any,
  ) {
    this.assertSchoolAccess(schoolId, req.user);
    return this.schoolGeneratedDocumentsService.generateDocument(schoolId, dto, {
      userId: req.user.sub || req.user.id,
      userEmail: req.user.email,
    });
  }

  @Post('batch')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY)
  generateBatch(
    @Param('id') schoolId: string,
    @Body() dto: GenerateSchoolDocumentsBatchDto,
    @Req() req: any,
  ) {
    this.assertSchoolAccess(schoolId, req.user);
    return this.schoolGeneratedDocumentsService.generateBatch(schoolId, dto, {
      userId: req.user.sub || req.user.id,
      userEmail: req.user.email,
    });
  }

  @Get(':documentId')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  getOne(
    @Param('id') schoolId: string,
    @Param('documentId') documentId: string,
    @Req() req: any,
  ) {
    this.assertSchoolAccess(schoolId, req.user);
    return this.schoolGeneratedDocumentsService.getOne(schoolId, documentId);
  }

  @Get(':documentId/download')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  async download(
    @Param('id') schoolId: string,
    @Param('documentId') documentId: string,
    @Req() req: any,
    @Res() res: Response,
  ) {
    this.assertSchoolAccess(schoolId, req.user);
    await this.schoolGeneratedDocumentsService.downloadDocument(
      schoolId,
      documentId,
      res,
    );
  }

  @Post(':documentId/mark-printed')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY)
  markPrinted(
    @Param('id') schoolId: string,
    @Param('documentId') documentId: string,
    @Req() req: any,
  ) {
    this.assertSchoolAccess(schoolId, req.user);
    return this.schoolGeneratedDocumentsService.markPrinted(
      schoolId,
      documentId,
    );
  }

  @Post(':documentId/send')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY)
  sendDocument(
    @Param('id') schoolId: string,
    @Param('documentId') documentId: string,
    @Body() dto: SendSchoolDocumentDto,
    @Req() req: any,
  ) {
    this.assertSchoolAccess(schoolId, req.user);
    return this.schoolGeneratedDocumentsService.sendDocument(
      schoolId,
      documentId,
      dto,
      {
        userId: req.user.sub || req.user.id,
        userEmail: req.user.email,
      },
    );
  }

  @Patch(':documentId/metadata')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY)
  updateMetadata(
    @Param('id') schoolId: string,
    @Param('documentId') documentId: string,
    @Body() dto: UpdateSchoolDocumentMetadataDto,
    @Req() req: any,
  ) {
    this.assertSchoolAccess(schoolId, req.user);
    return this.schoolGeneratedDocumentsService.updateMetadata(
      schoolId,
      documentId,
      dto,
      {
        userId: req.user.sub || req.user.id,
        userEmail: req.user.email,
      },
    );
  }

  @Post(':documentId/regenerate')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY)
  regenerate(
    @Param('id') schoolId: string,
    @Param('documentId') documentId: string,
    @Req() req: any,
  ) {
    this.assertSchoolAccess(schoolId, req.user);
    return this.schoolGeneratedDocumentsService.regenerateDocument(
      schoolId,
      documentId,
      {
        userId: req.user.sub || req.user.id,
        userEmail: req.user.email,
      },
    );
  }

  @Delete(':documentId')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN)
  deleteDocument(
    @Param('id') schoolId: string,
    @Param('documentId') documentId: string,
    @Req() req: any,
  ) {
    this.assertSchoolAccess(schoolId, req.user);
    return this.schoolGeneratedDocumentsService.deleteDocument(
      schoolId,
      documentId,
      {
        userId: req.user.sub || req.user.id,
        userEmail: req.user.email,
      },
    );
  }

  private assertSchoolAccess(schoolId: string, user: any) {
    if (user.role !== Role.SUPER_ADMIN && user.schoolId !== schoolId) {
      throw new ForbiddenException('Acces refuse');
    }
  }
}
