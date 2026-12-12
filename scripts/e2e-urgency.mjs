import { chromium } from 'playwright-core';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = 'http://localhost:3002';
const errors = [];

function localDateTime(date) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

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
await page.waitForTimeout(800);

const card = page.locator('.task-card').filter({ hasText: '体育论文' }).first();
await card.scrollIntoViewIfNeeded();
console.log('before:', (await card.innerText()).replace(/\n/g, ' | '));
await card.click();
await page.waitForTimeout(600);

await page.getByRole('button', { name: '编辑任务' }).click();
await page.waitForTimeout(400);
const dueInput = page.locator('.task-form input[type="datetime-local"]');
const newDue = localDateTime(new Date(Date.now() + 3 * 3_600_000));
console.log('new due:', newDue);
await dueInput.fill(newDue);
await page.locator('.task-form .btn-primary').click();
await page.waitForTimeout(1100);
console.log('urgency pill:', await page.locator('.urgency-pill').innerText());
console.log('countdown label:', await page.locator('.cd-label').innerText());
await page.screenshot({ path: 'screenshots/47-urgency-detail.png' });

await page.getByRole('button', { name: '返回' }).click();
await page.waitForTimeout(800);
const cards = page.locator('.task-card');
const count = await cards.count();
let editedIndex = -1;
for (let i = 0; i < count; i += 1) {
  const text = await cards.nth(i).innerText();
  if (text.includes('体育论文')) {
    editedIndex = i;
    console.log('edited card:', text.replace(/\n/g, ' | '));
    const barColor = await cards
      .nth(i)
      .locator('.urgency-bar')
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    console.log('urgency bar:', barColor);
    break;
  }
}
console.log('card index:', editedIndex, 'of', count);
await page.screenshot({ path: 'screenshots/48-urgency-board.png' });

console.log('console errors:', errors.length ? errors : 'none');
await browser.close();
