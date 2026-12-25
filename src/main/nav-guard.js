// Decides what happens to every navigation or new-window request of a platform
// view (Box 1 6.4, Box 2 02-2.5). Pure logic: no Electron, no network.
// Matching uses the parsed host, never a piece of the address text.

function normaliseHost(host) {
  return String(host).toLowerCase().replace(/\.+$/, '');
}

function hostMatches(host, listedHost) {
  const listed = normaliseHost(listedHost);
  return host === listed || host.endsWith(`.${listed}`);
}

// Returns { decision: 'stay' | 'auth-window' | 'external' | 'block', host, reason }.
// kind: 'navigation' (top-level page change) or 'popup' (new window request).
function decide(platform, rawUrl, kind = 'navigation') {
  let url;
  try {
    url = new URL(String(rawUrl));
  } catch (error) {
    return { decision: 'block', host: '', reason: 'unparsable' };
  }
  const scheme = url.protocol.toLowerCase();
  if (scheme === 'mailto:') return { decision: 'external', host: '', reason: 'mail' };
  if (scheme !== 'https:' && scheme !== 'http:') return { decision: 'block', host: '', reason: 'scheme' };
  // A user name or password in the address is a classic disguise trick.
  if (url.username || url.password) return { decision: 'block', host: normaliseHost(url.hostname), reason: 'userinfo' };
  const host = normaliseHost(url.hostname);
  if (!host) return { decision: 'block', host: '', reason: 'no-host' };
  if (scheme === 'http:') {
    // Insecure pages are refused inside the app (Box 1 6.4 rule 5). Other sites go to the browser.
    const known = [...platform.allowedHosts, ...platform.authHosts].some((listed) => hostMatches(host, listed));
    if (known) return { decision: 'block', host, reason: 'insecure' };
    return { decision: 'external', host, reason: 'other-host-insecure' };
  }
  if (platform.authHosts.some((listed) => hostMatches(host, listed))) {
    return { decision: kind === 'popup' ? 'auth-window' : 'stay', host, reason: 'auth' };
  }
  if (platform.allowedHosts.some((listed) => hostMatches(host, listed))) {
    return { decision: 'stay', host, reason: 'allowed' };
  }
  return { decision: 'external', host, reason: 'other-host' };
}

module.exports = { decide, hostMatches };
