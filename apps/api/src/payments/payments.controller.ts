import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import type { Response } from 'express';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { PaymentsService } from './payments.service';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { UpdatePaymentDto } from './dto/update-payment.dto';
import { CancelPaymentDto } from './dto/cancel-payment.dto';
import { RefundPaymentDto } from './dto/refund-payment.dto';

@Controller('payments')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post()
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY)
  create(@Body() createPaymentDto: CreatePaymentDto, @Req() req) {
    return this.paymentsService.create(
      createPaymentDto,
      req.user.schoolId,
      this.getActor(req),
    );
  }

  @Get()
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  findAll(
    @Req() req,
    @Query('studentId') studentId?: string,
    @Query('enrollmentId') enrollmentId?: string,
    @Query('status') status?: string,
    @Query('method') method?: string,
    @Query('type') type?: string,
    @Query('search') search?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.paymentsService.findAll(req.user.schoolId, {
      studentId,
      enrollmentId,
      status,
      method,
      type,
      search,
      startDate,
      endDate,
      page: page ? Number(page) : undefined,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('stats')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  getStats(
    @Req() req,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
  ) {
    return this.paymentsService.getStats(req.user.schoolId, {
      startDate,
      endDate,
    });
  }

  @Get('student/:studentId')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  findByStudent(@Param('studentId') studentId: string, @Req() req) {
    return this.paymentsService.findByStudent(studentId, req.user.schoolId);
  }

  @Get(':paymentId/receipt')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  async downloadReceipt(
    @Param('paymentId') paymentId: string,
    @Req() req,
    @Res() res: Response,
  ) {
    const receipt = await this.paymentsService.downloadReceipt(
      paymentId,
      req.user.schoolId,
    );
    res.setHeader('Content-Type', receipt.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename=\"${receipt.filename}\"`,
    );
    res.send(receipt.buffer);
  }

  @Get(':paymentId')
  @Roles(Role.SCHOOL_ADMIN, Role.SECRETARY, Role.READER)
  findOne(@Param('paymentId') paymentId: string, @Req() req) {
    return this.paymentsService.findOne(paymentId, req.user.schoolId);
  }

  @Put(':paymentId')
  @Roles(Role.SCHOOL_ADMIN)
  replace(
    @Param('paymentId') paymentId: string,
    @Body() updatePaymentDto: UpdatePaymentDto,
    @Req() req,
  ) {
    return this.paymentsService.update(
      paymentId,
      updatePaymentDto,
      req.user.schoolId,
      this.getActor(req),
    );
  }

  @Patch(':paymentId')
  @Roles(Role.SCHOOL_ADMIN)
  update(
    @Param('paymentId') paymentId: string,
    @Body() updatePaymentDto: UpdatePaymentDto,
    @Req() req,
  ) {
    return this.paymentsService.update(
      paymentId,
      updatePaymentDto,
      req.user.schoolId,
      this.getActor(req),
    );
  }

  @Post(':paymentId/refund')
  @Roles(Role.SCHOOL_ADMIN)
  refund(
    @Param('paymentId') paymentId: string,
    @Body() refundPaymentDto: RefundPaymentDto,
    @Req() req,
  ) {
    return this.paymentsService.refund(
      paymentId,
      refundPaymentDto,
      req.user.schoolId,
      this.getActor(req),
    );
  }

  @Delete(':paymentId')
  @Roles(Role.SCHOOL_ADMIN)
  cancel(
    @Param('paymentId') paymentId: string,
    @Body() cancelPaymentDto: CancelPaymentDto,
    @Req() req,
  ) {
    return this.paymentsService.cancel(
      paymentId,
      cancelPaymentDto,
      req.user.schoolId,
      this.getActor(req),
    );
  }

  private getActor(req) {
    return {
      userId: req.user.sub,
      userEmail: req.user.email,
      userRole: req.user.role,
    };
  }
}
