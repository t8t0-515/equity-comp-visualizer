// "Baseline vs. with {event}" (walkthrough pages 11 and 15, How It Works
// sheet 11): the participant's What-if panel. The plan without the events
// beside the plan with them, in a few numbers. Pure: the scenario and its
// results in, rows out.

import { formatValue as fmt } from '../../../lib/format.js';
import { dollars } from '../../../lib/money.js';
import { forView } from '../../../lib/text.js';
import { yearOf } from '../../../engine/reference.js';
import { whatIfBand } from '../../Timeline/whatIfBand.js';
import { panelFromBand } from '../panel.js';

const P = 'bottomPanels.participant.whatIf';

// The events' name in the title and the column: one event by its type, a
// deal then a termination as page 15 words it, anything else as a set.
function eventsName(events) {
  const types = events.map((e) => e.type);
  if (types.length === 1) return types[0];
  if (types.length === 2 && types[0] === 'changeInControl' && types[1] === 'termination') return 'dealThenLetGo';
  return 'several';
}

// A row with a baseline and a with-the-events value, both already formatted.
const compareRow = (id, label, baseline, withEvents) => ({ id, label, values: [baseline, withEvents], kind: 'row', tag: null });

/** The participant's What-if panel. */
export function participantWhatIfPanel(state, results) {
  const view = 'participant';
  const { t, tf } = forView(view);
  const band = whatIfBand(state, results, view);
  const base = panelFromBand('whatIf', band, t(`${P}.titleEmpty`));
  if (band.status === 'empty') return { ...base, notes: [t(`${P}.empty`)] };
  if (band.status !== 'ok') return base;

  const { outcome, expiration } = results;
  // Events the tool doesn't model have no numbers (CLAUDE.md section 4); they show as notes.
  const notModeled = [
    ...band.chips.filter((c) => c.id.startsWith('notModeled:')).map((c) => ({ id: c.id, label: c.title, text: c.sub })),
    ...band.notes,
  ];
  if (outcome.events.length === 0) return { ...base, notModeled };

  const name = eventsName(outcome.events);
  const title = tf(`${P}.title`, { event: t(`${P}.eventName.${name}`) });
  // The corner header is blank on screen (walkthrough page 11) and named for screen readers.
  const columns = [t(`${P}.columns.figure`), t(`${P}.columns.baseline`), t(`${P}.columns.withEvent.${name}`)];
  const { options, strike } = state.grant;
  const lastVestYear = yearOf(results.schedule.tranches.at(-1).date);
  const lastDay = outcome.window?.closes ?? expiration;
  const rows = [];

  if (outcome.accelerated > 0) {
    // Page 15: the vest split into what the schedule gave and what sped up.
    rows.push(compareRow('vestedOnSchedule', t(`${P}.rows.vestedOnSchedule`), tf(`${P}.byYear`, { shares: options, year: lastVestYear }), fmt('shares', outcome.vestedOnSchedule)));
    rows.push(compareRow('accelerated', t(`${P}.rows.accelerated`), fmt('shares', 0), fmt('shares', outcome.accelerated)));
    rows.push(compareRow('forfeited', t(`${P}.rows.forfeited`), fmt('shares', 0), fmt('shares', outcome.forfeited)));
    rows.push(compareRow('lastDay', t(`${P}.rows.lastDay`), fmt('date', expiration), fmt('date', lastDay)));
  } else {
    // Page 11: four numbers.
    rows.push(compareRow('vest', t(`${P}.rows.vest`), fmt('shares', options), fmt('shares', outcome.kept)));
    rows.push(compareRow('forfeited', t(`${P}.rows.forfeited`), fmt('shares', 0), fmt('shares', outcome.forfeited)));
    rows.push(compareRow('lastDay', t(`${P}.rows.lastDay`), fmt('date', expiration), fmt('date', lastDay)));
    rows.push(compareRow('cashToExercise', t(`${P}.rows.cashToExercise`), fmt('exerciseCost', dollars(options * strike)), fmt('exerciseCost', dollars(outcome.kept * strike))));
  }

  return { ...base, title, columns, cornerHidden: true, rows, notes: incomeNote(state, outcome, tf), notModeled };
}

// What exercising every kept option would mean: at the deal price when
// there's a deal (page 15), else at the plan's FMV in the year it would
// happen inside the window (page 11).
function incomeNote(state, outcome, tf) {
  const { strike } = state.grant;
  const shares = outcome.kept;
  const deal = outcome.changeInControl?.dealPrice;
  if (deal != null && outcome.accelerated > 0) {
    const spread = dollars(shares * (deal - strike));
    if (spread <= 0) return [];
    const key = state.holder.type === 'employee' ? 'dealNote' : 'dealNoteNonEmployee';
    return [tf(`${P}.${key}`, { dealPrice: deal, shares, spread })];
  }
  const ex = state.plan.exercise;
  const income = dollars(shares * (ex.fmv - strike));
  if (!outcome.window || shares === 0 || income <= 0) return [];
  // The plan's exercise date, moved into the window when it falls outside.
  const { opens, closes } = outcome.window;
  const when = ex.date < opens ? opens : ex.date > closes ? closes : ex.date;
  return [tf(`${P}.incomeNote`, { fmvExercise: ex.fmv, shares, income, year: yearOf(when) })];
}
