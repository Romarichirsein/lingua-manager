import { Controller, Get } from '@nestjs/common';
import { MaintenanceModeService } from './maintenance-mode.service';

@Controller('settings/maintenance')
export class PublicSettingsController {
  constructor(
    private readonly maintenanceModeService: MaintenanceModeService,
  ) {}

  @Get('public-status')
  async getPublicMaintenanceStatus() {
    return this.maintenanceModeService.getPublicStatus();
  }
}
