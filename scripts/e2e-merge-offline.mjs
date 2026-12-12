import { chromium } from 'playwright-core';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = 'http://localhost:5175';
const errors = [];

async function join(browser, nickname) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: 'zh-CN',
  });
  const page = await context.newPage();
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`[${nickname}] ${msg.text()}`);
  });
  page.on('pageerror', (error) => errors.push(`[${nickname}] PAGEERROR: ${error.message}`));

  await page.goto(`${BASE}/join`, { waitUntil: 'networkidle' });
  await page.locator('.code-input').fill('202601');
  await page.locator('.field-input[placeholder="用班里认识你的名字"]').fill(nickname);
  await page.locator('button.btn-primary.submit').click();
  await page.waitForURL('**/board', { timeout: 20000 });
  await page.waitForTimeout(500);
  return { context, page };
}

const browser = await chromium.launch({ executablePath: EDGE, headless: true });

console.log('--- merge flow ---');
const a = await join(browser, '评审老师');
await a.page.locator('.composer-input').fill('下周三交高数预习');
await a.page.locator('.composer-input').press('Enter');
await a.page.waitForSelector('.sheet-panel');
await a.page.getByRole('button', { name: '对，加上' }).click();
await a.page.waitForTimeout(900);
const createdCard = a.page.locator('.task-card').filter({ hasText: '高数预习' }).first();
console.log('A created card:', (await createdCard.innerText()).replace(/\n/g, ' | '));

const b = await join(browser, '林一');
await b.page.locator('.composer-input').fill('高数预习下周三截止');
await b.page.locator('.composer-input').press('Enter');
await b.page.waitForSelector('.sheet-panel');
await b.page.getByRole('button', { name: '对，加上' }).click();
await b.page.waitForTimeout(900);
console.log('B toast:', (await b.page.locator('.toast-host').innerText()).replace(/\n/g, ' | '));
const mergedCard = b.page.locator('.task-card').filter({ hasText: '高数预习' }).first();
console.log('B card:', (await mergedCard.innerText()).replace(/\n/g, ' | '));
await b.page.screenshot({ path: 'screenshots/06-merged.png' });

console.log('--- offline flow ---');
await b.context.setOffline(true);
await b.page.waitForTimeout(500);
console.log('offline strip:', await b.page.locator('.offline-strip').isVisible());
await b.page.locator('.composer-input').fill('下周五交线性代数作业');
await b.page.locator('.composer-input').press('Enter');
await b.page.waitForSelector('.sheet-panel');
await b.page.getByRole('button', { name: '对，加上' }).click();
await b.page.waitForTimeout(700);
const pendingCard = b.page.locator('.task-card').filter({ hasText: '待同步' }).first();
console.log('pending card:', (await pendingCard.innerText()).replace(/\n/g, ' | '));
await b.page.screenshot({ path: 'screenshots/07-offline-pending.png' });

await b.context.setOffline(false);
await b.page.waitForTimeout(2600);
console.log('after online pending count:', await b.page.locator('.task-card').filter({ hasText: '待同步' }).count());
const syncedCard = b.page.locator('.task-card').filter({ hasText: '线性代数作业' }).first();
console.log('synced card:', (await syncedCard.innerText()).replace(/\n/g, ' | '));
await b.page.screenshot({ path: 'screenshots/08-online-synced.png' });

console.log('console errors:', errors.length ? errors : 'none');
await browser.close();

