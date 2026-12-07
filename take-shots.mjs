// Take Merapi Cup's screenshots: open game/ in headless Chrome at
// 1280x480, wait for the staged scene to paint (window.__shotReady),
// save a JPEG. Usage: node take-shots.mjs <port>
import { chromium } from 'playwright-core';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ENTRY = resolve('/home/hatch/workspace/makefun/best-soccer-game-20261207-1600-entry');
const port = process.argv[2] ?? '8080';
const shots = JSON.parse(readFileSync(join(ENTRY, 'shots.json'), 'utf8'));
const executablePath = '/home/hatch/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell';

mkdirSync(join(ENTRY, 'screenshots'), { recursive: true });
const browser = await chromium.launch({ executablePath, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'] });
for (const shot of shots) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 480 } });
  page.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE ERROR:', m.text()); });
  page.on('pageerror', (e) => console.log('PAGE ERROR:', String(e)));
  const url = `http://localhost:${port}/${shot.query}`;
  await page.goto(url, { waitUntil: 'load' });
  try {
    await page.waitForFunction(() => window.__shotReady === true, { timeout: 20000 });
  } catch {
    console.log(`${shot.name}: __shotReady never set — saving what is there`);
  }
  await page.waitForTimeout(300);
  const out = join(ENTRY, 'screenshots', shot.name);
  await page.screenshot({ path: out, type: 'jpeg', quality: 82 });
  console.log(`${shot.name}: saved -> ${out}`);
  await page.close();
}
await browser.close();
console.log('done');
