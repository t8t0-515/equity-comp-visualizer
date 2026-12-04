// Every answer-key figure the engine can produce is checked here against the
// fixture. Figures without a resolver yet stay pending (it.todo).

import { describe, expect, it } from 'vitest';
import answerKey from './fixtures/answer-key.json';
import { defaults } from '../src/state/defaults.js';
import { expirationDate, vestedOn, vestingSchedule } from '../src/engine/vesting.js';

// Resolvers by scenario id, then figure. Each takes the scenario and returns
// the engine's value. They move to compute(state) once the pipeline exists.
const resolvers = {
  default: {
    expiration: () => expirationDate(defaults.grant),
    cliffVest: () => {
      const { date, shares } = vestingSchedule(defaults).tranches[0];
      return { date, shares };
    },
    monthlyVestSizes: () =>
      [...new Set(vestingSchedule(defaults).tranches.slice(1).map((t) => t.shares))].sort((a, b) => a - b),
    vestedOnExerciseDate: () => {
      const date = defaults.plan.exercise.date;
      return { date, shares: vestedOn(vestingSchedule(defaults), date) };
    },
  },
};

describe('answer key fixture', () => {
  it('has unique scenario ids, each with a source and expected values', () => {
    const ids = answerKey.scenarios.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const s of answerKey.scenarios) {
      expect(s.source, s.id).toMatch(/CLAUDE\.md/);
      expect(Object.keys(s.expected).length, s.id).toBeGreaterThan(0);
      expect(Array.isArray(s.events), s.id).toBe(true);
    }
  });

  it('stores dates as YYYY-MM-DD strings', () => {
    const dates = JSON.stringify(answerKey).match(/"\d{4}-\d{2}-\d{2}"/g) ?? [];
    expect(dates.length).toBeGreaterThan(0);
  });
});

for (const scenario of answerKey.scenarios) {
  describe(`answer key: ${scenario.title}`, () => {
    for (const [figure, expected] of Object.entries(scenario.expected)) {
      const resolve = resolvers[scenario.id]?.[figure];
      if (resolve) it(figure, () => expect(resolve(scenario)).toEqual(expected));
      else it.todo(figure);
    }
  });
}

describe('answer key: edge cases (expected values still to be worked out)', () => {
  for (const edge of answerKey.edgeCases) {
    it.todo(edge.title);
  }
});
