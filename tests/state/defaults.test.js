import { describe, expect, it } from 'vitest';
import { defaults, STATE_VERSION } from '../../src/state/defaults.js';
import { compute } from '../../src/engine/compute.js';

describe('defaults', () => {
  it('is version 1 of the state shape', () => {
    expect(STATE_VERSION).toBe(1);
    expect(defaults.version).toBe(STATE_VERSION);
  });

  it('starts with no dismissed warnings (CLAUDE.md 7.11.2)', () => {
    expect(defaults.ui.dismissed).toEqual([]);
  });

  it('gives the same results whatever is dismissed: the engine ignores ui', () => {
    const dismissed = { ...defaults, ui: { ...defaults.ui, dismissed: ['discountedOption:{"strike":9,"fmvGrant":10}'] } };
    expect(compute(dismissed)).toEqual(compute(defaults));
  });
});
