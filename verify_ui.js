const { chromium } = require('playwright');
const path = require('path');

async function run() {
    console.log('Launching browser...');
    const browser = await chromium.launch({ headless: true });
    
    // Create isolated context to avoid any leftover service workers
    const context = await browser.newContext({
        viewport: { width: 1280, height: 800 }
    });
    
    const page = await context.newPage();
    
    console.log('Navigating to login page...');
    await page.goto('http://localhost:30020/login');
    await page.waitForLoadState('networkidle');
    
    console.log('Filling credentials...');
    await page.fill('input[type="email"]', 'admin@lingua.com');
    await page.fill('input[type="password"]', 'Admin123!');
    
    console.log('Submitting login form...');
    await page.click('button[type="submit"]');
    
    console.log('Waiting for dashboard navigation...');
    await page.waitForURL('**/dashboard', { timeout: 15000 });
    await page.waitForLoadState('networkidle');
    
    console.log('Injecting script to clear all service workers and caches...');
    await page.evaluate(async () => {
        // Unregister service workers
        if (navigator.serviceWorker) {
            const regs = await navigator.serviceWorker.getRegistrations();
            for (let reg of regs) {
                await reg.unregister();
                console.log('Unregistered SW:', reg.scope);
            }
        }
        // Delete caches
        if (window.caches) {
            const keys = await caches.keys();
            for (let key of keys) {
                await caches.delete(key);
                console.log('Deleted Cache:', key);
            }
        }
    });
    
    console.log('Reloading the page to load fresh assets from server...');
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(3000); // Wait for animations / charts
    
    console.log('Verifying card titles...');
    const cardTitles = await page.$$eval('h3, span, p, h2', (elements) => {
        return elements
            .map(el => el.textContent.trim())
            .filter(text => text.includes('cole') || text.includes('affaires') || text.includes('trique') || text.includes('jour'));
    });
    
    console.log('Found texts on page matching verification:', cardTitles);
    
    const screenshotPath = path.resolve(__dirname, 'dashboard_correct_accents.png');
    console.log(`Saving screenshot to: ${screenshotPath}`);
    await page.screenshot({ path: screenshotPath, fullPage: true });
    
    await browser.close();
    console.log('Verification finished successfully.');
}

run().catch(err => {
    console.error('Error during verification:', err);
    process.exit(1);
});
