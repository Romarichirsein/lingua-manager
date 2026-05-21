import { Global, Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { MailService } from './mail.service';
import { MailProcessor } from './mail.processor';

const bullmqEnabled =
  process.env.NODE_ENV !== 'test' && process.env.DISABLE_BULLMQ !== 'true';

@Global()
@Module({
  imports: [
    ...(bullmqEnabled
      ? [
          BullModule.registerQueue({
            name: 'emails',
          }),
        ]
      : []),
  ],
  providers: [MailService, ...(bullmqEnabled ? [MailProcessor] : [])],
  exports: [MailService],
})
export class MailModule {}
