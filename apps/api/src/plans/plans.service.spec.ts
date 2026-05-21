import { PlansService } from './plans.service';

describe('PlansService', () => {
  const buildService = () => {
    const sourcePlan = {
      id: 'plan-src',
      name: 'PRO',
      displayName: 'Plan Pro',
      description: 'Plan source',
      priceMonth: 10000,
      priceYear: 100000,
      durationDays: 30,
      maxStudents: 800,
      maxUsers: 2,
      maxStorageGb: 5,
      features: { reports: true },
      badgeColor: '#0EA5E9',
      isRecommended: true,
      displayOrder: 2,
      isActive: true,
    };

    const prismaMock: any = {
      plan: {
        findUnique: jest.fn(),
        findFirst: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
      },
      school: {
        count: jest.fn(),
      },
    };

    const auditMock = {
      createLog: jest.fn().mockResolvedValue({}),
    } as any;

    const service = new PlansService(prismaMock, auditMock);
    return { service, prismaMock, auditMock, sourcePlan };
  };

  it('duplicates a plan with a unique name and safe defaults', async () => {
    const { service, prismaMock, sourcePlan } = buildService();

    prismaMock.plan.findUnique.mockImplementation(({ where }: any) => {
      if (where?.id === 'plan-src') return Promise.resolve(sourcePlan);
      if (where?.name === 'PRO_COPY') return Promise.resolve({ id: 'exists' });
      if (where?.name === 'PRO_COPY_1') return Promise.resolve(null);
      return Promise.resolve(null);
    });
    prismaMock.plan.findFirst.mockResolvedValue({ displayOrder: 7 });
    prismaMock.plan.create.mockResolvedValue({
      id: 'plan-dup',
      name: 'PRO_COPY_1',
      isActive: false,
    });

    const result = await service.duplicate(
      'plan-src',
      'admin-1',
      'admin@lingua.com',
    );

    expect(result).toEqual(
      expect.objectContaining({
        id: 'plan-dup',
        name: 'PRO_COPY_1',
        isActive: false,
      }),
    );
    expect(prismaMock.plan.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          isActive: false,
          isRecommended: false,
          name: 'PRO_COPY_1',
        }),
      }),
    );
  });

  it('returns plan impact with MRR projection', async () => {
    const { service, prismaMock, sourcePlan } = buildService();

    prismaMock.plan.findUnique.mockResolvedValue(sourcePlan);
    prismaMock.school.count
      .mockResolvedValueOnce(3) // active
      .mockResolvedValueOnce(2) // trial
      .mockResolvedValueOnce(8); // total

    const impact = await service.getImpact('plan-src');

    expect(impact).toEqual(
      expect.objectContaining({
        activeSchoolsCount: 3,
        trialSchoolsCount: 2,
        totalSchoolsCount: 8,
        immediateImpactSchools: 5,
        impactedMrr: 30000,
      }),
    );
  });

  it('deactivates a plan and returns impacted schools counts', async () => {
    const { service, prismaMock, sourcePlan, auditMock } = buildService();

    prismaMock.plan.findUnique.mockResolvedValue(sourcePlan);
    prismaMock.school.count
      .mockResolvedValueOnce(4) // active
      .mockResolvedValueOnce(1) // trial
      .mockResolvedValueOnce(6); // total
    prismaMock.plan.update.mockResolvedValue({ ...sourcePlan, isActive: false });

    const result = await service.deactivate(
      'plan-src',
      'admin-1',
      'admin@lingua.com',
    );

    expect(result).toEqual(
      expect.objectContaining({
        plan: expect.objectContaining({ isActive: false }),
        impact: expect.objectContaining({
          activeSchoolsCount: 4,
          trialSchoolsCount: 1,
          immediateImpactSchools: 5,
        }),
      }),
    );
    expect(auditMock.createLog).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'DEACTIVATE_PLAN',
        entityId: 'plan-src',
      }),
    );
  });
});
