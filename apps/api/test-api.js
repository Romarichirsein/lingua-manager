const http = require('http');

function httpPost(path, data) {
    return new Promise((resolve, reject) => {
        const body = JSON.stringify(data);
        const options = {
            hostname: 'localhost',
            port: 4000,
            path,
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(body),
            },
        };
        const req = http.request(options, (res) => {
            let responseBody = '';
            res.on('data', (chunk) => (responseBody += chunk));
            res.on('end', () => resolve({ status: res.statusCode, body: responseBody }));
        });
        req.on('error', reject);
        req.write(body);
        req.end();
    });
}

function httpGet(path, token) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: 'localhost',
            port: 4000,
            path,
            method: 'GET',
            headers: token ? { Authorization: `Bearer ${token}` } : {},
        };
        const req = http.request(options, (res) => {
            let responseBody = '';
            res.on('data', (chunk) => (responseBody += chunk));
            res.on('end', () => resolve({ status: res.statusCode, body: responseBody }));
        });
        req.on('error', reject);
        req.end();
    });
}

async function main() {
    console.log('=== LinguaManager API Tests ===\n');

    // Test 1: Login
    console.log('1. Testing login with admin@lingua.com / Admin123!');
    let loginResult = await httpPost('/auth/login', { email: 'admin@lingua.com', password: 'Admin123!' });
    console.log('   Status:', loginResult.status);
    let token = null;
    let parsed = null;
    try { parsed = JSON.parse(loginResult.body); } catch (e) { }

    if ((loginResult.status === 200 || loginResult.status === 201) && parsed) {
        token = parsed.access_token || parsed.accessToken;
        console.log('   ✅ Login OK - User role:', parsed.user?.role, '| Token obtained:', !!token);
    } else {
        console.log('   ❌ Login FAILED:', loginResult.body);
    }

    if (!token) {
        console.log('\n⛔ Cannot continue without token. Response was:', loginResult.body.substring(0, 200));
        return;
    }

    // Test 2: Dashboard stats
    console.log('\n2. Testing GET /dashboard/stats');
    const statsResult = await httpGet('/dashboard/stats', token);
    console.log('   Status:', statsResult.status);
    if (statsResult.status === 200) {
        const stats = JSON.parse(statsResult.body);
        console.log('   ✅ Stats OK - Total schools:', stats.totalSchools, '| Revenue:', stats.totalRevenue);
    } else {
        console.log('   ❌ Stats FAILED:', statsResult.body.substring(0, 100));
    }

    // Test 3: Schools list
    console.log('\n3. Testing GET /schools');
    const schoolsResult = await httpGet('/schools', token);
    console.log('   Status:', schoolsResult.status);
    if (schoolsResult.status === 200) {
        const schools = JSON.parse(schoolsResult.body);
        const count = Array.isArray(schools) ? schools.length : schools.data?.length;
        console.log('   ✅ Schools OK - Count:', count);
    } else {
        console.log('   ❌ Schools FAILED:', schoolsResult.body.substring(0, 100));
    }

    // Test 4: Plans list
    console.log('\n4. Testing GET /plans');
    const plansResult = await httpGet('/plans', token);
    console.log('   Status:', plansResult.status);
    if (plansResult.status === 200) {
        const plans = JSON.parse(plansResult.body);
        console.log('   ✅ Plans OK - Count:', plans.length);
    } else {
        console.log('   ❌ Plans FAILED:', plansResult.body.substring(0, 100));
    }

    // Test 5: Audit logs
    console.log('\n5. Testing GET /audit');
    const auditResult = await httpGet('/audit', token);
    console.log('   Status:', auditResult.status);
    if (auditResult.status === 200) {
        console.log('   ✅ Audit Logs OK');
    } else {
        console.log('   ❌ Audit FAILED:', auditResult.body.substring(0, 100));
    }

    // Test 6: Settings
    console.log('\n6. Testing GET /settings');
    const settingsResult = await httpGet('/settings', token);
    console.log('   Status:', settingsResult.status);
    if (settingsResult.status === 200) {
        console.log('   ✅ Settings OK');
    } else {
        console.log('   ❌ Settings FAILED:', settingsResult.status);
    }

    // Test 7: Notifications
    console.log('\n7. Testing GET /notifications');
    const notifResult = await httpGet('/notifications', token);
    console.log('   Status:', notifResult.status);
    if (notifResult.status === 200) {
        console.log('   ✅ Notifications OK');
    } else {
        console.log('   ❌ Notifications FAILED:', notifResult.status);
    }

    // Test 8: Subscriptions
    console.log('\n8. Testing GET /subscriptions');
    const subsResult = await httpGet('/subscriptions', token);
    console.log('   Status:', subsResult.status);
    if (subsResult.status === 200) {
        console.log('   ✅ Subscriptions OK');
    } else {
        console.log('   ❌ Subscriptions FAILED:', subsResult.status);
    }

    console.log('\n=== Tests Complete ===');
}

main().catch(console.error);
