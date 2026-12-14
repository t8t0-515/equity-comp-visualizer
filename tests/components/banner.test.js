// The conflict banner (How It Works sheets 21 and 22), the red count on the
// lens button (CLAUDE.md 7.5.4), red spine markers and dismissals (7.11.2).

import { describe, expect, it } from 'vitest';
import {
  bannerFindings,
  bannerMessage,
  conflictCount,
  dismissedFindings,
  dismissKey,
  fixedMessage,
} from '../../src/components/ConflictBanner/banner.js';
import { lensButton } from '../../src/components/LensBar/LensBar.jsx';
import { filingsBand } from '../../src/components/Timeline/filingsBand.js';
import { timelineModel } from '../../src/components/Timeline/model.js';
import { compute } from '../../src/engine/compute.js';
import { applyChanges } from '../../src/state/changes.js';
import { defaults } from '../../src/state/defaults.js';
import { createStore, reduce } from '../../src/state/useAppState.js';

const setup = (changes = {}) => {
  const state = applyChanges(defaults, changes);
  return { state, results: compute(state) };
};
const run = (store, ...actions) => actions.reduce(reduce, store);

describe('the blackout conflict (sheet 21, CLAUDE.md section 8)', () => {
  it('words the default sale in the participant voice, with its fix and the 10b5-1 button', () => {
    const { state, results } = setup();
    const [finding] = bannerFindings(results);
    const m = bannerMessage(finding, state, 'participant');
    expect(m.lead).toBe('Blackout conflict:');
    expect(m.text).toContain('Apr 10, 2029');
    expect(m.text).toContain('(Mar 15 – Apr 25)');
    expect(m.buttons.map((b) => [b.kind, b.label])).toEqual([
      ['change', 'Move sale to Apr 26'],
      ['open', 'Try a 10b5-1 plan'],
    ]);
    expect(m.buttons[0].change).toEqual({ 'plan.sale.date': '2029-04-26' });
    expect(m.buttons[1].field).toBe('settings.filings.tenb51.enabled');
  });

  it('is a pre-clearance request for the admin, with the same fix (7.5.7)', () => {
    const { state, results } = setup();
    const m = bannerMessage(bannerFindings(results)[0], state, 'admin');
    expect(m.lead).toBe('Pre-clearance:');
    expect(m.level).toBe('conflict');
    expect(m.buttons.map((b) => [b.kind, b.label])).toEqual([['change', 'Suggest Apr 26']]);
    expect(m.buttons[0].change).toEqual({ 'plan.sale.date': '2029-04-26' });
  });

  it('is a blackout conflict in the admin voice with pre-clearance off (7.5.7)', () => {
    const { state, results } = setup({ 'settings.filings.preClearance': false });
    const m = bannerMessage(bannerFindings(results)[0], state, 'admin');
    expect(m.lead).toBe('Blackout conflict:');
    expect(m.buttons[0].label).toBe('Suggest Apr 26');
  });

  it('moves the sale to Apr 26, 2029, with its Form 4 due Apr 30, and clears the conflict', () => {
    const { state, results } = setup();
    const [finding] = bannerFindings(results);
    const fix = bannerMessage(finding, state).buttons[0];
    const after = compute(applyChanges(state, fix.change));
    expect(bannerFindings(after)).toEqual([]);
    const sale = filingsBand(applyChanges(state, fix.change), after, 'participant').chips.find((c) => c.id === 'form4Sale');
    expect(sale.date).toBe('2029-04-26');
    expect(sale.sub).toBe('Due Apr 30, 2029');
    const fixed = fixedMessage(finding, fix, after, 'participant');
    expect(fixed.lead).toBe('Fixed:');
    expect(fixed.text).toContain('Apr 26, 2029');
  });

  it('moves a same-day sale by moving its exercise, since the sale follows it (7.11.1)', () => {
    const state = applyChanges(defaults, { 'plan.exercise.method': 'sameDaySale', 'plan.exercise.date': '2028-03-20' });
    const [finding] = bannerFindings(compute(state));
    expect(finding.id).toBe('saleInBlackout');
    const fix = bannerMessage(finding, state).buttons[0];
    expect(fix.change).toEqual({ 'plan.exercise.date': '2028-04-26' });
    const after = compute(applyChanges(state, fix.change));
    expect(bannerFindings(after)).toEqual([]);
    expect(after.tx.sale.date).toBe('2028-04-26');
    expect(fixedMessage(finding, fix, after, 'participant').text).toBe(
      'exercise and same-day sale moved to Apr 26, 2028. The blackout conflict is cleared, and the Form 4 due date moved with it.',
    );
  });

  it('moves a same-day sale out of cooling-off the same way', () => {
    const state = applyChanges(defaults, {
      'plan.exercise.method': 'sameDaySale',
      'plan.exercise.date': '2028-02-22',
      'settings.filings.tenb51.enabled': true,
      'settings.filings.tenb51.adoptionDate': '2028-01-10',
    });
    const finding = compute(state).findings.find((f) => f.id === 'coolingOff');
    const fix = bannerMessage(finding, state).buttons[0];
    expect(fix.change).toEqual({ 'plan.exercise.date': finding.values.firstSaleDate });
    const after = compute(applyChanges(state, fix.change));
    expect(after.findings.filter((f) => f.level === 'conflict')).toEqual([]);
    expect(fixedMessage(finding, fix, after, 'participant').text).toMatch(/^exercise and same-day sale moved to .*cooling-off conflict is cleared/);
  });

  it('is one Undo step, and Undo restores the state before the fix exactly', () => {
    const fix = bannerMessage(bannerFindings(compute(defaults))[0], defaults).buttons[0];
    const store = run(createStore(defaults), { type: 'change', changes: fix.change });
    expect(store.past).toHaveLength(1);
    expect(run(store, { type: 'undo' }).state).toEqual(defaults);
  });
});

describe('order and the cooling-off conflict', () => {
  const plan = { 'settings.filings.tenb51.enabled': true, 'settings.filings.tenb51.adoptionDate': '2029-03-01' };

  it('puts conflicts before warnings (7.8.7)', () => {
    const { results } = setup({ ...plan, 'grant.strike': 9 });
    expect(bannerFindings(results).map((f) => [f.id, f.level])).toEqual([
      ['saleInBlackout', 'conflict'],
      ['coolingOff', 'conflict'],
      ['discountedOption', 'warning'],
    ]);
  });

  it('moves the sale to the first day after cooling-off, May 31, 2029 (section 8)', () => {
    const { state, results } = setup(plan);
    const finding = results.findings.find((f) => f.id === 'coolingOff');
    const m = bannerMessage(finding, state);
    expect(m.buttons[0].change).toEqual({ 'plan.sale.date': '2029-05-31' });
    expect(m.buttons[1]).toMatchObject({ kind: 'open', field: 'settings.filings.tenb51.adoptionDate' });
  });
});

describe('dismissing a warning (7.11.2)', () => {
  it('dismisses the 409A warning by its id and values, and shows it again when they change', () => {
    const { state, results } = setup({ 'grant.strike': 9 });
    const warning = results.findings.find((f) => f.id === 'discountedOption');
    const keep = bannerMessage(warning, state).buttons.find((b) => b.kind === 'dismiss');
    expect(keep.label).toBe('Keep $9.00');
    expect(keep.key).toBe(dismissKey(warning));

    const dismissed = [keep.key];
    expect(bannerFindings(results, dismissed).map((f) => f.id)).toEqual(['saleInBlackout']);
    expect(dismissedFindings(results, dismissed).map((f) => f.id)).toEqual(['discountedOption']);

    const lower = compute(applyChanges(state, { 'grant.strike': 8 }));
    expect(bannerFindings(lower, dismissed).map((f) => f.id)).toContain('discountedOption');
  });

  it('never dismisses a conflict', () => {
    const { results } = setup();
    const key = dismissKey(results.findings.find((f) => f.id === 'saleInBlackout'));
    expect(bannerFindings(results, [key]).map((f) => f.id)).toEqual(['saleInBlackout']);
  });

  it('is one Undo step', () => {
    const store = run(createStore(defaults), { type: 'change', changes: { 'ui.dismissed': ['x:{}'] } });
    expect(store.past).toHaveLength(1);
    expect(run(store, { type: 'undo' }).state.ui.dismissed).toEqual([]);
  });
});

describe('the red count and red markers (7.5.4, 7.8.4)', () => {
  it('counts the conflict on the Filings button even with the lens closed', () => {
    const { results } = setup();
    expect(conflictCount(results, 'filings')).toBe(1);
    expect(conflictCount(results, 'tax')).toBe(0);
    const b = lensButton('filings', defaults.ui, 0, 'participant', 1);
    expect(defaults.ui.lenses).not.toContain('filings');
    expect(b.conflicts).toBe('1 conflict');
    expect(b.ariaLabel).toBe('Filings 1 conflict');
    expect(lensButton('tax', defaults.ui, 0, 'participant', 0).conflicts).toBeNull();
  });

  it('marks the sale red and blocked only while the Filings lens is open', () => {
    const { state, results } = setup();
    const sale = (lenses, view = 'participant', s = state, r = results) => timelineModel(s, r, view, lenses).events.find((m) => m.id === 'sale');
    expect(sale(['tax']).conflict).toBeUndefined();
    expect(sale(['filings'])).toMatchObject({ conflict: true, name: 'Sale · 2,000 · blocked' });
    expect(sale(['filings'], 'admin')).toMatchObject({ conflict: true, name: 'Sale · needs clearance' });
    const off = setup({ 'settings.filings.preClearance': false });
    expect(sale(['filings'], 'admin', off.state, off.results).name).toBe('Sale · 2,000 · blocked');
  });
});
