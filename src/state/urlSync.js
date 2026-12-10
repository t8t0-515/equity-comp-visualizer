// The scenario lives in the URL (CLAUDE.md section 6): #s= then base64url
// JSON, with ui.selection left out. A link with an older version runs through
// migrations.js. An unknown version, or a link this app couldn't have written,
// resets to the defaults with a notice. The default example has no hash.
//
// The codec is pure and tested. useUrlSync at the bottom is the browser glue.

import { useEffect, useRef } from 'react';
import { compute } from '../engine/compute.js';
import { acceptsValue, registry } from '../fields/registry.js';
import { getPath, isEqual } from './changes.js';
import { defaults } from './defaults.js';
import { migrate } from './migrations.js';
import { isValidUi } from './ui.js';

export const HASH_PREFIX = '#s=';

// Writes to the address bar wait for a pause, so a held arrow key doesn't
// trip the browser's limit on history updates.
const WRITE_DELAY_MS = 400;

function toBase64Url(text) {
  let binary = '';
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(encoded) {
  const binary = atob(encoded.replace(/-/g, '+').replace(/_/g, '/'));
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

const withoutSelection = (state) => {
  const { selection, ...ui } = state.ui;
  return { ...state, ui };
};

/** The state as the base64url text after #s=. */
export function encodeState(state) {
  return toBase64Url(JSON.stringify(withoutSelection(state)));
}

/** True when the state is the default example, whatever is selected. */
export function isDefaultState(state) {
  return isEqual(withoutSelection(state), withoutSelection(defaults));
}

/** The hash for a state: '' for the default example. */
export function hashFor(state) {
  return isDefaultState(state) ? '' : `${HASH_PREFIX}${encodeState(state)}`;
}

/** The link Share copies. */
export function shareUrl(state, { origin, pathname, search }) {
  return `${origin}${pathname}${search}${hashFor(state)}`;
}

const isPlainObject = (x) => x !== null && typeof x === 'object' && !Array.isArray(x);

// Same keys as the template all the way down, arrays where it has arrays, and
// plain values at its leaves. A leaf may hold a string the reader typed that
// isn't a number yet: stage 2 reports it. A null default may hold anything.
// A duration (an exercise window) is one leaf whatever its unit, { days } or
// { months }: acceptsValue checks it.
const LEAVES = new Set(registry.filter((field) => field.control === 'duration').map((field) => field.path));

function sameShape(value, template, path = '') {
  if (template === null || LEAVES.has(path)) return true;
  if (Array.isArray(template)) return Array.isArray(value);
  if (isPlainObject(template)) {
    if (!isPlainObject(value)) return false;
    const keys = Object.keys(template);
    const at = (k) => (path ? `${path}.${k}` : k);
    return Object.keys(value).length === keys.length && keys.every((k) => k in value && sameShape(value[k], template[k], at(k)));
  }
  return value === null || ['string', 'number', 'boolean'].includes(typeof value);
}

const unreadable = { state: defaults, notice: 'unreadable' };

/**
 * Reads a location hash. Returns { state, notice }: notice is null, or the
 * key under app.linkNotice of the message to show ('unknownVersion' or
 * 'unreadable') when the defaults were used instead of the link.
 */
export function decodeHash(hash) {
  if (!hash || !hash.startsWith(HASH_PREFIX)) return { state: defaults, notice: null };

  let decoded;
  try {
    decoded = JSON.parse(fromBase64Url(hash.slice(HASH_PREFIX.length)));
  } catch {
    return unreadable;
  }
  if (!isPlainObject(decoded)) return unreadable;

  const migrated = migrate(decoded);
  if (migrated.status !== 'ok') return { state: defaults, notice: 'unknownVersion' };

  const { state: linked } = migrated;
  if (!isPlainObject(linked.ui)) return unreadable;
  const state = { ...linked, ui: { ...linked.ui, selection: null } };
  if (!sameShape(state, defaults) || !isValidUi(state.ui)) return unreadable;
  if (!registry.every((field) => acceptsValue(field, getPath(state, field.path)))) return unreadable;

  // Last check: the engine must be able to run on it. Bad values the reader
  // could type come back as input errors; anything that throws wasn't made here.
  try {
    compute(state);
  } catch {
    return unreadable;
  }
  return { state, notice: null };
}

/** Puts the state in the address bar without adding a history entry. */
export function writeLocation(state, win = window) {
  const { pathname, search, hash } = win.location;
  const next = hashFor(state);
  if (hash === next) return;
  win.history.replaceState(win.history.state, '', `${pathname}${search}${next}`);
}

/**
 * Keeps the address bar in step with the state, and loads a link pasted into
 * the address bar of an open tab. onLoad receives { state, notice }.
 */
export function useUrlSync(state, onLoad) {
  const latest = useRef(state);
  latest.current = state;

  useEffect(() => {
    const id = setTimeout(() => writeLocation(state), WRITE_DELAY_MS);
    return () => clearTimeout(id);
  }, [state]);

  useEffect(() => {
    const flush = () => writeLocation(latest.current);
    const onHashChange = () => onLoad(decodeHash(window.location.hash));
    window.addEventListener('pagehide', flush);
    window.addEventListener('hashchange', onHashChange);
    return () => {
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('hashchange', onHashChange);
    };
  }, [onLoad]);
}
