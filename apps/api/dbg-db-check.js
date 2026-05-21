require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
    console.log('--- VERIFYING DATABASE PLANS ---');
    const plans = await prisma.plan.findMany({
        select: { id: true, name: true, priceMonth: true, displayOrder: true, isActive: true },
        orderBy: { displayOrder: 'asc' }
    });
    console.log('Plans found:', plans.length);
    console.log(JSON.stringify(plans, null, 2));

    console.log('\n--- VERIFYING SCHOOLS COUNT ---');
    const schoolCount = await prisma.school.count({ where: { isDeleted: false } });
    console.log('Total non-deleted schools:', schoolCount);
}

main()
    .catch(e => console.error('Error:', e.message))
    .finally(() => prisma.$disconnect());
