import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { MailService } from './mail.service';

@Processor('emails')
export class MailProcessor extends WorkerHost {
  private readonly logger = new Logger(MailProcessor.name);

  constructor(private readonly mail: MailService) {
    super();
  }

  async process(job: Job<any, any, string>): Promise<any> {
    switch (job.name) {
      case 'verification-email':
        return this.mail.sendVerificationEmail(job.data);
      case 'password-reset-email':
        return this.mail.sendPasswordResetEmail(job.data);
      case 'notification-email':
        return this.mail.sendNotificationEmail(job.data);
      case 'payment-reminder-email':
        return this.mail.sendPaymentReminderEmail(job.data);
      case 'payment-receipt-email':
        return this.mail.sendPaymentReceiptEmail({
          ...job.data,
          receiptBuffer: job.data?.receiptBuffer
            ? Buffer.from(job.data.receiptBuffer, 'base64')
            : undefined,
        });
      default:
        this.logger.warn(`Unknown mail job ignored: ${job.name}`);
        return null;
    }
  }
}
