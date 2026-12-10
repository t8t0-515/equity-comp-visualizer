// The Accounting bottom panels (How It Works sheet 9; Participant vs Admin
// screens 3, 7 and 8) and the Accounting Details topics (sheet 24).

import { describe, expect, it } from 'vitest';
import { detailsFor, suggestionsFor } from '../../src/components/DetailsPanel/details.js';
import { adminAccountingPanel, journalQuarter } from '../../src/components/panels/admin/accounting.js';
import { participantAccountingPanel } from '../../src/components/panels/participant/accounting.js';
import { compute } from '../../src/engine/compute.js';
import { applyChanges } from '../../src/state/changes.js';
import { defaults } from '../../src/state/defaults.js';

const termination = applyChanges(defaults, { events: [{ id: 'e1', type: 'termination', date: '2027-10-01', reason: 'withoutCause' }] });
const ifrs = applyChanges(defaults, { 'settings.accounting.standard': 'ifrs2' });
const lines = (panel) => panel.journal.entries.map((e) => [e.when, ...e.lines.map((l) => `${l.account} ${l.debit ?? ''}/${l.credit ?? ''}`)]);
const details = (selection, state, view = 'admin') => detailsFor(selection, state, compute(state), view, ['accounting']);

describe("Your value vs. the company's cost (screen 3)", () => {
  it("sets the company's $18,200 beside your $30,000, and says why they differ", () => {
    const p = participantAccountingPanel(defaults, compute(defaults));
    expect(p.title).toBe("Your value vs. the company's cost");
    expect(p.cards.map((c) => [c.label, c.amount, c.how])).toEqual([
      ["Company's expense", '$18,200', '4,000 × $4.55, fixed at grant'],
      ['Your income at exercise', '$30,000', '2,000 × $15.00 spread'],
    ]);
    expect(p.notes[0]).toMatch(/^The company values your options once/);
  });

  it('leaves the income out when no exercise is planned', () => {
    const none = applyChanges(defaults, { 'plan.exercise.enabled': false });
    expect(participantAccountingPanel(none, compute(none)).cards.map((c) => c.id)).toEqual(['expense']);
  });
});

describe('Journal entries (screen 7, section 8)', () => {
  it('shows Q4 2027 and the exercise entries by default', () => {
    const p = adminAccountingPanel(defaults, compute(defaults));
    expect(p.journal.columns).toEqual(['When', 'Account', 'Debit', 'Credit']);
    expect(lines(p)).toEqual([
      ['Q4 2027', 'Compensation expense 1,146/', 'APIC: stock options /1,146'],
      ['Q4 2027', 'Deferred tax asset 241/', 'Deferred tax benefit /241'],
      ['Mar 2, 2028', 'Cash 20,000/', 'APIC: stock options 9,100/', 'Common stock and APIC /29,100'],
      ['Mar 2, 2028', 'Income taxes payable 6,300/', 'Deferred tax asset /1,911', 'Income tax expense /4,389'],
    ]);
    expect(p.notes.slice(0, 2)).toEqual(['Deduction $30,000 − book expense $9,100 = $20,900 × 21% = $4,389', 'US GAAP: to income tax expense. IFRS 2 with IAS 12: to equity.']);
  });

  it('follows the selected bar', () => {
    const r = compute(defaults);
    expect(journalQuarter(r, 'accounting:q2027Q2').id).toBe('2027Q2');
    expect(lines(adminAccountingPanel(defaults, r, 'accounting:q2027Q2'))[0]).toEqual(['Q2 2027', 'Compensation expense 1,133/', 'APIC: stock options /1,133']);
    expect(journalQuarter(r, 'tax:income').id).toBe('2027Q4');
  });

  it('reverses $193 and $40 of deferred tax on termination, and writes off $1,592 when the options expire', () => {
    expect(lines(adminAccountingPanel(termination, compute(termination)))).toEqual([
      ['Oct 1, 2027', 'APIC: stock options 193/', 'Compensation expense /193'],
      ['Oct 1, 2027', 'Deferred tax expense 40/', 'Deferred tax asset /40'],
      ['Dec 30, 2027', 'Income tax expense 1,592/', 'Deferred tax asset /1,592'],
    ]);
  });

  it('books the $3,656 excess for an exercise in the window (section 8)', () => {
    const inWindow = applyChanges(termination, { 'plan.exercise.date': '2027-12-01', 'plan.exercise.shares': 1666 });
    expect(lines(adminAccountingPanel(inWindow, compute(inWindow))).at(-1)).toEqual([
      'Dec 1, 2027',
      'Income taxes payable 5,248/',
      'Deferred tax asset /1,592',
      'Income tax expense /3,656',
    ]);
  });

  it('sends the excess to equity under IFRS 2 (IAS 12), and debits a shortfall', () => {
    expect(lines(adminAccountingPanel(ifrs, compute(ifrs))).at(-1).at(-1)).toBe('Equity (IAS 12) /4,389');
    const low = applyChanges(defaults, { 'plan.exercise.fmv': 12, 'plan.sale.price': 12 });
    expect(lines(adminAccountingPanel(low, compute(low))).at(-1)).toEqual(['Mar 2, 2028', 'Income taxes payable 840/', 'Income tax expense 1,071/', 'Deferred tax asset /1,911']);
  });
});

describe('Accounting topics in Details (sheet 24)', () => {
  it('compares the two attributions for a quarter: $1,133 vs. $1,258 in Q2 2027', () => {
    const d = details('accounting:q2027Q2', defaults);
    expect(d.eyebrow).toBe('Selected · Accounting · Jun 30, 2027');
    expect(d.heading).toBe('Straight-line vs. graded');
    expect(d.body[0]).toContain('In Q2 2027: $1,133 straight-line, $1,258 graded.');
    expect(d.rule).toBe('ASC 718-10-35-8');
    expect(details('accounting:q2027Q2', ifrs).rule).toBe('IFRS 2.15 and IG11');
  });

  it("explains a participant's bar from its own words", () => {
    const d = details('accounting:q2027Q2', defaults, 'participant');
    expect(d.heading).toBe('Q2 2027: $1,133');
    expect(d.body).toEqual(["The company's expense for this quarter"]);
  });

  it('explains the fair value in plain words and in full (screen 3, sheet 24)', () => {
    const plain = details('accounting:fairValue', defaults, 'participant');
    expect(plain.heading).toBe('Grant-date fair value');
    expect(plain.body[0]).toContain('$4.55 per option');
    const admin = details('accounting:fairValue', defaults);
    expect(admin.math).toEqual([
      'Expected term, simplified method: (2.16 years average vesting + 10-year term) ÷ 2 = 6.08 years',
      'Fair value per option = $4.55',
      'Total to expense: 4,000 × $4.55 = $18,200',
    ]);
  });

  it('walks through the $193 reversal (screen 8)', () => {
    const d = details('accounting:reversal', termination);
    expect(d.heading).toBe('Forfeiture accounting');
    expect(d.math).toEqual([
      'Booked by Oct 1, 2027: $18,200 × 624 ÷ 1,461 days = $7,773',
      'Vested options keep their cost: 1,666 × $4.55 = $7,580',
      'Reversed: $7,773 − $7,580 = $193',
    ]);
  });

  it('explains the excess tax benefit and the expiry', () => {
    expect(details('accounting:excess', defaults).math.at(-1)).toBe('Tax effect at 21% = $4,389');
    expect(details('accounting:noReversal', termination).body[0]).toContain('$1,592');
  });

  it('opens the IFRS 2 lock with a button back to US GAAP, and the one-fair-value notice (7.6.14)', () => {
    const locked = details('accounting:locked', ifrs);
    expect(locked.heading).toBe('Why graded is locked');
    expect(locked.actions).toEqual([{ label: 'Switch the standard to US GAAP', change: { 'settings.accounting.standard': 'usgaap' } }]);
    const notice = details('accounting:oneFairValue', ifrs);
    expect(notice.body[0]).toContain('each of the 37 vesting tranches');
    expect(notice.rule).toBe('IFRS 2.B6 and IG11; the simplified expected term is SEC SAB Topic 14.D.2');
  });

  it('suggests the Accounting chips when nothing is selected', () => {
    expect(suggestionsFor(defaults, compute(defaults), 'admin', ['accounting']).map((s) => s.label)).toEqual(['Fair value $4.55', 'Excess tax benefit $4,389']);
  });
});
