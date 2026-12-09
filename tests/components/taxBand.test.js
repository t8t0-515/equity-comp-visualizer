// The Tax band (How It Works sheets 7, 22 and 23), checked against the
// section 8 figures in both views.

import { describe, expect, it } from 'vitest';
import { chipSelection, heldFor, taxBand } from '../../src/components/Timeline/taxBand.js';
import content from '../../src/content/content.json';
import { compute } from '../../src/engine/compute.js';
import { applyChanges } from '../../src/state/changes.js';
import { defaults } from '../../src/state/defaults.js';

const band = (changes = {}, view = 'participant') => {
  const state = applyChanges(defaults, changes);
  return taxBand(state, compute(state), view);
};
const words = (b) => b.chips.map((c) => [c.id, c.date, c.title, c.sub]);

describe('the participant band (sheets 7 and 22A)', () => {
  it('pins every tax moment of the default example to its date', () => {
    const b = band();
    expect(b.status).toBe('ok');
    expect(words(b)).toEqual([
      ['noTaxAtGrant', '2026-01-15', 'No tax at grant', 'No ready FMV'],
      ['noTaxAtVest', '2027-01-15', 'No tax at vest', 'Taxed at exercise'],
      ['income', '2028-03-02', 'Ordinary income $30,000', 'Withheld $8,895'],
      ['incomeForm', '2029-01-31', 'W-2 arrives', 'By Jan 31, 2029'],
      ['gain', '2029-04-10', 'Long-term gain $14,000', 'Est. tax $2,632'],
      ['form1099B', '2030-02-15', '1099-B arrives', 'By Feb 15, 2030'],
    ]);
    expect(b.chips.map((c) => c.kind)).toEqual(['info', 'info', 'event', 'event', 'event', 'event']);
    expect(b.spans).toEqual([expect.objectContaining({ from: '2028-03-02', to: '2029-04-10', text: 'Held 1 yr 1 mo → long-term' })]);
  });

  it('opens a Details topic from each chip, and cites a rule for each', () => {
    const b = band();
    expect(b.chips.map((c) => c.topic)).toEqual(['noTaxAtGrantOrVest', 'noTaxAtGrantOrVest', 'withholdingGap', 'withholdingGap', 'holdingPeriod', 'costBasis']);
    for (const c of b.chips) expect(c.cite, c.id).toMatch(/\S/);
    expect(chipSelection('tax', 'income')).toBe('tax:income');
  });

  it('names the years whose rates are projected (CLAUDE.md 7.2.13)', () => {
    expect(band().projected).toBe('Tax for 2028 and 2029 uses rates projected from 2026.');
    expect(band({}, 'admin').projected).toBe('Tax for 2028 uses rates projected from 2026.');
    const in2026 = band({ 'plan.exercise.date': '2026-12-01', 'plan.exercise.shares': 1000, 'grant.date': '2025-11-01', 'plan.sale.date': '2026-12-15' });
    expect(in2026.projected).toBeNull();
  });

  it('turns the gain into "No capital gain" for a same-day sale, with the 1099-B a year earlier (22B)', () => {
    const b = band({ 'plan.exercise.method': 'sameDaySale' });
    expect(words(b).find(([id]) => id === 'gain')).toEqual(['gain', '2028-03-02', 'No capital gain', 'Sold at the exercise FMV']);
    expect(b.chips.find((c) => c.id === 'form1099B').sub).toBe('By Feb 15, 2029');
    expect(b.spans).toEqual([]);
  });

  it('taxes a sale held 8 months as short-term (sheet 23C)', () => {
    const b = band({ 'plan.sale.date': '2028-11-01' });
    expect(b.chips.find((c) => c.id === 'gain')).toMatchObject({ title: 'Short-term gain $14,000', sub: 'Est. tax $5,012' });
    expect(b.spans[0].text).toBe('Held 8 mos → short-term');
  });

  it('shows a loss as a loss, and opens the NSO trap (sheet 23D)', () => {
    const b = band({ 'plan.sale.date': '2029-04-26', 'plan.sale.price': 18 });
    expect(b.chips.find((c) => c.id === 'gain')).toMatchObject({ title: 'Long-term loss $14,000', sub: 'Offsets other gains', topic: 'nsoTrap' });
  });

  it('gives a director a 1099-NEC and nothing withheld', () => {
    const b = band({ 'holder.type': 'director' });
    expect(b.chips.find((c) => c.id === 'income')).toMatchObject({ sub: 'Withheld $0', topic: null });
    expect(b.chips.find((c) => c.id === 'incomeForm')).toMatchObject({ title: '1099-NEC arrives', sub: 'By Jan 31, 2029' });
  });

  it('notes a flat state rate as not modeled (sheet 12)', () => {
    expect(band().notes).toEqual([]);
    expect(band({ 'settings.tax.participant.stateRate': 0.05 }).notes.map((n) => n.label)).toEqual(['Not modeled: state rules']);
  });
});

describe('the administrator band (sheet 7, Participant vs Admin screen 5)', () => {
  it('shows what to withhold, deposit, deduct and furnish', () => {
    expect(words(band({}, 'admin'))).toEqual([
      ['nothingToWithhold', '2026-01-15', 'Nothing to withhold', 'At grant or vest'],
      ['withhold', '2028-03-02', 'Withhold $8,895', 'Federal $6,600 · FICA $2,295'],
      ['employerFica', '2028-03-02', 'Employer FICA $2,295', "The company's matching share"],
      ['deduction', '2028-03-02', 'Deduction $30,000', 'Counts toward the 162(m) cap'],
      ['incomeForm', '2029-01-31', 'Furnish W-2', 'By Jan 31, 2029'],
      ['noCompanyTaxAtSale', '2029-04-10', 'No company tax at sale', 'The broker issues the 1099-B'],
    ]);
  });

  it('drops the 162(m) note when the holder is not covered, and explains the over-$1M rule when it applies', () => {
    const plain = band({ 'settings.tax.covered162m': false }, 'admin');
    expect(plain.chips.find((c) => c.id === 'deduction')).toMatchObject({ sub: 'Same amount and year as the income', topic: 'deduction' });
    expect(band({ 'settings.tax.over1M': true }, 'admin').chips.find((c) => c.id === 'withhold').topic).toBe('over1M');
  });

  it('replaces Withhold and Employer FICA with the 1099-NEC for a director (sheet 7)', () => {
    const ids = band({ 'holder.type': 'director' }, 'admin').chips.map((c) => c.id);
    expect(ids).toEqual(['nothingToWithhold', 'report1099nec', 'deduction', 'noCompanyTaxAtSale']);
  });

  it('never changes a number between the views', () => {
    const p = band().chips.find((c) => c.id === 'income');
    const a = band({}, 'admin').chips.find((c) => c.id === 'withhold');
    expect(p.sub).toBe('Withheld $8,895');
    expect(a.title).toBe('Withhold $8,895');
  });
});

describe('when there is nothing, or nothing to show', () => {
  it('teaches with the "No tax" chips and a prompt when no exercise is planned (22G)', () => {
    const b = band({ 'plan.exercise.enabled': false });
    expect(b.status).toBe('empty');
    expect(b.chips.map((c) => c.id)).toEqual(['noTaxAtGrant', 'noTaxAtVest']);
    expect(b.prompt).toEqual({ text: 'Nothing is taxed until you exercise.', action: '+ Plan an exercise' });
    expect(band({ 'plan.exercise.enabled': false }, 'admin').chips.map((c) => c.id)).toEqual(['nothingToWithhold']);
  });

  it('marks sell-to-cover as not modeled, with no numbers (open question 11)', () => {
    const b = band({ 'plan.exercise.method': 'sellToCover' });
    expect(b.status).toBe('notModeled');
    expect(b.chips.at(-1)).toMatchObject({ kind: 'notModeled', date: '2028-03-02', title: 'Not modeled yet: sell-to-cover' });
    expect(b.notes[0].text).toMatch(/isn't settled yet/);
    expect(JSON.stringify(b)).not.toMatch(/\$\d/);
  });

  it('names a year with no rules file', () => {
    const b = band({ 'grant.date': '2024-01-15', 'plan.exercise.date': '2025-03-02', 'plan.exercise.shares': 1000, 'plan.sale.date': '2025-06-02' });
    expect(b.status).toBe('notModeled');
    expect(b.notes.map((n) => n.label)).toEqual(['Not modeled: 2025 rules']);
  });

  it('replaces the band when the engine disagrees with itself', () => {
    const r = compute(defaults);
    const broken = { ...r, findings: [...r.findings, { id: 'modelError', level: 'modelError', items: ['tax'], values: {}, cite: 'test', fix: null }] };
    const b = taxBand(defaults, broken, 'participant');
    expect(b).toMatchObject({ status: 'modelError', chips: [], error: "Tax couldn't be calculated" });
  });
});

describe('how long the shares were held (CLAUDE.md 7.8.11)', () => {
  it('reads in years and months, rounded to the nearest month', () => {
    expect(heldFor('2028-03-02', '2029-04-10')).toBe('1 yr 1 mo');
    expect(heldFor('2028-03-02', '2028-11-01')).toBe('8 mos');
    expect(heldFor('2028-03-02', '2029-03-03')).toBe('1 yr');
    expect(heldFor('2028-03-02', '2030-05-20')).toBe('2 yrs 3 mos');
  });

  it('reads in days under half a month', () => {
    expect(heldFor('2028-03-02', '2028-03-12')).toBe('10 days');
    expect(heldFor('2028-03-02', '2028-03-03')).toBe('1 day');
  });
});

describe('every chip', () => {
  const scenarios = [
    {},
    { 'holder.type': 'director' },
    { 'plan.exercise.method': 'sameDaySale' },
    { 'plan.sale.date': '2028-11-01' },
    { 'plan.sale.price': 18 },
    { 'settings.tax.covered162m': false },
    { 'settings.tax.over1M': true },
    { 'plan.exercise.enabled': false },
    { 'plan.sale.enabled': false },
  ];

  it("opens a topic that exists in the band's view, and cites a rule (CLAUDE.md section 8)", () => {
    for (const changes of scenarios) {
      for (const view of ['participant', 'admin']) {
        for (const c of band(changes, view).chips) {
          expect(c.cite, `${view} ${c.id}`).toMatch(/\S/);
          if (c.topic === null) continue;
          const topic = content.details.topics[c.topic];
          expect(topic, c.topic).toBeDefined();
          expect([view, 'both'], `${view} ${c.id} → ${c.topic}`).toContain(topic.view);
        }
      }
    }
  });
});

describe('what the Tax band leaves out, in its own words', () => {
  it.each([
    ['crossesOver1M', { 'plan.exercise.fmv': 600, 'plan.sale.price': 650, 'settings.tax.additionalMedicare': true }, 'Not modeled: crossing $1M'],
    ['crossesAdditionalMedicare', { 'plan.exercise.fmv': 120, 'plan.sale.price': 130 }, 'Not modeled: crossing $200,000'],
    ['sellToCover', { 'plan.exercise.method': 'sellToCover' }, 'Not modeled yet: sell-to-cover'],
    ['netExercise', { 'plan.exercise.method': 'netExercise' }, 'Not modeled yet: net exercise'],
  ])('%s', (_, changes, label) => {
    for (const view of ['participant', 'admin']) {
      const b = band(changes, view);
      expect(b.status).toBe('notModeled');
      expect(b.notes.map((n) => n.label)).toEqual([label]);
      // The label may name a threshold; no chip shows a figure for the exercise.
      expect(b.chips.filter((c) => c.kind === 'event')).toEqual([]);
      expect(b.chips.at(-1)).toMatchObject({ kind: 'notModeled', title: label, sub: null });
    }
  });

  it('keeps aggregate withholding from being picked (open question 10)', () => {
    const state = applyChanges(defaults, { 'settings.tax.withholdingMethod': 'aggregate' });
    const r = compute(state);
    if (r.status === 'inputError') return;
    expect(taxBand(state, r, 'admin').notes.map((n) => n.label)).toEqual(['Not modeled yet: aggregate withholding']);
  });
});
