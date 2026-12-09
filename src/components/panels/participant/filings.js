// "Your filing calendar" (Participant vs Admin screen 2, How It Works sheet
// 23): the participant's Filings panel. Each form the participant answers
// for, by date. Pure: the scenario and its results in, dated lines out.

import { forView } from '../../../lib/text.js';
import { filingsBand } from '../../Timeline/filingsBand.js';
import { calendarLine, saleInBlackout } from '../filingsCalendar.js';
import { panelFromBand } from '../panel.js';

const P = 'bottomPanels.participant.filings';

/** "Your filing calendar": Form 4s by due date, Form 144 by the sale date. */
export function participantFilingsPanel(state, results) {
  const view = 'participant';
  const { t } = forView(view);
  const band = filingsBand(state, results, view);
  const panel = { ...panelFromBand('filings', band, t(`${P}.title`)), calendar: [] };
  if (band.status === 'empty') {
    const notes = [t(`${P}.empty.text`)];
    if (!state.settings.filings.showWindows) notes.push(t(`${P}.empty.tip`));
    return { ...panel, title: t(`${P}.empty.title`), notes };
  }
  if (band.status !== 'ok') return panel;

  const blocked = saleInBlackout(results);
  const calendar = [];
  for (const item of results.filings.items) {
    if (item.status !== 'ok') continue;
    if (item.form === 'form4' && item.id in FORM4_ROWS) {
      calendar.push(calendarLine(item.id, item.due, t(`${P}.rows.${item.id}`)));
    } else if (item.form === 'form144' && results.filings.form144?.status === 'required') {
      calendar.push(calendarLine('form144', item.date, t(`${P}.rows.form144`), blocked ? t(`${P}.rows.inBlackout`) : null, blocked));
    }
  }
  calendar.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return { ...panel, calendar };
}

const FORM4_ROWS = { form4Grant: true, form4Exercise: true, form4Sale: true, form4ExerciseAndSale: true };
