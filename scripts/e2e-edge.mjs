import { chromium } from 'playwright-core';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = 'http://localhost:5175';
const errors = [];

async function join(context, nickname) {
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
  return page;
}

const browser = await chromium.launch({ executablePath: EDGE, headless: true });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  locale: 'zh-CN',
});
const page = await join(context, '评审老师');

console.log('--- time missing ---');
await page.locator('.composer-input').fill('高数作业');
await page.locator('.composer-input').press('Enter');
await page.waitForTimeout(500);
console.log('error:', await page.locator('.dock-error').innerText());
console.log('input retained:', await page.locator('.composer-input').inputValue());
console.log('sheet count:', await page.locator('.sheet-panel').count());
await page.screenshot({ path: 'screenshots/34-time-missing.png' });

console.log('--- too vague ---');
await page.locator('.composer-input').fill('随便说点什么');
await page.locator('.composer-input').press('Enter');
await page.waitForTimeout(400);
console.log('error:', await page.locator('.dock-error').innerText());

console.log('--- past date ---');
await page.locator('.composer-input').fill('昨天交高数作业');
await page.locator('.composer-input').press('Enter');
await page.waitForSelector('.sheet-panel');
await page.waitForTimeout(400);
console.log('warning:', await page.locator('.message.warn').innerText());
console.log('past check visible:', await page.locator('.past-check').isVisible());
const saveButton = page.getByRole('button', { name: '仍然保存' });
console.log('save disabled before:', await saveButton.isDisabled());
await page.locator('.past-check input').check();
console.log('save disabled after:', await saveButton.isDisabled());
await page.screenshot({ path: 'screenshots/35-past-date.png' });
await page.locator('.sheet-head .icon-btn').click();
await page.waitForTimeout(300);

console.log('--- complete animation ---');
const card = page.locator('.task-card').filter({ hasText: '英语预习（改）' }).first();
await card.scrollIntoViewIfNeeded();
console.log('progress before:', await card.locator('.progress-label').innerText());
await card.locator('.check').click();
await page.waitForTimeout(1400);
const doneFold = page.locator('.fold-head').filter({ hasText: '已完成' });
console.log('done fold:', await doneFold.innerText());
await doneFold.click();
await page.waitForTimeout(500);
const doneCard = page
  .locator('.task-card.done')
  .filter({ hasText: '英语预习（改）' })
  .first();
console.log('done card:', (await doneCard.innerText()).replace(/\n/g, ' | '));
await page.screenshot({ path: 'screenshots/36-completed.png' });

console.log('--- notification granted ---');
const notifyContext = await browser.newContext({
  viewport: { width: 390, height: 844 },
  locale: 'zh-CN',
  permissions: ['notifications'],
});
const notifyPage = await join(notifyContext, '评审老师');
await notifyPage.locator('.bottom-nav a[href="/class"]').click();
await notifyPage.waitForTimeout(1000);
console.log('status:', await notifyPage.locator('.reminders-card .card-title span').innerText());
console.log('permission row:', await notifyPage.locator('.permission-row').innerText());
await notifyPage.screenshot({ path: 'screenshots/37-notifications-granted.png' });

console.log('console errors:', errors.length ? errors : 'none');
await browser.close();
