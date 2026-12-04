// Content check (CLAUDE.md section 5). Milestone 0 checks placeholders.
// "Every key the code reads exists" is added once lib/text.js exists.

import { describe, expect, it } from 'vitest';
import content from '../src/content/content.json';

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
});
