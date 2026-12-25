// Playwright Electron E2E test verifying 01-login-fix B1/B2/B3/B4 UI + session persistence + over-pane Google block recovery.
const { _electron: electron } = require('@playwright/test');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');

function assert(cond, msg) {
  if (!cond) throw new Error(`E2E_FAIL: ${msg}`);
}

async function main() {
  const testRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'deskhub-auth01-e2e-'));
  const settingsDir = path.join(testRoot, 'settings');
  const containersDir = path.join(testRoot, 'containers');
  fs.mkdirSync(settingsDir, { recursive: true });
  fs.mkdirSync(containersDir, { recursive: true });

  const acct = {
    id: crypto.randomUUID(),
    nickname: 'Mansoor',
    email: 'alikhanmansoor603@gmail.com',
    loginEvidence: { provider: 'supabase-google', sub: 'sub-e2e', emailVerified: true, method: 'loopback', at: new Date().toISOString() },
    containerId: 'c_e2e_auth01_0001',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(path.join(settingsDir, 'accounts.json'), JSON.stringify({ schemaVersion: 1, accounts: [acct] }, null, 2));

  const electronApp = await electron.launch({
    args: [ROOT],
    env: { ...process.env, DESKHUB_ROOT_OVERRIDE: testRoot, DESKHUB_TRACE: '1' },
  });

  try {
    await electronApp.evaluate(async ({ BrowserWindow }) => {
      for (let i = 0; i < 40; i += 1) {
        const wins = BrowserWindow.getAllWindows();
        if (wins.length > 0 && wins[0].isVisible()) return;
        await new Promise((r) => setTimeout(r, 150));
      }
    });

    const page = electronApp.windows()[0];
    await page.waitForSelector('.platform-card', { timeout: 10000 });

    // 1. Account picker has no <input> pre-login and opens account's persistent container + shows first-time hint
    await page.locator('.platform-card', { hasText: 'ChatGPT' }).click();
    const picker = page.getByRole('dialog', { name: 'Choose account' });
    await picker.waitFor({ timeout: 3000 });
    assert((await picker.locator('input').count()) === 0, 'Pre-login Account Picker must not contain <input>');
    await picker.getByRole('button', { name: /Mansoor/i }).click();
    await picker.waitFor({ state: 'detached', timeout: 5000 });

    await page.waitForSelector('[data-testid="pane-first-time-hint"]', { timeout: 5000 });
    const hintText = await page.getByTestId('pane-first-time-hint').innerText();
    assert(hintText.includes('First time: sign in to ChatGPT once. Desk Hub will remember it.'), `Unexpected hint text: ${hintText}`);

    // Verify ses.isPersistent() === true for the account container
    const persistCheck = await electronApp.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      const view = win.contentView.children.find((v) => v.webContents?.session?.storagePath?.includes('c_e2e_auth01_0001'));
      return { found: Boolean(view), persistent: view ? view.webContents.session.isPersistent() : false };
    });
    assert(persistCheck.found && persistCheck.persistent === true, `Expected persistent account session: ${JSON.stringify(persistCheck)}`);

    // 2. Verify over-pane Google sign-in blocked panel + Paste sign-in link validation
    await electronApp.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      win.contentView.children[0].webContents.send('event:paneAuthBlocked', {
        platformId: 'chatgpt',
        platformName: 'ChatGPT',
        siteUrl: 'https://chatgpt.com/',
        reason: 'google-popup-blocked',
      });
    });

    await page.waitForSelector('[data-testid="pane-auth-blocked"]', { timeout: 3000 });
    const blocked = page.getByTestId('pane-auth-blocked');
    assert(await blocked.getByRole('button', { name: 'Use email instead' }).isVisible(), 'Missing Use email instead');
    assert(await blocked.getByRole('button', { name: 'Open this site in my browser' }).isVisible(), 'Missing Open in browser');
    await blocked.getByRole('button', { name: 'Paste sign-in link' }).click();
    await blocked.getByLabel('Paste sign-in link').fill('https://evil.example.com/phish');
    await blocked.getByRole('button', { name: 'Continue' }).click();
    await blocked.locator('text=Paste an HTTPS sign-in link').waitFor({ timeout: 2000 });
    await blocked.getByRole('button', { name: 'Use email instead' }).click();
    await blocked.waitFor({ state: 'detached', timeout: 3000 });

    console.log('AUTH_01_E2E_PASS', { persistent: persistCheck.persistent });
  } finally {
    await electronApp.close();
    fs.rmSync(testRoot, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
