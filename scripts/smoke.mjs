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
await page.waitForTimeout(600);
console.log('join url:', page.url());
console.log('join h1:', await page.locator('h1.wordmark').innerText());
await page.screenshot({ path: 'screenshots/01-join.png' });

await page.getByRole('button', { name: /示例班级/ }).click();
await page.waitForURL('**/board', { timeout: 20000 });
await page.waitForTimeout(1200);

console.log('board url:', page.url());
console.log('class title:', await page.locator('.class-title').innerText());
console.log('stats:', (await page.locator('.stat-strip').innerText()).replace(/\n/g, ' | '));
console.log('cards:', await page.locator('.task-card').count());

const overflow = await page.evaluate(() => ({
  scrollWidth: document.documentElement.scrollWidth,
  innerWidth: window.innerWidth,
  bodyWidth: document.body.scrollWidth,
  frameWidth: document.querySelector('.app-frame')?.getBoundingClientRect().width,
}));
console.log('overflow:', JSON.stringify(overflow));
console.log('identity:', await page.evaluate(() => localStorage.getItem('bulou.identity.v1')));

await page.screenshot({ path: 'screenshots/02-board.png' });

console.log('console errors:', errors.length ? errors : 'none');
await browser.close();
