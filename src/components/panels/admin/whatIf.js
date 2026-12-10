// "Administrator tasks" (walkthrough pages 13 and 17, How It Works sheet
// 11): the administrator's What-if panel. Every step from the first event
// to the end of the lookback, dated and in order. Pure: the scenario and
// its results in, dated lines out.

import { forView } from '../../../lib/text.js';
import { holderPossessive } from '../../ConflictBanner/banner.js';
import { whatIfBand } from '../../Timeline/whatIfBand.js';
import { calendarLine } from '../filingsCalendar.js';
import { panelFromBand } from '../panel.js';

const P = 'bottomPanels.admin.whatIf';

// Who the tasks are about, in the lookback line.
function holderNoun(state, t) {
  const { type } = state.holder;
  return t(`${P}.holder.${type === 'employee' && state.settings.filings.section16 ? 'officer' : type}`);
}

const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);

/** The administrator's What-if panel. */
export function adminWhatIfPanel(state, results) {
  const view = 'admin';
  const { t, tf } = forView(view);
  const band = whatIfBand(state, results, view);
  const panel = { ...panelFromBand('whatIf', band, t(`${P}.title`)), calendar: [] };
  if (band.status === 'empty') return { ...panel, notes: [t(`${P}.empty`)] };
  if (band.status !== 'ok') return panel;

  const { outcome, accounting, tax, tx, filings } = results;
  const notModeled = [
    ...band.chips.filter((c) => c.id.startsWith('notModeled:')).map((c) => ({ id: c.id, label: c.title, text: c.sub })),
    ...band.notes,
  ];
  const lines = [];
  const add = (id, date, text, format = 'date') => lines.push(calendarLine(id, date, text, null, false, format));
  const cic = outcome.changeInControl;

  if (cic) {
    add('convertOptions', cic.closing, t(`${P}.tasks.convertOptions`));
    const conversion = filings.items.find((item) => item.id === 'form4Conversion' && item.status === 'ok');
    if (conversion && state.settings.filings.companyFilesForm4) {
      add('fileForm4Converted', conversion.due, tf(`${P}.tasks.fileForm4Converted`, { holderPossessive: holderPossessive(state, view) }));
    }
    if (cic.acceleration === 'single' && outcome.accelerated > 0) {
      add('recordAcceleration', cic.closing, tf(`${P}.tasks.recordSingleAcceleration`, { accelerated: outcome.accelerated }));
    }
  }

  if (outcome.lastDay) {
    const doubleTrigger = cic?.acceleration === 'double' && outcome.acceleratedOn === outcome.lastDay;
    if (doubleTrigger) {
      add('recordTermination', outcome.lastDay, tf(`${P}.tasks.recordAcceleration`, { accelerated: outcome.accelerated }));
    } else if (outcome.forfeited > 0) {
      add('recordTermination', outcome.lastDay, tf(`${P}.tasks.recordTermination`, { forfeited: outcome.forfeited }));
    }
    if (accounting?.status === 'ok' && accounting.reversal?.reversal > 0) {
      add('reverseExpense', outcome.lastDay, tf(`${P}.tasks.reverseExpense`, { reversal: accounting.reversal.reversal }));
    }
  }
  if (cic && outcome.acceleratedOn) add('recognizeRemaining', outcome.acceleratedOn, t(`${P}.tasks.recognizeRemaining`));

  if (outcome.window && outcome.kept > 0) {
    const notice = outcome.accelerated > 0 ? 'noticeAll' : 'sendNotice';
    add('sendNotice', outcome.lastDay, tf(`${P}.tasks.${notice}`, { shares: outcome.kept, windowClose: outcome.window.closes }), 'monthYear');
  }
  if (cic) add('run280G', outcome.acceleratedOn ?? cic.closing, t(`${P}.tasks.run280G`), 'monthYear');

  // An exercise inside the window is part of the event's work (page 13).
  const ex = tx.exercise;
  const inWindow = ex && outcome.window && ex.date >= outcome.window.opens && ex.date <= outcome.window.closes;
  if (inWindow && tax?.status === 'ok') {
    const withheld = tax.exercise.withheld.total;
    if (withheld > 0) add('processExercise', ex.date, tf(`${P}.tasks.processExercise`, { withheld, ficaEmployer: tax.exercise.employerFica.total }));
    const benefit = accounting?.status === 'ok' ? accounting.exercise : null;
    if (benefit && benefit.excessTaxBenefit !== 0) {
      const key = benefit.excessTaxBenefit > 0 ? 'bookExcessBenefit' : 'bookShortfall';
      add(key, ex.date, tf(`${P}.tasks.${key}`, { excessTaxBenefit: Math.abs(benefit.excessTaxBenefit) }));
    }
  }

  if (outcome.affiliateUntil) {
    const text = tf(`${P}.tasks.affiliateLookback`, { holder: holderNoun(state, t) });
    lines.push({ ...calendarLine('affiliateLookback', outcome.affiliateUntil, text), dateText: tf(`${P}.until`, { date: outcome.affiliateUntil }) });
  }

  // Whatever the plan leaves unexercised is cancelled when the window closes.
  const exercisedInWindow = inWindow ? ex.shares : 0;
  if (outcome.window && outcome.kept > exercisedInWindow) {
    add('cancelUnexercised', outcome.window.closes, t(`${P}.tasks.cancelUnexercised`));
  }

  const calendar = lines.sort(byDate);
  return { ...panel, calendar, notModeled: cic ? [...notModeled, { id: 'deal', label: t(`${P}.notModeledDeal`), text: null }] : notModeled };
}
