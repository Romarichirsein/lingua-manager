import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { SubscriptionStatus } from '@prisma/client';
import { randomBytes } from 'crypto';
import * as bcrypt from 'bcrypt';
import * as QRCode from 'qrcode';
import * as speakeasy from 'speakeasy';
import { MailService } from '../common/mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { SubscriptionDomainService } from '../subscriptions/subscription-domain.service';
import {
  SUPER_ADMIN_FULL_ACCESS,
  SuperAdminPermissionEntry,
} from './super-admin-permissions';
import { AuthUser } from './types/auth-user.type';
import { LoginDto } from './dto/login.dto';

const SIGNUP_VERIFICATION_TTL_HOURS = 24;
const PASSWORD_RESET_TTL_HOURS = 1;
const DEFAULT_TRIAL_DAYS = 14;

type AuthRequestContext = {
  ip?: string;
  userAgent?: string;
};

type SignupVerificationRecord = {
  schoolId: string;
  userId: string;
  email: string;
  firstName: string;
  lastName: string;
  schoolName: string;
  expiresAt: string;
  createdAt: string;
};

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private configService: ConfigService,
    private readonly subscriptionDomain: SubscriptionDomainService,
    private readonly mailService: MailService,
  ) {}

  private getPasswordSaltRounds() {
    const configured = parseInt(process.env.BCRYPT_ROUNDS || '12', 10);
    if (Number.isFinite(configured) && configured >= 8 && configured <= 15) {
      return configured;
    }
    return 12;
  }

  async signup(data: {
    schoolName: string;
    city?: string;
    country?: string;
    firstName: string;
    lastName: string;
    email: string;
    phone?: string;
    password: string;
    acceptedTerms: boolean;
  }) {
    if (
      !data.schoolName ||
      !data.firstName ||
      !data.lastName ||
      !data.email ||
      !data.password
    ) {
      throw new BadRequestException('Champs requis manquants.');
    }

    if (!data.acceptedTerms) {
      throw new BadRequestException(
        "Vous devez accepter les conditions d'utilisation.",
      );
    }

    const normalizedEmail = data.email.trim().toLowerCase();
    const existingUser = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });

    if (existingUser) {
      throw new ConflictException('Cet email est deja utilise.');
    }

    const password = await bcrypt.hash(data.password, this.getPasswordSaltRounds());
    const trialEndsAt = new Date();
    trialEndsAt.setDate(trialEndsAt.getDate() + DEFAULT_TRIAL_DAYS);

    const created = await this.prisma.school.create({
      data: {
        name: data.schoolName.trim(),
        city: data.city?.trim() || null,
        country: data.country?.trim() || 'Cameroun',
        phone: data.phone?.trim() || null,
        contactEmail: normalizedEmail,
        subscriptionStatus: SubscriptionStatus.TRIAL,
        subscriptionStart: new Date(),
        subscriptionEnd: trialEndsAt,
        trialEndsAt,
        users: {
          create: {
            email: normalizedEmail,
            password,
            firstName: data.firstName.trim(),
            lastName: data.lastName.trim(),
            name: `${data.firstName.trim()} ${data.lastName.trim()}`.trim(),
            phone: data.phone?.trim() || null,
            role: 'SCHOOL_ADMIN',
            isActive: false,
            emailVerified: false,
            invitedAt: new Date(),
          },
        },
        settings: {
          create: {
            timezone: 'Africa/Douala',
            locale: 'fr',
            currency: 'FCFA',
            paymentMethods: ['CASH', 'TRANSFER', 'ORANGE_MONEY', 'MTN_MOMO'],
          },
        },
      },
      include: {
        users: {
          take: 1,
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    const createdUser = created.users[0];
    if (!createdUser) {
      throw new BadRequestException(
        "Impossible de finaliser l'administrateur de l'ecole.",
      );
    }

    try {
      await this.subscriptionDomain.ensureSubscriptionForSchool(created.id);
      await this.prisma.auditLog.create({
        data: {
          action: 'AUTH_SIGNUP_CREATED',
          entityType: 'School',
          entityId: created.id,
          schoolId: created.id,
          userId: createdUser.id,
          userEmail: normalizedEmail,
          userRole: 'SCHOOL_ADMIN',
          details: JSON.stringify({
            schoolName: created.name,
            phone: data.phone || null,
          }),
        },
      });
    } catch (error) {
      this.logger.warn(
        `Impossible d'ecrire l'audit signup pour ${normalizedEmail}: ${String(error)}`,
      );
    }

    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + SIGNUP_VERIFICATION_TTL_HOURS);

    await this.prisma.emailVerificationToken.create({
      data: {
        token,
        userId: createdUser.id,
        expiresAt,
      },
    });

    await this.setRegistryRecord<SignupVerificationRecord>(
      this.getSignupVerificationKey(token),
      {
        schoolId: created.id,
        userId: createdUser.id,
        email: normalizedEmail,
        firstName: createdUser.firstName || data.firstName.trim(),
        lastName: createdUser.lastName || data.lastName.trim(),
        schoolName: created.name,
        expiresAt: expiresAt.toISOString(),
        createdAt: new Date().toISOString(),
      },
      'Pending signup email verification',
    );

    const verificationUrl = `${this.getFrontendUrl()}/verify-email?token=${token}`;
    this.logger.log(
      `[AUTH] Signup verification link for ${normalizedEmail}: ${verificationUrl}`,
    );
    await this.mailService.queueVerificationEmail({
      to: normalizedEmail,
      firstName: createdUser.firstName || data.firstName.trim(),
      verificationUrl,
    });

    return {
      success: true,
      message:
        'Compte cree. Verifiez votre email pour activer votre espace ecole.',
      verificationUrl,
    };
  }

  async verifyEmail(token: string) {
    if (!token?.trim()) {
      throw new BadRequestException('Token de verification manquant.');
    }

    const normalizedToken = token.trim();
    let record = await this.getRegistryRecord<SignupVerificationRecord | null>(
      this.getSignupVerificationKey(normalizedToken),
      null,
    );
    const verificationToken = await this.prisma.emailVerificationToken.findUnique({
      where: { token: normalizedToken },
      include: { user: true },
    });

    if (verificationToken?.usedAt) {
      throw new UnauthorizedException('Lien invalide ou deja utilise.');
    }

    if (verificationToken && verificationToken.expiresAt.getTime() < Date.now()) {
      throw new UnauthorizedException('Lien de verification expire.');
    }

    if (!record && verificationToken?.userId) {
      const fallbackUser = await this.prisma.user.findUnique({
        where: { id: verificationToken.userId },
        include: { school: true },
      });

      if (fallbackUser?.schoolId && fallbackUser.school) {
        record = {
          schoolId: fallbackUser.schoolId,
          userId: fallbackUser.id,
          email: fallbackUser.email,
          firstName: fallbackUser.firstName || '',
          lastName: fallbackUser.lastName || '',
          schoolName: fallbackUser.school.name,
          expiresAt: verificationToken.expiresAt.toISOString(),
          createdAt: verificationToken.createdAt.toISOString(),
        };
      }
    }

    if (!record) {
      throw new UnauthorizedException('Lien invalide ou deja utilise.');
    }

    if (new Date(record.expiresAt).getTime() < Date.now()) {
      await this.deleteRegistryRecord(this.getSignupVerificationKey(normalizedToken));
      throw new UnauthorizedException('Lien de verification expire.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: record.userId },
      include: { school: true },
    });

    if (!user || !user.school || user.school.id !== record.schoolId) {
      await this.deleteRegistryRecord(this.getSignupVerificationKey(normalizedToken));
      throw new UnauthorizedException('Compte introuvable pour ce lien.');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        isActive: true,
        emailVerified: true,
        emailVerifiedAt: new Date(),
        lastLoginAt: new Date(),
      },
    });

    await this.prisma.school.update({
      where: { id: user.schoolId! },
      data: {
        lastActivityAt: new Date(),
        subscriptionStatus:
          user.school?.subscriptionStatus === SubscriptionStatus.SUSPENDED
            ? SubscriptionStatus.SUSPENDED
            : SubscriptionStatus.TRIAL,
      },
    });

    try {
      await this.prisma.auditLog.create({
        data: {
          action: 'AUTH_EMAIL_VERIFIED',
          entityType: 'User',
          entityId: user.id,
          schoolId: user.schoolId || undefined,
          userId: user.id,
          userEmail: user.email,
          userRole: user.role,
          details: JSON.stringify({
            schoolName: user.school?.name || null,
          }),
        },
      });
    } catch (error) {
      this.logSideEffectFailure('auditLog.create.emailVerified', error, {
        userId: user.id,
        schoolId: user.schoolId,
      });
    }

    const activatedUser = await this.prisma.user.findUnique({
      where: { id: user.id },
      include: { school: true },
    });

    await this.prisma.emailVerificationToken.updateMany({
      where: {
        token: normalizedToken,
        userId: user.id,
        usedAt: null,
      },
      data: {
        usedAt: new Date(),
      },
    });

    await this.deleteRegistryRecord(this.getSignupVerificationKey(normalizedToken));

    const authPayload = await this.login(activatedUser, true);
    return {
      ...authPayload,
      redirectTo: '/onboarding',
      message: 'Email verifie. Votre espace ecole est maintenant actif.',
    };
  }

  async validateUser(
    email: string,
    pass: string,
    context?: AuthRequestContext,
    totpToken?: string,
  ): Promise<any> {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: { school: true },
    });

    if (!user) {
      this.logAnonymousAuthEvent('AUTH_LOGIN_FAILED_UNKNOWN', normalizedEmail, context, {
        reason: 'USER_NOT_FOUND',
      });
      return null;
    }

    if (!user.isActive) {
      this.safeCreateLoginLog({
        userId: user.id,
        ip: context?.ip,
        userAgent: context?.userAgent,
        success: false,
      });
      this.logUserAuthEvent(user, 'AUTH_LOGIN_INACTIVE', context, {
        reason: 'USER_NOT_ACTIVE',
      });
      throw new UnauthorizedException(
        'Compte non active. Verifiez votre email ou contactez le support.',
      );
    }

    if (
      user.school &&
      (user.school.subscriptionStatus === SubscriptionStatus.SUSPENDED ||
        user.school.subscriptionStatus === SubscriptionStatus.DELETED)
    ) {
      this.safeCreateLoginLog({
        userId: user.id,
        ip: context?.ip,
        userAgent: context?.userAgent,
        success: false,
      });
      this.logUserAuthEvent(user, 'AUTH_LOGIN_SCHOOL_BLOCKED', context, {
        reason: 'SCHOOL_BLOCKED',
        subscriptionStatus: user.school.subscriptionStatus,
      });
      throw new UnauthorizedException(
        "L'acces a cette ecole est suspendu. Contactez le support.",
      );
    }

    if (user.lockUntil && user.lockUntil > new Date()) {
      this.safeCreateLoginLog({
        userId: user.id,
        ip: context?.ip,
        userAgent: context?.userAgent,
        success: false,
      });
      this.logUserAuthEvent(user, 'AUTH_LOGIN_LOCKED', context, {
        reason: 'ACCOUNT_LOCKED',
        lockUntil: user.lockUntil,
      });
      throw new UnauthorizedException('Compte bloque temporairement. Reessayez plus tard.');
    }

    const previousSuccessfulLogin = await this.safeFindPreviousSuccessfulLogin(user.id);
    const isMatch = user.password ? await bcrypt.compare(pass, user.password) : false;

    if (isMatch) {
      if (user.twoFactorEnabled) {
        if (!totpToken?.trim()) {
          throw new UnauthorizedException('Code 2FA requis.');
        }

        const isValid2FA = speakeasy.totp.verify({
          secret: user.twoFactorSecret || '',
          encoding: 'base32',
          token: totpToken.trim(),
          window: 1,
        });

        if (!isValid2FA) {
          throw new UnauthorizedException('Code 2FA invalide.');
        }
      }

      await this.prisma.user.update({
        where: { email: normalizedEmail },
        data: { loginAttempts: 0, lockUntil: null, lastLoginAt: new Date() },
      });

      this.safeCreateLoginLog({
        userId: user.id,
        ip: context?.ip,
        userAgent: context?.userAgent,
        success: true,
      });

      this.logUserAuthEvent(user, 'AUTH_LOGIN_SUCCESS', context);

      if (
        previousSuccessfulLogin &&
        ((context?.ip && previousSuccessfulLogin.ip !== context.ip) ||
          (context?.userAgent && previousSuccessfulLogin.userAgent !== context.userAgent))
      ) {
        await this.safeCreateNotification({
          userId: user.id,
          title: 'Nouvelle connexion detectee',
          message:
            "Une nouvelle connexion a ete detectee sur votre compte. Si ce n'etait pas vous, changez votre mot de passe.",
          type: 'WARNING',
        });
      }

      const { password, ...result } = user;
      return result;
    }

    const attempts = user.loginAttempts + 1;
    let lockUntil: Date | null = null;

    if (attempts >= 10) {
      lockUntil = new Date(Date.now() + 24 * 60 * 60 * 1000);
    } else if (attempts >= 5) {
      lockUntil = new Date(Date.now() + 60 * 60 * 1000);
    }

    await this.prisma.user.update({
      where: { email: normalizedEmail },
      data: { loginAttempts: attempts, lockUntil },
    });

    await this.safeCreateLoginLog({
      userId: user.id,
      ip: context?.ip,
      userAgent: context?.userAgent,
      success: false,
    });

    await this.logUserAuthEvent(
      user,
      attempts >= 10
        ? 'AUTH_LOGIN_BRUTE_FORCE'
        : attempts >= 5
          ? 'AUTH_LOGIN_LOCKED'
          : 'AUTH_LOGIN_FAILED',
      context,
      {
        attempts,
        captchaRequired: attempts >= 4,
        lockUntil,
        reason: 'INVALID_PASSWORD',
      },
    );

    if (attempts >= 5) {
      await this.safeCreateNotification({
        userId: user.id,
        title: 'Activite suspecte detectee',
        message:
          'Plusieurs tentatives de connexion echouees ont ete detectees. Verifiez votre mot de passe ou reinitialisez-le.',
        type: 'WARNING',
      });
    }

    return null;
  }

  async loginWithPassword(body: LoginDto, context?: AuthRequestContext) {
    const user = await this.validateUser(
      body.email,
      body.password,
      context,
      body.totpToken,
    );

    if (!user) {
      throw new UnauthorizedException('Identifiants invalides ou compte bloque.');
    }

    return this.login(user, body.rememberMe === true);
  }

  async forgotPassword(email: string) {
    const normalizedEmail = String(email || '').trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email: normalizedEmail } });

    if (!user) {
      await this.logAnonymousAuthEvent(
        'AUTH_PASSWORD_RESET_REQUESTED_UNKNOWN',
        normalizedEmail,
        undefined,
        { reason: 'USER_NOT_FOUND' },
      );
      return {
        message:
          'Si cet email existe, un lien de reinitialisation a ete envoye.',
      };
    }

    const token = randomBytes(24).toString('hex');
    const expires = new Date();
    expires.setHours(expires.getHours() + PASSWORD_RESET_TTL_HOURS);

    await this.prisma.$transaction([
      this.prisma.passwordResetToken.deleteMany({
        where: {
          userId: user.id,
          usedAt: null,
        },
      }),
      this.prisma.passwordResetToken.create({
        data: {
          token,
          userId: user.id,
          expiresAt: expires,
        },
      }),
      this.prisma.user.update({
        where: { email: normalizedEmail },
        data: { resetToken: token, resetTokenExpires: expires },
      }),
    ]);

    await this.logUserAuthEvent(user, 'AUTH_PASSWORD_RESET_REQUESTED');

    console.log(`[AUTH] Reset token for ${normalizedEmail}: ${token}`);
    await this.mailService.queuePasswordResetEmail({
      to: normalizedEmail,
      firstName: user.firstName || user.name || null,
      resetUrl: `${this.getFrontendUrl()}/reset-password?token=${token}`,
    });

    return {
      message: 'Si cet email existe, un lien de reinitialisation a ete envoye.',
    };
  }

  async resetPassword(token: string, newPass: string) {
    const normalizedToken = String(token || '').trim();
    const tokenRecord = await this.prisma.passwordResetToken.findUnique({
      where: { token: normalizedToken },
      include: { user: true },
    });

    const legacyUser =
      tokenRecord?.user ||
      (await this.prisma.user.findFirst({
        where: {
          resetToken: normalizedToken,
          resetTokenExpires: { gte: new Date() },
        },
      }));

    if (!legacyUser) {
      throw new UnauthorizedException('Token invalide ou expire.');
    }

    if (tokenRecord?.usedAt) {
      throw new UnauthorizedException('Token invalide ou expire.');
    }

    if (tokenRecord && tokenRecord.expiresAt < new Date()) {
      throw new UnauthorizedException('Token invalide ou expire.');
    }

    const hashedPassword = await bcrypt.hash(newPass, this.getPasswordSaltRounds());
    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: legacyUser.id },
        data: {
          password: hashedPassword,
          resetToken: null,
          resetTokenExpires: null,
          loginAttempts: 0,
          lockUntil: null,
        },
      }),
      this.prisma.refreshToken.deleteMany({
        where: { userId: legacyUser.id },
      }),
      ...(tokenRecord
        ? [
            this.prisma.passwordResetToken.update({
              where: { id: tokenRecord.id },
              data: { usedAt: new Date() },
            }),
          ]
        : []),
    ]);

    await this.logUserAuthEvent(legacyUser, 'AUTH_PASSWORD_RESET_COMPLETED');

    return { message: 'Mot de passe modifie avec succes.' };
  }

  async login(user: any, rememberMe = false) {
    const permissions =
      user.role === 'SUPER_ADMIN'
        ? await this.resolveSuperAdminPermissions(user.id)
        : [];
    const payload = {
      email: user.email,
      sub: user.id,
      role: user.role,
      schoolId: user.schoolId,
    };
    const expiresIn = (rememberMe
      ? '30d'
      : this.configService.get<string>('JWT_EXPIRES_IN') ||
        this.configService.get<string>('JWT_EXPIRATION') ||
        '1d') as any;
    const access_token = this.jwtService.sign(payload, { expiresIn });
    const refresh_token = await this.createRefreshToken(user.id, rememberMe);
    return {
      access_token,
      refresh_token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        firstName: user.firstName || null,
        lastName: user.lastName || null,
        phone: user.phone || null,
        role: user.role,
        schoolId: user.schoolId ?? user.school?.id ?? null,
        schoolName: user.school?.name ?? null,
        school: user.school,
        permissions,
        emailVerified: user.emailVerified ?? false,
        twoFactorEnabled: user.twoFactorEnabled ?? false,
      },
    };
  }

  async refresh(refreshToken: string) {
    const normalizedToken = String(refreshToken || '').trim();
    if (!normalizedToken) {
      throw new BadRequestException('Refresh token manquant.');
    }

    const record = await this.prisma.refreshToken.findUnique({
      where: { token: normalizedToken },
      include: {
        user: {
          include: { school: true },
        },
      },
    });

    if (!record || record.expiresAt < new Date()) {
      throw new UnauthorizedException('Refresh token invalide ou expire.');
    }

    try {
      this.jwtService.verify(normalizedToken, {
        secret: this.getRefreshTokenSecret(),
      });
    } catch {
      await this.prisma.refreshToken.deleteMany({
        where: { token: normalizedToken },
      });
      throw new UnauthorizedException('Refresh token invalide ou expire.');
    }

    if (!record.user.isActive) {
      throw new UnauthorizedException('Compte inactif.');
    }

    return this.login(record.user, true);
  }

  async logout(user: AuthUser, refreshToken?: string) {
    const normalizedToken = String(refreshToken || '').trim();
    if (normalizedToken) {
      await this.prisma.refreshToken.deleteMany({
        where: {
          token: normalizedToken,
          userId: user.sub,
        },
      });
    } else {
      await this.prisma.refreshToken.deleteMany({
        where: {
          userId: user.sub,
        },
      });
    }

    return { message: 'Deconnexion reussie.' };
  }

  async resendVerification(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { school: true },
    });

    if (!user) {
      throw new UnauthorizedException('Utilisateur introuvable.');
    }

    if (user.emailVerified) {
      return {
        message: 'Email deja verifie.',
      };
    }

    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + SIGNUP_VERIFICATION_TTL_HOURS);

    await this.prisma.$transaction([
      this.prisma.emailVerificationToken.deleteMany({
        where: {
          userId: user.id,
          usedAt: null,
        },
      }),
      this.prisma.emailVerificationToken.create({
        data: {
          token,
          userId: user.id,
          expiresAt,
        },
      }),
    ]);

    await this.setRegistryRecord<SignupVerificationRecord>(
      this.getSignupVerificationKey(token),
      {
        schoolId: user.schoolId || user.school?.id || '',
        userId: user.id,
        email: user.email,
        firstName: user.firstName || '',
        lastName: user.lastName || '',
        schoolName: user.school?.name || '',
        expiresAt: expiresAt.toISOString(),
        createdAt: new Date().toISOString(),
      },
      'Pending signup email verification',
    );

    const verificationUrl = `${this.getFrontendUrl()}/verify-email?token=${token}`;
    this.logger.log(
      `[AUTH] Resent signup verification link for ${user.email}: ${verificationUrl}`,
    );
    await this.mailService.queueVerificationEmail({
      to: user.email,
      firstName: user.firstName || user.name || null,
      verificationUrl,
    });

    return {
      message: 'Email de verification renvoye.',
      verificationUrl,
    };
  }

  async getCurrentUser(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        school: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException('Utilisateur introuvable.');
    }

    const permissions =
      user.role === 'SUPER_ADMIN'
        ? await this.resolveSuperAdminPermissions(user.id)
        : [];

    return {
      id: user.id,
      email: user.email,
      name: user.name,
      firstName: user.firstName || null,
      lastName: user.lastName || null,
      phone: user.phone || null,
      role: user.role,
      schoolId: user.schoolId ?? user.school?.id ?? null,
      schoolName: user.school?.name ?? null,
      school: user.school,
      permissions,
      emailVerified: user.emailVerified,
      twoFactorEnabled: user.twoFactorEnabled,
      lastLoginAt: user.lastLoginAt,
      isActive: user.isActive,
    };
  }

  async enable2FA(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user) {
      throw new UnauthorizedException('Utilisateur introuvable.');
    }

    const secret = speakeasy.generateSecret({
      name: `LinguaManager (${user.email})`,
      issuer: 'LinguaManager',
      length: 32,
    });

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        twoFactorSecret: secret.base32,
        twoFactorEnabled: false,
      },
    });

    const qrCodeDataUrl = await QRCode.toDataURL(secret.otpauth_url || secret.ascii);

    return {
      secret: secret.base32,
      qrCodeDataUrl,
      manualEntryKey: secret.base32,
      message: 'Scannez le QR code puis confirmez avec votre code 2FA.',
    };
  }

  async verify2FA(userId: string, token: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user?.twoFactorSecret) {
      throw new BadRequestException('2FA non configure.');
    }

    const valid = speakeasy.totp.verify({
      secret: user.twoFactorSecret,
      encoding: 'base32',
      token: String(token || '').trim(),
      window: 1,
    });

    if (!valid) {
      return {
        success: false,
        message: 'Code 2FA invalide.',
      };
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        twoFactorEnabled: true,
      },
    });

    return {
      success: true,
      message: '2FA active avec succes.',
    };
  }

  async disable2FA(userId: string, password: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });

    if (!user?.password) {
      throw new UnauthorizedException('Utilisateur introuvable.');
    }

    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      throw new UnauthorizedException('Mot de passe invalide.');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        twoFactorEnabled: false,
        twoFactorSecret: null,
      },
    });

    return {
      message: '2FA desactive avec succes.',
    };
  }

  async generateImpersonationToken(adminUser: any, targetUser: any) {
    const payload = {
      email: targetUser.email,
      sub: targetUser.id,
      role: targetUser.role,
      schoolId: targetUser.schoolId,
      isImpersonating: true,
      impersonatorId: adminUser.id,
      impersonatorEmail: adminUser.email,
    };

    return {
      access_token: this.jwtService.sign(payload, { expiresIn: '2h' }),
      user: {
        id: targetUser.id,
        email: targetUser.email,
        name: targetUser.name,
        role: targetUser.role,
        schoolId: targetUser.schoolId ?? null,
        isImpersonating: true,
      },
    };
  }

  private async safeFindPreviousSuccessfulLogin(userId: string) {
    try {
      return await this.prisma.loginLog.findFirst({
        where: {
          userId,
          success: true,
        },
        orderBy: { createdAt: 'desc' },
      });
    } catch (error) {
      this.logSideEffectFailure('loginLog.findFirst', error, { userId });
      return null;
    }
  }

  private async safeCreateLoginLog(data: {
    userId: string;
    ip?: string;
    userAgent?: string;
    success: boolean;
  }) {
    try {
      await this.prisma.loginLog.create({ data });
    } catch (error) {
      this.logSideEffectFailure('loginLog.create', error, {
        userId: data.userId,
        success: data.success,
      });
    }
  }

  private async safeCreateNotification(data: {
    userId: string;
    title: string;
    message: string;
    type: string;
  }) {
    try {
      await this.prisma.notification.create({ data });
    } catch (error) {
      this.logSideEffectFailure('notification.create', error, {
        userId: data.userId,
        title: data.title,
      });
    }
  }

  private logSideEffectFailure(
    action: string,
    error: unknown,
    metadata?: Record<string, unknown>,
  ) {
    const message = error instanceof Error ? error.message : String(error);
    this.logger.warn(
      `Auth side effect failed: ${action} - ${message}${
        metadata ? ` - ${JSON.stringify(metadata)}` : ''
      }`,
    );
  }

  private async logAnonymousAuthEvent(
    action: string,
    email: string,
    context?: AuthRequestContext,
    details?: Record<string, unknown>,
  ) {
    try {
      await this.prisma.auditLog.create({
        data: {
          action,
          entityType: 'Auth',
          userId: 'ANON',
          userEmail: email || 'unknown@anonymous.local',
          actorType: 'SYSTEM',
          ip: context?.ip,
          userAgent: context?.userAgent,
          details: details ? JSON.stringify(details) : null,
        },
      });
    } catch (error) {
      this.logSideEffectFailure('auditLog.create.anonymous', error, {
        action,
        email,
      });
    }
  }

  private async logUserAuthEvent(
    user: {
      id: string;
      email: string;
      schoolId?: string | null;
    },
    action: string,
    context?: AuthRequestContext,
    details?: Record<string, unknown>,
  ) {
    try {
      await this.prisma.auditLog.create({
        data: {
          action,
          entityType: 'Auth',
          entityId: user.id,
          userId: user.id,
          userEmail: user.email,
          schoolId: user.schoolId || undefined,
          actorType: 'SYSTEM',
          ip: context?.ip,
          userAgent: context?.userAgent,
          details: details ? JSON.stringify(details) : null,
        },
      });
    } catch (error) {
      this.logSideEffectFailure('auditLog.create.user', error, {
        action,
        userId: user.id,
      });
    }
  }

  private getFrontendUrl() {
    return (
      this.configService.get<string>('FRONTEND_URL') ||
      process.env.NEXT_PUBLIC_APP_URL ||
      'http://localhost:3000'
    );
  }

  private getSignupVerificationKey(token: string) {
    return `auth:signup:verify:${token}`;
  }

  private async getRegistryRecord<T>(key: string, fallback: T): Promise<T> {
    const record = await this.prisma.findPlatformSetting(key);
    if (!record?.value) {
      return fallback;
    }

    try {
      return JSON.parse(record.value) as T;
    } catch {
      return fallback;
    }
  }

  private async setRegistryRecord<T>(
    key: string,
    value: T,
    description?: string,
  ) {
    await this.prisma.upsertPlatformSetting(
      key,
      JSON.stringify(value),
      description,
    );
  }

  private async deleteRegistryRecord(key: string) {
    await this.prisma.deletePlatformSetting(key);
  }

  private async resolveSuperAdminPermissions(userId: string) {
    const registry =
      await this.getRegistryRecord<Record<string, SuperAdminPermissionEntry>>(
        'super_admin_permissions_registry',
        {},
      );
    const entry = registry[userId];

    if (!entry?.permissions?.length) {
      return [SUPER_ADMIN_FULL_ACCESS];
    }

    return entry.permissions;
  }

  private async createRefreshToken(userId: string, rememberMe = false) {
    const expiresIn = rememberMe
      ? this.configService.get<string>('REFRESH_TOKEN_EXPIRES_IN') ||
        this.configService.get<string>('JWT_REFRESH_EXPIRATION') ||
        '30d'
      : this.configService.get<string>('REFRESH_TOKEN_EXPIRES_IN') ||
        this.configService.get<string>('JWT_REFRESH_EXPIRATION') ||
        '7d';
    const token = this.jwtService.sign(
      { sub: userId, type: 'refresh' },
      {
        secret: this.getRefreshTokenSecret(),
        expiresIn: expiresIn as any,
      },
    );
    const expiresAt = this.getFutureDateFromDuration(expiresIn);

    await this.prisma.refreshToken.create({
      data: {
        userId,
        token,
        expiresAt,
      },
    });

    return token;
  }

  private getRefreshTokenSecret() {
    return (
      this.configService.get<string>('REFRESH_TOKEN_SECRET') ||
      this.configService.get<string>('JWT_REFRESH_SECRET') ||
      this.configService.get<string>('JWT_SECRET') ||
      'linguamanager-refresh-secret'
    );
  }

  private getFutureDateFromDuration(duration: string) {
    const now = new Date();
    const match = /^(\d+)([dhm])$/i.exec(String(duration || '').trim());
    if (!match) {
      now.setDate(now.getDate() + 30);
      return now;
    }

    const value = parseInt(match[1], 10);
    const unit = match[2].toLowerCase();
    if (unit === 'd') {
      now.setDate(now.getDate() + value);
      return now;
    }
    if (unit === 'h') {
      now.setHours(now.getHours() + value);
      return now;
    }
    now.setMinutes(now.getMinutes() + value);
    return now;
  }
}
