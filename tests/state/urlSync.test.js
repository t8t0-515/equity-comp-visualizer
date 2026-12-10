import { describe, expect, it } from 'vitest';
import { applyChanges } from '../../src/state/changes.js';
import { defaults } from '../../src/state/defaults.js';
import { migrate } from '../../src/state/migrations.js';
import {
  decodeHash,
  encodeState,
  hashFor,
  HASH_PREFIX,
  isDefaultState,
  shareUrl,
  writeLocation,
} from '../../src/state/urlSync.js';

// The hash a link would carry for any decoded object, valid or not.
const hashOf = (obj) => {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  return `${HASH_PREFIX}${btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
};

const edited = applyChanges(defaults, {
  'grant.options': 5000,
  'plan.sale.date': '2029-04-26',
  'settings.tax.participant.stateRate': 0.05,
  'ui.view': 'admin',
  'ui.lenses': ['tax', 'filings'],
  'ui.focus': 'filings',
  'ui.dismissed': ['discountedOption:{"strike":9,"fmvGrant":10}'],
});

describe('share links (CLAUDE.md section 6)', () => {
  it('round-trips a state through the hash', () => {
    const { state, notice } = decodeHash(hashFor(edited));
    expect(notice).toBeNull();
    expect(state).toEqual(edited);
  });

  it('uses URL-safe base64 with no padding', () => {
    expect(encodeState(edited)).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it('leaves the selection out', () => {
    const selected = applyChanges(edited, { 'ui.selection': 'sale' });
    expect(encodeState(selected)).toBe(encodeState(edited));
    expect(decodeHash(hashFor(selected)).state.ui.selection).toBeNull();
  });

  it('gives the default example no hash, and reads no hash as the defaults', () => {
    expect(isDefaultState(defaults)).toBe(true);
    expect(hashFor(defaults)).toBe('');
    expect(hashFor(applyChanges(defaults, { 'ui.selection': 'grant' }))).toBe('');
    expect(decodeHash('')).toEqual({ state: defaults, notice: null });
    expect(decodeHash('#about')).toEqual({ state: defaults, notice: null });
  });

  it('carries the view and lenses: whoever opens it lands on this screen', () => {
    const admin = applyChanges(defaults, { 'ui.view': 'admin' });
    expect(hashFor(admin)).not.toBe('');
    expect(decodeHash(hashFor(admin)).state.ui.view).toBe('admin');
  });

  it('keeps a bad value the reader typed, so the input error comes back with it', () => {
    const typed = applyChanges(defaults, { 'plan.exercise.shares': 3000, 'grant.strike': 'abc' });
    expect(decodeHash(hashFor(typed))).toEqual({ state: typed, notice: null });
  });

  it('builds the link Share copies', () => {
    const where = { origin: 'https://example.test', pathname: '/app/', search: '' };
    expect(shareUrl(defaults, where)).toBe('https://example.test/app/');
    expect(shareUrl(edited, where)).toBe(`https://example.test/app/${hashFor(edited)}`);
  });
});

describe('links this version can\'t read', () => {
  it('resets an unknown version to the defaults with a notice', () => {
    expect(decodeHash(hashOf({ ...edited, version: 2 }))).toEqual({ state: defaults, notice: 'unknownVersion' });
    expect(decodeHash(hashOf({ ...edited, version: 0 }))).toEqual({ state: defaults, notice: 'unknownVersion' });
    const { version, ...noVersion } = edited;
    expect(decodeHash(hashOf(noVersion)).notice).toBe('unknownVersion');
  });

  it('resets a link that isn\'t base64url JSON', () => {
    expect(decodeHash(`${HASH_PREFIX}%%%`)).toEqual({ state: defaults, notice: 'unreadable' });
    expect(decodeHash(`${HASH_PREFIX}${btoa('not json')}`).notice).toBe('unreadable');
    expect(decodeHash(hashOf([1, 2])).notice).toBe('unreadable');
  });

  it('resets a link whose shape this version didn\'t write', () => {
    const { holder, ...missing } = edited;
    expect(decodeHash(hashOf(missing)).notice).toBe('unreadable');
    expect(decodeHash(hashOf({ ...edited, extra: 1 })).notice).toBe('unreadable');
    expect(decodeHash(hashOf({ ...edited, grant: 'big' })).notice).toBe('unreadable');
    expect(decodeHash(hashOf({ ...edited, events: {} })).notice).toBe('unreadable');
    expect(decodeHash(hashOf({ ...edited, grant: { ...edited.grant, options: { n: 1 } } })).notice).toBe('unreadable');
    expect(decodeHash(hashOf({ ...edited, ui: { ...edited.ui, lenses: ['tax', 'tax'] } })).notice).toBe('unreadable');
    expect(decodeHash(hashOf({ ...edited, ui: null })).notice).toBe('unreadable');
  });

  it('resets a link with a choice no field offers', () => {
    expect(decodeHash(hashOf(applyChanges(edited, { 'company.type': 'private' }))).notice).toBe('unreadable');
    expect(decodeHash(hashOf(applyChanges(edited, { 'vesting.frequency': 'week' }))).notice).toBe('unreadable');
    expect(decodeHash(hashOf(applyChanges(edited, { 'plan.sale.enabled': 'yes' }))).notice).toBe('unreadable');
  });

  it('resets a link the engine can\'t run', () => {
    expect(decodeHash(hashOf({ ...edited, events: [null] })).notice).toBe('unreadable');
  });

  it('keeps a link with a date the reader left half typed: stage 2 reports it', () => {
    const typed = applyChanges(defaults, { 'plan.sale.date': '2029-04' });
    expect(decodeHash(hashFor(typed))).toEqual({ state: typed, notice: null });
  });
});

describe('migrations', () => {
  it('has no steps while version 1 is current', () => {
    expect(migrate(defaults)).toEqual({ status: 'ok', state: defaults });
  });

  it('runs each step in order up to the current version', () => {
    const steps = { 1: (s) => ({ ...s, b: 1 }), 2: (s) => ({ ...s, c: s.b + 1 }) };
    expect(migrate({ version: 1, a: 0 }, steps, 3)).toEqual({ status: 'ok', state: { version: 3, a: 0, b: 1, c: 2 } });
    expect(migrate({ version: 2, a: 0, b: 5 }, steps, 3)).toEqual({ status: 'ok', state: { version: 3, a: 0, b: 5, c: 6 } });
  });

  it('calls a version unknown when it\'s newer, not a whole number, or has no step', () => {
    expect(migrate({ version: 4 }, {}, 3).status).toBe('unknownVersion');
    expect(migrate({ version: 1.5 }, {}, 3).status).toBe('unknownVersion');
    expect(migrate({ version: '1' }, {}, 1).status).toBe('unknownVersion');
    expect(migrate({ version: 1 }, { 2: (s) => s }, 3)).toEqual({ status: 'unknownVersion', version: 1 });
  });
});

describe('writeLocation', () => {
  const fakeWindow = (hash) => {
    const calls = [];
    return {
      calls,
      location: { pathname: '/app/', search: '?x=1', hash },
      history: { state: null, replaceState: (...args) => calls.push(args[2]) },
    };
  };

  it('replaces the address without a new history entry', () => {
    const win = fakeWindow('');
    writeLocation(edited, win);
    expect(win.calls).toEqual([`/app/?x=1${hashFor(edited)}`]);
  });

  it('drops the hash for the default example and skips a write that changes nothing', () => {
    const win = fakeWindow(hashFor(edited));
    writeLocation(defaults, win);
    expect(win.calls).toEqual(['/app/?x=1']);
    const same = fakeWindow(hashFor(edited));
    writeLocation(edited, same);
    expect(same.calls).toEqual([]);
  });
});
