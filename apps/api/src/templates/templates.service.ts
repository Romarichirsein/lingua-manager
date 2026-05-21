import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class TemplatesService {
    constructor(
        private prisma: PrismaService,
        private audit: AuditService,
    ) { }

    // Email Templates
    async getEmailTemplates() {
        return this.prisma.emailTemplate.findMany({ orderBy: { createdAt: 'desc' } });
    }

    async updateEmailTemplate(id: string, data: any, userId: string, userEmail: string) {
        const tmpl = await this.prisma.emailTemplate.update({
            where: { id },
            data,
        });

        await this.audit.createLog({
            action: 'UPDATE_EMAIL_TEMPLATE',
            entityType: 'EmailTemplate',
            entityId: id,
            userId,
            userEmail,
            details: data,
        });

        return tmpl;
    }

    async toggleEmailTemplate(id: string, isActive: boolean, userId: string, userEmail: string) {
        const tmpl = await this.prisma.emailTemplate.update({
            where: { id },
            data: { isActive },
        });

        await this.audit.createLog({
            action: 'TOGGLE_EMAIL_TEMPLATE',
            entityType: 'EmailTemplate',
            entityId: id,
            userId,
            userEmail,
            details: { isActive },
        });

        return tmpl;
    }

    // WhatsApp Templates
    async getWhatsAppTemplates() {
        return this.prisma.whatsAppTemplate.findMany({ orderBy: { createdAt: 'desc' } });
    }

    async updateWhatsAppTemplate(id: string, data: any, userId: string, userEmail: string) {
        const tmpl = await this.prisma.whatsAppTemplate.update({
            where: { id },
            data,
        });

        await this.audit.createLog({
            action: 'UPDATE_WHATSAPP_TEMPLATE',
            entityType: 'WhatsAppTemplate',
            entityId: id,
            userId,
            userEmail,
            details: data,
        });

        return tmpl;
    }

    async toggleWhatsAppTemplate(id: string, isActive: boolean, userId: string, userEmail: string) {
        const tmpl = await this.prisma.whatsAppTemplate.update({
            where: { id },
            data: { isActive },
        });

        await this.audit.createLog({
            action: 'TOGGLE_WHATSAPP_TEMPLATE',
            entityType: 'WhatsAppTemplate',
            entityId: id,
            userId,
            userEmail,
            details: { isActive },
        });

        return tmpl;
    }
}
