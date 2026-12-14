// What the conflict banner says (How It Works sheet 21, CLAUDE.md 7.8.7 and
// 7.11.2). Pure: findings, the scenario and the view in, words and buttons out.
//
// Only conflicts and warnings reach the banner; notices go to Details. A
// button is one of:
//   { kind: 'change', change }  a fix: a change to state, one Undo step
//   { kind: 'open', field }     opens the setting the fix needs (7.11.2)
//   { kind: 'dismiss', key }    keeps a warning out of the banner (7.11.2)
//   { kind: 'next' }            outside the model: dimmed, labeled Next

import { forView, hasKey } from '../../lib/text.js';

// The lens whose button counts a finding's conflicts (CLAUDE.md 7.5.4).
export const FINDING_LENS = {
  saleInBlackout: 'filings',
  coolingOff: 'filings',
  exerciseAfterWindow: 'whatIf',
  unexercisedWillLapse: 'whatIf',
  exerciseMoreThanVested: 'whatIf',
};

// Fixes the participant's words offer but the administrator's don't: the
// admin voice asks for a notice or a longer window instead (sheet 21).
const PARTICIPANT_FIXES = ['exerciseAfterWindow', 'unexercisedWillLapse'];

/** The change "Try a {window} window" makes: the plan's voluntary or without-cause window (7.11.7). */
export const tryWindowChange = (months) => ({ 'settings.whatIf.windows.voluntaryOrWithoutCause': { months } });

const BANNER_LEVELS = ['conflict', 'warning'];

/** The ui.dismissed key of a warning: its id and values, so new values show it again (7.11.2). */
export const dismissKey = (finding) => `${finding.id}:${JSON.stringify(finding.values)}`;

/** Conflicts, then warnings, without the warnings the reader dismissed. */
export function bannerFindings(results, dismissed = []) {
  return (results?.findings ?? []).filter(
    (f) => BANNER_LEVELS.includes(f.level) && !(f.level === 'warning' && dismissed.includes(dismissKey(f))),
  );
}

/** The warnings the reader dismissed, still produced by the engine (7.11.2). */
export const dismissedFindings = (results, dismissed = []) =>
  (results?.findings ?? []).filter((f) => f.level === 'warning' && dismissed.includes(dismissKey(f)));

/** How many conflicts a lens's button counts, open or closed (7.5.4). */
export const conflictCount = (results, lens) => (results?.findings ?? []).filter((f) => f.level === 'conflict' && FINDING_LENS[f.id] === lens).length;

// "the officer's": the admin voice names the holder by role.
export function holderPossessive(state, view) {
  const { t } = forView(view);
  const { type } = state.holder;
  const role = type === 'employee' && state.settings.filings.section16 ? 'officer' : type;
  return t(`banner.holderPossessive.${role}`);
}

// The finding's raw values, under the names the banner's words use.
function messageValues(finding, state, view) {
  const v = finding.values;
  return {
    ...v,
    reopenShort: v.reopen,
    firstSaleShort: v.firstSaleDate,
    closeShort: v.windowClose,
    window: v.tryWindowMonths ? forView(view).tf('banner.windowLength', { months: v.tryWindowMonths }) : undefined,
  };
}

// Which words a finding uses in this view. The admin voice of a blackout
// sale is a pre-clearance request only while pre-clearance is on (7.5.7).
function messageKey(finding, state, view) {
  const base = `banner.messages.${finding.id}`;
  if (finding.id === 'saleInBlackout' && view === 'admin' && !state.settings.filings.preClearance) return `${base}.adminBlackout`;
  return `${base}.${view === 'admin' ? 'admin' : 'participant'}`;
}

// The buttons a finding offers, in order.
function buttons(finding, state, view) {
  const list = [];
  const fixShown = finding.fix && !(view === 'admin' && PARTICIPANT_FIXES.includes(finding.id));
  if (fixShown) list.push({ id: finding.fix.label, kind: 'change', change: finding.fix.change });
  if (view !== 'admin' && finding.id === 'saleInBlackout') list.push({ id: 'tryPlan', kind: 'open', field: 'settings.filings.tenb51.enabled' });
  if (view !== 'admin' && finding.id === 'coolingOff') list.push({ id: 'adoptEarlier', kind: 'open', field: 'settings.filings.tenb51.adoptionDate' });
  if (finding.level === 'warning' && finding.id === 'discountedOption') list.push({ id: 'keep', kind: 'dismiss', key: dismissKey(finding) });
  if (view === 'admin' && PARTICIPANT_FIXES.includes(finding.id)) list.push({ id: 'addToNotice', kind: 'next' });
  if (view === 'admin' && finding.id === 'exerciseAfterWindow') {
    list.push({ id: 'extend', kind: 'open', field: 'settings.whatIf.extendWindow' });
    if (finding.values.tryWindowMonths) list.push({ id: 'tryLonger', kind: 'change', change: tryWindowChange(finding.values.tryWindowMonths) });
  }
  return list;
}

/**
 * One finding in the banner's words: { id, level, lead, text, short, buttons }.
 * short is the one-line form, or the full text when there's none.
 */
export function bannerMessage(finding, state, view = 'participant') {
  const { tfUsing, t } = forView(view);
  const key = messageKey(finding, state, view);
  const values = { ...messageValues(finding, state, view), holderPossessive: holderPossessive(state, view) };
  const text = tfUsing(`${key}.text`, values);
  const short = hasKey(`${key}.short`) ? tfUsing(`${key}.short`, values) : text;
  return {
    id: finding.id,
    level: finding.level,
    lead: t(`${key}.lead`),
    text,
    short,
    buttons: buttons(finding, state, view).map((b) => ({
      ...b,
      label: b.kind === 'next' ? t(`${key}.fixes.${b.id}`) : tfUsing(`${key}.fixes.${b.id}`, values),
    })),
  };
}

/**
 * The "Fixed" banner's words after a fix (sheet 21H): what changed, and what
 * else moved with it. before and after are the results either side of the fix.
 */
export function fixedMessage(finding, button, after, view = 'participant') {
  const { t, tf } = forView(view);
  const change = button.change;
  let text;
  const saleDate = change['plan.sale.date']
    // A same-day sale moves with its exercise (CLAUDE.md 7.11.1).
    ?? (finding.fix?.label === 'moveSale' ? change['plan.exercise.date'] : undefined);
  if (saleDate) {
    const sameDay = !('plan.sale.date' in change);
    const form144 = after.status === 'ok' && after.filings.items.some((i) => i.id === 'form144');
    const key = finding.id === 'coolingOff' ? 'coolingOffSaleMoved' : form144 ? 'saleMoved' : 'saleMovedNoForm144';
    text = tf(`banner.fixed.${sameDay ? `${key}SameDay` : key}`, { newDate: saleDate });
  } else if ('plan.exercise.date' in change && 'plan.exercise.enabled' in change) {
    text = tf('banner.fixed.exercisePlanned', { shares: change['plan.exercise.shares'], newDate: change['plan.exercise.date'] });
  } else if ('plan.exercise.date' in change) {
    text = tf('banner.fixed.exerciseMoved', { shares: change['plan.exercise.shares'], newDate: change['plan.exercise.date'] });
  } else if ('plan.exercise.shares' in change) {
    text = tf('banner.fixed.exerciseShares', { shares: change['plan.exercise.shares'] });
  } else if ('settings.whatIf.windows.voluntaryOrWithoutCause' in change) {
    const closes = after.status === 'ok' ? after.outcome.window?.closes : null;
    if (!closes) return null;
    text = tf('banner.fixed.windowLonger', { months: change['settings.whatIf.windows.voluntaryOrWithoutCause'].months, windowClose: closes });
  } else if ('grant.strike' in change) {
    text = tf('banner.fixed.priceSet', { price: change['grant.strike'] });
  } else {
    return null;
  }
  return { lead: t('banner.labels.fixedLead'), text };
}
