import { describe, expect, it } from 'vitest';
import { compute } from '../../src/engine/compute.js';
import { applyChanges } from '../../src/state/changes.js';
import { defaults } from '../../src/state/defaults.js';
import { groups } from '../../src/fields/groups.js';
import { settings } from '../../src/fields/registry.js';
import { editDraft } from '../../src/components/SettingsEditor/draft.js';
import {
  groupBlocks,
  groupList,
  highlight,
  searchSettings,
  vestingSummary,
} from '../../src/components/SettingsEditor/editorModel.js';

const admin = applyChanges(defaults, { 'ui.view': 'admin' });
const ctx = (draft) => ({ draft, draftResults: compute(draft), view: draft.ui.view });
const labels = (block) => block.rows.map((r) => r.label);
const blockOf = (blocks, id) => blocks.find((b) => b.id === id);

describe('the group list (screen 1)', () => {
  it('names each group with its current values', () => {
    expect(groupList(ctx(defaults)).map((g) => [g.name, g.summary])).toEqual([
      ['Grant', '4,000 NSOs at $10.00'],
      ['Vesting', '4 yrs, 1-yr cliff, monthly'],
      ['Exercise and sale', '2,000 on Mar 2, 2028 · sell Apr 10, 2029'],
      ['Holder and company', 'Section 16 officer · affiliate · public'],
      ['Tax', '22% withheld · your bracket 32%'],
      ['Filings', 'Windows on · no 10b5-1 plan'],
      ['Accounting', 'US GAAP · $4.55 fair value'],
      ['What-if and plan terms', 'No events · 90-day window'],
    ]);
    expect(groupList(ctx(admin)).find((g) => g.id === 'tax').summary).toBe('22% withheld · 21% corporate');
  });

  it('marks Accounting view only for the participant (screen 5)', () => {
    expect(groupList(ctx(defaults)).filter((g) => g.viewOnly).map((g) => g.id)).toEqual(['acct']);
    expect(groupList(ctx(admin)).filter((g) => g.viewOnly)).toEqual([]);
  });

  it('counts changes from the defaults and input errors by group (screens 2 and 3)', () => {
    const draft = editDraft(defaults, { 'plan.exercise.shares': 2083, 'plan.sale.date': '2029-05-01', 'settings.tax.participant.bracket': 0.35 });
    const list = groupList(ctx(draft));
    expect(Object.fromEntries(list.map((g) => [g.id, g.changed]))).toMatchObject({ plan: 2, tax: 1, grant: 0 });
    const bad = groupList(ctx(editDraft(defaults, { 'plan.exercise.shares': 2100 })));
    expect(bad.find((g) => g.id === 'plan').errors).toBe(1);
    expect(groupList(ctx(editDraft(defaults, { events: [{ id: 'e1', type: 'termination', date: '2027-10-01', reason: 'withoutCause' }] }))).at(-1)).toMatchObject({
      changed: 1,
      summary: '1 event · 90-day window',
    });
  });

  it('reads an IFRS 2 grant as graded (screen 6)', () => {
    const draft = editDraft(admin, { 'settings.accounting.standard': 'ifrs2' });
    expect(groupList(ctx(draft)).find((g) => g.id === 'acct').summary).toBe('IFRS 2 · graded · $4.55 fair value');
  });
});

describe('a group in each view (groups sheets 1 to 8)', () => {
  it('shows every row of a group once, in the Administrator view', () => {
    for (const group of groups) {
      const paths = groupBlocks(group.id, ctx(admin)).flatMap((b) => b.rows.map((r) => r.path));
      expect(new Set(paths).size).toBe(paths.length);
    }
    const shown = groups.flatMap((g) => groupBlocks(g.id, ctx(admin)).flatMap((b) => b.rows.map((r) => r.path)));
    for (const entry of settings) {
      if (entry.when && !entry.when(admin)) continue;
      expect(shown, entry.path).toContain(entry.path);
    }
  });

  it('draws the grant with its derived expiration (groups sheet 1)', () => {
    const [block] = groupBlocks('grant', ctx(admin));
    expect(labels(block)).toEqual(['Vehicle', 'Grant date', 'Options granted', 'Exercise price', 'FMV at grant', 'Term', 'Expiration']);
    const expiration = block.rows.at(-1);
    expect(expiration).toMatchObject({ readOnly: 'derived', value: 'Jan 15, 2036', right: 'Calculated' });
    expect(block.rows[0].tags).toBe('every');
    expect(block.rows[2].tags).toEqual(['timeline', 'filings', 'accounting', 'whatIf']);
  });

  it('folds the rarely changed fields under More (groups sheets 2 and 6)', () => {
    const vest = groupBlocks('vest', ctx(admin));
    expect(blockOf(vest, 'more').rows.map((r) => r.path)).toEqual(['vesting.start', 'vesting.rounding']);
    const fil = groupBlocks('fil', ctx(admin));
    expect(fil.at(-1).kind).toBe('more');
  });

  it("puts the company's payroll under Set by the company for the participant, before the rates set by law (screen 5)", () => {
    const blocks = groupBlocks('tax', ctx(defaults));
    expect(blocks.map((b) => [b.kind, b.heading])).toEqual([
      ['section', 'Your estimates'],
      ['company', 'Set by the company'],
      ['section', 'Set by law'],
    ]);
    const company = blockOf(blocks, 'company');
    expect(company.action).toBe('editAsAdmin');
    expect(company.rows.every((r) => r.readOnly === 'company' && r.right === 'Set by the company')).toBe(true);
    expect(company.rows.map((r) => r.path)).toContain('settings.tax.underSSWageBase');
    const law = blocks.at(-1).rows[0];
    expect(law).toMatchObject({ readOnly: 'fixed', value: '22% · 37% · 6.2% · 1.45%' });
    expect(groupBlocks('tax', ctx(admin)).map((b) => b.heading)).toEqual(['Company payroll', "The holder's estimates", 'Set by law']);
  });

  it('reads the plan terms as From the plan for the participant (groups sheet 8)', () => {
    const blocks = groupBlocks('wi', ctx(defaults));
    expect(blocks[0].kind).toBe('events');
    const plan = blockOf(blocks, 'company');
    expect(plan.heading).toBe('From the plan');
    expect(plan.rows.map((r) => r.right)).toContain('From the plan');
    expect(plan.rows.at(-1)).toMatchObject({ path: 'fixed.rule144Lookback', value: '3 months', right: 'Fixed · Rule 144' });
  });

  it('shows locks with the choice kept underneath, and the corporate rate borrowed from Tax (screen 6)', () => {
    const draft = editDraft(admin, { 'settings.accounting.standard': 'ifrs2' });
    const rows = groupBlocks('acct', ctx(draft)).flatMap((b) => b.rows);
    const row = (path) => rows.find((r) => r.path === path);
    expect(row('settings.accounting.standard')).toMatchObject({ changed: true, right: 'Default: US GAAP', reset: { 'settings.accounting.standard': 'usgaap' } });
    expect(row('settings.accounting.attribution')).toMatchObject({
      readOnly: 'locked',
      right: 'Your choice, kept: Straight-line',
      lock: { text: 'Graded', reason: 'IFRS 2 treats each tranche as its own award' },
    });
    expect(row('settings.accounting.forfeitures').right).toBe('Your choice, kept: As they occur');
    expect(row('settings.accounting.forfeitureRate')).toMatchObject({ readOnly: null, right: 'Default' });
    expect(rows.at(-1)).toMatchObject({ path: 'settings.tax.corporateRate', right: 'Change in Tax →', home: 'tax' });
  });

  it('notes that Affiliate follows Section 16 (groups sheet 4)', () => {
    const rows = groupBlocks('holder', ctx(admin)).flatMap((b) => b.rows);
    expect(rows.find((r) => r.path === 'settings.filings.affiliate').right).toBe('Turned on by Section 16 officer');
  });

  it('shows only changed rows when asked', () => {
    const draft = editDraft(defaults, { 'plan.exercise.shares': 2083, 'plan.sale.date': '2029-05-01' });
    const blocks = groupBlocks('plan', { ...ctx(draft), onlyChanged: true });
    expect(blocks.flatMap((b) => b.rows.map((r) => [r.label, r.right]))).toEqual([
      ['Shares exercised', 'Default: 2,000'],
      ['Sale date', 'Default: Apr 10, 2029'],
    ]);
    expect(groupBlocks('grant', { ...ctx(draft), onlyChanged: true })).toEqual([]);
  });

  it('keeps a field that needs a fix in view', () => {
    const draft = editDraft(defaults, { 'plan.exercise.shares': 2100 });
    expect(groupBlocks('plan', ctx(draft)).flatMap((b) => b.rows.map((r) => r.path))).toContain('plan.exercise.shares');
  });
});

describe('the vesting summary (groups sheet 2)', () => {
  it('says what the schedule produces', () => {
    expect(vestingSummary(defaults, compute(defaults), 'participant')).toBe('1,000 vest on Jan 15, 2027, then 83 or 84 a month. Fully vested Jan 15, 2030.');
    const once = editDraft(defaults, { 'vesting.schedule': 'allAtOnce', 'plan.exercise.date': '2030-03-02', 'plan.sale.date': '2031-04-10' });
    expect(vestingSummary(once, compute(once), 'participant')).toBe('All 4,000 vest on Jan 15, 2030.');
    const quarterly = editDraft(defaults, { 'vesting.schedule': 'periodic', 'vesting.frequency': 'quarter' });
    expect(vestingSummary(quarterly, compute(quarterly), 'participant')).toBe('250 vest each quarter from Apr 15, 2026. Fully vested Jan 15, 2030.');
  });
});

describe('search (screen 7)', () => {
  it('finds a setting by its label or hint, read-only rows too, and glossary terms', () => {
    const found = searchSettings('Form 144', ctx(defaults));
    expect(found.heading).toBe('3 settings match "Form 144"');
    expect(found.groups.map((g) => [g.name, g.rows.map((r) => r.label)])).toEqual([
      ['Holder and company', ['Affiliate (Rule 144)']],
      ['Filings', ['Form 144 thresholds']],
      ['What-if and plan terms', ['Rule 144 lookback']],
    ]);
    expect(found.glossary.map((g) => g.term)).toEqual(['Form 144']);
    expect(groupList({ ...ctx(defaults), search: found }).map((g) => [g.id, g.matches, g.dimmed])).toEqual([
      ['grant', 0, true],
      ['vest', 0, true],
      ['plan', 0, true],
      ['holder', 1, false],
      ['tax', 0, true],
      ['fil', 1, false],
      ['acct', 0, true],
      ['wi', 1, false],
    ]);
  });

  it('says when nothing matches, and nothing for an empty search', () => {
    expect(searchSettings('zebra', ctx(defaults))).toMatchObject({ count: 0, heading: 'No settings match "zebra"', groups: [] });
    expect(searchSettings('  ', ctx(defaults))).toBeNull();
  });

  it('marks where the text matches', () => {
    expect(highlight('Adds Form 144 when you sell', 'form 144')).toEqual([
      { text: 'Adds ', match: false },
      { text: 'Form 144', match: true },
      { text: ' when you sell', match: false },
    ]);
  });
});
