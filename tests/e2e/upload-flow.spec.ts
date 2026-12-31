import { expect, test } from '@playwright/test';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';


// Serve the production build (dist/) through route interception so the
// test needs no dev server or network. Run `npm run build` first.
async function openApp(page: import('@playwright/test').Page) {
  await page.route('http://app.local/**', async (route) => {
    const url = new URL(route.request().url());
    const rel = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    const file = path.resolve('dist', rel);
    if (!existsSync(file)) return route.fulfill({ status: 404, body: 'not found' });
    const type = rel.endsWith('.js') ? 'text/javascript' : rel.endsWith('.css') ? 'text/css' : 'text/html';
    return route.fulfill({ status: 200, contentType: type, body: readFileSync(file) });
  });
  await page.goto('http://app.local/');
}

test('uploading a 2D DXF converts it to a 3D walkthrough', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(String(err)));

  await openApp(page);
  await expect(page.getByText('Upload DXF file')).toBeVisible();

  // Upload the sample 2D plan exactly like a user would.
  await page.setInputFiles('#file', path.resolve('samples/sample-house-30x20.dxf'));

  // 2D confirmation step: exact plan size and counts from the file.
  await expect(page.locator('#confirmSection')).toBeVisible();
  await expect(page.locator('#stats')).toContainText('30.0′ × 20.0′');
  await expect(page.locator('#stats')).toContainText('Walls: 8');
  await expect(page.locator('#stats')).toContainText('Doors: 5');
  await expect(page.locator('#stats')).toContainText('Windows: 6');
  await page.screenshot({ path: 'test-results/01-2d-confirm.png' });

  // Generate the 3D walkthrough.
  await page.click('#generate');
  await expect(page.locator('#toolbar')).toBeVisible();
  await expect(page.locator('#empty')).toBeHidden();
  await page.waitForTimeout(1500); // let WebGL render frames
  await page.screenshot({ path: 'test-results/02-3d-exterior.png' });

  // Dollhouse mode (roof off).
  await page.click('button[data-mode="dollhouse"]');
  await page.waitForTimeout(800);
  await page.screenshot({ path: 'test-results/03-3d-dollhouse.png' });

  // Walk mode + WASD movement.
  await page.click('button[data-mode="walk"]');
  await page.waitForTimeout(500);
  await page.keyboard.down('w');
  await page.waitForTimeout(1200);
  await page.keyboard.up('w');
  await page.screenshot({ path: 'test-results/04-3d-walk.png' });

  // Exported HouseConfig must carry the exact plan geometry.
  // Capture the exported JSON blob (sandboxed Chromium cancels downloads).
  await page.evaluate(() => {
    const w = window as unknown as { __exportedJson?: string };
    const original = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (blob: Blob) => {
      blob.text().then((text) => { w.__exportedJson = text; });
      return original(blob);
    };
  });
  await page.click('#downloadJson');
  await page.waitForFunction(() => (window as unknown as { __exportedJson?: string }).__exportedJson);
  const exported = await page.evaluate(() => (window as unknown as { __exportedJson?: string }).__exportedJson);
  const config = JSON.parse(exported!);
  expect(config.site.buildingWidth).toBe(30);
  expect(config.site.buildingDepth).toBe(20);
  expect(config.walls.length).toBeGreaterThanOrEqual(8);
  expect(config.openings).toHaveLength(11);
  expect(config.rooms.map((r: { name: string }) => r.name)).toContain('LIVING');

  expect(errors, `console/page errors: ${errors.join(' | ')}`).toEqual([]);
});

test('sample plan button runs the same flow without a file', async ({ page }) => {
  await openApp(page);
  await page.click('#sample');
  await expect(page.locator('#stats')).toContainText('30.0′ × 20.0′');
  await page.click('#generate');
  await expect(page.locator('#toolbar')).toBeVisible();
});
