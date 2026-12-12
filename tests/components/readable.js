// Details as a reader sees it: the glossary link markup removed from its text
// (CLAUDE.md 7.12.2). Tests of a topic's wording compare this; the links
// themselves are checked in content.test.js and glossaryDetails.test.jsx.

import { plainText } from '../../src/lib/links.js';

const plain = (text) => (typeof text === 'string' ? plainText(text) : text);

export function readable(details) {
  if (!details) return details;
  return {
    ...details,
    body: details.body.map(plain),
    facts: details.facts.map(plain),
    commonMistake: plain(details.commonMistake),
    notModeled: plain(details.notModeled),
  };
}
