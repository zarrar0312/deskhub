// Spec 15 live Electron QA & screenshot capture for the 44px Title Bar + DeskHub SVG Wordmark.
import { _electron as electron } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(process.cwd());
const OUT_DIR = path.join(ROOT, 'docs', 'qa', 'titlebar');
fs.mkdirSync(OUT_DIR, { recursive: true });

const checks = [];
function record(name, pass, measured) {
  checks.push({ name, pass, measured });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}  ::  ${JSON.stringify(measured)}`);
}

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deskhub-tb-qa-'));
  let app = null;
  try {
    app = await electron.launch({
      args: [ROOT],
      env: { ...process.env, DESKHUB_ROOT_OVERRIDE: dir },
    });
    await app.evaluate(async ({ BrowserWindow }) => {
      for (let i = 0; i < 60; i += 1) {
        const w = BrowserWindow.getAllWindows()[0];
        if (w && w.isVisible()) return;
        await new Promise((r) => setTimeout(r, 100));
      }
    });
    const page = app.windows()[0];
    await page.waitForSelector('[data-testid="dh-titlebar"]', { timeout: 10000 });
    await page.waitForSelector('.scrim', { timeout: 3000 }).catch(() => {});
    if (await page.locator('.scrim').count()) {
      await page.getByRole('button', { name: 'Continue as Guest' }).click();
      await page.locator('.scrim').waitFor({ state: 'detached', timeout: 4000 }).catch(() => {});
    }

    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0];
      if (w) {
        w.setMinimumSize(800, 500);
        w.setContentSize(1366, 768);
      }
    });
    await page.waitForTimeout(200);

    // Force Light theme first (spec 15 STEP 2)
    await page.evaluate(() => window.deskhub.theme.set('light'));
    await page.evaluate(() => {
      document.documentElement.setAttribute('data-theme', 'light');
      window.localStorage.setItem('deskhub-theme', 'light');
    });
    await page.waitForTimeout(150);

    const measure = () => page.evaluate(() => {
      const tb = document.querySelector('[data-testid="dh-titlebar"]');
      const wm = document.querySelector('[data-testid="dh-titlebar-wordmark"]');
      const strip = document.querySelector('.strip');
      const sbIcon = document.querySelector('.sidebar .nav-item svg');
      const search = document.querySelector('.dh-search-bar');
      const tbr = tb.getBoundingClientRect();
      const wmr = wm.getBoundingClientRect();
      const sr = strip.getBoundingClientRect();
      const sir = sbIcon ? sbIcon.getBoundingClientRect() : null;
      const scr = search ? search.getBoundingClientRect() : null;
      const cs = getComputedStyle(tb);
      const wmCs = getComputedStyle(wm);
      const capHeight = wmr.height * (1490 / 1515);
      return {
        tbHeight: Math.round(tbr.height),
        tbBg: cs.backgroundColor,
        tbBorderBottom: cs.borderBottomWidth,
        tbBoxShadow: cs.boxShadow,
        stripTop: Math.round(sr.top),
        stripBg: getComputedStyle(strip).backgroundColor,
        seamPx: Math.round(sr.top - tbr.bottom),
        wmSize: [Number(wmr.width.toFixed(2)), Number(wmr.height.toFixed(2))],
        wmLeft: Number(wmr.left.toFixed(2)),
        wmTop: Number(wmr.top.toFixed(2)),
        wmCapHeight: Number(capHeight.toFixed(2)),
        capBottomGap: Number((tbr.height - wmr.top - capHeight).toFixed(2)),
        wmColor: wmCs.color,
        sidebarIconLeft: sir ? Number(sir.left.toFixed(2)) : null,
        searchTop: scr ? Math.round(scr.top) : null,
        searchBelowTitleBar: scr ? scr.top >= tbr.bottom : null,
      };
    });

    // Measure EXPANDED sidebar
    const expandedLight = await measure();
    record('Light expanded metrics',
      expandedLight.tbHeight === 44
      && expandedLight.seamPx === 0
      && expandedLight.tbBg === 'rgb(255, 255, 255)'
      && expandedLight.wmColor === 'rgb(17, 20, 24)'
      && Math.abs(expandedLight.wmTop - expandedLight.capBottomGap) <= 1
      && expandedLight.searchBelowTitleBar === true,
      expandedLight,
    );
    await page.screenshot({ path: path.join(OUT_DIR, 'light-variant-A-expanded-100.png') });
    await page.screenshot({ path: path.join(OUT_DIR, 'light-variant-A-crop-100.png'), clip: { x: 0, y: 0, width: 420, height: 140 } });

    // Variant B (16px from edge) screenshot
    await page.evaluate(() => {
      document.querySelector('[data-testid="dh-titlebar"]').style.setProperty('--tb-left', '16px');
    });
    await page.waitForTimeout(80);
    await page.screenshot({ path: path.join(OUT_DIR, 'light-variant-B-16px-crop.png'), clip: { x: 0, y: 0, width: 420, height: 140 } });
    // Restore Variant A
    await page.evaluate(() => {
      document.querySelector('[data-testid="dh-titlebar"]').style.removeProperty('--tb-left');
    });

    // Collapse sidebar & measure icon left X (spec §2: must match collapsed if expanded differs!)
    await page.click('button[aria-label="Collapse sidebar"]');
    await page.waitForTimeout(200);
    const collapsedLight = await measure();
    record('Expanded sidebar icon alignment (<= 1px; collapsed reported)',
      expandedLight.sidebarIconLeft !== null && Math.abs(expandedLight.wmLeft - expandedLight.sidebarIconLeft) <= 1,
      { wmLeft: expandedLight.wmLeft, expandedIconLeft: expandedLight.sidebarIconLeft, collapsedIconLeft: collapsedLight.sidebarIconLeft, collapsedDeltaPx: collapsedLight.sidebarIconLeft !== null ? Number(Math.abs(expandedLight.wmLeft - collapsedLight.sidebarIconLeft).toFixed(2)) : null },
    );
    await page.screenshot({ path: path.join(OUT_DIR, 'light-variant-A-collapsed-100.png') });
    await page.screenshot({ path: path.join(OUT_DIR, 'light-variant-A-collapsed-crop.png'), clip: { x: 0, y: 0, width: 420, height: 140 } });

    // Expand back for scale & dark tests
    await page.click('button[aria-label="Expand sidebar"]');
    await page.waitForTimeout(150);

    // 100%, 125%, 150% wordmark close-up crops
    for (const [label, factor] of [['125', 1.25], ['150', 1.5]]) {
      await page.evaluate((zf) => {
        document.documentElement.style.zoom = String(zf);
      }, factor);
      await page.waitForTimeout(120);
      await page.screenshot({ path: path.join(OUT_DIR, `light-wordmark-${label}.png`), clip: { x: 0, y: 0, width: Math.round(280 * factor), height: Math.round(64 * factor) } });
    }
    await page.evaluate(() => { document.documentElement.style.zoom = '1'; });
    await page.waitForTimeout(100);

    // 900px width overlap check
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0];
      if (w) w.setContentSize(900, 600);
    });
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(OUT_DIR, 'light-900px.png') });

    // Maximized screenshot
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0];
      if (w) w.maximize();
    });
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(OUT_DIR, 'light-maximized.png') });
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0];
      if (w) {
        w.unmaximize();
        w.setContentSize(1366, 768);
      }
    });
    await page.waitForTimeout(150);

    // Dark theme (spec 15 STEP 3)
    await page.evaluate(() => window.deskhub.theme.set('dark'));
    await page.evaluate(() => {
      document.documentElement.setAttribute('data-theme', 'dark');
      window.localStorage.setItem('deskhub-theme', 'dark');
    });
    await page.waitForTimeout(150);
    const darkMetrics = await measure();
    record('Dark theme title bar & wordmark colors (#0A0A0A / #F2F4F7)',
      darkMetrics.tbBg === 'rgb(10, 10, 10)' && darkMetrics.wmColor === 'rgb(242, 244, 247)' && darkMetrics.seamPx === 0,
      darkMetrics,
    );
    await page.screenshot({ path: path.join(OUT_DIR, 'dark-variant-A-100.png') });
    await page.screenshot({ path: path.join(OUT_DIR, 'dark-variant-A-crop.png'), clip: { x: 0, y: 0, width: 420, height: 140 } });

    // Unfocused wordmark opacity 50%
    await page.evaluate(() => {
      window.dispatchEvent(new Event('blur'));
    });
    await page.waitForTimeout(180);
    const unfocusedOpacity = await page.evaluate(() => getComputedStyle(document.querySelector('[data-testid="dh-titlebar-brand"]')).opacity);
    record('Unfocused wordmark opacity is 0.5', unfocusedOpacity === '0.5', { opacity: unfocusedOpacity });
    await page.screenshot({ path: path.join(OUT_DIR, 'dark-unfocused-crop.png'), clip: { x: 0, y: 0, width: 280, height: 64 } });

    // Check window title is "DeskHub"
    const winTitle = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getTitle());
    record('Window title is "DeskHub"', winTitle === 'DeskHub', { winTitle });

    const failed = checks.filter((c) => !c.pass);
    console.log(`\nTITLEBAR QA SUMMARY: ${checks.length - failed.length}/${checks.length} passed.`);
    if (failed.length) {
      console.error('Failed:', failed.map((f) => f.name));
      process.exit(1);
    }
  } finally {
    if (app) await app.close().catch(() => {});
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
