import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { authThrottleTracker, userThrottleTracker } from '../common/security/throttle.utils';
import { SignupDto } from './dto/signup.dto';
import { LoginDto } from './dto/login.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { JwtAuthGuard } from './guards/jwt-auth.guard';
import { Verify2FADto } from './dto/verify-2fa.dto';
import { Disable2FADto } from './dto/disable-2fa.dto';

@Controller('auth')
export class AuthController {
  constructor(private authService: AuthService) {}

  @Post('register')
  async register(@Body() body: SignupDto) {
    return this.authService.signup(body);
  }

  @Post('signup')
  async signup(@Body() body: SignupDto) {
    return this.authService.signup(body);
  }

  @Get('verify-email/:token')
  async verifyEmailByParam(@Param('token') token: string) {
    return this.authService.verifyEmail(token);
  }

  @Get('verify-email')
  async verifyEmail(@Query('token') token: string) {
    return this.authService.verifyEmail(token);
  }

  @Post('login')
  @Throttle({
    default: {
      limit: 5,
      ttl: 15 * 60 * 1000,
      blockDuration: 60 * 60 * 1000,
      getTracker: authThrottleTracker,
      },
  })
  async login(@Body() body: LoginDto, @Req() req: any) {
    return this.authService.loginWithPassword(body, {
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  @Post('refresh')
  async refresh(@Body() body: RefreshTokenDto) {
    return this.authService.refresh(body.refreshToken);
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  async logout(@Body() body: Partial<RefreshTokenDto>, @Req() req: any) {
    return this.authService.logout(req.user, body.refreshToken);
  }

  @Post('forgot-password')
  @Throttle({
    default: {
      limit: 5,
      ttl: 15 * 60 * 1000,
      blockDuration: 30 * 60 * 1000,
      getTracker: authThrottleTracker,
    },
  })
  async forgotPassword(@Body() body: ForgotPasswordDto) {
    return this.authService.forgotPassword(body.email);
  }

  @Post('reset-password')
  @Throttle({
    default: {
      limit: 10,
      ttl: 15 * 60 * 1000,
      blockDuration: 30 * 60 * 1000,
      getTracker: userThrottleTracker,
    },
  })
  async resetPassword(@Body() body: ResetPasswordDto) {
    return this.authService.resetPassword(body.token, body.password);
  }

  @Post('resend-verification')
  @UseGuards(JwtAuthGuard)
  async resendVerification(@Req() req: any) {
    return this.authService.resendVerification(req.user.sub || req.user.id);
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async me(@Req() req: any) {
    return this.authService.getCurrentUser(req.user.sub || req.user.id);
  }

  @Post('2fa/enable')
  @UseGuards(JwtAuthGuard)
  async enable2fa(@Req() req: any) {
    return this.authService.enable2FA(req.user.sub || req.user.id);
  }

  @Post('2fa/verify')
  @UseGuards(JwtAuthGuard)
  async verify2fa(@Req() req: any, @Body() body: Verify2FADto) {
    const result = await this.authService.verify2FA(
      req.user.sub || req.user.id,
      body.token,
    );

    if (!result.success) {
      throw new UnauthorizedException(result.message);
    }

    return result;
  }

  @Post('2fa/disable')
  @UseGuards(JwtAuthGuard)
  async disable2fa(@Req() req: any, @Body() body: Disable2FADto) {
    return this.authService.disable2FA(req.user.sub || req.user.id, body.password);
  }
}
