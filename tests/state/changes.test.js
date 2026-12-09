import { describe, expect, it } from 'vitest';
import { applyChanges, changedPaths, getPath, isEqual, setPath } from '../../src/state/changes.js';
import { defaults } from '../../src/state/defaults.js';

describe('change maps', () => {
  it('applies dotted paths without mutating the state', () => {
    const next = applyChanges(defaults, { 'plan.sale.date': '2029-04-26', 'grant.options': 5000 });
    expect(next.plan.sale.date).toBe('2029-04-26');
    expect(next.grant.options).toBe(5000);
    expect(defaults.plan.sale.date).toBe('2029-04-10');
    expect(next.vesting).toBe(defaults.vesting);
  });

  it('refuses a path that isn\'t in the state', () => {
    expect(() => setPath(defaults, 'plan.sale.when', '2029-01-01')).toThrow(/Unknown state path/);
    expect(getPath(defaults, 'settings.tax.participant.bracket')).toBe(0.32);
  });
});

describe('isEqual', () => {
  it('compares plain data deeply, in any key order', () => {
    expect(isEqual({ a: 1, b: [1, { c: null }] }, { b: [1, { c: null }], a: 1 })).toBe(true);
    expect(isEqual({ a: 1 }, { a: 1, b: undefined })).toBe(false);
    expect(isEqual([1, 2], [2, 1])).toBe(false);
    expect(isEqual(null, {})).toBe(false);
    expect(isEqual('1', 1)).toBe(false);
  });
});

describe('changedPaths', () => {
  it('lists the leaves that differ', () => {
    const next = applyChanges(defaults, { 'grant.strike': 9, 'settings.tax.participant.bracket': 0.24 });
    expect(changedPaths(defaults, next)).toEqual(['grant.strike', 'settings.tax.participant.bracket']);
    expect(changedPaths(defaults, defaults)).toEqual([]);
  });

  it('counts an array as one leaf', () => {
    const next = { ...defaults, events: [{ id: 'e1', type: 'termination', date: '2027-10-01', reason: 'withoutCause' }] };
    expect(changedPaths(defaults, next)).toEqual(['events']);
  });
});
