import { chromium } from 'playwright-core';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = 'http://localhost:5175';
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
await page.waitForTimeout(600);

console.log('--- parse flow ---');
await page.locator('.composer-input').fill('下周三交高数作业');
await page.locator('.composer-input').press('Enter');
await page.waitForSelector('.sheet-panel', { timeout: 8000 });
await page.waitForTimeout(400);
console.log('sheet title:', await page.locator('.sheet-title').innerText());
console.log('task title:', await page.locator('.task-title').innerText());
console.log('confidence:', await page.locator('.confidence-label').innerText());
await page.screenshot({ path: 'screenshots/03-parse-sheet.png' });

await page.getByRole('button', { name: '对，加上' }).click();
await page.waitForTimeout(1200);
console.log('toast:', (await page.locator('.toast-host').innerText().catch(() => '')).replace(/\n/g, ' | '));
console.log('sheet closed:', (await page.locator('.sheet-panel').count()) === 0);

const newCard = page.locator('.task-card').filter({ hasText: '12月9日' }).first();
console.log('new card count:', await newCard.count());
console.log('new card text:', (await newCard.innerText()).replace(/\n/g, ' | '));
await page.screenshot({ path: 'screenshots/04-board-after-add.png' });

console.log('--- detail flow ---');
await newCard.click();
await page.waitForTimeout(700);
console.log('detail url:', page.url());
console.log('detail title:', await page.locator('.detail-title').innerText());
console.log('countdown:', (await page.locator('.cd-row').innerText()).replace(/\n/g, ' '));
console.log('meta:', (await page.locator('.meta-card').innerText()).replace(/\n/g, ' | '));
await page.screenshot({ path: 'screenshots/05-detail.png' });

const overflow = await page.evaluate(() => ({
  scrollWidth: document.documentElement.scrollWidth,
  innerWidth: window.innerWidth,
}));
console.log('detail overflow:', JSON.stringify(overflow));
console.log('console errors:', errors.length ? errors : 'none');
await browser.close();
