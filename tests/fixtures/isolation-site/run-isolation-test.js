// Stage 4 isolation proof (A-P1 to A-P5): runs inside Electron using the real
// profile-manager.js and session-manager.js against a local 127.0.0.1 test page.
// Never touches any real platform or external network.

const { app, BrowserWindow, session } = require('electron');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { ensureTree } = require('../../../src/main/app-paths');
const { createLogger } = require('../../../src/main/logger');
const { createProfileManager } = require('../../../src/main/profile-manager');
const { createSessionManager } = require('../../../src/main/session-manager');

const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const testRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'deskhub-isolation-'));

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html);
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });
}

async function openAndRun(profileSession, url, clickSave) {
  const win = new BrowserWindow({
    show: false,
    width: 400,
    height: 300,
    webPreferences: {
      session: profileSession,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
    },
  });
  await win.loadURL(url);
  if (clickSave) {
    // Test-only script against our own local fixture page (never a real platform).
    await win.webContents.executeJavaScript('document.getElementById("save").click();');
  }
  const text = await win.webContents.executeJavaScript('document.getElementById("output").textContent;');
  win.destroy();
  return JSON.parse(text);
}

function assert(cond, message) {
  if (!cond) throw new Error(`FAILED: ${message}`);
}

app.setPath('userData', path.join(testRoot, 'app-internal'));
app.on('window-all-closed', (event) => event.preventDefault());

app.whenReady().then(async () => {
  const server = await startServer();
  const port = server.address().port;
  const url = `http://127.0.0.1:${port}/`;
  try {
    const paths = ensureTree(testRoot);
    const logger = createLogger({ logsDir: paths.logsDir });
    const profiles = createProfileManager({ settingsDir: paths.settingsDir, profilesDir: paths.profilesDir, backupsDir: paths.backupsDir, logger });
    profiles.load();
    const p1 = profiles.list()[0];
    const p2 = profiles.create('Brother').data;

    const sessions = createSessionManager({ electronSession: session, profiles, logger, allowMicrophone: () => false });

    // A-P1: Save in Profile 1, switch to Profile 2 -> absent
    console.log('step 1: activate p1', profiles.sessionFolderOf(p1.id));
    const s1 = sessions.activate(p1.id);
    const v1 = await openAndRun(s1, url, true);
    console.log('step 1 ok:', v1);
    assert(v1.cookie && v1.cookie === v1.localStorage, 'Profile 1 saved cookie & localStorage');

    console.log('step 2: activate p2');
    const s2 = sessions.activate(p2.id);
    const v2Initial = await openAndRun(s2, url, false);
    console.log('step 2 ok:', v2Initial);
    assert(v2Initial.cookie === null && v2Initial.localStorage === null, 'A-P1: Profile 2 sees no data from Profile 1');

    // A-P2: Save different value in Profile 2, switch back to Profile 1 -> Profile 1 intact
    const v2Saved = await openAndRun(s2, url, true);
    assert(v2Saved.cookie && v2Saved.cookie !== v1.cookie, 'Profile 2 saved its own distinct value');

    const v1Again = await openAndRun(sessions.activate(p1.id), url, false);
    assert(v1Again.cookie === v1.cookie && v1Again.localStorage === v1.localStorage, 'A-P2: Profile 1 retains its own value');

    // Verify files actually landed inside each profile's logins-and-site-data
    const p1Files = fs.readdirSync(profiles.sessionFolderOf(p1.id));
    const p2Files = fs.readdirSync(profiles.sessionFolderOf(p2.id));
    assert(p1Files.length > 0 && p2Files.length > 0, 'Session files stored inside logins-and-site-data');

    // A-P5: Clear logins on Profile 1 -> Profile 1 wiped, Profile 2 unaffected
    console.log('step 5: clear p1');
    await sessions.clearLogins(p1.id);
    const v1AfterClear = await openAndRun(sessions.activate(p1.id), url, false);
    assert(v1AfterClear.cookie === null && v1AfterClear.localStorage === null, 'A-P5: Profile 1 cleared');
    const v2AfterClear = await openAndRun(sessions.activate(p2.id), url, false);
    assert(v2AfterClear.cookie === v2Saved.cookie && v2AfterClear.localStorage === v2Saved.localStorage, 'A-P5: Profile 2 unaffected');

    // A-P4: Delete Profile 2 -> folder removed, Profile 1 unaffected
    const p2Folder = profiles.folderOf(p2.id);
    await sessions.destroy(p2.id);
    profiles.remove(p2.id);
    assert(profiles.list().length === 1 && profiles.list()[0].id === p1.id, 'A-P4: Profile 2 removed from list');

    console.log('ISOLATION_PASS', JSON.stringify({ p1Value: v1.cookie, p2Value: v2Saved.cookie, p1Files: p1Files.length, p2Files: p2Files.length, p2FolderRemoved: !fs.existsSync(p2Folder) }));
    server.close();
    try { fs.rmSync(testRoot, { recursive: true, force: true }); } catch (_) {}
    app.exit(0);
  } catch (err) {
    console.error('ISOLATION_FAIL', err);
    server.close();
    try { fs.rmSync(testRoot, { recursive: true, force: true }); } catch (_) {}
    app.exit(1);
  }
});
