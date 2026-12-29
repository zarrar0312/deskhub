// Applies persisted theme before first paint without loosening CSP (spec 12 §3).
try {
  var savedTheme = window.localStorage && window.localStorage.getItem('deskhub-theme');
  if (savedTheme === 'light' || savedTheme === 'dark') {
    document.documentElement.setAttribute('data-theme', savedTheme);
  }
} catch (_) {
  // Ignore storage errors in restricted contexts.
}
