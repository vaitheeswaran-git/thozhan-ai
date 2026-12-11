/**
 * Extracts readable text from plain text, Markdown, JSON, CSV, code files, and PDFs.
 * Supports FlateDecode PDF streams natively via browser DecompressionStream when available.
 */
export async function parseDocumentFile(file) {
  const name = file.name || 'document';
  const ext = name.split('.').pop()?.toLowerCase() || '';

  if (ext === 'pdf' || file.type === 'application/pdf') {
    const buffer = await file.arrayBuffer();
    const extracted = await extractPdfText(new Uint8Array(buffer));
    return {
      fileName: name,
      sizeBytes: file.size,
      type: 'PDF Document',
      text: extracted || 'Unable to extract selectable text from this PDF (it may be scanned/image-only).'
    };
  }

  const text = await file.text();
  return {
    fileName: name,
    sizeBytes: file.size,
    type: ext.toUpperCase() || 'Text',
    text: text.trim() || '(Empty document)'
  };
}

async function extractPdfText(bytes) {
  const latin = new TextDecoder('latin1').decode(bytes);
  const chunks = [];

  // 1. Attempt to decompress FlateDecode streams if browser supports DecompressionStream
  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match;
  while ((match = streamRegex.exec(latin)) !== null) {
    const startIdx = match.index + match[0].indexOf(match[1]);
    const endIdx = startIdx + match[1].length;
    const slice = bytes.slice(startIdx, endIdx);

    const headerContext = latin.slice(Math.max(0, match.index - 180), match.index);
    if (/\/FlateDecode/i.test(headerContext) && typeof DecompressionStream !== 'undefined') {
      const inflated = await tryDecompress(slice);
      if (inflated) {
        const txt = extractPdfOperators(inflated);
        if (txt) chunks.push(txt);
      }
    } else {
      const txt = extractPdfOperators(match[1]);
      if (txt) chunks.push(txt);
    }
  }

  // Fallback scan across raw text operators
  if (chunks.length === 0) {
    const rawTxt = extractPdfOperators(latin);
    if (rawTxt) chunks.push(rawTxt);
  }

  return chunks.join('\n').replace(/\s{3,}/g, ' ').trim();
}

async function tryDecompress(uint8) {
  for (const format of ['deflate', 'deflate-raw']) {
    try {
      const ds = new DecompressionStream(format);
      const writer = ds.writable.getWriter();
      writer.write(uint8);
      writer.close();
      const out = await new Response(ds.readable).arrayBuffer();
      return new TextDecoder('latin1').decode(out);
    } catch {
      // try next format
    }
  }
  return null;
}

function extractPdfOperators(content) {
  const parts = [];
  // Match literal PDF text strings inside (...) Tj or [...] TJ
  const litRegex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g;
  let m;
  while ((m = litRegex.exec(content)) !== null) {
    const clean = decodePdfString(m[1]);
    if (clean) parts.push(clean);
  }

  const tjArrayRegex = /\[([^\]]+)\]\s*TJ/g;
  while ((m = tjArrayRegex.exec(content)) !== null) {
    const inner = m[1];
    const subRegex = /\(([^()\\]*(?:\\.[^()\\]*)*)\)/g;
    let sm;
    let line = '';
    while ((sm = subRegex.exec(inner)) !== null) {
      line += decodePdfString(sm[1]);
    }
    if (line.trim()) parts.push(line);
  }

  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

function decodePdfString(s) {
  return s
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '')
    .replace(/\\t/g, ' ')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\')
    .replace(/[^\x20-\x7E\n]/g, ' ');
}
