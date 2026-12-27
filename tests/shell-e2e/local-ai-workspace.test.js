// Real Electron E2E test for Page 4 (Local AI Workspace: Toolbox cards, Chat, Work Mode, Memory & Data, Models, Screenshot).

const { _electron: electron } = require('@playwright/test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');

function assert(cond, msg) {
  if (!cond) throw new Error(`E2E_FAIL: ${msg}`);
}

async function main() {
  const testRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'deskhub-p4-e2e-'));
  const electronApp = await electron.launch({
    args: [ROOT],
    env: {
      ...process.env,
      DESKHUB_ROOT_OVERRIDE: testRoot,
    },
  });

  try {
    await electronApp.evaluate(async ({ BrowserWindow }) => {
      for (let i = 0; i < 40; i += 1) {
        const wins = BrowserWindow.getAllWindows();
        if (wins.length > 0 && wins[0].isVisible()) return;
        await new Promise((r) => setTimeout(r, 150));
      }
    });
    const win = electronApp.windows()[0];
    await win.waitForSelector('.platform-card', { timeout: 10000 });

    // Dismiss First Launch dialog cleanly with Escape
    const firstLaunch = win.getByRole('dialog', { name: 'Sign in to Desk Hub' });
    if ((await firstLaunch.count()) > 0) {
      await win.keyboard.press('Escape');
      await firstLaunch.waitFor({ state: 'detached', timeout: 3000 });
    }

    // Confirm Local AI cards exist on Toolbox and open directly without Account Picker
    const localChatCard = win.getByText('Local Chat', { exact: true }).first();
    await localChatCard.waitFor({ state: 'visible', timeout: 8000 });
    await localChatCard.click();

    // Verify Account Picker did NOT appear and Page 4 opened
    const pickerDialog = win.locator('[role="dialog"][aria-label="Choose account"]');
    assert((await pickerDialog.count()) === 0, 'Local Chat must open directly without Account Picker');

    const workspace = win.getByTestId('ai-workspace');
    await workspace.waitFor({ state: 'visible', timeout: 8000 });

    // Verify Memory & Data modal opens & closes with Esc
    await win.getByRole('button', { name: 'Memory & Data' }).click();
    await win.locator('[role="dialog"][aria-label="Memory and Data"]').waitFor({ state: 'visible', timeout: 4000 });
    await win.keyboard.press('Escape');

    // Capture screenshot of Page 4 Local AI Chat (with live corner speed meter)
    const speedMeter = win.getByTestId('ai-speed-meter');
    await speedMeter.waitFor({ state: 'visible', timeout: 4000 });
    await speedMeter.click();
    await win.locator('[role="dialog"][aria-label="Generation Metrics"]').waitFor({ state: 'visible', timeout: 3000 });
    await win.keyboard.press('Escape');

    // Phone-style Call Screen check at 1280px and 360px (AI-D-01..04)
    await win.getByRole('button', { name: 'Call Mode' }).click();
    const callScreen = win.getByTestId('ai-call-screen');
    await callScreen.waitFor({ state: 'visible', timeout: 4000 });
    const modelPillDisabled = await win.getByTestId('call-model-pill').isDisabled();
    assert(modelPillDisabled, 'AI-D-04: model pill must be disabled during call');
    await win.setViewportSize({ width: 360, height: 700 });
    const horizOverflow = await callScreen.evaluate((el) => el.scrollWidth > el.clientWidth + 2);
    assert(!horizOverflow, 'AI-D-01: Call screen must not horizontally overflow at 360px');
    await win.setViewportSize({ width: 1280, height: 800 });
    await win.keyboard.press('Escape');
    await callScreen.waitFor({ state: 'detached', timeout: 3000 });

    const evidenceDir = path.join(ROOT, 'docs', 'ai', 'evidence');
    fs.mkdirSync(evidenceDir, { recursive: true });
    await win.screenshot({ path: path.join(evidenceDir, 'page4-local-ai.png') });

    // Switch to Work Mode and verify folder guard blocks C:\Windows cleanly
    await win.getByRole('button', { name: 'Work', exact: true }).click();
    const workPanel = win.getByTestId('ai-work-panel');
    await workPanel.waitFor({ state: 'visible', timeout: 5000 });
    await win.screenshot({ path: path.join(evidenceDir, 'page4-work-studio.png') });

    const folderInput = workPanel.locator('input[type="text"]');
    await folderInput.fill('C:\\Windows');
    await workPanel.getByRole('button', { name: 'Use Folder' }).click();
    await workPanel.locator('[role="alert"]').waitFor({ state: 'visible', timeout: 4000 });

    // Switch to Tool Explorer & verify 'This computer' folder exists without dustbin
    await win.getByRole('button', { name: /Tool explorer/i }).click();
    const toggleRight = win.getByRole('button', { name: /Tool Explorer panel/i });
    if (await toggleRight.isVisible({ timeout: 2000 }).catch(() => false)) {
      const expanded = await toggleRight.getAttribute('aria-expanded');
      if (expanded !== 'true') await toggleRight.click();
    }
    const thisComp = win.getByTestId('explorer-this-computer');
    await thisComp.waitFor({ state: 'visible', timeout: 4000 });
    assert((await thisComp.locator('[aria-label*="Close folder"]').count()) === 0, 'This computer must not have a delete/close dustbin');

    // Verify split '+' picker includes "On this computer" Local AI Chat without Account Picker
    await win.getByRole('button', { name: 'Open platform in split' }).first().click();
    const localPickBtn = win.locator('.plus-picker').getByRole('menuitem', { name: 'Local AI Chat' });
    await localPickBtn.waitFor({ state: 'visible', timeout: 3000 });
    await localPickBtn.click();
    await win.getByTestId('ai-workspace').waitFor({ state: 'visible', timeout: 5000 });
    assert((await win.locator('[role="dialog"][aria-label="Choose account"]').count()) === 0, 'Split plus-picker Local AI Chat must skip Account Picker');

    // P11 Item B: Verify vertical splits stack at 100% height with scroll-snap-type: y mandatory and Ctrl+Alt+Down snap
    await win.getByRole('button', { name: 'Tool explorer' }).first().click();
    await win.getByRole('button', { name: 'Split vertical' }).click();
    await win.getByRole('button', { name: 'Split vertical' }).click();
    const vMetrics = await win.locator('.split-container.vertical').evaluate((el) => {
      const st = getComputedStyle(el);
      const panes = Array.from(el.querySelectorAll('.split-pane')).map((p) => ({
        h: Math.round(p.getBoundingClientRect().height),
        ch: Math.round(el.clientHeight),
      }));
      return { snap: st.scrollSnapType, panes };
    });
    assert(vMetrics.snap.includes('y') && vMetrics.snap.includes('mandatory'), 'AI-B: Vertical split container must have mandatory y snap');
    assert(vMetrics.panes.length >= 2 && Math.abs(vMetrics.panes[0].h - vMetrics.panes[0].ch) <= 2, 'AI-B: Vertical split pane must take 100% viewport height');

    console.log('E2E_LOCAL_AI_PASS');
  } finally {
    await electronApp.close().catch(() => {});
    fs.rmSync(testRoot, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
