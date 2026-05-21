require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
    const plans = await prisma.plan.findMany({
        select: { name: true, priceMonth: true },
        orderBy: { displayOrder: 'asc' }
    });
    console.log('--- DB PLANS ---');
    console.log(JSON.stringify(plans, null, 2));
}
main().catch(e => console.error(e.message)).finally(() => prisma.$disconnect());
