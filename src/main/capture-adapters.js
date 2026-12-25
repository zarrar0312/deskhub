// Read-only capture adapters for supported AI platforms (content-carrier.md 3-4).
// Extracts rendered messages from the user's open session tab without injecting
// buttons or spoofing user agents. Terms-of-service summary logged per platform.

const ADAPTER_DOCS = {
  chatgpt: { tos: 'User owns inputs/outputs; manual session export/copy permitted for personal backup.', selector: '[data-message-author-role]' },
  claude: { tos: 'User owns outputs; personal backup of own conversation allowed.', selector: '[data-testid="user-message"], .font-claude-message' },
  gemini: { tos: 'User retains rights to own conversation text; no automated bulk scraping.', selector: 'user-query, model-response' },
  deepseek: { tos: 'Personal export of own visible chat allowed.', selector: '.ds-markdown, [class*="message"]' },
  grok: { tos: 'Personal backup of own visible conversation allowed.', selector: '[data-testid="message"], .message-bubble' },
  perplexity: { tos: 'Personal save of visible Q&A permitted.', selector: '.prose, [data-testid="query"]' },
  kimi: { tos: 'Personal backup of visible chat allowed.', selector: '[class*="segment"], [class*="message"]' },
  generic: { tos: 'Fallback adapter reading visible main/article blocks.', selector: 'main p, main pre, article' },
};

function formatCaptureMarkdown({ platformName, accountNickname, accountId, title, sourceUrl, messages, attachments = [], appVersion = '0.1.0' }) {
  const capturedAt = new Date().toISOString();
  const header = [
    `# ${title || `${platformName} Chat`}`,
    '',
    `- **Platform:** ${platformName}`,
    `- **Account:** ${accountNickname} (${accountId || 'guest'})`,
    `- **Source:** ${sourceUrl}`,
    `- **Captured at:** ${capturedAt}`,
    `- **Desk Hub:** ${appVersion}`,
    '',
  ];
  if (attachments.length > 0) {
    header.push(`- **Attachments seen:** ${attachments.join(', ')} (not captured)`, '');
  }
  const body = messages.map((m) => `### ${m.role === 'user' ? 'User' : 'Assistant'}\n\n${m.text}\n`).join('\n');
  return `${header.join('\n')}\n---\n\n${body}`;
}

// Builds a minimal, strictly read-only extractor expression that only inspects rendered message text.
function buildReadOnlyExtractor(platformId) {
  const cfg = ADAPTER_DOCS[platformId] || ADAPTER_DOCS.generic;
  return `(() => {
    const title = document.title || '';
    const msgs = [];
    const nodes = document.querySelectorAll(${JSON.stringify(cfg.selector)});
    nodes.forEach((n) => {
      const text = (n.innerText || '').trim();
      if (!text) return;
      const roleAttr = n.getAttribute('data-message-author-role') || '';
      const isUser = roleAttr === 'user' || /user/i.test(n.getAttribute('data-testid') || n.tagName);
      msgs.push({ role: isUser ? 'user' : 'assistant', text });
    });
    return { title, messages: msgs };
  })()`;
}

module.exports = { ADAPTER_DOCS, formatCaptureMarkdown, buildReadOnlyExtractor };
