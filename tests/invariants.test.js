// Invariants (CLAUDE.md section 8), run for every answer-key scenario.
// The arithmetic invariants run inside the pipeline (stage 8) and surface as
// modelError findings; this file checks none fire, plus the rules about
// findings and views that need the whole result.

import { describe, expect, it } from 'vitest';
import answerKey from './fixtures/answer-key.json';
import content from '../src/content/content.json';
import { defaults } from '../src/state/defaults.js';
import { applyChanges } from '../src/state/changes.js';
import { compute } from '../src/engine/compute.js';

const scenarioState = (s) => ({ ...applyChanges(defaults, s.changes), events: s.events });

// Where a finding's words live (CLAUDE.md section 4).
const contentFor = (f) => {
  switch (f.level) {
    case 'conflict':
    case 'warning':
      return content.banner.messages[f.id];
    case 'notice':
      return content.details.topics[f.id];
    case 'inputError':
      return content.scenarioTab.errors[f.id];
    case 'notModeled':
      return content.states.notModeledItems[f.id] ?? content.banner.messages[f.id];
    case 'modelError':
      return content.details.topics.modelError;
    default:
      return undefined;
  }
};

for (const scenario of [...answerKey.scenarios, ...answerKey.edgeCases]) {
  describe(`invariants: ${scenario.title}`, () => {
    const state = scenarioState(scenario);
    const results = compute(state);

    it('raises no model errors', () => {
      expect(results.findings.filter((f) => f.level === 'modelError')).toEqual([]);
    });

    it('gives every finding a cite and a content key that exists', () => {
      for (const f of results.findings) {
        expect(f.cite, f.id).toBeTruthy();
        if (f.level !== 'locked') expect(contentFor(f), `${f.level} ${f.id}`).toBeDefined();
      }
    });

    it('never changes a number with the view, lenses or focus', () => {
      const admin = compute({ ...state, ui: { view: 'admin', lenses: ['filings', 'accounting', 'whatIf'], focus: 'accounting', selection: 'sale' } });
      expect(admin).toEqual(results);
    });

    it('fixes are state changes that clear their finding', () => {
      for (const f of results.findings.filter((x) => x.fix && x.level !== 'inputError')) {
        const fixed = compute(applyChanges(state, f.fix.change));
        expect(fixed.findings.some((x) => x.id === f.id), f.id).toBe(false);
      }
    });
  });
}
