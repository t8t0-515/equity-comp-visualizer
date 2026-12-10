import { describe, expect, it } from 'vitest';
import { hasLinkMarkup, linkedTerms, parseLinks, plainText } from '../../src/lib/links.js';

describe('glossary links (CLAUDE.md 7.12.2)', () => {
  it('splits text into plain words and links', () => {
    expect(parseLinks('Companies file a [[Form 4]] within 2 business days.')).toEqual([
      { text: 'Companies file a ' },
      { text: 'Form 4', term: 'Form 4' },
      { text: ' within 2 business days.' },
    ]);
  });

  it('shows other words when the link gives them', () => {
    expect(parseLinks('Their [[Form 4|Form 4s]] are due.')).toEqual([
      { text: 'Their ' },
      { text: 'Form 4s', term: 'Form 4' },
      { text: ' are due.' },
    ]);
  });

  it('handles links at the ends, side by side, and text with none', () => {
    expect(parseLinks('[[FMV]] and [[Spread|the spread]]')).toEqual([
      { text: 'FMV', term: 'FMV' },
      { text: ' and ' },
      { text: 'the spread', term: 'Spread' },
    ]);
    expect(parseLinks('No links here.')).toEqual([{ text: 'No links here.' }]);
    expect(parseLinks('')).toEqual([]);
  });

  it('keeps placeholders and punctuation inside the term name', () => {
    expect(linkedTerms('A [[10b5-1 plan]], [[162(m)]] and [[Item 402(x)]].')).toEqual(['10b5-1 plan', '162(m)', 'Item 402(x)']);
  });

  it('reads as plain text without the markup', () => {
    expect(plainText('The [[Spread|spread]] is [[Supplemental wages|wages]].')).toBe('The spread is wages.');
  });

  it('notices markup that is there, well formed or not', () => {
    expect(hasLinkMarkup('a [[Form 4]]')).toBe(true);
    expect(hasLinkMarkup('a [[Form 4')).toBe(true);
    expect(hasLinkMarkup('plain')).toBe(false);
  });
});
