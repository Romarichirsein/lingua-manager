import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CheckoutDto } from './dto/checkout.dto';
import { BillingService } from './billing.service';

@Controller('billing')
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Post('checkout')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SCHOOL_ADMIN, Role.SUPER_ADMIN)
  async checkout(@Req() req: any, @Body() dto: CheckoutDto) {
    return this.billingService.checkout(req.user, dto);
  }

  @Get('transactions/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(Role.SUPER_ADMIN, Role.SCHOOL_ADMIN, Role.SECRETARY)
  async getTransaction(@Param('id') id: string, @Req() req: any) {
    return this.billingService.findTransactionForUser(id, req.user);
  }

  @Post('webhooks/mtn')
  @HttpCode(200)
  async mtnWebhook(@Body() body: any, @Headers() headers: any) {
    const signature =
      headers['x-signature'] ||
      headers['x-webhook-signature'] ||
      headers['x-callback-signature'];
    return this.billingService.handleWebhook('mtn', body, signature);
  }

  @Post('webhooks/orange')
  @HttpCode(200)
  async orangeWebhook(@Body() body: any, @Headers() headers: any) {
    const signature =
      headers['x-signature'] ||
      headers['x-webhook-signature'] ||
      headers['x-callback-signature'];
    return this.billingService.handleWebhook('orange', body, signature);
  }
}
