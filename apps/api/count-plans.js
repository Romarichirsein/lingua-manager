require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
    const count = await prisma.plan.count();
    const plans = await prisma.plan.findMany({ select: { name: true } });
    console.log('Plan Count:', count);
    console.log('Plans:', plans);
}
main().finally(() => prisma.$disconnect());
