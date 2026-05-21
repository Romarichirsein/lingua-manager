import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSupportTicketDto } from './dto/create-support-ticket.dto';
import { ReplySupportTicketDto } from './dto/reply-support-ticket.dto';
import { UpdateSupportTicketDto } from './dto/update-support-ticket.dto';
import { StorageService } from '../storage/storage.service';
import { SupportUploadedFile } from './support-upload.type';

const LEGACY_STORE_KEY = 'support_tickets_store_v1';
const TICKET_STATUSES = ['NEW', 'IN_PROGRESS', 'RESOLVED', 'CLOSED'] as const;
const TICKET_PRIORITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
const SUPPORT_CATEGORIES = [
  'TECHNIQUE',
  'FACTURATION',
  'FORMATION',
  'FEATURE',
  'BUG',
  'AUTRE',
] as const;
const MAX_SUPPORT_ATTACHMENTS = 5;
const MAX_SUPPORT_ATTACHMENT_SIZE = 10 * 1024 * 1024;
type SupportTicketStatus = (typeof TICKET_STATUSES)[number];
type SupportTicketPriority = (typeof TICKET_PRIORITIES)[number];
type SupportCategory = (typeof SUPPORT_CATEGORIES)[number];

@Injectable()
export class SupportService {
  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
    private readonly storage: StorageService,
  ) {}

  private prismaAny() {
    return this.prisma as any;
  }

  private isMissingTableError(error: any) {
    return error?.code === 'P2021' || `${error?.message || ''}`.includes('does not exist');
  }

  private toStatus(status?: string): SupportTicketStatus | undefined {
    if (!status) return undefined;
    const up = status.toUpperCase();
    return TICKET_STATUSES.includes(up as SupportTicketStatus)
      ? (up as SupportTicketStatus)
      : undefined;
  }

  private toPriority(priority?: string): SupportTicketPriority | undefined {
    if (!priority) return undefined;
    const up = priority.toUpperCase();
    return TICKET_PRIORITIES.includes(up as SupportTicketPriority)
      ? (up as SupportTicketPriority)
      : undefined;
  }

  private toCategory(category?: string): SupportCategory | undefined {
    if (!category) return undefined;
    const up = category.toUpperCase();
    return SUPPORT_CATEGORIES.includes(up as SupportCategory)
      ? (up as SupportCategory)
      : undefined;
  }

  private parseTags(tags?: string | null): string[] {
    if (!tags) return [];
    try {
      const parsed = JSON.parse(tags);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private serializeTags(tags?: string[]): string | null {
    if (!tags || tags.length === 0) return null;
    return JSON.stringify(tags);
  }

  private extractCategory(tags: string[]): SupportCategory {
    const categoryTag = tags.find((tag) => `${tag}`.startsWith('category:'));
    const category = categoryTag?.split(':')[1];
    return this.toCategory(category) || 'AUTRE';
  }

  private mergeCategoryIntoTags(tags: string[] = [], category?: string) {
    const normalizedCategory = this.toCategory(category) || 'AUTRE';
    const cleaned = tags.filter((tag) => !`${tag}`.startsWith('category:'));
    return Array.from(new Set([...cleaned, `category:${normalizedCategory}`]));
  }

  private roundHours(from?: Date | string | null, to?: Date | string | null) {
    if (!from || !to) return null;
    const start = new Date(from).getTime();
    const end = new Date(to).getTime();
    return Math.round(((end - start) / (1000 * 60 * 60)) * 10) / 10;
  }

  private getSlaTargets(priority: string) {
    const critical = priority === 'CRITICAL';
    return {
      firstResponseTargetHours: critical ? 1 : 4,
      resolutionTargetHours: critical ? 8 : 24,
    };
  }

  private buildSlaMetrics(ticket: any) {
    const replies = Array.isArray(ticket.replies) ? ticket.replies : [];
    const firstReplyAt = replies.length > 0 ? replies[0].createdAt : null;
    const resolvedAt =
      ['RESOLVED', 'CLOSED'].includes(ticket.status) && ticket.updatedAt
        ? ticket.updatedAt
        : null;
    const createdAt = ticket.createdAt;
    const openDurationHours = this.roundHours(createdAt, new Date()) || 0;
    const firstResponseHours = this.roundHours(createdAt, firstReplyAt);
    const resolutionHours = this.roundHours(createdAt, resolvedAt);
    const targets = this.getSlaTargets(ticket.priority);

    return {
      firstResponseAt: firstReplyAt,
      resolvedAt,
      openDurationHours,
      firstResponseHours,
      resolutionHours,
      firstResponseTargetHours: targets.firstResponseTargetHours,
      resolutionTargetHours: targets.resolutionTargetHours,
      firstResponseBreached:
        typeof firstResponseHours === 'number'
          ? firstResponseHours > targets.firstResponseTargetHours
          : openDurationHours > targets.firstResponseTargetHours &&
            !['RESOLVED', 'CLOSED'].includes(ticket.status),
      resolutionBreached:
        typeof resolutionHours === 'number'
          ? resolutionHours > targets.resolutionTargetHours
          : openDurationHours > targets.resolutionTargetHours &&
            !['RESOLVED', 'CLOSED'].includes(ticket.status),
    };
  }

  private sanitizeFileName(fileName: string) {
    return String(fileName || 'piece-jointe')
      .replace(/[^\w.\-() ]+/g, '_')
      .replace(/\s+/g, ' ')
      .trim();
  }

  private validateAttachments(files?: SupportUploadedFile[]) {
    if (!files || files.length === 0) {
      return;
    }

    if (files.length > MAX_SUPPORT_ATTACHMENTS) {
      throw new BadRequestException(
        `Maximum ${MAX_SUPPORT_ATTACHMENTS} pieces jointes par envoi.`,
      );
    }

    for (const file of files) {
      if (!file?.buffer?.length) {
        throw new BadRequestException('Fichier joint invalide.');
      }
      if (file.size > MAX_SUPPORT_ATTACHMENT_SIZE) {
        throw new BadRequestException(
          `${file.originalname} depasse la taille maximale de 10 MB.`,
        );
      }
    }
  }

  private mapAttachment(attachment: any) {
    return {
      id: attachment.id,
      fileName: attachment.fileName,
      contentType: attachment.contentType || null,
      sizeBytes: attachment.sizeBytes,
      createdAt: attachment.createdAt,
    };
  }

  private async persistAttachments(input: {
    ticketId: string;
    replyId?: string;
    schoolId: string;
    files?: SupportUploadedFile[];
    uploadedById: string;
  }) {
    this.validateAttachments(input.files);

    if (!input.files || input.files.length === 0) {
      return [];
    }

    const records: any[] = [];
    for (const file of input.files) {
      const safeName = this.sanitizeFileName(file.originalname);
      const key = [
        'support',
        input.schoolId,
        input.ticketId,
        input.replyId || 'ticket',
        `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safeName}`,
      ].join('/');

      const uploaded = await this.storage.uploadObject({
        key,
        body: file.buffer,
        contentType: file.mimetype || 'application/octet-stream',
        metadata: {
          module: 'support',
          schoolId: input.schoolId,
          ticketId: input.ticketId,
          replyId: input.replyId || '',
        },
      });

      const attachment = await this.prismaAny().supportTicketAttachment.create({
        data: {
          ticketId: input.replyId ? null : input.ticketId,
          replyId: input.replyId || null,
          uploadedById: input.uploadedById,
          fileName: safeName,
          storageKey: uploaded.key,
          fileUrl: uploaded.url,
          contentType: file.mimetype || 'application/octet-stream',
          sizeBytes: file.size,
        },
      });

      records.push(attachment);
    }

    return records;
  }

  private mapTicket(ticket: any) {
    const tags = this.parseTags(ticket.tags);
    return {
      id: ticket.id,
      schoolId: ticket.schoolId,
      schoolName: ticket.school?.name || 'Unknown',
      subject: ticket.subject,
      description: ticket.description,
      status: ticket.status,
      priority: ticket.priority,
      category: this.extractCategory(tags),
      assignedTo: ticket.assignedToId || null,
      tags,
      createdBy: ticket.createdById,
      createdByEmail: ticket.createdBy?.email || null,
      createdAt: ticket.createdAt,
      updatedAt: ticket.updatedAt,
      lastMessageAt: ticket.lastMessageAt || ticket.updatedAt,
      sla: this.buildSlaMetrics(ticket),
      attachments: (ticket.attachments || []).map((attachment: any) =>
        this.mapAttachment(attachment),
      ),
      replies: (ticket.replies || []).map((r: any) => ({
        id: r.id,
        message: r.message,
        authorId: r.authorId,
        authorEmail: r.author?.email || 'unknown@system.local',
        authorRole: r.author?.role || 'SUPER_ADMIN',
        createdAt: r.createdAt,
        attachments: (r.attachments || []).map((attachment: any) =>
          this.mapAttachment(attachment),
        ),
      })),
    };
  }

  private mapLegacyTicket(ticket: any) {
    const tags = Array.isArray(ticket.tags) ? ticket.tags : [];
    return {
      ...ticket,
      category: this.extractCategory(tags),
      tags,
      sla: this.buildSlaMetrics(ticket),
      attachments: Array.isArray(ticket.attachments) ? ticket.attachments : [],
      replies: Array.isArray(ticket.replies)
        ? ticket.replies.map((reply: any) => ({
            ...reply,
            attachments: Array.isArray(reply.attachments)
              ? reply.attachments
              : [],
          }))
        : [],
    };
  }

  private async loadLegacyStore(): Promise<{ tickets: any[] }> {
    const row = await this.prisma.findPlatformSetting(LEGACY_STORE_KEY);

    if (!row) return { tickets: [] };

    try {
      const parsed = JSON.parse(row.value);
      return {
        tickets: Array.isArray(parsed?.tickets) ? parsed.tickets : [],
      };
    } catch {
      return { tickets: [] };
    }
  }

  private async saveLegacyStore(store: { tickets: any[] }) {
    await this.prisma.upsertPlatformSetting(
      LEGACY_STORE_KEY,
      JSON.stringify(store),
      'Persisted support tickets store (legacy fallback).',
    );
  }

  private async listTicketsLegacy(filters?: {
    schoolId?: string;
    status?: string;
    priority?: string;
    assignedTo?: string;
    category?: string;
    search?: string;
  }) {
    const store = await this.loadLegacyStore();
    let items = [...store.tickets];

    if (filters?.schoolId) items = items.filter((t) => t.schoolId === filters.schoolId);
    if (filters?.status && filters.status !== 'all') {
      const status = filters.status.toUpperCase();
      items = items.filter((t) => t.status === status);
    }
    if (filters?.priority && filters.priority !== 'all') {
      const priority = filters.priority.toUpperCase();
      items = items.filter((t) => t.priority === priority);
    }
    if (filters?.assignedTo) items = items.filter((t) => t.assignedTo === filters.assignedTo);
    if (filters?.category && filters.category !== 'all') {
      const category = this.toCategory(filters.category);
      if (category) {
        items = items.filter(
          (t) => this.extractCategory(Array.isArray(t.tags) ? t.tags : []) === category,
        );
      }
    }
    if (filters?.search) {
      const needle = filters.search.toLowerCase();
      items = items.filter(
        (t) =>
          `${t.subject || ''}`.toLowerCase().includes(needle) ||
          `${t.description || ''}`.toLowerCase().includes(needle) ||
          `${t.schoolName || ''}`.toLowerCase().includes(needle),
      );
    }

    const sorted = items.sort(
      (a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime(),
    );
    return { items: sorted.map((ticket) => this.mapLegacyTicket(ticket)), total: sorted.length };
  }

  private async migrateLegacyStoreIfNeeded() {
    try {
      const db = this.prismaAny();
      const hasTickets = await db.supportTicket.count();
      if (hasTickets > 0) return;

      const legacy = await this.loadLegacyStore();
      const tickets = legacy.tickets;
      if (tickets.length === 0) return;

      for (const legacyTicket of tickets) {
        const school = await this.prisma.school.findUnique({
          where: { id: legacyTicket.schoolId },
          select: { id: true },
        });
        if (!school) continue;

        const creator = await this.prisma.user.findUnique({
          where: { id: legacyTicket.createdBy },
          select: { id: true },
        });
        if (!creator) continue;

        const created = await db.supportTicket.create({
          data: {
            schoolId: legacyTicket.schoolId,
            subject: legacyTicket.subject || 'Legacy ticket',
            description: legacyTicket.description || '',
            status: this.toStatus(legacyTicket.status) || 'NEW',
            priority: this.toPriority(legacyTicket.priority) || 'MEDIUM',
            assignedToId: legacyTicket.assignedTo || null,
            createdById: creator.id,
            tags: this.serializeTags(legacyTicket.tags || []),
            createdAt: legacyTicket.createdAt ? new Date(legacyTicket.createdAt) : new Date(),
            updatedAt: legacyTicket.updatedAt ? new Date(legacyTicket.updatedAt) : new Date(),
            lastMessageAt: legacyTicket.lastMessageAt
              ? new Date(legacyTicket.lastMessageAt)
              : new Date(),
          },
        });

        const replies = Array.isArray(legacyTicket.replies) ? legacyTicket.replies : [];
        for (const reply of replies) {
          const author = await this.prisma.user.findUnique({
            where: { id: reply.authorId },
            select: { id: true },
          });
          if (!author) continue;
          await db.supportTicketReply.create({
            data: {
              ticketId: created.id,
              authorId: author.id,
              message: reply.message || '',
              createdAt: reply.createdAt ? new Date(reply.createdAt) : new Date(),
            },
          });
        }
      }
    } catch (error) {
      if (!this.isMissingTableError(error)) {
        throw error;
      }
    }
  }

  async listTickets(filters?: {
    schoolId?: string;
    status?: string;
    priority?: string;
    assignedTo?: string;
    category?: string;
    search?: string;
  }) {
    await this.migrateLegacyStoreIfNeeded();

    try {
      const db = this.prismaAny();
      const where: any = {};
      if (filters?.schoolId) where.schoolId = filters.schoolId;

      const status = this.toStatus(filters?.status);
      if (status && filters?.status !== 'all') where.status = status;

      const priority = this.toPriority(filters?.priority);
      if (priority && filters?.priority !== 'all') where.priority = priority;

      if (filters?.assignedTo) where.assignedToId = filters.assignedTo;
      const category = this.toCategory(filters?.category);
      if (category && filters?.category !== 'all') {
        where.tags = { contains: `category:${category}` };
      }

      if (filters?.search) {
        where.OR = [
          { subject: { contains: filters.search, mode: 'insensitive' } },
          { description: { contains: filters.search, mode: 'insensitive' } },
          { school: { name: { contains: filters.search, mode: 'insensitive' } } },
        ];
      }

      const items = await db.supportTicket.findMany({
        where,
        include: {
          school: { select: { name: true } },
          createdBy: { select: { email: true } },
          attachments: {
            orderBy: { createdAt: 'asc' },
          },
          replies: {
            include: {
              author: { select: { email: true, role: true } },
              attachments: {
                orderBy: { createdAt: 'asc' },
              },
            },
            orderBy: { createdAt: 'asc' },
          },
        },
        orderBy: { updatedAt: 'desc' },
      });

      return {
        items: items.map((t: any) => this.mapTicket(t)),
        total: items.length,
      };
    } catch (error) {
      if (this.isMissingTableError(error)) {
        return this.listTicketsLegacy(filters);
      }
      throw error;
    }
  }

  async getTicketById(id: string) {
    await this.migrateLegacyStoreIfNeeded();

    try {
      const db = this.prismaAny();
      const ticket = await db.supportTicket.findUnique({
        where: { id },
        include: {
          school: { select: { name: true } },
          createdBy: { select: { email: true } },
          attachments: {
            orderBy: { createdAt: 'asc' },
          },
          replies: {
            include: {
              author: { select: { email: true, role: true } },
              attachments: {
                orderBy: { createdAt: 'asc' },
              },
            },
            orderBy: { createdAt: 'asc' },
          },
        },
      });

      if (!ticket) {
        throw new NotFoundException('Support ticket not found');
      }

      return this.mapTicket(ticket);
    } catch (error) {
      if (!this.isMissingTableError(error)) throw error;

      const store = await this.loadLegacyStore();
      const ticket = store.tickets.find((t) => t.id === id);
      if (!ticket) {
        throw new NotFoundException('Support ticket not found');
      }
      return this.mapLegacyTicket(ticket);
    }
  }

  async listTicketsForSchool(
    schoolId: string,
    filters?: { status?: string; priority?: string; category?: string; search?: string },
  ) {
    return this.listTickets({
      schoolId,
      status: filters?.status,
      priority: filters?.priority,
      category: filters?.category,
      search: filters?.search,
    });
  }

  async getTicketByIdForSchool(schoolId: string, id: string) {
    const ticket = await this.getTicketById(id);
    if (ticket.schoolId !== schoolId) {
      throw new NotFoundException('Support ticket not found');
    }
    return ticket;
  }

  async createTicketForSchool(
    schoolId: string,
    dto: {
      subject: string;
      description: string;
      priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
      tags?: string[];
      category?: SupportCategory;
    },
    actor: any,
    files?: SupportUploadedFile[],
  ) {
    return this.createTicket(
      {
        schoolId,
        subject: dto.subject,
        description: dto.description,
        priority: dto.priority,
        tags: dto.tags,
        category: dto.category,
      },
      actor,
      files,
    );
  }

  async createTicket(
    dto: CreateSupportTicketDto,
    actor: any,
    files?: SupportUploadedFile[],
  ) {
    const school = await this.prisma.school.findUnique({
      where: { id: dto.schoolId },
      select: { id: true, name: true },
    });

    if (!school) {
      throw new NotFoundException('School not found');
    }

    const priority = this.toPriority(dto.priority) || 'MEDIUM';

    try {
      await this.migrateLegacyStoreIfNeeded();
      const db = this.prismaAny();
      const created = await db.supportTicket.create({
        data: {
          schoolId: dto.schoolId,
          subject: dto.subject.trim(),
          description: dto.description.trim(),
          status: 'NEW',
          priority,
          assignedToId: dto.assignedTo || null,
          createdById: actor.sub,
          tags: this.serializeTags(
            this.mergeCategoryIntoTags(dto.tags || [], dto.category),
          ),
          lastMessageAt: new Date(),
        },
        include: {
          school: { select: { name: true } },
          createdBy: { select: { email: true } },
          attachments: {
            orderBy: { createdAt: 'asc' },
          },
          replies: {
            include: {
              author: { select: { email: true, role: true } },
              attachments: {
                orderBy: { createdAt: 'asc' },
              },
            },
          },
        },
      });

      if (files?.length) {
        await this.persistAttachments({
          ticketId: created.id,
          schoolId: created.schoolId,
          uploadedById: actor.sub,
          files,
        });
      }

      const hydrated = await db.supportTicket.findUnique({
        where: { id: created.id },
        include: {
          school: { select: { name: true } },
          createdBy: { select: { email: true } },
          attachments: {
            orderBy: { createdAt: 'asc' },
          },
          replies: {
            include: {
              author: { select: { email: true, role: true } },
              attachments: {
                orderBy: { createdAt: 'asc' },
              },
            },
            orderBy: { createdAt: 'asc' },
          },
        },
      });

      await this.auditService.createLog({
        action: 'SUPPORT_TICKET_CREATED',
        entityType: 'SupportTicket',
        entityId: created.id,
        userId: actor.sub,
        userEmail: actor.email,
        userRole: actor.role,
        schoolId: created.schoolId,
        details: { subject: created.subject, priority: created.priority },
      });

      return this.mapTicket(hydrated || created);
    } catch (error) {
      if (!this.isMissingTableError(error)) throw error;

      const now = new Date().toISOString();
      const legacyTicket = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        schoolId: school.id,
        schoolName: school.name,
        subject: dto.subject.trim(),
        description: dto.description.trim(),
        status: 'NEW',
        priority,
        assignedTo: dto.assignedTo || null,
        tags: this.mergeCategoryIntoTags(dto.tags || [], dto.category),
        createdBy: actor.sub,
        createdByEmail: actor.email,
        createdAt: now,
        updatedAt: now,
        lastMessageAt: now,
        attachments: [],
        replies: [],
      };
      const store = await this.loadLegacyStore();
      store.tickets.push(legacyTicket);
      await this.saveLegacyStore(store);
      return this.mapLegacyTicket(legacyTicket);
    }
  }

  async updateTicket(id: string, dto: UpdateSupportTicketDto, actor: any) {
    try {
      const db = this.prismaAny();
      const existing = await db.supportTicket.findUnique({
        where: { id },
        select: { id: true, schoolId: true },
      });
      if (!existing) throw new NotFoundException('Support ticket not found');

      const updated = await db.supportTicket.update({
        where: { id },
        data: {
          subject: dto.subject?.trim(),
          description: dto.description?.trim(),
          status: this.toStatus(dto.status),
          priority: this.toPriority(dto.priority),
          assignedToId:
            dto.assignedTo === undefined ? undefined : dto.assignedTo || null,
          tags:
            dto.tags === undefined && dto.category === undefined
              ? undefined
              : this.serializeTags(
                  this.mergeCategoryIntoTags(
                    dto.tags === undefined
                      ? this.parseTags((await db.supportTicket.findUnique({
                          where: { id },
                          select: { tags: true },
                        }))?.tags)
                      : dto.tags,
                    dto.category,
                  ),
                ),
          updatedAt: new Date(),
        },
        include: {
          school: { select: { name: true } },
          createdBy: { select: { email: true } },
          attachments: {
            orderBy: { createdAt: 'asc' },
          },
          replies: {
            include: {
              author: { select: { email: true, role: true } },
              attachments: {
                orderBy: { createdAt: 'asc' },
              },
            },
            orderBy: { createdAt: 'asc' },
          },
        },
      });

      await this.auditService.createLog({
        action: 'SUPPORT_TICKET_UPDATED',
        entityType: 'SupportTicket',
        entityId: updated.id,
        userId: actor.sub,
        userEmail: actor.email,
        userRole: actor.role,
        schoolId: updated.schoolId,
        details: {
          status: updated.status,
          priority: updated.priority,
          assignedTo: updated.assignedToId,
        },
      });

      return this.mapTicket(updated);
    } catch (error) {
      if (!this.isMissingTableError(error)) throw error;

      const store = await this.loadLegacyStore();
      const idx = store.tickets.findIndex((t) => t.id === id);
      if (idx < 0) throw new NotFoundException('Support ticket not found');

      const t = store.tickets[idx];
      t.subject = dto.subject?.trim() ?? t.subject;
      t.description = dto.description?.trim() ?? t.description;
      t.status = this.toStatus(dto.status) || t.status;
      t.priority = this.toPriority(dto.priority) || t.priority;
      t.assignedTo = dto.assignedTo === undefined ? t.assignedTo : dto.assignedTo || null;
      t.tags =
        dto.tags === undefined && dto.category === undefined
          ? t.tags
          : this.mergeCategoryIntoTags(dto.tags ?? t.tags ?? [], dto.category);
      t.updatedAt = new Date().toISOString();
      store.tickets[idx] = t;
      await this.saveLegacyStore(store);
      return this.mapLegacyTicket(t);
    }
  }

  async getOverview() {
    const result = await this.listTickets();
    const tickets = result.items || [];
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const last30Days = tickets.filter(
      (ticket: any) => new Date(ticket.createdAt) >= thirtyDaysAgo,
    );
    const withFirstResponse = tickets.filter(
      (ticket: any) => typeof ticket.sla?.firstResponseHours === 'number',
    );
    const resolvedTickets = tickets.filter(
      (ticket: any) => typeof ticket.sla?.resolutionHours === 'number',
    );
    const avg = (values: number[]) =>
      values.length === 0
        ? 0
        : Math.round(
            (values.reduce((sum, value) => sum + value, 0) / values.length) * 10,
          ) / 10;

    const categoryCounts = last30Days.reduce(
      (accumulator: Record<string, number>, ticket: any) => {
        const category = ticket.category || 'AUTRE';
        accumulator[category] = (accumulator[category] || 0) + 1;
        return accumulator;
      },
      {},
    );

    const categories = Object.entries(categoryCounts)
      .map(([category, count]) => ({
        category: category as SupportCategory,
        count: Number(count),
      }))
      .sort((left, right) => right.count - left.count);

    return {
      updatedAt: new Date().toISOString(),
      stats: {
        total: tickets.length,
        open: tickets.filter((ticket: any) => ticket.status === 'NEW').length,
        inProgress: tickets.filter((ticket: any) => ticket.status === 'IN_PROGRESS')
          .length,
        resolved30d: last30Days.filter((ticket: any) =>
          ['RESOLVED', 'CLOSED'].includes(ticket.status),
        ).length,
        criticalOpen: tickets.filter(
          (ticket: any) =>
            ['NEW', 'IN_PROGRESS'].includes(ticket.status) &&
            ticket.priority === 'CRITICAL',
        ).length,
        unassigned: tickets.filter((ticket: any) => !ticket.assignedTo).length,
        slaBreached: tickets.filter(
          (ticket: any) =>
            ticket.sla?.firstResponseBreached || ticket.sla?.resolutionBreached,
        ).length,
        avgFirstResponseHours: avg(
          withFirstResponse.map((ticket: any) => ticket.sla.firstResponseHours),
        ),
        avgResolutionHours: avg(
          resolvedTickets.map((ticket: any) => ticket.sla.resolutionHours),
        ),
      },
      categories,
      priorities: TICKET_PRIORITIES.map((priority) => ({
        priority,
        count: tickets.filter((ticket: any) => ticket.priority === priority).length,
      })),
      slaTargets: {
        standardFirstResponseHours: 4,
        standardResolutionHours: 24,
        criticalFirstResponseHours: 1,
        criticalResolutionHours: 8,
      },
    };
  }

  async replyToTicket(
    id: string,
    dto: ReplySupportTicketDto,
    actor: any,
    files?: SupportUploadedFile[],
  ) {
    try {
      const db = this.prismaAny();
      const existing = await db.supportTicket.findUnique({
        where: { id },
        select: { id: true, schoolId: true, status: true },
      });
      if (!existing) throw new NotFoundException('Support ticket not found');

      const nextStatus =
        this.toStatus(dto.status) ||
        (existing.status === 'NEW' ? 'IN_PROGRESS' : existing.status);

      const reply = await db.$transaction(async (tx: any) => {
        const createdReply = await tx.supportTicketReply.create({
          data: {
            ticketId: id,
            authorId: actor.sub,
            message: dto.message.trim(),
          },
        });

        await tx.supportTicket.update({
          where: { id },
          data: {
            status: nextStatus,
            lastMessageAt: new Date(),
            updatedAt: new Date(),
          },
        });

        return createdReply;
      });

      if (files?.length) {
        await this.persistAttachments({
          ticketId: id,
          replyId: reply.id,
          schoolId: existing.schoolId,
          uploadedById: actor.sub,
          files,
        });
      }

      const updated = await db.supportTicket.findUnique({
        where: { id },
        include: {
          school: { select: { name: true } },
          createdBy: { select: { email: true } },
          attachments: {
            orderBy: { createdAt: 'asc' },
          },
          replies: {
            include: {
              author: { select: { email: true, role: true } },
              attachments: {
                orderBy: { createdAt: 'asc' },
              },
            },
            orderBy: { createdAt: 'asc' },
          },
        },
      });

      await this.auditService.createLog({
        action: 'SUPPORT_TICKET_REPLIED',
        entityType: 'SupportTicket',
        entityId: id,
        userId: actor.sub,
        userEmail: actor.email,
        userRole: actor.role,
        schoolId: existing.schoolId,
        details: { status: nextStatus },
      });

      return this.mapTicket(updated);
    } catch (error) {
      if (!this.isMissingTableError(error)) throw error;

      const store = await this.loadLegacyStore();
      const idx = store.tickets.findIndex((t) => t.id === id);
      if (idx < 0) throw new NotFoundException('Support ticket not found');

      const ticket = store.tickets[idx];
      const nextStatus =
        this.toStatus(dto.status) ||
        (ticket.status === 'NEW' ? 'IN_PROGRESS' : ticket.status);
      const reply = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        message: dto.message.trim(),
        authorId: actor.sub,
        authorEmail: actor.email,
        authorRole: actor.role,
        createdAt: new Date().toISOString(),
        attachments: [],
      };
      ticket.replies = [...(ticket.replies || []), reply];
      ticket.status = nextStatus;
      ticket.lastMessageAt = reply.createdAt;
      ticket.updatedAt = reply.createdAt;
      store.tickets[idx] = ticket;
      await this.saveLegacyStore(store);
      return this.mapLegacyTicket(ticket);
    }
  }

  async replyToTicketForSchool(
    schoolId: string,
    id: string,
    dto: ReplySupportTicketDto,
    actor: any,
    files?: SupportUploadedFile[],
  ) {
    await this.getTicketByIdForSchool(schoolId, id);
    return this.replyToTicket(id, dto, actor, files);
  }

  async getAttachmentForAdmin(id: string) {
    const attachment = await this.prismaAny().supportTicketAttachment.findUnique({
      where: { id },
      include: {
        ticket: {
          select: { id: true, schoolId: true, subject: true },
        },
        reply: {
          include: {
            ticket: {
              select: { id: true, schoolId: true, subject: true },
            },
          },
        },
      },
    });

    if (!attachment) {
      throw new NotFoundException('Piece jointe introuvable.');
    }

    return attachment;
  }

  async getAttachmentForSchool(schoolId: string, id: string) {
    const attachment = await this.getAttachmentForAdmin(id);
    const attachmentSchoolId =
      attachment.ticket?.schoolId || attachment.reply?.ticket?.schoolId;

    if (attachmentSchoolId !== schoolId) {
      throw new NotFoundException('Piece jointe introuvable.');
    }

    return attachment;
  }
}
