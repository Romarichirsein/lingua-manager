import { Injectable, NotFoundException } from '@nestjs/common';
import PDFDocument = require('pdfkit');
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import {
  PaymentReceiptRecord,
  PaymentReceiptsService,
} from './payment-receipts.service';

type PaymentReceiptPayment = any;

@Injectable()
export class PaymentDocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly paymentReceipts: PaymentReceiptsService,
    private readonly storage: StorageService,
  ) {}

  async buildReceiptDownload(paymentId: string, schoolId: string) {
    const payment = await this.getPaymentOrThrow(paymentId, schoolId);
    const receipt = await this.paymentReceipts.ensureForPayment(
      schoolId,
      {
        id: payment.id,
        createdAt: payment.createdAt,
        updatedAt: payment.updatedAt,
        status: payment.status,
      },
      payment.student.school.name,
    );

    const buffer = await this.renderReceiptBuffer(payment, receipt);
    const filename = `${receipt.receiptNumber}.pdf`;

    return {
      buffer,
      filename,
      receipt,
      payment,
      contentType: 'application/pdf',
    };
  }

  async ensureStoredReceipt(paymentId: string, schoolId: string) {
    const download = await this.buildReceiptDownload(paymentId, schoolId);
    const upload = await this.storage.uploadObject({
      key: `receipts/${schoolId}/${download.filename}`,
      body: download.buffer,
      contentType: download.contentType,
    });

    await this.prisma.payment.update({
      where: { id: paymentId },
      data: {
        receiptUrl: upload.url,
        receiptGenerated: true,
      },
    });

    return {
      ...download,
      storage: upload,
    };
  }

  private async getPaymentOrThrow(paymentId: string, schoolId: string) {
    const payment = await this.prisma.payment.findFirst({
      where: {
        id: paymentId,
        student: { schoolId },
      },
      include: {
        student: {
          include: {
            school: true,
          },
        },
        enrollment: {
          include: {
            session: {
              select: {
                name: true,
              },
            },
            course: {
              select: {
                name: true,
                code: true,
              },
            },
          },
        },
      },
    });

    if (!payment) {
      throw new NotFoundException('Paiement introuvable');
    }

    return payment;
  }

  private async renderReceiptBuffer(
    payment: PaymentReceiptPayment,
    receipt: PaymentReceiptRecord,
  ) {
    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ margin: 48 });
      const chunks: Buffer[] = [];

      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const school = payment.student.school;
      const title =
        payment.status === 'REFUNDED'
          ? 'RECU DE PAIEMENT REMBOURSE'
          : payment.status === 'CANCELLED'
            ? 'RECU DE PAIEMENT ANNULE'
            : 'RECU DE PAIEMENT';

      doc
        .fillColor('#0f172a')
        .fontSize(22)
        .font('Helvetica-Bold')
        .text(school.name, { align: 'center' });

      doc
        .moveDown(0.3)
        .fontSize(10)
        .font('Helvetica')
        .fillColor('#475569')
        .text(school.address || '', { align: 'center' })
        .text(
          [school.city, school.country].filter(Boolean).join(', '),
          { align: 'center' },
        )
        .text(
          [school.phone ? `Tel: ${school.phone}` : null, school.contactEmail ? `Email: ${school.contactEmail}` : null]
            .filter(Boolean)
            .join(' | '),
          { align: 'center' },
        );

      doc.moveDown(1.5);
      doc
        .fillColor('#111827')
        .fontSize(18)
        .font('Helvetica-Bold')
        .text(title, { align: 'center' });

      doc.moveDown(1);
      doc.fontSize(10).font('Helvetica').fillColor('#111827');
      doc.text(`Reference: ${receipt.receiptNumber}`);
      if (receipt.version > 1) {
        doc.text(`Revision: R${receipt.version - 1}`);
      }
      doc.text(`Date de paiement: ${new Date(payment.date).toLocaleDateString('fr-FR')}`);
      doc.text(`Statut: ${payment.status}`);
      doc.text(`Type: ${payment.type || 'TUITION'}`);
      if (payment.reference) {
        doc.text(`Reference externe: ${payment.reference}`);
      }

      doc.moveDown(1);
      doc.font('Helvetica-Bold').text('Eleve');
      doc.font('Helvetica');
      doc.text(payment.student.name);
      if (payment.student.email) {
        doc.text(payment.student.email);
      }

      if (payment.enrollment) {
        doc.moveDown(1);
        doc.font('Helvetica-Bold').text('Inscription');
        doc.font('Helvetica');
        doc.text(`${payment.enrollment.language} ${payment.enrollment.level}`);
        if (payment.enrollment.session?.name) {
          doc.text(`Session: ${payment.enrollment.session.name}`);
        }
        if (payment.enrollment.course?.name) {
          doc.text(`Cours: ${payment.enrollment.course.name}`);
        }
      }

      doc.moveDown(1.5);
      const top = doc.y;
      doc.font('Helvetica-Bold');
      doc.text('Description', 48, top);
      doc.text('Methode', 300, top);
      doc.text('Montant', 470, top, { align: 'right' });
      doc.moveTo(48, top + 16).lineTo(548, top + 16).stroke('#cbd5e1');

      doc.font('Helvetica');
      const rowY = top + 28;
      doc.text(payment.purpose, 48, rowY, { width: 220 });
      doc.text(this.formatMethod(payment.method), 300, rowY, { width: 120 });
      doc.text(`${Math.round(payment.amount).toLocaleString('fr-FR')} FCFA`, 430, rowY, {
        width: 118,
        align: 'right',
      });

      const totalY = rowY + 34;
      doc.moveTo(48, totalY - 8).lineTo(548, totalY - 8).stroke('#cbd5e1');
      doc.font('Helvetica-Bold');
      doc.text('TOTAL', 360, totalY);
      doc.text(`${Math.round(payment.amount).toLocaleString('fr-FR')} FCFA`, 430, totalY, {
        width: 118,
        align: 'right',
      });

      let footerY = totalY + 36;
      if (payment.enrollment) {
        doc.font('Helvetica');
        doc.text(
          `Verse: ${Math.round(payment.enrollment.totalPaid).toLocaleString('fr-FR')} FCFA | Solde restant: ${Math.round(payment.enrollment.balance).toLocaleString('fr-FR')} FCFA`,
          48,
          footerY,
          { width: 500 },
        );
        footerY += 24;
      }

      if (payment.status === 'REFUNDED') {
        doc
          .fillColor('#b91c1c')
          .font('Helvetica-Bold')
          .text(
            `Rembourse le ${payment.refundedAt ? new Date(payment.refundedAt).toLocaleDateString('fr-FR') : 'N/A'} - Montant: ${Math.round(payment.refundAmount || payment.amount).toLocaleString('fr-FR')} FCFA`,
            48,
            footerY,
            { width: 500 },
          );
        footerY += 24;
        if (payment.refundReason) {
          doc.font('Helvetica').fillColor('#111827').text(`Motif: ${payment.refundReason}`, 48, footerY, {
            width: 500,
          });
          footerY += 24;
        }
      }

      if (payment.notes) {
        doc.font('Helvetica').fillColor('#111827').text(`Notes: ${payment.notes}`, 48, footerY, {
          width: 500,
        });
      }

      doc
        .fontSize(9)
        .fillColor('#64748b')
        .text(
          `Document genere le ${new Date().toLocaleString('fr-FR')} par LinguaManager`,
          48,
          760,
          { align: 'center', width: 500 },
        );

      doc.end();
    });
  }

  private formatMethod(method: string) {
    switch (method) {
      case 'CASH':
        return 'Especes';
      case 'TRANSFER':
        return 'Virement';
      case 'CARD':
        return 'Carte';
      case 'ORANGE_MONEY':
        return 'Orange Money';
      case 'MTN_MOMO':
        return 'MTN MoMo';
      default:
        return method;
    }
  }
}
