import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
async function main() {
    const plans = await prisma.plan.findMany({
        include: { _count: { select: { schools: true } } }
    });
    console.log('Plans in DB:', JSON.stringify(plans.map(p => ({
        name: p.name,
        priceMonth: p.priceMonth,
        activeSchools: p._count.schools
    })), null, 2));
}
main().finally(() => prisma.$disconnect());
