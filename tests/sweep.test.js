// Scenario sweep: runs the engine on a few thousand generated scenarios and
// checks what CLAUDE.md says must always hold (sections 4, 7.1.3, 7.2.5, 8).
// Scenarios come from tests/sweep.generator.js (seeded, no Math.random); the
// checks are in tests/sweep.checks.js.
//
// Failures the sweep found are listed in knownFailures with the smallest
// scenario that shows each one and a pointer to docs/reviews/scenario-sweep.md,
// so CI stays green. A check that fails and isn't listed fails the test. A
// listed failure that stops failing fails the test too: remove its entry.

import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { generateScenarios, gridScenarios, scenarioState } from './sweep.generator.js';
import { runChecks } from './sweep.checks.js';
import { compute } from '../src/engine/compute.js';
import { hashFor } from '../src/state/urlSync.js';

const REPORT = 'docs/reviews/scenario-sweep.md';
const SITE = 'https://t8t0-515.github.io/equity-comp-visualizer/';

const T1 = { id: 'e1', type: 'termination', date: '2028-02-01', reason: 'withoutCause' };

// Each entry: the check names that fail, the smallest scenario (changes from
// the defaults and events) and the report section that explains it.
export const knownFailures = [
  {
    id: 'SW-1',
    checks: ['dueOnBusinessDay', 'modelError:dueOnBusinessDay'],
    scenario: { changes: { 'plan.sale.date': '2028-04-01' }, events: [] },
  },
  {
    id: 'SW-2',
    checks: ['invariant:floorOnVestDate'],
    scenario: { changes: { 'vesting.start': '2025-01-15' }, events: [] },
  },
  {
    id: 'SW-3',
    checks: ['invariant:deferredTaxZeroAfterFullExercise'],
    scenario: {
      changes: {
        'grant.options': 4001,
        'grant.termYears': 7,
        'vesting.lengthMonths': 11,
        'vesting.cliffMonths': 1,
        'plan.exercise.shares': 4001,
        'settings.tax.corporateRate': 0.4,
      },
      events: [],
    },
  },
  {
    id: 'SW-4',
    checks: ['modelError:deferredTaxEndsAtZero'],
    scenario: { changes: { 'plan.exercise.method': 'sellToCover' }, events: [T1] },
  },
];

const knownChecks = new Map(knownFailures.flatMap((k) => k.checks.map((c) => [c, k.id])));

const RANDOM_COUNT = 2600;
const CHUNK = 400;
const scenarios = [...generateScenarios(RANDOM_COUNT), ...gridScenarios()];

const tally = { scenarios: 0, checks: 0, statuses: {}, unexpected: [] };

describe('scenario sweep', () => {
  for (let from = 0; from < scenarios.length; from += CHUNK) {
    it(`runs scenarios ${from + 1} to ${Math.min(from + CHUNK, scenarios.length)}`, { timeout: 60_000 }, () => {
      for (const scenario of scenarios.slice(from, from + CHUNK)) {
        const { status, failures, ran } = runChecks(scenario);
        tally.scenarios += 1;
        tally.checks += ran;
        tally.statuses[status] = (tally.statuses[status] ?? 0) + 1;
        for (const f of failures) {
          if (!knownChecks.has(f.check) && tally.unexpected.length < 10) tally.unexpected.push({ scenario: scenario.id, check: f.check, detail: f.detail, changes: scenario.changes, events: scenario.events });
        }
      }
    });
  }

  it('finds no failure that is not a known failure', () => {
    expect(tally.unexpected).toEqual([]);
  });

  it('covers enough scenarios, mostly ones the engine can compute', () => {
    expect(tally.scenarios).toBe(scenarios.length);
    expect(tally.statuses.threw ?? 0).toBe(0);
    expect(tally.statuses.ok / tally.scenarios).toBeGreaterThan(0.7);
    expect(tally.scenarios).toBeGreaterThanOrEqual(3000);
  });

  it('draws on every method, holder type, standard, attribution and event type', () => {
    const seen = new Set();
    for (const s of scenarios) {
      const c = s.changes;
      seen.add(`method:${c['plan.exercise.method']}`);
      seen.add(`holder:${c['holder.type']}`);
      seen.add(`standard:${c['settings.accounting.standard']}`);
      seen.add(`attribution:${c['settings.accounting.attribution']}`);
      seen.add(`forfeitures:${c['settings.accounting.forfeitures']}`);
      seen.add(`view:${c['ui.view']}`);
      seen.add(`schedule:${c['vesting.schedule']}`);
      seen.add(`frequency:${c['vesting.frequency']}`);
      for (const e of s.events) seen.add(`event:${e.type}`);
    }
    for (const want of [
      'method:cash', 'method:sellToCover', 'method:sameDaySale', 'method:netExercise',
      'holder:employee', 'holder:director', 'holder:consultant',
      'standard:usgaap', 'standard:ifrs2', 'attribution:straight', 'attribution:graded',
      'forfeitures:asOccur', 'forfeitures:estimate', 'view:participant', 'view:admin',
      'schedule:cliffThenPeriodic', 'schedule:periodic', 'schedule:allAtOnce',
      'frequency:month', 'frequency:quarter', 'frequency:year', 'event:termination', 'event:changeInControl',
    ]) {
      expect(seen.has(want), want).toBe(true);
    }
  });

  describe.each(knownFailures)('known failure $id', (known) => {
    const state = scenarioState(known.scenario);

    it('still fails every check it lists (remove the entry when it passes)', () => {
      const { failures } = runChecks(known.scenario);
      for (const check of known.checks) {
        expect(
          failures.some((f) => f.check === check),
          `${known.id}: "${check}" now passes on its smallest scenario. Fix confirmed? Remove ${known.id} from knownFailures and from ${REPORT}.`,
        ).toBe(true);
      }
    });

    it('is written up in the report with its share link', () => {
      const report = fs.readFileSync(REPORT, 'utf8');
      expect(report).toContain(known.id);
      expect(report).toContain(`${SITE}${hashFor(state)}`);
    });

    it('is a scenario compute() can run', () => {
      expect(() => compute(state)).not.toThrow();
    });
  });
});
