import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { SchoolsModule } from '../schools/schools.module';
import { StorageModule } from '../storage/storage.module';
import { PaymentsController } from './payments.controller';
import { PaymentDocumentsService } from './payment-documents.service';
import { PaymentReceiptsService } from './payment-receipts.service';
import { PaymentsService } from './payments.service';

@Module({
  imports: [PrismaModule, SchoolsModule, StorageModule],
  controllers: [PaymentsController],
  providers: [PaymentsService, PaymentReceiptsService, PaymentDocumentsService],
  exports: [PaymentsService, PaymentReceiptsService, PaymentDocumentsService],
})
export class PaymentsModule {}
