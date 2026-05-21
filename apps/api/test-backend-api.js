const axios = require('axios');
async function main() {
    try {
        const res = await axios.get('http://localhost:3100/plans');
        console.log('--- API RESPONSE (/plans) ---');
        console.log('Status:', res.status);
        // Show a sample of the first plan to check fields
        if (res.data && res.data.length > 0) {
            const p = res.data[0];
            console.log('Fields in first plan:', Object.keys(p));
            console.log('Sample Data (First Plan):', JSON.stringify({
                name: p.name,
                priceMonth: p.priceMonth,
                activeSchoolsCount: p.activeSchoolsCount,
                trialSchoolsCount: p.trialSchoolsCount,
                mrr: p.mrr,
                features_sample: Object.keys(p.features || {}).slice(0, 5)
            }, null, 2));
        } else {
            console.log('No plans returned.');
        }
    } catch (e) {
        console.error('Error Status:', e.response?.status);
        console.error('Error Data:', e.response?.data || e.message);
    }
}
main();
