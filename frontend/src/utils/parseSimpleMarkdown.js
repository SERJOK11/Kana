/**
 * Escape HTML to prevent XSS when rendering user/source text.
 */
export function escapeHtml(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const PATTERNS = [
  { re: /\*\*(.+?)\*\*/g, type: 'bold' },
  { re: /__(.+?)__/g, type: 'bold' },
  { re: /\*([^*]+?)\*/g, type: 'italic' },
  { re: /_([^_]+?)_/g, type: 'italic' },
  { re: /~~(.+?)~~/g, type: 'strike' },
  { re: /`([^`]+?)`/g, type: 'code' },
];

/**
 * Parse simple Markdown-like formatting: **bold**, __bold__, *italic*, _italic_, ~~strikethrough~~, `code`.
 * Returns an array of { type: 'text'|'bold'|'italic'|'strike'|'code', value: string }.
 */
export function parseSimpleMarkdown(str) {
  if (typeof str !== 'string') return [{ type: 'text', value: '' }];
  const segments = [];
  let s = str;

  while (s.length > 0) {
    let best = { index: Infinity };
    for (const p of PATTERNS) {
      p.re.lastIndex = 0;
      const m = p.re.exec(s);
      if (m && m.index < best.index) {
        best = { index: m.index, len: m[0].length, type: p.type, value: m[1] };
      }
    }
    if (best.index === Infinity) {
      segments.push({ type: 'text', value: s });
      break;
    }
    if (best.index > 0) {
      segments.push({ type: 'text', value: s.slice(0, best.index) });
    }
    segments.push({ type: best.type, value: best.value });
    s = s.slice(best.index + best.len);
  }

  return segments;
}
