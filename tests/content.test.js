// Content check (CLAUDE.md section 5): every placeholder used is registered,
// and every key the code reads exists.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import content from '../src/content/content.json';
import { hasKey } from '../src/lib/text.js';
import { hasLinkMarkup, linkedTerms, parseLinks } from '../src/lib/links.js';

const SRC = fileURLToPath(new URL('../src', import.meta.url));

function sourceFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(js|jsx)$/.test(entry.name) ? [path] : [];
  });
}

// Literal keys passed to t(), tf() or a key: '…' property, e.g. t('app.title').
// Keys built at run time are checked by the tests of the code that builds them.
function keysReadBy(file) {
  const text = readFileSync(file, 'utf8');
  const keys = [];
  for (const [, key] of text.matchAll(/\b(?:t|tf)\(\s*'([\w.]+)'/g)) keys.push(key);
  for (const [, key] of text.matchAll(/\bkey:\s*'([\w.]+)'/g)) keys.push(key);
  return keys;
}

function collectStrings(node, path, out) {
  if (typeof node === 'string') out.push({ path, text: node });
  else if (Array.isArray(node)) node.forEach((v, i) => collectStrings(v, `${path}[${i}]`, out));
  else if (node && typeof node === 'object') {
    for (const [k, v] of Object.entries(node)) collectStrings(v, path ? `${path}.${k}` : k, out);
  }
  return out;
}

describe('content.json', () => {
  it('has the sections the brief relies on', () => {
    for (const key of ['meta', '_placeholders', 'banner', 'details', 'scenarioTab']) {
      expect(content).toHaveProperty(key);
    }
    expect(content.banner).toHaveProperty('messages');
    expect(content.details).toHaveProperty('topics');
    expect(content.scenarioTab).toHaveProperty('errors');
  });

  it('registers every {placeholder} it uses in _placeholders', () => {
    const registered = new Set(
      Object.values(content._placeholders).flatMap((group) => group.names ?? []),
    );
    const { _placeholders, meta, ...rest } = content;
    const unregistered = [];
    for (const { path, text } of collectStrings(rest, '', [])) {
      for (const [, name] of text.matchAll(/\{(\w+)\}/g)) {
        if (!registered.has(name)) unregistered.push(`${name} (${path})`);
      }
    }
    expect(unregistered).toEqual([]);
  });

  it('has every key the code reads', () => {
    const missing = [];
    for (const file of sourceFiles(SRC)) {
      for (const key of keysReadBy(file)) if (!hasKey(key)) missing.push(`${key} (${file.slice(SRC.length + 1)})`);
    }
    expect(missing).toEqual([]);
  });

  // Glossary links (CLAUDE.md 7.12.2): only in Details text and glossary
  // entries, never in a title, chip, button, banner or label.
  describe('glossary links', () => {
    const LINKABLE = [
      /^details\.topics\.\w+\.(body|commonMistake|notModeled|facts)(\.|\[|$)/,
      /^details\.spine\.topics\.\w+\.body(\.|\[|$)/,
      /^glossary\.terms\.[^.]+\.text$/,
      /^wiki\.articles\.[^.]+\.(what|when|scenario|simplifies)(\.|\[|$)/,
    ];
    const { _placeholders, meta, ...rest } = content;
    const strings = collectStrings(rest, '', []);
    const terms = new Set(Object.keys(content.glossary.terms));

    it('puts links only where Details or the glossary draws them', () => {
      const misplaced = strings.filter(({ path, text }) => hasLinkMarkup(text) && !LINKABLE.some((re) => re.test(path))).map(({ path }) => path);
      expect(misplaced).toEqual([]);
    });

    it('writes every link well formed, so no brackets show on screen', () => {
      const broken = strings.filter(({ text }) => parseLinks(text).some((part) => !part.term && hasLinkMarkup(part.text))).map(({ path }) => path);
      expect(broken).toEqual([]);
    });

    it('links only to glossary terms that exist', () => {
      const unknown = strings.flatMap(({ path, text }) => linkedTerms(text).filter((term) => !terms.has(term)).map((term) => `${term} (${path})`));
      expect(unknown).toEqual([]);
    });

    it("links a term once per topic or entry: its first mention (7.12.2)", () => {
      const groups = [
        ...Object.entries(content.details.topics).map(([id, topic]) => [`details.topics.${id}`, topic]),
        ...Object.entries(content.details.spine.topics).map(([id, topic]) => [`details.spine.topics.${id}`, topic]),
        ...Object.entries(content.glossary.terms).map(([term, entry]) => [`glossary.terms.${term}`, entry]),
        ...Object.entries(content.wiki.articles).map(([term, article]) => [`wiki.articles.${term}`, article]),
      ];
      // A topic's two voices are two texts: each is read on its own.
      const inView = (node, view) => {
        if (Array.isArray(node)) return node.map((n) => inView(n, view));
        if (node && typeof node === 'object') {
          if ('participant' in node && 'admin' in node) return inView(node[view], view);
          return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, inView(v, view)]));
        }
        return node;
      };
      const repeated = [];
      for (const [path, node] of groups) {
        for (const view of ['participant', 'admin']) {
          const linked = collectStrings(inView(node, view), '', []).flatMap(({ text }) => linkedTerms(text));
          const seen = new Set();
          for (const term of linked) {
            if (seen.has(term)) repeated.push(`${term} (${path}, ${view})`);
            seen.add(term);
          }
        }
      }
      expect(repeated).toEqual([]);
    });

    it("never links a glossary entry to itself", () => {
      const self = Object.entries(content.glossary.terms).filter(([term, entry]) => linkedTerms(entry.text).includes(term)).map(([term]) => term);
      expect(self).toEqual([]);
    });
  });

  // Wiki articles (CLAUDE.md 7.12.4 and 7.12.5).
  describe('wiki articles', () => {
    const articles = Object.entries(content.wiki.articles);
    const OFFICIAL = ['www.sec.gov', 'www.irs.gov', 'www.ecfr.gov'];

    it('each belong to a glossary term, with a key t() can read', () => {
      for (const [term] of articles) {
        expect(content.glossary.terms, term).toHaveProperty([term]);
        expect(term, 'a dot would split the content key').not.toContain('.');
      }
    });

    it('each have every part, with words in each', () => {
      for (const [term, a] of articles) {
        for (const part of ['what', 'when', 'simplifies']) {
          expect(Array.isArray(a[part]) && a[part].length > 0, `${term}.${part}`).toBe(true);
        }
        expect(Object.keys(a.scenario).length, `${term}.scenario`).toBeGreaterThan(0);
      }
    });

    it('each cite their sources, linking only to official pages', () => {
      for (const [term, a] of articles) {
        expect(a.sources.length, term).toBeGreaterThan(0);
        for (const source of a.sources) {
          expect(source.label, term).toMatch(/\S/);
          if (source.url) expect(OFFICIAL, `${term}: ${source.url}`).toContain(new URL(source.url).host);
          if (source.url) expect(new URL(source.url).protocol, source.url).toBe('https:');
        }
      }
    });

    it('each name the date their sources were checked', () => {
      for (const [term, a] of articles) expect(a.checked, term).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    it("never send readers to the brief, which they can't see", () => {
      const internal = collectStrings(content.wiki, 'wiki', []).filter(({ text }) => /CLAUDE\.md|open question/i.test(text));
      expect(internal.map(({ path }) => path)).toEqual([]);
    });
  });
});
