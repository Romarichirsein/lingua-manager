import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface EffectiveFeature {
    key: string;
    enabledByPlan: boolean;
    overrideValue: boolean | null;
    effectiveValue: boolean;
    source: 'plan' | 'override';
}

@Injectable()
export class SchoolFeaturesService {
    constructor(private prisma: PrismaService) { }

    async getEffectiveFeatures(schoolId: string): Promise<Record<string, EffectiveFeature>> {
        const school = await this.prisma.school.findUnique({
            where: { id: schoolId },
            include: { plan: true },
        });

        if (!school) throw new NotFoundException('School not found');
        if (!school.plan) {
            return {};
        }

        const planFeatures = (school.plan.features as Record<string, boolean>) ?? {};
        const overrides = (school.featureOverrides as Record<string, boolean>) ?? {};

        const result: Record<string, EffectiveFeature> = {};

        for (const [key, planValue] of Object.entries(planFeatures)) {
            const hasOverride = key in overrides;
            const overrideValue = hasOverride ? overrides[key] : null;
            const effectiveValue = hasOverride ? overrideValue! : planValue;

            result[key] = {
                key,
                enabledByPlan: planValue,
                overrideValue,
                effectiveValue,
                source: hasOverride ? 'override' : 'plan',
            };
        }

        return result;
    }

    async updateFeatureOverride(
        schoolId: string,
        feature: string,
        enabled: boolean,
        actorId: string,
        actorEmail: string,
    ) {
        const school = await this.prisma.school.findUnique({
            where: { id: schoolId },
        });
        if (!school) throw new NotFoundException('School not found');

        const currentOverrides = (school.featureOverrides as Record<string, boolean>) ?? {};
        const updatedOverrides = { ...currentOverrides, [feature]: enabled };

        const updated = await this.prisma.school.update({
            where: { id: schoolId },
            data: { featureOverrides: updatedOverrides },
        });

        // Audit log
        await this.prisma.auditLog.create({
            data: {
                action: 'school.feature_override',
                entityType: 'School',
                entityId: schoolId,
                userId: actorId,
                userEmail: actorEmail,
                details: JSON.stringify({ feature, enabled }),
            },
        });

        return updated;
    }

    async removeFeatureOverride(
        schoolId: string,
        feature: string,
        actorId: string,
        actorEmail: string,
    ) {
        const school = await this.prisma.school.findUnique({
            where: { id: schoolId },
        });
        if (!school) throw new NotFoundException('School not found');

        const currentOverrides = (school.featureOverrides as Record<string, boolean>) ?? {};
        const { [feature]: _removed, ...rest } = currentOverrides;

        const updated = await this.prisma.school.update({
            where: { id: schoolId },
            data: { featureOverrides: rest },
        });

        await this.prisma.auditLog.create({
            data: {
                action: 'school.feature_override_removed',
                entityType: 'School',
                entityId: schoolId,
                userId: actorId,
                userEmail: actorEmail,
                details: JSON.stringify({ feature }),
            },
        });

        return updated;
    }
}
