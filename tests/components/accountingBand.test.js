// The Accounting band (How It Works sheet 9; Participant vs Admin screens 3,
// 7 and 8) and its bars' layout.

import { describe, expect, it } from 'vitest';
import { accountingBand, evenQuarter } from '../../src/components/Timeline/accountingBand.js';
import { layoutBars } from '../../src/components/Timeline/Band.jsx';
import { compute } from '../../src/engine/compute.js';
import { applyChanges } from '../../src/state/changes.js';
import { defaults } from '../../src/state/defaults.js';

const band = (state, view) => accountingBand(state, compute(state), view);
const chipsOf = (b) => b.chips.map((c) => [c.id, c.dateText, c.title, c.sub, c.topic]);
const bar = (b, id) => b.bars.quarters.find((q) => q.id === id);
const termination = applyChanges(defaults, { events: [{ id: 'e1', type: 'termination', date: '2027-10-01', reason: 'withoutCause' }] });
const ifrs = applyChanges(defaults, { 'settings.accounting.standard': 'ifrs2' });

describe('the bars (sheet 9, section 8)', () => {
  it('draws 17 quarters that sum to $18,200, Q1 2026 $947 and Q2 2027 $1,133', () => {
    const b = band(defaults, 'admin');
    expect(b.bars.quarters).toHaveLength(17);
    expect(b.bars.quarters.reduce((s, q) => s + q.expense, 0)).toBe(18200);
    expect(bar(b, 'q2026Q1')).toMatchObject({ expense: 947, quarter: 'Q1 2026', title: 'Q1 2026: $947' });
    expect(bar(b, 'q2027Q2')).toMatchObject({ expense: 1133, compare: 1258, topic: 'attributionCompare', cite: 'ASC 718-10-35-8' });
  });

  it('outlines the other attribution for administrators only', () => {
    expect(band(defaults, 'admin').bars.legend.text).toBe('Solid = Straight-line (selected) · Dashed = Graded (compare)');
    const p = band(defaults, 'participant');
    expect(p.bars.legend).toBeNull();
    expect(p.bars.quarters.every((q) => q.compare === null && q.topic === null)).toBe(true);
  });

  it('switches to graded under IFRS 2, with straight-line as the outline and $9,460 in 2026 (7.6.12)', () => {
    const b = band(ifrs, 'admin');
    expect(b.bars.legend.selected).toBe('Graded');
    const y2026 = b.bars.quarters.filter((q) => q.year === 2026).reduce((s, q) => s + q.expense, 0);
    expect(y2026).toBe(9460);
    expect(bar(b, 'q2026Q1').cite).toBe('IFRS 2.15 and IG11');
  });

  it("captions the participant's even quarter, and notes that the ends are partial (screen 3)", () => {
    const p = band(defaults, 'participant');
    expect(p.bars.caption).toBe('About $1,138 a full quarter, Jan 2026 to Jan 2030');
    expect(p.bars.footnote).toMatch(/^Each bar is one quarter of company expense/);
    expect(band(defaults, 'admin').bars.footnote).toBe('Expense is spread by day from Jan 15, 2026 to Jan 15, 2030, so the first and last quarters are partial.');
  });

  it('names no even quarter under graded or after a what-if (CLAUDE.md 7.8.13)', () => {
    expect(evenQuarter(defaults, compute(defaults))).toBe(1138);
    expect(evenQuarter(ifrs, compute(ifrs))).toBeNull();
    expect(evenQuarter(termination, compute(termination))).toBeNull();
    expect(band(termination, 'participant').bars.caption).toBeNull();
  });

  it('ends at the termination, with the quarter showing the $193 reversal', () => {
    const b = band(termination, 'admin');
    expect(b.bars.quarters.at(-1)).toMatchObject({ id: 'q2027Q4', expense: -193 });
  });
});

describe('the chips (sheet 9 chip catalogs)', () => {
  it("shows the participant the fair value, in plain words (screen 3)", () => {
    expect(chipsOf(band(defaults, 'participant'))).toEqual([['fairValue', 'Jan 15, 2026', 'Fair value $4.55', 'Per option, at grant', 'fairValuePlain']]);
  });

  it('shows the administrator the fair value and the excess tax benefit (screen 7)', () => {
    expect(chipsOf(band(defaults, 'admin'))).toEqual([
      ['fairValue', 'Jan 15, 2026', 'Fair value $4.55', 'Fixed at grant: about $1,138 a quarter', 'fairValueAdmin'],
      ['excess', 'Mar 2, 2028', 'Excess tax benefit $4,389', 'Deduction over book expense', 'excessTaxBenefit'],
    ]);
  });

  it('marks a termination with the booked expense, the $193 reversal and the expiry (screen 8)', () => {
    expect(chipsOf(band(termination, 'admin'))).toEqual([
      ['fairValue', 'Jan 15, 2026', 'Fair value $4.55', 'Per option, fixed at grant', 'fairValueAdmin'],
      ['bookedToDate', 'Oct 1, 2027', 'Straight-line expense', '$7,773 booked by Oct 1, 2027', null],
      ['reversal', 'Oct 1, 2027', 'Reverse $193', 'Expense on the 2,334 cancelled options', 'forfeiture'],
      ['noReversal', 'Dec 30, 2027', 'No reversal', 'Expense on vested options stays', 'expiredNoReversal'],
    ]);
    expect(chipsOf(band(termination, 'participant'))).toContainEqual(['reversal', 'Oct 1, 2027', 'Cost taken back $193', 'For options that never vest', null]);
  });

  it('uses the administrator terms for participants with plain language off (sheet 6)', () => {
    const plainOff = applyChanges(termination, { 'settings.accounting.plainLanguage': false });
    expect(chipsOf(band(plainOff, 'participant')).map((c) => c[2])).toEqual(['Fair value $4.55', 'Reverse $193']);
    expect(band(plainOff, 'participant').bars.caption).toBeNull();
  });

  it('shows the excess going to equity, the true-up and the locks under IFRS 2', () => {
    const b = band(ifrs, 'admin');
    expect(chipsOf(b)).toEqual([
      ['fairValue', 'Jan 15, 2026', 'Fair value $4.55', 'Per option, fixed at grant', 'fairValueAdmin'],
      ['trueUp', 'Jan 15, 2027', 'True-up', 'To actual forfeitures at each vest', null],
      ['excess', 'Mar 2, 2028', 'Tax effect above expense', 'To equity under IAS 12', 'excessTaxBenefit'],
    ]);
    expect(b.notes.map((n) => [n.id, n.topic])).toEqual([
      ['locked', 'gradedLocked'],
      ['oneFairValue', 'ifrs2OneFairValue'],
    ]);
  });

  it('shows a shortfall when the deduction is below book expense', () => {
    // FMV at exercise $12: a $4,000 deduction against $9,100 of book expense.
    const low = applyChanges(defaults, { 'plan.exercise.fmv': 12, 'plan.sale.price': 12 });
    expect(chipsOf(band(low, 'admin'))[1]).toEqual(['excess', 'Mar 2, 2028', 'Tax shortfall $1,071', 'Deduction under book expense', null]);
  });

  it('flags replacement awards at a change in control as not modeled (7.6.11)', () => {
    const cic = applyChanges(defaults, { events: [{ id: 'e1', type: 'changeInControl', date: '2027-06-01', treatment: 'assumed', dealPrice: 30 }] });
    const b = band(cic, 'admin');
    expect(b.chips.find((c) => c.id === 'replacementAwards').kind).toBe('notModeled');
    expect(b.chips.find((c) => c.id === 'bookedToDate').sub).toBe('$6,254 booked by Jun 1, 2027');
    expect(b.notes.map((n) => n.id)).toEqual(['replacementAwards']);
  });
});

describe('what the band leaves out', () => {
  it('shows no bars and a note when the model is the lattice (Next)', () => {
    const lattice = applyChanges(defaults, { 'settings.accounting.model': 'lattice' });
    const b = band(lattice, 'admin');
    expect(b.status).toBe('notModeled');
    expect(b.bars).toBeNull();
    expect(b.notes.map((n) => n.label)).toEqual(['Not modeled yet: lattice model']);
  });
});

describe('layoutBars', () => {
  const at = (date) => Number(date.slice(5, 7)) * 10;
  it('scales bars from one baseline, with reversals below it and no outline for a negative compare', () => {
    const laid = layoutBars(
      [
        { id: 'a', start: '2027-01-01', end: '2027-03-31', expense: 100, compare: 200 },
        { id: 'b', start: '2027-04-01', end: '2027-06-30', expense: -100, compare: -5000 },
      ],
      at,
      90,
    );
    expect(laid.baseline).toBe(60);
    expect(laid.bars[0].bar).toEqual({ top: 30, h: 30 });
    expect(laid.bars[0].outline).toEqual({ top: 0, h: 60 });
    expect(laid.bars[1].bar).toEqual({ top: 60, h: 30 });
    expect(laid.bars[1].outline).toBeNull();
  });
});
