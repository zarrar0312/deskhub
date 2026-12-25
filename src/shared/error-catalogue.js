// One source of truth for error codes and wording (Box 1 file 07).
// Holds text only. Placeholders: NAME is replaced by the platform name.

const ERRORS = {
  'E-NET-001': {
    where: 'view',
    title: 'No internet connection',
    body: 'Deskhub cannot reach NAME right now. Your logins are safe.',
    primary: { label: 'Try again', action: 'reload' },
    secondary: { label: 'Go Home', action: 'home' },
  },
  'E-NET-002': {
    where: 'view',
    title: 'NAME is not responding',
    body: 'The site took too long to open. It may be busy or down.',
    primary: { label: 'Try again', action: 'reload' },
    secondary: { label: 'Open in my browser', action: 'browser' },
  },
  'E-NET-003': {
    where: 'view',
    title: 'NAME could not be opened',
    body: 'The page did not load. Nothing on your laptop is wrong.',
    primary: { label: 'Try again', action: 'reload' },
    secondary: { label: 'Go Home', action: 'home' },
  },
  'E-NET-005': {
    where: 'view',
    title: 'This connection is not secure',
    body: "Deskhub stopped because the site's security check failed. Deskhub will not continue to protect your account.",
    primary: { label: 'Go Home', action: 'home' },
    secondary: { label: 'Open in my browser', action: 'browser' },
  },
  'E-SIGN-001': {
    where: 'view',
    title: 'NAME does not allow sign-in here',
    body: 'Some sites block sign-in inside other apps. That is their choice, and Deskhub does not get around it. You can sign in with another method NAME offers, or use NAME in your normal browser.',
    primary: { label: 'Open NAME in my browser', action: 'browser' },
    secondary: { label: 'Go Home', action: 'home' },
  },
  'E-SIGN-002': {
    where: 'toast',
    title: 'Signed out of NAME.',
    body: 'NAME ended your session. Sign in again to continue.',
  },
  'E-VIEW-001': {
    where: 'view',
    title: 'NAME is sleeping',
    body: 'Deskhub paused it to save memory.',
    primary: { label: 'Wake NAME', action: 'wake' },
  },
  'E-VIEW-003': {
    where: 'view',
    title: 'NAME stopped working',
    body: "This platform's page crashed. Deskhub and your other platforms are fine.",
    primary: { label: 'Reload NAME', action: 'reload' },
    secondary: { label: 'Go Home', action: 'home' },
  },
  'E-VIEW-004': {
    where: 'view',
    title: 'NAME could not start',
    body: "Deskhub could not prepare this profile's storage for NAME.",
    primary: { label: 'Try again', action: 'reload' },
    secondary: { label: 'Open data folder', action: 'dataFolder' },
  },
  'E-DATA-001': {
    where: 'banner',
    title: 'Settings were reset',
    body: 'A settings file was damaged. Deskhub saved a copy and restored the defaults. Your logins are not affected.',
    primary: { label: 'Open backups folder', action: 'backupsFolder' },
    secondary: { label: 'Dismiss', action: 'dismiss' },
  },
  'E-DATA-002': {
    where: 'banner',
    title: 'A profile file was repaired',
    body: "One profile's details could not be read. Deskhub restored it from a safe copy or created a fresh one. Your logins may need to be entered again.",
    primary: { label: 'Dismiss', action: 'dismiss' },
  },
  'E-DATA-003': {
    where: 'dialog',
    title: 'This data is from a newer Deskhub',
    body: 'These files were made by a newer version. To avoid damaging them, this version will not open them.',
    primary: { label: 'Quit', action: 'quit' },
    secondary: { label: 'Open data folder', action: 'dataFolder' },
  },
  'E-DATA-004': {
    where: 'banner',
    title: 'The platform list was restored',
    body: 'The platform list was damaged and has been replaced with the standard list.',
    primary: { label: 'Dismiss', action: 'dismiss' },
  },
  'E-DISK-001': {
    where: 'banner',
    title: 'Deskhub cannot save changes',
    body: 'Your laptop is out of space or Windows blocked saving in the Deskhub folder. You can keep using platforms, but settings will not be remembered.',
    primary: { label: 'Open data folder', action: 'dataFolder' },
    secondary: { label: 'Try again', action: 'retrySave' },
  },
  'E-APP-002': {
    where: 'dialog',
    title: 'Deskhub could not start properly',
    body: 'Something went wrong while starting. Deskhub saved details to its log.',
    primary: { label: 'Quit', action: 'quit' },
    secondary: { label: 'Copy details', action: 'copyDetails' },
  },
};

const CALM_MESSAGES = {
  'M-CAPTURE-SAVED': 'Saved to your Library.',
  'M-CAPTURING': 'Capturing this chat...',
  'M-CAPTURE-UNSUPPORTED': "Desk Hub can't read this NAME chat automatically yet. You can copy the text and paste it into the next chat instead.",
  'M-DROP-REFUSED': "NAME doesn't accept dropped files here. Copy the file and paste it into the chat box.",
  'M-CHAT-LONG': 'This chat is long. Some AI tools may not accept all of it at once. Want to split it into parts?',
  'M-PHOTO-NO-SVG': "This image is a photo, so SVG isn't available. PNG, JPG and WebP are.",
  'M-VIDEO-LARGE': 'The video is large. Converting it may take a few minutes and use more battery. Continue?',
  'M-PREVIEW-UNSUPPORTED': "That file type can't be previewed here yet. You can still download or copy it.",
  'M-NAME-TAKEN': 'That name is already used by another account. Try a different one.',
  'M-ACCOUNT-UNSAVED': "This account has no sign-in yet, so it isn't saved. Sign in with Google to keep it.",
  'M-UNSAVED-EDITOR': "You have changes that aren't saved. Save them, or close without saving?",
  'M-URL-BLOCKED': 'This address is not allowed in Desk Hub.',
  'M-URL-EXISTS': 'Already in your Toolbox.',
  'M-MANY-PANES': 'Many chats are open and may slow your computer.',
  'login.opening': 'Opening your browser so you can sign in with Google.',
  'login.waiting': "Finish signing in in your browser. Desk Hub will continue when you're done.",
  'login.success': 'Signed in as {nickname}.',
  'login.cancelled': 'Sign-in was closed before it finished. No account was added.',
  'login.denied': "Google said the sign-in wasn't allowed, so no account was added. You can try again with another Google account.",
  'login.timeout': 'Sign-in took too long, so Desk Hub stopped waiting. No account was added. You can try again.',
  'login.stateMismatch': "That sign-in didn't match the one Desk Hub started, so it was ignored. Please try again.",
  'login.noEmail': "Google didn't share a verified email address, so no account was added. An account needs a verified email.",
  'login.duplicate': 'That Google account is already added as {nickname}.',
  'login.browserFailed': "Desk Hub couldn't open your browser. You can try the other sign-in option.",
  'login.portFailed': "Desk Hub couldn't start the local step it needs for browser sign-in. You can try the other sign-in option.",
  'login.offline': "Desk Hub couldn't reach Google. Check your internet connection and try again.",
  'login.notConfigured': "Google sign-in isn't set up in this copy of Desk Hub yet.",
  'login.clientRejected': "Google didn't accept this app's sign-in settings. The details are in the local log.",
  'login.builtinBlocked': 'Google does not allow sign-in inside apps. Use your browser.',
  'login.paneFirstTime': 'First time: sign in to {platform} once. Desk Hub will remember it.',
  'login.paneBlocked': "{platform} asked Google to sign you in, and Google does not allow that inside apps. Use email here instead, or open {platform} in your normal browser.",
  'login.paneWaiting': 'Finish signing in in your browser. This window will update when you return.',
  'login.paneDone': 'Signed in on this computer. Reload to use it here.',
  'account.missingContainer': "This account's sign-in was not saved. Sign in again.",
  'keys.conflict': "{keys} is already used for '{action}'. You can swap them or choose other keys.",
  'keys.reserved': "Windows keeps {keys} for itself, so Desk Hub can't use it. Try another combination.",
  'keys.needModifier': "Please include Ctrl, Alt or Shift so it doesn't interfere with typing.",
  'keys.saved': 'Shortcut saved.',
  'keys.reset': 'Shortcut restored to its original keys.',
  'reopen.none': "There's no closed chat to reopen.",
  'reopen.guest': "That was a Guest chat, so it opens fresh. The earlier conversation isn't kept.",
  'reopen.accountGone': "That chat belonged to an account that has been removed, so it can't be reopened.",
};

function calmMessage(key, varsOrPlatform) {
  let msg = CALM_MESSAGES[key] || '';
  if (typeof varsOrPlatform === 'string') {
    msg = msg.replace(/NAME/g, varsOrPlatform || 'this platform');
    msg = msg.replace(/\{platform\}/g, varsOrPlatform || 'this platform');
  } else if (varsOrPlatform && typeof varsOrPlatform === 'object') {
    for (const [k, v] of Object.entries(varsOrPlatform)) {
      msg = msg.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v ?? ''));
    }
  }
  return msg.replace(/NAME/g, 'this platform');
}

function describeError(code, platformName) {
  const entry = ERRORS[code] || ERRORS['E-APP-002'];
  const fill = (text) => text.replace(/NAME/g, platformName || 'this platform');
  const shape = (button) => (button ? { label: fill(button.label), action: button.action } : null);
  return {
    code: ERRORS[code] ? code : 'E-APP-002',
    where: entry.where,
    title: fill(entry.title),
    body: fill(entry.body),
    primary: shape(entry.primary),
    secondary: shape(entry.secondary),
  };
}

module.exports = { ERRORS, CALM_MESSAGES, calmMessage, describeError };
