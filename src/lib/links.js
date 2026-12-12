// Glossary links in content text (CLAUDE.md 7.12.2). A link is marked by hand
// in content.json: [[Form 4]] links to the glossary term of that name, and
// [[Form 4|Form 4s]] shows other words. t() leaves the markup in place; only
// the component that draws the text turns it into links.

const LINK = /\[\[([^\]|]+?)(?:\|([^\]]+?))?\]\]/g;

/**
 * Splits text into parts: { text } for plain words, { text, term } for a
 * link. Adjacent plain words stay one part. An empty string gives [].
 */
export function parseLinks(text) {
  const parts = [];
  let at = 0;
  for (const match of text.matchAll(LINK)) {
    if (match.index > at) parts.push({ text: text.slice(at, match.index) });
    const term = match[1].trim();
    parts.push({ text: (match[2] ?? match[1]).trim(), term });
    at = match.index + match[0].length;
  }
  if (at < text.length) parts.push({ text: text.slice(at) });
  return parts;
}

/** The text as it reads on screen, with the link markup removed. */
export const plainText = (text) => parseLinks(text).map((part) => part.text).join('');

/** The glossary terms text links to, in order, repeats included. */
export const linkedTerms = (text) => parseLinks(text).filter((part) => part.term).map((part) => part.term);

/** True when text holds any link markup, well formed or not. */
export const hasLinkMarkup = (text) => text.includes('[[') || text.includes(']]');
