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
await page.getByRole('button', { name: '创建班级' }).click();
await page.locator('input[placeholder="例如：软件 2301"]').fill('测试班 01');
await page.locator('input[placeholder="例如：示例大学"]').fill('测试大学');
await page.locator('input[placeholder="创建者会拥有管理权限"]').fill('班长');
await page.locator('button.btn-primary.submit').click();
await page.waitForURL('**/board', { timeout: 20000 });
await page.waitForTimeout(900);

console.log('class:', await page.locator('.class-title').innerText());
console.log('setup hint:', await page.locator('.setup-hint').innerText());
console.log('stats:', (await page.locator('.stat-strip').innerText()).replace(/\n/g, ' | '));
console.log('empty:', (await page.locator('.empty-state').innerText()).replace(/\n/g, ' | '));
await page.screenshot({ path: 'screenshots/28-newclass-empty.png' });

await page.getByRole('button', { name: '下周三交高数作业' }).click();
await page.waitForSelector('.sheet-panel');
await page.waitForTimeout(400);
console.log('parse sheet title:', await page.locator('.sheet-title').innerText());
console.log('no course hint:', await page.locator('.no-courses').innerText());
console.log(
  'confirm disabled:',
  await page.getByRole('button', { name: '对，加上' }).isDisabled(),
);
await page.screenshot({ path: 'screenshots/29-newclass-parse-no-course.png' });
await page.locator('.sheet-head .icon-btn').click();
await page.waitForTimeout(300);

await page.locator('.setup-link').click();
await page.waitForTimeout(700);
await page.getByRole('button', { name: '添加课程' }).click();
await page.waitForTimeout(300);
const inputs = page.locator('.course-form input');
await inputs.nth(0).fill('高等数学');
await inputs.nth(1).fill('陈老师');
await inputs.nth(2).fill('A301');
await page.locator('.course-form select').selectOption('3');
await inputs.nth(3).fill('08:00');
await inputs.nth(4).fill('09:40');
await page.screenshot({ path: 'screenshots/30-newclass-course-form.png' });
await page.getByRole('button', { name: '加进课表' }).click();
await page.waitForTimeout(900);
console.log('course toast:', (await page.locator('.toast-host').innerText()).replace(/\n/g, ' | '));
console.log('course cells:', await page.locator('.course-cell').count());
await page.screenshot({ path: 'screenshots/31-newclass-timetable.png' });

await page.locator('.bottom-nav a[href="/board"]').click();
await page.waitForTimeout(700);
console.log('setup hint after course:', await page.locator('.setup-hint').count());

await page.getByRole('button', { name: '下周三交高数作业' }).click();
await page.waitForSelector('.sheet-panel');
await page.waitForTimeout(400);
console.log('matched title:', await page.locator('.task-title').innerText());
console.log('matched confidence:', await page.locator('.confidence-label').innerText());
await page.screenshot({ path: 'screenshots/32-newclass-parse-matched.png' });
await page.getByRole('button', { name: '对，加上' }).click();
await page.waitForTimeout(900);
console.log('first task toast:', (await page.locator('.toast-host').innerText()).replace(/\n/g, ' | '));
console.log(
  'first task card:',
  (await page.locator('.task-card').first().innerText()).replace(/\n/g, ' | '),
);
await page.screenshot({ path: 'screenshots/33-newclass-first-task.png' });

console.log('console errors:', errors.length ? errors : 'none');
await browser.close();
