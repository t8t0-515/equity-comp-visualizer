// What Details shows (How It Works sheet 24). It explains whatever was
// clicked last: what the thing is, why it happened, the rule that produced
// it, and what the reader can do about it. Pure: the selection, the scenario
// and its results in, words out.
//
// A selection is '{lens}:{item id}', such as 'tax:income'. It points at a
// chip, a span or a note of an open band; when the item is gone (the
// scenario changed under it) Details goes back to its empty state.

import { rulesForYear, yearOf } from '../../engine/reference.js';
import { longTermFrom } from '../../engine/tax.js';
import { accountingValues } from './accountingValues.js';
import { addCalendarDays } from '../../lib/dates.js';
import { forView, lookup, tf } from '../../lib/text.js';
import { LENSES } from '../../state/ui.js';
import { accountingBand } from '../Timeline/accountingBand.js';
import { filingsBand } from '../Timeline/filingsBand.js';
import { timelineModel } from '../Timeline/model.js';
import { chipSelection, taxBand } from '../Timeline/taxBand.js';
import { whatIfBand, windowLength } from '../Timeline/whatIfBand.js';
import { tryWindowChange } from '../ConflictBanner/banner.js';
import { TRY_WINDOW_MONTHS } from '../../rules/conflictRules.js';
import { hasArticle } from '../Wiki/article.js';

// The band each lens draws.
const BANDS = { tax: taxBand, filings: filingsBand, accounting: accountingBand, whatIf: whatIfBand };

// Topics whose numbers come from a year file, and the date that picks the
// file. Their rule line names the file, or the year it's projected from
// (CLAUDE.md 7.2.13).
const RATE_TOPICS = { withholdingGap: 'exercise', withholdingOnSpread: 'exercise', over1M: 'exercise' };

// Facts a topic shows only when they apply.
const FACTS = { '162m': (state) => state.settings.tax.covered162m };

// What each of a topic's buttons changes, in the order of its actions. A
// button is always a change to state (CLAUDE.md section 4). A function gives
// the change for the scenario, or null when the button doesn't apply.
const SINGLE_TRIGGER = { 'settings.whatIf.acceleration.type': 'single' };
const ACTIONS = {
  stateFlat: [{ 'settings.tax.participant.stateRate': null }],
  gradedLocked: [{ 'settings.accounting.standard': 'usgaap' }],
  // The banner's "Try a 12-month window", only where it would reach the exercise (7.11.7).
  postTerminationWindow: [(results) => (results.findings.some((f) => f.id === 'exerciseAfterWindow' && f.values.tryWindowMonths) ? tryWindowChange(TRY_WINDOW_MONTHS) : null)],
  doubleTriggerMet: [SINGLE_TRIGGER],
  outsideProtectionWindow: [SINGLE_TRIGGER],
};

// A related topic is selected as '{lens}:topic:{id}' (How It Works sheet 11's
// Details topics that no chip opens, such as the ISO comparison).
const TOPIC = 'topic:';
// A related topic that names a value only some scenarios have.
const RELATED_IF = { affiliateAfterLeaving: (results) => Boolean(results.filings?.affiliateUntil) };

// A topic whose rule depends on the standard: the IFRS 2 rule replaces the
// US GAAP one under IFRS 2.
const RULE_BY_STANDARD = { attributionCompare: { ifrs2: 'ruleIfrs2' } };

/** 'tax:income' → { lens: 'tax', id: 'income' }, or null. */
export function parseSelection(selection) {
  if (typeof selection !== 'string') return null;
  const at = selection.indexOf(':');
  return at > 0 ? { lens: selection.slice(0, at), id: selection.slice(at + 1) } : null;
}

// The selected item in its band, if the band is open and still has it.
function findItem(selection, state, results, view, lenses) {
  const sel = parseSelection(selection);
  if (!sel || !BANDS[sel.lens] || !lenses.includes(sel.lens)) return null;
  if (sel.id.startsWith(TOPIC)) {
    const topic = sel.id.slice(TOPIC.length);
    if (!hasTopic(topic) || results.status !== 'ok') return null;
    return { lens: sel.lens, item: { topic }, date: results.outcome?.lastDay ?? state.events[0]?.date ?? state.grant.date, heading: null, text: null };
  }
  const band = BANDS[sel.lens](state, results, view);
  const chip = band.chips.find((c) => c.id === sel.id);
  if (chip) return { lens: sel.lens, item: chip, date: chip.date, heading: chip.title, text: chip.sub ?? notModeledText(band, chip) };
  const span = band.spans.find((s) => s.id === sel.id);
  if (span) return { lens: sel.lens, item: span, date: span.to, heading: span.text, text: null };
  const note = band.notes.find((n) => n.id === sel.id && n.topic);
  if (note) return { lens: sel.lens, item: note, date: note.date, heading: note.label, text: note.text };
  const shaded = (band.windows ?? []).find((w) => w.id === sel.id);
  if (shaded) return { lens: sel.lens, item: shaded, date: shaded.start, heading: null, text: null };
  const bar = (band.bars?.quarters ?? []).find((q) => q.id === sel.id);
  if (bar) return { lens: sel.lens, item: bar, date: bar.end, heading: bar.title, text: bar.sub };
  return null;
}

const hasTopic = (id) => typeof lookup(`details.topics.${id}`)?.title === 'string';

// A hatched chip explains itself with its band's note.
const notModeledText = (band, chip) => (chip.kind === 'notModeled' ? (band.notes.find((n) => n.label === chip.title)?.text ?? null) : null);

/** Every raw value a Tax topic can name. Only the ones a text uses are formatted. */
function taxValues(state, results) {
  const { tax, tx } = results;
  if (results.status !== 'ok' || tax.status !== 'ok') return {};
  const ex = tax.exercise;
  const sale = tax.sale;
  const p = state.settings.tax.participant;
  const rules = rulesForYear(yearOf(tx.exercise.date)).values;
  const firstLongTermDay = sale ? sale.longTermFrom : longTermFrom(tx.exercise.date, rules.longTermHoldingYears);
  return {
    spread: ex.spread,
    shares: tx.exercise.shares,
    fmvExercise: tx.exercise.fmv,
    strike: state.grant.strike,
    exerciseDate: tx.exercise.date,
    year: yearOf(tx.exercise.date),
    supplementalRate: ex.federalRate,
    mandatoryRate: rules.mandatorySupplementalRate,
    federalWithheld: ex.withheld.federal,
    ssRate: rules.socialSecurityRate,
    ssTax: ex.withheld.socialSecurity,
    medicareRate: rules.medicareRate,
    medicareTax: ex.withheld.medicare,
    addlMedicareRate: rules.additionalMedicareRate,
    addlMedicareTax: ex.withheld.additionalMedicare,
    ficaEmployee: ex.withheld.total - ex.withheld.federal,
    withheld: ex.withheld.total,
    bracket: p.bracket,
    ltRate: p.ltRate,
    federalAtBracket: tax.filing.federalAtBracket,
    extraAtFiling: tax.filing.extraAtFiling,
    deduction: ex.spread,
    exerciseCost: tax.exerciseCost,
    costBasis: tax.costBasis,
    reportedBasis: sale ? sale.basis1099B : tax.exerciseCost,
    // "Sell after" the anniversary: long-term starts the day after (7.2.12).
    longTermDate: addCalendarDays(firstLongTermDay, -1),
    salePrice: tx.sale?.price ?? null,
    gain: sale ? Math.abs(sale.gain) : null,
    phantomGain: sale?.apparentGainOn1099B ?? null,
    stateRate: p.stateRate,
    // stateFlat names the tax on the spread alone.
    stateTax: tax.state?.onSpread ?? null,
  };
}

/**
 * Every raw value a Filings topic can name. Some depend on the item: a
 * window names its own dates, and "Why there's no Form 144" counts the
 * shares sold, not exercised.
 */
function filingsValues(state, results, item) {
  if (results.status !== 'ok') return {};
  const { filings, tx } = results;
  const values = { strike: state.grant.strike, expiration: results.expiration };
  if (item.start) Object.assign(values, { blackoutStart: item.start, blackoutEnd: item.end });
  const thresholds = filings.form144?.thresholds;
  if (thresholds) Object.assign(values, { form144Shares: thresholds.shares, form144Dollars: thresholds.dollars });
  if (filings.affiliateUntil) values.lookbackEnds = filings.affiliateUntil;
  if (results.accounting?.status === 'ok') values.totalExpense = results.accounting.fairValue.total;
  if (item.topic === 'noForm144' && tx.sale && thresholds) {
    // The lowest price, to the cent, at which this sale would pass the dollar limit (7.2.11).
    Object.assign(values, { shares: tx.sale.shares, saleValue: tx.sale.value, nextPrice: (Math.floor((thresholds.dollars * 100) / tx.sale.shares) + 1) / 100 });
  }
  if (item.topic === 'item402x' && filings.proxy) {
    const timing = filings.proxy.grantTiming;
    const key = `details.topics.item402x.grantTiming.${timing.flagged ? 'flagged' : 'clear'}`;
    values.grantTiming = timing.flagged ? tf(key, { report: timing.report.kind, date: timing.report.periodEnd, due: timing.report.filed }) : tf(key);
  }
  return values;
}

/**
 * Every raw value a What-if topic can name. Durations read as the plan states
 * them: "90 days", a "90-day" window, a protection window of "12 months".
 */
function whatIfValues(state, results, item, t) {
  if (results.status !== 'ok') return {};
  const { outcome } = results;
  const values = { keptShares: outcome.kept, forfeited: outcome.forfeited, accelerated: outcome.accelerated };
  const w = outcome.window;
  if (w) Object.assign(values, { windowClose: w.closes, lastDay: outcome.lastDay });
  if (w?.length) Object.assign(values, { duration: durationText(w.length, t), length: windowLength(w.length) });
  if (outcome.acceleratedOn) values.date = outcome.acceleratedOn;
  if (item.topic === 'postTerminationWindow') values.window = t('banner.windowLength', { months: TRY_WINDOW_MONTHS });
  const cic = outcome.changeInControl;
  if (cic) {
    const months = state.settings.whatIf.acceleration.windowMonths;
    if (item.topic === 'doubleTriggerMet' || item.topic === 'outsideProtectionWindow') values.window = t('fields.duration.months', { count: months });
    values.closingDate = cic.closing;
    if (results.accounting?.status === 'ok') values.bookedBeforeClosing = results.accounting.bookedBeforeClosing;
  }
  return values;
}

// "90 days" or "12 months", as the plan states the window.
const durationText = (length, t) => ('months' in length ? t('fields.duration.months', { count: length.months }) : t('fields.duration.days', { count: length.days }));

// The topic's math lines, with Additional Medicare added before the total
// when it was withheld, so the total is the sum of the lines above it.
function mathLines(key, topic, values, tfUsing) {
  if (!topic.math) return null;
  const lines = topic.math.map((_, i) => tfUsing(`${key}.math.${i}`, values));
  if (topic.mathExtra?.additionalMedicare && values.addlMedicareTax > 0) {
    const total = topic.math.findIndex((line) => line.includes('{withheld}'));
    lines.splice(total, 0, tfUsing(`${key}.mathExtra.additionalMedicare`, values));
  }
  return lines;
}

// The year file a rate topic used, or the year it's projected from.
function ratesSource(topicId, results, tf) {
  const on = RATE_TOPICS[topicId];
  if (!on) return null;
  const date = results.tx[on].date;
  const { projectedFrom } = rulesForYear(yearOf(date));
  return projectedFrom ? tf('details.ratesProjected', { fromYear: projectedFrom }) : tf('details.ratesFrom', { year: yearOf(date) });
}

/**
 * What Details shows for a selection, or null for the empty state. Returns
 * { lens, eyebrow, heading, body, math, mathTitle, rule, source,
 * commonMistake, facts, notModeled, actions }. Every field but lens, eyebrow
 * and heading may be empty.
 */
export function detailsFor(selection, state, results, view, lenses) {
  if (parseSelection(selection)?.lens === GLOSSARY) return glossaryDetails(parseSelection(selection).id, state, results, view, lenses);
  if (parseSelection(selection)?.lens === SPINE) return spineDetails(parseSelection(selection).id, state, results, view, lenses);
  const found = findItem(selection, state, results, view, lenses);
  if (!found) return null;
  const { t, tf, tfUsing } = forView(view);
  const { lens, item } = found;
  const lensName = lookup(`lenses.${lens}.short`) ? t(`lenses.${lens}.short`) : t(`lenses.${lens}.name`);
  const eyebrow = tf('details.eyebrow', { lens: lensName, date: found.date });
  const empty = { lens, eyebrow, body: [], math: null, mathTitle: null, rule: null, source: null, commonMistake: null, facts: [], notModeled: null, actions: [], related: [] };

  // An item with no topic of its own explains itself from its words and cite.
  if (!item.topic) return { ...empty, heading: found.heading, body: found.text ? [found.text] : [], rule: item.cite ?? null };

  const key = `details.topics.${item.topic}`;
  const topic = lookup(key);
  const values = { ...taxValues(state, results), ...filingsValues(state, results, item), ...accountingValues(state, results, item), ...whatIfValues(state, results, item, t) };
  const heading = tfUsing(`${key}.title`, values);
  const ruleKey = RULE_BY_STANDARD[item.topic]?.[state.settings.accounting.standard] ?? 'rule';
  return {
    ...empty,
    heading,
    body: topic.body.map((_, i) => tfUsing(`${key}.body.${i}`, values)),
    math: mathLines(key, topic, values, tfUsing),
    mathTitle: topic.math ? tf('details.mathTitle', { label: heading }) : null,
    rule: topic[ruleKey] ? tfUsing(`${key}.${ruleKey}`, values) : (item.cite ?? null),
    source: ratesSource(item.topic, results, tf),
    commonMistake: topic.commonMistake ? tfUsing(`${key}.commonMistake`, values) : null,
    facts: Object.keys(topic.facts ?? {})
      .filter((fact) => FACTS[fact]?.(state))
      .map((fact) => t(`${key}.facts.${fact}`)),
    notModeled: topic.notModeled ? tfUsing(`${key}.notModeled`, values) : null,
    actions: (topic.actions ?? [])
      .map((_, i) => {
        const change = ACTIONS[item.topic]?.[i] ?? null;
        return { label: tfUsing(`${key}.actions.${i}`, values), change: typeof change === 'function' ? change(results) : change };
      })
      .filter((action) => action.change),
    related: (topic.related ?? [])
      .filter((id) => RELATED_IF[id]?.(results) ?? true)
      .map((id) => ({ selection: `${lens}:${TOPIC}${id}`, lens, label: t(`details.topics.${id}.title`) })),
  };
}

// A glossary entry is selected as 'glossary:{term}@{origin}', where origin
// is the selection Details showed before it (CLAUDE.md 7.12.3). A link inside
// an entry keeps the first origin, so "Back to" always returns to the topic
// the reader started from. Like any selection, it isn't an Undo step, isn't
// saved in the link, and doesn't move focus.
const GLOSSARY = 'glossary';

function parseGlossary(id) {
  const at = id.indexOf('@');
  return at < 0 ? { term: id, from: null } : { term: id.slice(0, at), from: id.slice(at + 1) || null };
}

/** The selection that opens a glossary term's entry from the selection shown now. */
export function glossarySelection(term, from = null) {
  const sel = parseSelection(from);
  const origin = sel?.lens === GLOSSARY ? parseGlossary(sel.id).from : from;
  return `${GLOSSARY}:${term}@${origin ?? ''}`;
}

/**
 * Details for a glossary entry: the term, its lens, its short definition,
 * and a link back to the topic it was opened from while that topic is still
 * there. Returns detailsFor's shape plus back: { selection, label } or null,
 * and article: the term, when it has a full article.
 */
function glossaryDetails(id, state, results, view, lenses) {
  const { term, from } = parseGlossary(id);
  const entry = lookup('glossary.terms')[term];
  if (!entry) return null;
  const { t } = forView(view);
  const origin = from ? detailsFor(from, state, results, view, lenses) : null;
  return {
    lens: entry.lens,
    eyebrow: t('details.glossary.eyebrow', { lens: t(`editor.lensNames.${entry.lens}`) }),
    heading: term,
    body: [entry.text],
    math: null,
    mathTitle: null,
    rule: null,
    source: null,
    commonMistake: null,
    facts: [],
    notModeled: null,
    actions: [],
    related: [],
    back: origin?.heading ? { selection: from, label: t('details.glossary.back', { label: origin.heading }) } : null,
    // The term whose full article "Read the full article" opens (7.12.4).
    article: hasArticle(term) ? term : null,
  };
}

// Spine markers and the vesting row's Not modeled line are selected as
// 'spine:{id}' (CLAUDE.md 7.8.12). Selecting one doesn't move focus.
const SPINE = 'spine';
export const spineSelection = (id) => `${SPINE}:${id}`;

// The scenario's facts a marker's topic names.
function spineValues(id, state, results) {
  const tranches = results.status === 'ok' ? results.schedule.tranches : [];
  const { tx } = results;
  return {
    options: state.grant.options,
    strike: state.grant.strike,
    grantDate: state.grant.date,
    expiration: results.expiration,
    termYears: state.grant.termYears,
    cliffMonths: state.vesting.cliffMonths,
    cliffDate: tranches[0]?.date,
    cliffShares: tranches[0]?.shares,
    lastVestDate: tranches.at(-1)?.date,
    shares: id === 'sale' ? tx?.sale?.shares : state.plan.exercise.shares,
    exerciseDate: state.plan.exercise.date,
    fmvExercise: state.plan.exercise.fmv,
    saleDate: tx?.sale?.date,
    salePrice: tx?.sale?.price,
  };
}

/**
 * Details for a spine marker (CLAUDE.md 7.8.12): what it is, its facts, the
 * plan terms, and under it the open bands' chips on the same date. Returns
 * detailsFor's shape plus onThisDate: [{ selection, lens, label }].
 */
function spineDetails(id, state, results, view, lenses) {
  const { t, tf, tfUsing } = forView(view);
  const model = timelineModel(state, results, view, lenses);
  const marks = [...model.events, ...(model.expiry ? [{ ...model.expiry, id: 'expires' }] : [])];
  const empty = { lens: SPINE, body: [], math: null, mathTitle: null, source: null, commonMistake: null, facts: [], notModeled: null, actions: [], onThisDate: [] };

  if (id === 'vesting') {
    if (model.vesting.status !== 'notModeled') return null;
    const v = model.vesting;
    return {
      ...empty,
      eyebrow: tf('details.spine.eyebrow', { date: v.start }),
      heading: v.label,
      body: v.text ? [v.text] : [],
      rule: t('details.spine.topics.vesting.rule'),
    };
  }
  const mark = marks.find((m) => m.id === id);
  if (!mark) return null;
  const sameDay = id === 'exercise' && state.plan.exercise.method === 'sameDaySale' && results.tx?.sameDaySale;
  const key = `details.spine.topics.${sameDay ? 'exerciseAndSell' : id}`;
  const values = spineValues(id, state, results);
  const onThisDate = [];
  for (const lens of LENSES.filter((l) => lenses.includes(l) && BANDS[l])) {
    for (const chip of BANDS[lens](state, results, view).chips) {
      if (chip.date === mark.date && chip.topic) onThisDate.push({ selection: chipSelection(lens, chip.id), lens, label: chip.title });
    }
  }
  return {
    ...empty,
    eyebrow: tf('details.spine.eyebrow', { date: mark.date }),
    heading: t(`${key}.title`),
    body: lookup(`${key}.body`).map((_, i) => tfUsing(`${key}.body.${i}`, values)),
    rule: t(`${key}.rule`),
    onThisDate,
  };
}

/**
 * Three things to click when nothing is selected (CLAUDE.md 7.8.9): chips
 * of the open bands that open a topic, events before quiet chips, one per
 * topic. Returns [{ selection, lens, label }].
 */
export function suggestionsFor(state, results, view, lenses) {
  const picks = [];
  const topics = new Set();
  for (const lens of LENSES.filter((l) => lenses.includes(l) && BANDS[l])) {
    const chips = BANDS[lens](state, results, view).chips.filter((c) => c.topic);
    const ordered = [...chips.filter((c) => c.kind === 'event'), ...chips.filter((c) => c.kind !== 'event')];
    for (const chip of ordered) {
      if (topics.has(chip.topic)) continue;
      topics.add(chip.topic);
      picks.push({ selection: chipSelection(lens, chip.id), lens, label: chip.title });
    }
  }
  return picks.slice(0, 3);
}
