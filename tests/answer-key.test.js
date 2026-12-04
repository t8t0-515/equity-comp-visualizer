// The answer key's shape is checked now. Each expected figure is listed as a
// pending test until the engine exists (milestone 1), when these become real.

import { describe, expect, it } from 'vitest';
import answerKey from './fixtures/answer-key.json';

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
    for (const figure of Object.keys(scenario.expected)) {
      it.todo(`${figure} (engine arrives in milestone 1)`);
    }
  });
}

describe('answer key: edge cases (expected values still to be worked out)', () => {
  for (const edge of answerKey.edgeCases) {
    it.todo(edge.title);
  }
});
