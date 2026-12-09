// Content check (CLAUDE.md section 5): every placeholder used is registered,
// and every key the code reads exists.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import content from '../src/content/content.json';
import { hasKey } from '../src/lib/text.js';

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
});
