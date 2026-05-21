import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  Res,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { Role } from '@prisma/client';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CreateSchoolSupportTicketDto } from './dto/create-school-support-ticket.dto';
import { ReplySupportTicketDto } from './dto/reply-support-ticket.dto';
import { SupportService } from './support.service';
import type { Response } from 'express';
import { SupportUploadedFile } from './support-upload.type';

@Controller('support/my-school')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SchoolSupportController {
  constructor(private readonly supportService: SupportService) {}

  @Get('tickets')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  listTickets(
    @Req() req: any,
    @Query('status') status?: string,
    @Query('priority') priority?: string,
    @Query('category') category?: string,
    @Query('search') search?: string,
  ) {
    return this.supportService.listTicketsForSchool(req.user.schoolId, {
      status,
      priority,
      category,
      search,
    });
  }

  @Get('tickets/:id')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  getTicket(@Req() req: any, @Param('id') id: string) {
    return this.supportService.getTicketByIdForSchool(req.user.schoolId, id);
  }

  @Get('attachments/:id/download')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  async downloadAttachment(
    @Req() req: any,
    @Param('id') id: string,
    @Res() res: Response,
  ) {
    const attachment = await this.supportService.getAttachmentForSchool(
      req.user.schoolId,
      id,
    );
    if (/^https?:\/\//i.test(attachment.fileUrl || '')) {
      return res.redirect(302, attachment.fileUrl);
    }

    return res.download(attachment.fileUrl, attachment.fileName);
  }

  @Post('tickets')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY)
  @UseInterceptors(FilesInterceptor('files', 5))
  createTicket(
    @Req() req: any,
    @Body() dto: CreateSchoolSupportTicketDto,
    @UploadedFiles() files?: SupportUploadedFile[],
  ) {
    return this.supportService.createTicketForSchool(
      req.user.schoolId,
      dto,
      req.user,
      files,
    );
  }

  @Post('tickets/:id/reply')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY)
  @UseInterceptors(FilesInterceptor('files', 5))
  replyToTicket(
    @Req() req: any,
    @Param('id') id: string,
    @Body() dto: ReplySupportTicketDto,
    @UploadedFiles() files?: SupportUploadedFile[],
  ) {
    return this.supportService.replyToTicketForSchool(
      req.user.schoolId,
      id,
      dto,
      req.user,
      files,
    );
  }
}
