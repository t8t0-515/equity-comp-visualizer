// What the Accounting side panel shows beside its fields (Participant vs
// Admin screens 3 and 7, Settings editor groups sheet 7): how the expense is
// spread, the fair value the model gives, and, after a termination under
// forfeitures as they occur, what an estimate would do instead. Pure: the
// scenario and its results in, words out. Values come from the results, so a
// locked setting reads as the value the rule forces.

import { differenceInCalendarMonths, parseISO } from 'date-fns';
import { money2 } from '../../lib/format.js';
import { forView } from '../../lib/text.js';

const L = 'lensSettings.accounting';

/**
 * Returns { rows: [{ id, label, value }], fairValue: { perOption, line } | null,
 * estimateHint } or null when there's no fair value to show (an input error,
 * or a model that isn't built).
 */
export function accountingSummary(state, results, view) {
  if (results?.status !== 'ok' || results.accounting?.status !== 'ok') return null;
  const { t, tf } = forView(view);
  const a = results.accounting;
  const fv = a.fairValue;
  const rows = [];
  if (view === 'participant') {
    // The service period, grant date to last vest, in years (CLAUDE.md 7.6.3).
    const months = differenceInCalendarMonths(parseISO(a.serviceEnds), parseISO(state.grant.date));
    const years = Math.round((months / 12) * 10) / 10;
    rows.push({ id: 'spreadOver', label: t(`${L}.spreadOver.label`), value: tf(`${L}.spreadOver.${a.attribution}`, { years }) });
  }
  const reversal = a.reversal && a.forfeitures === 'asOccur' && view === 'admin' ? a.reversal.reversal : null;
  return {
    rows,
    fairValue: {
      label: t(`${L}.fairValue.label`),
      perOption: money2(fv.perOption),
      line: tf(`${L}.fairValueLine`, { options: state.grant.options, totalExpense: fv.total }),
    },
    estimateHint: reversal ? tf(`${L}.estimateHint`, { reversal }) : null,
  };
}
