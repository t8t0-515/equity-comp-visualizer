// The Filings band (How It Works sheets 8 and 22C, Participant vs Admin
// screens 2 and 6) and its Details topics, checked against the section 8
// figures in both views.

import { describe, expect, it } from 'vitest';
import { detailsFor as linkedDetailsFor } from '../../src/components/DetailsPanel/details.js';
import { filingsBand } from '../../src/components/Timeline/filingsBand.js';
import { compute } from '../../src/engine/compute.js';
import { applyChanges } from '../../src/state/changes.js';
import { defaults } from '../../src/state/defaults.js';
import { readable } from './readable.js';

// Wording checks read the text without its glossary link markup.
const detailsFor = (...args) => readable(linkedDetailsFor(...args));

const setup = (changes = {}, events = []) => {
  const state = { ...applyChanges(defaults, changes), events };
  return { state, results: compute(state) };
};
const band = (changes = {}, view = 'participant', events = []) => {
  const { state, results } = setup(changes, events);
  return filingsBand(state, results, view);
};
const words = (b, row = 'forms') => b.chips.filter((c) => c.row === row).map((c) => [c.id, c.date, c.title, c.sub]);
const termination = (date) => [{ id: 'e1', type: 'termination', date, reason: 'withoutCause' }];

describe('the participant band (sheets 8 and 22C)', () => {
  it('dates every form of the default example (CLAUDE.md section 8)', () => {
    const b = band();
    expect(b.status).toBe('ok');
    expect(b.rows).toEqual(['forms', 'windows']);
    expect(words(b)).toEqual([
      ['form4Grant', '2026-01-15', 'Form 4 · grant', 'Due Jan 20, 2026'],
      ['form4Exercise', '2028-03-02', 'Form 4 · exercise', 'Due Mar 6, 2028'],
      ['form4Sale', '2029-04-10', 'Form 4 · sale', 'Due Apr 12, 2029'],
      ['form144', '2029-04-10', 'Form 144', 'By the sale order'],
    ]);
    expect(b.chips.map((c) => c.topic)).toEqual(['form4CompanyFiles', 'form4CompanyFiles', 'form4CompanyFiles', 'form144']);
    expect(b.chips.every((c) => c.cite)).toBe(true);
  });

  it('shades every blackout and marks the one the sale lands in', () => {
    const { windows } = band();
    expect(windows[0]).toMatchObject({ start: '2025-12-15', end: '2026-01-25' });
    const blocked = windows.filter((w) => w.conflict);
    expect(blocked).toEqual([
      expect.objectContaining({ id: 'window:2029-03-15', start: '2029-03-15', end: '2029-04-25', caption: 'Sale lands in this blackout', topic: 'saleBlocked' }),
    ]);
    expect(windows.filter((w) => !w.conflict).every((w) => w.topic === 'quarterlyBlackout' && w.caption === null)).toBe(true);
  });

  it('moves the sale Form 4 to Apr 30 and clears the red window after the fix', () => {
    const b = band({ 'plan.sale.date': '2029-04-26' });
    expect(words(b).find(([id]) => id === 'form4Sale')).toEqual(['form4Sale', '2029-04-26', 'Form 4 · sale', 'Due Apr 30, 2029']);
    expect(b.windows.some((w) => w.conflict)).toBe(false);
  });

  it('reports a same-day sale on one Form 4, with no Form 144 at exactly $50,000', () => {
    const b = band({ 'plan.exercise.method': 'sameDaySale' });
    expect(words(b)).toEqual([
      ['form4Grant', '2026-01-15', 'Form 4 · grant', 'Due Jan 20, 2026'],
      ['form4ExerciseAndSale', '2028-03-02', 'Form 4 · exercise and sale', 'Codes M and S, due Mar 6, 2028'],
      ['noForm144', '2028-03-02', 'No Form 144', "$50,000 doesn't exceed the limit"],
    ]);
    expect(b.chips.at(-1)).toMatchObject({ kind: 'info', topic: 'noForm144' });
  });

  it('adds the 10b5-1 adoption and first sale dates (CLAUDE.md 7.2.9)', () => {
    const b = band({ 'settings.filings.tenb51.enabled': true, 'settings.filings.tenb51.adoptionDate': '2029-03-01' });
    const plan = words(b).filter(([id]) => id.startsWith('tenb51'));
    expect(plan).toEqual([
      ['tenb51Adopted', '2029-03-01', '10b5-1 plan adopted', 'Mar 1, 2029'],
      ['tenb51FirstSale', '2029-05-31', 'Plan can sell', 'From May 31, 2029'],
    ]);
  });

  it('says there is nothing to file when the holder is neither an insider nor an affiliate (sheet 8)', () => {
    const b = band({ 'settings.filings.section16': false, 'settings.filings.affiliate': false });
    expect(words(b)).toEqual([['nothingToFile', '2026-01-15', 'Nothing to file', 'Not an insider or affiliate']]);
    expect(b.rows).toEqual(['forms', 'windows']);
    // With no blackouts there's no conflict to mark either.
    expect(b.windows.some((w) => w.conflict)).toBe(false);
    expect(band({ 'settings.filings.section16': false, 'settings.filings.affiliate': false, 'settings.filings.showWindows': false }).status).toBe('empty');
  });

  it('drops the windows row with trading windows hidden', () => {
    const b = band({ 'settings.filings.showWindows': false });
    expect(b.rows).toEqual(['forms']);
    expect(b.windows).toEqual([]);
  });

  it('names the holder when the company does not file Form 4s', () => {
    expect(band({ 'settings.filings.companyFilesForm4': false }).chips[0].topic).toBe('form4Holder');
  });
});

describe('after a termination (sheet 14, CLAUDE.md 7.5.3 and 7.5.8)', () => {
  it('ends officer status on the last day and keeps affiliate status for 3 months', () => {
    const b = band({}, 'participant', termination('2027-10-01'));
    expect(words(b).filter(([id]) => ['officerStatusEnds', 'stillAffiliate'].includes(id))).toEqual([
      ['officerStatusEnds', '2027-10-01', 'Officer status ends', 'Oct 1, 2027'],
      ['stillAffiliate', '2028-01-01', 'Still an affiliate', 'For Rule 144 until Jan 1, 2028'],
    ]);
  });

  it('leaves out Form 4s for trades within 6 months after leaving, and says so', () => {
    const b = band({ 'plan.exercise.date': '2027-12-01', 'plan.exercise.shares': 1666, 'plan.sale.date': '2029-04-26' }, 'participant', termination('2027-10-01'));
    expect(b.chips.map((c) => c.id)).not.toContain('form4Exercise');
    expect(b.notes).toEqual([expect.objectContaining({ id: 'form4AfterLeaving', label: 'Not modeled: Form 4s after leaving' })]);
    // The sale is past the lookback, so there's no Form 144 either.
    expect(words(b).find(([id]) => id === 'noForm144')).toEqual(['noForm144', '2029-04-26', 'No Form 144', 'No longer an affiliate']);
  });
});

describe('the administrator band (Participant vs Admin screen 6)', () => {
  it('names the codes, the officer notice and the proxy rows', () => {
    const b = band({}, 'admin');
    expect(b.rows).toEqual(['forms', 'proxy', 'windows']);
    expect(words(b)).toEqual([
      ['form4Grant', '2026-01-15', 'File Form 4 · code A', 'Due Jan 20, 2026'],
      ['item402x', '2026-01-15', 'Item 402(x) check', 'No MNPI near the grant'],
      ['form4Exercise', '2028-03-02', 'File Form 4 · code M', 'Due Mar 6, 2028'],
      ['form4Sale', '2029-04-10', 'File Form 4 · code S', 'Due Apr 12, 2029'],
      ['form144', '2029-04-10', "Form 144 · officer's notice", 'Usually filed by the broker'],
    ]);
    expect(words(b, 'proxy')).toEqual([
      ['proxy2027', '2027-04-30', '2027 proxy', 'SCT option award $18,200'],
      ['proxy2028', '2028-04-29', '2028 proxy', 'Outstanding awards table'],
      ['proxy2029', '2029-04-30', '2029 proxy', 'Option exercises table'],
    ]);
  });

  it('marks where the pre-clearance request lands, or the blackout with pre-clearance off', () => {
    const blocked = (changes) => band(changes, 'admin').windows.find((w) => w.conflict);
    expect(blocked({})).toMatchObject({ caption: 'Pre-clearance request lands here', topic: 'preClearance' });
    expect(blocked({ 'settings.filings.preClearance': false })).toMatchObject({ caption: 'Sale lands in this blackout', topic: 'saleBlocked' });
  });

  it('reports a same-day sale under codes M and S', () => {
    expect(words(band({ 'plan.exercise.method': 'sameDaySale' }, 'admin'))[2]).toEqual([
      'form4ExerciseAndSale',
      '2028-03-02',
      'File Form 4 · code M and S',
      'Due Mar 6, 2028',
    ]);
  });

  it('names the holder as the filer when the company does not file', () => {
    expect(words(band({ 'settings.filings.companyFilesForm4': false }, 'admin'))[0]).toEqual(['form4Grant', '2026-01-15', 'Form 4 · grant', 'The holder files, due Jan 20, 2026']);
  });

  it('shows no proxy row or 402(x) check with proxy disclosures off', () => {
    const b = band({ 'settings.filings.proxy': false }, 'admin');
    expect(b.rows).toEqual(['forms', 'windows']);
    expect(b.chips.map((c) => c.id)).not.toContain('item402x');
  });

  it('never changes a number between views', () => {
    const dated = (view) => band({}, view).chips.filter((c) => c.row === 'forms' && c.id.startsWith('form')).map((c) => [c.id, c.date]);
    expect(dated('admin')).toEqual(dated('participant'));
  });
});

describe('Details for Filings chips and windows (sheet 24)', () => {
  const details = (selection, changes = {}, view = 'participant') => {
    const { state, results } = setup(changes);
    return detailsFor(selection, state, results, view, ['filings']);
  };

  it('explains the blackout the sale lands in', () => {
    const d = details('filings:window:2029-03-15');
    expect(d.heading).toBe('Why this sale is blocked');
    expect(d.body[0]).toContain('Your sale lands in the Mar 15 – Apr 25 blackout.');
    expect(d.rule).toBe("The company's trading window policy · window days set in Filings");
  });

  it('explains an open-window blackout', () => {
    expect(details('filings:window:2028-03-15').heading).toBe('Quarterly blackout');
  });

  it('names the Form 144 thresholds, and the next price that would need one', () => {
    expect(details('filings:form144').body[0]).toContain('exceed 5,000 shares or $50,000');
    const none = details('filings:noForm144', { 'plan.exercise.method': 'sameDaySale' });
    expect(none.body[0]).toContain('This sale is 2,000 shares for $50,000, so it exceeds neither limit. At $25.01 a share, it would.');
  });

  it('gives the proxy its grant-date fair value (sheet 24D)', () => {
    const d = details('filings:proxy2027', {}, 'admin');
    expect(d.heading).toBe('Summary Compensation Table');
    expect(d.body[0]).toContain('$18,200');
    expect(d.body[0]).toContain('$30,000');
    expect(details('filings:proxy2029', {}, 'admin').body[0]).toContain('2,000 options exercised');
  });

  it('says the 402(x) check leaves MNPI 8-Ks out (CLAUDE.md 7.5.5)', () => {
    const d = details('filings:item402x', {}, 'admin');
    expect(d.body).toContain('This grant is clear of the 10-Q and 10-K dates.');
    expect(d.notModeled).toContain('8-Ks with inside news');
  });
});
