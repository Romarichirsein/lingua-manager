import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SchoolRegistryService } from './school-registry.service';
import { GenerateSchoolDocumentDto } from './dto/generate-school-document.dto';
import { GenerateSchoolDocumentsBatchDto } from './dto/generate-school-documents-batch.dto';
import PDFDocument = require('pdfkit');
import { promises as fs } from 'fs';
import * as path from 'path';
import { Response } from 'express';

type AuditActor = {
  userId?: string;
  userEmail?: string;
};

export type GeneratedDocumentSendRecord = {
  id: string;
  channel: 'EMAIL';
  recipients: string[];
  subject: string;
  message?: string | null;
  sentAt: string;
  sentByUserId?: string | null;
  sentByEmail?: string | null;
  status: 'SIMULATED';
};

export type GeneratedDocumentRecord = {
  id: string;
  documentId: string;
  schoolId: string;
  schoolName: string;
  type: 'CERTIFICATE' | 'ATTESTATION';
  baseNumber: string;
  number: string;
  version: number;
  issueDate: string;
  comment?: string | null;
  studentId: string;
  studentName: string;
  enrollmentId: string;
  language: string;
  level: string;
  sessionName: string | null;
  teacherName: string | null;
  enrollmentStatus: string;
  paymentStatus: 'PAID' | 'PARTIAL';
  issuePlace?: string | null;
  signatoryName?: string | null;
  signatoryTitle?: string | null;
  footerText?: string | null;
  templateStyle?: 'modern' | 'classic' | 'minimal';
  includeLogo?: boolean;
  includeSignature?: boolean;
  includeSeal?: boolean;
  filePath: string;
  fileName: string;
  status: 'GENERATED' | 'SENT';
  downloadCount: number;
  printCount: number;
  verificationCount: number;
  sentCount: number;
  lastSentAt?: string | null;
  lastSentByEmail?: string | null;
  lastSentRecipients?: string[];
  lastRegeneratedAt?: string | null;
  sentHistory: GeneratedDocumentSendRecord[];
  generatedAt: string;
  generatedByUserId?: string | null;
  generatedByEmail?: string | null;
};

type ResolvedSchoolDocumentSettings = {
  issuePlace: string;
  signatoryName: string;
  signatoryTitle: string;
  footerText: string;
  templateStyle: 'modern' | 'classic' | 'minimal';
  includeLogo: boolean;
  includeSignature: boolean;
  includeSeal: boolean;
};

@Injectable()
export class SchoolGeneratedDocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: SchoolRegistryService,
  ) {}

  async getLibrary(schoolId: string) {
    const school = await this.prisma.school.findUnique({
      where: { id: schoolId },
      include: {
        plan: true,
      },
    });

    if (!school) {
      throw new NotFoundException('Ecole introuvable');
    }

    const documents = await this.getGeneratedDocumentsRegistry(schoolId);
    const eligibleEnrollments = await this.prisma.enrollment.findMany({
      where: {
        schoolId,
        status: {
          in: ['EN_COURS', 'TERMINE'],
        },
      },
      include: {
        student: {
          select: {
            id: true,
            name: true,
            teacher: true,
          },
        },
        session: {
          select: {
            name: true,
          },
        },
      },
      orderBy: {
        registrationDate: 'desc',
      },
      take: 250,
    });

    return {
      school: {
        id: school.id,
        name: school.name,
        plan: school.plan?.name || 'STANDARD',
      },
      summary: {
        total: documents.length,
        certificates: documents.filter((document) => document.type === 'CERTIFICATE')
          .length,
        attestations: documents.filter((document) => document.type === 'ATTESTATION')
          .length,
        sent: documents.filter((document) => document.status === 'SENT').length,
        thisMonth: documents.filter((document) => {
          const generatedAt = new Date(document.generatedAt);
          const now = new Date();
          return (
            generatedAt.getFullYear() === now.getFullYear() &&
            generatedAt.getMonth() === now.getMonth()
          );
        }).length,
      },
      documents: documents.sort(
        (a, b) =>
          new Date(b.generatedAt).getTime() - new Date(a.generatedAt).getTime(),
      ),
      eligibleEnrollments: eligibleEnrollments.map((enrollment) => {
        const isPaidInFull =
          enrollment.balance <= 0 || enrollment.totalPaid >= enrollment.price;

        return {
          id: enrollment.id,
          language: enrollment.language,
          level: enrollment.level,
          status: enrollment.status,
          price: enrollment.price,
          totalPaid: enrollment.totalPaid,
          balance: enrollment.balance,
          startDate: enrollment.startDate,
          endDate: enrollment.endDate,
          sessionName: enrollment.session?.name || null,
          student: enrollment.student,
          eligibility: {
            certificate:
              enrollment.status === 'TERMINE' && Boolean(isPaidInFull),
            attestation: ['EN_COURS', 'TERMINE'].includes(enrollment.status),
          },
        };
      }),
    };
  }

  async getOne(schoolId: string, documentId: string) {
    const record = await this.findDocumentOrThrow(schoolId, documentId);
    const documentRow = await this.prisma.document.findUnique({
      where: { id: documentId },
    });
    const audit = await this.prisma.auditLog.findMany({
      where: {
        schoolId,
        entityType: 'Document',
        entityId: documentId,
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    return {
      ...record,
      size: documentRow?.size || null,
      createdAt: documentRow?.createdAt || null,
      updatedAt: documentRow?.updatedAt || null,
      verifyUrl: `/verify/${encodeURIComponent(record.number)}`,
      previewUrl: `/schools/${schoolId}/generated-documents/${documentId}/download`,
      audit,
    };
  }

  async generateDocument(
    schoolId: string,
    dto: GenerateSchoolDocumentDto,
    actor?: AuditActor,
  ) {
    const school = await this.prisma.school.findUnique({
      where: { id: schoolId },
      select: {
        id: true,
        name: true,
        address: true,
        city: true,
        phone: true,
        contactEmail: true,
        logoUrl: true,
      },
    });

    if (!school) {
      throw new NotFoundException('Ecole introuvable');
    }

    const enrollment = await this.prisma.enrollment.findFirst({
      where: {
        id: dto.enrollmentId,
        schoolId,
      },
      include: {
        student: true,
        session: true,
      },
    });

    if (!enrollment) {
      throw new NotFoundException('Inscription introuvable');
    }

    const settings = await this.getResolvedDocumentSettings(schoolId, {
      name: school.name,
      city: school.city,
      logoUrl: school.logoUrl,
    });

    const isPaidInFull =
      enrollment.balance <= 0 || enrollment.totalPaid >= enrollment.price;

    if (dto.type === 'CERTIFICATE') {
      if (enrollment.status !== 'TERMINE') {
        throw new BadRequestException(
          'Le certificat est reserve aux inscriptions terminees',
        );
      }
      if (!isPaidInFull) {
        throw new BadRequestException(
          'Le certificat exige une inscription soldee',
        );
      }
    }

    if (
      dto.type === 'ATTESTATION' &&
      !['EN_COURS', 'TERMINE'].includes(enrollment.status)
    ) {
      throw new BadRequestException(
        'Cette inscription n est pas eligible a une attestation',
      );
    }

    const documents = await this.getGeneratedDocumentsRegistry(schoolId);
    const version =
      documents.filter(
        (document) =>
          document.enrollmentId === enrollment.id && document.type === dto.type,
      ).length + 1;

    const issueDate = dto.issueDate ? new Date(dto.issueDate) : new Date();
    const prefix = dto.type === 'CERTIFICATE' ? 'CERT' : 'ATT';
    const year = issueDate.getFullYear();
    const sequence =
      documents.filter((document) =>
        document.baseNumber.startsWith(`${prefix}-${year}-`),
      ).length + 1;
    const baseNumber = `${prefix}-${year}-${String(sequence).padStart(6, '0')}`;
    const number = version === 1 ? baseNumber : `${baseNumber}-R${version - 1}`;

    const pdfBuffer = await this.renderDocumentPdf({
      type: dto.type,
      school,
      enrollment,
      issueDate,
      comment: dto.comment?.trim() || null,
      number,
      issuePlace: dto.issuePlace?.trim() || settings.issuePlace,
      signatoryName: dto.signatoryName?.trim() || settings.signatoryName,
      signatoryTitle: dto.signatoryTitle?.trim() || settings.signatoryTitle,
      footerText: settings.footerText,
      templateStyle: settings.templateStyle,
      includeLogo: settings.includeLogo,
      includeSignature: settings.includeSignature,
      includeSeal: settings.includeSeal,
    });

    const storageDir = this.getStorageDirectory(schoolId);
    await fs.mkdir(storageDir, { recursive: true });

    const fileName = `${number}.pdf`;
    const filePath = path.join(storageDir, fileName);
    await fs.writeFile(filePath, pdfBuffer);

    const documentRow = await this.prisma.document.create({
      data: {
        schoolId,
        name:
          dto.type === 'CERTIFICATE'
            ? `Certificat ${enrollment.student.name}`
            : `Attestation ${enrollment.student.name}`,
        type: dto.type,
        fileUrl: filePath,
        size: pdfBuffer.byteLength,
      },
    });

    const record: GeneratedDocumentRecord = {
      id: documentRow.id,
      documentId: documentRow.id,
      schoolId,
      schoolName: school.name,
      type: dto.type,
      baseNumber,
      number,
      version,
      issueDate: issueDate.toISOString(),
      comment: dto.comment?.trim() || null,
      studentId: enrollment.student.id,
      studentName: enrollment.student.name,
      enrollmentId: enrollment.id,
      language: enrollment.language,
      level: enrollment.level,
      sessionName: enrollment.session?.name || null,
      teacherName: enrollment.student.teacher || null,
      enrollmentStatus: enrollment.status,
      paymentStatus: isPaidInFull ? 'PAID' : 'PARTIAL',
      issuePlace: dto.issuePlace?.trim() || settings.issuePlace,
      signatoryName: dto.signatoryName?.trim() || settings.signatoryName,
      signatoryTitle: dto.signatoryTitle?.trim() || settings.signatoryTitle,
      footerText: settings.footerText,
      templateStyle: settings.templateStyle,
      includeLogo: settings.includeLogo,
      includeSignature: settings.includeSignature,
      includeSeal: settings.includeSeal,
      filePath,
      fileName,
      status: 'GENERATED',
      downloadCount: 0,
      printCount: 0,
      verificationCount: 0,
      sentCount: 0,
      lastSentAt: null,
      lastSentByEmail: null,
      lastSentRecipients: [],
      lastRegeneratedAt: null,
      sentHistory: [],
      generatedAt: new Date().toISOString(),
      generatedByUserId: actor?.userId || null,
      generatedByEmail: actor?.userEmail || null,
    };

    documents.push(record);
    await this.saveGeneratedDocumentsRegistry(schoolId, documents);
    await this.savePublicVerificationRecord(record);

    await this.prisma.auditLog.create({
      data: {
        action: 'document.generated',
        entityType: 'Document',
        entityId: documentRow.id,
        schoolId,
        userId: actor?.userId || 'SYSTEM',
        userEmail: actor?.userEmail || 'system@linguamanager.local',
        details: JSON.stringify(record),
      },
    });

    return record;
  }

  async generateBatch(
    schoolId: string,
    dto: GenerateSchoolDocumentsBatchDto,
    actor?: AuditActor,
  ) {
    const generated: GeneratedDocumentRecord[] = [];
    const failed: Array<{ enrollmentId: string; message: string }> = [];

    for (const enrollmentId of dto.enrollmentIds) {
      try {
        const document = await this.generateDocument(
          schoolId,
          {
            type: dto.type,
            enrollmentId,
            issueDate: dto.issueDate,
            comment: dto.comment,
          },
          actor,
        );
        generated.push(document);
      } catch (error: any) {
        failed.push({
          enrollmentId,
          message: error?.message || 'Generation impossible',
        });
      }
    }

    return {
      success: failed.length === 0,
      summary: {
        requested: dto.enrollmentIds.length,
        generated: generated.length,
        failed: failed.length,
      },
      generated,
      failed,
    };
  }

  async downloadDocument(
    schoolId: string,
    documentId: string,
    res: Response,
  ): Promise<void> {
    const record = await this.findDocumentOrThrow(schoolId, documentId);

    await this.updateDocumentRecord(schoolId, documentId, (document) => ({
      ...document,
      downloadCount: document.downloadCount + 1,
    }));

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${record.fileName}"`,
    );
    res.sendFile(record.filePath);
  }

  async markPrinted(schoolId: string, documentId: string) {
    return this.updateDocumentRecord(schoolId, documentId, (document) => ({
      ...document,
      printCount: document.printCount + 1,
    }));
  }

  async sendDocument(
    schoolId: string,
    documentId: string,
    payload: {
      recipients?: string[];
      subject?: string;
      message?: string;
    },
    actor?: AuditActor,
  ) {
    const record = await this.findDocumentOrThrow(schoolId, documentId);
    const student = await this.prisma.student.findFirst({
      where: {
        id: record.studentId,
        schoolId,
      },
      select: {
        email: true,
        name: true,
      },
    });

    const recipients = [
      ...(payload.recipients || []),
      ...(student?.email ? [student.email] : []),
    ]
      .map((value) => String(value || '').trim().toLowerCase())
      .filter((value, index, items) =>
        value.includes('@') && items.indexOf(value) === index,
      );

    if (recipients.length === 0) {
      throw new BadRequestException(
        'Aucun destinataire email exploitable pour ce document',
      );
    }

    const sendEntry: GeneratedDocumentSendRecord = {
      id: `${documentId}-${Date.now()}`,
      channel: 'EMAIL',
      recipients,
      subject:
        payload.subject?.trim() ||
        `${record.type === 'CERTIFICATE' ? 'Certificat' : 'Attestation'} ${record.number}`,
      message: payload.message?.trim() || null,
      sentAt: new Date().toISOString(),
      sentByUserId: actor?.userId || null,
      sentByEmail: actor?.userEmail || null,
      status: 'SIMULATED',
    };

    const updated = await this.updateDocumentRecord(
      schoolId,
      documentId,
      (document) => ({
        ...document,
        status: 'SENT',
        sentCount: (document.sentCount || 0) + 1,
        lastSentAt: sendEntry.sentAt,
        lastSentByEmail: actor?.userEmail || null,
        lastSentRecipients: recipients,
        sentHistory: [...(document.sentHistory || []), sendEntry],
      }),
    );

    await this.prisma.auditLog.create({
      data: {
        action: 'document.sent',
        entityType: 'Document',
        entityId: documentId,
        schoolId,
        userId: actor?.userId || 'SYSTEM',
        userEmail: actor?.userEmail || 'system@linguamanager.local',
        details: JSON.stringify(sendEntry),
      },
    });

    return updated;
  }

  async updateMetadata(
    schoolId: string,
    documentId: string,
    payload: {
      issueDate?: string;
      comment?: string;
      issuePlace?: string;
      signatoryName?: string;
      signatoryTitle?: string;
    },
    actor?: AuditActor,
  ) {
    const updated = await this.updateDocumentRecord(
      schoolId,
      documentId,
      (document) => ({
        ...document,
        issueDate: payload.issueDate
          ? new Date(payload.issueDate).toISOString()
          : document.issueDate,
        comment:
          typeof payload.comment === 'string'
            ? payload.comment.trim() || null
            : document.comment,
        issuePlace:
          typeof payload.issuePlace === 'string'
            ? payload.issuePlace.trim() || null
            : document.issuePlace || null,
        signatoryName:
          typeof payload.signatoryName === 'string'
            ? payload.signatoryName.trim() || null
            : document.signatoryName || null,
        signatoryTitle:
          typeof payload.signatoryTitle === 'string'
            ? payload.signatoryTitle.trim() || null
            : document.signatoryTitle || null,
      }),
    );

    const regenerated = await this.regenerateDocument(schoolId, documentId, actor);

    await this.prisma.auditLog.create({
      data: {
        action: 'document.metadata_updated',
        entityType: 'Document',
        entityId: documentId,
        schoolId,
        userId: actor?.userId || 'SYSTEM',
        userEmail: actor?.userEmail || 'system@linguamanager.local',
        details: JSON.stringify({
          before: updated,
          patch: payload,
        }),
      },
    });

    return regenerated;
  }

  async regenerateDocument(
    schoolId: string,
    documentId: string,
    actor?: AuditActor,
  ) {
    const record = await this.findDocumentOrThrow(schoolId, documentId);
    const school = await this.prisma.school.findUnique({
      where: { id: schoolId },
      select: {
        id: true,
        name: true,
        address: true,
        city: true,
        phone: true,
        contactEmail: true,
        logoUrl: true,
      },
    });

    if (!school) {
      throw new NotFoundException('Ecole introuvable');
    }

    const enrollment = await this.prisma.enrollment.findFirst({
      where: {
        id: record.enrollmentId,
        schoolId,
      },
      include: {
        student: true,
        session: true,
      },
    });

    if (!enrollment) {
      throw new NotFoundException('Inscription introuvable');
    }

    const settings = await this.getResolvedDocumentSettings(schoolId, {
      name: school.name,
      city: school.city,
      logoUrl: school.logoUrl,
    });

    const pdfBuffer = await this.renderDocumentPdf({
      type: record.type,
      school,
      enrollment,
      issueDate: new Date(record.issueDate),
      comment: record.comment || null,
      number: record.number,
      issuePlace: record.issuePlace || settings.issuePlace,
      signatoryName: record.signatoryName || settings.signatoryName,
      signatoryTitle: record.signatoryTitle || settings.signatoryTitle,
      footerText: record.footerText || settings.footerText,
      templateStyle: record.templateStyle || settings.templateStyle,
      includeLogo:
        typeof record.includeLogo === 'boolean'
          ? record.includeLogo
          : settings.includeLogo,
      includeSignature:
        typeof record.includeSignature === 'boolean'
          ? record.includeSignature
          : settings.includeSignature,
      includeSeal:
        typeof record.includeSeal === 'boolean'
          ? record.includeSeal
          : settings.includeSeal,
    });

    await fs.writeFile(record.filePath, pdfBuffer);
    await this.prisma.document.update({
      where: { id: documentId },
      data: {
        size: pdfBuffer.byteLength,
      },
    });

    const updated = await this.updateDocumentRecord(
      schoolId,
      documentId,
      (document) => ({
        ...document,
        issuePlace: document.issuePlace || settings.issuePlace,
        signatoryName: document.signatoryName || settings.signatoryName,
        signatoryTitle: document.signatoryTitle || settings.signatoryTitle,
        footerText: document.footerText || settings.footerText,
        templateStyle: document.templateStyle || settings.templateStyle,
        includeLogo:
          typeof document.includeLogo === 'boolean'
            ? document.includeLogo
            : settings.includeLogo,
        includeSignature:
          typeof document.includeSignature === 'boolean'
            ? document.includeSignature
            : settings.includeSignature,
        includeSeal:
          typeof document.includeSeal === 'boolean'
            ? document.includeSeal
            : settings.includeSeal,
        lastRegeneratedAt: new Date().toISOString(),
      }),
    );

    await this.prisma.auditLog.create({
      data: {
        action: 'document.regenerated',
        entityType: 'Document',
        entityId: documentId,
        schoolId,
        userId: actor?.userId || 'SYSTEM',
        userEmail: actor?.userEmail || 'system@linguamanager.local',
        details: JSON.stringify({
          number: record.number,
          regeneratedAt: updated.lastRegeneratedAt,
        }),
      },
    });

    return updated;
  }

  async deleteDocument(
    schoolId: string,
    documentId: string,
    actor?: AuditActor,
  ) {
    const documents = await this.getGeneratedDocumentsRegistry(schoolId);
    const record = documents.find((document) => document.id === documentId);

    if (!record) {
      throw new NotFoundException('Document introuvable');
    }

    const nextDocuments = documents.filter((document) => document.id !== documentId);
    await this.saveGeneratedDocumentsRegistry(schoolId, nextDocuments);
    await this.registry.remove(this.getVerificationKey(record.number));

    try {
      await fs.unlink(record.filePath);
    } catch {
      // Ignore missing files during cleanup.
    }

    await this.prisma.document.delete({
      where: { id: documentId },
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'document.deleted',
        entityType: 'Document',
        entityId: documentId,
        schoolId,
        userId: actor?.userId || 'SYSTEM',
        userEmail: actor?.userEmail || 'system@linguamanager.local',
        details: JSON.stringify({
          number: record.number,
          fileName: record.fileName,
        }),
      },
    });

    return {
      success: true,
      deletedId: documentId,
    };
  }

  async verifyDocument(number: string) {
    const key = this.getVerificationKey(number);
    const record = await this.registry.getJson<GeneratedDocumentRecord | null>(
      key,
      null,
    );

    if (!record) {
      throw new NotFoundException('Document introuvable');
    }

    const updated = await this.updateDocumentRecord(
      record.schoolId,
      record.id,
      (document) => ({
        ...document,
        verificationCount: document.verificationCount + 1,
      }),
    );

    return {
      valid: true,
      type: updated.type,
      number: updated.number,
      issueDate: updated.issueDate,
      school: {
        id: updated.schoolId,
        name: updated.schoolName,
      },
      beneficiary: {
        id: updated.studentId,
        name: updated.studentName,
      },
      training: {
        language: updated.language,
        level: updated.level,
        sessionName: updated.sessionName,
        teacherName: updated.teacherName,
      },
      metadata: {
        version: updated.version,
        generatedAt: updated.generatedAt,
        verificationCount: updated.verificationCount,
      },
    };
  }

  private async findDocumentOrThrow(
    schoolId: string,
    documentId: string,
  ): Promise<GeneratedDocumentRecord> {
    const documents = await this.getGeneratedDocumentsRegistry(schoolId);
    const record = documents.find((document) => document.id === documentId);

    if (!record) {
      throw new NotFoundException('Document introuvable');
    }

    return record;
  }

  private async updateDocumentRecord(
    schoolId: string,
    documentId: string,
    updater: (document: GeneratedDocumentRecord) => GeneratedDocumentRecord,
  ) {
    const documents = await this.getGeneratedDocumentsRegistry(schoolId);
    const recordIndex = documents.findIndex((document) => document.id === documentId);

    if (recordIndex === -1) {
      throw new NotFoundException('Document introuvable');
    }

    const updatedRecord = updater(documents[recordIndex]);
    documents[recordIndex] = updatedRecord;

    await this.saveGeneratedDocumentsRegistry(schoolId, documents);
    await this.savePublicVerificationRecord(updatedRecord);

    return updatedRecord;
  }

  private async getGeneratedDocumentsRegistry(
    schoolId: string,
  ): Promise<GeneratedDocumentRecord[]> {
    const documents = await this.registry.getJson<GeneratedDocumentRecord[]>(
      this.getDocumentsKey(schoolId),
      [],
    );
    return documents.map((document) => this.normalizeGeneratedDocumentRecord(document));
  }

  private async saveGeneratedDocumentsRegistry(
    schoolId: string,
    documents: GeneratedDocumentRecord[],
  ) {
    await this.registry.setJson(
      this.getDocumentsKey(schoolId),
      documents,
      `Generated documents registry for school ${schoolId}`,
    );
  }

  private async savePublicVerificationRecord(record: GeneratedDocumentRecord) {
    await this.registry.setJson(
      this.getVerificationKey(record.number),
      record,
      `Public verification record for ${record.number}`,
    );
  }

  private getDocumentsKey(schoolId: string) {
    return `school:${schoolId}:generated-documents`;
  }

  private getVerificationKey(number: string) {
    return `document:verify:${number}`;
  }

  private getStorageDirectory(schoolId: string) {
    const currentWorkingDirectory = process.cwd();
    const isApiWorkspace = currentWorkingDirectory.endsWith(
      path.join('apps', 'api'),
    );

    return isApiWorkspace
      ? path.join(currentWorkingDirectory, 'generated', 'documents', schoolId)
      : path.join(
          currentWorkingDirectory,
          'apps',
          'api',
          'generated',
          'documents',
          schoolId,
        );
  }

  private async getResolvedDocumentSettings(
    schoolId: string,
    school: {
      name: string;
      city?: string | null;
      logoUrl?: string | null;
    },
  ): Promise<ResolvedSchoolDocumentSettings> {
    const schoolSettings = await this.prisma.schoolSettings.findUnique({
      where: { schoolId },
      select: {
        configuration: true,
      },
    });

    const configuration =
      (schoolSettings?.configuration as any) ||
      (await this.registry.getJson<any>(
        `school:${schoolId}:configuration`,
        {},
      ));

    const templateStyle = ['modern', 'classic', 'minimal'].includes(
      configuration?.documents?.templateStyle,
    )
      ? configuration.documents.templateStyle
      : 'modern';

    return {
      issuePlace:
        configuration?.documents?.issuePlace?.trim() ||
        school.city?.trim() ||
        'Yaounde',
      signatoryName:
        configuration?.documents?.signatoryName?.trim() ||
        `Direction ${school.name}`,
      signatoryTitle:
        configuration?.documents?.signatoryTitle?.trim() || 'Direction',
      footerText:
        configuration?.documents?.footerText?.trim() ||
        `Pour toute question, contactez ${school.name}.`,
      templateStyle,
      includeLogo:
        typeof configuration?.documents?.includeLogo === 'boolean'
          ? configuration.documents.includeLogo
          : Boolean(school.logoUrl),
      includeSignature:
        typeof configuration?.documents?.includeSignature === 'boolean'
          ? configuration.documents.includeSignature
          : true,
      includeSeal:
        typeof configuration?.documents?.includeSeal === 'boolean'
          ? configuration.documents.includeSeal
          : true,
    };
  }

  private async renderDocumentPdf(params: {
    type: 'CERTIFICATE' | 'ATTESTATION';
    school: {
      id: string;
      name: string;
      address: string | null;
      city: string | null;
      phone: string | null;
      contactEmail: string | null;
      logoUrl?: string | null;
    };
    enrollment: {
      id: string;
      language: string;
      level: string;
      status: string;
      startDate: Date | null;
      endDate: Date | null;
      student: {
        id: string;
        name: string;
        teacher: string | null;
      };
      session: {
        name: string;
      } | null;
    };
    issueDate: Date;
    comment: string | null;
    number: string;
    issuePlace: string;
    signatoryName: string;
    signatoryTitle: string;
    footerText: string;
    templateStyle: 'modern' | 'classic' | 'minimal';
    includeLogo: boolean;
    includeSignature: boolean;
    includeSeal: boolean;
  }) {
    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({
        margin: 48,
        size: 'A4',
      });
      const chunks: Buffer[] = [];
      const borderColor =
        params.templateStyle === 'classic'
          ? '#7c2d12'
          : params.templateStyle === 'minimal'
            ? '#334155'
            : '#0f172a';

      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      doc
        .rect(24, 24, doc.page.width - 48, doc.page.height - 48)
        .stroke(borderColor);

      doc
        .fontSize(24)
        .fillColor(borderColor)
        .text(params.school.name, { align: 'center' });

      doc
        .moveDown(0.25)
        .fontSize(10)
        .fillColor('#475569')
        .text(params.school.address || params.school.city || 'Cameroun', {
          align: 'center',
        });

      if (params.school.phone || params.school.contactEmail) {
        doc
          .moveDown(0.2)
          .text(
            [params.school.phone, params.school.contactEmail].filter(Boolean).join(
              ' | ',
            ),
            { align: 'center' },
          );
      }

      doc.moveDown(2);
      doc
        .fontSize(26)
        .fillColor('#111827')
        .text(
          params.type === 'CERTIFICATE'
            ? 'CERTIFICAT DE FIN DE NIVEAU'
            : 'ATTESTATION DE SCOLARITE',
          { align: 'center' },
        );

      doc.moveDown(1.5);
      doc
        .fontSize(14)
        .fillColor('#1f2937')
        .text('Ce document certifie que', {
          align: 'center',
        });

      doc
        .moveDown(0.4)
        .fontSize(22)
        .fillColor('#0f172a')
        .text(params.enrollment.student.name, {
          align: 'center',
        });

      doc.moveDown(1);
      doc
        .fontSize(13)
        .fillColor('#334155')
        .text(
          params.type === 'CERTIFICATE'
            ? `a valide la formation ${params.enrollment.language} niveau ${params.enrollment.level}.`
            : `est regulierement inscrit(e) a la formation ${params.enrollment.language} niveau ${params.enrollment.level}.`,
          {
            align: 'center',
          },
        );

      doc.moveDown(1.25);

      const rows = [
        ['Langue', params.enrollment.language],
        ['Niveau', params.enrollment.level],
        ['Session', params.enrollment.session?.name || 'Session standard'],
        [
          'Periode',
          `${this.formatDate(params.enrollment.startDate)} - ${this.formatDate(
            params.enrollment.endDate,
          )}`,
        ],
        ['Enseignant', params.enrollment.student.teacher || 'Non assigne'],
        ['Statut', params.enrollment.status],
      ];

      rows.forEach(([label, value]) => {
        doc
          .fontSize(11)
          .fillColor('#64748b')
          .text(label, 90, doc.y, { continued: true, width: 120 })
          .fillColor('#111827')
          .font('Helvetica-Bold')
          .text(value)
          .font('Helvetica');
        doc.moveDown(0.35);
      });

      if (params.comment) {
        doc.moveDown(1);
        doc
          .fontSize(11)
          .fillColor('#64748b')
          .text('Commentaire')
          .moveDown(0.25)
          .fontSize(12)
          .fillColor('#111827')
          .text(params.comment, {
            align: 'left',
          });
      }

      doc.moveDown(2);
      doc
        .fontSize(11)
        .fillColor('#334155')
        .text(
          `Fait a ${params.issuePlace || params.school.city || 'la direction'}, le ${this.formatDate(
            params.issueDate,
          )}`,
          {
            align: 'right',
          },
        );

      doc.moveDown(2.5);
      doc
        .fontSize(11)
        .fillColor('#111827')
        .text(
          params.includeSignature ? params.signatoryName : params.signatoryTitle,
          80,
          doc.y,
          {
            width: 180,
            align: 'center',
          },
        );
      doc
        .fontSize(10)
        .fillColor('#64748b')
        .text(params.signatoryTitle, 80, doc.y + 4, {
          width: 180,
          align: 'center',
        });
      doc
        .fontSize(11)
        .fillColor('#111827')
        .text(
          params.includeSeal ? 'Cachet de l ecole' : 'Document interne',
          doc.page.width - 260,
          doc.y - 28,
          {
            width: 180,
            align: 'center',
          },
        );

      doc.moveDown(4);
      doc
        .fontSize(10)
        .fillColor('#64748b')
        .text(`Document Ndeg ${params.number}`, {
          align: 'center',
        });
      doc
        .moveDown(0.5)
        .text(
          `${params.issuePlace} • ${params.footerText}`,
          {
            align: 'center',
          },
        );

      doc.end();
    });
  }

  private formatDate(input?: Date | string | null) {
    if (!input) {
      return 'N/A';
    }

    return new Date(input).toLocaleDateString('fr-FR');
  }

  private normalizeGeneratedDocumentRecord(
    document: GeneratedDocumentRecord,
  ): GeneratedDocumentRecord {
    return {
      ...document,
      issuePlace: document.issuePlace || null,
      signatoryName: document.signatoryName || null,
      signatoryTitle: document.signatoryTitle || null,
      footerText: document.footerText || null,
      templateStyle: document.templateStyle || 'modern',
      includeLogo:
        typeof document.includeLogo === 'boolean' ? document.includeLogo : true,
      includeSignature:
        typeof document.includeSignature === 'boolean'
          ? document.includeSignature
          : true,
      includeSeal:
        typeof document.includeSeal === 'boolean' ? document.includeSeal : true,
      status: document.status || 'GENERATED',
      sentCount: document.sentCount || 0,
      lastSentAt: document.lastSentAt || null,
      lastSentByEmail: document.lastSentByEmail || null,
      lastSentRecipients: document.lastSentRecipients || [],
      lastRegeneratedAt: document.lastRegeneratedAt || null,
      sentHistory: Array.isArray(document.sentHistory) ? document.sentHistory : [],
    };
  }
}
