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
  it('covers the ten terms of the first batch', () => {
    expect(articleTerms()).toEqual(['Spread', 'W-2 Box 12 code V', 'Section 16', 'Form 4', 'Rule 144', 'Form 144', '10b5-1 plan', 'Blackout', 'Fair value', 'ASC 718']);
    expect(hasArticle('Spread')).toBe(true);
    expect(hasArticle('Cliff')).toBe(false);
    expect(read('Cliff')).toBeNull();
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
      "Your 2028 W-2 adds $30,000 for the exercise on Mar 2, 2028: in boxes 1, 3 and 5, and in box 12 with code V. It's due to you by Jan 31, 2029. Box 2 adds the $6,600 of federal income tax withheld, box 4 the $1,860 of Social Security and box 6 the $435 of Medicare. Withholding for 2028 uses rates projected from 2026.",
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

  it('Blackout: the Apr 10, 2029 sale in Mar 15 – Apr 25, open from Apr 26', () => {
    expect(scenario('Blackout')).toBe(
      "Your company's blackout runs from the 15th of each quarter's last month through the 25th of the next. Your Apr 10, 2029 sale falls in the Mar 15 – Apr 25 blackout. The first open day is Apr 26, 2029.",
    );
    expect(scenario('Blackout', { 'plan.sale.date': '2029-04-26' })).toContain("Your Apr 26, 2029 sale isn't blocked by a blackout.");
    expect(scenario('Blackout', { 'settings.filings.showWindows': false })).toMatch(/^Trading windows are turned off/);
  });

  it('Fair value: $4.55 an option over a 6.08-year term, $18,200 in all', () => {
    const text = scenario('Fair value');
    expect(text).toContain('each option is worth $4.55. Your 4,000 options cost the company $18,200.');
    expect(text).toContain('The expected term is 6.08 years: the average of 2.16 years to vest and the 10-year term.');
  });

  it('ASC 718: the $9,100 booked and the $4,389 excess to income tax expense', () => {
    expect(scenario('ASC 718')).toBe(
      'The 4,000 options cost $18,200, expensed from Jan 15, 2026 to Jan 15, 2030, straight-line, under US GAAP. At the Mar 2, 2028 exercise, the $30,000 deduction beats the $9,100 of expense booked for those options. The tax effect, $4,389, lowers income tax expense.',
    );
    expect(scenario('ASC 718', { 'settings.accounting.standard': 'ifrs2' })).toContain('graded, under IFRS 2');
    expect(scenario('ASC 718', { 'settings.accounting.standard': 'ifrs2' })).toContain('Under IFRS, the $4,389 tax effect goes to equity.');
    expect(scenario('ASC 718', { 'plan.exercise.fmv': 11 })).toContain('The $1,491 shortfall raises income tax expense.');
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

describe('Form 4 and Form 144 (section 8 figures)', () => {
  it('Form 4: three, due Jan 20, 2026, Mar 6, 2028 and Apr 12, 2029', () => {
    expect(part(read('Form 4'), 'scenario')).toEqual([
      "You're set as a Section 16 insider, so 3 Form 4s are due:",
      'The grant on Jan 15, 2026, due Jan 20, 2026.',
      'The exercise on Mar 2, 2028, due Mar 6, 2028.',
      'The sale on Apr 10, 2029, due Apr 12, 2029.',
    ]);
  });

  it('Form 4: after the blackout fix, the sale is due Apr 30, 2029', () => {
    expect(scenario('Form 4', { 'plan.sale.date': '2029-04-26' })).toContain('The sale on Apr 26, 2029, due Apr 30, 2029.');
  });

  it('Form 4: a same-day sale is one form, due Mar 6, 2028', () => {
    expect(scenario('Form 4', { 'plan.exercise.method': 'sameDaySale' }, 'admin')).toBe(
      'The holder is set as a Section 16 insider, so 2 Form 4s are due: The grant on Jan 15, 2026, due Jan 20, 2026. The exercise and same-day sale on Mar 2, 2028, on one Form 4, due Mar 6, 2028.',
    );
  });

  it('Form 4: a change in control is listed in date order, due Jun 3, 2027', () => {
    const cic = { events: [{ id: 'e1', type: 'changeInControl', date: '2027-06-01', treatment: 'assumed', dealPrice: 30 }] };
    expect(part(read('Form 4', cic), 'scenario')[2]).toBe('The options converted in the change in control on Jun 1, 2027, due Jun 3, 2027.');
  });

  it('Form 4: after a termination, one form, and the duty ends', () => {
    expect(scenario('Form 4', TERMINATION)).toBe(
      "You're set as a Section 16 insider, so one Form 4 is due: The grant on Jan 15, 2026, due Jan 20, 2026. Your Form 4 duty ends with your last day, Oct 1, 2027. A trade within six months after it can still need one, which the tool doesn't check.",
    );
    expect(scenario('Form 4', { 'settings.filings.section16': false })).toMatch(/^You're not set as a Section 16 insider/);
  });

  it('Form 144: required for the $64,000 sale', () => {
    expect(scenario('Form 144')).toBe('Your Apr 10, 2029 sale of 2,000 shares, for $64,000, is over $50,000, so a Form 144 is filed by Apr 10, 2029, when the sale order is placed.');
  });

  it('Form 144: not for exactly $50,000, and it says why', () => {
    expect(scenario('Form 144', { 'plan.exercise.method': 'sameDaySale' }, 'admin')).toBe(
      "The Mar 2, 2028 sale of 2,000 shares, for $50,000, is within 5,000 shares and $50,000, so no Form 144 is needed. Exactly $50,000 isn't over the threshold.",
    );
  });

  it('Form 144: not after affiliate status ends, with no sale, or for a non-affiliate', () => {
    expect(scenario('Form 144', TERMINATION)).toBe('Your affiliate status ends Jan 1, 2028. Your Apr 10, 2029 sale comes after that, so no Form 144 is needed.');
    expect(scenario('Form 144', { 'plan.sale.enabled': false })).toMatch(/^No sale is planned/);
    expect(scenario('Form 144', { 'settings.filings.affiliate': false }, 'admin')).toBe("The holder isn't set as an affiliate, so no Form 144 is needed.");
  });
});

describe('after a termination', () => {
  const LATE = { events: [{ id: 'e1', type: 'termination', date: '2028-03-20', reason: 'withoutCause' }], 'plan.exercise.date': '2028-04-01', 'plan.sale.date': '2028-04-20' };

  it('Section 16: one Form 4 reads "it", and the duty ends on the last day', () => {
    expect(scenario('Section 16', TERMINATION)).toBe(
      "You're set as a Section 16 insider, so one Form 4 is due, on Jan 20, 2026. Your company prepares and files it for you, but the duty stays yours. Your Form 4 duty ends with your last day, Oct 1, 2027, so later trades show no Form 4. Your Dec 1, 2027 exercise is within six months after that. Under Rule 16a-2(b), a trade after leaving is still covered when it's within six months of an opposite trade made before leaving. The tool doesn't check for one, so it shows a Not modeled note instead of a Form 4.",
    );
    expect(scenario('Section 16', { ...TERMINATION, 'settings.filings.companyFilesForm4': false }, 'admin')).toContain("The company doesn't file it here, so the insider files it.");
    expect(scenario('Section 16')).toContain('files them for you');
  });

  it('Section 16: an exercise and a sale both within six months name both dates', () => {
    expect(scenario('Section 16', LATE)).toContain('Your Apr 1, 2028 exercise and Apr 20, 2028 sale are within six months after that.');
    expect(scenario('Section 16', LATE)).toContain('Not modeled notes instead of Form 4s');
    // Past six months, only the end of the duty.
    expect(scenario('Section 16', { ...TERMINATION, 'plan.exercise.enabled': false })).toMatch(/so later trades show no Form 4\.$/);
  });

  it('Blackout: blackouts stop at the end of the one under way on the last day', () => {
    expect(scenario('Blackout', TERMINATION)).toContain(
      'A blackout was under way on your last day, Oct 1, 2027, so blackouts applied through its end, Oct 25, 2027. Your Apr 10, 2029 sale comes after that, so it isn\'t subject to them.',
    );
    const open = { ...TERMINATION, events: [{ id: 'e1', type: 'termination', date: '2027-11-01', reason: 'withoutCause' }] };
    expect(scenario('Blackout', open, 'admin')).toContain("Blackouts stop applying after the holder's last day, Nov 1, 2027, so the Apr 10, 2029 sale isn't subject to them.");
    // A sale inside a blackout under way on the last day is still in it.
    expect(scenario('Blackout', LATE)).toContain('Your Apr 20, 2028 sale falls in the Mar 15 – Apr 25 blackout.');
  });

  it('ASC 718: $7,773 booked, $7,580 kept, $193 reversed', () => {
    expect(scenario('ASC 718', TERMINATION)).toContain(
      'The termination on Oct 1, 2027 stops the expense. $7,773 had been booked; the 1,666 options you keep are worth $7,580 at the grant-date fair value, so the other $193 is reversed.',
    );
  });

  it('ASC 718: straight-line with a 5% estimate reverses nothing (7.6.13)', () => {
    expect(scenario('ASC 718', { ...TERMINATION, 'settings.accounting.forfeitures': 'estimate' }, 'admin')).toContain(
      'The $7,580 booked already equals the $7,580 value of the 1,666 options kept, so nothing is reversed.',
    );
  });
});

describe('reading an article', () => {
  it('starts from "Read the full article" in a glossary entry that has one', () => {
    const results = compute(defaults);
    expect(detailsFor(glossarySelection('Spread'), defaults, results, 'participant', ['tax']).article).toBe('Spread');
    expect(detailsFor(glossarySelection('Cliff'), defaults, results, 'participant', ['tax']).article).toBeNull();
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

describe('every article', () => {
  it('renders in both views with no markup showing and every source listed', () => {
    for (const view of ['participant', 'admin']) {
      for (const term of articleTerms()) {
        const article = read(term, {}, view);
        const page = renderToStaticMarkup(<ArticleDialog view={view} article={article} onClose={() => {}} onTerm={() => {}} onBack={() => {}} />);
        expect(page, term).not.toMatch(/\[\[|\]\]|\{\w+\}/);
        expect(page.slice(page.indexOf('article-sources')).match(/<li>/g)?.length, term).toBe(article.sources.length);
      }
    }
  });
});
