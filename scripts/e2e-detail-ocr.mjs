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
const { page } = await openApp(browser, '学委');

console.log('--- edit form flow ---');
await page.locator('.composer-input').fill('下周三交英语预习');
await page.locator('.composer-input').press('Enter');
await page.waitForSelector('.sheet-panel');
await page.getByRole('button', { name: '改一下' }).click();
await page.waitForTimeout(300);
const titleInput = page.locator('input[placeholder="例如：高数作业"]');
console.log('form title prefilled:', await titleInput.inputValue());
await titleInput.fill('英语预习（改）');
await page.locator('.task-form .btn-primary').click();
await page.waitForTimeout(900);
console.log('edit toast:', (await page.locator('.toast-host').innerText()).replace(/\n/g, ' | '));
console.log(
  'edited card:',
  (await page
    .locator('.task-card')
    .filter({ hasText: '英语预习（改）' })
    .first()
    .innerText()).replace(/\n/g, ' | '),
);

console.log('--- detail + note + delete ---');
await page.locator('.composer-input').fill('下周三交高数读书笔记');
await page.locator('.composer-input').press('Enter');
await page.waitForSelector('.sheet-panel');
await page.getByRole('button', { name: '对，加上' }).click();
await page.waitForTimeout(900);
const card = page.locator('.task-card').filter({ hasText: '高数读书笔记' }).first();
await card.click();
await page.waitForTimeout(600);
await page.locator('.shell-scroll').evaluate((el) => {
  el.scrollTop = el.scrollHeight;
});
await page.waitForTimeout(400);
console.log('detail actions:', (await page.locator('.detail-actions').innerText()).replace(/\n/g, ' | '));
await page.screenshot({ path: 'screenshots/17-detail-lower.png' });

await page.locator('.note-edit').click();
await page.locator('.note-input').fill('老师说下周三可以带电脑');
await page.locator('.note-actions .btn-primary').click();
await page.waitForTimeout(700);
console.log('note:', await page.locator('.note-text').innerText());
await page.screenshot({ path: 'screenshots/18-detail-note.png' });

await page.getByRole('button', { name: '删除任务' }).click();
await page.waitForTimeout(300);
await page.screenshot({ path: 'screenshots/19-delete-sheet.png' });
await page.getByRole('button', { name: '确认删除' }).click();
await page.waitForURL('**/board', { timeout: 10000 });
await page.waitForTimeout(700);
console.log(
  'deleted card count:',
  await page.locator('.task-card').filter({ hasText: '高数读书笔记' }).count(),
);

console.log('--- class lower + toolkit ---');
await page.locator('.bottom-nav a[href="/class"]').click();
await page.waitForTimeout(900);
await page.locator('.shell-scroll').evaluate((el) => {
  el.scrollTop = el.scrollHeight;
});
await page.waitForTimeout(400);
console.log('reminders:', (await page.locator('.reminders-card').innerText()).replace(/\n/g, ' | '));
await page.screenshot({ path: 'screenshots/20-class-lower.png' });

const switches = page.locator('.switch');
console.log('switch before:', await switches.nth(2).getAttribute('class'));
await switches.nth(2).click();
console.log('switch after:', await switches.nth(2).getAttribute('class'));

const tabs = page.locator('.toolkit-tabs button');
console.log('toolkit tabs:', (await page.locator('.toolkit-tabs').innerText()).replace(/\n/g, ' | '));
await tabs.nth(1).click();
await page.waitForTimeout(400);
console.log('deletions log:', (await page.locator('.log-list').innerText()).replace(/\n/g, ' | '));
await page.screenshot({ path: 'screenshots/21-class-toolkit.png' });

console.log('--- OCR ---');
await page.locator('.bottom-nav a[href="/board"]').click();
await page.waitForTimeout(600);
await page.locator('input[type=file]').setInputFiles('screenshots/ocr-input.png');
await page.waitForTimeout(500);
await page.screenshot({ path: 'screenshots/22-ocr-loading.png' });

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

const ocrText = await page.locator('.ocr-text').inputValue();
const ocrError = await page.locator('.ocr-error').innerText().catch(() => '');
console.log('ocr text:', JSON.stringify(ocrText));
console.log('ocr error:', ocrError);
await page.screenshot({ path: 'screenshots/23-ocr-result.png' });

if (ocrText.trim()) {
  await page.getByRole('button', { name: '用它解析' }).click();
  await page.waitForSelector('.sheet-panel');
  await page.waitForTimeout(500);
  console.log('ocr parsed title:', await page.locator('.task-title').innerText());
  console.log('ocr parsed confidence:', await page.locator('.confidence-label').innerText());
  await page.screenshot({ path: 'screenshots/24-ocr-parsed.png' });
}

console.log('console errors:', errors.length ? errors : 'none');
await browser.close();
