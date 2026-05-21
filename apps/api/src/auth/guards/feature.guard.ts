import {
    CanActivate,
    ExecutionContext,
    ForbiddenException,
    Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { FEATURE_KEY } from '../decorators/requires-feature.decorator';
import { SchoolFeaturesService } from '../../schools/school-features.service';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class FeatureGuard implements CanActivate {
    constructor(
        private reflector: Reflector,
        private schoolFeaturesService: SchoolFeaturesService,
        private prisma: PrismaService,
    ) { }

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const requiredFeature = this.reflector.getAllAndOverride<string>(FEATURE_KEY, [
            context.getHandler(),
            context.getClass(),
        ]);

        if (!requiredFeature) return true;

        const request = context.switchToHttp().getRequest();
        const user = request.user;

        if (!user) return false;

        // SUPER_ADMIN bypasses all feature checks
        if (user.role === 'SUPER_ADMIN') return true;

        const schoolId = user.schoolId;
        if (!schoolId) return false;

        const features = await this.schoolFeaturesService.getEffectiveFeatures(schoolId);
        const feature = features[requiredFeature];

        if (!feature || !feature.effectiveValue) {
            // Get school plan info for error message
            const school = await this.prisma.school.findUnique({
                where: { id: schoolId },
                include: { plan: true },
            });

            throw new ForbiddenException({
                error: 'FEATURE_LOCKED',
                feature: requiredFeature,
                currentPlan: school?.plan?.name ?? 'UNKNOWN',
                message: `Cette fonctionnalité n'est pas disponible sur votre plan actuel.`,
            });
        }

        return true;
    }
}
