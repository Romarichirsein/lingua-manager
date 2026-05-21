import { Global, Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { SubscriptionDomainService } from './subscription-domain.service';

@Global()
@Module({
  imports: [PrismaModule],
  providers: [SubscriptionDomainService],
  exports: [SubscriptionDomainService],
})
export class SubscriptionDomainModule {}
