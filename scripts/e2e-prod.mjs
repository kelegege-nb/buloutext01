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

await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
await page.waitForURL('**/join', { timeout: 10000 });
console.log('join title:', await page.locator('.wordmark').innerText());
await page.screenshot({ path: 'screenshots/40-prod-join.png' });

await page.getByRole('button', { name: /示例班级/ }).click();
await page.waitForURL('**/board', { timeout: 20000 });
await page.waitForTimeout(1000);
console.log('class:', await page.locator('.class-title').innerText());
console.log('creator:', await page.locator('.creator').first().innerText());
console.log('stats:', (await page.locator('.stat-strip').innerText()).replace(/\n/g, ' | '));
console.log('cards:', await page.locator('.task-card').count());
console.log('done fold:', await page.locator('.fold-head').filter({ hasText: '已完成' }).innerText());
await page.screenshot({ path: 'screenshots/41-prod-board.png' });

await page.locator('.bottom-nav a[href="/report"]').click();
await page.waitForTimeout(1000);
console.log('report:', (await page.locator('.report-grid').innerText()).replace(/\n/g, ' | '));
await page.screenshot({ path: 'screenshots/42-prod-report.png' });

await page.locator('.bottom-nav a[href="/class"]').click();
await page.waitForTimeout(900);
console.log('members:', await page.locator('.member-row').count());
console.log('toolkit:', (await page.locator('.toolkit-tabs').innerText()).replace(/\n/g, ' | '));
await page.locator('.shell-scroll').evaluate((el) => {
  el.scrollTop = el.scrollHeight;
});
await page.waitForTimeout(400);
await page.screenshot({ path: 'screenshots/43-prod-class.png' });

await page.locator('.bottom-nav a[href="/timetable"]').click();
await page.waitForTimeout(700);
console.log('course cells:', await page.locator('.course-cell').count());
await page.screenshot({ path: 'screenshots/44-prod-timetable.png' });

console.log('--- production OCR ---');
await page.locator('.bottom-nav a[href="/board"]').click();
await page.waitForTimeout(500);
await page.locator('input[type=file]').setInputFiles('screenshots/ocr-input.png');
await page.waitForFunction(
  () => {
    const textarea = document.querySelector('.ocr-text');
    const error = document.querySelector('.ocr-error');
    return (
      (textarea && textarea.value.trim().length > 0) ||
      (error && error.textContent.trim().length > 0)
    );
  },
  { timeout: 120000 },
);
console.log('ocr:', JSON.stringify(await page.locator('.ocr-text').inputValue()));
await page.getByRole('button', { name: '用它解析' }).click();
await page.waitForSelector('.sheet-panel');
await page.waitForTimeout(400);
console.log('ocr parsed:', await page.locator('.task-title').innerText());
await page.screenshot({ path: 'screenshots/45-prod-ocr.png' });
await page.locator('.sheet-head .icon-btn').click();

console.log('--- desktop ---');
const desktopContext = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  locale: 'zh-CN',
});
const desktopPage = await desktopContext.newPage();
await desktopPage.goto(`${BASE}/join`, { waitUntil: 'networkidle' });
await desktopPage.getByRole('button', { name: /示例班级/ }).click();
await desktopPage.waitForURL('**/board', { timeout: 20000 });
await desktopPage.waitForTimeout(800);
await desktopPage.screenshot({ path: 'screenshots/46-prod-desktop.png' });
const frame = await desktopPage.locator('.app-frame').boundingBox();
console.log('desktop frame:', JSON.stringify(frame));

console.log('console errors:', errors.length ? errors : 'none');
await browser.close();
