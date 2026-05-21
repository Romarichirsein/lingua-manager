require('dotenv').config();
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
    const plans = await prisma.plan.findMany({
        orderBy: { displayOrder: 'asc' },
    });

    const enriched = await Promise.all(
        plans.map(async (plan) => {
            const [activeSchoolsCount, trialSchoolsCount] = await Promise.all([
                prisma.school.count({
                    where: { planId: plan.id, subscriptionStatus: 'ACTIVE', isDeleted: false },
                }),
                prisma.school.count({
                    where: { planId: plan.id, subscriptionStatus: 'TRIAL', isDeleted: false },
                }),
            ]);
            const mrr = activeSchoolsCount * plan.priceMonth;
            return {
                name: plan.name,
                activeSchoolsCount,
                trialSchoolsCount,
                mrr
            };
        }),
    );

    console.log('--- ENRICHED PLANS RESPONSE ---');
    console.log(JSON.stringify(enriched, null, 2));
}

main().finally(() => prisma.$disconnect());
