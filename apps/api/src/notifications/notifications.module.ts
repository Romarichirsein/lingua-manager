import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { SchoolsModule } from '../schools/schools.module';
import { NotificationsController } from './notifications.controller';
import { GlobalNotificationProcessor } from './global-notification.processor';
import { NotificationsService } from './notifications.service';

const bullmqEnabled =
  process.env.NODE_ENV !== 'test' && process.env.DISABLE_BULLMQ !== 'true';

@Module({
  imports: [
    SchoolsModule,
    ...(bullmqEnabled
      ? [
          BullModule.registerQueue({
            name: 'global-notifications',
          }),
        ]
      : []),
  ],
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    ...(bullmqEnabled ? [GlobalNotificationProcessor] : []),
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
