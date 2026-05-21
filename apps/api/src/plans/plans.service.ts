import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreatePlanDto } from './dto/create-plan.dto';
import { UpdatePlanDto } from './dto/update-plan.dto';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class PlansService {
  constructor(
    private prisma: PrismaService,
    private audit: AuditService,
  ) { }

  async findAll() {
    const plans = await this.prisma.plan.findMany({
      orderBy: { displayOrder: 'asc' },
    });

    const enriched = await Promise.all(
      plans.map(async (plan) => {
        const [activeSchoolsCount, trialSchoolsCount] = await Promise.all([
          this.prisma.school.count({
            where: { planId: plan.id, subscriptionStatus: 'ACTIVE', isDeleted: false },
          }),
          this.prisma.school.count({
            where: { planId: plan.id, subscriptionStatus: 'TRIAL', isDeleted: false },
          }),
        ]);
        const mrr = activeSchoolsCount * plan.priceMonth;
        return {
          ...plan,
          activeSchoolsCount,
          trialSchoolsCount,
          mrr
        };
      }),
    );

    return enriched;
  }

  private async ensurePlan(id: string) {
    const plan = await this.prisma.plan.findUnique({ where: { id } });
    if (!plan) {
      throw new NotFoundException('Plan introuvable.');
    }
    return plan;
  }

  private async getPlanImpactSnapshot(planId: string) {
    const [activeSchoolsCount, trialSchoolsCount, totalSchoolsCount] =
      await Promise.all([
        this.prisma.school.count({
          where: {
            planId,
            subscriptionStatus: 'ACTIVE',
            isDeleted: false,
          },
        }),
        this.prisma.school.count({
          where: {
            planId,
            subscriptionStatus: 'TRIAL',
            isDeleted: false,
          },
        }),
        this.prisma.school.count({
          where: { planId, isDeleted: false },
        }),
      ]);

    return {
      activeSchoolsCount,
      trialSchoolsCount,
      totalSchoolsCount,
      immediateImpactSchools: activeSchoolsCount + trialSchoolsCount,
    };
  }

  private async generateDuplicateName(sourceName: string) {
    let attempt = 0;
    while (attempt < 500) {
      const suffix = attempt === 0 ? 'COPY' : `COPY_${attempt}`;
      const candidate = `${sourceName}_${suffix}`;
      const exists = await this.prisma.plan.findUnique({
        where: { name: candidate },
        select: { id: true },
      });
      if (!exists) return candidate;
      attempt += 1;
    }
    throw new Error(
      'Impossible de generer un nom unique pour le plan duplique.',
    );
  }

  async findOne(id: string) {
    const plan = await this.prisma.plan.findUnique({
      where: { id },
    });
    if (!plan) return null;

    const [activeSchoolsCount, trialSchoolsCount] = await Promise.all([
      this.prisma.school.count({
        where: { planId: id, subscriptionStatus: 'ACTIVE', isDeleted: false },
      }),
      this.prisma.school.count({
        where: { planId: id, subscriptionStatus: 'TRIAL', isDeleted: false },
      }),
    ]);

    return {
      ...plan,
      activeSchoolsCount,
      trialSchoolsCount,
      mrr: activeSchoolsCount * plan.priceMonth
    };
  }

  async getImpact(id: string) {
    const plan = await this.ensurePlan(id);
    const impact = await this.getPlanImpactSnapshot(id);
    return {
      planId: plan.id,
      planName: plan.name,
      isActive: plan.isActive,
      impactedMrr: impact.activeSchoolsCount * plan.priceMonth,
      ...impact,
    };
  }

  async create(
    createPlanDto: CreatePlanDto,
    userId: string,
    userEmail: string,
  ) {
    const plan = await this.prisma.plan.create({
      data: createPlanDto as any,
    });

    await this.audit.createLog({
      action: 'CREATE_PLAN',
      entityType: 'Plan',
      entityId: plan.id,
      userId,
      userEmail,
      details: JSON.stringify(createPlanDto),
    });

    return plan;
  }

  async update(
    id: string,
    updatePlanDto: UpdatePlanDto,
    userId: string,
    userEmail: string,
  ) {
    const data: any = { ...updatePlanDto };
    if (data.features && typeof data.features === 'object') {
      data.features = JSON.stringify(data.features);
    }

    const plan = await this.prisma.plan.update({
      where: { id },
      data,
    });

    await this.audit.createLog({
      action: 'UPDATE_PLAN',
      entityType: 'Plan',
      entityId: id,
      userId,
      userEmail,
      details: JSON.stringify(updatePlanDto),
    });

    return plan;
  }

  async remove(id: string, userId: string, userEmail: string) {
    const plan = await this.prisma.plan.delete({
      where: { id },
    });

    await this.audit.createLog({
      action: 'DELETE_PLAN',
      entityType: 'Plan',
      entityId: id,
      userId,
      userEmail,
      details: JSON.stringify({ name: plan.name }),
    });

    return plan;
  }

  async duplicate(id: string, userId: string, userEmail: string) {
    const source = await this.ensurePlan(id);
    const duplicateName = await this.generateDuplicateName(source.name);
    const lastDisplayOrder = await this.prisma.plan.findFirst({
      orderBy: { displayOrder: 'desc' },
      select: { displayOrder: true },
    });

    const duplicated = await this.prisma.plan.create({
      data: {
        name: duplicateName,
        displayName: source.displayName
          ? `${source.displayName} (Copie)`
          : `${source.name} (Copie)`,
        description: source.description,
        priceMonth: source.priceMonth,
        priceYear: source.priceYear,
        durationDays: source.durationDays,
        maxStudents: source.maxStudents,
        maxUsers: source.maxUsers,
        maxStorageGb: source.maxStorageGb,
        features: source.features as any,
        badgeColor: source.badgeColor,
        isRecommended: false,
        displayOrder: (lastDisplayOrder?.displayOrder ?? source.displayOrder) + 1,
        isActive: false,
      },
    });

    await this.audit.createLog({
      action: 'DUPLICATE_PLAN',
      entityType: 'Plan',
      entityId: duplicated.id,
      userId,
      userEmail,
      details: {
        sourcePlanId: source.id,
        sourcePlanName: source.name,
        duplicatePlanName: duplicated.name,
      },
    });

    return duplicated;
  }

  async activate(id: string, userId: string, userEmail: string) {
    await this.ensurePlan(id);
    const updated = await this.prisma.plan.update({
      where: { id },
      data: { isActive: true },
    });

    const impact = await this.getPlanImpactSnapshot(id);
    await this.audit.createLog({
      action: 'ACTIVATE_PLAN',
      entityType: 'Plan',
      entityId: id,
      userId,
      userEmail,
      details: {
        planName: updated.name,
        impact,
      },
    });

    return {
      message: 'Plan active avec succes.',
      plan: updated,
      impact,
    };
  }

  async deactivate(id: string, userId: string, userEmail: string) {
    await this.ensurePlan(id);
    const impact = await this.getPlanImpactSnapshot(id);
    const updated = await this.prisma.plan.update({
      where: { id },
      data: { isActive: false },
    });

    await this.audit.createLog({
      action: 'DEACTIVATE_PLAN',
      entityType: 'Plan',
      entityId: id,
      userId,
      userEmail,
      details: {
        planName: updated.name,
        impact,
      },
    });

    return {
      message: 'Plan desactive avec succes.',
      plan: updated,
      impact,
    };
  }

  async getSchoolsByPlan(planId: string) {
    return this.prisma.school.findMany({
      where: { planId, isDeleted: false },
      include: {
        _count: { select: { users: true, students: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getFeatureUsage(planId: string, feature: string) {
    if (!feature) return { count: 0 };

    // Check how many schools on this plan have this feature enabled effectively
    // Since it's a plan-level change, we just count schools on this plan
    // unless there's a derogation that already disables it (but derogations are for ALL features)
    // For simplicity, we count ALL schools on this plan as "affected" if the plan feature changes.
    const count = await this.prisma.school.count({
      where: { planId, isDeleted: false, subscriptionStatus: 'ACTIVE' },
    });

    return { count };
  }
}
