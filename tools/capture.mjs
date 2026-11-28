// Dev-only: takes the four real screenshots, each a 1280x720 JPEG render of game/.
// Run `node serve.ts` first, then: node tools/capture.mjs
import { createRequire } from 'node:module';
import { mkdirSync, statSync, readdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');

const shots = [
  { name: '1-garden.jpg', scene: 'farm' },
  { name: '2-bridge.jpg', scene: 'build' },
  { name: '3-fall.jpg', scene: 'fall' },
  { name: '4-title.jpg', scene: 'title' },
];

mkdirSync('screenshots', { recursive: true });
const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('pageerror', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('console error', m.text()); });

for (const shot of shots) {
  await page.goto(`http://localhost:8080/?shot=${shot.scene}&seed=11`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 30000 });
  await page.waitForTimeout(450);
  await page.screenshot({ path: `screenshots/${shot.name}`, type: 'jpeg', quality: 84 });
  console.log(shot.name, statSync(`screenshots/${shot.name}`).size, 'bytes');
}
await browser.close();
console.log('files:', readdirSync('screenshots').join(', '));
