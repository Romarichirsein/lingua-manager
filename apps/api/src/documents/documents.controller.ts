import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { SchoolGeneratedDocumentsService } from '../schools/school-generated-documents.service';
import { GenerateSchoolDocumentDto } from '../schools/dto/generate-school-document.dto';
import { GenerateSchoolDocumentsBatchDto } from '../schools/dto/generate-school-documents-batch.dto';
import { SendSchoolDocumentDto } from '../schools/dto/send-school-document.dto';
import { UpdateSchoolDocumentMetadataDto } from '../schools/dto/update-school-document-metadata.dto';

@Controller('documents')
@UseGuards(JwtAuthGuard, RolesGuard)
export class DocumentsController {
  constructor(
    private readonly schoolGeneratedDocumentsService: SchoolGeneratedDocumentsService,
  ) {}

  @Get()
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  findAll(@Req() req: any, @Query('schoolId') schoolId?: string) {
    return this.schoolGeneratedDocumentsService.getLibrary(
      this.resolveSchoolId(req.user, schoolId),
    );
  }

  @Post()
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY)
  create(
    @Req() req: any,
    @Body() dto: GenerateSchoolDocumentDto,
    @Query('schoolId') schoolId?: string,
  ) {
    return this.schoolGeneratedDocumentsService.generateDocument(
      this.resolveSchoolId(req.user, schoolId),
      dto,
      {
        userId: req.user.sub || req.user.id,
        userEmail: req.user.email,
      },
    );
  }

  @Post('batch')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY)
  createBatch(
    @Req() req: any,
    @Body() dto: GenerateSchoolDocumentsBatchDto,
    @Query('schoolId') schoolId?: string,
  ) {
    return this.schoolGeneratedDocumentsService.generateBatch(
      this.resolveSchoolId(req.user, schoolId),
      dto,
      {
        userId: req.user.sub || req.user.id,
        userEmail: req.user.email,
      },
    );
  }

  @Get(':id')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  findOne(
    @Param('id') id: string,
    @Req() req: any,
    @Query('schoolId') schoolId?: string,
  ) {
    return this.schoolGeneratedDocumentsService.getOne(
      this.resolveSchoolId(req.user, schoolId),
      id,
    );
  }

  @Get(':id/download')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  async download(
    @Param('id') id: string,
    @Req() req: any,
    @Res() res: Response,
    @Query('schoolId') schoolId?: string,
  ) {
    await this.schoolGeneratedDocumentsService.downloadDocument(
      this.resolveSchoolId(req.user, schoolId),
      id,
      res,
    );
  }

  @Post(':id/send')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY)
  send(
    @Param('id') id: string,
    @Req() req: any,
    @Body() dto: SendSchoolDocumentDto,
    @Query('schoolId') schoolId?: string,
  ) {
    return this.schoolGeneratedDocumentsService.sendDocument(
      this.resolveSchoolId(req.user, schoolId),
      id,
      dto,
      {
        userId: req.user.sub || req.user.id,
        userEmail: req.user.email,
      },
    );
  }

  @Patch(':id/metadata')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY)
  updateMetadata(
    @Param('id') id: string,
    @Req() req: any,
    @Body() dto: UpdateSchoolDocumentMetadataDto,
    @Query('schoolId') schoolId?: string,
  ) {
    return this.schoolGeneratedDocumentsService.updateMetadata(
      this.resolveSchoolId(req.user, schoolId),
      id,
      dto,
      {
        userId: req.user.sub || req.user.id,
        userEmail: req.user.email,
      },
    );
  }

  @Post(':id/regenerate')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY)
  regenerate(
    @Param('id') id: string,
    @Req() req: any,
    @Query('schoolId') schoolId?: string,
  ) {
    return this.schoolGeneratedDocumentsService.regenerateDocument(
      this.resolveSchoolId(req.user, schoolId),
      id,
      {
        userId: req.user.sub || req.user.id,
        userEmail: req.user.email,
      },
    );
  }

  @Delete(':id')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN)
  remove(
    @Param('id') id: string,
    @Req() req: any,
    @Query('schoolId') schoolId?: string,
  ) {
    return this.schoolGeneratedDocumentsService.deleteDocument(
      this.resolveSchoolId(req.user, schoolId),
      id,
      {
        userId: req.user.sub || req.user.id,
        userEmail: req.user.email,
      },
    );
  }

  private resolveSchoolId(user: any, schoolId?: string) {
    if (user.role === Role.SUPER_ADMIN) {
      const resolved = String(schoolId || '').trim();
      if (!resolved) {
        throw new BadRequestException(
          "Le query param 'schoolId' est requis pour un super admin.",
        );
      }
      return resolved;
    }

    return String(user.schoolId || '').trim();
  }
}
