const axios = require('axios');
async function main() {
    try {
        // Attempting to bypass auth if possible, but the controller has UseGuards(JwtAuthGuard)
        // I might need to login first or check the DB for a valid token if I can't bypass.
        // However, I'll first check if I can get a response from a "public" perspective or if it errors 401.
        const res = await axios.get('http://localhost:4000/plans');
        console.log('Status:', res.status);
        console.log('Data:', JSON.stringify(res.data, null, 2));
    } catch (e) {
        console.error('Error Status:', e.response?.status);
        console.error('Error Data:', e.response?.data);
    }
}
main();
