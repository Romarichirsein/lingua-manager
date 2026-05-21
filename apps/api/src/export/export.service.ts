import { Injectable } from '@nestjs/common';
import { BadRequestException } from '@nestjs/common';
import { StudentStatus } from '@prisma/client';
import PDFDocument from 'pdfkit';
import { PrismaService } from '../prisma/prisma.service';
import {
  LEGACY_SUCCESS_TRANSACTION_STATUSES,
  normalizeTransactionStatus,
} from '../common/transactions/transaction-status.util';
import { SchoolTeachersService } from '../schools/school-teachers.service';
import { SchoolGeneratedDocumentsService } from '../schools/school-generated-documents.service';
import { StudentsService } from '../students/students.service';
import { Buffer } from 'buffer';

type ZipEntry = {
  name: string;
  content: Buffer | string;
};

@Injectable()
export class ExportService {
  constructor(
    private prisma: PrismaService,
    private readonly schoolTeachersService: SchoolTeachersService,
    private readonly schoolGeneratedDocumentsService: SchoolGeneratedDocumentsService,
    private readonly studentsService: StudentsService,
  ) {}

  async generateSchoolsCSV(filters?: {
    search?: string;
    status?: string;
    planId?: string;
    country?: string;
  }) {
    const where: any = {};

    if (filters?.status && filters.status !== 'all') {
      where.subscriptionStatus = filters.status;
    }

    if (filters?.planId && filters.planId !== 'all') {
      where.planId = filters.planId;
    }

    if (filters?.country?.trim()) {
      where.country = {
        contains: filters.country.trim(),
        mode: 'insensitive',
      };
    }

    if (filters?.search?.trim()) {
      const search = filters.search.trim();
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { city: { contains: search, mode: 'insensitive' } },
        { country: { contains: search, mode: 'insensitive' } },
        { contactEmail: { contains: search, mode: 'insensitive' } },
      ];
    }

    const schools = await this.prisma.school.findMany({
      where,
      include: {
        plan: { select: { name: true } },
        transactions: {
          where: { status: { in: [...LEGACY_SUCCESS_TRANSACTION_STATUSES] } },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: {
            createdAt: true,
            reference: true,
          },
        },
      },
      orderBy: [{ subscriptionEnd: 'asc' }, { createdAt: 'desc' }],
    });

    const now = new Date();
    const header =
      'ID,Nom,Email,Pays,Ville,Plan,Statut,Date Creation,Fin Abonnement,Jours Restants,Dernier Paiement,Reference Paiement\n';
    const rows = schools
      .map((s) => {
        const daysRemaining = s.subscriptionEnd
          ? Math.ceil(
              (s.subscriptionEnd.getTime() - now.getTime()) /
                (1000 * 60 * 60 * 24),
            )
          : '';
        const payment = s.transactions?.[0];
        return `${s.id},${s.name},${s.contactEmail || ''},${s.country || ''},${s.city || ''},${s.plan?.name || 'N/A'},${s.subscriptionStatus || 'INACTIVE'},${s.createdAt.toISOString()},${s.subscriptionEnd?.toISOString() || ''},${daysRemaining},${payment?.createdAt?.toISOString() || ''},${payment?.reference || ''}`;
      })
      .join('\n');

    return '\uFEFF' + header + rows;
  }

  async generateAuditCSV(query: any) {
    const logs = await (this.prisma.auditLog as any).findMany({
      orderBy: { createdAt: 'desc' },
      take: 1000,
      include: { school: { select: { name: true } } },
    });

    const header = 'Date,Utilisateur,Action,Entité,ID Entité,École,Détails\n';
    const rows = logs
      .map((l: any) => {
        return `${l.createdAt.toISOString()},${l.userId},${l.action},${l.entityType},${l.entityId},${l.school?.name || 'Plateforme'},${l.details || ''}`;
      })
      .join('\n');

    return header + rows;
  }

  async generateTransactionsCSV() {
    const transactions = await this.prisma.paymentTransaction.findMany({
      include: {
        school: { select: { name: true } },
        plan: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const totalTransactions = transactions.length;
    const totalAmount = transactions
      .filter((t) => normalizeTransactionStatus(t.status) === 'SUCCESS')
      .reduce((sum, t) => sum + t.amount, 0);

    const header = 'Date,ID,Ecole,Plan,Montant,Moyen,Reference,Statut\n';
    const rows = transactions
      .map((t) => {
        return `${t.createdAt.toISOString()},${t.id},"${t.school.name}","${t.plan?.name || 'N/A'}",${t.amount},${t.method},"${t.reference || ''}",${normalizeTransactionStatus(t.status)}`;
      })
      .join('\n');

    const footer = `\nTOTAL,${totalTransactions} transactions,,,${totalAmount} FCFA,,,\n`;
    return header + rows + footer;
  }

  async generateSubscriptionsCSV(filters?: {
    search?: string;
    status?: string;
    planId?: string;
    dueSoon?: number;
    lastPaymentMissing?: boolean;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }) {
    const now = new Date();
    const where: any = {
      isDeleted: false,
    };

    if (filters?.status && filters.status !== 'all') {
      where.subscriptionStatus = filters.status;
    }

    if (filters?.planId && filters.planId !== 'all') {
      where.planId = filters.planId;
    }

    if (filters?.dueSoon && Number(filters.dueSoon) > 0) {
      where.subscriptionEnd = {
        gte: now,
        lte: new Date(now.getTime() + Number(filters.dueSoon) * 24 * 60 * 60 * 1000),
      };
    }

    if (filters?.lastPaymentMissing) {
      where.transactions = {
        none: {
          status: { in: [...LEGACY_SUCCESS_TRANSACTION_STATUSES] },
        },
      };
    }

    if (filters?.search?.trim()) {
      const search = filters.search.trim();
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { contactEmail: { contains: search, mode: 'insensitive' } },
        { city: { contains: search, mode: 'insensitive' } },
        { country: { contains: search, mode: 'insensitive' } },
      ];
    }

    const schools = await this.prisma.school.findMany({
      where,
      include: {
        plan: { select: { name: true, priceMonth: true } },
        transactions: {
          where: { status: { in: [...LEGACY_SUCCESS_TRANSACTION_STATUSES] } },
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: {
            amount: true,
            createdAt: true,
            reference: true,
            method: true,
          },
        },
      },
      orderBy:
        filters?.sortBy === 'name'
          ? { name: filters?.sortOrder === 'desc' ? 'desc' : 'asc' }
          : { subscriptionEnd: filters?.sortOrder === 'desc' ? 'desc' : 'asc' },
    });

    const header =
      'Ecole,ID,Plan,Statut,Date Fin,Jours Restants,Montant Plan,Pays,Ville,Dernier Paiement,Montant Dernier Paiement,Reference Paiement,Methode,Paiement Manquant\n';
    const rows = schools
      .map((s) => {
        const endDate = s.subscriptionEnd
          ? s.subscriptionEnd.toLocaleDateString()
          : 'N/A';
        const daysRemaining = s.subscriptionEnd
          ? Math.ceil(
              (s.subscriptionEnd.getTime() - now.getTime()) /
                (1000 * 60 * 60 * 24),
            )
          : '';
        const payment = s.transactions?.[0];
        return `"${s.name}",${s.id},"${s.plan?.name || 'N/A'}",${s.subscriptionStatus},${endDate},${daysRemaining},${s.plan?.priceMonth || 0},${s.country},${s.city},${payment?.createdAt?.toLocaleDateString('fr-FR') || ''},${payment?.amount || ''},"${payment?.reference || ''}","${payment?.method || ''}",${payment ? 'NON' : 'OUI'}`;
      })
      .join('\n');

    return '\uFEFF' + header + rows;
  }

  async generateRevenuePDF() {
    const confirmedTransactions = await this.prisma.paymentTransaction.findMany(
      {
        where: { status: { in: [...LEGACY_SUCCESS_TRANSACTION_STATUSES] } },
        include: { plan: true, school: true },
        orderBy: { createdAt: 'desc' },
      },
    );

    const revenueByMonth: Record<string, number> = {};
    for (const t of confirmedTransactions) {
      const date = new Date(t.createdAt);
      const month = date.toLocaleString('fr-FR', {
        month: 'long',
        year: 'numeric',
      });
      revenueByMonth[month] = (revenueByMonth[month] || 0) + (t.amount || 0);
    }

    const doc = new PDFDocument({ margin: 50 });
    const chunks: any[] = [];
    doc.on('data', (chunk) => chunks.push(chunk));

    return new Promise<Buffer>((resolve) => {
      doc.on('end', () => resolve(Buffer.concat(chunks)));

      // Header
      doc
        .fontSize(24)
        .font('Helvetica-Bold')
        .text('LinguaManager', { align: 'center' });
      doc
        .fontSize(16)
        .text('Rapport Financier & Abonnements', { align: 'center' });
      doc.moveDown();
      doc
        .fontSize(10)
        .font('Helvetica')
        .text(`Généré le : ${new Date().toLocaleString('fr-FR')}`, {
          align: 'right',
        });
      doc.moveDown(2);

      // Section: Summary
      doc
        .fontSize(14)
        .font('Helvetica-Bold')
        .text('1. Résumé des Revenus Mensuels', { underline: true });
      doc.moveDown();

      let total = 0;
      if (Object.keys(revenueByMonth).length === 0) {
        doc
          .fontSize(11)
          .font('Helvetica')
          .text('Aucun revenu encaissé pour le moment.');
      } else {
        const sortedMonths = Object.keys(revenueByMonth).sort((a, b) =>
          b.localeCompare(a),
        );
        for (const month of sortedMonths) {
          const amount = revenueByMonth[month];
          total += amount;
          doc
            .fontSize(11)
            .font('Helvetica')
            .text(`${month} : `, { continued: true })
            .font('Helvetica-Bold')
            .text(`${amount.toLocaleString('fr-CM')} FCFA`);
          doc.moveDown(0.5);
        }
      }

      doc.moveDown();
      doc
        .fontSize(12)
        .font('Helvetica-Bold')
        .text(`TOTAL CUMULÉ : ${total.toLocaleString('fr-CM')} FCFA`);
      doc.moveDown(2);

      // Section: Recent Transactions
      doc
        .fontSize(14)
        .font('Helvetica-Bold')
        .text('2. Dernières Transactions Validées', { underline: true });
      doc.moveDown();

      const recent = confirmedTransactions.slice(0, 20); // Top 20
      if (recent.length === 0) {
        doc.fontSize(11).font('Helvetica').text('Aucune transaction récente.');
      } else {
        recent.forEach((t, i) => {
          doc
            .fontSize(10)
            .font('Helvetica')
            .text(
              `${i + 1}. ${new Date(t.createdAt).toLocaleDateString()} - ${t.school.name} - ${t.plan?.name || 'Frais'} : `,
              { continued: true },
            )
            .font('Helvetica-Bold')
            .text(`${t.amount.toLocaleString('fr-CM')} FCFA`);
        });
      }

      doc.moveDown(2);
      doc
        .fontSize(10)
        .font('Helvetica-Oblique')
        .fillColor('#666666')
        .text(
          'Ce document est un rapport interne généré automatiquement par la plateforme LinguaManager.',
          { align: 'center' },
        );

      doc.end();
    });
  }

  async generateStudentsCSV(
    schoolId: string,
    filters?: {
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
    },
  ) {
    const students = await this.studentsService.findAll(schoolId, filters || {});
    const escape = (v: any) => {
      if (v == null) return '';
      const s = String(v);
      return s.includes(',') || s.includes('"') || s.includes('\n')
        ? `"${s.replace(/"/g, '""')}"`
        : s;
    };
    const header = 'ID,Prénom,Nom,Email,Téléphone,Genre,Statut,Langue,Niveau,Session,Date Inscription,Solde\n';
    const rows = students.map((s: any) =>
      [
        s.id,
        escape(s.firstName),
        escape(s.lastName),
        escape(s.email),
        escape(s.phone),
        escape(s.gender),
        s.status,
        escape(s.enrollments?.[0]?.language || s.language),
        escape(s.enrollments?.[0]?.level || s.level),
        escape(s.enrollments?.[0]?.session?.name || ''),
        new Date(s.createdAt).toLocaleDateString('fr-FR'),
        s.enrollments?.reduce((acc: number, e: any) => acc + (e.balance || 0), 0) || 0,
      ].join(','),
    ).join('\n');
    return '\uFEFF' + header + rows;
  }

  async generateEnrollmentsCSV(schoolId: string) {
    const enrollments = await this.prisma.enrollment.findMany({
      where: { schoolId },
      include: {
        student: { select: { name: true, email: true, phone: true } },
        session: { select: { name: true } },
      },
      orderBy: { registrationDate: 'desc' },
    });
    const escape = (v: any) => {
      if (v == null) return '';
      const s = String(v);
      return s.includes(',') || s.includes('"') || s.includes('\n')
        ? `"${s.replace(/"/g, '""')}"`
        : s;
    };
    const header = 'ID,Étudiant,Email,Téléphone,Langue,Niveau,Statut,Session,Montant,Payé,Solde,Date Inscription\n';
    const rows = enrollments.map(e =>
      [
        e.id, escape(e.student.name), escape(e.student.email),
        escape(e.student.phone), escape(e.language), escape(e.level),
        e.status, escape(e.session?.name),
        e.price, e.totalPaid, e.balance,
        new Date(e.registrationDate).toLocaleDateString('fr-FR'),
      ].join(','),
    ).join('\n');
    return '\uFEFF' + header + rows;
  }

  async generatePaymentsCSV(schoolId: string) {
    const payments = await this.prisma.payment.findMany({
      where: { student: { schoolId } },
      include: {
        student: { select: { name: true } },
        enrollment: { select: { language: true, level: true } },
      },
      orderBy: { date: 'desc' },
    });
    const escape = (v: any) => {
      if (v == null) return '';
      const s = String(v);
      return s.includes(',') || s.includes('"') || s.includes('\n')
        ? `"${s.replace(/"/g, '""')}"`
        : s;
    };
    const header = 'ID,Étudiant,Langue,Niveau,Montant,Méthode,Objet,Statut,Notes,Date\n';
    const rows = payments.map(p =>
      [
        p.id, escape(p.student.name),
        escape(p.enrollment?.language), escape(p.enrollment?.level),
        p.amount, p.method, escape(p.purpose), p.status,
        escape(p.notes), new Date(p.date).toLocaleDateString('fr-FR'),
      ].join(','),
    ).join('\n');
    return '\uFEFF' + header + rows;
  }

  async generateTeachersCSV(schoolId: string) {
    const teachers = await this.schoolTeachersService.list(schoolId);
    const escape = (v: any) => {
      if (v == null) return '';
      const s = String(v);
      return s.includes(',') || s.includes('"') || s.includes('\n')
        ? `"${s.replace(/"/g, '""')}"`
        : s;
    };
    const header =
      'ID,Civilite,Prenom,Nom,Nom Affiche,Email,Telephone,Langues,Niveaux,Eleves Actifs,Inscriptions Totales,Revenus Generes,Date Embauche,Date Creation\n';
    const rows = teachers
      .map((teacher) =>
        [
          teacher.id,
          escape(teacher.civility),
          escape(teacher.firstName),
          escape(teacher.lastName),
          escape(teacher.displayName),
          escape(teacher.email),
          escape(teacher.phone),
          escape((teacher.languages || []).join(' | ')),
          escape((teacher.levels || []).join(' | ')),
          teacher.stats?.activeStudents || 0,
          teacher.stats?.totalEnrollments || 0,
          teacher.stats?.revenueGenerated || 0,
          escape(teacher.hireDate),
          new Date(teacher.createdAt).toLocaleDateString('fr-FR'),
        ].join(','),
      )
      .join('\n');
    return '\uFEFF' + header + rows;
  }

  async generateDocumentsCSV(schoolId: string) {
    const library = await this.schoolGeneratedDocumentsService.getLibrary(schoolId);
    const escape = (v: any) => {
      if (v == null) return '';
      const s = String(v);
      return s.includes(',') || s.includes('"') || s.includes('\n')
        ? `"${s.replace(/"/g, '""')}"`
        : s;
    };
    const header =
      'ID,Numero,Type,Eleve,Langue,Niveau,Session,Enseignant,Statut Inscription,Statut Paiement,Version,Date Emission,Telechargements,Impressions,Verifications,Genere Par,Date Generation\n';
    const rows = library.documents
      .map((document) =>
        [
          document.id,
          escape(document.number),
          document.type,
          escape(document.studentName),
          escape(document.language),
          escape(document.level),
          escape(document.sessionName),
          escape(document.teacherName),
          document.enrollmentStatus,
          document.paymentStatus,
          document.version,
          new Date(document.issueDate).toLocaleDateString('fr-FR'),
          document.downloadCount,
          document.printCount,
          document.verificationCount,
          escape(document.generatedByEmail),
          new Date(document.generatedAt).toLocaleDateString('fr-FR'),
        ].join(','),
      )
      .join('\n');
    return '\uFEFF' + header + rows;
  }

  async generateSchoolPerformancePDF(schoolId: string) {
    const school = await this.prisma.school.findUnique({
      where: { id: schoolId },
      include: {
        plan: true,
        students: {
          take: 10,
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!school) throw new Error('School not found');

    const payments = await this.prisma.payment.findMany({
      where: { student: { schoolId }, status: 'COMPLETED' },
      take: 15,
      orderBy: { date: 'desc' },
    });

    const doc = new PDFDocument({ margin: 50 });
    const chunks: any[] = [];
    doc.on('data', (chunk) => chunks.push(chunk));

    return new Promise<Buffer>((resolve) => {
      doc.on('end', () => resolve(Buffer.concat(chunks)));

      // Header
      doc
        .fontSize(20)
        .font('Helvetica-Bold')
        .text(`LinguaManager - Rapport d'établissement`, { align: 'center' });
      doc.fontSize(14).text(school.name, { align: 'center' });
      doc.moveDown();
      doc
        .fontSize(10)
        .font('Helvetica')
        .text(`Généré le : ${new Date().toLocaleString('fr-FR')}`, {
          align: 'right',
        });
      doc.moveDown(2);

      // Section: Infos
      doc.fontSize(12).font('Helvetica-Bold').text('1. Informations Générales');
      doc.moveDown(0.5);
      doc
        .fontSize(10)
        .font('Helvetica')
        .text(`Plan Actuel : ${school.plan?.name || 'N/A'}`);
      doc.text(`Statut : ${school.subscriptionStatus}`);
      doc.text(`Ville : ${school.city || 'N/A'}`);
      doc.moveDown(2);

      // Section: Derniers Paiements
      doc
        .fontSize(12)
        .font('Helvetica-Bold')
        .text('2. Derniers Encaissents (15 max)');
      doc.moveDown(0.5);
      if (payments.length === 0) {
        doc.fontSize(10).font('Helvetica').text('Aucun paiement enregistré.');
      } else {
        payments.forEach((p, i) => {
          doc
            .fontSize(9)
            .font('Helvetica')
            .text(
              `${i + 1}. ${new Date(p.date).toLocaleDateString()} - ${p.amount.toLocaleString('fr-CM')} FCFA (${p.method})`,
            );
        });
      }

      doc.end();
    });
  }

  async generateSchoolBulkZip(schoolId: string, items: string[]) {
    const selectedItems = [...new Set((items || []).filter(Boolean))];
    if (!selectedItems.length) {
      throw new BadRequestException('Aucun export selectionne');
    }

    const entries: ZipEntry[] = [];

    for (const item of selectedItems) {
      switch (item) {
        case 'students':
          entries.push({
            name: 'eleves.csv',
            content: await this.generateStudentsCSV(schoolId),
          });
          break;
        case 'teachers':
          entries.push({
            name: 'enseignants.csv',
            content: await this.generateTeachersCSV(schoolId),
          });
          break;
        case 'enrollments':
          entries.push({
            name: 'inscriptions.csv',
            content: await this.generateEnrollmentsCSV(schoolId),
          });
          break;
        case 'payments':
          entries.push({
            name: 'paiements.csv',
            content: await this.generatePaymentsCSV(schoolId),
          });
          break;
        case 'documents':
          entries.push({
            name: 'documents.csv',
            content: await this.generateDocumentsCSV(schoolId),
          });
          break;
        case 'school-report':
          entries.push({
            name: 'rapport-ecole.pdf',
            content: await this.generateSchoolPerformancePDF(schoolId),
          });
          break;
        case 'school-audit':
          entries.push({
            name: 'audit-ecole.csv',
            content: await this.generateAuditCSV({ schoolId }),
          });
          break;
        default:
          throw new BadRequestException(`Export ecole non supporte: ${item}`);
      }
    }

    return this.buildZipArchive(entries);
  }

  async generatePlatformBulkZip(items: string[]) {
    const selectedItems = [...new Set((items || []).filter(Boolean))];
    if (!selectedItems.length) {
      throw new BadRequestException('Aucun export selectionne');
    }

    const entries: ZipEntry[] = [];

    for (const item of selectedItems) {
      switch (item) {
        case 'schools':
          entries.push({
            name: 'ecoles.csv',
            content: await this.generateSchoolsCSV(),
          });
          break;
        case 'transactions':
          entries.push({
            name: 'transactions.csv',
            content: await this.generateTransactionsCSV(),
          });
          break;
        case 'subscriptions':
          entries.push({
            name: 'abonnements.csv',
            content: await this.generateSubscriptionsCSV(),
          });
          break;
        case 'revenue':
          entries.push({
            name: 'rapport-revenus.pdf',
            content: await this.generateRevenuePDF(),
          });
          break;
        case 'audit':
          entries.push({
            name: 'audit-logs.csv',
            content: await this.generateAuditCSV({}),
          });
          break;
        default:
          throw new BadRequestException(`Export plateforme non supporte: ${item}`);
      }
    }

    return this.buildZipArchive(entries);
  }

  private buildZipArchive(entries: ZipEntry[]) {
    const localParts: Buffer[] = [];
    const centralParts: Buffer[] = [];
    let offset = 0;

    for (const entry of entries) {
      const nameBuffer = Buffer.from(entry.name, 'utf8');
      const contentBuffer = Buffer.isBuffer(entry.content)
        ? entry.content
        : Buffer.from(entry.content, 'utf8');
      const crc = this.crc32(contentBuffer);

      const localHeader = Buffer.alloc(30);
      localHeader.writeUInt32LE(0x04034b50, 0);
      localHeader.writeUInt16LE(20, 4);
      localHeader.writeUInt16LE(0x0800, 6);
      localHeader.writeUInt16LE(0, 8);
      localHeader.writeUInt16LE(0, 10);
      localHeader.writeUInt16LE(0, 12);
      localHeader.writeUInt32LE(crc >>> 0, 14);
      localHeader.writeUInt32LE(contentBuffer.length, 18);
      localHeader.writeUInt32LE(contentBuffer.length, 22);
      localHeader.writeUInt16LE(nameBuffer.length, 26);
      localHeader.writeUInt16LE(0, 28);

      localParts.push(localHeader, nameBuffer, contentBuffer);

      const centralHeader = Buffer.alloc(46);
      centralHeader.writeUInt32LE(0x02014b50, 0);
      centralHeader.writeUInt16LE(20, 4);
      centralHeader.writeUInt16LE(20, 6);
      centralHeader.writeUInt16LE(0x0800, 8);
      centralHeader.writeUInt16LE(0, 10);
      centralHeader.writeUInt16LE(0, 12);
      centralHeader.writeUInt16LE(0, 14);
      centralHeader.writeUInt32LE(crc >>> 0, 16);
      centralHeader.writeUInt32LE(contentBuffer.length, 20);
      centralHeader.writeUInt32LE(contentBuffer.length, 24);
      centralHeader.writeUInt16LE(nameBuffer.length, 28);
      centralHeader.writeUInt16LE(0, 30);
      centralHeader.writeUInt16LE(0, 32);
      centralHeader.writeUInt16LE(0, 34);
      centralHeader.writeUInt16LE(0, 36);
      centralHeader.writeUInt32LE(0, 38);
      centralHeader.writeUInt32LE(offset, 42);

      centralParts.push(centralHeader, nameBuffer);
      offset += localHeader.length + nameBuffer.length + contentBuffer.length;
    }

    const centralDirectory = Buffer.concat(centralParts);
    const endRecord = Buffer.alloc(22);
    endRecord.writeUInt32LE(0x06054b50, 0);
    endRecord.writeUInt16LE(0, 4);
    endRecord.writeUInt16LE(0, 6);
    endRecord.writeUInt16LE(entries.length, 8);
    endRecord.writeUInt16LE(entries.length, 10);
    endRecord.writeUInt32LE(centralDirectory.length, 12);
    endRecord.writeUInt32LE(offset, 16);
    endRecord.writeUInt16LE(0, 20);

    return Buffer.concat([...localParts, centralDirectory, endRecord]);
  }

  private crc32(buffer: Buffer) {
    let crc = 0 ^ -1;

    for (let i = 0; i < buffer.length; i += 1) {
      crc ^= buffer[i];
      for (let j = 0; j < 8; j += 1) {
        const mask = -(crc & 1);
        crc = (crc >>> 1) ^ (0xedb88320 & mask);
      }
    }

    return (crc ^ -1) >>> 0;
  }
}

