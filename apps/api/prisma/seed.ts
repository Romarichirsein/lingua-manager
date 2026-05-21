import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

type SchoolSeed = {
  name: string;
  country: string;
  city: string;
  plan: 'BASIC' | 'PRO' | 'PREMIUM';
  adminEmail: string;
  contactEmail: string;
};

async function main() {
  console.log('[seed] Starting seed...');

  const superAdminEmail = 'admin@lingua.com';
  const password = 'Admin123!';
  const hash = await bcrypt.hash(password, 10);

  await prisma.user.upsert({
    where: { email: superAdminEmail },
    update: {
      password: hash,
      firstName: 'Super',
      lastName: 'Admin',
      name: 'Super Admin',
      role: 'SUPER_ADMIN',
      isActive: true,
    },
    create: {
      email: superAdminEmail,
      password: hash,
      firstName: 'Super',
      lastName: 'Admin',
      name: 'Super Admin',
      role: 'SUPER_ADMIN',
      isActive: true,
    },
  });
  console.log(`[seed] Super admin ensured: ${superAdminEmail}`);

  const plans = [
    {
      name: 'BASIC',
      displayName: 'Plan Basic',
      priceMonth: 5000,
      priceYear: 50000,
      durationDays: 30,
      description: 'Ideal petits centres',
      maxUsers: 1,
      maxStudents: 200,
      maxStorageGb: 1,
      badgeColor: '#0EA5E9',
      displayOrder: 1,
      isRecommended: false,
      features: {
        students_crud: true,
        enrollments: true,
        payments: true,
        receipts_pdf: true,
        exports_csv: true,
        notifications_inapp: true,
        advanced_filters: false,
        smart_search: false,
        reporting_charts: false,
        notifications_email: false,
        notifications_whatsapp: false,
        auto_backups: false,
        audit_logs: false,
        certificates_pdf: false,
        branding_custom: false,
        templates_custom: false,
        exports_pdf: false,
        priority_support: false,
      },
    },
    {
      name: 'PRO',
      displayName: 'Plan Pro',
      priceMonth: 10000,
      priceYear: 100000,
      durationDays: 30,
      description: 'Pour centres en croissance',
      maxUsers: 2,
      maxStudents: 800,
      maxStorageGb: 5,
      badgeColor: '#7C3AED',
      displayOrder: 2,
      isRecommended: false,
      features: {
        students_crud: true,
        enrollments: true,
        payments: true,
        receipts_pdf: true,
        exports_csv: true,
        notifications_inapp: true,
        advanced_filters: true,
        smart_search: true,
        reporting_charts: true,
        notifications_email: true,
        notifications_whatsapp: true,
        auto_backups: true,
        audit_logs: true,
        certificates_pdf: false,
        branding_custom: false,
        templates_custom: false,
        exports_pdf: false,
        priority_support: false,
      },
    },
    {
      name: 'PREMIUM',
      displayName: 'Plan Premium',
      priceMonth: 15000,
      priceYear: 150000,
      durationDays: 30,
      description: 'Toutes les fonctionnalites',
      maxUsers: 2,
      maxStudents: null,
      maxStorageGb: 20,
      badgeColor: '#4F46E5',
      displayOrder: 3,
      isRecommended: true,
      features: {
        students_crud: true,
        enrollments: true,
        payments: true,
        receipts_pdf: true,
        exports_csv: true,
        notifications_inapp: true,
        advanced_filters: true,
        smart_search: true,
        reporting_charts: true,
        notifications_email: true,
        notifications_whatsapp: true,
        auto_backups: true,
        audit_logs: true,
        certificates_pdf: true,
        branding_custom: true,
        templates_custom: true,
        exports_pdf: true,
        priority_support: true,
      },
    },
  ];

  const seededPlans: any[] = [];
  for (const planInput of plans) {
    let plan = await prisma.plan.findFirst({ where: { name: planInput.name } });
    if (plan) {
      plan = await prisma.plan.update({
        where: { id: plan.id },
        data: planInput as any,
      });
    } else {
      plan = await prisma.plan.create({ data: planInput as any });
    }
    seededPlans.push(plan);
    console.log(`[seed] Plan ensured: ${planInput.name}`);
  }

  const schoolsData: SchoolSeed[] = [
    {
      name: 'ADS Institut',
      country: 'Cameroun',
      city: 'Yaounde',
      plan: 'PREMIUM',
      adminEmail: 'admin@adsinstitut.cm',
      contactEmail: 'contact@adsinstitut.cm',
    },
    {
      name: 'Lingua Academy Douala',
      country: 'Cameroun',
      city: 'Douala',
      plan: 'PREMIUM',
      adminEmail: 'admin@linguaacademydouala.com',
      contactEmail: 'contact@linguaacademydouala.com',
    },
    {
      name: 'Sahel Languages',
      country: 'Senegal',
      city: 'Dakar',
      plan: 'PRO',
      adminEmail: 'admin@sahellanguages.com',
      contactEmail: 'contact@sahellanguages.com',
    },
    {
      name: 'Abidjan Lingua',
      country: "Cote d'Ivoire",
      city: 'Abidjan',
      plan: 'BASIC',
      adminEmail: 'admin@abidjanlingua.com',
      contactEmail: 'contact@abidjanlingua.com',
    },
  ];

  for (const schoolInput of schoolsData) {
    const plan = seededPlans.find((item) => item.name === schoolInput.plan);
    if (!plan) {
      throw new Error(`Plan ${schoolInput.plan} not found for school ${schoolInput.name}`);
    }

    let school = await prisma.school.findFirst({ where: { name: schoolInput.name } });
    const schoolData = {
      name: schoolInput.name,
      country: schoolInput.country,
      city: schoolInput.city,
      timezone: 'Africa/Douala',
      currency: 'FCFA',
      contactEmail: schoolInput.contactEmail,
      phone: '+237600000000',
      subscriptionStatus: 'ACTIVE' as const,
      subscriptionEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      planId: plan.id,
    };

    if (school) {
      school = await prisma.school.update({
        where: { id: school.id },
        data: schoolData,
      });
    } else {
      school = await prisma.school.create({ data: schoolData });
    }

    await prisma.user.upsert({
      where: { email: schoolInput.adminEmail },
      update: {
        password: hash,
        firstName: 'Admin',
        lastName: schoolInput.name.split(' ')[0],
        name: `Admin ${schoolInput.name}`,
        schoolId: school.id,
        role: 'SCHOOL_ADMIN',
        isActive: true,
      },
      create: {
        email: schoolInput.adminEmail,
        password: hash,
        firstName: 'Admin',
        lastName: schoolInput.name.split(' ')[0],
        name: `Admin ${schoolInput.name}`,
        role: 'SCHOOL_ADMIN',
        schoolId: school.id,
        isActive: true,
      },
    });

    await prisma.schoolSettings.upsert({
      where: { schoolId: school.id },
      update: {
        timezone: school.timezone || 'Africa/Douala',
        locale: 'fr',
        currency: school.currency || 'FCFA',
        paymentMethods: ['CASH', 'TRANSFER', 'ORANGE_MONEY', 'MTN_MOMO'],
      },
      create: {
        schoolId: school.id,
        timezone: school.timezone || 'Africa/Douala',
        locale: 'fr',
        currency: school.currency || 'FCFA',
        paymentMethods: ['CASH', 'TRANSFER', 'ORANGE_MONEY', 'MTN_MOMO'],
      },
    });

    console.log(`[seed] School and admin ensured: ${schoolInput.name} (${schoolInput.adminEmail})`);
  }

  console.log('[seed] Seed finished successfully.');
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
