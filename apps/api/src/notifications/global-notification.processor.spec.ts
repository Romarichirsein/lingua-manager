import { GlobalNotificationProcessor } from './global-notification.processor';

describe('GlobalNotificationProcessor', () => {
  it('processes scheduled notifications and updates counters', async () => {
    const prismaMock: any = {
      notificationGlobal: {
        findUnique: jest.fn().mockResolvedValue({
          id: 'notif-1',
          status: 'SCHEDULED',
          targetFilter: JSON.stringify({ roles: ['SCHOOL_ADMIN'] }),
          title: 'Maintenance',
          message: 'Planned maintenance',
          type: 'INFO',
        }),
        update: jest.fn().mockResolvedValue({}),
      },
      user: {
        findMany: jest.fn().mockResolvedValue([{ id: 'u1' }, { id: 'u2' }]),
      },
      notificationGlobalRecipient: {
        upsert: jest.fn().mockResolvedValue({}),
      },
      notification: {
        create: jest.fn().mockResolvedValue({}),
      },
    };

    const processor = new GlobalNotificationProcessor(prismaMock);

    await processor.process({
      data: { notificationId: 'notif-1' },
    } as any);

    expect(prismaMock.notificationGlobal.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'notif-1' },
        data: expect.objectContaining({
          status: 'SENT',
          recipientCount: 2,
          sentCount: 2,
        }),
      }),
    );
    expect(prismaMock.notificationGlobalRecipient.upsert).toHaveBeenCalledTimes(
      2,
    );
    expect(prismaMock.notification.create).toHaveBeenCalledTimes(2);
  });
});
