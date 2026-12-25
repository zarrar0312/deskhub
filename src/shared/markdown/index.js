// Shared Markdown renderer for Desk Hub AI (chat, memory previews, tool outputs).
// Uses markdown-it + highlight.js + DOMPurify (P0 §6, P5 §5). Runs safely in Node or browser DOM.

'use strict';

const MarkdownIt = require('markdown-it');
const hljs = require('highlight.js');
const createDOMPurify = require('dompurify');

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getPurifier() {
  if (typeof globalThis.window !== 'undefined' && globalThis.window.document) {
    if (typeof createDOMPurify === 'function') {
      return createDOMPurify(globalThis.window);
    }
    if (createDOMPurify && typeof createDOMPurify.sanitize === 'function') {
      return createDOMPurify;
    }
  }
  return null;
}

const md = new MarkdownIt({
  html: false,
  linkify: true,
  typographer: true,
  breaks: true,
  highlight(str, lang) {
    if (lang && hljs.getLanguage(lang)) {
      try {
        const out = hljs.highlight(str, { language: lang, ignoreIllegals: true }).value;
        return `<pre class="dh-code"><code class="hljs language-${escapeHtml(lang)}">${out}</code></pre>`;
      } catch {
        // Fallback to escaped raw block
      }
    }
    return `<pre class="dh-code"><code>${escapeHtml(str)}</code></pre>`;
  },
});

// Enforce safe link targets and block javascript:/data:/vbscript: links even if linkified.
const defaultValidateLink = md.validateLink.bind(md);
md.validateLink = (url) => {
  const clean = String(url || '').trim().toLowerCase();
  if (clean.startsWith('javascript:') || clean.startsWith('vbscript:') || clean.startsWith('data:')) {
    return false;
  }
  return defaultValidateLink(url);
};

function sanitizeRenderedHtml(html) {
  const purifier = getPurifier();
  if (purifier) {
    return purifier.sanitize(html, {
      USE_PROFILES: { html: true },
      FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form'],
      FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover'],
    });
  }
  // In headless Node (without DOM window), markdown-it has html:false and link validation,
  // plus strip any accidental inline event/script remnants defensively.
  return String(html).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
}

function render(markdownText) {
  const rendered = md.render(String(markdownText || ''));
  return sanitizeRenderedHtml(rendered);
}

function balanceUnclosedFences(text) {
  const str = String(text || '');
  const fenceMatches = str.match(/```/g);
  if (fenceMatches && fenceMatches.length % 2 === 1) {
    return `${str}\n\`\`\``;
  }
  return str;
}

function renderStreaming(partialMarkdown) {
  return render(balanceUnclosedFences(partialMarkdown));
}

function toRaw(markdownText) {
  return String(markdownText || '');
}

function toFile(markdownText, { title = 'Desk Hub Export' } = {}) {
  const raw = String(markdownText || '');
  return {
    markdown: raw,
    html: render(raw),
    suggestedFilename: `${String(title || 'export').replace(/[^a-zA-Z0-9._ -]/g, '_').trim() || 'export'}.md`,
  };
}

module.exports = {
  render,
  renderStreaming,
  toRaw,
  toFile,
  sanitizeRenderedHtml,
  balanceUnclosedFences,
};
