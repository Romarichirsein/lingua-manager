import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Response } from 'express';
import PDFDocument = require('pdfkit');
import { Queue } from 'bullmq';
import { StudentStatus } from '@prisma/client';
import { AuditService } from '../audit/audit.service';
import { SystemCacheService } from '../common/cache/system-cache.service';
import { PrismaService } from '../prisma/prisma.service';
import type { GeneratedDocumentRecord } from '../schools/school-generated-documents.service';
import { SchoolRegistryService } from '../schools/school-registry.service';
import { CreateStudentDto } from './dto/create-student.dto';
import { UpdateStudentDto } from './dto/update-student.dto';
import { UpdateStudentPrivacyDto } from './dto/update-student-privacy.dto';

type BulkImportDuplicateMode = 'skip' | 'update';
type StudentListFilters = {
  search?: string;
  status?: StudentStatus;
  level?: string;
  language?: string;
  sessionId?: string;
  balance?: string;
  age?: string;
  enrolledSince?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
};

type StudentPrivacyState = {
  consentGranted?: boolean | null;
  consentDate?: string | null;
  consentSource?: string | null;
  notes?: string | null;
  exportCount?: number;
  lastExportedAt?: string | null;
  anonymizedAt?: string | null;
  anonymizedBy?: string | null;
  anonymizationReason?: string | null;
};

@Injectable()
export class StudentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: SchoolRegistryService,
    private readonly auditService: AuditService,
    private readonly cache: SystemCacheService,
    @Optional()
    @InjectQueue('student-imports')
    private readonly studentImportQueue?: Queue,
  ) {}

  async create(createStudentDto: CreateStudentDto, schoolId: string) {
    if (createStudentDto.email || createStudentDto.phone) {
      const existingStudent = await this.prisma.student.findFirst({
        where: {
          schoolId,
          OR: [
            createStudentDto.email ? { email: createStudentDto.email } : undefined,
            createStudentDto.phone ? { phone: createStudentDto.phone } : undefined,
          ].filter(Boolean) as any,
        },
      });

      if (existingStudent) {
        throw new ConflictException(
          'Un etudiant avec cet email ou telephone existe deja.',
        );
      }
    }

    const created = await this.prisma.student.create({
      data: {
        ...createStudentDto,
        schoolId,
        birthDate: createStudentDto.birthDate
          ? new Date(createStudentDto.birthDate)
          : undefined,
      },
    });
    this.invalidateSearchCache(schoolId);
    return created;
  }

  async findAll(
    schoolId: string | undefined,
    filters: StudentListFilters,
  ) {
    const where: any = {};

    if (schoolId) where.schoolId = schoolId;
    if (filters.status) where.status = filters.status;
    if (filters.level) where.level = filters.level;
    if (filters.language) where.language = filters.language;
    if (filters.sessionId) where.enrollments = { some: { sessionId: filters.sessionId } };

    if (filters.balance === 'debt') {
      where.enrollments = {
        ...where.enrollments,
        some: { ...where.enrollments?.some, balance: { gt: 0 } },
      };
    } else if (filters.balance === 'paid') {
      where.enrollments = {
        ...where.enrollments,
        none: { balance: { gt: 0 } },
        some: { status: 'EN_COURS' },
      };
    }

    if (filters.age === 'minor' || filters.age === 'adult') {
      const eighteenYearsAgo = new Date();
      eighteenYearsAgo.setFullYear(eighteenYearsAgo.getFullYear() - 18);
      where.birthDate =
        filters.age === 'minor'
          ? { gt: eighteenYearsAgo }
          : { lte: eighteenYearsAgo };
    }

    if (filters.enrolledSince === '30d') {
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      where.createdAt = { gte: thirtyDaysAgo };
    }

    if (filters.search) {
      where.OR = [
        { name: { contains: filters.search, mode: 'insensitive' } },
        { email: { contains: filters.search, mode: 'insensitive' } },
        { phone: { contains: filters.search, mode: 'insensitive' } },
        { id: { contains: filters.search, mode: 'insensitive' } },
      ];
    }

    const students = await this.prisma.student.findMany({
      where,
      orderBy: { name: 'asc' },
      include: {
        enrollments: {
          include: { session: { select: { name: true } } },
          orderBy: { registrationDate: 'desc' },
        },
        payments: {
          select: { amount: true },
        },
        _count: {
          select: { payments: true, enrollments: true },
        },
      },
    });

    const sortBy = filters.sortBy || 'name';
    const direction = filters.sortOrder === 'desc' ? -1 : 1;

    if (sortBy === 'session' || sortBy === 'level' || sortBy === 'createdAt') {
      return [...students].sort((a, b) => {
        if (sortBy === 'createdAt') {
          return (
            (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) *
            direction
          );
        }

        const aEnrollment = a.enrollments?.[0];
        const bEnrollment = b.enrollments?.[0];

        if (sortBy === 'session') {
          const aValue = aEnrollment?.session?.name || '';
          const bValue = bEnrollment?.session?.name || '';
          return aValue.localeCompare(bValue, 'fr', { sensitivity: 'base' }) * direction;
        }

        const aValue = aEnrollment?.level || a.level || '';
        const bValue = bEnrollment?.level || b.level || '';
        return aValue.localeCompare(bValue, 'fr', { sensitivity: 'base' }) * direction;
      });
    }

    if (sortBy === 'name') {
      return [...students].sort((a, b) =>
        a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }) * direction,
      );
    }

    return students;
  }

  async findAllPaginated(
    schoolId: string | undefined,
    filters: StudentListFilters,
    page = 1,
    limit = 50,
  ) {
    const safePage = Math.max(1, Number(page) || 1);
    const safeLimit = Math.min(200, Math.max(1, Number(limit) || 50));
    const students = await this.findAll(schoolId, filters);
    const total = students.length;
    const totalPages = Math.max(1, Math.ceil(total / safeLimit));
    const start = (safePage - 1) * safeLimit;

    return {
      students: students.slice(start, start + safeLimit),
      pagination: {
        page: safePage,
        limit: safeLimit,
        total,
        totalPages,
      },
    };
  }

  async getStats(schoolId?: string) {
    const where = schoolId ? { schoolId } : {};
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);

    const [total, active, inactive, newThisMonth, indebtedStudents, balances, byLevel] =
      await Promise.all([
        this.prisma.student.count({ where }),
        this.prisma.student.count({
          where: { ...where, status: StudentStatus.ACTIVE },
        }),
        this.prisma.student.count({
          where: { ...where, status: StudentStatus.INACTIVE },
        }),
        this.prisma.student.count({
          where: {
            ...where,
            createdAt: { gte: monthStart },
          },
        }),
        this.prisma.student.count({
          where: {
            ...(schoolId ? { schoolId } : {}),
            enrollments: {
              some: {
                balance: { gt: 0 },
              },
            },
          },
        }),
        this.prisma.enrollment.aggregate({
          where: schoolId ? { schoolId } : undefined,
          _sum: {
            balance: true,
            price: true,
            totalPaid: true,
          },
          _count: { _all: true },
        }),
        this.prisma.student.groupBy({
          by: ['level'],
          where,
          _count: { _all: true },
        }),
      ]);

    return {
      total,
      active,
      inactive,
      newThisMonth,
      indebtedStudents,
      enrollmentCount: balances._count._all,
      outstandingBalance: balances._sum.balance || 0,
      totalBilled: balances._sum.price || 0,
      totalPaid: balances._sum.totalPaid || 0,
      byLevel: byLevel
        .filter((item) => item.level)
        .map((item) => ({
          level: item.level,
          count: item._count._all,
        })),
    };
  }

  async findSuggestions(schoolId: string | undefined, search?: string) {
    const query = String(search || '').trim();
    if (query.length < 2) {
      return [];
    }

    const where: any = {
      OR: [
        { name: { contains: query, mode: 'insensitive' } },
        { firstName: { contains: query, mode: 'insensitive' } },
        { lastName: { contains: query, mode: 'insensitive' } },
        { email: { contains: query, mode: 'insensitive' } },
        { phone: { contains: query, mode: 'insensitive' } },
      ],
    };

    if (schoolId) {
      where.schoolId = schoolId;
    }

    const students = await this.prisma.student.findMany({
      where,
      orderBy: { name: 'asc' },
      take: 8,
      include: {
        enrollments: {
          include: { session: { select: { name: true } } },
          orderBy: { registrationDate: 'desc' },
          take: 1,
        },
      },
    });

    return students.map((student) => ({
      id: student.id,
      name: student.name,
      email: student.email || null,
      phone: student.phone || null,
      status: student.status,
      sessionName: student.enrollments?.[0]?.session?.name || null,
      level: student.enrollments?.[0]?.level || student.level || null,
      language: student.enrollments?.[0]?.language || student.language || null,
    }));
  }

  async findOne(id: string, schoolId?: string) {
    const student = await this.prisma.student.findUnique({
      where: { id },
      include: {
        enrollments: {
          include: { session: true, payments: true },
          orderBy: { registrationDate: 'desc' },
        },
        payments: {
          orderBy: { date: 'desc' },
        },
      },
    });

    if (!student) {
      throw new NotFoundException('Etudiant non trouve');
    }
    if (schoolId && student.schoolId !== schoolId) {
      throw new ForbiddenException('Acces refuse');
    }

    return student;
  }

  async getPrivacyState(id: string, schoolId?: string) {
    const student = await this.findOne(id, schoolId);
    const state = await this.getPrivacyRegistry(id);
    const documents = await this.getStudentDocuments(student.schoolId, id);

    return {
      studentId: student.id,
      isAnonymized: this.isStudentAnonymized(student, state),
      consentGranted:
        typeof state.consentGranted === 'boolean' ? state.consentGranted : null,
      consentDate: state.consentDate || null,
      consentSource: state.consentSource || null,
      notes: state.notes || null,
      anonymizedAt: state.anonymizedAt || null,
      anonymizedBy: state.anonymizedBy || null,
      anonymizationReason: state.anonymizationReason || null,
      exportCount: state.exportCount || 0,
      lastExportedAt: state.lastExportedAt || null,
      enrollmentsCount: student.enrollments.length,
      paymentsCount: student.payments.length,
      documentsCount: documents.length,
    };
  }

  async updatePrivacyState(
    id: string,
    schoolId: string | undefined,
    dto: UpdateStudentPrivacyDto,
    actor: any,
  ) {
    const student = await this.findOne(id, schoolId);
    const current = await this.getPrivacyRegistry(id);

    const next: StudentPrivacyState = {
      ...current,
      consentGranted:
        typeof dto.consentGranted === 'boolean'
          ? dto.consentGranted
          : current.consentGranted ?? null,
      consentDate:
        dto.consentDate ||
        (typeof dto.consentGranted === 'boolean'
          ? new Date().toISOString()
          : current.consentDate || null),
      consentSource: dto.consentSource ?? current.consentSource ?? null,
      notes: dto.notes ?? current.notes ?? null,
    };

    await this.savePrivacyRegistry(id, next);
    await this.auditService.createLog({
      action: 'STUDENT_PRIVACY_UPDATED',
      entityType: 'Student',
      entityId: student.id,
      userId: actor.sub || actor.id,
      userEmail: actor.email,
      userRole: actor.role,
      schoolId: student.schoolId,
      details: next,
    });

    return this.getPrivacyState(id, schoolId);
  }

  async getPrivacyExport(id: string, schoolId: string | undefined, actor: any) {
    const payload = await this.buildPrivacyExportPayload(id, schoolId);
    payload.generatedBy.email = actor.email;
    await this.markPrivacyExported(id, payload.student.schoolId, actor);
    return payload;
  }

  async downloadPrivacyExportPdf(
    id: string,
    schoolId: string | undefined,
    actor: any,
    res: Response,
  ) {
    const payload = await this.buildPrivacyExportPayload(id, schoolId);
    payload.generatedBy.email = actor.email;
    await this.markPrivacyExported(id, payload.student.schoolId, actor);

    const fileSafeName = (payload.student.name || `student-${id}`)
      .replace(/[^a-zA-Z0-9-_]+/g, '-')
      .toLowerCase();

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="privacy-export-${fileSafeName}.pdf"`,
    );

    const doc = new PDFDocument({ margin: 40 });
    doc.pipe(res);

    let y = 40;
    const ensurePageSpace = (needed = 30) => {
      if (y + needed > 760) {
        doc.addPage();
        y = 40;
      }
    };

    const section = (title: string) => {
      ensurePageSpace(32);
      doc.moveTo(40, y).lineTo(555, y).strokeColor('#e2e8f0').stroke();
      y += 10;
      doc.font('Helvetica-Bold').fontSize(14).fillColor('#111827').text(title, 40, y);
      y += 24;
    };

    const line = (label: string, value: string) => {
      ensurePageSpace(22);
      doc.font('Helvetica-Bold').fontSize(11).text(`${label}:`, 40, y);
      doc
        .font('Helvetica')
        .fontSize(11)
        .text(value || '-', 180, y, { width: 360 });
      y += 20;
    };

    doc.font('Helvetica-Bold').fontSize(20).text('EXPORT DONNEES ELEVE', 40, y);
    y += 28;
    doc.font('Helvetica').fontSize(10).fillColor('#475569').text(
      `Genere le ${new Date(payload.exportedAt).toLocaleString('fr-FR')} par ${payload.generatedBy.email}`,
      40,
      y,
    );
    y += 28;

    section('Identite');
    line('Eleve', payload.student.name);
    line('Identifiant', payload.student.id);
    line('Email', payload.student.email || '-');
    line('Telephone', payload.student.phone || '-');
    line('Date de naissance', payload.student.birthDate || '-');
    line('Adresse', payload.student.address || '-');

    section('Consentement et confidentialite');
    line(
      'Consentement',
      payload.privacy.consentGranted === null
        ? 'Non renseigne'
        : payload.privacy.consentGranted
          ? 'Accorde'
          : 'Retire',
    );
    line('Date consentement', payload.privacy.consentDate || '-');
    line('Source', payload.privacy.consentSource || '-');
    line('Anonymise', payload.privacy.isAnonymized ? 'Oui' : 'Non');
    line('Notes', payload.privacy.notes || '-');

    section('Inscriptions');
    if (payload.enrollments.length === 0) {
      line('Inscriptions', 'Aucune inscription');
    } else {
      payload.enrollments.forEach((enrollment) => {
        line(
          `${enrollment.language} ${enrollment.level}`,
          `${enrollment.status} | Prix ${enrollment.price.toLocaleString('fr-FR')} FCFA | Paye ${enrollment.totalPaid.toLocaleString('fr-FR')} FCFA | Reste ${enrollment.balance.toLocaleString('fr-FR')} FCFA`,
        );
      });
    }

    section('Paiements');
    if (payload.payments.length === 0) {
      line('Paiements', 'Aucun paiement');
    } else {
      payload.payments.forEach((payment) => {
        line(
          new Date(payment.date).toLocaleDateString('fr-FR'),
          `${payment.amount.toLocaleString('fr-FR')} FCFA | ${payment.method} | ${payment.purpose} | ${payment.status}`,
        );
      });
    }

    section('Documents');
    if (payload.documents.length === 0) {
      line('Documents', 'Aucun document genere');
    } else {
      payload.documents.forEach((document) => {
        line(
          document.number,
          `${document.type} | ${document.language} ${document.level} | ${new Date(document.generatedAt).toLocaleDateString('fr-FR')}`,
        );
      });
    }

    section('Journal d activite');
    if (payload.auditTrail.length === 0) {
      line('Audit', 'Aucune entree specifique');
    } else {
      payload.auditTrail.slice(0, 20).forEach((item) => {
        line(
          `${item.action} - ${new Date(item.createdAt).toLocaleDateString('fr-FR')}`,
          `${item.userEmail}${item.userRole ? ` (${item.userRole})` : ''}`,
        );
      });
    }

    doc.end();
  }

  async anonymize(
    id: string,
    schoolId: string | undefined,
    dto: { reason: string },
    actor: any,
  ) {
    const student = await this.findOne(id, schoolId);
    const current = await this.getPrivacyRegistry(id);

    if (this.isStudentAnonymized(student, current)) {
      throw new BadRequestException('Cet eleve est deja anonymise');
    }

    const suffix = id.slice(-6).toUpperCase();
    const anonymizedName = `Eleve supprime #${suffix}`;

    const updated = await this.prisma.student.update({
      where: { id },
      data: {
        firstName: null,
        lastName: null,
        name: anonymizedName,
        email: null,
        phone: null,
        gender: null,
        birthDate: null,
        parentName: null,
        parentPhone: null,
        address: null,
        teacher: null,
        avatarUrl: null,
        status: StudentStatus.INACTIVE,
      },
    });

    const next: StudentPrivacyState = {
      ...current,
      consentGranted: false,
      anonymizedAt: new Date().toISOString(),
      anonymizedBy: actor.email,
      anonymizationReason: dto.reason,
    };

    await this.savePrivacyRegistry(id, next);
    await this.auditService.createLog({
      action: 'STUDENT_ANONYMIZED',
      entityType: 'Student',
      entityId: updated.id,
      userId: actor.sub || actor.id,
      userEmail: actor.email,
      userRole: actor.role,
      schoolId: updated.schoolId,
      details: {
        reason: dto.reason,
        anonymizedName,
      },
    });
    this.invalidateSearchCache(updated.schoolId);

    return {
      success: true,
      studentId: updated.id,
      anonymizedAt: next.anonymizedAt,
      name: updated.name,
    };
  }

  async update(id: string, updateStudentDto: UpdateStudentDto, schoolId: string) {
    await this.findOne(id, schoolId);

    const data: any = { ...updateStudentDto };
    if (updateStudentDto.birthDate) {
      data.birthDate = new Date(updateStudentDto.birthDate);
    }

    const updated = await this.prisma.student.update({
      where: { id },
      data,
    });
    this.invalidateSearchCache(schoolId);
    return updated;
  }

  async archive(id: string, schoolId: string, actor: any) {
    const student = await this.findOne(id, schoolId);

    if (student.status === StudentStatus.INACTIVE) {
      return {
        success: true,
        alreadyArchived: true,
        studentId: student.id,
        status: student.status,
      };
    }

    const blockingEnrollments = student.enrollments.filter((enrollment) =>
      ['EN_COURS', 'SUSPENDU'].includes(enrollment.status),
    );

    if (blockingEnrollments.length > 0) {
      throw new BadRequestException(
        'Impossible d archiver un eleve avec des inscriptions actives ou suspendues.',
      );
    }

    const updated = await this.prisma.student.update({
      where: { id },
      data: { status: StudentStatus.INACTIVE },
    });

    await this.auditService.createLog({
      action: 'STUDENT_ARCHIVED',
      entityType: 'Student',
      entityId: updated.id,
      userId: actor.sub || actor.id,
      userEmail: actor.email,
      userRole: actor.role,
      schoolId,
      before: {
        status: student.status,
      },
      details: {
        status: updated.status,
        blockingEnrollments: 0,
      },
    });

    this.invalidateSearchCache(schoolId);

    return {
      success: true,
      studentId: updated.id,
      status: updated.status,
    };
  }

  async restore(id: string, schoolId: string, actor: any) {
    const student = await this.findOne(id, schoolId);

    if (student.status === StudentStatus.ACTIVE) {
      return {
        success: true,
        alreadyActive: true,
        studentId: student.id,
        status: student.status,
      };
    }

    const updated = await this.prisma.student.update({
      where: { id },
      data: { status: StudentStatus.ACTIVE },
    });

    await this.auditService.createLog({
      action: 'STUDENT_RESTORED',
      entityType: 'Student',
      entityId: updated.id,
      userId: actor.sub || actor.id,
      userEmail: actor.email,
      userRole: actor.role,
      schoolId,
      before: {
        status: student.status,
      },
      details: {
        status: updated.status,
      },
    });

    this.invalidateSearchCache(schoolId);

    return {
      success: true,
      studentId: updated.id,
      status: updated.status,
    };
  }

  async remove(id: string, schoolId: string) {
    await this.findOne(id, schoolId);
    const deleted = await this.prisma.student.delete({
      where: { id },
    });
    this.invalidateSearchCache(schoolId);
    return deleted;
  }

  async bulkCreate(
    students: any[],
    schoolId: string,
    options?: {
      duplicateMode?: BulkImportDuplicateMode;
    },
  ) {
    const duplicateMode: BulkImportDuplicateMode =
      options?.duplicateMode === 'update' ? 'update' : 'skip';
    let importedCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;
    const errors: any[] = [];
    const reportRows: Array<{
      index: number;
      status: 'CREATED' | 'UPDATED' | 'SKIPPED' | 'ERROR';
      name: string;
      email: string;
      phone: string;
      reason: string;
    }> = [];

    for (const [index, rawStudentDto] of (students || []).entries()) {
      const studentDto = this.normalizeBulkStudentRow(rawStudentDto);

      if (!studentDto.name && !studentDto.firstName && !studentDto.lastName) {
        skippedCount++;
        const reason = 'Nom manquant';
        errors.push({ row: rawStudentDto, reason });
        reportRows.push({
          index: index + 1,
          status: 'SKIPPED',
          name: '',
          email: studentDto.email || '',
          phone: studentDto.phone || '',
          reason,
        });
        continue;
      }

      const finalName =
        studentDto.name ||
        `${studentDto.firstName || ''} ${studentDto.lastName || ''}`.trim();

      const existing =
        studentDto.email || studentDto.phone
          ? await this.prisma.student.findFirst({
              where: {
                schoolId,
                OR: [
                  studentDto.email ? { email: studentDto.email } : undefined,
                  studentDto.phone ? { phone: studentDto.phone } : undefined,
                ].filter(Boolean) as any,
              },
            })
          : null;

      if (existing && duplicateMode === 'skip') {
        skippedCount++;
        const reason = 'Doublon ignore (email ou telephone existant)';
        errors.push({ row: rawStudentDto, reason });
        reportRows.push({
          index: index + 1,
          status: 'SKIPPED',
          name: finalName,
          email: studentDto.email || '',
          phone: studentDto.phone || '',
          reason,
        });
        continue;
      }

      try {
        if (existing && duplicateMode === 'update') {
          await this.prisma.student.update({
            where: { id: existing.id },
            data: {
              name: finalName || existing.name,
              firstName: studentDto.firstName || existing.firstName,
              lastName: studentDto.lastName || existing.lastName,
              gender: studentDto.gender || existing.gender,
              email: studentDto.email || existing.email,
              phone: studentDto.phone || existing.phone,
              birthDate: studentDto.birthDate
                ? new Date(studentDto.birthDate)
                : existing.birthDate,
              parentName: studentDto.parentName || existing.parentName,
              parentPhone: studentDto.parentPhone || existing.parentPhone,
              address: studentDto.address || existing.address,
              teacher: studentDto.teacher || existing.teacher,
              avatarUrl: studentDto.avatarUrl || existing.avatarUrl,
              status: studentDto.status || existing.status,
            },
          });
          updatedCount++;
          reportRows.push({
            index: index + 1,
            status: 'UPDATED',
            name: finalName,
            email: studentDto.email || existing.email || '',
            phone: studentDto.phone || existing.phone || '',
            reason: 'Doublon mis a jour',
          });
          continue;
        }

        await this.prisma.student.create({
          data: {
            schoolId,
            name: finalName,
            firstName: studentDto.firstName,
            lastName: studentDto.lastName,
            gender: studentDto.gender,
            email: studentDto.email,
            phone: studentDto.phone,
            birthDate: studentDto.birthDate
              ? new Date(studentDto.birthDate)
              : undefined,
            parentName: studentDto.parentName,
            parentPhone: studentDto.parentPhone,
            address: studentDto.address,
            teacher: studentDto.teacher,
            avatarUrl: studentDto.avatarUrl,
            status: studentDto.status || 'ACTIVE',
          },
        });
        importedCount++;
        reportRows.push({
          index: index + 1,
          status: 'CREATED',
          name: finalName,
          email: studentDto.email || '',
          phone: studentDto.phone || '',
          reason: 'Creation reussie',
        });
      } catch {
        skippedCount++;
        const reason = 'Erreur lors de la creation';
        errors.push({ row: rawStudentDto, reason });
        reportRows.push({
          index: index + 1,
          status: 'ERROR',
          name: finalName,
          email: studentDto.email || '',
          phone: studentDto.phone || '',
          reason,
        });
      }
    }

    if (importedCount > 0 || updatedCount > 0) {
      this.invalidateSearchCache(schoolId);
    }

    return {
      importedCount,
      updatedCount,
      skippedCount,
      errors,
      duplicateMode,
      reportRows,
      summary: {
        total: students?.length || 0,
        created: importedCount,
        updated: updatedCount,
        skipped: skippedCount,
      },
    };
  }

  async importCsv(
    fileBuffer: Buffer,
    schoolId: string,
    options?: {
      duplicateMode?: BulkImportDuplicateMode;
    },
  ) {
    const raw = String(fileBuffer || '').trim();
    if (!raw) {
      throw new BadRequestException('Le fichier CSV est vide.');
    }

    const delimiter = raw.includes(';') ? ';' : ',';
    const lines = raw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    if (lines.length < 2) {
      throw new BadRequestException(
        'Le fichier CSV doit contenir un en-tete et au moins une ligne.',
      );
    }

    const headers = this.parseCsvLine(lines[0], delimiter).map((header) =>
      header.trim().toLowerCase(),
    );
    const rows = lines.slice(1).map((line, index) => {
      const values = this.parseCsvLine(line, delimiter);
      const row: Record<string, string> = {};
      headers.forEach((header, columnIndex) => {
        row[header] = String(values[columnIndex] || '').trim();
      });

      const firstName = row.firstname || row['first_name'] || row.prenom || '';
      const lastName = row.lastname || row['last_name'] || row.nom || '';
      const name = row.name || row.nomcomplet || `${firstName} ${lastName}`.trim();

      if (!name) {
        throw new BadRequestException(
          `Nom etudiant manquant a la ligne ${index + 2}.`,
        );
      }

      return {
        name,
        firstName: firstName || undefined,
        lastName: lastName || undefined,
        email: row.email || undefined,
        phone: row.phone || row.telephone || undefined,
        gender: row.gender || row.genre || undefined,
        birthDate: row.birthdate || row.date_naissance || undefined,
        parentName: row.parentname || row.parent || row.tuteur || undefined,
        parentPhone:
          row.parentphone || row.telephone_parent || row.tuteur_phone || undefined,
        address: row.address || row.adresse || undefined,
        teacher: row.teacher || row.enseignant || undefined,
        status:
          String(row.status || '').trim().toUpperCase() === 'INACTIVE'
            ? 'INACTIVE'
            : 'ACTIVE',
      };
    });

    return this.bulkCreate(rows, schoolId, options);
  }

  async queueImportCsv(
    fileBuffer: Buffer,
    schoolId: string,
    actor: { sub?: string; id?: string; email?: string },
    options?: {
      duplicateMode?: BulkImportDuplicateMode;
    },
  ) {
    if (!fileBuffer?.length) {
      throw new BadRequestException('Le fichier CSV est vide.');
    }

    if (!this.studentImportQueue) {
      const result = await this.importCsv(fileBuffer, schoolId, options);
      return {
        mode: 'sync',
        status: 'completed',
        result,
      };
    }

    const job = await this.studentImportQueue.add(
      'import-students-csv',
      {
        schoolId,
        actorId: actor?.sub || actor?.id || null,
        actorEmail: actor?.email || null,
        duplicateMode: options?.duplicateMode || 'skip',
        csv: fileBuffer.toString('utf8'),
      },
      {
        removeOnComplete: 200,
        removeOnFail: 200,
        attempts: 2,
      },
    );

    return {
      mode: 'queue',
      status: 'queued',
      jobId: String(job.id || ''),
    };
  }

  async getImportJobStatus(jobId: string) {
    if (!this.studentImportQueue) {
      throw new BadRequestException(
        'La file d import est desactivee dans cet environnement.',
      );
    }

    const job = await this.studentImportQueue.getJob(jobId);
    if (!job) {
      throw new NotFoundException('Job import introuvable');
    }

    const [state, progress, result, failedReason] = await Promise.all([
      job.getState(),
      job.progress,
      job.returnvalue,
      job.failedReason,
    ]);

    return {
      id: String(job.id || ''),
      name: job.name,
      state,
      progress: Number(progress || 0),
      failedReason: failedReason || null,
      result: result || null,
      createdAt: job.timestamp ? new Date(job.timestamp).toISOString() : null,
      finishedAt: job.finishedOn ? new Date(job.finishedOn).toISOString() : null,
    };
  }

  async exportStudentsCsv(
    schoolId: string | undefined,
    filters: StudentListFilters,
  ) {
    const students = await this.findAll(schoolId, filters);
    const header =
      'ID,Nom,Email,Telephone,Statut,Niveau,Langue,Session,Date creation\n';
    const rows = students.map((student: any) => {
      const currentEnrollment = student.enrollments?.[0];
      return [
        student.id,
        this.escapeCsv(student.name),
        this.escapeCsv(student.email || ''),
        this.escapeCsv(student.phone || ''),
        student.status,
        this.escapeCsv(currentEnrollment?.level || student.level || ''),
        this.escapeCsv(currentEnrollment?.language || student.language || ''),
        this.escapeCsv(currentEnrollment?.session?.name || student.session || ''),
        new Date(student.createdAt).toISOString(),
      ].join(',');
    });

    return '\uFEFF' + header + rows.join('\n');
  }

  private normalizeBulkStatus(value: unknown): StudentStatus | undefined {
    const text = String(value ?? '').trim().toUpperCase();
    if (text === 'ACTIVE') {
      return StudentStatus.ACTIVE;
    }
    if (text === 'INACTIVE' || text === 'ARCHIVED') {
      return StudentStatus.INACTIVE;
    }
    return undefined;
  }

  private normalizeBulkStudentRow(studentDto: any) {
    const normalizeString = (value: unknown) => {
      const text = String(value ?? '').trim();
      return text.length > 0 ? text : undefined;
    };

    return {
      name: normalizeString(studentDto?.name),
      firstName: normalizeString(studentDto?.firstName),
      lastName: normalizeString(studentDto?.lastName),
      gender: normalizeString(studentDto?.gender),
      email: normalizeString(studentDto?.email)?.toLowerCase(),
      phone: normalizeString(studentDto?.phone),
      birthDate: normalizeString(studentDto?.birthDate),
      parentName: normalizeString(studentDto?.parentName),
      parentPhone: normalizeString(studentDto?.parentPhone),
      address: normalizeString(studentDto?.address),
      teacher: normalizeString(studentDto?.teacher),
      avatarUrl: normalizeString(studentDto?.avatarUrl),
      status: this.normalizeBulkStatus(studentDto?.status),
    };
  }

  private parseCsvLine(line: string, delimiter: string) {
    const result: string[] = [];
    let current = '';
    let insideQuotes = false;

    for (let index = 0; index < line.length; index += 1) {
      const char = line[index];
      const next = line[index + 1];

      if (char === '"') {
        if (insideQuotes && next === '"') {
          current += '"';
          index += 1;
          continue;
        }

        insideQuotes = !insideQuotes;
        continue;
      }

      if (char === delimiter && !insideQuotes) {
        result.push(current);
        current = '';
        continue;
      }

      current += char;
    }

    result.push(current);
    return result;
  }

  private escapeCsv(value: string) {
    const raw = String(value ?? '');
    if (!/[",\n;]/.test(raw)) {
      return raw;
    }

    return `"${raw.replace(/"/g, '""')}"`;
  }

  private invalidateSearchCache(schoolId: string) {
    this.cache.deleteByPrefix(`search:school:${schoolId}:`);
    this.cache.deleteByPrefix('search:platform:');
  }

  private async buildPrivacyExportPayload(id: string, schoolId?: string) {
    const student = await this.findOne(id, schoolId);
    const school = await this.prisma.school.findUnique({
      where: { id: student.schoolId },
      select: {
        id: true,
        name: true,
        city: true,
        country: true,
        contactEmail: true,
      },
    });
    const privacy = await this.getPrivacyState(id, schoolId);
    const documents = await this.getStudentDocuments(student.schoolId, id);
    const auditTrail = await this.prisma.auditLog.findMany({
      where: {
        schoolId: student.schoolId,
        OR: [
          { entityId: student.id },
          { details: { contains: student.id, mode: 'insensitive' } },
        ],
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: {
        action: true,
        createdAt: true,
        userEmail: true,
        userRole: true,
      },
    });

    return {
      exportedAt: new Date().toISOString(),
      school,
      student: {
        id: student.id,
        schoolId: student.schoolId,
        name: student.name,
        email: student.email,
        phone: student.phone,
        gender: student.gender,
        birthDate: student.birthDate
          ? student.birthDate.toISOString().slice(0, 10)
          : null,
        parentName: student.parentName,
        parentPhone: student.parentPhone,
        address: student.address,
        status: student.status,
        createdAt: student.createdAt,
      },
      privacy,
      enrollments: student.enrollments.map((enrollment) => ({
        id: enrollment.id,
        language: enrollment.language,
        level: enrollment.level,
        status: enrollment.status,
        registrationDate: enrollment.registrationDate,
        startDate: enrollment.startDate,
        endDate: enrollment.endDate,
        price: enrollment.price,
        totalPaid: enrollment.totalPaid,
        balance: enrollment.balance,
        sessionName: enrollment.session?.name || null,
      })),
      payments: student.payments.map((payment) => ({
        id: payment.id,
        amount: payment.amount,
        date: payment.date,
        method: payment.method,
        purpose: payment.purpose,
        status: payment.status,
        notes: payment.notes,
      })),
      documents: documents.map((document) => ({
        id: document.id,
        number: document.number,
        type: document.type,
        language: document.language,
        level: document.level,
        generatedAt: document.generatedAt,
      })),
      auditTrail,
      generatedBy: {
        email: 'system@linguamanager.local',
      },
    };
  }

  private async markPrivacyExported(
    studentId: string,
    schoolId: string,
    actor: any,
  ) {
    const current = await this.getPrivacyRegistry(studentId);
    const next: StudentPrivacyState = {
      ...current,
      exportCount: (current.exportCount || 0) + 1,
      lastExportedAt: new Date().toISOString(),
    };

    await this.savePrivacyRegistry(studentId, next);
    await this.auditService.createLog({
      action: 'STUDENT_PRIVACY_EXPORTED',
      entityType: 'Student',
      entityId: studentId,
      userId: actor.sub || actor.id,
      userEmail: actor.email,
      userRole: actor.role,
      schoolId,
      details: {
        exportCount: next.exportCount,
        lastExportedAt: next.lastExportedAt,
      },
    });
  }

  private async getStudentDocuments(schoolId: string, studentId: string) {
    const documents = await this.registry.getJson<GeneratedDocumentRecord[]>(
      `school:${schoolId}:generated-documents`,
      [],
    );
    return documents.filter((document) => document.studentId === studentId);
  }

  private async getPrivacyRegistry(studentId: string) {
    return this.registry.getJson<StudentPrivacyState>(
      this.getPrivacyKey(studentId),
      {
        consentGranted: null,
        consentDate: null,
        consentSource: null,
        notes: null,
        exportCount: 0,
        lastExportedAt: null,
        anonymizedAt: null,
        anonymizedBy: null,
        anonymizationReason: null,
      },
    );
  }

  private async savePrivacyRegistry(studentId: string, value: StudentPrivacyState) {
    await this.registry.setJson(
      this.getPrivacyKey(studentId),
      value,
      'Student privacy preferences',
    );
  }

  private getPrivacyKey(studentId: string) {
    return `student:${studentId}:privacy`;
  }

  private isStudentAnonymized(student: { name: string }, state: StudentPrivacyState) {
    return Boolean(
      state.anonymizedAt ||
        student.name.toLowerCase().startsWith('eleve supprime #'),
    );
  }
}
