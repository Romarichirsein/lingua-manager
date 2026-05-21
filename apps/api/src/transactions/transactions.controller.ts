import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
  Req,
} from '@nestjs/common';
import { TransactionsService } from './transactions.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { Role } from '@prisma/client';
import { SuperAdminPermissions } from '../auth/decorators/super-admin-permissions.decorator';

@Controller('transactions')
@UseGuards(JwtAuthGuard, RolesGuard)
export class TransactionsController {
  constructor(private readonly transactionsService: TransactionsService) {}

  @Get()
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('transactions.view')
  findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('schoolId') schoolId?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('dateStart') dateStart?: string,
    @Query('dateEnd') dateEnd?: string,
  ) {
    return this.transactionsService.findAll({
      page: page ? parseInt(page) : 1,
      limit: limit ? parseInt(limit) : 20,
      schoolId,
      status,
      search,
      dateStart,
      dateEnd,
    });
  }

  @Get('export')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('transactions.view')
  getExportData(
    @Query('schoolId') schoolId?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
    @Query('dateStart') dateStart?: string,
    @Query('dateEnd') dateEnd?: string,
  ) {
    return this.transactionsService.getExportData({
      schoolId,
      status,
      search,
      dateStart,
      dateEnd,
    });
  }

  @Get('stats')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('transactions.view')
  getStats() {
    return this.transactionsService.getStats();
  }

  @Get(':id')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('transactions.view')
  findOne(@Param('id') id: string) {
    return this.transactionsService.findOne(id);
  }

  @Post('manual')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('transactions.manage')
  createManual(@Body() body: any, @Req() req: any) {
    return this.transactionsService.createManual({
      ...body,
      adminId: req.user.sub,
    });
  }

  @Patch(':id/confirm')
  @Roles(Role.SUPER_ADMIN)
  @SuperAdminPermissions('transactions.manage')
  confirm(@Param('id') id: string, @Req() req: any) {
    return this.transactionsService.confirmTransaction(id, req.user.sub);
  }
}
