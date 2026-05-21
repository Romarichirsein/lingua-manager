const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
    const plans = await prisma.plan.findMany({ select: { id: true, name: true, priceMonth: true } });
    console.log(JSON.stringify(plans, null, 2));
}
main().finally(() => prisma.$disconnect());
