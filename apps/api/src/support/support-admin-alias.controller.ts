import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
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
import type { Response } from 'express';
import { Roles } from '../auth/decorators/roles.decorator';
import { SuperAdminPermissions } from '../auth/decorators/super-admin-permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CreateSupportTicketDto } from './dto/create-support-ticket.dto';
import { ReplySupportTicketDto } from './dto/reply-support-ticket.dto';
import { UpdateSupportTicketDto } from './dto/update-support-ticket.dto';
import { SupportService } from './support.service';
import { SupportUploadedFile } from './support-upload.type';

@Controller('support')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.SUPER_ADMIN)
export class SupportAdminAliasController {
  constructor(private readonly supportService: SupportService) {}

  @Get('tickets')
  @SuperAdminPermissions('support.view')
  listTickets(
    @Query('schoolId') schoolId?: string,
    @Query('status') status?: string,
    @Query('priority') priority?: string,
    @Query('category') category?: string,
    @Query('assignedTo') assignedTo?: string,
    @Query('search') search?: string,
  ) {
    return this.supportService.listTickets({
      schoolId,
      status,
      priority,
      category,
      assignedTo,
      search,
    });
  }

  @Get('overview')
  @SuperAdminPermissions('support.view')
  getOverview() {
    return this.supportService.getOverview();
  }

  @Get('tickets/:id')
  @SuperAdminPermissions('support.view')
  getTicketById(@Param('id') id: string) {
    return this.supportService.getTicketById(id);
  }

  @Get('attachments/:id/download')
  @SuperAdminPermissions('support.view')
  async downloadAttachment(@Param('id') id: string, @Res() res: Response) {
    const attachment = await this.supportService.getAttachmentForAdmin(id);
    if (/^https?:\/\//i.test(attachment.fileUrl || '')) {
      return res.redirect(302, attachment.fileUrl);
    }

    return res.download(attachment.fileUrl, attachment.fileName);
  }

  @Post('tickets')
  @SuperAdminPermissions('support.manage')
  @UseInterceptors(FilesInterceptor('files', 5))
  createTicket(
    @Body() dto: CreateSupportTicketDto,
    @Req() req: any,
    @UploadedFiles() files?: SupportUploadedFile[],
  ) {
    return this.supportService.createTicket(dto, req.user, files);
  }

  @Patch('tickets/:id')
  @SuperAdminPermissions('support.manage')
  updateTicket(
    @Param('id') id: string,
    @Body() dto: UpdateSupportTicketDto,
    @Req() req: any,
  ) {
    return this.supportService.updateTicket(id, dto, req.user);
  }

  @Post('tickets/:id/reply')
  @SuperAdminPermissions('support.manage')
  @UseInterceptors(FilesInterceptor('files', 5))
  reply(
    @Param('id') id: string,
    @Body() dto: ReplySupportTicketDto,
    @Req() req: any,
    @UploadedFiles() files?: SupportUploadedFile[],
  ) {
    return this.supportService.replyToTicket(id, dto, req.user, files);
  }
}
