// Template filling (CLAUDE.md section 5, "Using content.json").
// t(key, values) looks up a dotted key in content.json, picks the participant
// or admin voice, picks the plural form from values.count, and fills
// {placeholders}. Values arrive already formatted by lib/format.js; tf()
// formats raw values first. In development a missing key or placeholder
// throws, so a gap shows up in tests instead of on screen.

import content from '../content/content.json';
import { formatValues } from './format.js';

const DEV = import.meta.env ? Boolean(import.meta.env.DEV) : true;

function fail(message, fallback) {
  if (DEV) throw new Error(message);
  return fallback;
}

/** The raw node at a dotted key, or undefined. */
export function lookup(key) {
  return key.split('.').reduce((node, part) => (node == null ? undefined : node[part]), content);
}

/** True when a dotted key exists in content.json. */
export const hasKey = (key) => lookup(key) !== undefined;

const isVoice = (node) => node && typeof node === 'object' && 'participant' in node && 'admin' in node;
const isPlural = (node) => node && typeof node === 'object' && 'one' in node && 'other' in node;

function countOf(values) {
  if (values.count === undefined) return undefined;
  return Number(String(values.count).replace(/[^0-9.-]/g, ''));
}

/** Resolves voice and plural objects down to one template string. */
function resolve(node, key, values, view) {
  let current = node;
  for (let i = 0; i < 2; i += 1) {
    if (isVoice(current)) current = current[view === 'admin' ? 'admin' : 'participant'];
    else if (isPlural(current)) {
      const count = countOf(values);
      if (count === undefined) return fail(`${key} is a plural and needs {count}`, '');
      current = count === 1 ? current.one : current.other;
    }
  }
  if (typeof current !== 'string') return fail(`${key} isn't a string in content.json`, key);
  return current;
}

/** Fills {name} placeholders from already-formatted values. */
export function fill(template, values = {}, key = template) {
  return template.replace(/\{(\w+)\}/g, (whole, name) => {
    if (values[name] === undefined || values[name] === null) return fail(`${key} needs {${name}}`, whole);
    return String(values[name]);
  });
}

/** The text at key, in the given view's voice, with values filled in. */
export function t(key, values = {}, view = 'participant') {
  const node = lookup(key);
  if (node === undefined) return fail(`Unknown content key: ${key}`, key);
  return fill(resolve(node, key, values, view), values, key);
}

/** Like t(), but formats raw values by their placeholder names first. */
export function tf(key, rawValues = {}, view = 'participant') {
  return t(key, formatValues(rawValues), view);
}

// True when a node, or any voice of it, has plural forms.
const hasPlural = (node) => isPlural(node) || (isVoice(node) && (isPlural(node.participant) || isPlural(node.admin)));

/** The placeholder names a content node uses, in any voice or plural form. */
export const placeholdersIn = (node) => [...new Set([...JSON.stringify(node ?? '').matchAll(/\{(\w+)\}/g)].map(([, name]) => name))];

/**
 * Like tf(), but takes a larger map of raw values and formats only the ones
 * the text at key uses. A value the text needs and the map lacks still fails.
 */
export function tfUsing(key, rawValues = {}, view = 'participant') {
  const node = lookup(key);
  // A plural picks its form from count, even when its words don't show it.
  const names = hasPlural(node) ? [...new Set([...placeholdersIn(node), 'count'])] : placeholdersIn(node);
  const used = names.filter((name) => rawValues[name] !== undefined && rawValues[name] !== null);
  return tf(key, Object.fromEntries(used.map((name) => [name, rawValues[name]])), view);
}

/** Binds t and tf to one view, for components: const { t, tf } = forView(state.ui.view). */
export function forView(view) {
  return {
    t: (key, values) => t(key, values, view),
    tf: (key, rawValues) => tf(key, rawValues, view),
    tfUsing: (key, rawValues) => tfUsing(key, rawValues, view),
  };
}
