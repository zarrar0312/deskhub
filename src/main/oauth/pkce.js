// RFC 7636 PKCE and OAuth 2.0 CSRF / OIDC random token helpers.
// Uses only Node's cryptographically secure randomBytes and SHA-256; never Math.random().

const crypto = require('crypto');

function base64url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function makeVerifier(byteLength = 32) {
  // 32 random bytes -> 43 URL-safe base64url characters (RFC 7636 allows 43..128).
  const len = Math.max(32, Math.min(96, byteLength));
  return base64url(crypto.randomBytes(len));
}

function challengeFrom(verifier) {
  if (typeof verifier !== 'string' || verifier.length < 43 || verifier.length > 128) {
    throw new Error('PKCE verifier must be 43 to 128 characters.');
  }
  const digest = crypto.createHash('sha256').update(verifier, 'ascii').digest();
  return base64url(digest);
}

function makeState(byteLength = 24) {
  return base64url(crypto.randomBytes(byteLength));
}

function makeNonce(byteLength = 24) {
  return base64url(crypto.randomBytes(byteLength));
}

function safeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

module.exports = {
  base64url,
  makeVerifier,
  challengeFrom,
  makeState,
  makeNonce,
  safeEqual,
};
