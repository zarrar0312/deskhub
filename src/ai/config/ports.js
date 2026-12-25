// Local loopback port assignments and validators for Desk Hub Page 4 services.
// Calls nothing external. Called by src/ai/engine, gateway, speech, work, and tests.

'use strict';

const fs = require('fs');
const path = require('path');

const LOOPBACK_HOST = '127.0.0.1';

const DEFAULT_PORTS = Object.freeze({
  ollama: 11500,
  gateway: 11501,
  owui: 11502,
  stt: 11503,
  tts: 11504,
  opencode: 11505,
});

const PORT_ENV_KEYS = Object.freeze({
  ollama: 'DESKHUB_PORT_OLLAMA',
  gateway: 'DESKHUB_PORT_GATEWAY',
  owui: 'DESKHUB_PORT_OWUI',
  stt: 'DESKHUB_PORT_STT',
  tts: 'DESKHUB_PORT_TTS',
  opencode: 'DESKHUB_PORT_OPENCODE',
});

function isValidPort(value) {
  return Number.isInteger(value) && value >= 1024 && value <= 65535;
}

function assertLoopbackHost(host) {
  if (host !== LOOPBACK_HOST) {
    throw new Error(`Security policy requires local loopback binding (${LOOPBACK_HOST}), got: ${String(host)}`);
  }
  return LOOPBACK_HOST;
}

function readRuntimePorts(runtimeJsonPath) {
  if (!runtimeJsonPath || !fs.existsSync(runtimeJsonPath)) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(runtimeJsonPath, 'utf8'));
    return parsed && typeof parsed.ports === 'object' && parsed.ports !== null ? parsed.ports : {};
  } catch {
    return {};
  }
}

function resolvePorts({ runtimeJsonPath = null, env = process.env, overrides = {} } = {}) {
  const fromRuntime = readRuntimePorts(runtimeJsonPath);
  const resolved = {};
  for (const [service, fallback] of Object.entries(DEFAULT_PORTS)) {
    const envKey = PORT_ENV_KEYS[service];
    const envRaw = env && env[envKey] !== undefined ? Number(env[envKey]) : undefined;
    const runtimeRaw = fromRuntime[service] !== undefined ? Number(fromRuntime[service]) : undefined;
    const overrideRaw = overrides[service] !== undefined ? Number(overrides[service]) : undefined;

    if (isValidPort(overrideRaw)) resolved[service] = overrideRaw;
    else if (isValidPort(envRaw)) resolved[service] = envRaw;
    else if (isValidPort(runtimeRaw)) resolved[service] = runtimeRaw;
    else resolved[service] = fallback;
  }
  return Object.freeze(resolved);
}

function serviceUrl(service, portMap = DEFAULT_PORTS, urlPath = '') {
  const port = portMap[service];
  if (!isValidPort(port)) {
    throw new Error(`Unknown or invalid Page 4 service port for: ${service}`);
  }
  const suffix = urlPath ? (urlPath.startsWith('/') ? urlPath : `/${urlPath}`) : '';
  return `http://${LOOPBACK_HOST}:${port}${suffix}`;
}

module.exports = {
  LOOPBACK_HOST,
  DEFAULT_PORTS,
  PORT_ENV_KEYS,
  isValidPort,
  assertLoopbackHost,
  resolvePorts,
  serviceUrl,
};
