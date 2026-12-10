import { describe, expect, it } from 'vitest';
import { estimateWidth, overlaps, packRows, placeCentered } from '../../src/lib/layout.js';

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

describe('placeCentered', () => {
  it('keeps labels that fit on one line, centered on their dates', () => {
    const { placed, rows } = placeCentered([{ x: 50, w: 80 }, { x: 200, w: 80 }, { x: 350, w: 80 }], 500);
    expect(placed).toEqual([
      { left: 10, row: 0 },
      { left: 160, row: 0 },
      { left: 310, row: 0 },
    ]);
    expect(rows).toBe(1);
  });

  it('lifts a label a line for each one it would run into, however many (open question 43)', () => {
    const { placed, rows } = placeCentered([{ x: 50, w: 80 }, { x: 80, w: 80 }, { x: 110, w: 80 }, { x: 300, w: 80 }], 500, 12);
    expect(placed.map((p) => p.row)).toEqual([0, 1, 2, 0]);
    expect(rows).toBe(3);
  });

  it('keeps a label at either end inside the track', () => {
    const { placed } = placeCentered([{ x: 0, w: 80 }, { x: 500, w: 80 }], 500);
    expect(placed.map((p) => p.left)).toEqual([0, 420]);
  });

  it('never leaves two labels overlapping, for any spacing', () => {
    for (let step = 0; step <= 120; step += 7) {
      const items = Array.from({ length: 8 }, (_, i) => ({ x: 40 + i * step, w: 60 + ((i * 37) % 50) }));
      const { placed } = placeCentered(items, 600, 12);
      const boxes = placed.map((p, i) => ({ left: p.left, right: p.left + items[i].w, top: p.row, bottom: p.row + 1 }));
      expect(overlaps(boxes)).toBeNull();
      placed.forEach((p, i) => {
        expect(p.left).toBeGreaterThanOrEqual(0);
        expect(p.left + items[i].w).toBeLessThanOrEqual(600);
      });
    }
  });
});

describe('estimateWidth', () => {
  it('grows with the text, the size and the weight', () => {
    expect(estimateWidth('Fully vested', 12, 600)).toBeGreaterThan(estimateWidth('Fully vested', 12, 400));
    expect(estimateWidth('Fully vested', 12)).toBeGreaterThan(estimateWidth('Fully', 12));
    expect(estimateWidth('', 12)).toBe(0);
  });
});
