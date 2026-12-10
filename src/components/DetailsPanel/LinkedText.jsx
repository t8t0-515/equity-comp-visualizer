// Text with glossary links (CLAUDE.md 7.12.2). Each [[Term]] in the text is
// drawn as an underlined button that opens the term's entry; the rest is
// plain words. Without onTerm the links read as plain text.

import { parseLinks } from '../../lib/links.js';

export function LinkedText({ text, onTerm = null }) {
  return parseLinks(text).map((part, i) =>
    part.term && onTerm ? (
      <button key={i} type="button" className="term-link" onClick={() => onTerm(part.term)}>
        {part.text}
      </button>
    ) : (
      part.text
    ),
  );
}
