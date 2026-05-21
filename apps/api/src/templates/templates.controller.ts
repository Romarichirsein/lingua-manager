import { Controller, Get, Patch, Body, Param, UseGuards, Req } from '@nestjs/common';
import { TemplatesService } from './templates.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '@prisma/client';

@Controller('templates')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.SUPER_ADMIN)
export class TemplatesController {
    constructor(private readonly templatesService: TemplatesService) { }

    // Email
    @Get('email')
    getEmailTemplates() {
        return this.templatesService.getEmailTemplates();
    }

    @Patch('email/:id')
    updateEmailTemplate(@Param('id') id: string, @Body() data: any, @Req() req: any) {
        return this.templatesService.updateEmailTemplate(id, data, req.user.sub, req.user.email);
    }

    @Patch('email/:id/toggle')
    toggleEmailTemplate(@Param('id') id: string, @Body() data: { isActive: boolean }, @Req() req: any) {
        return this.templatesService.toggleEmailTemplate(id, data.isActive, req.user.sub, req.user.email);
    }

    // WhatsApp
    @Get('whatsapp')
    getWhatsAppTemplates() {
        return this.templatesService.getWhatsAppTemplates();
    }

    @Patch('whatsapp/:id')
    updateWhatsAppTemplate(@Param('id') id: string, @Body() data: any, @Req() req: any) {
        return this.templatesService.updateWhatsAppTemplate(id, data, req.user.sub, req.user.email);
    }

    @Patch('whatsapp/:id/toggle')
    toggleWhatsAppTemplate(@Param('id') id: string, @Body() data: { isActive: boolean }, @Req() req: any) {
        return this.templatesService.toggleWhatsAppTemplate(id, data.isActive, req.user.sub, req.user.email);
    }
}
