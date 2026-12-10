// A wiki article (CLAUDE.md 7.12.4 and 7.12.5): a longer page on a glossary
// term, in five parts. Its reference text is neutral; "In this scenario" uses
// the view's voice, and every number in it comes from the results, never
// typed. Pure: the term, the scenario and its results in, words out.
//
// Each article's scenario part is a set of keyed paragraphs in content.json.
// SCENARIOS picks which paragraphs apply, in order, and the raw values they
// name. With an input or model error, the part shows no numbers (section 4).

import { forView, lookup } from '../../lib/text.js';
import { accountingValues } from '../DetailsPanel/accountingValues.js';
import { exhibitFor } from './exhibits.js';
import { exerciseValues } from './values.js';

export const ARTICLE_SECTIONS = ['what', 'when', 'scenario', 'simplifies'];

const articles = () => lookup('wiki.articles');

/** True when a glossary term has a full article. */
export const hasArticle = (term) => Object.hasOwn(articles(), term);

/** The terms with an article, in content.json order. */
export const articleTerms = () => Object.keys(articles());

// A paragraph shared by every article: a full content key, not one of its own.
const SHARED = 'wiki.';

const isEmployee = (state) => state.holder.type === 'employee';

// What each article's scenario part says: { keys, values }, or null for none.
const SCENARIOS = {
  Spread: (state, results) => {
    const values = exerciseValues(state, results);
    if (!values) return { keys: ['noExercise'], values: {} };
    if (values.notModeled) return { keys: [`${SHARED}exerciseNotModeled`], values: {} };
    return { keys: [isEmployee(state) ? 'employee' : 'nonEmployee', 'basis'], values };
  },

  'W-2 Box 12 code V': (state, results) => {
    const values = exerciseValues(state, results);
    if (!values) return { keys: ['noExercise'], values: {} };
    if (values.notModeled) return { keys: [`${SHARED}exerciseNotModeled`], values: {} };
    if (!isEmployee(state)) return { keys: ['nonEmployee'], values };
    const keys = [state.settings.tax.underSSWageBase ? 'employee' : 'employeeOverBase', 'withheld'];
    if (values.fromYear) keys.push(`${SHARED}projected`);
    return { keys, values };
  },

  'Section 16': (state, results) => {
    if (!state.settings.filings.section16) return { keys: ['notInsider'], values: {} };
    const form4s = (results.filings?.items ?? []).filter((item) => item.form === 'form4' && item.due);
    if (form4s.length === 0) return { keys: ['notInsider'], values: {} };
    const companyFiles = state.settings.filings.companyFilesForm4;
    const keys = ['insider', companyFiles ? 'companyFiles' : 'holderFiles'];
    const values = { count: form4s.length, firstDue: form4s[0].due, lastDue: form4s.at(-1).due };
    // Form 4 duties end on the last day; a trade within 6 months after it is
    // flagged Not modeled (7.5.8).
    const lastDay = results.filings?.officerStatusEnds;
    if (lastDay) {
      keys.push('officerEnded');
      values.lastDay = lastDay;
      const after = Object.fromEntries((results.filings.afterLeaving ?? []).map((trade) => [trade.item, trade.date]));
      if (after.exercise && after.sale) keys.push('bothAfterLeaving');
      else if (after.exercise || after.sale) keys.push(after.exercise ? 'exerciseAfterLeaving' : 'saleAfterLeaving');
      Object.assign(values, { exerciseDate: after.exercise, saleDate: after.sale });
    }
    return { keys, values };
  },

  'Rule 144': (state, results) => {
    if (!state.settings.filings.affiliate) return { keys: ['notAffiliate'], values: {} };
    const f = results.filings?.form144;
    const sale = results.tx?.sale;
    const keys = [];
    const values = {};
    const lookbackEnds = results.filings?.affiliateUntil ?? null;
    if (!f || !sale) keys.push('noSale');
    else if (f.status === 'notAffiliate') {
      // Affiliate status ended before the sale (7.2.10).
      return { keys: ['endedBeforeSale'], values: { saleDate: sale.date, lookbackEnds } };
    } else {
      keys.push(f.status === 'required' ? 'required' : 'notRequired');
      Object.assign(values, {
        saleDate: sale.date,
        shares: sale.shares,
        saleValue: f.saleValue ?? sale.value,
        form144Shares: f.thresholds.shares,
        form144Dollars: f.thresholds.dollars,
      });
    }
    if (lookbackEnds) {
      keys.push('afterLeaving');
      values.lookbackEnds = lookbackEnds;
    }
    return { keys, values };
  },

  'Form 4': (state, results) => {
    const form4s = state.settings.filings.section16 ? (results.filings?.items ?? []).filter((item) => item.form === 'form4' && item.due) : [];
    if (form4s.length === 0) return { keys: ['notInsider'], values: {} };
    // One paragraph per Form 4, each with its own values.
    const lines = [...form4s]
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((item) => ({ part: item.id, values: { date: item.date, due: item.due } }));
    const keys = [{ part: 'insider', values: { count: form4s.length } }, ...lines];
    const lastDay = results.filings.officerStatusEnds;
    if (lastDay) keys.push({ part: 'afterLeaving', values: { lastDay } });
    return { keys, values: {} };
  },

  'Form 144': (state, results) => {
    if (!state.settings.filings.affiliate) return { keys: ['notAffiliate'], values: {} };
    const f = results.filings?.form144;
    if (!f) return { keys: ['noSale'], values: {} };
    const values = {
      saleDate: f.date,
      shares: f.shares,
      saleValue: f.saleValue,
      form144Shares: f.thresholds.shares,
      form144Dollars: f.thresholds.dollars,
      due: results.filings.items.find((item) => item.id === 'form144')?.due,
      lookbackEnds: results.filings.affiliateUntil,
    };
    if (f.status === 'notAffiliate') return { keys: ['endedBeforeSale'], values };
    if (f.status === 'required') return { keys: ['required'], values };
    // Exactly the dollar threshold isn't over it (7.2.11).
    return { keys: f.saleValue === f.thresholds.dollars ? ['belowThreshold', 'exactly'] : ['belowThreshold'], values };
  },

  '10b5-1 plan': (state, results) => {
    const plan = state.settings.filings.tenb51;
    if (!plan.enabled) return { keys: ['noPlan'], values: {} };
    const c = results.filings?.coolingOff;
    if (!plan.adoptionDate || !c) return { keys: ['noDate'], values: {} };
    const keys = ['coolingOff'];
    const values = {
      adoptionDate: c.adoptionDate,
      coolingOffEnds: c.through,
      report: c.report.kind,
      reportFiled: c.report.filed,
      firstSaleDate: c.firstSaleDate,
    };
    const sale = results.tx?.sale;
    if (sale && sale.date < c.firstSaleDate) {
      keys.push('saleTooEarly');
      values.saleDate = sale.date;
    }
    return { keys, values };
  },
};

Object.assign(SCENARIOS, {
  Blackout: (state, results) => {
    const f = state.settings.filings;
    if (!f.showWindows) return { keys: ['windowsOff'], values: {} };
    const keys = ['window'];
    const values = { closeDay: f.windowCloseDay, reopenDay: f.windowClosedThroughDay };
    const sale = results.tx?.sale;
    const blocked = results.findings.find((finding) => finding.id === 'saleInBlackout');
    if (blocked) {
      keys.push('saleInBlackout');
      const v = blocked.values;
      Object.assign(values, { saleDate: v.saleDate, blackoutStart: v.blackoutStart, blackoutEnd: v.blackoutEnd, firstOpenDate: v.reopen });
    } else if (sale) {
      // After leaving, blackouts stop once any blackout under way ends (7.5.3).
      const until = results.filings?.blackoutsEnd;
      const lastDay = results.filings?.officerStatusEnds;
      values.saleDate = sale.date;
      if (until && sale.date > until) {
        keys.push(until === lastDay ? 'saleAfterLeaving' : 'saleAfterLeavingInProgress');
        Object.assign(values, { lastDay, blackoutsEnd: until });
      } else keys.push('saleOpen');
    }
    return { keys, values };
  },

  'Fair value': (state, results) => {
    if (results.accounting?.status !== 'ok' || results.accounting.fairValue?.status !== 'ok') return { keys: ['notModeled'], values: {} };
    return { keys: ['value', 'term'], values: accountingValues(state, results, null) };
  },

  'ASC 718': (state, results, view) => {
    const a = results.accounting;
    if (a?.status !== 'ok' || a.fairValue?.status !== 'ok') return { keys: ['notModeled'], values: {} };
    const { t } = forView(view);
    const keys = ['cost'];
    const values = {
      options: state.grant.options,
      totalExpense: a.fairValue.total,
      grantDate: state.grant.date,
      lastVestDate: a.serviceEnds,
      attribution: t(`fields.attribution.options.${a.attribution}`).toLowerCase(),
      standard: t(`fields.accountingStandard.options.${a.standard}`),
    };
    // A termination stops the expense and reverses the cost of what never
    // vests (7.6.7, 7.6.12).
    const r = a.reversal;
    if (r) {
      keys.push(r.reversal > 0 ? 'reversal' : 'noReversal');
      Object.assign(values, { lastDay: r.date, bookedToDate: r.booked, vestedValue: r.vestedValue, reversal: r.reversal, keptShares: results.outcome.kept });
    }
    const ex = a.exercise;
    const tax = results.tax;
    if (ex && tax?.status === 'ok' && tax.exercise) {
      const excess = ex.kind === 'excess';
      keys.push(`${excess ? 'excess' : 'shortfall'}${ex.excessTo === 'equity' ? 'Equity' : 'Income'}`);
      Object.assign(values, {
        exerciseDate: ex.date,
        deduction: tax.exercise.spread,
        bookExpense: Math.round(ex.bookExpense),
        excessTaxBenefit: Math.abs(ex.excessTaxBenefit),
        shortfall: Math.abs(ex.excessTaxBenefit),
      });
    }
    return { keys, values };
  },
});

// The scenario part's paragraphs, or the note that numbers aren't shown.
function scenarioParagraphs(term, state, results, view) {
  const { t, tfUsing } = forView(view);
  if (results.status !== 'ok') return [t('wiki.notShown')];
  const picked = SCENARIOS[term]?.(state, results, view);
  if (!picked) return [];
  // A key is a name, or { part, values } for a paragraph with values of its own.
  return picked.keys.map((entry) => {
    const { part: key, values } = typeof entry === 'string' ? { part: entry, values: picked.values } : entry;
    return tfUsing(key.startsWith(SHARED) ? key : `wiki.articles.${term}.scenario.${key}`, values);
  });
}

/**
 * The article on a glossary term, or null when it has none. Returns
 * { term, lens, eyebrow, title, sections: [{ id, heading, paragraphs }],
 * sources: [{ label, url }], checked }. Paragraphs keep their link markup.
 */
export function articleFor(term, state, results, view) {
  if (!hasArticle(term)) return null;
  const { t, tf } = forView(view);
  const article = articles()[term];
  const lens = lookup('glossary.terms')[term].lens;
  const paragraphs = {
    what: article.what,
    when: article.when,
    scenario: scenarioParagraphs(term, state, results, view),
    simplifies: article.simplifies,
  };
  return {
    term,
    lens,
    eyebrow: t('wiki.eyebrow', { lens: t(`editor.lensNames.${lens}`) }),
    title: article.title ?? term,
    sections: ARTICLE_SECTIONS.map((id) => ({ id, heading: t(`wiki.sections.${id}`), paragraphs: paragraphs[id] })).filter((s) => s.paragraphs.length > 0),
    sources: article.sources.map((s) => ({ label: s.label, url: s.url ?? null })),
    checked: tf('wiki.checked', { date: article.checked }),
    exhibit: exhibitFor(term, state, results, view),
  };
}
