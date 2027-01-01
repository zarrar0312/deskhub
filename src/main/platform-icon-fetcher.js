// Automatic platform logo fetcher (spec 07-logos.md section B).
// Uses an isolated cookie-free partition ('icon-fetch'), HTTPS only, public hosts only,
// 5s timeout per request, <= 1 MB image cap, 30-day cache under userData/platform-icons/.
// Never uses third-party favicon services. Returned as data: URL for <img> only.

const fs = require('fs');
const path = require('path');
const net = require('net');
const dns = require('dns').promises;

const MAX_BYTES = 1024 * 1024; // 1 MB
const TIMEOUT_MS = 5000;
const REFRESH_MS = 30 * 24 * 60 * 60 * 1000;

function isPrivateIp(addr) {
  if (!addr) return true;
  if (addr === '::1' || addr === '::' || addr.startsWith('fc') || addr.startsWith('fd') || addr.startsWith('fe80:')) return true;
  const v4 = addr.startsWith('::ffff:') ? addr.slice(7) : addr;
  const m = v4.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return (
    a === 0
    || a === 10
    || a === 127
    || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168)
    || a >= 224
  );
}

async function isPublicHttpsUrl(rawUrl) {
  let u;
  try {
    u = new URL(rawUrl);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:') return null;
  const host = u.hostname.toLowerCase();
  if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return null;
  if (net.isIP(host)) {
    return isPrivateIp(host) ? null : u;
  }
  try {
    const records = await dns.lookup(host, { all: true });
    if (!records || records.length === 0) return null;
    if (records.some((r) => isPrivateIp(r.address))) return null;
    return u;
  } catch {
    return null;
  }
}

function extFromMime(mime, urlStr) {
  const m = String(mime || '').toLowerCase();
  if (m.includes('svg')) return 'svg';
  if (m.includes('png')) return 'png';
  if (m.includes('webp')) return 'webp';
  if (m.includes('jpeg') || m.includes('jpg')) return 'jpg';
  if (m.includes('icon') || m.includes('ico')) return 'ico';
  if (/\.svg(\?|$)/i.test(urlStr)) return 'svg';
  if (/\.png(\?|$)/i.test(urlStr)) return 'png';
  if (/\.webp(\?|$)/i.test(urlStr)) return 'webp';
  if (/\.ico(\?|$)/i.test(urlStr)) return 'ico';
  return null;
}

function mimeFromExt(ext) {
  if (ext === 'svg') return 'image/svg+xml';
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'jpg') return 'image/jpeg';
  if (ext === 'ico') return 'image/x-icon';
  return 'application/octet-stream';
}

function extractCandidateLinks(html, baseUrl) {
  const links = [];
  const tagRe = /<link\b[^>]*>/gi;
  let m;
  while ((m = tagRe.exec(html)) !== null) {
    const tag = m[0];
    const relMatch = tag.match(/\brel\s*=\s*["']([^"']+)["']/i);
    const hrefMatch = tag.match(/\bhref\s*=\s*["']([^"']+)["']/i);
    if (!relMatch || !hrefMatch) continue;
    const rel = relMatch[1].toLowerCase();
    const href = hrefMatch[1].trim();
    if (!href) continue;
    if (/\b(icon|shortcut icon|apple-touch-icon)\b/.test(rel)) {
      const sizesMatch = tag.match(/\bsizes\s*=\s*["']([^"']+)["']/i);
      const typeMatch = tag.match(/\btype\s*=\s*["']([^"']+)["']/i);
      const sizeVal = sizesMatch ? parseInt(sizesMatch[1].split('x')[0], 10) || 0 : 0;
      const isSvg = (typeMatch && typeMatch[1].toLowerCase().includes('svg')) || /\.svg(\?|$)/i.test(href);
      try {
        links.push({ url: new URL(href, baseUrl).toString(), isSvg, size: sizeVal });
      } catch {}
    }
  }
  const manifestMatch = html.match(/<link\b[^>]*rel\s*=\s*["']manifest["'][^>]*href\s*=\s*["']([^"']+)["']/i)
    || html.match(/<link\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*rel\s*=\s*["']manifest["']/i);
  let manifestUrl = null;
  if (manifestMatch) {
    try { manifestUrl = new URL(manifestMatch[1], baseUrl).toString(); } catch {}
  }
  // Best first: SVG, then largest PNG (>= 64px), then any other.
  links.sort((a, b) => {
    if (a.isSvg !== b.isSvg) return a.isSvg ? -1 : 1;
    return b.size - a.size;
  });
  return { links, manifestUrl };
}

function createPlatformIconFetcher({ userDataDir, electronSession, bundledHosts = new Set(), logger, fsImpl = fs }) {
  const cacheDir = path.join(userDataDir, 'platform-icons');
  const inFlight = new Map();

  function safeHostKey(rawHost) {
    return String(rawHost || '').toLowerCase().replace(/^www\./, '').replace(/[^a-z0-9.-]/g, '');
  }

  function findCachedFile(host) {
    try {
      if (!fsImpl.existsSync(cacheDir)) return null;
      const prefix = `${host}.`;
      const hit = fsImpl.readdirSync(cacheDir).find((f) => f.startsWith(prefix));
      if (!hit) return null;
      const full = path.join(cacheDir, hit);
      const stat = fsImpl.statSync(full);
      const ext = hit.slice(prefix.length);
      return { full, ext, ageMs: Date.now() - stat.mtimeMs };
    } catch {
      return null;
    }
  }

  function readCachedDataUrl(host) {
    const cached = findCachedFile(host);
    if (!cached) return null;
    try {
      const buf = fsImpl.readFileSync(cached.full);
      return { dataUrl: `data:${mimeFromExt(cached.ext)};base64,${buf.toString('base64')}`, fresh: cached.ageMs < REFRESH_MS };
    } catch {
      return null;
    }
  }

  function deleteForHost(rawHost) {
    const host = safeHostKey(rawHost);
    if (!host) return;
    const cached = findCachedFile(host);
    if (cached) {
      try { fsImpl.rmSync(cached.full, { force: true }); } catch {}
    }
  }

  async function safeFetch(url) {
    const checked = await isPublicHttpsUrl(url);
    if (!checked || !electronSession) return null;
    const sess = electronSession.fromPartition('icon-fetch', { cache: false });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await sess.fetch(checked.toString(), { signal: controller.signal, redirect: 'follow' });
      clearTimeout(timer);
      if (!res.ok) return null;
      // Re-verify final URL after redirect is still public HTTPS.
      if (res.url && !(await isPublicHttpsUrl(res.url))) return null;
      return res;
    } catch {
      clearTimeout(timer);
      return null;
    }
  }

  async function downloadImage(url, host) {
    const res = await safeFetch(url);
    if (!res) return null;
    const ct = res.headers?.get?.('content-type') || '';
    if (!ct.toLowerCase().startsWith('image/') && !/\.(ico|svg|png|webp|jpg)(\?|$)/i.test(url)) return null;
    const ab = await res.arrayBuffer();
    if (ab.byteLength === 0 || ab.byteLength > MAX_BYTES) return null;
    const ext = extFromMime(ct, url);
    if (!ext) return null;
    const buf = Buffer.from(ab);
    fsImpl.mkdirSync(cacheDir, { recursive: true });
    deleteForHost(host);
    const outPath = path.join(cacheDir, `${host}.${ext}`);
    fsImpl.writeFileSync(outPath, buf);
    return `data:${mimeFromExt(ext)};base64,${buf.toString('base64')}`;
  }

  async function fetchIconForUrl(rawUrl) {
    let host;
    try {
      host = safeHostKey(new URL(rawUrl).hostname);
    } catch {
      return null;
    }
    if (!host || bundledHosts.has(host)) return null;
    const cached = readCachedDataUrl(host);
    if (cached && cached.fresh) return cached.dataUrl;
    if (inFlight.has(host)) return inFlight.get(host);

    const task = (async () => {
      try {
        const originUrl = `https://${host}/`;
        const pageRes = await safeFetch(originUrl);
        if (pageRes) {
          const ct = (pageRes.headers?.get?.('content-type') || '').toLowerCase();
          if (ct.includes('text/html')) {
            const html = (await pageRes.text()).slice(0, 200_000);
            const { links, manifestUrl } = extractCandidateLinks(html, pageRes.url || originUrl);
            for (const c of links) {
              const saved = await downloadImage(c.url, host);
              if (saved) return saved;
            }
            if (manifestUrl) {
              const mRes = await safeFetch(manifestUrl);
              if (mRes) {
                try {
                  const man = await mRes.json();
                  if (man && Array.isArray(man.icons)) {
                    const sorted = [...man.icons].sort((a, b) => (parseInt(b.sizes, 10) || 0) - (parseInt(a.sizes, 10) || 0));
                    for (const ic of sorted) {
                      if (!ic.src) continue;
                      const iconUrl = new URL(ic.src, manifestUrl).toString();
                      const saved = await downloadImage(iconUrl, host);
                      if (saved) return saved;
                    }
                  }
                } catch {}
              }
            }
          }
        }
        const fallback = await downloadImage(`https://${host}/favicon.ico`, host);
        if (fallback) return fallback;
        return cached ? cached.dataUrl : null;
      } catch (err) {
        if (logger) logger.warn('iconFetch', { reason: err.message }, 'failed');
        return cached ? cached.dataUrl : null;
      } finally {
        inFlight.delete(host);
      }
    })();

    inFlight.set(host, task);
    return task;
  }

  async function saveFromFaviconList(rawHost, favicons) {
    const host = safeHostKey(rawHost);
    if (!host || bundledHosts.has(host) || !Array.isArray(favicons)) return null;
    for (const f of favicons) {
      const saved = await downloadImage(f, host);
      if (saved) return saved;
    }
    return null;
  }

  function listCached() {
    const out = {};
    try {
      if (!fsImpl.existsSync(cacheDir)) return out;
      for (const file of fsImpl.readdirSync(cacheDir)) {
        const dot = file.lastIndexOf('.');
        if (dot <= 0) continue;
        const host = file.slice(0, dot);
        const ext = file.slice(dot + 1);
        const buf = fsImpl.readFileSync(path.join(cacheDir, file));
        out[host] = `data:${mimeFromExt(ext)};base64,${buf.toString('base64')}`;
      }
    } catch {}
    return out;
  }

  return {
    fetchIconForUrl,
    saveFromFaviconList,
    readCachedDataUrl: (h) => readCachedDataUrl(safeHostKey(h))?.dataUrl || null,
    listCached,
    deleteForHost,
    isPublicHttpsUrl,
  };
}

module.exports = {
  isPrivateIp,
  isPublicHttpsUrl,
  extractCandidateLinks,
  createPlatformIconFetcher,
};
