// Verified OCI v2 fallback puller when Windows Go runtime hits x509 unknown authority
// under corporate/sandbox proxy certs configured via NODE_EXTRA_CA_CERTS / SSL_CERT_FILE.
// Uses Node fetch (strict TLS verified against NODE_EXTRA_CA_CERTS) and SHA-256 per blob.

'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { PINNED_OLLAMA } = require('./installer');

function parseModelRef(modelTag) {
  const [namePart, tagPart] = String(modelTag || '').split(':');
  const tag = tagPart || 'latest';
  const parts = namePart.split('/');
  if (parts.length === 1) {
    return { registry: 'registry.ollama.ai', namespace: 'library', model: parts[0], tag };
  }
  if (parts.length === 2 && !parts[0].includes('.')) {
    return { registry: 'registry.ollama.ai', namespace: parts[0], model: parts[1], tag };
  }
  return { registry: parts[0], namespace: parts[1], model: parts.slice(2).join('/'), tag };
}

async function fetchFollowManualRedirect(url, headers = {}, fetchImpl = global.fetch, signal = null) {
  let res = await fetchImpl(url, { redirect: 'manual', headers, signal });
  if (res && (res.status === 301 || res.status === 302 || res.status === 307 || res.status === 308)) {
    const loc = res.headers && res.headers.get ? res.headers.get('location') : null;
    if (!loc) return res;
    res = await fetchImpl(loc, { redirect: 'follow', signal });
  }
  return res;
}

async function downloadVerifiedBlob({ blobUrl, destFile, expectedDigest, expectedSize = 0, onProgress = null, fetchImpl = global.fetch, signal = null }) {
  if (fs.existsSync(destFile)) {
    const stat = fs.statSync(destFile);
    if (!expectedSize || stat.size === expectedSize) {
      return { cached: true, bytes: stat.size };
    }
  }

  fs.mkdirSync(path.dirname(destFile), { recursive: true });
  const partFile = `${destFile}.part`;

  const res = await fetchFollowManualRedirect(blobUrl, {}, fetchImpl, signal);
  if (!res || !res.ok) {
    throw new Error(`Registry blob fetch failed (${res ? res.status : 0}) for ${expectedDigest}`);
  }

  const total = expectedSize || Number(res.headers?.get?.('content-length') || 0);
  let completed = 0;
  const hash = crypto.createHash('sha256');
  const expectedHex = expectedDigest.replace(/^sha256:/i, '').toLowerCase();
  const nodeStream = typeof res.body?.getReader === 'function' ? Readable.fromWeb(res.body) : res.body;

  nodeStream.on('data', (chunk) => {
    completed += chunk.length;
    hash.update(chunk);
    if (onProgress) {
      onProgress({ status: `pulling ${expectedDigest.slice(0, 19)}`, digest: expectedDigest, total, completed });
    }
  });

  const ws = fs.createWriteStream(partFile);
  try {
    await pipeline(nodeStream, ws);
    const actualHex = hash.digest('hex').toLowerCase();
    if (actualHex !== expectedHex) {
      throw new Error(`Blob SHA-256 mismatch for ${expectedDigest}: got ${actualHex}`);
    }
    fs.renameSync(partFile, destFile);
    return { cached: false, bytes: completed };
  } catch (err) {
    fs.rmSync(partFile, { force: true });
    throw err;
  }
}

async function pullOciDirect({ modelTag, modelsDir, onProgress = null, fetchImpl = global.fetch, signal = null }) {
  const ref = parseModelRef(modelTag);
  const manifestUrl = `https://${ref.registry}/v2/${ref.namespace}/${ref.model}/manifests/${ref.tag}`;
  const headers = {
    Accept: 'application/vnd.docker.distribution.manifest.v2+json, application/vnd.oci.image.manifest.v1+json',
  };

  if (onProgress) onProgress({ status: 'pulling manifest' });
  const mRes = await fetchImpl(manifestUrl, { headers, signal });
  if (!mRes || !mRes.ok) {
    throw new Error(`Manifest fetch failed (${mRes ? mRes.status : 0}) for ${modelTag}`);
  }
  const manifestText = await mRes.text();
  const manifest = JSON.parse(manifestText);
  const items = [];
  if (manifest.config && manifest.config.digest) items.push(manifest.config);
  if (Array.isArray(manifest.layers)) items.push(...manifest.layers);

  if (onProgress) {
    for (const item of items) {
      if (item && item.digest && item.size) {
        onProgress({ status: 'pulling manifest', digest: item.digest, total: item.size, completed: 0 });
      }
    }
  }

  const blobsDir = path.join(modelsDir, 'blobs');
  for (const item of items) {
    const digestFilename = item.digest.replace(':', '-');
    const destFile = path.join(blobsDir, digestFilename);
    const blobUrl = `https://${ref.registry}/v2/${ref.namespace}/${ref.model}/blobs/${item.digest}`;
    await downloadVerifiedBlob({
      blobUrl,
      destFile,
      expectedDigest: item.digest,
      expectedSize: item.size || 0,
      onProgress,
      fetchImpl,
      signal,
    });
  }

  if (onProgress) onProgress({ status: 'verifying sha256 digest' });
  const manifestFile = path.join(modelsDir, 'manifests', ref.registry, ref.namespace, ref.model, ref.tag);
  fs.mkdirSync(path.dirname(manifestFile), { recursive: true });
  fs.writeFileSync(manifestFile, manifestText, 'utf8');

  if (onProgress) onProgress({ status: 'success' });
  return { status: 'success', via: 'node-verified-oci', modelTag };
}

module.exports = {
  parseModelRef,
  downloadVerifiedBlob,
  pullOciDirect,
};
