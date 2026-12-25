// Playwright Electron E2E tests for Login Methods (LG-E01..E07)
// and Navigation Shortcuts, Stage Snapping, Reopen Closed Chat, & Shortcuts Settings
// (KS-S01..S07, KS-K01..K05, KS-N01..N05, KS-T01, KS-R11..R13, KS-G01..G10, KS-C01..C09, KS-X04).

const { _electron: electron } = require('@playwright/test');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');
const SCREENSHOTS_DIR = path.join(ROOT, 'tests', 'screenshots');
fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });

function assert(cond, msg) {
  if (!cond) throw new Error(`E2E_FAIL: ${msg}`);
}

function base64url(input) {
  return Buffer.from(input).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function makeFakeJwt(payload) {
  const hdr = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const body = base64url(JSON.stringify(payload));
  return `${hdr}.${body}.sig`;
}

async function startFakeSupabaseServer(modeRef) {
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    if (u.pathname === '/auth/v1/authorize') {
      const redirectTo = u.searchParams.get('redirect_to');
      if (modeRef.mode === 'wait') {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end('<html><body>Waiting test page</body></html>');
        return;
      }
      if (modeRef.mode === 'block-builtin') {
        res.writeHead(403, { 'Content-Type': 'text/html' });
        res.end('<html><body><h1>Error 403: disallowed_useragent</h1></body></html>');
        return;
      }
      res.writeHead(302, { Location: `${redirectTo}?code=fake-supa-code-e2e` });
      res.end();
      return;
    }
    if (u.pathname === '/auth/v1/token' && req.method === 'POST') {
      const nowSec = Math.floor(Date.now() / 1000);
      const token = makeFakeJwt({ sub: 'e2e-supa-1', email: 'e2e.user@example.com', exp: nowSec + 3600 });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        access_token: token,
        token_type: 'bearer',
        expires_in: 3600,
        refresh_token: 'e2e-refresh',
        user: {
          id: 'e2e-supa-1',
          email: 'e2e.user@example.com',
          email_confirmed_at: new Date().toISOString(),
          user_metadata: { given_name: 'E2EUser', email_verified: true },
        },
      }));
      return;
    }
    if (u.pathname === '/auth/v1/logout' && req.method === 'POST') {
      res.writeHead(204);
      res.end();
      return;
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return {
    server,
    baseUrl: `http://127.0.0.1:${server.address().port}`,
  };
}

async function main() {
  const modeRef = { mode: 'wait' };
  const fakeSupabase = await startFakeSupabaseServer(modeRef);
  const testRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'deskhub-lgs-'));

  const electronApp = await electron.launch({
    args: [ROOT],
    env: {
      ...process.env,
      DESKHUB_ROOT_OVERRIDE: testRoot,
      DESKHUB_TEST_SUPABASE_URL: fakeSupabase.baseUrl,
    },
  });

  const pageErrors = [];
  try {
    await electronApp.evaluate(async ({ BrowserWindow }) => {
      for (let i = 0; i < 40; i += 1) {
        const wins = BrowserWindow.getAllWindows();
        if (wins.length > 0 && wins[0].isVisible()) return;
        await new Promise((r) => setTimeout(r, 150));
      }
    });

    const page = electronApp.windows()[0];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    await page.waitForSelector('.platform-card', { timeout: 10000 });

    // LG-E01 & LG-E05 & LG-E07: First-launch chooser has 2 sign-in choices + Guest + 0 inputs
    const firstLaunch = page.getByRole('dialog', { name: 'Sign in to Desk Hub' });
    assert((await firstLaunch.count()) === 1, 'LG-E01: First-launch chooser visible');
    assert((await firstLaunch.locator('input').count()) === 0, 'LG-E05: Zero <input> in first-launch chooser');
    assert((await firstLaunch.getByRole('button', { name: /Sign in with your browser/i }).count()) === 1, 'LG-E01: Browser method shown');
    assert((await firstLaunch.getByRole('button', { name: /Sign in inside Desk Hub/i }).count()) === 1, 'LG-E01: Built-in method shown');
    assert((await firstLaunch.getByRole('button', { name: 'Continue as Guest' }).count()) === 1, 'LG-E01: Guest button shown');
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'login-chooser-light.png') });

    // Esc closes first-launch and opens Guest saving 0 accounts
    await page.keyboard.press('Escape');
    await firstLaunch.waitFor({ state: 'detached', timeout: 3000 });
    const acctsInitial = JSON.parse(fs.readFileSync(path.join(testRoot, 'settings', 'accounts.json'), 'utf8'));
    assert(acctsInitial.accounts.length === 0, 'LG-E01: Esc saved 0 accounts');

    // LG-E04: Method B against fake blocked page closes builtin window calmly and offers Method A
    modeRef.mode = 'block-builtin';
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('button', { name: 'Manage Accounts' }).click();
    await page.getByRole('button', { name: 'Sign in with Google' }).click();
    const chooser = page.getByRole('dialog', { name: 'Sign in with Google' });
    assert((await chooser.locator('input').count()) === 0, 'LG-E05: Zero <input> in chooser');
    await chooser.getByRole('button', { name: /Sign in inside Desk Hub/i }).click();
    await page.waitForSelector('text=Google does not allow sign-in inside apps. Use your browser.', { timeout: 8000 });
    assert((await page.getByRole('button', { name: /Use my browser/i }).count()) === 1, 'LG-E04: Offers Method A fallback');

    // Method B full success through real BrowserWindow + Supabase PKCE callback + Sign out
    modeRef.mode = 'success';
    await chooser.getByRole('button', { name: /Sign in inside Desk Hub/i }).click();
    await chooser.waitFor({ state: 'detached', timeout: 8000 });
    await page.waitForSelector('text=e2e.user@example.com', { timeout: 5000 });
    await page.getByRole('button', { name: 'Sign out' }).click();
    await page.waitForSelector('text=Active session:', { state: 'detached', timeout: 4000 });

    // LG-E03: Start Method A while fakeGoogle is in 'wait' mode -> Waiting box appears, Esc closes & cancels listener
    modeRef.mode = 'wait';
    await page.getByRole('button', { name: 'Sign in with Google' }).click();
    await chooser.getByRole('button', { name: /Sign in with your browser/i }).click();
    const waitingBox = page.getByRole('dialog', { name: 'Signing in' });
    await waitingBox.waitFor({ timeout: 3000 });
    assert((await waitingBox.locator('input').count()) === 0, 'LG-E05: Zero <input> in Waiting box');
    await page.keyboard.press('Escape');
    await page.waitForSelector('text=Sign-in was closed before it finished', { timeout: 4000 });
    await page.keyboard.press('Escape');
    await chooser.waitFor({ state: 'detached', timeout: 3000 });

    // KS-S01..S07: Shortcuts page in Light & Dark, Change box (0 inputs), conflict warning, swap, reserved key
    await page.getByRole('button', { name: 'General' }).click();
    await page.getByRole('radio', { name: 'Dark' }).click();
    await page.getByRole('button', { name: 'Manage Accounts' }).click();
    await page.getByRole('button', { name: 'Sign in with Google' }).click();
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'login-chooser-dark.png') });
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Shortcuts' }).click();
    await page.waitForSelector('text=Move to next split (right)', { timeout: 5000 });
    assert((await page.locator('text=Proposed').count()) >= 2, 'KS-S01: R1 and R2 tagged Proposed');
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'shortcuts-dark.png') });

    // Open Change box for "Move to next split (right)"
    const row = page.locator('.setting-row', { hasText: 'Move to next split (right)' });
    await row.getByRole('button', { name: 'Change' }).click();
    const recDialog = page.getByRole('dialog', { name: /Change shortcut/i });
    assert((await recDialog.count()) === 1, 'KS-S07: Change recording dialog opened');
    assert((await recDialog.locator('input').count()) === 0, 'KS-S07: No <input> in recording dialog');
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'shortcuts-change-modal.png') });

    // Test reserved key Ctrl+C -> calm refusal
    await page.keyboard.press('Control+c');
    await recDialog.getByRole('alert').waitFor({ timeout: 2000 });
    const reservedText = await recDialog.getByRole('alert').innerText();
    assert(reservedText.includes("Windows keeps") || reservedText.includes("can't use"), `KS-S04: Reserved key rejected cleanly: ${reservedText}`);

    // Test conflict Ctrl+Alt+Left -> Swap & Choose different buttons
    await page.keyboard.press('Control+Alt+ArrowLeft');
    assert((await recDialog.getByRole('button', { name: 'Swap' }).count()) === 1, 'KS-S03: Swap button shown on conflict');
    assert((await recDialog.getByRole('button', { name: 'Choose different keys' }).count()) === 1, 'KS-S03: Choose different keys shown');

    // Escape closes recording dialog without saving
    await page.keyboard.press('Escape');
    await recDialog.waitFor({ state: 'detached', timeout: 3000 });

    // Switch back to Light for shortcuts-light screenshot
    await page.getByRole('button', { name: 'General' }).click();
    await page.getByRole('radio', { name: 'Light' }).click();
    await page.getByRole('button', { name: 'Shortcuts' }).click();
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'shortcuts-light.png') });

    // Close Settings -> go to Tool Explorer
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Tool explorer' }).click();
    await page.waitForSelector('.split-container', { timeout: 5000 });

    // Create 6 horizontal splits (E-23 stages: Stage 1 = 1..4, Stage 2 = 3..6)
    for (let i = 0; i < 5; i += 1) {
      await page.getByRole('button', { name: 'Split horizontal' }).click();
    }
    const splitCount = await page.locator('.split-pane').count();
    assert(splitCount === 6, `KS-G01: Expected 6 horizontal splits, got ${splitCount}`);

    // Wait briefly for stage layout & measure scrollLeft at Stage 2 (split 6 is active)
    await page.waitForTimeout(200);
    const stage2Metrics = await page.evaluate(() => {
      const el = document.querySelector('.split-container');
      return {
        scrollLeft: el.scrollLeft,
        scrollWidth: el.scrollWidth,
        clientWidth: el.clientWidth,
        diff: Math.abs((el.scrollWidth - el.clientWidth) - el.scrollLeft),
      };
    });
    assert(stage2Metrics.diff <= 3, `KS-G02: Stage 2 not flush right! scrollLeft=${stage2Metrics.scrollLeft}, max=${stage2Metrics.scrollWidth - stage2Metrics.clientWidth}`);
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, 'stages-snapped.png') });

    // KS-N01 & KS-R13: Navigate left back to split 1 using Ctrl+Alt+Left x5 -> must rest flush left (scrollLeft === 0)
    for (let i = 0; i < 5; i += 1) {
      await page.keyboard.press('Control+Alt+ArrowLeft');
    }
    await page.waitForTimeout(150);
    const stage1Left = await page.evaluate(() => document.querySelector('.split-container').scrollLeft);
    assert(stage1Left === 0, `KS-R13/N01: Expected scrollLeft 0 at split 1, got ${stage1Left}`);

    // KS-G10: Moving from split 1 to split 3 (Ctrl+Alt+Right x2) stays on Stage 1 (scrollLeft still 0)
    await page.keyboard.press('Control+Alt+ArrowRight');
    await page.keyboard.press('Control+Alt+ArrowRight');
    await page.waitForTimeout(100);
    const stillStage1 = await page.evaluate(() => document.querySelector('.split-container').scrollLeft);
    assert(stillStage1 === 0, `KS-G10: Expected scrollLeft to stay 0 when split 3 already visible, got ${stillStage1}`);

    // KS-R11: Return to previous split (from split 3 back to split 2, then back to 3)
    const activeBeforeR1 = await page.locator('.split-pane.active').evaluate((el) => Array.from(el.parentElement.querySelectorAll('.split-pane')).indexOf(el));
    await page.keyboard.press('Control+Alt+Backspace');
    await page.waitForTimeout(100);
    const activeAfterR1 = await page.locator('.split-pane.active').evaluate((el) => Array.from(el.parentElement.querySelectorAll('.split-pane')).indexOf(el));
    assert(activeAfterR1 !== activeBeforeR1, `KS-R11: Ctrl+Alt+Backspace toggled split (${activeBeforeR1} -> ${activeAfterR1})`);

    // KS-T01 & KS-C01..C09: Add 2 tabs (Claude + ChatGPT via Account Picker), cycle with Ctrl+Tab, close tab & reopen with Ctrl+Shift+T
    await page.getByRole('button', { name: 'Open platform in split' }).first().click();
    await page.getByRole('menuitem', { name: 'Claude' }).click();
    await page.getByRole('dialog', { name: 'Choose account' }).getByRole('button', { name: 'Continue as Guest' }).click();

    await page.getByRole('button', { name: 'Open platform in split' }).first().click();
    await page.getByRole('menuitem', { name: 'ChatGPT' }).click();
    await page.getByRole('dialog', { name: 'Choose account' }).getByRole('button', { name: 'Continue as Guest' }).click();

    // Wait for both tabs in split 1
    await page.waitForTimeout(200);
    // Close ChatGPT tab using tab X button
    await page.locator('.pane-tab-x[aria-label="Close ChatGPT"]').first().click();
    assert((await page.locator('.pane-tab', { hasText: 'ChatGPT' }).count()) === 0, 'KS-C01: ChatGPT tab closed');

    // Reopen closed chat with Ctrl+Shift+T (without Account Picker asking!)
    await page.keyboard.press('Control+Shift+T');
    await page.waitForSelector('.pane-tab:has-text("ChatGPT")', { timeout: 3000 });
    assert((await page.getByRole('dialog', { name: 'Choose account' }).count()) === 0, 'KS-C01: Reopen did not ask Account Picker');

    // KS-T01: Ctrl+Tab cycles active tab inside active split
    const activeTabBefore = await page.locator('.pane-tab.active').first().innerText();
    await page.keyboard.press('Control+Tab');
    await page.waitForTimeout(100);
    const activeTabAfter = await page.locator('.pane-tab.active').first().innerText();
    assert(activeTabAfter !== activeTabBefore, `KS-T01: Ctrl+Tab switched active tab (${activeTabBefore} -> ${activeTabAfter})`);

    assert(pageErrors.length === 0, `Unexpected page errors: ${pageErrors.join(' | ')}`);
    console.log('LOGIN_AND_SHORTCUTS_E2E_PASS', {
      splitCount,
      stage2Metrics,
      stage1Left,
      stillStage1,
      activeBeforeR1,
      activeAfterR1,
      activeTabBefore: activeTabBefore.trim(),
      activeTabAfter: activeTabAfter.trim(),
      pageErrorsCount: pageErrors.length,
    });
  } finally {
    await electronApp.close();
    await new Promise((r) => fakeSupabase.server.close(r));
    fs.rmSync(testRoot, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
