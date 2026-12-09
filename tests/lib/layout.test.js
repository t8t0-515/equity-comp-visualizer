import { describe, expect, it } from 'vitest';
import { packRows } from '../../src/lib/layout.js';

describe('packRows', () => {
  it('keeps items that clear each other on one row', () => {
    expect(packRows([{ left: 0, right: 100 }, { left: 110, right: 200 }])).toEqual([0, 0]);
  });

  it('moves an item that would overlap to the first row it clears', () => {
    const rows = packRows([
      { left: 0, right: 100 },
      { left: 50, right: 150 },
      { left: 60, right: 160 },
      { left: 120, right: 220 },
    ]);
    expect(rows).toEqual([0, 1, 2, 0]);
  });

  it('keeps the gap between items in a row', () => {
    expect(packRows([{ left: 0, right: 100 }, { left: 104, right: 200 }], 8)).toEqual([0, 1]);
  });
});
