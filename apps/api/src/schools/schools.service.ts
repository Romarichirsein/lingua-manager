import {
  Optional,
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SubscriptionStatus, Role } from '@prisma/client';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { AuthService } from '../auth/auth.service';
import { SchoolRegistryService } from './school-registry.service';
import * as fs from 'fs/promises';
import * as path from 'path';
import { SubscriptionDomainService } from '../subscriptions/subscription-domain.service';

const SCHOOL_ADMIN_PERMISSIONS = [
  'dashboard.view',
  'students.view',
  'students.create',
  'students.update',
  'students.delete',
  'courses.view',
  'courses.create',
  'courses.update',
  'courses.delete',
  'enrollments.view',
  'enrollments.create',
  'enrollments.update',
  'enrollments.delete',
  'payments.view',
  'payments.create',
  'payments.update',
  'payments.delete',
  'teachers.view',
  'teachers.create',
  'teachers.update',
  'teachers.delete',
  'documents.view',
  'documents.generate',
  'documents.send',
  'reports.view',
  'reports.export',
  'settings.view',
  'settings.manage_users',
];

const SECRETARY_DEFAULT_PERMISSIONS = [
  'dashboard.view',
  'students.view',
  'students.create',
  'students.update',
  'courses.view',
  'courses.create',
  'courses.update',
  'enrollments.view',
  'enrollments.create',
  'enrollments.update',
  'payments.view',
  'payments.create',
  'teachers.view',
  'documents.view',
  'documents.generate',
  'reports.view',
];

type OnboardingRegistryState = {
  dismissed: string[];
  manuallyCompleted: string[];
  updatedAt?: string;
};

type OnboardingStep = {
  id: string;
  title: string;
  description: string;
  href: string;
  completed: boolean;
  dismissed: boolean;
};

type SchoolLanguageSetting = {
  id: string;
  name: string;
  levels: string[];
  active: boolean;
};

type SchoolTariffSetting = {
  language: string;
  level: string;
  price: number;
  durationMonths: number;
  active: boolean;
};

type SchoolPaymentSetting = {
  paymentPlans: string[];
  acceptedMethods: string[];
  graceDays: number;
  penalties: {
    enabled: boolean;
    amountPerDay: number;
    maxAmount: number;
  };
};

type SchoolDocumentSetting = {
  signatoryName: string;
  signatoryTitle: string;
  signatureUrl: string;
  sealUrl: string;
  issuePlace: string;
  templateStyle: 'modern' | 'classic' | 'minimal';
  includeLogo: boolean;
  includeSignature: boolean;
  includeSeal: boolean;
  footerText: string;
};

type SchoolIntegrationSetting = {
  whatsappEnabled: boolean;
  smsEnabled: boolean;
  customEmailSender: string;
  onlinePaymentEnabled: boolean;
  publicApiEnabled: boolean;
  webhooksEnabled: boolean;
};

type SchoolConfiguration = {
  onboardingCompleted: boolean;
  languages: SchoolLanguageSetting[];
  tariffs: SchoolTariffSetting[];
  payment: SchoolPaymentSetting;
  documents: SchoolDocumentSetting;
  integrations: SchoolIntegrationSetting;
  updatedAt?: string;
};

const DEFAULT_LANGUAGE_LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
const DEFAULT_LANGUAGE_CATALOG: SchoolLanguageSetting[] = [
  { id: 'ALLEMAND', name: 'Allemand', levels: DEFAULT_LANGUAGE_LEVELS, active: true },
  { id: 'ANGLAIS', name: 'Anglais', levels: DEFAULT_LANGUAGE_LEVELS.slice(0, 4), active: true },
  { id: 'ESPAGNOL', name: 'Espagnol', levels: DEFAULT_LANGUAGE_LEVELS.slice(0, 5), active: true },
  { id: 'FRANCAIS', name: 'Francais', levels: DEFAULT_LANGUAGE_LEVELS.slice(0, 4), active: false },
];

const DEFAULT_LEVEL_PRICES: Record<string, number> = {
  A1: 65000,
  A2: 70000,
  B1: 75000,
  B2: 80000,
  C1: 85000,
  C2: 90000,
};

const ONBOARDING_STEP_IDS = [
  'school_profile',
  'branding',
  'team',
  'teacher',
  'student',
  'enrollment',
  'payment',
  'document',
];

type SchoolRoleInput =
  | Role
  | 'OWNER'
  | 'ADMIN'
  | 'MANAGER'
  | 'VIEWER';

@Injectable()
export class SchoolsService {
  constructor(
    private prisma: PrismaService,
    private authService: AuthService,
    private readonly subscriptionDomain: SubscriptionDomainService,
    private readonly registry: SchoolRegistryService,
    @Optional()
    @InjectQueue('impersonation')
    private impersonationQueue?: Queue,
  ) { }

  async findAll(filters?: {
    status?: string;
    planId?: string;
    country?: string;
    search?: string;
    page?: number;
    limit?: number;
  }) {
    const {
      status,
      planId,
      country,
      search,
      page = 1,
      limit = 20,
    } = filters || {};
    const skip = (page - 1) * limit;

    const where: any = { isDeleted: false };

    if (status) where.subscriptionStatus = status;
    if (planId) where.planId = planId;
    if (country) where.country = { contains: country, mode: 'insensitive' };
    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { city: { contains: search, mode: 'insensitive' } },
        { contactEmail: { contains: search, mode: 'insensitive' } },
        {
          users: { some: { email: { contains: search, mode: 'insensitive' } } },
        },
      ];
    }

    const [schools, total] = await Promise.all([
      this.prisma.school.findMany({
        where,
        skip,
        take: limit,
        include: {
          plan: true,
          _count: { select: { users: true, students: true } },
          transactions: {
            where: { status: 'SUCCESS' },
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: {
              id: true,
              amount: true,
              method: true,
              reference: true,
              createdAt: true,
            },
          },
          users: {
            where: { role: 'SCHOOL_ADMIN' },
            select: {
              email: true,
              name: true,
              firstName: true,
              lastName: true,
            },
            take: 1,
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.school.count({ where }),
    ]);

    const now = new Date();
    const enrichedSchools = schools.map((school) => {
      const daysRemaining = school.subscriptionEnd
        ? Math.ceil(
            (school.subscriptionEnd.getTime() - now.getTime()) /
              (1000 * 60 * 60 * 24),
          )
        : null;

      return {
        ...school,
        daysRemaining,
        isDueSoon:
          daysRemaining !== null && daysRemaining >= 0 && daysRemaining <= 7,
        lastSuccessfulPayment: school.transactions[0] || null,
      };
    });

    return {
      schools: enrichedSchools,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOne(id: string) {
    const school = await this.prisma.school.findUnique({
      where: { id },
      include: {
        plan: true,
        _count: { select: { users: true, students: true } },
        users: {
          where: { isActive: true },
          select: {
            id: true,
            email: true,
            name: true,
            firstName: true,
            lastName: true,
            role: true,
            isActive: true,
            lastLoginAt: true,
            createdAt: true,
          },
        },
        renewalRequests: {
          include: { plan: true },
          orderBy: { requestedAt: 'desc' },
          take: 10,
        },
        auditLogs: {
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
      },
    });
    if (!school) throw new NotFoundException('School not found');
    return this.attachUserPermissions(school);
  }

  async getOverviewStats(id: string) {
    const school = await this.prisma.school.findUnique({
      where: { id },
      include: {
        _count: { select: { students: true } },
      },
    });

    if (!school) throw new NotFoundException('School not found');

    const totalStudents = school._count.students;

    const activeStudents = await this.prisma.student.count({
      where: { schoolId: id, status: 'ACTIVE' },
    });

    const now = new Date();
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);

    const payments = await this.prisma.payment.aggregate({
      where: {
        student: { schoolId: id },
        status: 'COMPLETED',
        date: { gte: firstDay },
      },
      _sum: { amount: true },
    });

    const totalUsers = await this.prisma.user.count({
      where: { schoolId: id, isActive: true },
    });

    return {
      totalStudents,
      activeStudents,
      paymentsThisMonth: payments._sum.amount || 0,
      totalUsers,
    };
  }

  async create(dto: {
    // School info
    name: string;
    country?: string;
    city?: string;
    address?: string;
    phone?: string;
    contactEmail?: string;
    website?: string;
    timezone?: string;
    currency?: string;
    // Admin info
    adminFirstName: string;
    adminLastName: string;
    adminEmail: string;
    // Subscription
    planId?: string;
    startTrial?: boolean;
    notes?: string;
  }) {
    const trialDays = 14;
    const trialEnd = new Date();
    trialEnd.setDate(trialEnd.getDate() + trialDays);

    const school = await this.prisma.school.create({
      data: {
        name: dto.name,
        country: dto.country || 'Cameroun',
        city: dto.city,
        address: dto.address,
        phone: dto.phone,
        contactEmail: dto.contactEmail,
        website: dto.website,
        timezone: dto.timezone || 'Africa/Douala',
        currency: dto.currency || 'FCFA',
        planId: dto.planId,
        subscriptionStatus:
          dto.startTrial !== false
            ? SubscriptionStatus.TRIAL
            : SubscriptionStatus.ACTIVE,
        subscriptionStart: new Date(),
        subscriptionEnd: dto.startTrial !== false ? trialEnd : undefined,
        users: {
          create: {
            email: dto.adminEmail,
            firstName: dto.adminFirstName,
            lastName: dto.adminLastName,
            name: `${dto.adminFirstName} ${dto.adminLastName}`,
            role: 'SCHOOL_ADMIN',
            isActive: true,
            invitedAt: new Date(),
          },
        },
        settings: {
          create: {
            timezone: dto.timezone || 'Africa/Douala',
            locale: 'fr',
            currency: dto.currency || 'FCFA',
            paymentMethods: ['CASH', 'TRANSFER', 'ORANGE_MONEY', 'MTN_MOMO'],
          },
        },
      },
      include: { plan: true, users: true },
    });

    await this.subscriptionDomain.ensureSubscriptionForSchool(school.id);

    return school;
  }

  async update(id: string, dto: any) {
    const school = await this.prisma.school.findUnique({ where: { id } });
    if (!school) throw new NotFoundException('School not found');

    const updated = await this.prisma.$transaction(async (tx) => {
      const nextSchool = await tx.school.update({
        where: { id },
        data: dto,
      });

      if (dto?.timezone || dto?.currency) {
        await tx.schoolSettings.upsert({
          where: { schoolId: id },
          update: {
            ...(dto?.timezone ? { timezone: String(dto.timezone) } : {}),
            ...(dto?.currency ? { currency: String(dto.currency) } : {}),
          },
          create: {
            schoolId: id,
            timezone: String(dto?.timezone || nextSchool.timezone || 'Africa/Douala'),
            locale: 'fr',
            currency: String(dto?.currency || nextSchool.currency || 'FCFA'),
            paymentMethods: ['CASH', 'TRANSFER', 'ORANGE_MONEY', 'MTN_MOMO'],
          },
        });
      }

      return nextSchool;
    });

    await this.subscriptionDomain.ensureSubscriptionForSchool(id);

    return updated;
  }

  async updateOwnSchool(
    schoolId: string,
    dto: any,
    actor?: { userId?: string; userEmail?: string; userRole?: string },
  ) {
    const school = await this.prisma.school.findUnique({ where: { id: schoolId } });
    if (!school) throw new NotFoundException('School not found');

    const allowedFields = [
      'name',
      'country',
      'city',
      'address',
      'phone',
      'contactEmail',
      'website',
      'logoUrl',
      'primaryColor',
      'secondaryColor',
      'timezone',
      'currency',
      'domain',
    ];

    const payload = Object.fromEntries(
      Object.entries(dto || {}).filter(([key]) => allowedFields.includes(key)),
    );

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.school.update({
        where: { id: schoolId },
        data: payload,
      });

      if (payload.timezone || payload.currency) {
        await tx.schoolSettings.upsert({
          where: { schoolId },
          update: {
            ...(payload.timezone ? { timezone: String(payload.timezone) } : {}),
            ...(payload.currency ? { currency: String(payload.currency) } : {}),
          },
          create: {
            schoolId,
            timezone: String(payload.timezone || school.timezone || 'Africa/Douala'),
            locale: 'fr',
            currency: String(payload.currency || school.currency || 'FCFA'),
            paymentMethods: ['CASH', 'TRANSFER', 'ORANGE_MONEY', 'MTN_MOMO'],
          },
        });
      }

      return tx.school.findUnique({
        where: { id: schoolId },
        include: {
          plan: true,
          _count: { select: { users: true, students: true } },
          users: {
            where: { isActive: true },
            select: {
              id: true,
              email: true,
              name: true,
              firstName: true,
              lastName: true,
              role: true,
              isActive: true,
              lastLoginAt: true,
              createdAt: true,
            },
          },
        },
      });
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'SCHOOL_SETTINGS_UPDATED',
        entityType: 'School',
        entityId: schoolId,
        schoolId,
        userId: actor?.userId || 'SYSTEM',
        userEmail: actor?.userEmail || 'system@linguamanager.local',
        userRole: actor?.userRole || null,
        details: JSON.stringify({ before: school, after: payload }),
      },
    });

    return this.attachUserPermissions(updated!);
  }

  async getSchoolTeam(schoolId: string) {
    const school = await this.findOne(schoolId);
    const users = (school.users || []) as Array<any>;
    return {
      schoolId,
      users,
      ownerUserId: users.find((user) => user.isOwner)?.id || null,
      templates: {
        schoolAdmin: SCHOOL_ADMIN_PERMISSIONS,
        secretary: SECRETARY_DEFAULT_PERMISSIONS,
      },
    };
  }

  async getConfiguration(schoolId: string) {
    const school = await this.prisma.school.findUnique({
      where: { id: schoolId },
      select: {
        id: true,
        name: true,
        city: true,
        logoUrl: true,
        timezone: true,
        currency: true,
        settings: {
          select: {
            id: true,
            timezone: true,
            locale: true,
            currency: true,
            emailNotifications: true,
            smsNotifications: true,
            autoReceiptGeneration: true,
            paymentMethods: true,
            autoArchiveEnabled: true,
            autoArchiveDays: true,
            configuration: true,
          },
        },
      },
    });

    if (!school) {
      throw new NotFoundException('School not found');
    }

    const config = await this.loadSchoolConfigurationRecord(
      schoolId,
      school.settings?.configuration,
    );

    return this.normalizeSchoolConfiguration(
      schoolId,
      school.name,
      school.city || '',
      school.logoUrl || '',
      {
        ...(config || {}),
        payment: {
          paymentPlans: Array.isArray(config?.payment?.paymentPlans)
            ? config.payment.paymentPlans
            : [],
          acceptedMethods:
            Array.isArray((school.settings?.paymentMethods as any[] | undefined))
              ? ((school.settings?.paymentMethods as any[]) || [])
              : Array.isArray(config?.payment?.acceptedMethods)
                ? config!.payment!.acceptedMethods
                : [],
          graceDays:
            typeof config?.payment?.graceDays === 'number'
              ? config.payment.graceDays
              : 7,
          penalties: {
            enabled: Boolean(config?.payment?.penalties?.enabled),
            amountPerDay:
              typeof config?.payment?.penalties?.amountPerDay === 'number'
                ? config.payment.penalties.amountPerDay
                : 0,
            maxAmount:
              typeof config?.payment?.penalties?.maxAmount === 'number'
                ? config.payment.penalties.maxAmount
                : 0,
          },
        },
      },
    );
  }

  async updateConfiguration(
    schoolId: string,
    data: any,
    actor?: { userId?: string; userEmail?: string; userRole?: string },
  ) {
    const school = await this.prisma.school.findUnique({
      where: { id: schoolId },
      select: {
        id: true,
        name: true,
        city: true,
        logoUrl: true,
        timezone: true,
        currency: true,
      },
    });

    if (!school) {
      throw new NotFoundException('School not found');
    }

    const current = await this.getConfiguration(schoolId);
    const next: SchoolConfiguration = {
      onboardingCompleted:
        typeof data?.onboardingCompleted === 'boolean'
          ? data.onboardingCompleted
          : current.onboardingCompleted,
      languages: Array.isArray(data?.languages)
        ? this.normalizeLanguages(data.languages)
        : current.languages,
      tariffs: Array.isArray(data?.tariffs)
        ? this.normalizeTariffs(data.tariffs)
        : current.tariffs,
      payment: {
        ...current.payment,
        ...(data?.payment || {}),
        paymentPlans: Array.isArray(data?.payment?.paymentPlans)
          ? [...new Set(data.payment.paymentPlans.filter(Boolean))]
          : current.payment.paymentPlans,
        acceptedMethods: Array.isArray(data?.payment?.acceptedMethods)
          ? [...new Set(data.payment.acceptedMethods.filter(Boolean))]
          : current.payment.acceptedMethods,
        penalties: {
          ...current.payment.penalties,
          ...(data?.payment?.penalties || {}),
          enabled:
            typeof data?.payment?.penalties?.enabled === 'boolean'
              ? data.payment.penalties.enabled
              : current.payment.penalties.enabled,
          amountPerDay: this.toPositiveNumber(
            data?.payment?.penalties?.amountPerDay,
            current.payment.penalties.amountPerDay,
          ),
          maxAmount: this.toPositiveNumber(
            data?.payment?.penalties?.maxAmount,
            current.payment.penalties.maxAmount,
          ),
        },
        graceDays: this.toPositiveNumber(
          data?.payment?.graceDays,
          current.payment.graceDays,
        ),
      },
      documents: {
        ...current.documents,
        ...(data?.documents || {}),
        templateStyle: this.normalizeTemplateStyle(
          data?.documents?.templateStyle || current.documents.templateStyle,
        ),
        includeLogo:
          typeof data?.documents?.includeLogo === 'boolean'
            ? data.documents.includeLogo
            : current.documents.includeLogo,
        includeSignature:
          typeof data?.documents?.includeSignature === 'boolean'
            ? data.documents.includeSignature
            : current.documents.includeSignature,
        includeSeal:
          typeof data?.documents?.includeSeal === 'boolean'
            ? data.documents.includeSeal
            : current.documents.includeSeal,
      },
      integrations: {
        ...current.integrations,
        ...(data?.integrations || {}),
        whatsappEnabled:
          typeof data?.integrations?.whatsappEnabled === 'boolean'
            ? data.integrations.whatsappEnabled
            : current.integrations.whatsappEnabled,
        smsEnabled:
          typeof data?.integrations?.smsEnabled === 'boolean'
            ? data.integrations.smsEnabled
            : current.integrations.smsEnabled,
        onlinePaymentEnabled:
          typeof data?.integrations?.onlinePaymentEnabled === 'boolean'
            ? data.integrations.onlinePaymentEnabled
            : current.integrations.onlinePaymentEnabled,
        publicApiEnabled:
          typeof data?.integrations?.publicApiEnabled === 'boolean'
            ? data.integrations.publicApiEnabled
            : current.integrations.publicApiEnabled,
        webhooksEnabled:
          typeof data?.integrations?.webhooksEnabled === 'boolean'
            ? data.integrations.webhooksEnabled
            : current.integrations.webhooksEnabled,
      },
      updatedAt: new Date().toISOString(),
    };

    const languages = next.languages.length > 0 ? next.languages : current.languages;
    next.languages = languages;
    next.tariffs =
      next.tariffs.length > 0
        ? this.fillTariffsForLanguages(next.tariffs, languages)
        : this.fillTariffsForLanguages(current.tariffs, languages);

    if (!next.documents.footerText?.trim()) {
      next.documents.footerText = `Pour toute question, contactez ${
        school.name
      } sur ${new Date().getFullYear()}.`;
    }

    await this.persistSchoolConfiguration(schoolId, school, next);

    if (next.onboardingCompleted) {
      const currentOnboarding = await this.registry.getJson<OnboardingRegistryState>(
        this.getOnboardingKey(schoolId),
        {
          dismissed: [],
          manuallyCompleted: [],
        },
      );

      await this.registry.setJson(
        this.getOnboardingKey(schoolId),
        {
          dismissed: currentOnboarding.dismissed || [],
          manuallyCompleted: [
            ...new Set([
              ...(currentOnboarding.manuallyCompleted || []),
              ...ONBOARDING_STEP_IDS,
            ]),
          ],
          updatedAt: new Date().toISOString(),
        },
        'School onboarding preferences',
      );
    }

    await this.prisma.auditLog.create({
      data: {
        action: 'SCHOOL_CONFIGURATION_UPDATED',
        entityType: 'School',
        entityId: schoolId,
        schoolId,
        userId: actor?.userId || 'SYSTEM',
        userEmail: actor?.userEmail || 'system@linguamanager.local',
        userRole: actor?.userRole || null,
        details: JSON.stringify(next),
      },
    });

    return this.normalizeSchoolConfiguration(
      schoolId,
      school.name,
      school.city || '',
      school.logoUrl || '',
      next,
    );
  }

  async getOnboardingState(schoolId: string) {
    const school = await this.prisma.school.findUnique({
      where: { id: schoolId },
      select: {
        id: true,
        name: true,
        contactEmail: true,
        phone: true,
        city: true,
        address: true,
        logoUrl: true,
        primaryColor: true,
        secondaryColor: true,
      },
    });

    if (!school) {
      throw new NotFoundException('School not found');
    }

    const [teamCount, studentCount, enrollmentCount, paymentCount, teacherCount, documentCount, state] =
      await Promise.all([
        this.prisma.user.count({ where: { schoolId, isActive: true } }),
        this.prisma.student.count({ where: { schoolId } }),
        this.prisma.enrollment.count({ where: { schoolId } }),
        this.prisma.payment.count({
          where: { student: { schoolId }, status: 'COMPLETED' },
        }),
        this.registry
          .getJson<any[]>(`school:${schoolId}:teachers`, [])
          .then((items) => items.length),
        this.registry
          .getJson<any[]>(`school:${schoolId}:generated-documents`, [])
          .then((items) => items.length),
        this.registry.getJson<OnboardingRegistryState>(
          this.getOnboardingKey(schoolId),
          {
            dismissed: [],
            manuallyCompleted: [],
          },
        ),
      ]);

    const dismissed = new Set((state.dismissed || []).filter(Boolean));
    const manuallyCompleted = new Set(
      (state.manuallyCompleted || []).filter(Boolean),
    );

    const steps: OnboardingStep[] = [
      {
        id: 'school_profile',
        title: 'Completer le profil ecole',
        description:
          'Renseigner les informations officielles utilisees dans les documents et emails.',
        href: '/dashboard/school-settings',
        completed:
          Boolean(
            school.name &&
              school.contactEmail &&
              school.phone &&
              school.city &&
              school.address,
          ) || manuallyCompleted.has('school_profile'),
        dismissed: dismissed.has('school_profile'),
      },
      {
        id: 'branding',
        title: 'Configurer le branding',
        description:
          'Ajouter un logo ou des couleurs pour personnaliser les recus et documents.',
        href: '/dashboard/school-settings',
        completed:
          Boolean(
            school.logoUrl || school.primaryColor || school.secondaryColor,
          ) || manuallyCompleted.has('branding'),
        dismissed: dismissed.has('branding'),
      },
      {
        id: 'team',
        title: 'Inviter un collaborateur',
        description:
          "Ajouter au moins un autre utilisateur pour repartir les taches d'accueil ou de caisse.",
        href: '/dashboard/school-settings',
        completed: teamCount > 1 || manuallyCompleted.has('team'),
        dismissed: dismissed.has('team'),
      },
      {
        id: 'teacher',
        title: 'Creer le premier enseignant',
        description:
          'Configurer un enseignant pour faciliter les affectations et la charge de travail.',
        href: '/dashboard/teachers',
        completed: teacherCount > 0 || manuallyCompleted.has('teacher'),
        dismissed: dismissed.has('teacher'),
      },
      {
        id: 'student',
        title: 'Ajouter le premier eleve',
        description:
          'Creer votre premiere fiche eleve pour commencer a utiliser le module ecole.',
        href: '/dashboard/students',
        completed: studentCount > 0 || manuallyCompleted.has('student'),
        dismissed: dismissed.has('student'),
      },
      {
        id: 'enrollment',
        title: 'Creer une inscription',
        description:
          'Associer un eleve a une langue, un niveau et une session active.',
        href: '/dashboard/enrollments',
        completed: enrollmentCount > 0 || manuallyCompleted.has('enrollment'),
        dismissed: dismissed.has('enrollment'),
      },
      {
        id: 'payment',
        title: 'Enregistrer un paiement',
        description:
          'Valider le premier encaissement pour tester le cycle complet de facturation.',
        href: '/dashboard/payments',
        completed: paymentCount > 0 || manuallyCompleted.has('payment'),
        dismissed: dismissed.has('payment'),
      },
      {
        id: 'document',
        title: 'Generer un document',
        description:
          'Produire une attestation ou un certificat pour valider le flux documentaire.',
        href: '/dashboard/documents',
        completed: documentCount > 0 || manuallyCompleted.has('document'),
        dismissed: dismissed.has('document'),
      },
    ];

    return {
      schoolId,
      state: {
        dismissed: [...dismissed],
        manuallyCompleted: [...manuallyCompleted],
        updatedAt: state.updatedAt || null,
      },
      wizardCompleted: ONBOARDING_STEP_IDS.every((stepId) =>
        manuallyCompleted.has(stepId),
      ),
      progress: {
        total: steps.length,
        completed: steps.filter((step) => step.completed).length,
        visible: steps.filter((step) => !step.dismissed).length,
      },
      steps,
    };
  }

  async updateOnboardingState(
    schoolId: string,
    data: any,
    actor?: { userId?: string; userEmail?: string; userRole?: string },
  ) {
    await this.findOne(schoolId);

    const current = await this.registry.getJson<OnboardingRegistryState>(
      this.getOnboardingKey(schoolId),
      {
        dismissed: [],
        manuallyCompleted: [],
      },
    );

    const next: OnboardingRegistryState = {
      dismissed: this.normalizeStringList(
        data?.restoreAll ? [] : data?.dismissed ?? current.dismissed,
      ),
      manuallyCompleted: this.normalizeStringList(
        data?.restoreAll
          ? []
          : data?.manuallyCompleted ?? current.manuallyCompleted,
      ),
      updatedAt: new Date().toISOString(),
    };

    await this.registry.setJson(
      this.getOnboardingKey(schoolId),
      next,
      'School onboarding preferences',
    );

    await this.prisma.auditLog.create({
      data: {
        action: 'SCHOOL_ONBOARDING_UPDATED',
        entityType: 'School',
        entityId: schoolId,
        schoolId,
        userId: actor?.userId || 'SYSTEM',
        userEmail: actor?.userEmail || 'system@linguamanager.local',
        userRole: actor?.userRole || null,
        details: JSON.stringify(next),
      },
    });

    return this.getOnboardingState(schoolId);
  }

  async suspend(
    id: string,
    reason: string,
    adminUserId: string,
    adminEmail: string,
  ) {
    const school = await this.prisma.school.findUnique({ where: { id } });
    if (!school) throw new NotFoundException('School not found');
    if (!reason?.trim() || reason.length < 10)
      throw new BadRequestException(
        'A valid reason (min 10 chars) is required',
      );

    const updated = await this.prisma.$transaction(async (tx) => {
      const s = await tx.school.update({
        where: { id },
        data: {
          subscriptionStatus: SubscriptionStatus.SUSPENDED,
          suspendedAt: new Date(),
          suspendedReason: reason,
        },
      });

      // Invalidate all sessions for this school
      await tx.refreshToken.deleteMany({
        where: { user: { schoolId: id } },
      });

      return s;
    });

    // Notify school admins
    const admins = await this.prisma.user.findMany({
      where: { schoolId: id, role: Role.SCHOOL_ADMIN },
    });
    for (const admin of admins) {
      await this.prisma.notification.create({
        data: {
          userId: admin.id,
          title: 'Compte Suspendu',
          message: `Votre compte "${school.name}" a été suspendu. Raison : ${reason}.`,
          type: 'ERROR',
        },
      });
    }

    await this.prisma.auditLog.create({
      data: {
        action: 'SUSPEND_SCHOOL',
        entityType: 'School',
        entityId: id,
        userId: adminUserId,
        userEmail: adminEmail,
        schoolId: id,
        details: JSON.stringify({ reason, schoolName: school.name }),
      },
    });

    return updated;
  }

  async activate(id: string, adminUserId: string, adminEmail: string) {
    const school = await this.prisma.school.findUnique({ where: { id } });
    if (!school) throw new NotFoundException('School not found');

    const updateData: any = {
      suspendedAt: null,
      suspendedReason: null,
    };

    // If subscription was already expired before suspension, keep it EXPIRED
    if (school.subscriptionEnd && school.subscriptionEnd < new Date()) {
      updateData.subscriptionStatus = SubscriptionStatus.EXPIRED;
    } else {
      updateData.subscriptionStatus = SubscriptionStatus.ACTIVE;
    }

    const updated = await this.prisma.school.update({
      where: { id },
      data: updateData,
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'ACTIVATE_SCHOOL',
        entityType: 'School',
        entityId: id,
        userId: adminUserId,
        userEmail: adminEmail,
        schoolId: id,
        details: JSON.stringify({ schoolName: school.name }),
      },
    });

    return updated;
  }

    async removeSecure(
    id: string,
    adminUserId: string,
    adminEmail: string,
    options: { type: 'soft' | 'hard'; backup?: boolean },
  ) {
    const school = await this.prisma.school.findUnique({ where: { id } });
    if (!school) throw new NotFoundException('School not found');

    let backupFile: string | null = null;
    if (options.backup) {
      const fullSchoolData = await this.prisma.school.findUnique({
        where: { id },
        include: {
          plan: true,
          users: true,
          students: { include: { payments: true } },
          documents: true,
          auditLogs: { take: 200 },
          renewalRequests: true,
          transactions: true,
        },
      });

      const dir = path.join(process.cwd(), 'backups', 'schools');
      await fs.mkdir(dir, { recursive: true });
      const safeTs = new Date().toISOString().replace(/[:.]/g, '-');
      const fileName = `school-${id}-${safeTs}.json`;
      backupFile = path.join(dir, fileName);

      await fs.writeFile(
        backupFile,
        JSON.stringify(
          {
            generatedAt: new Date().toISOString(),
            schoolId: id,
            schoolName: school.name,
            payload: fullSchoolData,
          },
          null,
          2,
        ),
        'utf8',
      );
    }

    if (options.type === 'soft') {
      await this.prisma.$transaction([
        this.prisma.school.update({
          where: { id },
          data: {
            isDeleted: true,
            deletedAt: new Date(),
            subscriptionStatus: SubscriptionStatus.DELETED,
          },
        }),
        this.prisma.user.updateMany({
          where: { schoolId: id },
          data: { isActive: false },
        }),
        this.prisma.refreshToken.deleteMany({
          where: { user: { schoolId: id } },
        }),
      ]);
    } else {
      await this.prisma.school.delete({ where: { id } }); // CASCADE handles relations
    }

    await this.prisma.auditLog.create({
      data: {
        action:
          options.type === 'soft' ? 'DELETE_SCHOOL_SOFT' : 'DELETE_SCHOOL_HARD',
        entityType: 'School',
        entityId: id,
        userId: adminUserId,
        userEmail: adminEmail,
        schoolId: id,
        details: JSON.stringify({
          schoolName: school.name,
          backupGenerated: options.backup,
          backupFile,
        }),
      },
    });

    return {
      success: true,
      message: `School "${school.name}" has been ${options.type}-deleted.`,
      backupFile,
    };
  }

  async impersonate(
    schoolId: string,
    superAdminId: string,
    adminEmail: string,
    reason: string,
  ) {
    const school = await this.prisma.school.findUnique({
      where: { id: schoolId },
      include: {
        users: { where: { role: Role.SCHOOL_ADMIN, isActive: true }, take: 1 },
      },
    });

    if (!school) throw new NotFoundException('School not found');
    if (
      school.isDeleted ||
      school.subscriptionStatus === SubscriptionStatus.SUSPENDED
    ) {
      throw new BadRequestException(
        'Cannot impersonate a deleted or suspended school',
      );
    }

    const targetUser = school.users[0];
    if (!targetUser)
      throw new BadRequestException('No active admin found for this school');

    // Create tracking session
    const session = await this.prisma.impersonationSession.create({
      data: {
        superAdminId,
        schoolId: school.id,
        targetUserId: targetUser.id,
        reason,
        status: 'ACTIVE',
      },
    });

    // Schedule BullMQ expiration job (2 hours)
    if (this.impersonationQueue) {
      await this.impersonationQueue.add(
        'expire-impersonation-session',
        { sessionId: session.id },
        {
          jobId: session.id, // Persistent jobId
          delay: 2 * 60 * 60 * 1000,
        },
      );
    }

    // Audit log
    await this.prisma.auditLog.create({
      data: {
        action: 'IMPERSONATE_START',
        entityType: 'School',
        entityId: schoolId,
        userId: superAdminId,
        userEmail: adminEmail,
        actorType: 'IMPERSONATION',
        details: JSON.stringify({
          schoolName: school.name,
          targetUser: targetUser.email,
          reason,
        }),
      },
    });

    return this.authService.generateImpersonationToken(
      { id: superAdminId, email: adminEmail },
      targetUser,
    );
  }

  // User Management
  async inviteUser(
    schoolId: string,
    email: string,
    role: string,
    firstName: string,
    lastName: string,
    permissions?: string[],
    actor?: { userId?: string; userEmail?: string; userRole?: string },
  ) {
    const school = await this.prisma.school.findUnique({ where: { id: schoolId } });
    if (!school) throw new NotFoundException('School not found');
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new BadRequestException('Cet email est déjà utilisé');

    const normalizedRole = this.normalizeSchoolRoleInput(role);

    const user = await this.prisma.user.create({
      data: {
        email,
        role: normalizedRole,
        firstName,
        lastName,
        name: `${firstName} ${lastName}`,
        schoolId,
        isActive: true,
        invitedAt: new Date(),
      },
    });

    await this.authService.forgotPassword(email);
    await this.setUserPermissions(
      schoolId,
      user.id,
      permissions || this.getDefaultPermissions(normalizedRole),
    );

    await this.prisma.auditLog.create({
      data: {
        action: 'INVITE_USER',
        entityType: 'User',
        entityId: user.id,
        userId: actor?.userId || 'SYSTEM',
        userEmail: actor?.userEmail || 'system@linguamanager.local',
        userRole: actor?.userRole || null,
        schoolId,
        details: JSON.stringify({
          email,
          requestedRole: role,
          normalizedRole,
          permissions: permissions || this.getDefaultPermissions(normalizedRole),
        }),
      },
    });

    return {
      ...user,
      permissions: permissions || this.getDefaultPermissions(normalizedRole),
      isOwner: false,
      roleAlias:
        normalizedRole === Role.SCHOOL_ADMIN
          ? 'ADMIN'
          : normalizedRole === Role.SECRETARY
            ? 'MANAGER'
            : 'VIEWER',
      roleLabel:
        normalizedRole === Role.SCHOOL_ADMIN
          ? 'Admin'
          : normalizedRole === Role.SECRETARY
            ? 'Manager'
            : 'Viewer',
    };
  }

  async updateUser(
    schoolId: string,
    userId: string,
    data: any,
    actor?: { userId?: string; userEmail?: string; userRole?: string },
  ) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, schoolId },
    });
    if (!user) throw new NotFoundException('Utilisateur non trouvé');
    const ownerUserId = await this.getOwnerUserId(schoolId);
    const isOwner = ownerUserId === userId;
    if (actor?.userId === userId && data?.isActive === false) {
      throw new BadRequestException('Vous ne pouvez pas vous desactiver vous-meme');
    }
    if (isOwner && data?.isActive === false) {
      throw new BadRequestException("Le proprietaire de l'ecole ne peut pas etre desactive.");
    }

    const payload: any = {};
    if (typeof data.firstName === 'string') payload.firstName = data.firstName;
    if (typeof data.lastName === 'string') payload.lastName = data.lastName;
    if (typeof data.email === 'string') payload.email = data.email;
    if (typeof data.isActive === 'boolean') payload.isActive = data.isActive;
    if (typeof data.role === 'string') {
      payload.role = this.normalizeSchoolRoleInput(data.role);
    }
    if (isOwner && payload.role && payload.role !== Role.SCHOOL_ADMIN) {
      throw new BadRequestException("Le proprietaire doit conserver un role administrateur.");
    }
    if (data?.makeOwner === true) {
      payload.role = Role.SCHOOL_ADMIN;
      payload.isActive = true;
    }
    if (payload.firstName || payload.lastName) {
      payload.name = `${payload.firstName || user.firstName || ''} ${payload.lastName || user.lastName || ''}`.trim();
    }

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: payload,
    });

    if (data?.makeOwner === true) {
      await this.setOwnerUserId(schoolId, userId);
    }

    if (Array.isArray(data.permissions)) {
      await this.setUserPermissions(
        schoolId,
        userId,
        data.permissions,
      );
    } else if (typeof data.role === 'string') {
      await this.setUserPermissions(
        schoolId,
        userId,
        this.getDefaultPermissions(payload.role || data.role),
      );
    }

    const permissions = await this.getUserPermissions(schoolId, userId, updated.role);

    await this.prisma.auditLog.create({
      data: {
        action: 'UPDATE_USER',
        entityType: 'User',
        entityId: userId,
        userId: actor?.userId || 'SYSTEM',
        userEmail: actor?.userEmail || 'system@linguamanager.local',
        userRole: actor?.userRole || null,
        schoolId,
        details: JSON.stringify({
          before: user,
          after: payload,
          permissions,
          isOwner,
          makeOwner: data?.makeOwner === true,
        }),
      },
    });

    return {
      ...updated,
      permissions,
      isOwner: data?.makeOwner === true || isOwner,
      roleAlias:
        data?.makeOwner === true || isOwner
          ? 'OWNER'
          : updated.role === Role.SCHOOL_ADMIN
            ? 'ADMIN'
            : updated.role === Role.SECRETARY
              ? 'MANAGER'
              : 'VIEWER',
      roleLabel:
        data?.makeOwner === true || isOwner
          ? 'Owner'
          : updated.role === Role.SCHOOL_ADMIN
            ? 'Admin'
            : updated.role === Role.SECRETARY
              ? 'Manager'
              : 'Viewer',
    };
  }

  async resendInvitation(
    schoolId: string,
    userId: string,
    actor?: { userId?: string; userEmail?: string; userRole?: string },
  ) {
    const user = await this.prisma.user.findFirst({ where: { id: userId, schoolId } });
    if (!user) throw new NotFoundException('Utilisateur non trouvé');

    await this.prisma.user.update({
      where: { id: userId },
      data: { invitedAt: new Date() },
    });
    await this.authService.forgotPassword(user.email);

    await this.prisma.auditLog.create({
      data: {
        action: 'RESEND_INVITATION',
        entityType: 'User',
        entityId: user.id,
        userId: actor?.userId || 'SYSTEM',
        userEmail: actor?.userEmail || 'system@linguamanager.local',
        userRole: actor?.userRole || null,
        schoolId: user.schoolId || undefined,
        details: JSON.stringify({ email: user.email }),
      },
    });

    return { success: true, message: `Invitation renvoyee a ${user.email}` };
  }

  async resetPassword(
    schoolId: string,
    userId: string,
    actor?: { userId?: string; userEmail?: string; userRole?: string },
  ) {
    const user = await this.prisma.user.findFirst({ where: { id: userId, schoolId } });
    if (!user) throw new NotFoundException('Utilisateur non trouvé');

    await this.authService.forgotPassword(user.email);

    await this.prisma.auditLog.create({
      data: {
        action: 'RESET_PASSWORD_REQUESTED',
        entityType: 'User',
        entityId: user.id,
        userId: actor?.userId || 'SYSTEM',
        userEmail: actor?.userEmail || 'system@linguamanager.local',
        userRole: actor?.userRole || null,
        schoolId: user.schoolId || undefined,
        details: JSON.stringify({ email: user.email }),
      },
    });

    return {
      success: true,
      message: `Un email de réinitialisation a été envoyé à ${user.email}`,
    };
  }

  async getStats(id: string, periodDays: number = 30) {
    const now = new Date();
    const startDate = new Date(
      now.getTime() - periodDays * 24 * 60 * 60 * 1000,
    );

    const [
      students,
      payments,
      logins,
      languages,
      levels,
      studentsWithSessions,
    ] = await Promise.all([
      this.prisma.student.findMany({
        where: { schoolId: id, createdAt: { gte: startDate } },
        select: { createdAt: true },
      }),
      this.prisma.payment.findMany({
        where: {
          student: { schoolId: id },
          createdAt: { gte: startDate },
          status: 'COMPLETED',
        },
        select: { createdAt: true, amount: true },
      }),
      this.prisma.loginLog.findMany({
        where: { user: { schoolId: id }, createdAt: { gte: startDate } },
        select: { createdAt: true },
      }),
      this.prisma.student.groupBy({
        by: ['language'],
        where: { schoolId: id },
        _count: { _all: true },
      }),
      this.prisma.student.groupBy({
        by: ['level'],
        where: { schoolId: id },
        _count: { _all: true },
      }),
      this.prisma.student.findMany({
        where: { schoolId: id },
        select: {
          session: true,
          payments: {
            where: { status: 'COMPLETED' },
            select: { amount: true },
          },
        },
      }),
    ]);

    // Format Top Sessions
    const sessionMap = new Map();
    studentsWithSessions.forEach((s) => {
      const sess = s.session || 'Aucune';
      if (!sessionMap.has(sess))
        sessionMap.set(sess, { name: sess, students: 0, revenue: 0 });
      const stats = sessionMap.get(sess);
      stats.students++;
      stats.revenue += s.payments.reduce((sum, p) => sum + p.amount, 0);
    });

    return {
      dailyActivity: this.formatDailyActivity(
        students,
        payments,
        logins,
        periodDays,
      ),
      languages: languages.map((l) => ({
        name: l.language || 'Inconnu',
        value: l._count._all,
      })),
      levels: levels.map((l) => ({
        name: l.level || 'Inconnu',
        value: l._count._all,
      })),
      topSessions: Array.from(sessionMap.values())
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 10),
    };
  }

  async getAnalytics(id: string) {
    const months = 6;
    const monthlyRevenue: any[] = [];
    const now = new Date();

    for (let i = 0; i < months; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 0);
      const monthName = d.toLocaleString('fr-FR', { month: 'short' });

      const revenue = await this.prisma.payment.aggregate({
        where: {
          student: { schoolId: id },
          status: 'COMPLETED',
          date: { gte: d, lte: end },
        },
        _sum: { amount: true },
      });

      monthlyRevenue.unshift({
        month: monthName.charAt(0).toUpperCase() + monthName.slice(1),
        total: revenue._sum.amount || 0,
      });
    }

    const studentGrowth = await this.prisma.student.groupBy({
      by: ['createdAt'],
      where: { schoolId: id },
      _count: { id: true },
      orderBy: { createdAt: 'asc' },
    });

    // Simple formatting for last 6 months student growth
    const studentStats: any[] = [];
    for (let i = 0; i < months; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 0);
      const monthName = d.toLocaleString('fr-FR', { month: 'short' });

      const count = await this.prisma.student.count({
        where: {
          schoolId: id,
          createdAt: { lte: end },
        },
      });

      studentStats.unshift({
        month: monthName.charAt(0).toUpperCase() + monthName.slice(1),
        count,
      });
    }

    return { monthlyRevenue, studentGrowth: studentStats };
  }

  async getDocuments(schoolId: string) {
    return this.prisma.document.findMany({
      where: { schoolId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async uploadDocument(
    schoolId: string,
    data: { name: string; type: string; fileUrl: string; size?: number; studentId?: string },
  ) {
    return this.prisma.document.create({
      data: {
        ...data,
        schoolId,
      },
    });
  }

  async deleteDocument(schoolId: string, docId: string) {
    const doc = await this.prisma.document.findUnique({ where: { id: docId } });
    if (!doc || doc.schoolId !== schoolId)
      throw new NotFoundException('Document not found');

    return this.prisma.document.delete({ where: { id: docId } });
  }

  async stopImpersonation(sessionId: string, superAdminId: string) {
    const session = await this.prisma.impersonationSession.findUnique({
      where: { id: sessionId },
      include: { superAdmin: true, targetUser: true, school: true },
    });

    if (!session || session.superAdminId !== superAdminId) {
      throw new NotFoundException('Impersonation session not found');
    }

    if (session.status !== 'ACTIVE') {
      return session;
    }

    const updatedSession = await this.prisma.impersonationSession.update({
      where: { id: sessionId },
      data: {
        status: 'ENDED',
        endedAt: new Date(),
      },
    });

    // Remove BullMQ job if it hasn't fired yet
    try {
      const job = this.impersonationQueue
        ? await this.impersonationQueue.getJob(sessionId)
        : null;
      if (job) await job.remove();
    } catch (e) {
      console.error('Could not remove impersonation job:', e.message);
    }

    await this.prisma.auditLog.create({
      data: {
        action: 'IMPERSONATE_END',
        entityType: 'ImpersonationSession',
        entityId: session.id,
        userId: superAdminId,
        userEmail: session.superAdmin?.email || 'superadmin@linguamanager.local',
        schoolId: session.schoolId,
        details: JSON.stringify({
          schoolName: session.school.name,
          targetUser: session.targetUser.email,
        }),
      },
    });

    return updatedSession;
  }

  async stopImpersonationBySchool(schoolId: string, superAdminId: string) {
    const session = await this.prisma.impersonationSession.findFirst({
      where: { schoolId, superAdminId, status: 'ACTIVE' },
      orderBy: { startedAt: 'desc' },
    });

    if (!session) {
      throw new NotFoundException(
        'No active impersonation session found for this school',
      );
    }

    return this.stopImpersonation(session.id, superAdminId);
  }

  private formatDailyActivity(
    students: any[],
    payments: any[],
    logins: any[],
    days: number,
  ) {
    const statsMap = new Map();
    const now = new Date();

    for (let i = 0; i < days; i++) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const dateKey = d.toISOString().split('T')[0];
      statsMap.set(dateKey, {
        date: dateKey,
        inscriptions: 0,
        paiements: 0,
        connexions: 0,
      });
    }

    students.forEach((s) => {
      const key = s.createdAt.toISOString().split('T')[0];
      if (statsMap.has(key)) statsMap.get(key).inscriptions++;
    });
    payments.forEach((p) => {
      const key = p.createdAt.toISOString().split('T')[0];
      if (statsMap.has(key)) statsMap.get(key).paiements++;
    });
    logins.forEach((l) => {
      const key = l.createdAt.toISOString().split('T')[0];
      if (statsMap.has(key)) statsMap.get(key).connexions++;
    });

    return Array.from(statsMap.values()).reverse();
  }

  private async attachUserPermissions<T extends { id: string; users?: any[] }>(
    school: T,
  ): Promise<T & { users?: any[] }> {
    if (!school.users) {
      return school;
    }

    const registry = await this.getPermissionRegistry(school.id);
    const ownerUserId = await this.getOwnerUserId(school.id, school.users);
    return {
      ...school,
      users: school.users.map((user) => ({
        ...user,
        permissions:
          registry[user.id] || this.getDefaultPermissions(user.role),
        isOwner: ownerUserId === user.id,
        roleAlias:
          ownerUserId === user.id
            ? 'OWNER'
            : user.role === Role.SCHOOL_ADMIN
              ? 'ADMIN'
              : user.role === Role.SECRETARY
                ? 'MANAGER'
                : 'VIEWER',
        roleLabel:
          ownerUserId === user.id
            ? 'Owner'
            : user.role === Role.SCHOOL_ADMIN
              ? 'Admin'
              : user.role === Role.SECRETARY
                ? 'Manager'
                : 'Viewer',
      })),
    };
  }

  private async getPermissionRegistry(schoolId: string) {
    return this.registry.getJson<Record<string, string[]>>(
      `school:${schoolId}:user-permissions`,
      {},
    );
  }

  private async savePermissionRegistry(
    schoolId: string,
    registry: Record<string, string[]>,
  ) {
    await this.registry.setJson(
      `school:${schoolId}:user-permissions`,
      registry,
      'School user permissions registry',
    );
  }

  private async setUserPermissions(
    schoolId: string,
    userId: string,
    permissions: string[],
  ) {
    const registry = await this.getPermissionRegistry(schoolId);
    registry[userId] = [...new Set((permissions || []).filter(Boolean))];
    await this.savePermissionRegistry(schoolId, registry);
    return registry[userId];
  }

  private async getUserPermissions(
    schoolId: string,
    userId: string,
    role?: string,
  ) {
    const registry = await this.getPermissionRegistry(schoolId);
    return registry[userId] || this.getDefaultPermissions(role || Role.SECRETARY);
  }

  private getDefaultPermissions(role: string) {
    const normalizedRole = this.normalizeSchoolRoleInput(role);

    if (normalizedRole === Role.SCHOOL_ADMIN) {
      return SCHOOL_ADMIN_PERMISSIONS;
    }

    if (normalizedRole === Role.READER) {
      return ['dashboard.view', 'students.view', 'enrollments.view', 'payments.view', 'teachers.view', 'documents.view', 'reports.view'];
    }

    return SECRETARY_DEFAULT_PERMISSIONS;
  }

  private normalizeSchoolRoleInput(role: string) {
    switch (String(role || '').trim().toUpperCase()) {
      case 'OWNER':
      case 'ADMIN':
      case 'SCHOOL_ADMIN':
        return Role.SCHOOL_ADMIN;
      case 'MANAGER':
      case 'SECRETARY':
        return Role.SECRETARY;
      case 'VIEWER':
      case 'READER':
        return Role.READER;
      default:
        throw new BadRequestException('Role invalide pour une ecole');
    }
  }

  private getOwnerRegistryKey(schoolId: string) {
    return `school:${schoolId}:owner-user`;
  }

  private async setOwnerUserId(schoolId: string, userId: string) {
    await this.registry.setJson(
      this.getOwnerRegistryKey(schoolId),
      { userId, updatedAt: new Date().toISOString() },
      'School owner registry',
    );
  }

  private async getOwnerUserId(
    schoolId: string,
    schoolUsers?: Array<{ id: string; role?: string; createdAt?: Date }>,
  ) {
    const registryOwner = await this.registry.getJson<{ userId?: string } | null>(
      this.getOwnerRegistryKey(schoolId),
      null,
    );
    const cachedOwnerId = registryOwner?.userId || null;
    const users =
      schoolUsers ||
      (await this.prisma.user.findMany({
        where: { schoolId, role: Role.SCHOOL_ADMIN },
        select: { id: true, role: true, createdAt: true },
        orderBy: { createdAt: 'asc' },
      }));

    if (cachedOwnerId && users.some((user) => user.id === cachedOwnerId)) {
      return cachedOwnerId;
    }

    const fallbackOwnerId =
      users
        .filter((user) => user.role === Role.SCHOOL_ADMIN)
        .sort(
          (left, right) =>
            new Date(left.createdAt || 0).getTime() -
            new Date(right.createdAt || 0).getTime(),
        )[0]?.id || null;

    if (fallbackOwnerId) {
      await this.setOwnerUserId(schoolId, fallbackOwnerId);
    }

    return fallbackOwnerId;
  }

  private getConfigurationKey(schoolId: string) {
    return `school:${schoolId}:configuration`;
  }

  private async loadSchoolConfigurationRecord(
    schoolId: string,
    storedConfig?: unknown,
  ) {
    if (storedConfig && typeof storedConfig === 'object') {
      return storedConfig as Partial<SchoolConfiguration>;
    }

    const legacyConfig = await this.registry.getJson<Partial<SchoolConfiguration> | null>(
      this.getConfigurationKey(schoolId),
      null,
    );

    if (legacyConfig) {
      await this.prisma.schoolSettings.upsert({
        where: { schoolId },
        update: {
          configuration: legacyConfig as any,
          paymentMethods: Array.isArray(legacyConfig?.payment?.acceptedMethods)
            ? (legacyConfig.payment.acceptedMethods as any)
            : undefined,
        },
        create: {
          schoolId,
          paymentMethods: Array.isArray(legacyConfig?.payment?.acceptedMethods)
            ? (legacyConfig.payment.acceptedMethods as any)
            : ['CASH', 'TRANSFER', 'ORANGE_MONEY', 'MTN_MOMO'],
          configuration: legacyConfig as any,
        },
      });
    }

    return legacyConfig;
  }

  private async persistSchoolConfiguration(
    schoolId: string,
    school: {
      timezone?: string | null;
      currency?: string | null;
    },
    next: SchoolConfiguration,
  ) {
    await this.prisma.schoolSettings.upsert({
      where: { schoolId },
      update: {
        timezone: school.timezone || 'Africa/Douala',
        currency: school.currency || 'FCFA',
        locale: 'fr',
        paymentMethods: next.payment.acceptedMethods as any,
        emailNotifications: true,
        smsNotifications: Boolean(next.integrations.smsEnabled),
        autoReceiptGeneration: true,
        autoArchiveEnabled: true,
        autoArchiveDays: 365,
        configuration: next as any,
      },
      create: {
        schoolId,
        timezone: school.timezone || 'Africa/Douala',
        currency: school.currency || 'FCFA',
        locale: 'fr',
        paymentMethods: next.payment.acceptedMethods as any,
        emailNotifications: true,
        smsNotifications: Boolean(next.integrations.smsEnabled),
        autoReceiptGeneration: true,
        autoArchiveEnabled: true,
        autoArchiveDays: 365,
        configuration: next as any,
      },
    });

    await this.registry.setJson(
      this.getConfigurationKey(schoolId),
      next,
      'School configuration',
    );
  }

  private normalizeSchoolConfiguration(
    schoolId: string,
    schoolName: string,
    city: string,
    logoUrl: string,
    input: Partial<SchoolConfiguration>,
  ): SchoolConfiguration {
    const languages = this.normalizeLanguages(input.languages);
    const tariffs = this.fillTariffsForLanguages(
      this.normalizeTariffs(input.tariffs),
      languages,
    );

    return {
      onboardingCompleted: Boolean(input.onboardingCompleted),
      languages,
      tariffs,
      payment: {
        paymentPlans:
          input.payment?.paymentPlans && input.payment.paymentPlans.length > 0
            ? [...new Set(input.payment.paymentPlans.filter(Boolean))]
            : ['FULL', 'INSTALLMENT_2', 'INSTALLMENT_3', 'INSTALLMENT_4'],
        acceptedMethods:
          input.payment?.acceptedMethods &&
          input.payment.acceptedMethods.length > 0
            ? [...new Set(input.payment.acceptedMethods.filter(Boolean))]
            : ['CASH', 'TRANSFER', 'ORANGE_MONEY', 'MTN_MOMO', 'CARD'],
        graceDays: this.toPositiveNumber(input.payment?.graceDays, 7),
        penalties: {
          enabled: Boolean(input.payment?.penalties?.enabled),
          amountPerDay: this.toPositiveNumber(
            input.payment?.penalties?.amountPerDay,
            0,
          ),
          maxAmount: this.toPositiveNumber(
            input.payment?.penalties?.maxAmount,
            0,
          ),
        },
      },
      documents: {
        signatoryName:
          input.documents?.signatoryName || `Direction ${schoolName}`,
        signatoryTitle: input.documents?.signatoryTitle || 'Direction',
        signatureUrl: input.documents?.signatureUrl || '',
        sealUrl: input.documents?.sealUrl || '',
        issuePlace: input.documents?.issuePlace || city || 'Yaounde',
        templateStyle: this.normalizeTemplateStyle(
          input.documents?.templateStyle,
        ),
        includeLogo:
          typeof input.documents?.includeLogo === 'boolean'
            ? input.documents.includeLogo
            : Boolean(logoUrl),
        includeSignature:
          typeof input.documents?.includeSignature === 'boolean'
            ? input.documents.includeSignature
            : true,
        includeSeal:
          typeof input.documents?.includeSeal === 'boolean'
            ? input.documents.includeSeal
            : true,
        footerText:
          input.documents?.footerText ||
          `Pour toute question, contactez ${schoolName}.`,
      },
      integrations: {
        whatsappEnabled: Boolean(input.integrations?.whatsappEnabled),
        smsEnabled: Boolean(input.integrations?.smsEnabled),
        customEmailSender: input.integrations?.customEmailSender || '',
        onlinePaymentEnabled: Boolean(
          input.integrations?.onlinePaymentEnabled,
        ),
        publicApiEnabled: Boolean(input.integrations?.publicApiEnabled),
        webhooksEnabled: Boolean(input.integrations?.webhooksEnabled),
      },
      updatedAt: input.updatedAt || new Date().toISOString(),
    };
  }

  private normalizeLanguages(input: unknown): SchoolLanguageSetting[] {
    const raw = Array.isArray(input) && input.length > 0 ? input : DEFAULT_LANGUAGE_CATALOG;

    return raw
      .map((entry: any, index) => {
        const name = String(entry?.name || entry?.label || '').trim();
        if (!name) {
          return null;
        }

        const levels = Array.isArray(entry?.levels) && entry.levels.length > 0
          ? ([
              ...new Set(
                entry.levels
                  .map((level: any) => String(level).trim())
                  .filter(Boolean),
              ),
            ] as string[])
          : [...DEFAULT_LANGUAGE_LEVELS];

        return {
          id:
            String(entry?.id || name)
              .trim()
              .toUpperCase()
              .replace(/[^A-Z0-9]+/g, '_') || `LANG_${index + 1}`,
          name,
          levels,
          active:
            typeof entry?.active === 'boolean' ? entry.active : true,
        } satisfies SchoolLanguageSetting;
      })
      .filter(Boolean) as SchoolLanguageSetting[];
  }

  private normalizeTariffs(input: unknown): SchoolTariffSetting[] {
    if (!Array.isArray(input)) {
      return [];
    }

    return input
      .map((entry: any) => {
        const language = String(entry?.language || '').trim();
        const level = String(entry?.level || '').trim().toUpperCase();
        if (!language || !level) {
          return null;
        }

        return {
          language,
          level,
          price: this.toPositiveNumber(entry?.price, DEFAULT_LEVEL_PRICES[level] || 65000),
          durationMonths: this.toPositiveNumber(entry?.durationMonths, 3),
          active:
            typeof entry?.active === 'boolean' ? entry.active : true,
        } satisfies SchoolTariffSetting;
      })
      .filter(Boolean) as SchoolTariffSetting[];
  }

  private fillTariffsForLanguages(
    tariffs: SchoolTariffSetting[],
    languages: SchoolLanguageSetting[],
  ) {
    const map = new Map(
      tariffs.map((tariff) => [`${tariff.language}::${tariff.level}`, tariff]),
    );

    const filled: SchoolTariffSetting[] = [];
    for (const language of languages) {
      for (const level of language.levels) {
        const key = `${language.name}::${level}`;
        filled.push(
          map.get(key) || {
            language: language.name,
            level,
            price: DEFAULT_LEVEL_PRICES[level] || 65000,
            durationMonths: 3,
            active: language.active,
          },
        );
      }
    }

    return filled.sort((left, right) => {
      const byLanguage = left.language.localeCompare(right.language);
      if (byLanguage !== 0) {
        return byLanguage;
      }
      return left.level.localeCompare(right.level);
    });
  }

  private normalizeTemplateStyle(value?: string) {
    if (
      value === 'classic' ||
      value === 'minimal' ||
      value === 'modern'
    ) {
      return value;
    }

    return 'modern';
  }

  private toPositiveNumber(value: unknown, fallback: number) {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 0) {
      return fallback;
    }
    return parsed;
  }

  private getOnboardingKey(schoolId: string) {
    return `school:${schoolId}:onboarding`;
  }

  private normalizeStringList(input: unknown): string[] {
    if (!Array.isArray(input)) {
      return [];
    }

    return [...new Set(input.filter((value) => typeof value === 'string'))] as string[];
  }
  async getStudentDocuments(schoolId: string, studentId: string) {
    return this.prisma.document.findMany({
      where: {
        schoolId,
        studentId,
      },
      orderBy: { createdAt: 'desc' },
    });
  }
}

