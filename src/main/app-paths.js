// Decides where Deskhub keeps its data and creates the folder tree with its
// ABOUT-THIS-FOLDER.txt files (Box 1 4.2 to 4.4). It does not read settings.

const fs = require('fs');
const path = require('path');
const { FOLDERS, FILES } = require('../shared/constants');

// Box 2 file 02, 2.9: development uses dev-data; installed uses Documents\Deskhub,
// unless Documents is synced by OneDrive (OVERRIDE for data safety).
function resolveRoot({ isPackaged, projectDir, documentsDir, localAppDataDir }) {
  if (!isPackaged) {
    return { root: path.join(projectDir, 'dev-data'), reason: 'development' };
  }
  if (/onedrive/i.test(documentsDir)) {
    return { root: path.join(localAppDataDir, 'Deskhub'), reason: 'onedrive' };
  }
  return { root: path.join(documentsDir, 'Deskhub'), reason: 'documents' };
}

const ABOUT_TEXT = {
  '': ['This is the Deskhub data folder.', 'Everything Deskhub stores on this laptop is in here.', 'Deleting it removes your profiles, logins, settings and logs.'],
  [FOLDERS.settings]: ['Deskhub settings: app settings, the platform list and the profile list.', 'Safe to delete when Deskhub is closed. Deskhub then starts with its defaults.'],
  [FOLDERS.profiles]: ['One folder per profile. Each holds that profile\'s saved logins and site data.', 'Deleting a profile folder signs that person out of every platform.'],
  [FOLDERS.logs]: ['Daily log files that help find problems. They hold no conversations or passwords.', 'Safe to delete at any time. Files older than 14 days are removed automatically.'],
  [FOLDERS.savedFiles]: ['Reserved for a future version of Deskhub. It is empty now.', 'Safe to delete.'],
  [FOLDERS.backups]: ['Copies of files Deskhub repaired or upgraded.', 'Safe to delete once you no longer need the old copies.'],
  [FOLDERS.internal]: ['Internal files the app needs.', 'Safe to delete when Deskhub is closed.'],
};

function writeAbout(folder, key, fsImpl) {
  const target = path.join(folder, FILES.about);
  if (fsImpl.existsSync(target)) return;
  fsImpl.writeFileSync(target, `${ABOUT_TEXT[key].join('\n')}\n`, 'utf8');
}

function ensureTree(root, fsImpl = fs) {
  fsImpl.mkdirSync(root, { recursive: true });
  writeAbout(root, '', fsImpl);
  for (const key of Object.keys(ABOUT_TEXT)) {
    if (key === '') continue;
    const folder = path.join(root, key);
    fsImpl.mkdirSync(folder, { recursive: true });
    writeAbout(folder, key, fsImpl);
  }
  return {
    root,
    settingsDir: path.join(root, FOLDERS.settings),
    profilesDir: path.join(root, FOLDERS.profiles),
    logsDir: path.join(root, FOLDERS.logs),
    backupsDir: path.join(root, FOLDERS.backups),
    internalDir: path.join(root, FOLDERS.internal),
  };
}

function ensureProfileFolder(profileFolder, fsImpl = fs) {
  fsImpl.mkdirSync(path.join(profileFolder, FOLDERS.sessionStore), { recursive: true });
  const target = path.join(profileFolder, FILES.about);
  if (!fsImpl.existsSync(target)) {
    const lines = ['This profile\'s saved logins and site data.', 'Safe to delete when Deskhub is closed. The person will need to sign in again.'];
    fsImpl.writeFileSync(target, `${lines.join('\n')}\n`, 'utf8');
  }
}

module.exports = { resolveRoot, ensureTree, ensureProfileFolder };
