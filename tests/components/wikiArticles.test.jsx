// Wiki articles (CLAUDE.md 7.12.4): five parts, the scenario part filled from
// the results in the view's voice, with the section 8 figures. Paragraphs are
// compared as a reader sees them, without the link markup.

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { detailsFor, glossarySelection } from '../../src/components/DetailsPanel/details.js';
import { ArticleDialog } from '../../src/components/Wiki/ArticleDialog.jsx';
import { articleFor, articleTerms, hasArticle } from '../../src/components/Wiki/article.js';
import { compute } from '../../src/engine/compute.js';
import { plainText } from '../../src/lib/links.js';
import { applyChanges } from '../../src/state/changes.js';
import { defaults } from '../../src/state/defaults.js';

const read = (term, changes = {}, view = 'participant') => {
  const state = applyChanges(defaults, changes);
  return articleFor(term, state, compute(state), view);
};
const part = (article, id) => article.sections.find((s) => s.id === id)?.paragraphs.map(plainText) ?? null;
const scenario = (...args) => part(read(...args), 'scenario').join(' ');

const TERMINATION = { events: [{ id: 'e1', type: 'termination', date: '2027-10-01', reason: 'withoutCause' }], 'plan.exercise.date': '2027-12-01', 'plan.exercise.shares': 1666 };
const NUMBERS = /\$[\d,.]+|\b[A-Z][a-z]{2} \d{1,2}, \d{4}\b|\b\d[\d,]*\b/g;

describe('the first batch of articles', () => {
  it('covers the five terms sourced from IRS and eCFR', () => {
    expect(articleTerms()).toEqual(['Spread', 'W-2 Box 12 code V', 'Section 16', 'Rule 144', '10b5-1 plan']);
    expect(hasArticle('Spread')).toBe(true);
    expect(hasArticle('Blackout')).toBe(false);
    expect(read('Blackout')).toBeNull();
  });

  it('has the five parts in order, each with a heading', () => {
    const a = read('Spread');
    expect(a.sections.map((s) => s.heading)).toEqual(['What it is', 'When it applies', 'In this scenario', 'What this tool simplifies']);
    expect(a).toMatchObject({ title: 'Spread', eyebrow: 'Article · Tax', lens: 'tax', checked: 'Sources checked Dec 10, 2026.' });
    expect(a.sources[0]).toEqual({ label: 'Treas. Reg. §1.83-7(a) and (b): taxation of nonqualified stock options', url: 'https://www.ecfr.gov/current/title-26/section-1.83-7' });
  });

  it('keeps a title of its own where the term reads badly as one', () => {
    expect(read('W-2 Box 12 code V').title).toBe('Form W-2 and code V');
    expect(read('10b5-1 plan').title).toBe('10b5-1 plans');
  });
});

describe('in this scenario (section 8 figures)', () => {
  it('Spread: $30,000 of 2028 wages, and a $50,000 basis', () => {
    expect(scenario('Spread')).toBe(
      'You exercise 2,000 options on Mar 2, 2028, with the stock at $25.00 and an exercise price of $10.00. The spread is $30,000: wages on your 2028 W-2. Your basis in the shares is $20,000 paid plus the $30,000 spread: $50,000.',
    );
  });

  it('Spread: a director\'s goes on Form 1099-NEC with nothing withheld', () => {
    expect(scenario('Spread', { 'holder.type': 'director' })).toContain('your $30,000 spread goes on a 2028 Form 1099-NEC, with nothing withheld');
  });

  it('W-2: the boxes and the withholding, furnished by Jan 31, 2029', () => {
    expect(scenario('W-2 Box 12 code V')).toBe(
      "Your 2028 W-2 adds $30,000 for the exercise on Mar 2, 2028: in boxes 1, 3 and 5, and in box 12 with code V. It's due to you by Jan 31, 2029. Box 2 adds the $6,600 of federal income tax withheld, box 4 the $1,860 of Social Security and box 6 the $435 of Medicare.",
    );
  });

  it('W-2: box 6 includes Additional Medicare, and box 3 nothing past the wage base', () => {
    expect(scenario('W-2 Box 12 code V', { 'settings.tax.additionalMedicare': true })).toContain('box 6 the $705 of Medicare');
    expect(scenario('W-2 Box 12 code V', { 'settings.tax.underSSWageBase': false })).toContain('Box 3 adds nothing');
  });

  it('W-2: the termination exercise on Dec 1, 2027 (section 8)', () => {
    expect(scenario('W-2 Box 12 code V', TERMINATION)).toContain('Your 2027 W-2 adds $24,990');
    expect(scenario('W-2 Box 12 code V', TERMINATION)).toContain('Box 2 adds the $5,498 of federal income tax withheld, box 4 the $1,549 of Social Security and box 6 the $362 of Medicare.');
  });

  it('Section 16: three Form 4s, Jan 20, 2026 to Apr 12, 2029', () => {
    expect(scenario('Section 16')).toBe(
      "You're set as a Section 16 insider, so 3 Form 4s are due, from Jan 20, 2026 to Apr 12, 2029. Your company prepares and files them for you, but the duty stays yours.",
    );
    expect(scenario('Section 16', { 'settings.filings.section16': false })).toMatch(/^You're not set as a Section 16 insider/);
  });

  it('Rule 144: the $64,000 sale needs a Form 144; exactly $50,000 doesn\'t', () => {
    expect(scenario('Rule 144')).toContain("At $64,000, it's over $50,000, so a Form 144 is filed.");
    expect(scenario('Rule 144', { 'plan.exercise.method': 'sameDaySale' })).toContain("At $50,000, it's within 5,000 shares and $50,000, so no Form 144 is needed.");
  });

  it('Rule 144: after leaving, status ends Jan 1, 2028, before the 2029 sale', () => {
    expect(scenario('Rule 144', TERMINATION)).toBe('Your affiliate status ends Jan 1, 2028, 3 months after your last day. Your Apr 10, 2029 sale comes after that, so Rule 144 no longer limits it.');
  });

  it('10b5-1: adopted Mar 1, 2029, cooling off through May 30, first sale May 31', () => {
    const text = scenario('10b5-1 plan', { 'settings.filings.tenb51.enabled': true, 'settings.filings.tenb51.adoptionDate': '2029-03-01' });
    expect(text).toContain('Cooling-off runs through May 30, 2029');
    expect(text).toContain('Your first sale can be May 31, 2029.');
    expect(text).toContain("The planned sale on Apr 10, 2029 is before that, so it can't rely on the plan.");
    expect(scenario('10b5-1 plan')).toMatch(/^You have no 10b5-1 plan set/);
  });

  it('says nothing about a plan with no exercise', () => {
    expect(scenario('Spread', { 'plan.exercise.enabled': false })).toMatch(/^No exercise is planned/);
    expect(scenario('Rule 144', { 'plan.exercise.enabled': false })).toMatch(/^No sale is planned/);
  });

  it('shows no number while an input needs a fix (section 4)', () => {
    for (const term of articleTerms()) {
      expect(scenario(term, { 'plan.exercise.shares': 9999 }), term).toBe('This scenario has a setting that needs a fix, so this part shows no numbers until it does.');
    }
  });

  it('uses the view\'s voice but the same numbers in both views', () => {
    for (const term of articleTerms()) {
      for (const changes of [{}, TERMINATION, { 'holder.type': 'director' }]) {
        const participant = scenario(term, changes, 'participant');
        const admin = scenario(term, changes, 'admin');
        expect(admin.match(NUMBERS), term).toEqual(participant.match(NUMBERS));
      }
    }
    expect(scenario('Spread', {}, 'admin')).toMatch(/^The employee exercises 2,000 options/);
  });
});

describe('reading an article', () => {
  it('starts from "Read the full article" in a glossary entry that has one', () => {
    const results = compute(defaults);
    expect(detailsFor(glossarySelection('Spread'), defaults, results, 'participant', ['tax']).article).toBe('Spread');
    expect(detailsFor(glossarySelection('Blackout'), defaults, results, 'participant', ['tax']).article).toBeNull();
  });

  const markup = renderToStaticMarkup(<ArticleDialog view="participant" article={read('Rule 144')} back={{ label: 'Back to Spread' }} onClose={() => {}} onTerm={() => {}} onBack={() => {}} />);

  it('opens each source in a new tab, and says so to a screen reader', () => {
    expect(markup).toContain('href="https://www.ecfr.gov/current/title-17/section-230.144" target="_blank" rel="noopener noreferrer"');
    expect(markup).toContain('<span class="sr-only"> (opens in a new tab)</span>');
  });

  it('draws its links, its back link and its checked date, with no markup showing', () => {
    expect(markup).toContain('<button type="button" class="term-link">affiliate</button>');
    expect(markup).toContain('>Back to Spread</button>');
    expect(markup).toContain('Sources checked Dec 10, 2026.');
    expect(markup).not.toMatch(/\[\[|\]\]/);
  });

  it('names the dialog by its title', () => {
    expect(markup).toMatch(/<dialog class="article-dialog" aria-labelledby="article-title"/);
    expect(markup).toContain('id="article-title" tabindex="-1">Rule 144</h2>');
  });
});
