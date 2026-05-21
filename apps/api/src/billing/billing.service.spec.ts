import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac } from 'crypto';
import { BillingService } from './billing.service';

describe('BillingService', () => {
  const secret = 'test-secret';

  const buildService = (overrides?: {
    paymentTransaction?: Partial<any>;
    school?: Partial<any>;
    auditLog?: Partial<any>;
    user?: Partial<any>;
  }) => {
    const prismaMock: any = {
      paymentTransaction: {
        findFirst: jest.fn(),
        update: jest.fn(),
        findUnique: jest.fn(),
        ...(overrides?.paymentTransaction || {}),
      },
      school: {
        update: jest.fn(),
        ...(overrides?.school || {}),
      },
      auditLog: {
        create: jest.fn(),
        ...(overrides?.auditLog || {}),
      },
      user: {
        findMany: jest.fn().mockResolvedValue([]),
        ...(overrides?.user || {}),
      },
    };

    const configMock = {
      get: jest.fn((key: string) => {
        if (key === 'BILLING_WEBHOOK_SECRET_MTN') return secret;
        return null;
      }),
    } as unknown as ConfigService;

    const notificationsMock = {
      create: jest.fn(),
    } as any;

    const service = new BillingService(
      prismaMock,
      configMock,
      notificationsMock,
    );

    return { service, prismaMock };
  };

  const sign = (payload: any) => {
    return createHmac('sha256', secret)
      .update(JSON.stringify(payload))
      .digest('hex');
  };

  it('rejects webhook when signature is invalid', async () => {
    const { service } = buildService();
    await expect(
      service.handleWebhook(
        'mtn',
        { reference: 'SUB-1', status: 'success', amount: 1000 },
        'wrong-signature',
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('handles duplicate success webhook idempotently', async () => {
    const payload = { reference: 'SUB-2', status: 'success', amount: 15000 };
    const { service, prismaMock } = buildService({
      paymentTransaction: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'tx-2',
          reference: payload.reference,
          amount: payload.amount,
          status: 'SUCCESS',
          schoolId: 'school-1',
        }),
      },
    });

    const result = await service.handleWebhook('mtn', payload, sign(payload));

    expect(result).toEqual(
      expect.objectContaining({
        ok: true,
        idempotent: true,
        reference: payload.reference,
      }),
    );
    expect(prismaMock.paymentTransaction.update).not.toHaveBeenCalled();
  });

  it('rejects webhook when received amount does not match transaction amount', async () => {
    const payload = { reference: 'SUB-3', status: 'success', amount: 10000 };
    const { service } = buildService({
      paymentTransaction: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'tx-3',
          reference: payload.reference,
          amount: 15000,
          status: 'PENDING',
          schoolId: 'school-1',
        }),
      },
    });

    await expect(
      service.handleWebhook('mtn', payload, sign(payload)),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
