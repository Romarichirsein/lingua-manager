import { Controller, Get, Res } from '@nestjs/common';
import type { Response } from 'express';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  private frontendBaseUrl() {
    return (
      process.env.FRONTEND_URL ||
      process.env.NEXT_PUBLIC_APP_URL ||
      'http://localhost:3000'
    ).replace(/\/+$/, '');
  }

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('login')
  redirectLogin(@Res() res: Response) {
    return res.redirect(302, `${this.frontendBaseUrl()}/login`);
  }

  @Get('forgot-password')
  redirectForgotPassword(@Res() res: Response) {
    return res.redirect(302, `${this.frontendBaseUrl()}/forgot-password`);
  }

  @Get('reset-password')
  redirectResetPassword(@Res() res: Response) {
    return res.redirect(302, `${this.frontendBaseUrl()}/reset-password`);
  }

  @Get('dashboard')
  redirectDashboard(@Res() res: Response) {
    return res.redirect(302, `${this.frontendBaseUrl()}/dashboard`);
  }

  @Get('suspended')
  redirectSuspended(@Res() res: Response) {
    return res.redirect(302, `${this.frontendBaseUrl()}/suspended`);
  }
}
