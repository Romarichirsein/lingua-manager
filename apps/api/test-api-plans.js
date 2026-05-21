const axios = require('axios');

async function test() {
    const API_URL = 'http://localhost:3100';

    try {
        console.log('--- ATTEMPTING LOGIN ---');
        const loginRes = await axios.post(`${API_URL}/auth/login`, {
            email: 'admin@lingua.com',
            password: 'Admin123!'
        });

        const token = loginRes.data.access_token;
        console.log('Login success. Token obtained.');

        console.log('\n--- FETCHING PLANS ---');
        const plansRes = await axios.get(`${API_URL}/plans`, {
            headers: { Authorization: `Bearer ${token}` }
        });

        console.log('Status:', plansRes.status);
        console.log('Plans returned:', plansRes.data.length);
        console.log(JSON.stringify(plansRes.data, null, 2));

    } catch (e) {
        console.error('Test failed:');
        if (e.response) {
            console.error('Status:', e.response.status);
            console.error('Data:', JSON.stringify(e.response.data, null, 2));
        } else {
            console.error(e.message);
        }
    }
}

test();
