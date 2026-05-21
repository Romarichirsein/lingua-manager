import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Req,
} from '@nestjs/common';
import { PlansService } from './plans.service';
import { CreatePlanDto } from './dto/create-plan.dto';
import { UpdatePlanDto } from './dto/update-plan.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '@prisma/client';
import { SuperAdminPermissions } from '../auth/decorators/super-admin-permissions.decorator';

@Controller('plans')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PlansController {
  constructor(private readonly plansService: PlansService) { }

  @Get()
  @SuperAdminPermissions('plans.view')
  findAll() {
    return this.plansService.findAll();
  }

  @Get(':id/impact')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('plans.view')
  getImpact(@Param('id') id: string) {
    return this.plansService.getImpact(id);
  }

  @Get(':id')
  @SuperAdminPermissions('plans.view')
  findOne(@Param('id') id: string) {
    return this.plansService.findOne(id);
  }

  @Post()
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('plans.manage')
  create(@Body() createPlanDto: CreatePlanDto, @Req() req) {
    return this.plansService.create(createPlanDto, req.user.sub, req.user.email);
  }

  @Patch(':id')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('plans.manage')
  update(
    @Param('id') id: string,
    @Body() updatePlanDto: UpdatePlanDto,
    @Req() req,
  ) {
    return this.plansService.update(
      id,
      updatePlanDto,
      req.user.sub,
      req.user.email,
    );
  }

  @Delete(':id')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('plans.manage')
  remove(@Param('id') id: string, @Req() req) {
    return this.plansService.remove(id, req.user.sub, req.user.email);
  }

  @Post(':id/duplicate')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('plans.manage')
  duplicate(@Param('id') id: string, @Req() req) {
    return this.plansService.duplicate(id, req.user.sub, req.user.email);
  }

  @Patch(':id/activate')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('plans.manage')
  activate(@Param('id') id: string, @Req() req) {
    return this.plansService.activate(id, req.user.sub, req.user.email);
  }

  @Patch(':id/deactivate')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('plans.manage')
  deactivate(@Param('id') id: string, @Req() req) {
    return this.plansService.deactivate(id, req.user.sub, req.user.email);
  }

  @Get(':id/schools')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('plans.view')
  getSchoolsByPlan(@Param('id') id: string) {
    return this.plansService.getSchoolsByPlan(id);
  }

  @Get(':id/feature-usage')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('plans.view')
  getFeatureUsage(@Param('id') id: string, @Req() req) {
    const { feature } = (req as any).query;
    return this.plansService.getFeatureUsage(id, feature);
  }
}
