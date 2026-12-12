import { chromium } from 'playwright-core';

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE = 'http://localhost:5175';
const errors = [];

async function openApp(browser, nickname) {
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
const { page } = await openApp(browser, '评审老师');

console.log('--- OCR retry ---');
await page.locator('input[type=file]').setInputFiles('screenshots/ocr-input.png');
await page.waitForTimeout(400);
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
console.log('ocr text:', JSON.stringify(await page.locator('.ocr-text').inputValue()));
console.log('ocr error:', await page.locator('.ocr-error').innerText().catch(() => ''));
await page.getByRole('button', { name: '用它解析' }).click();
await page.waitForSelector('.sheet-panel');
await page.waitForTimeout(500);
console.log('parsed title:', await page.locator('.task-title').innerText());
console.log('parsed confidence:', await page.locator('.confidence-label').innerText());
await page.screenshot({ path: 'screenshots/25-ocr-parsed-clean.png' });
await page.locator('.sheet-head .icon-btn').click();
await page.waitForTimeout(300);

console.log('--- swipe report ---');
const row = page.locator('.swipe-row').first();
const box = await row.boundingBox();
if (box) {
  const startX = box.x + box.width - 40;
  const y = box.y + Math.min(70, box.height / 2);
  await page.mouse.move(startX, y);
  await page.mouse.down();
  await page.mouse.move(startX - 210, y, { steps: 12 });
  await page.mouse.up();
  await page.waitForTimeout(500);
}
console.log('report action visible:', await page.locator('.swipe-action.report').first().isVisible());
await page.locator('.swipe-action.report').first().click();
await page.waitForTimeout(400);
console.log('report sheet title:', await page.locator('.sheet-title').innerText());
await page.screenshot({ path: 'screenshots/26-report-sheet.png' });
await page.locator('.reason-chip').filter({ hasText: '时间不对' }).click();
await page.getByRole('button', { name: '提交举报' }).click();
await page.waitForTimeout(700);
console.log('report toast:', (await page.locator('.toast-host').innerText()).replace(/\n/g, ' | '));

console.log('--- detail due line ---');
const editCard = page.locator('.task-card').filter({ hasText: '英语预习（改）' }).first();
await editCard.scrollIntoViewIfNeeded();
await editCard.click();
await page.waitForTimeout(600);
console.log('due line:', await page.locator('.due-line').innerText());
await page.screenshot({ path: 'screenshots/27-detail-due-line.png' });

console.log('--- reload persistence ---');
await page.reload({ waitUntil: 'networkidle' });
await page.waitForTimeout(1200);
console.log('reload url:', page.url());
console.log('reload class:', await page.locator('.class-title').innerText().catch(() => 'not board'));

console.log('console errors:', errors.length ? errors : 'none');
await browser.close();
