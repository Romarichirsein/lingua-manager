import { Module, Global } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { SettingsService } from './settings.service';
import { SettingsController } from './settings.controller';
import { BackupProcessor } from './backup.processor';
import { StorageModule } from '../storage/storage.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { MaintenanceModeService } from './maintenance-mode.service';
import { PublicSettingsController } from './public-settings.controller';

const bullmqEnabled =
  process.env.NODE_ENV !== 'test' && process.env.DISABLE_BULLMQ !== 'true';

@Global()
@Module({
  imports: [
    StorageModule,
    NotificationsModule,
    ...(bullmqEnabled
      ? [
          BullModule.registerQueue({
            name: 'backups',
          }),
        ]
      : []),
  ],
  providers: [
    SettingsService,
    MaintenanceModeService,
    ...(bullmqEnabled ? [BackupProcessor] : []),
  ],
  controllers: [SettingsController, PublicSettingsController],
  exports: [SettingsService, MaintenanceModeService],
})
export class SettingsModule {}
