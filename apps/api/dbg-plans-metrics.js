require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
async function main() {
    const plans = await prisma.plan.findMany({
        orderBy: { displayOrder: 'asc' },
        include: { _count: { select: { schools: true } } }
    });
    console.log('--- DB PLANS ---');
    const enriched = await Promise.all(
        plans.map(async (plan) => {
            const [activeCount, trialCount] = await Promise.all([
                prisma.school.count({
                    where: { planId: plan.id, subscriptionStatus: 'ACTIVE', isDeleted: false },
                }),
                prisma.school.count({
                    where: { planId: plan.id, subscriptionStatus: 'TRIAL', isDeleted: false },
                }),
            ]);
            const mrr = activeCount * plan.priceMonth;
            return { id: plan.id, name: plan.name, activeCount, trialCount, mrr, priceMonth: plan.priceMonth };
        })
    );
    console.log(JSON.stringify(enriched, null, 2));
}
main().catch(console.error).finally(() => prisma.$disconnect());
