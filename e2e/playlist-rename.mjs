// E2E: renaming a playlist (Save button, and saving when leaving) persists. Requires `npm run build`.
import { chromium } from 'playwright-core';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startStaticServer } from './static-server.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { server, port } = await startStaticServer(path.join(root, 'out', 'app'), 0);
let browser;
try {
  browser = await chromium.launch();
} catch {
  browser = await chromium.launch({ channel: 'chrome' });
}
const page = await (await browser.newContext({ viewport: { width: 412, height: 915 } })).newPage();
const errs = [];
page.on('pageerror', (e) => errs.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
let fail = 0;
const check = (n, ok, d = '') => {
  if (!ok) fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  -> ' + d : ''}`);
};
await page.goto(`http://127.0.0.1:${port}/`);
await page.locator('#tab-library').click();
await page.locator('#view-playlist').click();
await page.locator('#playlist-new').click();
const title = page.locator('#playlist-title');
await title.fill('Latihan Natal');
await page.locator('.savename').click();
await page.waitForTimeout(400);
check('Save button renames', (await title.inputValue()) === 'Latihan Natal');
await page.locator('.back').click();
check('list shows new name', (await page.locator('#playlist-list').innerText()).includes('Latihan Natal'));
await page.reload();
await page.locator('#tab-library').click();
await page.locator('#view-playlist').click();
check('name survives reload', (await page.locator('#playlist-list').innerText()).includes('Latihan Natal'));
await page.locator('#playlist-list button').first().click();
await page.locator('#playlist-title').fill('Dua');
await page.locator('.back').click();
await page.waitForTimeout(400);
check('leaving saves typed name', (await page.locator('#playlist-list').innerText()).includes('Dua'));
check('no page errors', errs.length === 0, errs.join(' | '));
await browser.close();
server.close();
process.exit(fail ? 1 : 0);
