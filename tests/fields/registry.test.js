// The field registry (CLAUDE.md section 4, "Tests (tests/fields/)").

import { describe, expect, it } from 'vitest';
import matrix from '../fixtures/dependency-matrix.json';
import { compute } from '../../src/engine/compute.js';
import { FIELD_LIMITS } from '../../src/engine/validation.js';
import { groupForLens, groups, SCENARIO_GROUPS } from '../../src/fields/groups.js';
import { LENSES } from '../../src/state/ui.js';
import {
  acceptsValue,
  CONTROLS,
  fieldAt,
  GROUPS,
  helpers,
  inPanel,
  isEditable,
  isShown,
  LENS_TAGS,
  PANELS,
  READ_ONLY_CONTROLS,
  registry,
  resolveLimit,
  settings,
} from '../../src/fields/registry.js';
import { lockRules } from '../../src/rules/lockRules.js';
import { applyChanges, getPath } from '../../src/state/changes.js';
import { defaults } from '../../src/state/defaults.js';
import { decodeHash, hashFor } from '../../src/state/urlSync.js';
import { hasKey, lookup } from '../../src/lib/text.js';

const pathExists = (path) => {
  const parts = path.split('.');
  const parent = getPath(defaults, parts.slice(0, -1).join('.')) ?? (parts.length === 1 ? defaults : undefined);
  return parent !== null && typeof parent === 'object' && parts.at(-1) in parent;
};

describe('every registry entry', () => {
  it('has one entry per path', () => {
    const paths = registry.map((f) => f.path);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it('points at a real state path and reads its default from defaults.js', () => {
    for (const f of settings) {
      expect(pathExists(f.path), f.path).toBe(true);
      expect(f.default, f.path).toEqual(getPath(defaults, f.path));
    }
  });

  it('has a known group, control, owner and panel, and a lock that exists', () => {
    const lockIds = lockRules.map((r) => r.id);
    for (const f of registry) {
      expect(GROUPS, f.path).toContain(f.group);
      expect(CONTROLS, f.path).toContain(f.control);
      expect(['both', 'admin'], f.path).toContain(f.owner);
      expect(PANELS, f.path).toContain(f.panel);
      if (f.lock !== null) expect(lockIds, f.path).toContain(f.lock);
    }
  });

  it('has a content key with a label, and a label for every option', () => {
    for (const f of registry) {
      expect(hasKey(f.key), f.key).toBe(true);
      // A label is one string, or one for each view.
      const label = lookup(`${f.key}.label`);
      const labels = typeof label === 'string' ? [label] : [label?.participant, label?.admin];
      for (const text of labels) expect(typeof text, f.key).toBe('string');
      if (f.optionFormat) expect(['percent'], f.path).toContain(f.optionFormat);
      else for (const option of f.options ?? []) expect(hasKey(`${f.key}.options.${option}`), `${f.key} ${option}`).toBe(true);
      if (f.nullable) expect(hasKey(f.nullable.key), f.nullable.key).toBe(true);
    }
  });

  it('defaults to one of its options, never a later one', () => {
    for (const f of registry.filter((e) => e.options)) {
      expect(acceptsValue(f, f.default), f.path).toBe(true);
      for (const value of f.later ?? []) expect(f.options, f.path).toContain(value);
    }
  });

  it('takes its limits from the engine, naming only helpers that exist', () => {
    for (const f of registry) {
      expect(f.limits, f.path).toBe(FIELD_LIMITS[f.path] ?? null);
      for (const limit of [f.limits?.min, f.limits?.max]) {
        if (typeof limit === 'string') expect(helpers, `${f.path} ${limit}`).toHaveProperty(limit);
      }
      if (f.nullable?.value) expect(helpers).toHaveProperty(f.nullable.value);
    }
  });

  it('has lens tags that match the dependency matrix (How It Works sheet 11)', () => {
    const tagsByPath = new Map(matrix.rows.flatMap((row) => row.paths.map((p) => [p, row.lenses])));
    for (const f of registry) {
      for (const tag of f.lenses) expect(LENS_TAGS, f.path).toContain(tag);
      expect(tagsByPath.has(f.path), `${f.path} is in the matrix`).toBe(true);
      expect([...f.lenses].sort(), f.path).toEqual([...tagsByPath.get(f.path)].sort());
    }
  });
});

describe('groups', () => {
  it('lists the eight groups in order, each with a name', () => {
    expect(groups.map((g) => g.id)).toEqual(GROUPS);
    for (const g of groups) expect(typeof lookup(`${g.key}.name`), g.id).toBe('string');
  });

  it('places every registry entry once, in its own group', () => {
    const placed = groups.flatMap((g) => g.sections.flatMap((s) => s.fields.map((path) => [path, g.id])));
    expect(placed.map(([p]) => p).sort()).toEqual(registry.map((f) => f.path).sort());
    for (const [path, group] of placed) expect(fieldAt(path).group, path).toBe(group);
  });

  it('names each section in content', () => {
    for (const g of groups) {
      for (const s of g.sections) if (s.id) expect(hasKey(`${g.key}.sections.${s.id}`), `${g.id}.${s.id}`).toBe(true);
    }
  });

  it('shows the first four on the Scenario tab', () => {
    expect(SCENARIO_GROUPS).toEqual(['grant', 'vest', 'plan', 'holder']);
  });

  it('gives each lens the group its side panel shows', () => {
    expect(LENSES.map((lens) => groupForLens(lens).id)).toEqual(['tax', 'fil', 'acct', 'wi']);
    for (const id of SCENARIO_GROUPS) expect(groups.find((g) => g.id === id).lens, id).toBeUndefined();
  });
});

describe('showing and editing', () => {
  const shown = (state) => registry.filter((f) => isShown(f, state)).map((f) => f.path);

  it('hides the cliff and rhythm fields for "All at once" (editor group 2)', () => {
    const allAtOnce = shown(applyChanges(defaults, { 'vesting.schedule': 'allAtOnce' }));
    expect(allAtOnce).not.toContain('vesting.cliffMonths');
    expect(allAtOnce).not.toContain('vesting.cliffPercent');
    expect(allAtOnce).not.toContain('vesting.frequency');
    const periodic = shown(applyChanges(defaults, { 'vesting.schedule': 'periodic' }));
    expect(periodic).toContain('vesting.frequency');
    expect(periodic).not.toContain('vesting.cliffMonths');
  });

  it('hides the sale with the exercise, and the sale fields when the sale is off', () => {
    expect(shown(applyChanges(defaults, { 'plan.exercise.enabled': false })).filter((p) => p.startsWith('plan.'))).toEqual(['plan.exercise.enabled']);
    expect(shown(applyChanges(defaults, { 'plan.sale.enabled': false })).filter((p) => p.startsWith('plan.sale'))).toEqual(['plan.sale.enabled']);
  });

  it("shows Shares sold only while the sale isn't every share exercised (CLAUDE.md 7.11.1)", () => {
    const sale = (changes) => shown(applyChanges(defaults, changes)).filter((p) => p.startsWith('plan.sale'));
    expect(sale({})).toEqual(['plan.sale.enabled', 'plan.sale.date', 'plan.sale.allExercised', 'plan.sale.price']);
    expect(sale({ 'plan.sale.allExercised': false })).toContain('plan.sale.shares');
    // A same-day sale sells every share on the exercise date at the FMV at
    // exercise: only the switch for selling is left (sheet 19C, open question 39).
    expect(sale({ 'plan.exercise.method': 'sameDaySale', 'plan.sale.allExercised': false })).toEqual(['plan.sale.enabled']);
  });

  it('makes vesting start, rounding, company payroll, company filing duties, accounting policy and plan terms read-only for participants (CLAUDE.md 7.11.4, sheets 6 and editor group 8)', () => {
    const readOnly = settings.filter((f) => !isEditable(f, 'participant')).map((f) => f.path);
    expect(readOnly).toEqual([
      'vesting.start',
      'vesting.rounding',
      'settings.tax.withholdingMethod',
      'settings.tax.over1M',
      'settings.tax.underSSWageBase',
      'settings.tax.additionalMedicare',
      'settings.tax.covered162m',
      'settings.tax.corporateRate',
      'company.fiscalYearEnd',
      'settings.filings.companyFilesForm4',
      'settings.filings.preClearance',
      'settings.filings.proxy',
      'settings.filings.windowCloseDay',
      'settings.filings.windowClosedThroughDay',
      'settings.accounting.standard',
      'settings.accounting.attribution',
      'settings.accounting.forfeitures',
      'settings.accounting.forfeitureRate',
      'settings.accounting.model',
      'settings.accounting.expectedTerm.method',
      'settings.accounting.volatility',
      'settings.accounting.riskFreeRate',
      'settings.accounting.dividendYield',
      'settings.whatIf.windows.voluntaryOrWithoutCause',
      'settings.whatIf.windows.deathOrDisability',
      'settings.whatIf.windows.forCause',
      'settings.whatIf.extendWindow',
      'settings.whatIf.acceleration.type',
      'settings.whatIf.acceleration.windowMonths',
    ]);
    expect(settings.every((f) => isEditable(f, 'admin'))).toBe(true);
  });

  it('keeps fixed and derived rows out of state, read-only in every view (CLAUDE.md section 4)', () => {
    const rows = registry.filter((f) => READ_ONLY_CONTROLS.includes(f.control));
    expect(rows.map((f) => f.path)).toEqual([
      'derived.expiration',
      'fixed.payrollRates',
      'fixed.form4Deadline',
      'fixed.form144Thresholds',
      'derived.fairValue',
      'fixed.rule144Lookback',
    ]);
    for (const f of rows) {
      expect(getPath(defaults, f.path.split('.')[0]), f.path).toBeUndefined();
      expect(isEditable(f, 'admin'), f.path).toBe(false);
      expect(typeof f.read, f.path).toBe('function');
      expect(hasKey(`${f.key}.value`) && hasKey(`${f.key}.source`), f.key).toBe(true);
    }
  });

  it("shows each view's own Tax settings in the side panel (How It Works sheet 5)", () => {
    const tax = registry.filter((f) => f.group === 'tax');
    const panel = (view) => tax.filter((f) => inPanel(f, view)).map((f) => f.path.split('.').at(-1));
    expect(panel('participant')).toEqual(['withholdingMethod', 'underSSWageBase', 'additionalMedicare', 'bracket', 'ltRate', 'stateRate', 'niit']);
    expect(panel('admin')).toEqual(['withholdingMethod', 'over1M', 'underSSWageBase', 'additionalMedicare', 'covered162m', 'corporateRate']);
  });

  it("shows each view's own Accounting settings in the side panel (How It Works sheet 6, screens 3 and 7)", () => {
    const acct = registry.filter((f) => f.group === 'acct');
    const panel = (view) => acct.filter((f) => inPanel(f, view)).map((f) => f.path.split('.').slice(2).join('.'));
    expect(panel('participant')).toEqual(['standard', 'model', 'plainLanguage']);
    expect(panel('admin')).toEqual(['standard', 'attribution', 'forfeitures', 'forfeitureRate', 'model', 'expectedTerm.method', 'volatility', 'riskFreeRate', 'dividendYield']);
  });

  it('names the IFRS 2 locks on attribution and forfeitures, and shows the rate only with an estimate', () => {
    expect(fieldAt('settings.accounting.attribution').lock).toBe('ifrs2Graded');
    expect(fieldAt('settings.accounting.forfeitures').lock).toBe('ifrs2Estimate');
    const rate = fieldAt('settings.accounting.forfeitureRate');
    expect(isShown(rate, defaults)).toBe(false);
    expect(isShown(rate, applyChanges(defaults, { 'settings.accounting.forfeitures': 'estimate' }))).toBe(true);
    // IFRS 2 forces an estimate without changing the reader's own choice.
    const ifrs = applyChanges(defaults, { 'settings.accounting.standard': 'ifrs2' });
    expect(ifrs.settings.accounting.forfeitures).toBe('asOccur');
    expect(isShown(rate, ifrs)).toBe(true);
  });

  it('shows the lattice model and a typed expected term as Next, never chosen', () => {
    expect(acceptsValue(fieldAt('settings.accounting.model'), 'lattice')).toBe(false);
    expect(acceptsValue(fieldAt('settings.accounting.expectedTerm.method'), 'typed')).toBe(false);
  });

  it('offers the rates from the rules file, with aggregate withholding as Next (open question 10)', () => {
    expect(fieldAt('settings.tax.participant.bracket').options).toEqual([0.1, 0.12, 0.22, 0.24, 0.32, 0.35, 0.37]);
    expect(fieldAt('settings.tax.participant.ltRate').options).toEqual([0, 0.15, 0.2]);
    expect(acceptsValue(fieldAt('settings.tax.withholdingMethod'), 'aggregate')).toBe(false);
    expect(acceptsValue(fieldAt('settings.tax.participant.bracket'), 0.3)).toBe(false);
    expect(acceptsValue(fieldAt('settings.tax.participant.stateRate'), null)).toBe(true);
  });

  it('resolves the limits that depend on the schedule', () => {
    const r = compute(defaults);
    expect(resolveLimit(fieldAt('plan.exercise.shares').limits.max, defaults, r)).toBe(2083);
    expect(resolveLimit(fieldAt('plan.sale.shares').limits.max, defaults, r)).toBe(2000);
    expect(resolveLimit(fieldAt('grant.options').limits.max, defaults, r)).toBe(10_000_000);
    expect(helpers.cliffPercentFromLength(defaults)).toBe(0.25);
  });

  it('accepts only real choices, and any typed value for typed fields', () => {
    expect(acceptsValue(fieldAt('company.type'), 'private')).toBe(false);
    expect(acceptsValue(fieldAt('vesting.frequency'), 'week')).toBe(false);
    expect(acceptsValue(fieldAt('grant.termYears'), '10')).toBe(false);
    expect(acceptsValue(fieldAt('plan.sale.enabled'), 'yes')).toBe(false);
    expect(acceptsValue(fieldAt('grant.options'), '4,0x0')).toBe(true);
    expect(acceptsValue(fieldAt('vesting.start'), null)).toBe(true);
  });
});

// A value other than the default for each field, to round-trip.
function otherValue(f) {
  if (f.control === 'toggle') return !f.default;
  if (f.options) return f.options.find((o) => o !== f.default && !(f.later ?? []).includes(o)) ?? f.default;
  if (f.control === 'date') return f.path === 'vesting.start' ? '2025-12-01' : '2027-03-15';
  if (f.control === 'percent') return 0.3;
  if (f.control === 'money') return 12.34;
  return 7;
}

describe('the URL', () => {
  it('round-trips every field', () => {
    for (const f of settings) {
      const state = applyChanges(defaults, { [f.path]: otherValue(f) });
      const { state: back, notice } = decodeHash(hashFor(state));
      expect(notice, f.path).toBeNull();
      expect(getPath(back, f.path), f.path).toEqual(getPath(state, f.path));
    }
  });
});
