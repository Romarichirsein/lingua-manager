import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SchoolRegistryService } from '../schools/school-registry.service';

export type PaymentReceiptRecord = {
  paymentId: string;
  schoolId: string;
  baseNumber: string;
  receiptNumber: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  cancelledAt?: string | null;
};

type PaymentReceiptSubject = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  status: string;
};

@Injectable()
export class PaymentReceiptsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly registry: SchoolRegistryService,
  ) {}

  async ensureForPayments(
    schoolId: string,
    payments: PaymentReceiptSubject[],
    schoolName?: string,
  ): Promise<Map<string, PaymentReceiptRecord>> {
    const uniquePayments = [...payments].sort(
      (left, right) => left.createdAt.getTime() - right.createdAt.getTime(),
    );
    const records = await this.getRegistry(schoolId);
    const recordMap = new Map(records.map((record) => [record.paymentId, record]));
    const resolvedSchoolName = schoolName || (await this.getSchoolName(schoolId));
    const nextRecords = [...records];
    let mutated = false;

    for (const payment of uniquePayments) {
      const existing = recordMap.get(payment.id);

      if (existing) {
        const nextRecord = this.syncRecord(existing, payment);
        if (JSON.stringify(nextRecord) !== JSON.stringify(existing)) {
          const index = nextRecords.findIndex((record) => record.paymentId === payment.id);
          nextRecords[index] = nextRecord;
          recordMap.set(payment.id, nextRecord);
          mutated = true;
        }
        continue;
      }

      const nextRecord = this.buildInitialRecord(
        schoolId,
        resolvedSchoolName,
        payment,
        nextRecords,
      );
      nextRecords.push(nextRecord);
      recordMap.set(payment.id, nextRecord);
      mutated = true;
    }

    if (mutated) {
      await this.saveRegistry(schoolId, nextRecords);
    }

    return recordMap;
  }

  async ensureForPayment(
    schoolId: string,
    payment: PaymentReceiptSubject,
    schoolName?: string,
  ): Promise<PaymentReceiptRecord> {
    const recordMap = await this.ensureForPayments(schoolId, [payment], schoolName);
    const record = recordMap.get(payment.id);

    if (!record) {
      throw new NotFoundException('Recu introuvable');
    }

    return record;
  }

  async getOrCreateForPaymentId(
    schoolId: string,
    paymentId: string,
  ): Promise<PaymentReceiptRecord> {
    const payment = await this.prisma.payment.findFirst({
      where: {
        id: paymentId,
        student: { schoolId },
      },
      select: {
        id: true,
        createdAt: true,
        updatedAt: true,
        status: true,
        student: {
          select: {
            school: {
              select: {
                name: true,
              },
            },
          },
        },
      },
    });

    if (!payment) {
      throw new NotFoundException('Paiement introuvable');
    }

    return this.ensureForPayment(
      schoolId,
      {
        id: payment.id,
        createdAt: payment.createdAt,
        updatedAt: payment.updatedAt,
        status: payment.status,
      },
      payment.student.school.name,
    );
  }

  async reviseReceipt(
    schoolId: string,
    paymentId: string,
  ): Promise<PaymentReceiptRecord> {
    const records = await this.getRegistry(schoolId);
    const index = records.findIndex((record) => record.paymentId === paymentId);

    if (index === -1) {
      const record = await this.getOrCreateForPaymentId(schoolId, paymentId);
      return this.reviseExistingRecord(schoolId, record.paymentId);
    }

    return this.reviseExistingRecord(schoolId, paymentId, records, index);
  }

  async markCancelled(
    schoolId: string,
    paymentId: string,
  ): Promise<PaymentReceiptRecord> {
    const record = await this.getOrCreateForPaymentId(schoolId, paymentId);
    const records = await this.getRegistry(schoolId);
    const nextRecords = records.map((item) =>
      item.paymentId === paymentId
        ? {
            ...item,
            updatedAt: new Date().toISOString(),
            cancelledAt: new Date().toISOString(),
          }
        : item,
    );

    await this.saveRegistry(schoolId, nextRecords);
    return nextRecords.find((item) => item.paymentId === paymentId) || record;
  }

  async getReceiptRecord(
    schoolId: string,
    paymentId: string,
  ): Promise<PaymentReceiptRecord | null> {
    const records = await this.getRegistry(schoolId);
    return records.find((record) => record.paymentId === paymentId) || null;
  }

  private async reviseExistingRecord(
    schoolId: string,
    paymentId: string,
    records?: PaymentReceiptRecord[],
    index?: number,
  ) {
    const currentRecords = records || (await this.getRegistry(schoolId));
    const currentIndex =
      typeof index === 'number'
        ? index
        : currentRecords.findIndex((record) => record.paymentId === paymentId);

    if (currentIndex === -1) {
      throw new NotFoundException('Recu introuvable');
    }

    const current = currentRecords[currentIndex];
    const nextVersion = current.version + 1;
    const nextRecord: PaymentReceiptRecord = {
      ...current,
      version: nextVersion,
      receiptNumber:
        nextVersion === 1 ? current.baseNumber : `${current.baseNumber}-R${nextVersion - 1}`,
      updatedAt: new Date().toISOString(),
      cancelledAt: null,
    };

    const nextRecords = [...currentRecords];
    nextRecords[currentIndex] = nextRecord;
    await this.saveRegistry(schoolId, nextRecords);

    return nextRecord;
  }

  private syncRecord(
    record: PaymentReceiptRecord,
    payment: PaymentReceiptSubject,
  ): PaymentReceiptRecord {
    return {
      ...record,
      updatedAt: payment.updatedAt.toISOString(),
      cancelledAt:
        payment.status === 'CANCELLED'
          ? record.cancelledAt || payment.updatedAt.toISOString()
          : null,
    };
  }

  private buildInitialRecord(
    schoolId: string,
    schoolName: string,
    payment: PaymentReceiptSubject,
    existingRecords: PaymentReceiptRecord[],
  ): PaymentReceiptRecord {
    const prefix = this.buildSchoolPrefix(schoolName);
    const year = payment.createdAt.getFullYear();
    const sequence =
      existingRecords.filter((record) =>
        record.baseNumber.startsWith(`${prefix}-${year}-`),
      ).length + 1;
    const baseNumber = `${prefix}-${year}-${String(sequence).padStart(6, '0')}`;

    return {
      paymentId: payment.id,
      schoolId,
      baseNumber,
      receiptNumber: baseNumber,
      version: 1,
      createdAt: payment.createdAt.toISOString(),
      updatedAt: payment.updatedAt.toISOString(),
      cancelledAt: payment.status === 'CANCELLED' ? payment.updatedAt.toISOString() : null,
    };
  }

  private buildSchoolPrefix(schoolName: string): string {
    const normalized = schoolName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Za-z0-9 ]/g, ' ')
      .trim();
    const tokens = normalized.split(/\s+/).filter(Boolean);

    if (tokens.length === 0) {
      return 'PAY';
    }

    if (tokens.length === 1) {
      return tokens[0].slice(0, 3).toUpperCase().padEnd(3, 'X');
    }

    return tokens
      .slice(0, 3)
      .map((token) => token[0])
      .join('')
      .toUpperCase();
  }

  private async getSchoolName(schoolId: string): Promise<string> {
    const school = await this.prisma.school.findUnique({
      where: { id: schoolId },
      select: { name: true },
    });

    if (!school) {
      throw new NotFoundException('Ecole introuvable');
    }

    return school.name;
  }

  private getRegistryKey(schoolId: string) {
    return `school:${schoolId}:payment-receipts`;
  }

  private async getRegistry(schoolId: string): Promise<PaymentReceiptRecord[]> {
    return this.registry.getJson<PaymentReceiptRecord[]>(this.getRegistryKey(schoolId), []);
  }

  private async saveRegistry(
    schoolId: string,
    records: PaymentReceiptRecord[],
  ): Promise<void> {
    await this.registry.setJson(
      this.getRegistryKey(schoolId),
      records,
      'School payment receipts registry',
    );
  }
}
