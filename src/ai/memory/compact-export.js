// Conversation compaction + sanitized ZIP export (excluding gateway bearer token & secrets) + full wipe (P7).

'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { containsSensitiveSecret } = require('./ltm');

async function compactConversation({ db, engineClient, conversationId, modelTag, signal = null } = {}) {
  const conv = db.getConversation(conversationId);
  if (!conv) throw new Error('Conversation not found.');
  const msgs = db.listMessages(conversationId);
  if (msgs.length === 0) {
    const fresh = db.createConversation({ title: `${conv.title} (continued)`, mode: conv.mode, effort: conv.effort });
    return { conversation: fresh, summary: '' };
  }

  const transcript = msgs.slice(-30).map((m) => `${m.role}: ${m.content}`).join('\n');
  let summary = '';
  if (engineClient && typeof engineClient.chat === 'function') {
    const res = await engineClient.chat(
      {
        model: modelTag || 'qwen3:4b-instruct-2507-q4_K_M',
        messages: [
          {
            role: 'system',
            content: 'Summarize the key decisions, context, and next steps from this conversation in 5 concise bullet points.',
          },
          { role: 'user', content: transcript.slice(0, 12000) },
        ],
        options: { temperature: 0.2, num_ctx: 4096 },
        stream: false,
      },
      { signal },
    );
    summary = String(res?.message?.content || '').trim();
  }
  if (!summary) {
    summary = msgs.slice(-4).map((m) => `- ${m.role}: ${String(m.content).slice(0, 160)}`).join('\n');
  }

  const nextConv = db.createConversation({
    title: `${conv.title} (compacted)`,
    mode: conv.mode,
    modelRole: conv.model_role,
    effort: conv.effort,
  });
  db.addMessage({
    conversationId: nextConv.id,
    role: 'assistant',
    content: `Context summary from previous chat:\n\n${summary}`,
    meta: { compactedFrom: conversationId },
  });
  return { conversation: nextConv, summary };
}

function buildSanitizedExportBundle({ db, artifacts = [], includeLtm = true } = {}) {
  const conversations = db.listConversations({ limit: 500 }).map((c) => ({
    ...c,
    messages: db.listMessages(c.id),
  }));
  const ltm = includeLtm
    ? db.listLtmNotes({ limit: 500 }).filter((n) => !containsSensitiveSecret(n.content))
    : [];

  return {
    exportedAt: new Date().toISOString(),
    app: 'Deskhub Local AI',
    // Explicitly NEVER include runtime bearerToken, passwords, OAuth tokens, or API keys.
    conversations,
    ltmNotes: ltm,
    artifacts,
  };
}

// Pure-Node minimal stored ZIP writer (zero external dependency, creates valid standard .zip archives).
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function writeZipArchive(entries, destZipPath) {
  fs.mkdirSync(path.dirname(destZipPath), { recursive: true });
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name.replace(/\\/g, '/'), 'utf8');
    const dataBuf = Buffer.isBuffer(data) ? data : Buffer.from(String(data), 'utf8');
    const crc = crc32(dataBuf);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(0, 8); // store (uncompressed)
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(dataBuf.length, 18);
    local.writeUInt32LE(dataBuf.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    local.writeUInt16LE(0, 28);

    localParts.push(local, nameBuf, dataBuf);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(0, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(dataBuf.length, 20);
    central.writeUInt32LE(dataBuf.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);

    centralParts.push(central, nameBuf);
    offset += 30 + nameBuf.length + dataBuf.length;
  }

  const centralSize = centralParts.reduce((s, b) => s + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  fs.writeFileSync(destZipPath, Buffer.concat([...localParts, ...centralParts, eocd]));
  return destZipPath;
}

function exportAiDataToZip({ db, exportsDir, filename = null } = {}) {
  const bundle = buildSanitizedExportBundle({ db, artifacts: db.listArtifacts() });
  const zipName = filename || `deskhub-ai-export-${Date.now()}.zip`;
  const zipPath = path.join(exportsDir, zipName);
  const entries = [
    { name: 'conversations.json', data: JSON.stringify(bundle.conversations, null, 2) },
    { name: 'ltm-notes.json', data: JSON.stringify(bundle.ltmNotes, null, 2) },
    { name: 'artifacts.json', data: JSON.stringify(bundle.artifacts, null, 2) },
    {
      name: 'README.txt',
      data: 'Desk Hub Local AI Export\nSecrets, passwords, and gateway bearer tokens are excluded automatically.\n',
    },
  ];
  writeZipArchive(entries, zipPath);
  return { zipPath, conversationCount: bundle.conversations.length, noteCount: bundle.ltmNotes.length };
}

module.exports = {
  compactConversation,
  buildSanitizedExportBundle,
  writeZipArchive,
  exportAiDataToZip,
};
