// The Tax bottom panels (How It Works sheet 23, Participant vs Admin screens
// 1 and 5), checked against the section 8 figures.

import { describe, expect, it } from 'vitest';
import { adminTaxPanel } from '../../src/components/panels/admin/tax.js';
import { participantTaxPanel } from '../../src/components/panels/participant/tax.js';
import { compute } from '../../src/engine/compute.js';
import { applyChanges } from '../../src/state/changes.js';
import { defaults } from '../../src/state/defaults.js';

const scenario = (changes = {}) => {
  const state = applyChanges(defaults, changes);
  return [state, compute(state)];
};
const money = (changes) => participantTaxPanel(...scenario(changes));
const payroll = (changes) => adminTaxPanel(...scenario(changes));
const table = (panel) => panel.rows.map((r) => [r.label, r.amount]);
const dollars = (s) => Number(s.replace(/[$,]/g, '').replace('−', '-'));

describe('where the money goes (sheet 23)', () => {
  it('adds up the default example (23A)', () => {
    const panel = money();
    expect(panel.title).toBe('Where the money goes');
    expect(table(panel)).toEqual([
      ['Sale proceeds, 2,000 × $32.00', '$64,000'],
      ['Exercise cost, 2,000 × $10.00', '−$20,000'],
      ['Withheld at exercise (22% + FICA)', '−$8,895'],
      ['Extra federal tax at filing (32% vs. 22%)', '−$3,000'],
      ['Tax on the gain (15% + 3.8%)', '−$2,632'],
      ['Net to you', '$29,473'],
    ]);
    expect(panel.notes).toEqual(['Cash needed on exercise day: $28,895 (price plus withholding).']);
    expect(panel.footnote).toBe('Tax for 2028 and 2029 uses rates projected from 2026.');
  });

  it('pays the cost out of a same-day sale (23B)', () => {
    const panel = money({ 'plan.exercise.method': 'sameDaySale' });
    expect(table(panel)).toEqual([
      ['Sale proceeds, 2,000 × $25.00', '$50,000'],
      ['Exercise cost, paid from the sale', '−$20,000'],
      ['Withheld at exercise (22% + FICA)', '−$8,895'],
      ['Extra federal tax at filing (32% vs. 22%)', '−$3,000'],
      ['Tax on the gain', '$0'],
      ['Net to you', '$18,105'],
    ]);
    expect(panel.notes).toEqual(['Cash needed on exercise day: $0. The broker covers the cost and withholding out of the sale.']);
  });

  it('names the date that would make a short-term gain long-term (23C)', () => {
    const panel = money({ 'plan.sale.date': '2028-11-01' });
    expect(panel.rows.find((r) => r.id === 'gainTax')).toMatchObject({ label: 'Tax on the gain, 32% + 3.8% short-term', amount: '−$5,012' });
    expect(panel.rows.at(-1).amount).toBe('$27,093');
    expect(panel.notes).toContain('Selling after Mar 2, 2029 would make the gain long-term and save $2,380.');
  });

  it('shows the capital loss of the NSO trap (23D)', () => {
    const panel = money({ 'plan.sale.date': '2029-04-26', 'plan.sale.price': 18 });
    expect(panel.rows.find((r) => r.id === 'gainTax')).toMatchObject({ label: 'Tax on the gain', amount: '$0' });
    expect(panel.rows.at(-1).amount).toBe('$4,105');
    expect(panel.notes).toContain('Plus a $14,000 capital loss to use: it offsets other gains, then up to $3,000 a year of other income.');
  });

  it('names one rate when the net investment income tax is off', () => {
    const panel = money({ 'settings.tax.participant.niit': false });
    expect(panel.rows.find((r) => r.id === 'gainTax')).toMatchObject({ label: 'Tax on the gain (15%)', amount: '−$2,100' });
  });

  it('keeps a flat state rate out of the net, marked as an estimate (CLAUDE.md 7.4.6)', () => {
    const panel = money({ 'settings.tax.participant.stateRate': 0.05 });
    const net = panel.rows.find((r) => r.id === 'net');
    expect(net.amount).toBe('$29,473');
    expect(panel.rows.at(-1)).toMatchObject({ id: 'stateTax', label: 'State tax, flat 5%', amount: '−$2,200', kind: 'aside', tag: 'Not in the net' });
  });

  it('adds every row above the total to the total (CLAUDE.md section 8)', () => {
    for (const changes of [{}, { 'plan.exercise.method': 'sameDaySale' }, { 'plan.sale.date': '2028-11-01' }, { 'plan.sale.price': 18 }, { 'holder.type': 'director' }, { 'settings.tax.participant.stateRate': 0.05 }]) {
      const panel = money(changes);
      const i = panel.rows.findIndex((r) => r.kind === 'total');
      const parts = panel.rows.slice(0, i).reduce((s, r) => s + dollars(r.amount), 0);
      expect(parts, JSON.stringify(changes)).toBe(dollars(panel.rows[i].amount));
    }
  });

  it('has nothing withheld for a director, and says what it leaves out', () => {
    const panel = money({ 'holder.type': 'director' });
    expect(panel.rows.map((r) => r.id)).toEqual(['proceeds', 'exerciseCost', 'extraAtFiling', 'gainTax', 'net']);
    expect(panel.rows.find((r) => r.id === 'extraAtFiling')).toMatchObject({ label: 'Federal tax at filing (32%)', amount: '−$9,600' });
    expect(panel.notes).toEqual([
      'Cash needed on exercise day: $20,000, the exercise price. Nothing is withheld.',
      "Self-employment tax on the $30,000 isn't modeled, so the net leaves it out.",
    ]);
  });

  it('shows the costs and the basis when no sale is planned', () => {
    const panel = money({ 'plan.sale.enabled': false });
    expect(panel.rows.map((r) => r.id)).toEqual(['exerciseCost', 'withheld', 'extraAtFiling']);
    expect(panel.notes).toContain("No sale planned, so there's no gain or loss yet. The shares carry a $50,000 cost basis.");
  });

  it('shows no numbers when the tax is not modeled, and says why', () => {
    const panel = money({ 'plan.exercise.method': 'sellToCover' });
    expect(panel.rows).toEqual([]);
    expect(panel.notModeled.map((n) => n.label)).toEqual(['Not modeled yet: sell-to-cover']);
    expect(JSON.stringify(panel)).not.toMatch(/\$\d/);
  });

  it('points to the exercise when none is planned', () => {
    expect(money({ 'plan.exercise.enabled': false })).toMatchObject({ rows: [], notes: ['Nothing is taxed until you exercise.'] });
  });
});

describe('W-2 and payroll for the exercise (screen 5)', () => {
  it('fills the W-2 boxes for the default example', () => {
    const panel = payroll();
    expect(panel.title).toBe('W-2 and payroll for the exercise');
    expect(panel.columns).toEqual(['W-2 box', 'Amount']);
    expect(table(panel)).toEqual([
      ['Box 1 · Wages', '$30,000'],
      ['Box 2 · Federal income tax withheld', '$6,600'],
      ['Boxes 3 and 4 · Social Security wages and tax', '$30,000 · $1,860'],
      ['Boxes 5 and 6 · Medicare wages and tax', '$30,000 · $435'],
      ['Box 12 · Code V', '$30,000'],
    ]);
    expect(panel.notes).toEqual(['Amounts shown for this exercise only; the W-2 also includes regular pay.']);
    expect(panel.footnote).toBe('Tax for 2028 uses rates projected from 2026.');
  });

  it('puts nothing in boxes 3 and 4 over the wage base, and adds Additional Medicare to box 6', () => {
    const panel = payroll({ 'settings.tax.underSSWageBase': false, 'settings.tax.additionalMedicare': true });
    expect(panel.rows.find((r) => r.id === 'box3and4').amount).toBe('$0 · $0');
    expect(panel.rows.find((r) => r.id === 'box5and6').amount).toBe('$30,000 · $705');
  });

  it('replaces the W-2 with the 1099-NEC for a director (23E)', () => {
    const panel = payroll({ 'holder.type': 'director' });
    expect(panel.title).toBe('1099-NEC and payroll');
    expect(table(panel)).toEqual([
      ['1099-NEC Box 1 · Nonemployee compensation', '$30,000'],
      ['Federal income tax withheld', 'None'],
      ['Social Security and Medicare withheld', 'None'],
      ['Employer FICA', 'None'],
      ['Furnish to the director', 'By Jan 31, 2029'],
    ]);
    expect(panel.notes).toEqual(['The W-2 panel is replaced. The director pays self-employment tax on the $30,000 with their own return.']);
  });
});
