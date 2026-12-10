import { describe, expect, it } from 'vitest';
import { accountingPill, fixPills, stripParts } from '../../src/components/GrantStrip/phrases.js';
import { compute } from '../../src/engine/compute.js';
import { applyChanges } from '../../src/state/changes.js';
import { defaults } from '../../src/state/defaults.js';

const strip = (changes = {}, view = 'participant') => {
  const state = applyChanges(defaults, changes);
  return stripParts(state, compute(state), view);
};
const texts = (parts) => parts.map((p) => p.text);
const changed = (parts) => parts.filter((p) => p.changed).map((p) => p.id);

describe('grant strip phrases (How It Works sheet 19)', () => {
  it('states the default example in a fixed order, with nothing outlined (19A)', () => {
    const parts = strip();
    // Sheet 19A shows "$25" and "$32"; prices show cents everywhere (CLAUDE.md 7.1.2).
    expect(texts(parts)).toEqual([
      '4,000 NSOs at $10.00',
      'Granted Jan 15, 2026',
      '4 yrs, 1-yr cliff, monthly',
      'Exercise 2,000 at $25.00 · Mar 2, 2028',
      'Sell at $32.00 · Apr 10, 2029',
      'Section 16 officer · affiliate · public',
    ]);
    expect(changed(parts)).toEqual([]);
  });

  it('says what is absent for a rank-and-file employee, and outlines it (19B)', () => {
    const parts = strip({ 'settings.filings.section16': false, 'settings.filings.affiliate': false });
    expect(parts.at(-1)).toEqual({
      id: 'holder',
      text: 'Employee, not an insider · public',
      changed: true,
      field: 'holder.type',
      // Only the holder part is outlined, not the company (open question 40).
      segments: [
        { text: 'Employee, not an insider', changed: true },
        { text: 'public', changed: false },
      ],
    });
  });

  it('merges exercise and sale into one phrase for a same-day sale (19C)', () => {
    const parts = strip({ 'plan.exercise.method': 'sameDaySale', 'plan.sale.date': '2028-03-02', 'plan.sale.price': 25 });
    expect(texts(parts)).toContain('Exercise and sell 2,000 at $25.00 · Mar 2, 2028 · same-day sale');
    expect(parts.map((p) => p.id)).not.toContain('sale');
    expect(changed(parts)).toEqual(['exercise']);
  });

  it('says "No sale planned" when the shares are kept (19D)', () => {
    const parts = strip({ 'plan.sale.enabled': false });
    expect(parts.find((p) => p.id === 'sale')).toEqual({ id: 'sale', text: 'No sale planned', changed: true, field: 'plan.sale.enabled' });
  });

  it('says "No exercise planned" and drops the sale when there is no exercise (sheet 22G)', () => {
    const parts = strip({ 'plan.exercise.enabled': false });
    expect(texts(parts).slice(3)).toEqual(['No exercise planned', 'Section 16 officer · affiliate · public']);
  });

  it('leads with the holder type for a non-employee director (19E)', () => {
    const holder = strip({ 'holder.type': 'director' }).at(-1);
    expect(holder.text).toBe('Non-employee director · Section 16 · affiliate · public');
    expect(holder.segments).toEqual([
      { text: 'Non-employee director', changed: true },
      { text: 'Section 16 · affiliate', changed: false },
      { text: 'public', changed: false },
    ]);
  });

  it('names the shares sold when the reader sells part of them', () => {
    expect(texts(strip({ 'plan.sale.allExercised': false, 'plan.sale.shares': 1500 }))).toContain('Sell 1,500 at $32.00 · Apr 10, 2029');
  });

  it('follows the exercise while the sale is every share exercised (CLAUDE.md 7.11.1)', () => {
    const parts = strip({ 'plan.exercise.shares': 1500 });
    expect(texts(parts)).toContain('Sell at $32.00 · Apr 10, 2029');
    expect(changed(parts)).toEqual(['exercise']);
  });

  it('describes other vesting shapes', () => {
    expect(strip({ 'vesting.lengthMonths': 36 })[2].text).toBe('3 yrs, 1-yr cliff, monthly');
    expect(strip({ 'vesting.lengthMonths': 12 })[2].text).toBe('1 yr, 1-yr cliff, monthly');
    expect(strip({ 'vesting.lengthMonths': 30, 'vesting.cliffMonths': 6 })[2].text).toBe('30 mos, 6-mo cliff, monthly');
    expect(strip({ 'vesting.schedule': 'periodic', 'vesting.frequency': 'quarter' })[2].text).toBe('4 yrs, no cliff, quarterly');
    expect(strip({ 'vesting.schedule': 'allAtOnce', 'vesting.lengthMonths': 36 })[2].text).toBe('All vests Jan 15, 2029');
  });

  it('states a term other than the default, outlined (open question 38)', () => {
    const parts = strip({ 'grant.termYears': 7 });
    expect(texts(parts).slice(0, 3)).toEqual(['4,000 NSOs at $10.00', '7-yr term', 'Granted Jan 15, 2026']);
    expect(changed(parts)).toEqual(['term']);
    expect(changed(strip({ 'grant.date': '2026-02-02' }))).toEqual(['granted']);
  });

  it('states an FMV at grant that differs from the exercise price (open question 38)', () => {
    const discounted = strip({ 'grant.fmvAtGrant': 12 });
    expect(texts(discounted).slice(0, 2)).toEqual(['4,000 NSOs at $10.00', 'FMV $12.00 at grant']);
    expect(changed(discounted)).toEqual(['fmvAtGrant']);
    // At the price, the FMV goes unsaid, and changing both outlines the grant.
    const atPrice = strip({ 'grant.strike': 12, 'grant.fmvAtGrant': 12 });
    expect(texts(atPrice)[1]).toBe('Granted Jan 15, 2026');
    expect(changed(atPrice)).toEqual(['grant']);
  });

  it('reads the same in both views', () => {
    expect(texts(strip({}, 'admin'))).toEqual(texts(strip()));
  });
});

describe('grant strip pills', () => {
  const results = compute(defaults);

  it('shows the accounting basis to administrators (19G)', () => {
    expect(accountingPill(results, 'admin', ['tax'])).toBe('US GAAP · straight-line · $4.55 fair value');
  });

  it('shows it to participants only while the Accounting lens is open', () => {
    expect(accountingPill(results, 'participant', ['tax'])).toBeNull();
    expect(accountingPill(results, 'participant', ['tax', 'accounting'])).toBe('US GAAP · straight-line · $4.55 fair value');
  });

  it('follows the IFRS 2 lock to graded attribution', () => {
    const ifrs = compute(applyChanges(defaults, { 'settings.accounting.standard': 'ifrs2', 'settings.accounting.forfeitures': 'estimate' }));
    expect(accountingPill(ifrs, 'admin')).toBe('IFRS 2 · graded · $4.55 fair value');
  });

  it('names the field that needs a fix (19H)', () => {
    const state = applyChanges(defaults, { 'plan.exercise.shares': 3000 });
    expect(fixPills(state, compute(state))).toEqual([{ path: 'plan.exercise.shares', text: 'Shares exercised needs a fix' }]);
    expect(fixPills(defaults, results)).toEqual([]);
  });

  it('names each field once, and an event by its name', () => {
    const state = applyChanges(defaults, {
      'grant.strike': 'abc',
      'events': [{ id: 'e1', type: 'termination', date: '2040-01-01', reason: 'withoutCause' }],
    });
    expect(fixPills(state, compute(state)).map((p) => p.text)).toEqual(['Exercise price needs a fix']);
    const late = applyChanges(defaults, { events: [{ id: 'e1', type: 'termination', date: '2040-01-01', reason: 'withoutCause' }] });
    expect(fixPills(late, compute(late)).map((p) => p.text)).toEqual(['Termination needs a fix']);
  });
});
