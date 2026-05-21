#!/usr/bin/env node
// Seed Super Admin + Plans
// Run from: apps/api directory or root
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');

const prisma = new PrismaClient();

async function main() {
    const email = 'superadmin@linguamanager.com';
    const hash = await bcrypt.hash('admin123', 10);

    const existing = await prisma.user.findUnique({ where: { email } });
    if (!existing) {
        await prisma.user.create({
            data: {
                email, password: hash,
                firstName: 'Super', lastName: 'Admin',
                name: 'Super Admin',
                role: 'SUPER_ADMIN', isActive: true,
            },
        });
        console.log('✅ Super admin created');
    } else {
        await prisma.user.update({ where: { email }, data: { password: hash, isActive: true, role: 'SUPER_ADMIN' } });
        console.log('✅ Super admin updated');
    }

    const plans = [
        {
            name: 'BASIC',
            displayName: 'BASIC',
            priceMonth: 5000,
            priceYear: 55000,
            maxStudents: 200,
            maxUsers: 1,
            maxStorageGb: 1,
            description: 'Plan de base — 5 000 FCFA/mois',
            features: JSON.stringify({
                "students_crud": true,
                "inscriptions": true,
                "payments_reg": true,
                "receipts_pdf": true,
                "exports": true,
                "notifications_in_app": true,
                "filters_adv": false,
                "search_smart": false,
                "reporting": false,
                "notif_email": false,
                "notif_whatsapp": false,
                "backups_auto": false,
                "audit_logs": false,
                "certificates": false,
                "branding": false,
                "templates_custom": false,
                "reports_pdf": false,
                "priority_support": false
            }),
            color: 'sky-blue',
            displayOrder: 1,
        },
        {
            name: 'PRO',
            displayName: 'PRO',
            priceMonth: 10000,
            priceYear: 110000,
            maxStudents: 800,
            maxUsers: 2,
            maxStorageGb: 5,
            description: 'Plan professionnel — 10 000 FCFA/mois',
            features: JSON.stringify({
                "students_crud": true,
                "inscriptions": true,
                "payments_reg": true,
                "receipts_pdf": true,
                "exports": true,
                "notifications_in_app": true,
                "filters_adv": true,
                "search_smart": true,
                "reporting": true,
                "notif_email": true,
                "notif_whatsapp": true,
                "backups_auto": true,
                "audit_logs": true,
                "certificates": false,
                "branding": false,
                "templates_custom": false,
                "reports_pdf": false,
                "priority_support": false
            }),
            color: 'purple',
            displayOrder: 2,
        },
        {
            name: 'PREMIUM',
            displayName: 'PREMIUM',
            priceMonth: 15000,
            priceYear: 165000,
            maxStudents: null,
            maxUsers: 2,
            maxStorageGb: 20,
            description: 'Plan premium complet — 15 000 FCFA/mois',
            isRecommended: true,
            features: JSON.stringify({
                "students_crud": true,
                "inscriptions": true,
                "payments_reg": true,
                "receipts_pdf": true,
                "exports": true,
                "notifications_in_app": true,
                "filters_adv": true,
                "search_smart": true,
                "reporting": true,
                "notif_email": true,
                "notif_whatsapp": true,
                "backups_auto": true,
                "audit_logs": true,
                "certificates": true,
                "branding": true,
                "templates_custom": true,
                "reports_pdf": true,
                "priority_support": true
            }),
            color: 'indigo',
            displayOrder: 3,
        },
    ];
    for (const p of plans) {
        const exists = await prisma.plan.findFirst({ where: { name: p.name } });
        if (!exists) {
            await prisma.plan.create({ data: p });
            console.log('✅ Plan créé: ' + p.name);
        } else {
            await prisma.plan.update({ where: { id: exists.id }, data: p });
            console.log('✅ Plan mis à jour: ' + p.name);
        }
    }
    console.log('\n✅ Seed terminé! Connectez-vous sur http://localhost:3000');
    console.log('   Email: superadmin@linguamanager.com');
    console.log('   Password: admin123');
}

main().then(() => process.exit(0)).catch(e => {
    console.error('Error:', e.message);
    console.log('\nTip: Try running "npx prisma generate" first if the client is missing.');
    process.exit(1);
});
