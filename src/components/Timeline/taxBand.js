// The Tax band (How It Works sheets 7, 12 and 22): every tax moment pinned to
// its date, from the participant's side ("Your taxes") or the company's
// ("Company duties"). Pure: the scenario and its results in, chips out. The
// view decides which chips and words; it never changes a number.
//
// A chip is { id, date, dateText, title, sub, kind, topic, cite }. kind is
// 'event' (filled, the lens color), 'info' (dashed: nothing happens here) or
// 'notModeled' (hatched, CLAUDE.md 7.8.4). topic is the Details topic the chip
// opens, or null when Details explains the chip from its own words and cite.

import { yearOf, rulesForYear } from '../../engine/reference.js';
import { date as formatDate } from '../../lib/format.js';
import { monthsAndDays } from '../../lib/dates.js';
import { forView, hasKey } from '../../lib/text.js';

const EMPLOYEE = 'employee';

// Rules each chip rests on. Form deadlines come from the year file's sources.
const CITES = {
  noTax: 'IRC §83(e)(3); Treas. Reg. §1.83-7',
  employerFica: 'IRC §§3111(a) and 3111(b)',
  deduction: 'IRC §83(h)',
  section162m: 'IRC §83(h); IRC §162(m)',
  noCompanyTaxAtSale: 'IRC §6045',
};

/** A selection id for a chip of a lens: 'tax:income'. */
export const chipSelection = (lens, id) => `${lens}:${id}`;

/**
 * How long the shares were held, in words: "1 yr 1 mo". Rounded to the
 * nearest month, a remainder of 15 days or more rounding up; under half a
 * month it reads in days (CLAUDE.md 7.8.11).
 */
export function heldFor(from, to, view = 'participant') {
  const { tf } = forView(view);
  const { months: whole, days } = monthsAndDays(from, to);
  const months = whole + (days >= 15 ? 1 : 0);
  if (months === 0) return tf('timeline.holding.days', { count: days });
  const parts = [];
  if (months >= 12) parts.push(tf('timeline.holding.years', { count: Math.floor(months / 12) }));
  if (months % 12) parts.push(tf('timeline.holding.months', { count: months % 12 }));
  return parts.join(' ');
}

function chip(view, id, { date, key, values = {}, kind = 'event', topic = null, cite }) {
  const { tf } = forView(view);
  return {
    id,
    date,
    dateText: formatDate(date),
    title: tf(`${key}.title`, values),
    sub: tf(`${key}.sub`, values),
    kind,
    topic,
    cite,
  };
}

const formCite = (date, rule) => rulesForYear(yearOf(date)).sources[rule];

// The chips that say nothing is taxed yet: at the grant and the first vest
// for the participant, one for the company (sheet 7).
function noTaxChips(state, results, view) {
  const grantDate = state.grant.date;
  if (view === 'admin') {
    return [chip(view, 'nothingToWithhold', { date: grantDate, key: 'chips.tax.admin.nothingToWithhold', kind: 'info', topic: null, cite: CITES.noTax })];
  }
  const chips = [chip(view, 'noTaxAtGrant', { date: grantDate, key: 'chips.tax.participant.noTaxAtGrant', kind: 'info', topic: 'noTaxAtGrantOrVest', cite: CITES.noTax })];
  const firstVest = results.schedule?.tranches[0]?.date;
  if (firstVest) {
    chips.push(chip(view, 'noTaxAtVest', { date: firstVest, key: 'chips.tax.participant.noTaxAtVest', kind: 'info', topic: 'noTaxAtGrantOrVest', cite: CITES.noTax }));
  }
  return chips;
}

function participantChips(state, results) {
  const view = 'participant';
  const { tax, tx } = results;
  const ex = tax.exercise;
  const employee = state.holder.type === EMPLOYEE;
  const chips = [
    chip(view, 'income', {
      date: tx.exercise.date,
      key: 'chips.tax.participant.ordinaryIncome',
      values: { spread: ex.spread, withheld: ex.withheld.total },
      topic: employee ? 'withholdingGap' : null,
      cite: ex.cite,
    }),
  ];
  const spans = [];

  const sale = tax.sale;
  if (sale) {
    const term = sale.longTerm ? 'longTerm' : 'shortTerm';
    let key = `chips.tax.participant.${term}Gain`;
    let values = { gain: sale.gain, gainTax: sale.gainTax.total };
    let topic = 'holdingPeriod';
    if (sale.gain === 0) {
      key = 'chips.tax.participant.noCapitalGain';
      values = {};
      topic = 'costBasis';
    } else if (sale.gain < 0) {
      key = `chips.tax.participant.${term}Loss`;
      values = { gain: -sale.gain };
      topic = 'nsoTrap';
    }
    chips.push(chip(view, 'gain', { date: tx.sale.date, key, values, topic, cite: sale.cite }));
    // The time held, as a bracket from the exercise to a separate sale.
    if (tx.sale.date > tx.exercise.date) {
      spans.push({
        id: 'holding',
        from: tx.exercise.date,
        to: tx.sale.date,
        text: forView(view).t(`timeline.holding.${term}`, { duration: heldFor(tx.exercise.date, tx.sale.date, view) }),
        topic: 'holdingPeriod',
        cite: sale.cite,
      });
    }
  }

  const income = tax.forms.income;
  chips.push(
    chip(view, 'incomeForm', {
      date: income.by,
      key: employee ? 'chips.tax.participant.w2' : 'chips.tax.participant.form1099nec',
      values: { w2Date: income.by },
      topic: employee ? 'withholdingGap' : null,
      cite: formCite(tx.exercise.date, employee ? 'furnishW2' : 'furnish1099NEC'),
    }),
  );
  if (tax.forms.form1099B) {
    const { by } = tax.forms.form1099B;
    chips.push(chip(view, 'form1099B', { date: by, key: 'chips.tax.participant.form1099b', values: { form1099Date: by }, topic: 'costBasis', cite: formCite(tx.sale.date, 'furnish1099B') }));
  }
  return { chips, spans };
}

function adminChips(state, results) {
  const view = 'admin';
  const { tax, tx } = results;
  const ex = tax.exercise;
  const exerciseDate = tx.exercise.date;
  const t = state.settings.tax;
  const chips = [];

  if (state.holder.type === EMPLOYEE) {
    chips.push(
      chip(view, 'withhold', {
        date: exerciseDate,
        key: 'chips.tax.admin.withhold',
        values: { withheld: ex.withheld.total, federalWithheld: ex.withheld.federal, ficaEmployee: ex.withheld.total - ex.withheld.federal },
        topic: t.over1M ? 'over1M' : 'withholdingOnSpread',
        cite: ex.cite,
      }),
      chip(view, 'employerFica', {
        date: exerciseDate,
        key: 'chips.tax.admin.employerFica',
        values: { ficaEmployer: ex.employerFica.total },
        topic: 'withholdingOnSpread',
        cite: CITES.employerFica,
      }),
    );
  } else {
    chips.push(chip(view, 'report1099nec', { date: exerciseDate, key: 'chips.tax.admin.report1099nec', topic: null, cite: ex.cite }));
  }

  // The deduction's sub line names the 162(m) cap when it applies (sheet 7).
  const deduction = chip(view, 'deduction', {
    date: exerciseDate,
    key: 'chips.tax.admin.deduction',
    values: { deduction: ex.spread },
    topic: t.covered162m ? 'section162m' : 'deduction',
    cite: t.covered162m ? CITES.section162m : CITES.deduction,
  });
  if (!t.covered162m) deduction.sub = forView(view).t('chips.tax.admin.deduction.subNot162m');
  chips.push(deduction);

  if (state.holder.type === EMPLOYEE) {
    const { by } = tax.forms.income;
    chips.push(chip(view, 'incomeForm', { date: by, key: 'chips.tax.admin.furnishW2', values: { w2Date: by }, topic: 'withholdingOnSpread', cite: formCite(exerciseDate, 'furnishW2') }));
  }
  if (tx.sale) {
    chips.push(chip(view, 'noCompanyTaxAtSale', { date: tx.sale.date, key: 'chips.tax.admin.noCompanyTaxAtSale', kind: 'info', topic: null, cite: CITES.noCompanyTaxAtSale }));
  }
  return { chips, spans: [] };
}

// One note under the band names the years whose rates are projected
// (CLAUDE.md 7.2.13). Participants' estimates use the sale year too.
function projectedNote(results, view) {
  const { tax } = results;
  const years = [];
  if (tax.projectedFrom) years.push({ year: yearOf(results.tx.exercise.date), from: tax.projectedFrom });
  if (view === 'participant' && tax.sale?.projectedFrom) years.push({ year: yearOf(results.tx.sale.date), from: tax.sale.projectedFrom });
  const distinct = [...new Set(years.map((y) => y.year))];
  if (distinct.length === 0) return null;
  const { tf } = forView(view);
  const values = { firstYear: distinct[0], lastYear: distinct.at(-1), fromYear: years[0].from };
  return tf(distinct.length === 1 ? 'timeline.projected.one' : 'timeline.projected.two', values);
}

/** A not-modeled item's label and text, by its finding id, with the finding's values. */
export function notModeledNote(finding, view) {
  const { tf, t } = forView(view);
  const base = `states.notModeledItems.${finding.id}`;
  if (!hasKey(base)) return { id: finding.id, label: t('app.notModeled'), text: null };
  const values = finding.id === 'yearNotLoaded' ? { year: finding.values.year } : {};
  return { id: finding.id, label: tf(`${base}.label`, values), text: tf(`${base}.text`, values) };
}

/**
 * The Tax band for a scenario with results. Returns
 * { status, chips, spans, notes, projected, prompt, error }:
 * - status 'ok', 'empty' (no exercise planned), 'notModeled' or 'modelError'.
 * - notes: gray dashed notes for what the band leaves out (sheet 12).
 * - prompt: with no exercise, { text, action }: the words and the button that
 *   lead to the exercise fields (sheet 22G).
 * - error: with a model error, the words that replace the band.
 */
export function taxBand(state, results, view = 'participant') {
  const { t } = forView(view);
  const base = { chips: [], spans: [], notes: [], projected: null, prompt: null, error: null };

  const modelError = results.findings.find((f) => f.level === 'modelError' && f.items.includes('tax'));
  if (modelError) return { ...base, status: 'modelError', error: t('states.severity.modelError.text', { lens: t('lenses.tax.name') }) };

  const noTax = noTaxChips(state, results, view);
  if (results.status !== 'ok') {
    // The schedule couldn't be built: the vesting row names what's left out.
    const finding = results.findings.find((f) => f.level === 'notModeled');
    return { ...base, status: 'notModeled', chips: noTax.slice(0, 1), notes: finding ? [notModeledNote(finding, view)] : [] };
  }

  const { tax, tx } = results;
  if (tax.status === 'none') {
    return { ...base, status: 'empty', chips: noTax, prompt: { text: t('chips.tax.emptyPrompt.text'), action: t('chips.tax.emptyPrompt.action') } };
  }

  if (tax.status !== 'ok') {
    // No numbers for the exercise or the sale: a hatched mark at the exercise,
    // and a note naming what's left out (CLAUDE.md section 4).
    // Tax reads the year files of the exercise and the sale, not the grant's.
    const taxItems = ['exercise', 'sale'];
    const reasons = results.findings.filter(
      (f) => f.level === 'notModeled' && tax.reasons.includes(f.id) && (f.id !== 'yearNotLoaded' || f.items.some((i) => taxItems.includes(i))),
    );
    const notes = reasons.map((f) => notModeledNote(f, view));
    const unique = notes.filter((n, i) => notes.findIndex((m) => m.label === n.label) === i);
    const mark = {
      id: 'notModeled',
      date: tx.exercise.date,
      dateText: formatDate(tx.exercise.date),
      title: unique[0]?.label ?? t('app.notModeled'),
      sub: null,
      kind: 'notModeled',
      topic: null,
      cite: results.findings.find((f) => f.id === unique[0]?.id)?.cite ?? null,
    };
    return { ...base, status: 'notModeled', chips: [...noTax, mark], notes: unique };
  }

  const { chips, spans } = view === 'admin' ? adminChips(state, results) : participantChips(state, results);
  const notes = [];
  // The flat state rate is an estimate, so the band says so (sheet 12), and
  // the note opens its Details topic.
  const stateRules = results.findings.find((f) => f.id === 'stateRules');
  if (stateRules && view === 'participant') notes.push({ ...notModeledNote(stateRules, view), topic: 'stateFlat', date: tx.exercise.date });

  const byDate = [...noTax, ...chips].sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
  return { ...base, status: 'ok', chips: byDate, spans, notes, projected: projectedNote(results, view) };
}
