// Spine markers in Details (CLAUDE.md 7.8.12): each marker explains itself
// with its facts and the plan terms, then lists the open bands' chips on
// its date. Selecting one doesn't move focus.

import { describe, expect, it } from 'vitest';
import { detailsFor as linkedDetailsFor, spineSelection } from '../../src/components/DetailsPanel/details.js';
import { compute } from '../../src/engine/compute.js';
import { applyChanges } from '../../src/state/changes.js';
import { defaults } from '../../src/state/defaults.js';
import { select } from '../../src/state/ui.js';
import { readable } from './readable.js';

// Wording checks read the text without its glossary link markup.
const detailsFor = (...args) => readable(linkedDetailsFor(...args));

const details = (id, lenses = ['tax'], view = 'participant', changes = {}) => {
  const state = applyChanges(defaults, changes);
  return detailsFor(spineSelection(id), state, compute(state), view, lenses);
};

describe('spine markers (7.8.12)', () => {
  it('explains the grant with its facts and the plan terms', () => {
    const d = details('grant');
    expect(d.heading).toBe('The grant');
    expect(d.eyebrow).toBe('Timeline · Jan 15, 2026');
    expect(d.body).toEqual(['4,000 options at $10.00 each, granted Jan 15, 2026. They vest over time and can be exercised until Jan 15, 2036.']);
    expect(d.rule).toBe('Plan terms in the grant agreement');
  });

  it('explains the cliff with the section 8 figures', () => {
    expect(details('cliff').body[0]).toBe(
      'Nothing vests in the first 12 months. On Jan 15, 2027, 1,000 options vest at once, and the rest vest on schedule through Jan 15, 2030.',
    );
  });

  it('explains the exercise, the sale, full vesting and the expiration', () => {
    expect(details('exercise').body[0]).toBe('2,000 options exercised on Mar 2, 2028 at $10.00 each, with the stock at $25.00.');
    expect(details('sale').body[0]).toBe('2,000 shares sold on Apr 10, 2029 at $32.00 each.');
    expect(details('fullyVested').eyebrow).toBe('Timeline · Jan 15, 2030');
    expect(details('expires').body[0]).toBe("The options can't be exercised after Jan 15, 2036, 10 years after the grant. Any left unexercised lapse.");
  });

  it('names a same-day sale on the exercise marker', () => {
    expect(details('exercise', [], 'participant', { 'plan.exercise.method': 'sameDaySale' }).heading).toBe('The exercise and same-day sale');
  });

  it('lists the open bands’ chips on the marker’s date', () => {
    const labels = (d) => d.onThisDate.map((s) => [s.lens, s.label]);
    expect(labels(details('sale', ['filings']))).toEqual([
      ['filings', 'Form 4 · sale'],
      ['filings', 'Form 144'],
    ]);
    expect(details('sale', []).onThisDate).toEqual([]);
    expect(details('sale', ['tax', 'filings']).onThisDate.map((s) => s.lens)).toContain('tax');
  });

  it('has no topic for a marker that isn’t on the spine', () => {
    expect(details('sale', ['tax'], 'participant', { 'plan.sale.enabled': false })).toBeNull();
    expect(details('vesting')).toBeNull();
  });

  it('doesn’t move focus when selected (7.8.6)', () => {
    const state = applyChanges(defaults, { 'ui.lenses': ['tax', 'filings'], 'ui.focus': 'filings' });
    expect(select(state, spineSelection('grant')).ui.focus).toBe('filings');
  });
});
