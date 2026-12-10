// The grant strip's words (How It Works sheet 19): one line that states the
// whole scenario, so a screenshot never loses its assumptions. The order is
// fixed: the grant, its terms, the plan, then who holds it. A part is
// "changed" when a setting it states differs from the default example, and the
// strip outlines it.
//
// Pure: state and results in, phrases out. The component only lays them out.

import { addCalendarMonths } from '../../lib/dates.js';
import { forView } from '../../lib/text.js';
import { heldOnSaleDate, sharesSold } from '../../engine/limits.js';
import { vestingStart } from '../../engine/vesting.js';
import { getPath, isEqual } from '../../state/changes.js';
import { defaults } from '../../state/defaults.js';
import { fieldAt } from '../../fields/registry.js';
import { sortEvents } from '../../engine/whatIf.js';
import { cancelledItems } from '../Timeline/model.js';

// The settings each part states. Sheet 19A has no words for the term or the
// FMV at grant; each gets a short part of its own only when it's worth saying
// (open question 38): a term other than the default, or an FMV at grant other
// than the exercise price. An FMV equal to a changed price outlines the grant.
const GRANT = ['grant.options', 'grant.strike'];
const GRANTED = ['grant.date'];
const VESTING = ['vesting'];
const EXERCISE = ['plan.exercise'];
const SALE = ['plan.sale'];
const HOLDER = ['holder', 'company', 'settings.filings.section16', 'settings.filings.affiliate'];

const differs = (state, paths) => paths.some((path) => !isEqual(getPath(state, path), getPath(defaults, path)));

/** The vesting part of the strip: "4 yrs, 1-yr cliff, monthly". The editor's group list reuses it. */
export function vestingPhrase(state, results, { t, tf }) {
  const v = state.vesting;
  if (v.schedule === 'allAtOnce') {
    const date = results?.schedule?.tranches?.[0]?.date ?? addCalendarMonths(vestingStart(state), v.lengthMonths);
    return tf('grantStrip.allAtOnce', { date });
  }
  const years = v.lengthMonths / 12;
  const length = Number.isInteger(years)
    ? tf('grantStrip.vestingParts.lengthYears', { years, count: years })
    : tf('grantStrip.vestingParts.lengthMonths', { months: v.lengthMonths, count: v.lengthMonths });
  let cliff;
  if (v.schedule === 'periodic' || v.cliffMonths === 0) cliff = t('grantStrip.vestingParts.noCliff');
  else if (v.cliffMonths === 12) cliff = t('grantStrip.vestingParts.cliffYear');
  else cliff = tf('grantStrip.vestingParts.cliffMonths', { months: v.cliffMonths });
  const period = t(`fields.vestingFrequency.adverb.${v.frequency}`);
  return t('grantStrip.vesting', { length, cliff, period });
}

const HOLDER_TYPE = ['holder.type'];
const INSIDER = ['holder.type', 'settings.filings.section16', 'settings.filings.affiliate'];
const COMPANY = ['company'];

/**
 * The holder part of the strip in segments, each outlined only when its own
 * settings differ from the default (sheets 19B and 19E, open question 40):
 * who holds the grant and whether they're an insider, then the company.
 * "Employee, not an insider" is outlined beside a plain "public"; a director
 * outlines "Non-employee director" and leaves "Section 16 · affiliate" plain.
 * Returns [{ text, changed }].
 */
export function holderSegments(state, { t }) {
  const { type } = state.holder;
  const company = { text: t(`grantStrip.company.${state.company.type}`), changed: differs(state, COMPANY) };
  if (type === 'director') {
    return [{ text: t('grantStrip.holder.director'), changed: differs(state, HOLDER_TYPE) }, { text: t('grantStrip.holder.directorStatus'), changed: false }, company];
  }
  if (type === 'consultant') return [{ text: t('grantStrip.holder.consultant'), changed: differs(state, HOLDER_TYPE) }, company];
  const { section16, affiliate } = state.settings.filings;
  const key = section16 && affiliate ? 'officerAffiliate' : section16 ? 'officer' : affiliate ? 'affiliate' : 'notInsider';
  return [{ text: t(`grantStrip.holder.${key}`), changed: differs(state, INSIDER) }, company];
}

/** The holder part as one phrase: "Section 16 officer · affiliate · public". The editor's group list reuses it. */
export function holderPhrase(state, words) {
  return holderSegments(state, words)
    .map((s) => s.text)
    .join(' · ');
}

/**
 * The strip's parts, in order: [{ id, text, changed }]. state and results are
 * the ones on screen (the last valid pair while an input needs a fix).
 */
export function stripParts(state, results, view = 'participant') {
  const words = forView(view);
  const { t, tf } = words;
  const ex = state.plan.exercise;
  const sale = state.plan.sale;
  const sameDaySale = ex.enabled && sale.enabled && ex.method === 'sameDaySale';
  const fmvPart = state.grant.fmvAtGrant !== state.grant.strike;
  const termPart = state.grant.termYears !== defaults.grant.termYears;

  const parts = [
    {
      id: 'grant',
      text: tf('grantStrip.grant', { options: state.grant.options, strike: state.grant.strike }),
      changed: differs(state, fmvPart ? GRANT : [...GRANT, 'grant.fmvAtGrant']),
    },
    ...(fmvPart ? [{ id: 'fmvAtGrant', text: tf('grantStrip.fmvAtGrant', { fmvGrant: state.grant.fmvAtGrant }), changed: differs(state, ['grant.fmvAtGrant']) }] : []),
    ...(termPart ? [{ id: 'term', text: tf('grantStrip.term', { termYears: state.grant.termYears }), changed: true }] : []),
    { id: 'granted', text: tf('grantStrip.granted', { grantDate: state.grant.date }), changed: differs(state, GRANTED) },
    { id: 'vesting', text: vestingPhrase(state, results, words), changed: differs(state, VESTING) },
  ];

  if (!ex.enabled) {
    parts.push({ id: 'exercise', text: t('grantStrip.noExercise'), changed: differs(state, [...EXERCISE, ...SALE]) });
  } else if (sameDaySale) {
    // One transaction, so one phrase; the sale's own date and price drop out (sheet 19C).
    const text = tf('grantStrip.exerciseAndSell', { shares: ex.shares, price: ex.fmv, exerciseDate: ex.date });
    parts.push({ id: 'exercise', text, changed: differs(state, [...EXERCISE, ...SALE]) });
  } else {
    const text = tf('grantStrip.exercise', { shares: ex.shares, price: ex.fmv, exerciseDate: ex.date });
    parts.push({ id: 'exercise', text, changed: differs(state, EXERCISE) });
    let saleText;
    if (!sale.enabled) saleText = t('grantStrip.noSale');
    else if (sharesSold(state) === heldOnSaleDate(state)) saleText = tf('grantStrip.sale', { salePrice: sale.price, saleDate: sale.date });
    else saleText = tf('grantStrip.saleShares', { shares: sharesSold(state), salePrice: sale.price, saleDate: sale.date });
    parts.push({ id: 'sale', text: saleText, changed: differs(state, SALE) });
  }

  parts.push({ id: 'holder', text: holderPhrase(state, words), changed: differs(state, HOLDER), segments: holderSegments(state, words) });
  // What a what-if cancels stays on the line, dimmed (walkthrough page 11).
  const cancelled = cancelledItems(state, results);
  // Each part is a link to its setting in the Settings editor (screen 1).
  const field = (part) => (part.id === 'exercise' && !ex.enabled ? 'plan.exercise.enabled' : part.id === 'sale' && !sale.enabled ? 'plan.sale.enabled' : PART_FIELD[part.id]);
  return parts.map((part) => ({ ...part, field: field(part), ...(cancelled.has(part.id) ? { cancelled: true } : {}) }));
}

/** The setting each part of the strip opens in the Settings editor. */
export const PART_FIELD = {
  grant: 'grant.options',
  fmvAtGrant: 'grant.fmvAtGrant',
  term: 'grant.termYears',
  granted: 'grant.date',
  vesting: 'vesting.schedule',
  exercise: 'plan.exercise.date',
  sale: 'plan.sale.date',
  holder: 'holder.type',
};

/**
 * The purple what-if pill (sheet 19, walkthrough pages 11 and 15): the one
 * event and its date, or how many there are. Null with no events.
 */
export function whatIfPill(state, view = 'participant') {
  const events = sortEvents(state.events);
  if (events.length === 0) return null;
  const { t, tf } = forView(view);
  if (events.length > 1) return tf('grantStrip.whatIfPillCount', { count: events.length });
  const [event] = events;
  return tf('grantStrip.whatIfPill', { event: t(`events.types.${event.type}.short`), date: event.date });
}

/**
 * The accounting basis pill (sheet 19G): always in the Administrator view, and
 * in the Participant view while the Accounting lens is open. Null when there's
 * no fair value to state.
 */
export function accountingPill(results, view = 'participant', lenses = []) {
  const showing = view === 'admin' || lenses.includes('accounting');
  const acct = results?.status === 'ok' ? results.accounting : null;
  if (!showing || acct?.status !== 'ok' || !acct.fairValue?.perOption) return null;
  const { t, tf } = forView(view);
  // Fair value per option shows to the cent (CLAUDE.md 7.6.1); standard and
  // attribution are text and pass through as they are.
  return tf('grantStrip.accountingPill', {
    standard: t(`grantStrip.standards.${acct.standard}`),
    attribution: t(`grantStrip.attributions.${acct.attribution}`),
    fairValue: acct.fairValue.perOption,
  });
}

/**
 * The fields that need a fix, in the order the engine reports them:
 * [{ path, label }]. Each becomes a red pill that leads to its field (sheet 19H).
 */
export function fixPills(state, results, view = 'participant') {
  if (results?.status !== 'inputError') return [];
  const { t } = forView(view);
  const seen = new Set();
  const pills = [];
  for (const finding of results.findings) {
    if (finding.level !== 'inputError') continue;
    const path = finding.items[0];
    if (seen.has(path)) continue;
    seen.add(path);
    pills.push({ path, text: t('grantStrip.fixPill', { field: fieldName(state, path, t) }) });
  }
  return pills;
}

// A field's label, or for a what-if event's date, the event's name.
function fieldName(state, path, t) {
  const entry = fieldAt(path);
  if (entry) return t(`${entry.key}.label`);
  const event = /^events\.(\d+)\./.exec(path);
  const type = event ? state.events[Number(event[1])]?.type : null;
  return type ? t(`events.types.${type}.name`) : t('scenarioTab.tab');
}
