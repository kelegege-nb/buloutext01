import { chromium } from 'playwright-core';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = 'http://localhost:3002';
const errors = [];

const browser = await chromium.launch({ executablePath: EDGE, headless: true });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  locale: 'zh-CN',
});
const page = await context.newPage();
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text());
});
page.on('pageerror', (error) => errors.push(`PAGEERROR: ${error.message}`));

await page.goto(`${BASE}/join`, { waitUntil: 'networkidle' });
await page.getByRole('button', { name: /示例班级/ }).click();
await page.waitForURL('**/board', { timeout: 20000 });
await page.waitForTimeout(700);
await page.locator('.bottom-nav a[href="/class"]').click();
await page.waitForTimeout(700);

console.log('--- edit class ---');
await page.locator('.info-card .edit-link').click();
await page.waitForTimeout(300);
const inputs = page.locator('.class-form input');
console.log('edit form name:', await inputs.nth(0).inputValue());
await inputs.nth(0).fill('软件 2301 · 改');
await page.locator('.class-form .btn-primary').click();
await page.waitForTimeout(900);
console.log('identity:', (await page.locator('.identity-copy').innerText()).replace(/\n/g, ' | '));
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(1100);
console.log('after reload:', (await page.locator('.identity-copy').innerText()).replace(/\n/g, ' | '));

console.log('--- kick member ---');
const kickButtons = page.locator('.kick-btn');
console.log('kick buttons:', await kickButtons.count());
await kickButtons.first().click();
await page.waitForTimeout(300);
console.log('kick sheet:', (await page.locator('.sheet-body').innerText()).replace(/\n/g, ' | '));
await page.screenshot({ path: 'screenshots/49-kick-sheet.png' });
await page.getByRole('button', { name: '确认移除' }).click();
await page.waitForTimeout(1000);
console.log('members after:', await page.locator('.member-row').count());
console.log('info:', (await page.locator('.info-card').innerText()).replace(/\n/g, ' | '));
await page.screenshot({ path: 'screenshots/50-after-kick.png' });

console.log('console errors:', errors.length ? errors : 'none');
await browser.close();
