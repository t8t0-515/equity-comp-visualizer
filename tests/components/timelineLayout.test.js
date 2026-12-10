// The timeline's labels never collide and never leave their track (CLAUDE.md
// section 9, milestone 8; open question 43): every answer-key scenario, in
// both views and at three widths. Widths here are estimated (there's no
// canvas in tests); the browser measures them.

import { describe, expect, it } from 'vitest';
import answerKey from '../fixtures/answer-key.json';
import { layoutBand, layoutWindows, placeSpan } from '../../src/components/Timeline/Band.jsx';
import { makeScale, timelineModel, toUtc } from '../../src/components/Timeline/model.js';
import { BANDS, placeWhatIf, spineLabels } from '../../src/components/Timeline/Timeline.jsx';
import { compute } from '../../src/engine/compute.js';
import { estimateWidth, overlaps } from '../../src/lib/layout.js';
import { applyChanges } from '../../src/state/changes.js';
import { defaults } from '../../src/state/defaults.js';
import { LENSES, VIEWS } from '../../src/state/ui.js';

const WIDTHS = [640, 880, 1200];
const scenarios = [...answerKey.scenarios, ...answerKey.edgeCases].map((s) => ({ id: s.id, state: { ...applyChanges(defaults, s.changes ?? {}), events: s.events ?? [] } }));

// Boxes in rows, for the overlap check: a row is one line of labels.
const box = (left, w, row) => ({ left, right: left + w, top: row, bottom: row + 1 });

function setup(state, view, width) {
  const results = compute(state);
  if (results.status !== 'ok') return null;
  const model = timelineModel(state, results, view, LENSES);
  const x = makeScale(model.domain, width);
  const at = (date) => Math.round(x(toUtc(date)));
  return { results, model, at };
}

const insideTrack = (items, width, where) => {
  for (const { left, w, name } of items) {
    expect(left, `${name} starts inside the track (${where})`).toBeGreaterThanOrEqual(0);
    expect(left + w, `${name} ends inside the track (${where})`).toBeLessThanOrEqual(width);
  }
};

describe('timeline layout', () => {
  it('keeps every spine label clear of the others and inside the track', () => {
    let lifted = 0;
    for (const { id, state } of scenarios) {
      for (const view of VIEWS) {
        for (const width of WIDTHS) {
          const s = setup(state, view, width);
          if (!s) continue;
          const { labels, rows } = spineLabels(s.model, s.at, width);
          const where = `${id}, ${view}, ${width}px`;
          expect(overlaps(labels.map((l) => box(l.left, l.w, l.row))), where).toBeNull();
          insideTrack(labels.map((l) => ({ ...l, name: l.name })), width, where);
          // Wide enough for the longer of its two lines.
          for (const l of labels) expect(l.w, `${l.name} (${where})`).toBeGreaterThanOrEqual(Math.min(estimateWidth(l.name, 12, 600), width));
          if (rows > 2) lifted += 1;
        }
      }
    }
    // The narrowest width needs a third line somewhere: the two-line limit is gone.
    expect(lifted).toBeGreaterThan(0);
  });

  it('keeps what-if labels clear of each other', () => {
    for (const { id, state } of scenarios) {
      for (const width of WIDTHS) {
        const s = setup(state, 'participant', width);
        if (!s || s.model.whatIf.length === 0) continue;
        const rows = placeWhatIf(s.model.whatIf, s.at);
        const boxes = s.model.whatIf.map((m, i) => box(s.at(m.date) - 5, 20 + estimateWidth(m.name, 12, 600), rows[i]));
        expect(overlaps(boxes), `${id} at ${width}px`).toBeNull();
      }
    }
  });

  it('keeps every chip, span and prompt in each band clear of the others and inside the track', () => {
    for (const { id, state } of scenarios) {
      for (const view of VIEWS) {
        for (const width of WIDTHS) {
          const s = setup(state, view, width);
          if (!s) continue;
          for (const lens of LENSES) {
            const band = BANDS[lens](state, s.results, view);
            if (!band.chips) continue;
            const rows = band.rows ?? ['forms'];
            for (const row of rows.filter((r) => r !== 'windows')) {
              const chips = band.rows ? band.chips.filter((c) => c.row === row) : band.chips;
              const first = row === rows[0];
              const laid = layoutBand({ ...band, chips, spans: first ? band.spans ?? [] : [], prompt: first ? band.prompt : null }, s.at, width);
              const where = `${id}, ${view}, ${lens} ${row}, ${width}px`;
              const boxes = [
                ...laid.chips.map((c) => ({ left: c.left, right: c.left + c.w, top: c.top, bottom: c.top + 40 })),
                ...laid.spans.map((sp) => ({ left: Math.min(sp.left, sp.left + sp.textLeft), right: Math.max(sp.left + sp.w, sp.left + sp.textLeft + sp.textW), top: sp.top, bottom: sp.top + 24 })),
                ...(laid.prompt ? [{ left: laid.prompt.left, right: laid.prompt.left + laid.prompt.w, top: laid.prompt.top, bottom: laid.prompt.top + 20 }] : []),
              ];
              expect(overlaps(boxes), where).toBeNull();
              insideTrack(laid.chips.map((c) => ({ ...c, name: c.title })), width, where);
              insideTrack(laid.spans.map((sp) => ({ left: sp.left + sp.textLeft, w: sp.textW, name: sp.text })), width, where);
              if (laid.prompt) insideTrack([{ ...laid.prompt, name: 'prompt' }], width, where);
              for (const b of boxes) expect(b.bottom, where).toBeLessThanOrEqual(laid.height + 20);
            }
            if (band.windows) insideTrack(layoutWindows(band.windows, s.at, width).map((w) => ({ ...w, name: w.id })), width, `${id}, ${view}, windows, ${width}px`);
          }
        }
      }
    }
  });

  it("puts a what-if window's words after its bar, or before it when they'd run off the end", () => {
    const at = (date) => ({ '2028-08-01': 300, '2028-10-30': 330, '2030-01-01': 960, '2030-03-01': 990 })[date];
    const span = (from, to) => placeSpan({ id: 'window', from, to, text: '90-day exercise window · closes Oct 30, 2028', label: 'beside' }, at, 1000);
    const mid = span('2028-08-01', '2028-10-30');
    expect(mid.textLeft).toBe(30 + 8);
    const end = span('2030-01-01', '2030-03-01');
    expect(end.left + end.textLeft + end.textW).toBe(960 - 8);
    expect(end.labelAt).toBe('beside');
  });

  it('cuts a trading window that runs past the end of the axis at the end', () => {
    const at = (date) => ({ '2030-03-15': 990, '2030-04-25': 1040, '2025-12-15': -30, '2026-01-25': 20 })[date];
    const laid = layoutWindows(
      [
        { id: 'w1', start: '2025-12-15', end: '2026-01-25' },
        { id: 'w2', start: '2030-03-15', end: '2030-04-25' },
      ],
      at,
      1000,
    );
    expect(laid.map(({ left, w }) => ({ left, w }))).toEqual([
      { left: 0, w: 20 },
      { left: 990, w: 10 },
    ]);
  });
});
