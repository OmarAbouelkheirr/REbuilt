/**
 * Turn a HUB chat reply into text worth reading aloud. Code blocks are not read
 * character by character; HUB points at them instead. Markdown marks are dropped.
 */
const MAX_CHARS = 700;

export function speakableReply(text: string): string {
  const arabic = /[\u0600-\u06FF]/.test(text);
  const pointer = arabic ? 'بص على الكود اللي تحت.' : 'Take a look at the code below.';
  let out = text.replace(/```[\s\S]*?(```|$)/g, ` ${pointer} `);
  out = out
    .replace(/`([^`]*)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+[.)]\s+/gm, '')
    .replace(/(\*\*|__|\*|_|~~)(?=\S)([^*_~]+?)\1/g, '$2')
    .replace(/\s+/g, ' ')
    .trim();
  // Collapse a pointer repeated by several code blocks in a row.
  out = out.split(`${pointer} ${pointer}`).join(pointer);
  if (out.length > MAX_CHARS) {
    const cut = out.slice(0, MAX_CHARS);
    const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('؟'), cut.lastIndexOf('! '), cut.lastIndexOf('? '));
    out = end > MAX_CHARS / 2 ? cut.slice(0, end + 1) : cut;
  }
  return out;
}
