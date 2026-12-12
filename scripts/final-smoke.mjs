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

await page.goto(`${BASE}/board`, { waitUntil: 'networkidle' });
await page.waitForTimeout(700);
console.log('direct /board ->', page.url());

await page.getByRole('button', { name: /示例班级/ }).click();
await page.waitForURL('**/board', { timeout: 20000 });
await page.waitForTimeout(900);
console.log('class:', await page.locator('.class-title').innerText());
console.log('stats:', (await page.locator('.stat-strip').innerText()).replace(/\n/g, ' | '));
console.log('members:', await page.locator('.identity').innerText());
console.log('cards:', await page.locator('.task-card').count());
console.log('done fold:', (await page.locator('.fold-head').filter({ hasText: '已完成' }).innerText()).replace(/\n/g, ' '));
await page.screenshot({ path: 'screenshots/51-final-board.png' });

await page.locator('.bottom-nav a[href="/report"]').click();
await page.waitForTimeout(900);
console.log('report:', (await page.locator('.report-grid').innerText()).replace(/\n/g, ' | '));
await page.screenshot({ path: 'screenshots/52-final-report.png' });

await page.locator('.bottom-nav a[href="/class"]').click();
await page.waitForTimeout(800);
console.log('member rows:', await page.locator('.member-row').count());
console.log('toolkit:', (await page.locator('.toolkit-tabs').innerText()).replace(/\n/g, ' | '));
await page.screenshot({ path: 'screenshots/53-final-class.png' });

console.log('console errors:', errors.length ? errors : 'none');
await browser.close();
