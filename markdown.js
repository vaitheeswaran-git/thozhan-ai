export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function highlightCode(rawCode, lang = '') {
  const escaped = escapeHtml(rawCode);
  const tokens = [];
  const stash = (html) => {
    const idx = tokens.length;
    tokens.push(html);
    return `@@TOK_${idx}@@`;
  };

  let work = escaped;
  // Comments (# or // or /* ... */)
  work = work.replace(/(\/\*[\s\S]*?\*\/|\/\/[^\n]*|#[^\n]*)/g, (m) => stash(`<span class="tok-com">${m}</span>`));
  // Strings
  work = work.replace(/(&quot;(?:\\.|[^&]|&(?!quot;))*?&quot;|&#39;(?:\\.|[^&]|&(?!#39;))*?&#39;|`[^`]*`)/g, (m) => stash(`<span class="tok-str">${m}</span>`));

  const keywords = /\b(const|let|var|function|async|await|return|export|import|from|interface|type|class|extends|new|if|else|for|while|switch|case|break|try|catch|throw|def|with|as|in|not|and|or|True|False|None|SELECT|FROM|WHERE|LEFT|JOIN|ON|GROUP|BY|ORDER|DESC|ASC|LIMIT|WITH|AS|pub|fn|let|mut|match|Result|Ok|Err|package|func|using|namespace|public|private|static|void|string|int|bool)\b/g;
  work = work.replace(keywords, '<span class="tok-kw">$1</span>');
  work = work.replace(/\b(\d+(?:\.\d+)?)\b/g, '<span class="tok-num">$1</span>');
  work = work.replace(/\b([a-zA-Z_][a-zA-Z0-9_]*)(?=\s*\()/g, '<span class="tok-fn">$1</span>');

  return work.replace(/@@TOK_(\d+)@@/g, (_, idx) => tokens[Number(idx)]);
}

function sanitizeUrl(url) {
  const trimmed = String(url || '').trim();
  if (/^(https?:\/\/|mailto:|\/)/i.test(trimmed)) return escapeHtml(trimmed);
  return '#';
}

function formatInline(text) {
  let out = escapeHtml(text);
  const inlineCodes = [];
  out = out.replace(/`([^`]+)`/g, (_, code) => {
    const idx = inlineCodes.length;
    inlineCodes.push(`<code class="inline-code">${code}</code>`);
    return `@@IC_${idx}@@`;
  });

  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, url) => `<a href="${sanitizeUrl(url)}" target="_blank" rel="noopener noreferrer">${label}</a>`);
  out = out.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  out = out.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  out = out.replace(/(^|\s)_([^_\n]+)_/g, '$1<em>$2</em>');
  out = out.replace(/~~([^~]+)~~/g, '<del>$1</del>');

  return out.replace(/@@IC_(\d+)@@/g, (_, idx) => inlineCodes[Number(idx)]);
}

export function renderMarkdown(markdownText) {
  const src = String(markdownText || '').replace(/\r\n/g, '\n');
  const codeBlocks = [];

  const withPlaceholders = src.replace(/```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const cleanLang = (lang || 'text').trim();
    const highlighted = highlightCode(code.replace(/\n$/, ''), cleanLang);
    const encodedRaw = encodeURIComponent(code.replace(/\n$/, ''));
    const html = `
      <div class="code-block-wrap">
        <div class="code-block-header">
          <span class="code-block-lang">${escapeHtml(cleanLang)}</span>
          <button class="code-copy-btn" type="button" data-copy-code="${encodedRaw}">Copy code</button>
        </div>
        <pre><code>${highlighted}</code></pre>
      </div>`;
    const idx = codeBlocks.length;
    codeBlocks.push(html);
    return `\n@@CB_${idx}@@\n`;
  });

  const lines = withPlaceholders.split('\n');
  const htmlParts = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    const cbMatch = trimmed.match(/^@@CB_(\d+)@@$/);
    if (cbMatch) {
      htmlParts.push(codeBlocks[Number(cbMatch[1])]);
      i++;
      continue;
    }

    // Headings
    const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (hMatch) {
      const level = hMatch[1].length;
      htmlParts.push(`<h${level}>${formatInline(hMatch[2])}</h${level}>`);
      i++;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      htmlParts.push(`<blockquote>${quoteLines.map(formatInline).join('<br />')}</blockquote>`);
      continue;
    }

    // Markdown Table
    if (trimmed.includes('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|/.test(lines[i + 1])) {
      const headerCells = trimmed.replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      i += 2; // skip separator
      const rows = [];
      while (i < lines.length && lines[i].trim().includes('|')) {
        rows.push(lines[i].trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
        i++;
      }
      const thead = `<thead><tr>${headerCells.map((h) => `<th>${formatInline(h)}</th>`).join('')}</tr></thead>`;
      const tbody = `<tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${formatInline(c)}</td>`).join('')}</tr>`).join('')}</tbody>`;
      htmlParts.push(`<table>${thead}${tbody}</table>`);
      continue;
    }

    // Unordered list
    if (/^[-*]\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        let itemText = lines[i].trim().replace(/^[-*]\s+/, '');
        itemText = itemText.replace(/^\[ \]\s+/, '☐ ').replace(/^\[x\]\s+/i, '☑ ');
        items.push(`<li>${formatInline(itemText)}</li>`);
        i++;
      }
      htmlParts.push(`<ul>${items.join('')}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(`<li>${formatInline(lines[i].trim().replace(/^\d+\.\s+/, ''))}</li>`);
        i++;
      }
      htmlParts.push(`<ol>${items.join('')}</ol>`);
      continue;
    }

    // Paragraph
    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !/^#{1,4}\s+/.test(lines[i].trim()) &&
      !lines[i].trim().startsWith('>') &&
      !/^[-*]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !/^@@CB_\d+@@$/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    htmlParts.push(`<p>${paraLines.map(formatInline).join(' ')}</p>`);
  }

  return `<div class="md-body">${htmlParts.join('')}</div>`;
}

export function attachCodeCopyHandlers(container, onCopied) {
  container.querySelectorAll('[data-copy-code]').forEach((btn) => {
    if (btn.dataset.bound) return;
    btn.dataset.bound = '1';
    btn.addEventListener('click', async () => {
      const code = decodeURIComponent(btn.dataset.copyCode || '');
      try {
        await navigator.clipboard.writeText(code);
        btn.textContent = 'Copied!';
        setTimeout(() => { btn.textContent = 'Copy code'; }, 1600);
        if (onCopied) onCopied();
      } catch {
        // Fallback ignored
      }
    });
  });
}
