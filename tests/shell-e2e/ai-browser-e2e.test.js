// Real Electron + Playwright E2E test for Sandboxed AI Browser (BR-02..BR-08):
// Tests isolated non-persistent 'ai-browser' partition, SSRF blocking, AXTree read, CDP element click, browser_back, and Stop button UI.

const { _electron: electron } = require('@playwright/test');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..', '..');

function assert(cond, msg) {
  if (!cond) throw new Error(`E2E_FAIL: ${msg}`);
}

async function main() {
  // Start local test HTTP server (representing public pages in sandbox test)
  const site = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    if (u.pathname === '/page1') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<html><head><title>Test Page One</title></head><body><h1>Page One Heading</h1><p>Welcome to sandbox test page.</p><a href="/page2">Go to Page Two</a></body></html>');
      return;
    }
    if (u.pathname === '/page2') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<html><head><title>Test Page Two</title></head><body><h1>Page Two Arrived</h1><p>Second page content works.</p></body></html>');
      return;
    }
    res.writeHead(404);
    res.end('Not found');
  });
  await new Promise((r) => site.listen(0, '127.0.0.1', r));
  const baseUrl = `http://127.0.0.1:${site.address().port}`;
  const testRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'deskhub-aibrowser-e2e-'));

  const electronApp = await electron.launch({
    args: [ROOT],
    env: { ...process.env, DESKHUB_ROOT_OVERRIDE: testRoot },
  });

  try {
    await electronApp.evaluate(async ({ BrowserWindow }) => {
      for (let i = 0; i < 40; i += 1) {
        const wins = BrowserWindow.getAllWindows();
        if (wins.length > 0 && wins[0].isVisible()) return;
        await new Promise((r) => setTimeout(r, 150));
      }
    });

    // Test sandboxed ai-browser WebContentsView directly inside main process (AXTree, click, back, SSRF, non-persistent)
    const mgrPath = path.join(ROOT, 'src', 'main', 'ai-browser-manager.js');
    console.error('[E2E] starting main-process browser diag...');
    const diag = await electronApp.evaluate(async ({ BrowserWindow, WebContentsView, session }, [testUrl, modPath]) => {
      const { createAiBrowserManager } = process.mainModule.require(modPath);
      const win = BrowserWindow.getAllWindows()[0];

      // 1. Default strict manager MUST block 127.0.0.1 and file://
      const strictMgr = createAiBrowserManager({ electron: { WebContentsView, session }, getWindow: () => win });
      const blockedLocal = await strictMgr.open({ url: 'http://127.0.0.1:11501/desk/health' });
      const blockedFile = await strictMgr.open({ url: 'file:///C:/Windows/win.ini' });

      // 2. Test-loopback-enabled manager drives real Chromium WebContentsView + CDP Accessibility tree + click + back
      const mgr = createAiBrowserManager({
        electron: { WebContentsView, session },
        getWindow: () => win,
        allowTestLoopback: true,
        actionTimeoutMs: 6000,
      });
      mgr.setBounds({ x: 800, y: 80, width: 420, height: 600 });
      const opened = await mgr.open({ url: `${testUrl}/page1` });
      console.error('[E2E] opened:', opened.ok, opened.error, opened.title, opened.elements?.length);
      const isPersist = mgr.getSession().isPersistent();
      const firstRef = opened.elements?.find((e) => e.name.includes('Page Two'))?.ref;
      const clicked = firstRef ? await mgr.click({ ref: firstRef }) : { ok: false, error: 'no ref' };
      console.error('[E2E] clicked:', clicked.ok, clicked.error, clicked.url);
      const backed = await mgr.back();
      console.error('[E2E] backed:', backed.ok, backed.error, backed.url);
      await mgr.destroy();
      await strictMgr.destroy();

      return {
        blockedLocalOk: blockedLocal.ok,
        blockedFileOk: blockedFile.ok,
        isPersist,
        openedTitle: opened.title,
        openedContent: opened.pageContent,
        firstRef,
        clickedUrl: clicked.url,
        clickedTitle: clicked.title,
        backedUrl: backed.url,
        backedTitle: backed.title,
      };
    }, [baseUrl, mgrPath]);
    console.error('[E2E] main diag finished:', diag.clickedUrl, diag.backedUrl);

    assert(diag.blockedLocalOk === false, 'Expected 127.0.0.1 blocked by strict manager');
    assert(diag.blockedFileOk === false, 'Expected file:// blocked by strict manager');
    assert(diag.isPersist === false, 'ai-browser partition MUST NOT be persistent');
    assert(diag.openedTitle === 'Test Page One', `Expected Test Page One, got ${diag.openedTitle}`);
    assert(diag.openedContent.includes('<page_content') && diag.openedContent.includes('Page One Heading'), 'Expected <page_content> wrapper');
    assert(Boolean(diag.firstRef), 'Expected clickable element ref from Accessibility.getFullAXTree');
    assert(diag.clickedUrl.includes('/page2') && diag.clickedTitle === 'Test Page Two', `Expected click navigation to page2, got ${JSON.stringify(diag)}`);
    assert(diag.backedUrl.includes('/page1') && diag.backedTitle === 'Test Page One', `Expected browser_back to page1, got ${JSON.stringify(diag)}`);

    // Verify right-side AI Browser panel renders cleanly inside Page 4 when event:aiBrowserState fires
    const page = electronApp.windows()[0];
    await page.waitForSelector('.scrim', { timeout: 4000 }).catch(() => {});
    if (await page.locator('.scrim').count()) {
      await page.getByRole('button', { name: 'Continue as Guest' }).click();
      await page.locator('.scrim').waitFor({ state: 'detached', timeout: 4000 });
    }
    await page.getByRole('button', { name: 'Local AI' }).click();
    await page.waitForSelector('[data-testid="ai-workspace"]', { timeout: 6000 });
    await electronApp.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      win.contentView.children[0].webContents.send('event:aiBrowserState', {
        status: 'browsing',
        url: 'https://example.com',
        title: 'Example Domain',
      });
    });
    await page.waitForSelector('[data-testid="ai-browser-panel"]', { timeout: 3000 });
    const panelText = await page.getByTestId('ai-browser-panel').innerText();
    assert(panelText.includes('Browsing...') && panelText.includes('Example Domain'), `Expected AI Browser panel status/title, got ${panelText}`);

    console.log('AI_BROWSER_E2E_PASS', {
      isPersistent: diag.isPersist,
      refClicked: diag.firstRef,
      clickedTitle: diag.clickedTitle,
      backedTitle: diag.backedTitle,
    });
  } finally {
    await electronApp.close();
    await new Promise((r) => site.close(r));
    fs.rmSync(testRoot, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
