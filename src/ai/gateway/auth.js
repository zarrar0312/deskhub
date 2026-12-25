// Fastify loopback Host, Origin, and constant-time Bearer token guard (P2 Security).
// Rejects DNS rebinding, rogue web Origins, and unauthenticated requests to localhost:11501.

'use strict';

const crypto = require('node:crypto');

function isAllowedHostHeader(hostHeader, expectedPort) {
  if (!hostHeader || typeof hostHeader !== 'string') return false;
  const clean = hostHeader.trim().toLowerCase();
  const allowed = new Set([
    `127.0.0.1:${expectedPort}`,
    `localhost:${expectedPort}`,
    '127.0.0.1',
    'localhost',
  ]);
  return allowed.has(clean);
}

function isAllowedOriginHeader(originHeader) {
  if (!originHeader) return true; // Non-browser local IPC / Node fetch clients omit Origin.
  const clean = String(originHeader).trim().toLowerCase();
  if (clean === 'null' || clean.startsWith('file://') || clean.startsWith('app://')) {
    return true;
  }
  return (
    clean.startsWith('http://127.0.0.1:') ||
    clean === 'http://127.0.0.1' ||
    clean.startsWith('http://localhost:') ||
    clean === 'http://localhost'
  );
}

function safeEqualToken(expectedToken, actualToken) {
  if (typeof expectedToken !== 'string' || typeof actualToken !== 'string') return false;
  const a = Buffer.from(expectedToken, 'utf8');
  const b = Buffer.from(actualToken, 'utf8');
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function attachGatewayAuth(fastify, { port, getPort = null, getBearerToken }) {
  fastify.addHook('onRequest', async (request, reply) => {
    const activePort = typeof getPort === 'function' ? getPort() : port;
    const hostHeader = request.headers.host;
    if (!isAllowedHostHeader(hostHeader, activePort)) {
      reply.code(403).send({
        error: {
          code: 'FORBIDDEN_HOST',
          message: 'Desk Hub gateway accepts local loopback requests only.',
        },
      });
      return reply;
    }

    const originHeader = request.headers.origin;
    if (!isAllowedOriginHeader(originHeader)) {
      reply.code(403).send({
        error: {
          code: 'FORBIDDEN_ORIGIN',
          message: 'Cross-origin access to Desk Hub gateway is blocked.',
        },
      });
      return reply;
    }

    const authHeader = String(request.headers.authorization || '');
    const match = /^Bearer\s+(.+)$/i.exec(authHeader);
    const provided = match ? match[1].trim() : '';
    const expected = getBearerToken();

    if (!safeEqualToken(expected, provided)) {
      reply.code(401).send({
        error: {
          code: 'UNAUTHORIZED',
          message: 'Missing or invalid local Desk Hub gateway token.',
        },
      });
      return reply;
    }
    return undefined;
  });
}

module.exports = {
  isAllowedHostHeader,
  isAllowedOriginHeader,
  safeEqualToken,
  attachGatewayAuth,
};
