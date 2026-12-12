import { chromium } from 'playwright-core';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = 'http://localhost:5175';
const errors = [];

async function openApp(browser, nickname, viewport = { width: 390, height: 844 }) {
  const context = await browser.newContext({ viewport, locale: 'zh-CN' });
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

async function overflow(page, label) {
  const result = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  console.log(`${label} overflow:`, JSON.stringify(result));
}

const browser = await chromium.launch({ executablePath: EDGE, headless: true });
const { page } = await openApp(browser, '评审老师');

console.log('--- timetable ---');
await page.locator('.bottom-nav a[href="/timetable"]').click();
await page.waitForTimeout(700);
console.log('day columns:', await page.locator('.day-col').count());
console.log('course cells:', await page.locator('.course-cell').count());
await overflow(page, 'timetable');
await page.screenshot({ path: 'screenshots/09-timetable.png' });

await page.locator('.course-cell').filter({ hasText: '大学物理' }).first().click();
await page.waitForTimeout(500);
console.log('add task sheet:', await page.locator('.sheet-title').innerText());
await page.screenshot({ path: 'screenshots/10-timetable-add.png' });
await page.locator('.task-form .btn-primary').click();
await page.waitForTimeout(900);
console.log('add task toast:', (await page.locator('.toast-host').innerText()).replace(/\n/g, ' | '));
console.log('sheet closed:', (await page.locator('.sheet-panel').count()) === 0);

console.log('--- import ---');
await page.getByRole('button', { name: '粘贴导入' }).click();
await page.waitForTimeout(400);
await page.locator('.example-link').click();
console.log('import count text:', await page.locator('.import-count').innerText());
await page.locator('.sheet-footer .btn-primary').click();
await page.waitForTimeout(900);
console.log('import toast:', (await page.locator('.toast-host').innerText()).replace(/\n/g, ' | '));
await page.screenshot({ path: 'screenshots/11-timetable-import.png' });

console.log('--- report ---');
await page.locator('.bottom-nav a[href="/report"]').click();
await page.waitForTimeout(1000);
console.log('report class:', await page.locator('.report-class').innerText());
console.log('report stats:', (await page.locator('.report-grid').innerText()).replace(/\n/g, ' | '));
await overflow(page, 'report');
await page.screenshot({ path: 'screenshots/12-report.png' });

await page.getByRole('button', { name: '生成周报图片' }).click();
await page.waitForSelector('.report-image', { timeout: 20000 });
await page.waitForTimeout(500);
const imageInfo = await page.locator('.report-image').evaluate((img) => ({
  width: img.naturalWidth,
  height: img.naturalHeight,
}));
console.log('report image:', JSON.stringify(imageInfo));
await page.screenshot({ path: 'screenshots/13-report-image.png' });
await page.locator('.sheet-head .icon-btn').click();

console.log('--- class ---');
await page.locator('.bottom-nav a[href="/class"]').click();
await page.waitForTimeout(700);
console.log('class code:', await page.locator('.code').first().innerText());
console.log('members:', await page.locator('.member-row').count());
await overflow(page, 'class');
await page.screenshot({ path: 'screenshots/14-class.png' });

console.log('--- creator class ---');
const creator = await openApp(browser, '学委');
await creator.page.locator('.bottom-nav a[href="/class"]').click();
await creator.page.waitForTimeout(900);
console.log('creator badge:', await creator.page.locator('.creator-badge').first().innerText());
console.log('toolkit tabs:', (await creator.page.locator('.toolkit-tabs').innerText()).replace(/\n/g, ' | '));
console.log('audit rows:', await creator.page.locator('.log-row').count());
await creator.page.screenshot({ path: 'screenshots/15-class-creator.png' });

console.log('--- desktop ---');
const desktop = await openApp(browser, '评审老师', { width: 1440, height: 900 });
const frame = await desktop.page.locator('.app-frame').boundingBox();
console.log('desktop frame:', JSON.stringify(frame));
console.log('desktop body width:', await desktop.page.evaluate(() => document.body.scrollWidth));
await desktop.page.screenshot({ path: 'screenshots/16-desktop.png' });

console.log('console errors:', errors.length ? errors : 'none');
await browser.close();
