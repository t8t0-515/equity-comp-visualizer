// Details (How It Works sheet 24): what each Tax chip opens, in both views,
// with the section 8 figures.

import { describe, expect, it } from 'vitest';
import { detailsFor as linkedDetailsFor, parseSelection, suggestionsFor } from '../../src/components/DetailsPanel/details.js';
import { compute } from '../../src/engine/compute.js';
import { applyChanges } from '../../src/state/changes.js';
import { defaults } from '../../src/state/defaults.js';
import { readable } from './readable.js';

// Wording checks read the text without its glossary link markup.
const detailsFor = (...args) => readable(linkedDetailsFor(...args));

const open = (selection, changes = {}, view = 'participant', lenses = ['tax']) => {
  const state = applyChanges(defaults, changes);
  return detailsFor(selection, state, compute(state), view, lenses);
};

describe('the withholding gap (sheet 24B and C)', () => {
  const d = open('tax:income');

  it('says what it is and why', () => {
    expect(d.eyebrow).toBe('Selected · Tax · Mar 2, 2028');
    expect(d.heading).toBe('The withholding gap');
    expect(d.body).toEqual([
      "The $30,000 spread is wages. Your employer withholds a flat 22% federal ($6,600) plus Social Security and Medicare ($2,295). At a 32% bracket you'd owe $9,600 federal, so plan for about $3,000 more when you file.",
    ]);
  });

  it('shows the math step by step', () => {
    expect(d.mathTitle).toBe('The withholding gap, step by step');
    expect(d.math).toEqual([
      'Spread: 2,000 × ($25.00 − $10.00) = $30,000',
      'Federal at 22% = $6,600',
      'Social Security at 6.2% = $1,860',
      'Medicare at 1.45% = $435',
      'Withheld in all = $8,895',
      'At 32%: $9,600 − $6,600 = $3,000 more at filing',
    ]);
  });

  it('names the rule, the projected rates (CLAUDE.md 7.2.13) and the common mistake', () => {
    expect(d.rule).toBe('Optional flat rate for supplemental wages, Treas. Reg. §31.3402(g)-1');
    expect(d.source).toBe('rates projected from 2026');
    expect(d.commonMistake).toBe('the 1099-B may show $20,000 as your basis. Report $50,000 on Form 8949, or the $30,000 already on your W-2 gets taxed twice.');
  });

  it('names the year file itself when the exercise year has one', () => {
    const in2026 = open('tax:income', { 'grant.date': '2025-11-01', 'plan.exercise.date': '2026-12-01', 'plan.exercise.shares': 1000, 'plan.sale.date': '2026-12-15' });
    expect(in2026.source).toBe('rates from the 2026 reference file');
  });

  it('adds Additional Medicare to the math, so the lines add up to the total', () => {
    const math = open('tax:income', { 'settings.tax.additionalMedicare': true }).math;
    expect(math.slice(3, 6)).toEqual(['Medicare at 1.45% = $435', 'Additional Medicare at 0.9% = $270', 'Withheld in all = $9,165']);
  });
});

describe('the other Tax topics', () => {
  it('explains the holding period from the bracket (sheet 22A)', () => {
    const d = open('tax:holding');
    expect(d.eyebrow).toBe('Selected · Tax · Apr 10, 2029');
    expect(d.body[0]).toBe("The holding period starts the day after exercise. Sell after Mar 2, 2029 and the gain is long-term, taxed at 15%; sell earlier and it's taxed like wages, at your 32% bracket.");
  });

  it('explains the NSO trap on a loss (section 8: the 1099-B could show a $16,000 gain)', () => {
    const d = open('tax:gain', { 'plan.sale.date': '2029-04-26', 'plan.sale.price': 18 });
    expect(d.heading).toBe('The NSO trap');
    expect(d.body[0]).toMatch(/^Tax was owed on \$25\.00 shares that later sold for \$18\.00\. The \$30,000 at exercise stays wages\. The \$14,000 loss is a capital loss/);
    expect(d.commonMistake).toBe('with a $20,000 basis, the 1099-B can make this look like a $16,000 gain. Adjust the basis to $50,000 on Form 8949 and it becomes the $14,000 loss it really is.');
  });

  it('gives the administrator withholding on the spread, with the 162(m) fact while it applies', () => {
    const d = open('tax:withhold', {}, 'admin');
    expect(d.heading).toBe('Withholding on the spread');
    expect(d.facts).toEqual(["Covered employee, so pay above $1M a year isn't deductible"]);
    expect(d.source).toBe('rates projected from 2026');
    expect(open('tax:withhold', { 'settings.tax.covered162m': false }, 'admin').facts).toEqual([]);
    expect(open('tax:withhold', { 'settings.tax.over1M': true }, 'admin').heading).toBe('When the over-$1M rule forces 37%');
  });

  it('lets a chip with no topic explain itself from its words and rule', () => {
    const d = open('tax:nothingToWithhold', {}, 'admin');
    expect(d).toMatchObject({ heading: 'Nothing to withhold', body: ['At grant or vest'], rule: 'IRC §83(e)(3); Treas. Reg. §1.83-7', math: null });
  });

  it('opens the flat state estimate from its band note, with a button that removes the rate', () => {
    const d = open('tax:stateRules', { 'settings.tax.participant.stateRate': 0.05 });
    expect(d.heading).toBe('State tax: a flat estimate');
    expect(d.body).toEqual(['You added a 5% rate, so $1,500 is shown on the $30,000 spread.']);
    expect(d.notModeled).toMatch(/^real state rules/);
    expect(d.actions).toEqual([{ label: 'Remove the state rate', change: { 'settings.tax.participant.stateRate': null } }]);
  });

  it('explains a hatched chip with its note, and shows no numbers', () => {
    const d = open('tax:notModeled', { 'plan.exercise.method': 'sellToCover' });
    expect(d.heading).toBe('Not modeled yet: sell-to-cover');
    expect(d.body[0]).toMatch(/isn't settled yet/);
    expect(JSON.stringify(d)).not.toMatch(/\$\d/);
  });

  it('opens a topic for every chip in both views without a missing word', () => {
    for (const changes of [{}, { 'holder.type': 'director' }, { 'plan.exercise.method': 'sameDaySale' }, { 'plan.sale.date': '2028-11-01' }, { 'plan.sale.enabled': false }]) {
      for (const view of ['participant', 'admin']) {
        for (const id of ['noTaxAtGrant', 'noTaxAtVest', 'nothingToWithhold', 'income', 'gain', 'incomeForm', 'form1099B', 'withhold', 'employerFica', 'deduction', 'noCompanyTaxAtSale', 'report1099nec', 'holding']) {
          const d = open(`tax:${id}`, changes, view);
          if (d) expect(d.heading, `${view} ${id}`).toMatch(/\S/);
        }
      }
    }
  });
});

describe('what is selected', () => {
  it('reads a selection as a lens and an item', () => {
    expect(parseSelection('tax:income')).toEqual({ lens: 'tax', id: 'income' });
    expect(parseSelection(null)).toBeNull();
    expect(parseSelection('income')).toBeNull();
  });

  it('goes back to the empty state when the band is closed or the item is gone', () => {
    expect(open('tax:income', {}, 'participant', [])).toBeNull();
    expect(open('tax:gain', { 'plan.sale.enabled': false })).toBeNull();
    expect(open('tax:income', {}, 'admin')).toBeNull();
    expect(open(null)).toBeNull();
  });

  it('suggests three chips of the open bands, one per topic (CLAUDE.md 7.8.9)', () => {
    const r = compute(defaults);
    expect(suggestionsFor(defaults, r, 'participant', ['tax']).map((s) => s.label)).toEqual(['Ordinary income $30,000', 'Long-term gain $14,000', '1099-B arrives']);
    expect(suggestionsFor(defaults, r, 'admin', ['tax']).map((s) => s.selection)).toEqual(['tax:withhold', 'tax:deduction']);
    expect(suggestionsFor(defaults, r, 'participant', [])).toEqual([]);
  });
});
