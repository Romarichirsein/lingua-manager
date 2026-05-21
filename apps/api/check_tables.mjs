import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
    const tables = await prisma.$queryRaw`
    SELECT table_name 
    FROM information_schema.tables 
    WHERE table_schema = 'public' 
    ORDER BY table_name
  `;
    console.log('\n✅ TABLES IN DATABASE:\n');
    tables.forEach(t => console.log(`  • ${t.table_name}`));

    const expected = [
        'AuditLog', 'Document', 'EmailTemplate', 'ImpersonationSession',
        'LoginLog', 'Notification', 'NotificationGlobal', 'NotificationGlobalRecipient',
        'Payment', 'PaymentTransaction', 'Plan', 'PlatformSettings',
        'RefreshToken', 'RenewalRequest', 'School', 'Student',
        'User', 'WhatsAppTemplate'
    ];

    const tableNames = tables.map(t => t.table_name);
    console.log('\n📋 VERIFICATION:\n');
    expected.forEach(name => {
        const found = tableNames.includes(name);
        console.log(`  ${found ? '✅' : '❌'} ${name}`);
    });
}

main()
    .catch(e => console.error('❌ Error:', e.message))
    .finally(() => prisma.$disconnect());
