// Creation options for the shell and for platform views (Box 2 02-2.2.1).
// Kept in one place so a unit test can check the security settings (R-SEC-01).
// Platform views never get a preload script (R-SCOPE-03).

function shellWebPreferences(preloadPath, extraArgs = []) {
  const prefs = {
    preload: preloadPath,
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
    webSecurity: true,
  };
  if (Array.isArray(extraArgs) && extraArgs.length > 0) {
    prefs.additionalArguments = extraArgs;
  }
  return prefs;
}

function platformWebPreferences(profileSession) {
  return {
    session: profileSession,
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
    webSecurity: true,
  };
}

// Small sign-in window for pages that need a pop-up (Box 1 2.9.7, E-24).
function signInWindowOptions(parentWindow, host, profileSession = null) {
  const webPreferences = {
    contextIsolation: true,
    nodeIntegration: false,
    sandbox: true,
    webSecurity: true,
  };
  if (profileSession) webPreferences.session = profileSession;
  return {
    parent: parentWindow,
    modal: true,
    width: 520,
    height: 700,
    minimizable: false,
    maximizable: false,
    autoHideMenuBar: true,
    title: host,
    webPreferences,
  };
}

module.exports = { shellWebPreferences, platformWebPreferences, signInWindowOptions };
