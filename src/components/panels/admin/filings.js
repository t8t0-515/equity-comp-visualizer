// "Compliance checklist" (Participant vs Admin screen 6, How It Works sheet
// 23): the administrator's Filings panel. The company's tasks, by date.
// Pure: the scenario and its results in, dated lines out.

import { forView } from '../../../lib/text.js';
import { holderPossessive } from '../../ConflictBanner/banner.js';
import { filingsBand } from '../../Timeline/filingsBand.js';
import { calendarLine, saleInBlackout } from '../filingsCalendar.js';
import { panelFromBand } from '../panel.js';

const P = 'bottomPanels.admin.filings';
const PROXY_ROW = { sct: 'proxySct', outstanding: 'proxyOutstanding', exercises: 'proxyExercises' };

/** "Compliance checklist": what the company does, and when. */
export function adminFilingsPanel(state, results) {
  const view = 'admin';
  const { t, tf } = forView(view);
  const band = filingsBand(state, results, view);
  const panel = { ...panelFromBand('filings', band, t(`${P}.title`)), calendar: [] };
  if (band.status === 'empty') return { ...panel, notes: [t(`${P}.empty`)] };
  if (band.status !== 'ok') return panel;

  const f = state.settings.filings;
  const { filings } = results;
  const blocked = saleInBlackout(results);
  const calendar = [];

  // Item 402(x) and the proxy rows: a named executive officer only (7.5.5, 7.5.6).
  if (filings.proxy) {
    const timing = filings.proxy.grantTiming;
    const tag = timing.flagged ? tf(`${P}.rows.item402xFlagged`, { report: timing.report.kind }) : null;
    calendar.push(calendarLine('item402x', state.grant.date, t(`${P}.rows.item402x`), tag, timing.flagged, 'monthYear'));
    const fair = results.accounting?.status === 'ok' ? results.accounting.fairValue : null;
    for (const r of filings.proxy.rows) {
      const key = r.table === 'sct' && !fair ? 'proxySctNoAmount' : PROXY_ROW[r.table];
      calendar.push(calendarLine(r.id, r.date, tf(`${P}.rows.${key}`, { totalExpense: fair?.total ?? 0, year: r.year })));
    }
  }

  // Form 4s the company files for the holder; the sale goes through pre-clearance first.
  for (const item of filings.items) {
    if (item.status !== 'ok') continue;
    const isSale = item.id === 'form4Sale' || item.id === 'form4ExerciseAndSale';
    if (item.form === 'form4' && isSale && f.preClearance) {
      const key = f.companyFilesForm4 ? 'preClearanceSale' : 'preClearanceOnly';
      calendar.push(calendarLine('preClearance', item.date, t(`${P}.rows.${key}`), null, blocked, 'monthYear'));
    } else if (item.form === 'form4' && f.companyFilesForm4 && item.id !== 'form4Conversion') {
      calendar.push(calendarLine(item.id, item.due, t(`${P}.rows.${item.id}`)));
    } else if (item.form === 'form144' && filings.form144?.status === 'required') {
      calendar.push(calendarLine('form144', item.date, tf(`${P}.rows.form144`, { holderPossessive: holderPossessive(state, view) })));
    }
  }
  calendar.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return { ...panel, calendar };
}
