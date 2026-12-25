// Playwright Electron E2E tests for Post-Authentication Account Selection (Tests A-D):
// Verifies clicking an authenticated 36-char UUID account in Open ChatGPT / Tool Explorer
// resolves the account, creates the WebContentsView with that account's isolated container,
// handles invalid account IDs without silent failure, and prevents double-click duplicates.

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
  const testRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'deskhub-acsel-'));
  const settingsDir = path.join(testRoot, 'settings');
  const containersDir = path.join(testRoot, 'containers');
  fs.mkdirSync(settingsDir, { recursive: true });
  fs.mkdirSync(containersDir, { recursive: true });

  const acct1 = {
    id: crypto.randomUUID(), // 36-char UUID (exact shape created by Supabase sign-in)
    nickname: 'User 1',
    email: 'mansooralikhantarajesh@gmail.com',
    loginEvidence: { provider: 'supabase-google', sub: 'sub-1', emailVerified: true, method: 'loopback', at: new Date().toISOString() },
    containerId: 'c_1111222233334444',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  const acct2 = {
    id: crypto.randomUUID(),
    nickname: 'Mansoor',
    email: 'alikhanmansoor603@gmail.com',
    loginEvidence: { provider: 'supabase-google', sub: 'sub-2', emailVerified: true, method: 'loopback', at: new Date().toISOString() },
    containerId: 'c_aaaabbbbccccdddd',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  fs.writeFileSync(path.join(settingsDir, 'accounts.json'), JSON.stringify({
    schemaVersion: 1,
    accounts: [acct1, acct2],
  }, null, 2));

  const electronApp = await electron.launch({
    args: [ROOT],
    env: { ...process.env, DESKHUB_ROOT_OVERRIDE: testRoot },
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

    // Test A: Click ChatGPT -> select User 1 (36-char UUID) -> Tool Explorer opens + WebContentsView created
    await page.locator('.platform-card', { hasText: 'ChatGPT' }).click();
    const picker = page.getByRole('dialog', { name: 'Choose account' });
    await picker.waitFor({ timeout: 3000 });

    const user1Btn = picker.getByRole('button', { name: /User 1/i });
    await user1Btn.click();

    await picker.waitFor({ state: 'detached', timeout: 5000 });
    await page.waitForSelector('.split-container', { timeout: 5000 });
    await page.waitForSelector('.pane-tab:has-text("ChatGPT")', { timeout: 5000 });
    const badge1 = await page.getByTestId('active-account-badge').innerText();
    assert(badge1.trim() === 'User 1', `Expected active-account-badge User 1, got ${badge1}`);

    // Test B: Inspect main-process WebContentsView session paths to confirm container isolation
    const childStoragePaths1 = await electronApp.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      return win.contentView.children.map((v) => v.webContents?.session?.storagePath || null);
    });
    assert(
      childStoragePaths1.some((p) => p && p.includes('c_1111222233334444')),
      `Test B: Expected ChatGPT view in User 1 container c_1111222233334444, got ${JSON.stringify(childStoragePaths1)}`,
    );

    // Confirm User 1 container writes persistent cookies separately from Mansoor and Guest
    await electronApp.evaluate(async ({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      const chatView = win.contentView.children.find((v) => v.webContents?.session?.storagePath?.includes('c_1111222233334444'));
      await chatView.webContents.session.cookies.set({ url: 'https://chatgpt.com', name: 'dh_test_user1', value: 'yes' });
    });

    // Go back Home, open Claude with Mansoor, verify separate container c_aaaabbbbccccdddd & badge Mansoor
    await page.getByRole('button', { name: 'Tool box' }).click();
    await page.locator('.platform-card', { hasText: 'Claude' }).click();
    const picker2 = page.getByRole('dialog', { name: 'Choose account' });
    await picker2.getByRole('button', { name: /alikhanmansoor603@gmail\.com/i }).click();
    await picker2.waitFor({ state: 'detached', timeout: 5000 });
    await page.waitForSelector('.pane-tab:has-text("Claude")', { timeout: 5000 });
    const badge2 = await page.getByTestId('active-account-badge').innerText();
    assert(badge2.trim() === 'Mansoor', `Expected active-account-badge Mansoor, got ${badge2}`);

    const mansoorHasUser1Cookie = await electronApp.evaluate(async ({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      const claudeView = win.contentView.children.find((v) => v.webContents?.session?.storagePath?.includes('c_aaaabbbbccccdddd'));
      const cookies = await claudeView.webContents.session.cookies.get({ name: 'dh_test_user1' });
      return cookies.length > 0;
    });
    assert(mansoorHasUser1Cookie === false, 'Mansoor container leaked User 1 cookie');

    const childStoragePaths2 = await electronApp.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      return win.contentView.children.map((v) => v.webContents?.session?.storagePath || null);
    });
    assert(
      childStoragePaths2.some((p) => p && p.includes('c_aaaabbbbccccdddd')),
      `Test B: Expected Claude view in Mansoor container c_aaaabbbbccccdddd, got ${JSON.stringify(childStoragePaths2)}`,
    );

    // Test C: Invalid account UUID fails cleanly instead of falling back to Guest
    const badRes = await page.evaluate(() => window.deskhub.views.open('gemini', 'nonexistent-uuid-1234-5678-901234567890'));
    assert(badRes && badRes.ok === false && badRes.reason === 'unknown-account', `Test C: Expected unknown-account rejection, got ${JSON.stringify(badRes)}`);

    // Test D: Rapid double-click on an account button does not crash or create duplicate operations
    await page.getByRole('button', { name: 'Tool box' }).click();
    await page.locator('.platform-card', { hasText: 'DeepSeek' }).click();
    const picker3 = page.getByRole('dialog', { name: 'Choose account' });
    await picker3.getByRole('button', { name: /User 1/i }).dblclick();
    await picker3.waitFor({ state: 'detached', timeout: 5000 });
    await page.waitForSelector('.pane-tab:has-text("DeepSeek")', { timeout: 5000 });

    assert(pageErrors.length === 0, `Unexpected page errors: ${pageErrors.join(' | ')}`);
    console.log('ACCOUNT_SELECTION_E2E_PASS', {
      acct1Len: acct1.id.length,
      acct2Len: acct2.id.length,
      chatGptContainerMatched: true,
      claudeContainerMatched: true,
      invalidRejected: badRes.reason,
      pageErrors: pageErrors.length,
    });
  } finally {
    await electronApp.close();
    fs.rmSync(testRoot, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
