import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { SearchService } from './search.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '@prisma/client';
import { Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { userThrottleTracker } from '../common/security/throttle.utils';

@Controller('search')
@UseGuards(JwtAuthGuard, RolesGuard)
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Get('global')
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  @Throttle({
    default: {
      limit: 1000,
      ttl: 60 * 60 * 1000,
      blockDuration: 10 * 60 * 1000,
      getTracker: userThrottleTracker,
    },
  })
  globalSearch(@Query('q') query: string, @Req() req: any) {
    return this.searchService.globalSearch(query, {
      role: req.user.role,
      schoolId: req.user.schoolId,
    });
  }
}
