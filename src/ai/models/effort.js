// Maps user-facing Effort dial (Low / Medium / High) to concrete model role & runtime options (P4 §4.2).

'use strict';

const { CONTEXT_WINDOWS, KEEP_ALIVE_POLICY } = require('../config/limits');
const { resolveModelEntry, resolveTagForRole } = require('./catalog');

const EFFORT_PROFILES = Object.freeze({
  low: {
    effort: 'low',
    label: 'Fast',
    preferredRole: 'chat-default',
    temperature: 0.4,
    numCtx: CONTEXT_WINDOWS.defaultChatNumCtx,
    keepAlive: KEEP_ALIVE_POLICY.chatDefault,
    think: false,
  },
  medium: {
    effort: 'medium',
    label: 'Balanced',
    preferredRole: 'chat-default',
    temperature: 0.7,
    numCtx: CONTEXT_WINDOWS.defaultChatNumCtx,
    keepAlive: KEEP_ALIVE_POLICY.chatDefault,
    think: false,
  },
  high: {
    effort: 'high',
    label: 'Deep Thinking',
    preferredRole: 'chat-high',
    fallbackRole: 'chat-default',
    temperature: 0.6,
    numCtx: CONTEXT_WINDOWS.defaultChatNumCtx,
    keepAlive: KEEP_ALIVE_POLICY.chatHighThinking,
    think: true,
  },
});

function resolveEffortConfig({
  effort = 'medium',
  requestedModel = 'chat-default',
  catalog,
  installedTags = null,
} = {}) {
  const cleanEffort = EFFORT_PROFILES[effort] ? effort : 'medium';
  const profile = EFFORT_PROFILES[cleanEffort];
  const installedSet = Array.isArray(installedTags) ? new Set(installedTags) : null;

  let roleId = requestedModel;
  let highModelMissing = false;
  let think = profile.think;

  // Effort dial steers default chat model unless caller explicitly asked for vision/custom model.
  if (requestedModel === 'chat-default' || requestedModel === 'chat-high') {
    if (cleanEffort === 'high') {
      const highTag = resolveTagForRole('chat-high', catalog);
      const hasHigh = installedSet ? installedSet.has(highTag) : false;
      if (hasHigh) {
        roleId = 'chat-high';
        think = true;
      } else {
        roleId = 'chat-default';
        highModelMissing = true;
        // Fallback gracefully with chat-default without crashing or silent fail.
        think = false;
      }
    } else {
      roleId = 'chat-default';
    }
  } else if (requestedModel === 'vision-default') {
    think = false;
  }

  const entry = resolveModelEntry(roleId, catalog);
  const explicitCustomTag = !entry && roleId && !['chat-default', 'chat-high', 'vision-default'].includes(roleId)
    ? String(roleId).trim()
    : null;
  return {
    effort: cleanEffort,
    modelRole: entry ? entry.id : roleId,
    ollamaTag: entry ? entry.tag : (explicitCustomTag || resolveTagForRole(roleId, catalog)),
    temperature: profile.temperature,
    numCtx: profile.numCtx,
    keepAlive: roleId === 'vision-default' ? KEEP_ALIVE_POLICY.vision : profile.keepAlive,
    think,
    highModelMissing,
    offerDownloadRole: highModelMissing ? 'chat-high' : null,
  };
}

module.exports = {
  EFFORT_PROFILES,
  resolveEffortConfig,
};
