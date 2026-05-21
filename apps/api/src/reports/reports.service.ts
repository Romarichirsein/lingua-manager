import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import PDFDocument = require('pdfkit');
import { Response } from 'express';
import { PaymentDocumentsService } from '../payments/payment-documents.service';
import {
  LEGACY_SUCCESS_TRANSACTION_STATUSES,
  normalizeTransactionStatus,
} from '../common/transactions/transaction-status.util';

@Injectable()
export class ReportsService {
  constructor(
    private prisma: PrismaService,
    private readonly paymentDocuments: PaymentDocumentsService,
  ) {}

  async logAdminReportExport(
    action: string,
    userId: string,
    userEmail: string,
    details?: Record<string, any>,
  ) {
    await this.prisma.auditLog.create({
      data: {
        action,
        entityType: 'REPORT',
        entityId: null,
        userId,
        userEmail,
        actorType: 'USER',
        details: details ? JSON.stringify(details) : null,
      },
    });
  }

  async getAdminReportsSummary() {
    const now = new Date();
    const startOfCurrentMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const endOfLastMonth = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);

    const [exportsThisMonth, exportsLastMonth, scheduledReports, retentionSetting] =
      await Promise.all([
        this.prisma.auditLog.count({
          where: {
            entityType: 'REPORT',
            action: { startsWith: 'REPORT_EXPORT_' },
            createdAt: { gte: startOfCurrentMonth },
          },
        }),
        this.prisma.auditLog.count({
          where: {
            entityType: 'REPORT',
            action: { startsWith: 'REPORT_EXPORT_' },
            createdAt: { gte: startOfLastMonth, lte: endOfLastMonth },
          },
        }),
        this.prisma.notificationGlobal.count({
          where: {
            type: 'REPORT',
            status: { in: ['DRAFT', 'SCHEDULED'] },
          },
        }),
        this.prisma.findPlatformSetting('REPORT_CACHE_RETENTION_HOURS'),
      ]);

    const exportsGrowth =
      exportsLastMonth > 0
        ? Math.round(((exportsThisMonth - exportsLastMonth) / exportsLastMonth) * 100)
        : exportsThisMonth > 0
          ? 100
          : 0;

    const retentionHours = Number(retentionSetting?.value || 24);

    return {
      exportsThisMonth,
      exportsLastMonth,
      exportsGrowth,
      scheduledReports,
      retentionHours: Number.isFinite(retentionHours) ? retentionHours : 24,
    };
  }

  async generateReceipt(paymentId: string, schoolId: string, res: Response) {
    const receipt = await this.paymentDocuments.buildReceiptDownload(
      paymentId,
      schoolId,
    );

    res.setHeader('Content-Type', receipt.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${receipt.filename}"`,
    );
    res.send(receipt.buffer);
  }

  async generateCertificate(
    studentId: string,
    schoolId: string,
    res: Response,
  ) {
    const student = await this.prisma.student.findFirst({
      where: { id: studentId, schoolId },
      include: { school: true },
    });

    if (!student) {
      throw new NotFoundException('Student not found');
    }

    const doc = new PDFDocument({ margin: 50, layout: 'landscape' });

    doc.pipe(res);

    // Border
    doc.rect(20, 20, doc.page.width - 40, doc.page.height - 40).stroke();

    // Header
    doc
      .fontSize(25)
      .fillColor('#1e40af')
      .text(student.school.name, { align: 'center' });
    doc
      .fontSize(12)
      .fillColor('#444444')
      .text(student.school.address || '', { align: 'center' });
    doc.moveDown(2);

    doc
      .fontSize(35)
      .fillColor('#000000')
      .text('CERTIFICAT DE SCOLARITÉ', { align: 'center' });
    doc.moveDown();

    doc
      .fontSize(18)
      .text('Nous soussignés, certifions que', { align: 'center' });
    doc.moveDown(0.5);
    doc
      .fontSize(24)
      .font('Helvetica-Bold')
      .text(student.name, { align: 'center' });
    doc.moveDown(0.5);
    doc
      .fontSize(18)
      .font('Helvetica')
      .text(
        `est régulièrement inscrit(e) au sein de notre établissement pour l'année scolaire en cours.`,
        { align: 'center', width: 600 },
      );
    doc.moveDown(2);

    const today = new Date().toLocaleDateString();
    doc
      .fontSize(12)
      .text(
        `Fait à ${student.school.address?.split(',')[0] || 'la direction'}, le ${today}`,
        500,
      );

    doc.moveDown(3);
    doc.fontSize(14).text('La Direction', 550, doc.y, { underline: true });

    doc.end();
  }

  async getDailyStats(
    schoolId: string | undefined,
    query?: { from?: string; to?: string },
  ) {
    const where: any = {};

    if (schoolId) {
      where.schoolId = schoolId;
    }

    if (query?.from || query?.to) {
      where.date = {};
      if (query.from) {
        where.date.gte = new Date(query.from);
      }
      if (query.to) {
        where.date.lte = new Date(query.to);
      }
    }

    const stats = await this.prisma.dailyStat.findMany({
      where,
      include: {
        school: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: [{ date: 'asc' }, { schoolId: 'asc' }],
    });

    const summary = stats.reduce(
      (acc, item) => {
        acc.newStudents += item.newStudents;
        acc.newEnrollments += item.newEnrollments;
        acc.paymentsCount += item.paymentsCount;
        acc.paymentsAmount += item.paymentsAmount;
        return acc;
      },
      {
        totalRows: stats.length,
        newStudents: 0,
        newEnrollments: 0,
        paymentsCount: 0,
        paymentsAmount: 0,
      },
    );

    return {
      summary,
      items: stats.map((item) => ({
        id: item.id,
        date: item.date,
        school: item.school,
        newStudents: item.newStudents,
        newEnrollments: item.newEnrollments,
        paymentsCount: item.paymentsCount,
        paymentsAmount: item.paymentsAmount,
        activeStudents: item.activeStudents,
        inactiveStudents: item.inactiveStudents,
        outstandingAmount: item.outstandingAmount,
      })),
    };
  }

  // --- SUPER ADMIN REPORTS ---

  async generateTransactionsReport(
    query: any,
    format: 'csv' | 'pdf',
    res: Response,
  ) {
    const transactions = await this.prisma.paymentTransaction.findMany({
      where: query,
      include: { school: true, plan: true },
      orderBy: { createdAt: 'desc' },
    });

    const normalizedTransactions = transactions.map((transaction) => ({
      ...transaction,
      status: normalizeTransactionStatus(transaction.status),
    }));
    const totalTransactions = normalizedTransactions.length;
    const totalAmount = normalizedTransactions
      .filter((transaction) => transaction.status === 'SUCCESS')
      .reduce((sum, t) => sum + t.amount, 0);
    const successCount = normalizedTransactions.filter(
      (transaction) => transaction.status === 'SUCCESS',
    ).length;
    const successRate =
      totalTransactions > 0
        ? Math.round((successCount / totalTransactions) * 100)
        : 0;

    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename=transactions_report.csv',
      );

      let csv = 'ID;Date;Ecole;Plan;Montant;Methode;Reference;Statut\n';
      normalizedTransactions.forEach((transaction) => {
        csv += `${transaction.id};${transaction.createdAt.toISOString()};${transaction.school.name};${transaction.plan?.name || 'N/A'};${transaction.amount};${transaction.method};${transaction.reference};${transaction.status}\n`;
      });

      // Footer
      csv += `\nTOTAL;${totalTransactions} transactions;;;${totalAmount} FCFA;;;Taux Succes: ${successRate}%\n`;
      res.send(csv);
    } else {
      const doc = new PDFDocument({ margin: 40 });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename=transactions_report.pdf',
      );
      doc.pipe(res);

      doc
        .fontSize(20)
        .text('Rapport de Transactions Global', { align: 'center' });
      doc.moveDown();
      doc
        .fontSize(10)
        .text(`Généré le: ${new Date().toLocaleString()}`, { align: 'right' });
      doc.moveDown();

      // Summary
      doc.fontSize(12).font('Helvetica-Bold').text('Résumé:');
      doc.font('Helvetica').text(`Total Transactions: ${totalTransactions}`);
      doc.text(`Encaissé (SUCCESS): ${totalAmount.toLocaleString()} FCFA`);
      doc.text(`Taux de Succès: ${successRate}%`);
      doc.moveDown();

      // Headers
      const top = doc.y;
      doc.font('Helvetica-Bold').fontSize(10);
      doc.text('Date', 40, top);
      doc.text('Ecole', 140, top);
      doc.text('Plan', 260, top);
      doc.text('Montant', 360, top);
      doc.text('Statut', 460, top);
      doc.text('---', 40, top + 10);

      // Rows
      doc.font('Helvetica').fontSize(9);
      let currentY = top + 20;
      normalizedTransactions.slice(0, 40).forEach((transaction) => {
        if (currentY > 700) {
          doc.addPage();
          currentY = 50;
        }
        doc.text(transaction.createdAt.toLocaleDateString(), 40, currentY);
        doc.text(transaction.school.name.substring(0, 20), 140, currentY);
        doc.text(
          transaction.plan?.name.substring(0, 15) || 'N/A',
          260,
          currentY,
        );
        doc.text(`${transaction.amount.toLocaleString()}`, 360, currentY);
        doc.text(transaction.status, 460, currentY);
        currentY += 15;
      });

      doc.end();
    }
  }

  async generateAuditLogReport(query: any, res: Response) {
    const logs = await this.prisma.auditLog.findMany({
      where: query,
      include: { school: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 1000,
    });

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename=audit_logs.csv');

    let csv = 'ID;Date;Acteur;Action;Entite;Détails;Ecole\n';
    logs.forEach((l) => {
      csv += `${l.id};${l.createdAt.toISOString()};${l.actorType};${l.action};${l.entityType};${(l.details || '').replace(/;/g, ',').replace(/\n/g, ' ').substring(0, 100)};${l.school?.name || 'SYSTEM'}\n`;
    });

    res.send(csv);
  }

  async generateSchoolsReport(format: 'csv' | 'pdf', res: Response) {
    const schools = await this.prisma.school.findMany({
      where: { isDeleted: false },
      include: { plan: true },
      orderBy: { createdAt: 'desc' },
    });

    if (format === 'csv') {
      res.setHeader('Content-Type', 'text/csv');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename=schools_report.csv',
      );
      let csv = 'ID;Nom;Domaine;Statut;Plan;Date Creation;Expiration\n';
      schools.forEach((s) => {
        csv += `${s.id};${s.name};${s.domain || ''};${s.subscriptionStatus};${s.plan?.name || 'N/A'};${s.createdAt.toISOString()};${s.subscriptionEnd?.toISOString() || ''}\n`;
      });
      res.send(csv);
    } else {
      const doc = new PDFDocument({ margin: 40 });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename=schools_report.pdf',
      );
      doc.pipe(res);
      doc.fontSize(20).text('Rapport des Établissements', { align: 'center' });
      doc.moveDown();
      schools.forEach((s) => {
        doc
          .fontSize(10)
          .text(
            `${s.name} - ${s.subscriptionStatus} - ${s.plan?.name || 'N/A'}`,
          );
      });
      doc.end();
    }
  }

  async generateRevenueReport(res: Response) {
    // Group payments by month for the last 12 months
    const payments = await this.prisma.paymentTransaction.findMany({
      where: { status: { in: [...LEGACY_SUCCESS_TRANSACTION_STATUSES] } },
      orderBy: { createdAt: 'desc' },
    });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename=revenue_report.pdf',
    );
    const doc = new PDFDocument();
    doc.pipe(res);
    doc.fontSize(20).text('Analyse des Revenus Platforme', { align: 'center' });
    doc.moveDown();

    const total = payments.reduce((sum, p) => sum + p.amount, 0);
    doc
      .fontSize(14)
      .text(`Revenu Total Encaissé: ${total.toLocaleString()} FCFA`);
    doc.moveDown();

    doc.fontSize(12).text('Détails des transactions récentes:');
    payments.slice(0, 20).forEach((p) => {
      doc
        .fontSize(10)
        .text(
          `${p.createdAt.toLocaleDateString()} - ${p.amount.toLocaleString()} FCFA - ${p.method}`,
        );
    });

    doc.end();
  }

  async generateSubscriptionsReport(res: Response) {
    const active = await this.prisma.school.count({
      where: { subscriptionStatus: 'ACTIVE' },
    });
    const trial = await this.prisma.school.count({
      where: { subscriptionStatus: 'TRIAL' },
    });
    const expired = await this.prisma.school.count({
      where: { subscriptionStatus: 'EXPIRED' },
    });

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename=subscriptions_state.csv',
    );
    let csv = 'Etat;Nombre\n';
    csv += `Actifs;${active}\n`;
    csv += `Essai;${trial}\n`;
    csv += `Expirés;${expired}\n`;
    res.send(csv);
  }
}


