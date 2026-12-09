// The Filings bottom panels: "Your filing calendar" (Participant vs Admin
// screen 2) and "Compliance checklist" (screen 6), checked against the
// section 8 figures.

import { describe, expect, it } from 'vitest';
import { bottomPanel } from '../../src/components/panels/BottomPanel.jsx';
import { compute } from '../../src/engine/compute.js';
import { applyChanges } from '../../src/state/changes.js';
import { defaults } from '../../src/state/defaults.js';

const panel = (view, changes = {}) => {
  const state = applyChanges(defaults, changes);
  return bottomPanel(state, compute(state), view, 'filings');
};
const lines = (p) => p.calendar.map((l) => [l.dateText, l.text + (l.tag ?? ''), l.alert]);

describe('Your filing calendar (screen 2)', () => {
  it('lists the default forms by date, with the Form 144 in a blackout', () => {
    const p = panel('participant');
    expect(p.title).toBe('Your filing calendar');
    expect(lines(p)).toEqual([
      ['Jan 20, 2026', 'Form 4 for the grant · usually filed by the company for you', false],
      ['Mar 6, 2028', 'Form 4 for the exercise', false],
      ['Apr 10, 2029', 'Form 144, no later than placing the sale order · in a blackout', true],
      ['Apr 12, 2029', 'Form 4 for the sale', false],
    ]);
  });

  it('moves the sale lines with the fix: Form 4 due Apr 30, 2029, no blackout', () => {
    const p = panel('participant', { 'plan.sale.date': '2029-04-26' });
    expect(lines(p).slice(2)).toEqual([
      ['Apr 26, 2029', 'Form 144, no later than placing the sale order', false],
      ['Apr 30, 2029', 'Form 4 for the sale', false],
    ]);
  });

  it('has no Form 144 for a same-day sale of exactly $50,000, and one Form 4 for both', () => {
    const p = panel('participant', { 'plan.exercise.method': 'sameDaySale' });
    expect(lines(p).map((l) => l[1])).toEqual(['Form 4 for the grant · usually filed by the company for you', 'Form 4 for the exercise and sale']);
    expect(p.calendar[1].dateText).toBe('Mar 6, 2028');
  });

  it('says there is nothing to file for a holder who is neither insider nor affiliate', () => {
    const p = panel('participant', { 'settings.filings.section16': false, 'settings.filings.affiliate': false, 'settings.filings.showWindows': false });
    expect(p.title).toBe('Nothing to file');
    expect(p.calendar).toEqual([]);
    expect(p.notes).toHaveLength(2);
  });
});

describe('Compliance checklist (screen 6)', () => {
  it('lists the company tasks by date for the default example', () => {
    expect(lines(panel('admin'))).toEqual([
      ['Jan 2026', 'Item 402(x) check: no 10-Q, 10-K or MNPI 8-K near the grant', false],
      ['Jan 20, 2026', 'File Form 4 for the grant', false],
      ['Apr 30, 2027', 'Proxy: report the $18,200 option award in the Summary Compensation Table', false],
      ['Mar 6, 2028', 'File Form 4 for the exercise', false],
      ['Apr 29, 2028', 'Proxy: list the options in the Outstanding Equity Awards table', false],
      ['Apr 2029', 'Review the pre-clearance request, then file Form 4 for the sale', true],
      ['Apr 10, 2029', "Confirm the broker has the officer's Rule 144 paperwork", false],
      ['Apr 30, 2029', 'Proxy: report the exercise in the Option Exercises and Stock Vested table', false],
    ]);
  });

  it('drops the proxy rows without a named executive officer, and the Form 4s when the holder files', () => {
    const p = panel('admin', { 'settings.filings.proxy': false, 'settings.filings.companyFilesForm4': false, 'settings.filings.preClearance': false });
    expect(lines(p)).toEqual([['Apr 10, 2029', "Confirm the broker has the officer's Rule 144 paperwork", false]]);
  });

  it('files the sale Form 4 with a due date when pre-clearance is off', () => {
    const p = panel('admin', { 'settings.filings.preClearance': false, 'settings.filings.proxy': false });
    expect(lines(p).at(-1)).toEqual(['Apr 12, 2029', 'File Form 4 for the sale', false]);
  });

  it('shows the same dates in both views (the view never changes a number)', () => {
    const due = (p) => p.calendar.filter((l) => l.id.startsWith('form4')).map((l) => l.date);
    expect(due(panel('participant'))).toEqual(['2026-01-20', '2028-03-06', '2029-04-12']);
    expect(due(panel('admin'))).toEqual(['2026-01-20', '2028-03-06']);
  });
});
