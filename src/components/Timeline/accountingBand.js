// The Accounting band (How It Works sheet 9; Participant vs Admin screens 3,
// 7 and 8): one bar per quarter of expense, fixed at the grant date, with
// chips for the moments that change the books. Pure: the scenario and its
// results in, bars and chips out. The view decides which chips and words; it
// never changes a number.
//
// Chips have the shape taxBand.js describes. The band also returns bars:
// { quarters, legend, caption, footnote }, where each quarter is
// { id, n, year, start, end, expense, compare, title, sub, topic, cite }.
// expense is the quarter's posted change in cost recognized, so a reversal
// can make it negative; compare is the other attribution's (administrators
// only, the dashed outline), or null.

import { differenceInCalendarMonths, parseISO } from 'date-fns';
import { REVERSAL_CITES } from '../../engine/accounting.js';
import { dollars } from '../../lib/money.js';
import { date as formatDate } from '../../lib/format.js';
import { forView } from '../../lib/text.js';
import { notModeledNote } from './taxBand.js';

const CITES = {
  usgaap: 'ASC 718-10-35-8',
  ifrs2: 'IFRS 2.15 and IG11',
  excess: 'ASC 718-740 as amended by ASU 2016-09',
  equity: 'IAS 12.68C',
  expiry: 'ASC 718-10-35-3; ASC 718-740',
  booked: 'ASC 718-10-35-2',
};

function chip(view, id, { date, key, values = {}, sub = null, kind = 'event', topic = null, cite }) {
  const { tf } = forView(view);
  return { id, date, dateText: formatDate(date), title: tf(`${key}.title`, values), sub: sub ?? tf(`${key}.sub`, values), kind, topic, cite };
}

/** A bar's selection id: 'q2027Q2'. */
export const barId = (quarter) => `q${quarter.id}`;

/**
 * About how much a full quarter books, when every full quarter books about
 * the same: straight-line with no what-if. Options × fair value ÷ the service
 * period in quarters, grant date to last vest (CLAUDE.md 7.8.13). Null
 * otherwise, since graded and cut-short schedules have no even quarter.
 */
export function evenQuarter(state, results) {
  const a = results.accounting;
  if (a.attribution !== 'straight' || results.outcome.lastDay || results.outcome.changeInControl) return null;
  const months = differenceInCalendarMonths(parseISO(a.serviceEnds), parseISO(state.grant.date));
  return months >= 3 ? dollars((a.fairValue.total * 3) / months) : null;
}

/**
 * Whether the participant reads the band in plain words. "Explain in plain
 * language" swaps the accounting terms for everyday wording (sheet 6); with it
 * off, participants get the administrator's terms. Administrators always do.
 */
export const plainWords = (state, view) => view === 'participant' && state.settings.accounting.plainLanguage;

function bars(state, results, view) {
  const { t, tf } = forView(view);
  const a = results.accounting;
  const plain = plainWords(state, view);
  const voice = plain ? 'participant' : 'admin';
  const compareRows = view === 'admin' ? a.compare : null;
  const cite = CITES[a.standard];
  const quarters = a.quarters.map((q, i) => {
    const quarter = tf('timeline.bars.quarterName', { n: q.quarter, year: q.fiscalYear });
    return {
      id: barId(q),
      n: q.quarter,
      year: q.fiscalYear,
      start: q.start,
      end: q.end,
      expense: q.expense,
      compare: compareRows ? compareRows[i].expense : null,
      quarter,
      title: tf('timeline.bars.barTitle', { quarter, quarterExpense: q.expense }),
      sub: forView(voice).t('timeline.bars.barSub'),
      // Administrators compare the two attributions for the quarter (sheet 9).
      topic: view === 'admin' ? 'attributionCompare' : null,
      cite,
    };
  });

  const even = evenQuarter(state, results);
  const noEvents = state.events.length === 0;
  let legend = null;
  let caption = null;
  let footnote = null;
  if (view === 'admin') {
    const names = (x) => t(`fields.attribution.options.${x}`);
    const other = a.attribution === 'straight' ? 'graded' : 'straight';
    legend = { selected: names(a.attribution), compare: names(other), text: t('timeline.bars.legendSolidDashed', { attribution: names(a.attribution), method: names(other) }) };
    if (noEvents) footnote = tf('timeline.bars.partialNote', { grantDate: state.grant.date, fullyVestedDate: a.serviceEnds });
  } else {
    if (even !== null && plain) {
      caption = tf('timeline.bars.participantCaption', { quarterExpense: even, startMonth: state.grant.date, endMonth: a.serviceEnds });
    }
    footnote = t('timeline.bars.participantNote');
  }
  return { quarters, legend, caption, footnote };
}

function participantChips(state, results, view) {
  const a = results.accounting;
  const chips = [chip(view, 'fairValue', { date: state.grant.date, key: 'chips.accounting.participant.fairValue', values: { fairValue: a.fairValue.perOption }, topic: 'fairValuePlain', cite: a.fairValue.cite })];
  if (a.reversal && a.reversal.reversal !== 0) {
    chips.push(chip(view, 'reversal', { date: a.reversal.date, key: 'chips.accounting.participant.costTakenBack', values: { reversal: a.reversal.reversal }, cite: a.reversal.cite }));
  }
  return chips;
}

function adminChips(state, results, view) {
  const { tf } = forView(view);
  const a = results.accounting;
  const { outcome } = results;
  const straight = a.attribution === 'straight';
  const even = evenQuarter(state, results);
  const fairValueSub = even !== null ? null : tf('chips.accounting.admin.fairValue.subPlain');
  const chips = [
    chip(view, 'fairValue', {
      date: state.grant.date,
      key: 'chips.accounting.admin.fairValue',
      values: { fairValue: a.fairValue.perOption, ...(even !== null ? { quarterExpense: even } : {}) },
      sub: fairValueSub,
      topic: 'fairValueAdmin',
      cite: a.fairValue.cite,
    }),
  ];

  // An estimate trues each tranche up to actual when it vests (7.6.12): the
  // first true-up is at the first vest.
  if (a.forfeitures === 'estimate') {
    const firstVest = results.schedule.tranches[0].date;
    chips.push(chip(view, 'trueUp', { date: firstVest, key: 'chips.accounting.admin.trueUp', kind: 'info', cite: REVERSAL_CITES.estimate[a.standard] }));
  }

  // Expense booked when a what-if stops it: straight-line names itself (screen 8).
  const stop = outcome.changeInControl ? { date: outcome.changeInControl.closing, booked: a.bookedBeforeClosing } : a.reversal ? { date: a.reversal.date, booked: a.reversal.booked } : null;
  if (stop && straight) {
    chips.push(chip(view, 'bookedToDate', { date: stop.date, key: 'chips.accounting.admin.bookedToDate', values: { bookedToDate: stop.booked, date: stop.date }, kind: 'info', cite: CITES.booked }));
  }

  if (a.reversal && a.reversal.reversal !== 0) {
    // The forfeiture topic walks through the straight-line, as-they-occur arithmetic.
    const explained = straight && a.forfeitures === 'asOccur' && a.reversal.booked > a.reversal.vestedValue;
    chips.push(
      chip(view, 'reversal', {
        date: a.reversal.date,
        key: 'chips.accounting.admin.reversal',
        values: { reversal: a.reversal.reversal },
        sub: tf('chips.accounting.admin.reversal.subCount', { forfeited: outcome.forfeited }),
        topic: explained ? 'forfeiture' : null,
        cite: a.reversal.cite,
      }),
    );
  }

  const ex = a.exercise;
  if (ex) {
    if (a.standard === 'ifrs2') {
      chips.push(chip(view, 'excess', { date: ex.date, key: 'chips.accounting.admin.taxEffectToEquity', topic: 'excessTaxBenefit', cite: CITES.equity }));
    } else if (ex.excessTaxBenefit >= 0) {
      chips.push(chip(view, 'excess', { date: ex.date, key: 'chips.accounting.admin.excessTaxBenefit', values: { excessTaxBenefit: ex.excessTaxBenefit }, topic: 'excessTaxBenefit', cite: CITES.excess }));
    } else {
      chips.push(chip(view, 'excess', { date: ex.date, key: 'chips.accounting.admin.shortfall', values: { shortfall: -ex.excessTaxBenefit }, cite: CITES.excess }));
    }
  }

  if (a.expiry) {
    chips.push(chip(view, 'noReversal', { date: a.expiry.date, key: 'chips.accounting.admin.noReversal', kind: 'info', topic: 'expiredNoReversal', cite: CITES.expiry }));
  }
  if (outcome.changeInControl) {
    const closing = outcome.changeInControl.closing;
    chips.push(chip(view, 'replacementAwards', { date: closing, key: 'chips.accounting.admin.replacementAwards', kind: 'notModeled', cite: 'ASC 805-30-30-9 to 30-13' }));
  }
  return chips;
}

/**
 * The Accounting band for a scenario with results. Returns
 * { status, chips, spans, notes, projected, prompt, error, bars }:
 * - status 'ok', 'notModeled' or 'modelError'. A grant always has a cost, so
 *   the band is never empty (sheet 9, "Read-only state").
 * - notes: what the band leaves out, and under IFRS 2 the locks and the one
 *   fair value (CLAUDE.md 7.6.14), each opening its Details topic.
 */
export function accountingBand(state, results, view = 'participant') {
  const { t } = forView(view);
  const base = { chips: [], spans: [], notes: [], projected: null, prompt: null, error: null, bars: null };

  const modelError = results.findings.find((f) => f.level === 'modelError' && f.items.includes('accounting'));
  if (modelError) return { ...base, status: 'modelError', error: t('states.severity.modelError.text', { lens: t('lenses.accounting.name') }) };

  if (results.status !== 'ok' || results.accounting.status !== 'ok') {
    // The schedule or the fair value couldn't be built: no bars, and a note
    // naming what's left out (CLAUDE.md section 4).
    const reasons = results.status === 'ok' ? results.accounting.reasons : [];
    const finding = results.findings.find((f) => f.level === 'notModeled' && (results.status !== 'ok' || reasons.includes(f.id)));
    return { ...base, status: 'notModeled', notes: finding ? [notModeledNote(finding, view)] : [] };
  }

  // With plain language off, the participant reads the administrator's terms
  // for the same two chips (sheet 6).
  let chips;
  if (view === 'admin') chips = adminChips(state, results, view);
  else if (plainWords(state, view)) chips = participantChips(state, results, view);
  else chips = adminChips(state, results, view).filter((c) => c.id === 'fairValue' || c.id === 'reversal');

  const notes = [];
  const a = results.accounting;
  for (const f of results.findings.filter((x) => x.id === 'replacementAwards')) notes.push(notModeledNote(f, view));
  if (view === 'admin' && a.standard === 'ifrs2') {
    notes.push({ id: 'locked', kind: 'locked', label: t('timeline.bars.lockedNote'), text: null, topic: 'gradedLocked', date: state.grant.date });
    if (results.findings.some((f) => f.id === 'ifrs2OneFairValue')) {
      notes.push({ id: 'oneFairValue', kind: 'notice', label: t('details.topics.ifrs2OneFairValue.title'), text: null, topic: 'ifrs2OneFairValue', date: state.grant.date });
    }
  }

  const byDate = chips.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
  return { ...base, status: 'ok', chips: byDate, notes, bars: bars(state, results, view) };
}
