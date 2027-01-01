// Live Electron Playwright QA & screenshot verification for DeskHub Home v2 (08-acceptance.md).
import { _electron as electron } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(process.cwd());
const OUT_DIR = path.join(ROOT, 'docs', 'qa', 'home-v2');
fs.mkdirSync(OUT_DIR, { recursive: true });

const checks = [];
function record(name, pass, measured) {
  checks.push({ name, pass, measured });
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${name}  ::  ${JSON.stringify(measured)}`);
}

async function main() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deskhub-home-v2-qa-'));
  let app = null;
  const consoleErrors = [];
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
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    await page.waitForSelector('[data-testid="dh-home-v2"]', { timeout: 12000 }).catch((err) => {
      console.error('Console errors before timeout:', consoleErrors);
      throw err;
    });
    // Dismiss first launch sign-in modal if open
    if (await page.locator('.scrim').count()) {
      const guestBtn = page.getByRole('button', { name: 'Continue as Guest' });
      if (await guestBtn.count()) {
        await guestBtn.click();
        await page.locator('.scrim').waitFor({ state: 'detached', timeout: 4000 }).catch(() => {});
      }
    }

    // Set exact design window size: 1536 x 816 & light theme
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0];
      if (w) {
        w.setMinimumSize(800, 500);
        w.setContentSize(1536, 816);
      }
    });
    await page.evaluate(() => window.deskhub.theme.set('light'));
    await page.evaluate(() => {
      document.documentElement.setAttribute('data-theme', 'light');
      window.localStorage.setItem('deskhub-theme', 'light');
    });
    await page.waitForTimeout(350);

    // 1. Capture default Home v2 at 1536x816
    await page.screenshot({ path: path.join(OUT_DIR, '01-home-rest-1536x816.png') });

    // Measure exact geometry
    const m = await page.evaluate(() => {
      const r = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const b = el.getBoundingClientRect();
        return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height), right: Math.round(b.right), bottom: Math.round(b.bottom), cx: Math.round(b.left + b.width / 2), cy: Math.round(b.top + b.height / 2) };
      };
      const cards = Array.from(document.querySelectorAll('.dh-card')).map((el) => {
        const b = el.getBoundingClientRect();
        return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) };
      });
      const railIcons = ['home', 'platform', 'library', 'local-ai', 'ai-models', 'theme', 'settings', 'account'].map((id) => ({
        id,
        ...r(`[data-testid="dh-rail-${id}"]`),
      }));
      const fontsLoaded = Array.from(document.fonts).filter((f) => f.status === 'loaded').map((f) => `${f.family}:${f.weight}`);
      return {
        winW: window.innerWidth,
        winH: window.innerHeight,
        tb: r('[data-testid="dh-titlebar"]'),
        rail: r('[data-testid="dh-side-rail"]'),
        panel: r('.dh-white-panel'),
        search: r('[data-testid="toolbox-search-bar"]'),
        bell: r('[data-testid="dh-home-bell"]'),
        refresh: r('[data-testid="p1-refresh-btn"]'),
        greeting: r('[data-testid="dh-greeting-title"]'),
        continueCard: r('[data-testid="dh-continue-card"]'),
        tabs: r('[data-testid="dh-tabs-bar"]'),
        hint: r('[data-testid="dh-hint-row"]'),
        firstCard: cards[0] || null,
        secondCard: cards[1] || null,
        seventhCard: cards[6] || null,
        cardCount: cards.length,
        railIcons,
        fontsLoaded: Array.from(new Set(fontsLoaded)),
      };
    });

    record('Shell frame (tb=44, rail=56, panel=56..1528, 44..808)',
      m.tb.h === 44 && m.rail.w === 56 && m.panel.x === 56 && m.panel.y === 44 && m.panel.right === 1528 && m.panel.bottom === 808,
      { tb: m.tb, rail: m.rail, panel: m.panel },
    );

    const expectedTopCenters = [72, 120, 168, 216, 264];
    const iconYMatch = expectedTopCenters.every((y, i) => Math.abs(m.railIcons[i].cy - y) <= 1)
      && Math.abs(m.railIcons[5].cy - (m.winH - 118)) <= 1
      && Math.abs(m.railIcons[6].cy - (m.winH - 70)) <= 1
      && Math.abs(m.railIcons[7].cy - (m.winH - 22)) <= 1;
    record('Rail icon centers exact (72/120/168/216/264 & H-118/H-70/H-22)',
      iconYMatch,
      m.railIcons.map((i) => ({ id: i.id, cx: i.cx, cy: i.cy })),
    );

    record('Search bar 560x56 at y=60 centered within 1px of window center',
      m.search.w === 560 && m.search.h === 56 && m.search.y === 60 && Math.abs(m.search.cx - m.winW / 2) <= 1,
      { search: m.search, winCenter: m.winW / 2 },
    );

    record('Top row y=176 h=192 w=608 & card row 1 y=440, 192x144, gap=16, no scrollbar',
      m.continueCard.x === 152 && m.continueCard.y === 176 && m.continueCard.w === 608 && m.continueCard.h === 192
      && m.firstCard && m.firstCard.x === 152 && m.firstCard.y === 440 && m.firstCard.w === 192 && m.firstCard.h === 144
      && m.secondCard && m.secondCard.x - (m.firstCard.x + m.firstCard.w) === 16
      && m.seventhCard && m.seventhCard.y === 600,
      { continueCard: m.continueCard, firstCard: m.firstCard, secondCard: m.secondCard, seventhCard: m.seventhCard },
    );
    const hasScroll = await page.evaluate(() => {
      const ma = document.querySelector('.dh-white-panel > .main-area');
      return ma ? ma.scrollHeight - ma.clientHeight : 0;
    });
    record('No vertical overflow/scrollbar at 1536x816', hasScroll <= 1, { scrollDiffPx: hasScroll });

    record('Inter Local fonts loaded from disk',
      m.fontsLoaded.some((f) => f.includes('Inter Local')),
      m.fontsLoaded,
    );

    // 2. Rail quick pass (<120ms) does NOT open it
    await page.mouse.move(28, 120);
    await page.waitForTimeout(60);
    await page.mouse.move(400, 300);
    await page.waitForTimeout(160);
    const afterQuickPass = await page.evaluate(() => document.querySelector('[data-testid="dh-side-rail"]').getAttribute('data-open'));
    record('Quick pointer pass across rail (<120ms) does not open it', afterQuickPass === 'false', { dataOpen: afterQuickPass });

    // 3. Rail hover opens to 224 full height, icons move 0px!
    await page.mouse.move(28, 120);
    await page.waitForTimeout(420);
    const openRail = await page.evaluate(() => {
      const rail = document.querySelector('[data-testid="dh-side-rail"]').getBoundingClientRect();
      const icons = ['home', 'platform', 'library', 'local-ai', 'ai-models', 'theme', 'settings', 'account'].map((id) => {
        const b = document.querySelector(`[data-testid="dh-rail-${id}"] .dh-rail-icon-slot`).getBoundingClientRect();
        return { id, cx: Math.round(b.left + b.width / 2), cy: Math.round(b.top + b.height / 2) };
      });
      return { w: Math.round(rail.width), y: Math.round(rail.top), h: Math.round(rail.height), open: document.querySelector('[data-testid="dh-side-rail"]').getAttribute('data-open'), icons };
    });
    const zeroShift = openRail.icons.every((ic, idx) => Math.abs(ic.cx - m.railIcons[idx].cx) === 0 && Math.abs(ic.cy - m.railIcons[idx].cy) === 0);
    record('Rail hover opens to 224 full height with 0px icon shift', openRail.w === 224 && openRail.y === 0 && zeroShift, openRail);
    await page.screenshot({ path: path.join(OUT_DIR, '02-rail-hover-open.png') });

    // Move away & verify close
    await page.mouse.move(600, 400);
    await page.waitForTimeout(550);

    // 4. Pin rail via Ctrl+B -> panel shifts to x=224, search stays centered on window
    await page.keyboard.press('Control+b');
    await page.waitForTimeout(300);
    const pinned = await page.evaluate(() => {
      const p = document.querySelector('.dh-white-panel').getBoundingClientRect();
      const s = document.querySelector('[data-testid="toolbox-search-bar"]').getBoundingClientRect();
      return { panelX: Math.round(p.left), searchCx: Math.round(s.left + s.width / 2), winCx: window.innerWidth / 2 };
    });
    record('Ctrl+B pins rail (panel x=224, search stays centered)', pinned.panelX === 224 && Math.abs(pinned.searchCx - pinned.winCx) <= 1, pinned);
    await page.screenshot({ path: path.join(OUT_DIR, '03-rail-pinned.png') });
    await page.keyboard.press('Control+b');
    await page.waitForTimeout(260);

    // 5. Search focus stays 560x56, typo "Perplexty" rings Perplexity, Ask once shows tiles on space
    await page.click('[data-testid="toolbox-search-input"]');
    await page.keyboard.type('Perplexty', { delay: 12 });
    await page.waitForTimeout(200);
    const searchTypo = await page.evaluate(() => {
      const s = document.querySelector('[data-testid="toolbox-search-bar"]').getBoundingClientRect();
      const first = document.querySelector('.dh-card');
      const dimmed = document.querySelectorAll('.dh-card.dimmed').length;
      return { w: Math.round(s.width), h: Math.round(s.height), topId: first?.getAttribute('data-card-id'), isRinged: first?.classList.contains('top-match'), dimmed };
    });
    record('Search stays 560x56 and typo "Perplexty" finds & rings Perplexity', searchTypo.w === 560 && searchTypo.h === 56 && searchTypo.topId === 'perplexity' && searchTypo.isRinged && searchTypo.dimmed > 0, searchTypo);
    await page.screenshot({ path: path.join(OUT_DIR, '04-search-typo-filter.png') });

    // Ask once state
    await page.fill('[data-testid="toolbox-search-input"]', 'SQL or NoSQL for a chat app?');
    await page.waitForTimeout(160);
    const askVisible = await page.locator('[data-testid="dh-search-ask-once"]').isVisible();
    const noMatchVisible = await page.locator('[data-testid="dh-search-nomatch"]').isVisible();
    record('Ask once tiles & no-match line show cleanly', askVisible && noMatchVisible, { askVisible, noMatchVisible });
    await page.screenshot({ path: path.join(OUT_DIR, '05-search-ask-once.png') });

    // Esc clears, Esc blurs
    await page.keyboard.press('Escape');
    await page.waitForTimeout(120);
    const clearedVal = await page.inputValue('[data-testid="toolbox-search-input"]');
    record('Esc clears search text', clearedVal === '', { clearedVal });
    await page.keyboard.press('Escape');

    // 6. Multi-select shows Selection bar mode
    await page.click('[data-testid="dh-card-chatgpt"]', { modifiers: ['Control'] });
    await page.click('[data-testid="dh-card-claude"]', { modifiers: ['Control'] });
    await page.waitForTimeout(150);
    const selLabel = await page.locator('[data-testid="dh-selection-label"]').textContent();
    record('Ctrl+clicking 2 cards shows Selection bar', selLabel?.trim() === '2 selected', { selLabel });
    await page.screenshot({ path: path.join(OUT_DIR, '06-selection-bar.png') });

    // Remove via Selection bar -> Undo bar shows & restores!
    await page.click('[data-testid="dh-sel-remove"]');
    await page.waitForTimeout(150);
    const undoLabel = await page.locator('[data-testid="dh-undo-label"]').textContent();
    await page.screenshot({ path: path.join(OUT_DIR, '07-undo-bar.png') });
    await page.click('[data-testid="dh-undo-btn"]');
    await page.waitForTimeout(180);
    const restoredCount = await page.locator('.dh-card').count();
    record('Undo restores removed cards immediately', Boolean(undoLabel?.includes('2 cards removed')) && restoredCount === m.cardCount, { undoLabel, restoredCount, before: m.cardCount });

    // 7. List view
    await page.click('[data-testid="dh-view-list"]');
    await page.waitForTimeout(200);
    const listRows = await page.locator('.dh-list-row').count();
    record('List view renders rows grouped by category', listRows > 0, { listRows });
    await page.screenshot({ path: path.join(OUT_DIR, '08-list-view.png') });
    await page.click('[data-testid="dh-view-grid"]');
    await page.waitForTimeout(180);

    // 8. Card context menu & Add Platform dialog
    await page.hover('[data-testid="dh-card-gemini"]');
    await page.click('[data-testid="dh-card-dots-gemini"]');
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(OUT_DIR, '09-card-menu.png') });
    await page.keyboard.press('Escape');

    await page.click('[data-testid="dh-add-card"]');
    await page.waitForTimeout(150);
    await page.fill('#dh-add-url', 'javascript:alert(1)');
    const submitDisabled = await page.locator('[data-testid="dh-add-submit"]').isDisabled();
    record('Add dialog rejects javascript: scheme', submitDisabled, { submitDisabled });
    await page.screenshot({ path: path.join(OUT_DIR, '10-add-dialog.png') });
    await page.keyboard.press('Escape');

    // 9. Remove-on-card confirmation (Feature 20)
    await page.hover('[data-testid="dh-card-grok"]');
    await page.click('[data-testid="dh-card-dots-grok"]');
    await page.getByRole('menuitem', { name: 'Remove' }).click();
    await page.waitForTimeout(150);
    await page.screenshot({ path: path.join(OUT_DIR, '11-remove-on-card.png') });
    await page.getByRole('button', { name: 'Keep' }).click();

    // 10. Narrow window 912 x 600 overlap check
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0];
      if (w) w.setContentSize(912, 600);
    });
    await page.waitForTimeout(260);
    const narrow = await page.evaluate(() => {
      const s = document.querySelector('[data-testid="toolbox-search-bar"]').getBoundingClientRect();
      const b = document.querySelector('[data-testid="dh-home-bell"]').getBoundingClientRect();
      return { searchRight: Math.round(s.right), bellLeft: Math.round(b.left), noOverlap: s.right <= b.left - 8, searchW: Math.round(s.width) };
    });
    record('912x600 no overlap between search bar and bell', narrow.noOverlap, narrow);
    await page.screenshot({ path: path.join(OUT_DIR, '12-narrow-912x600.png') });

    // 11. Restore 1536x816 and check dark theme stays functional
    await app.evaluate(({ BrowserWindow }) => {
      const w = BrowserWindow.getAllWindows()[0];
      if (w) w.setContentSize(1536, 816);
    });
    await page.evaluate(() => {
      document.documentElement.setAttribute('data-theme', 'dark');
      window.localStorage.setItem('deskhub-theme', 'dark');
    });
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(OUT_DIR, '13-dark-mode.png') });

    // 12. Check zero console errors
    record('Zero console / page errors', consoleErrors.length === 0, consoleErrors);

    const failed = checks.filter((c) => !c.pass);
    console.log(`\nHOME V2 QA SUMMARY: ${checks.length - failed.length}/${checks.length} passed.`);
    if (failed.length) {
      console.error('Failed checks:', failed.map((f) => f.name));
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
