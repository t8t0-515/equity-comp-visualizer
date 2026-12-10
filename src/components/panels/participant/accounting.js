// "Your value vs. the company's cost" (How It Works sheet 9; Participant vs
// Admin screen 3): the participant's Accounting panel. Two numbers side by
// side and why they rarely match. Pure: the scenario and its results in, words
// and formatted amounts out.

import { money } from '../../../lib/format.js';
import { forView } from '../../../lib/text.js';
import { accountingBand } from '../../Timeline/accountingBand.js';
import { panelFromBand } from '../panel.js';

const P = 'bottomPanels.participant.accounting';

/** A card: { id, label, amount, how, tone }. */
const card = (id, label, amount, how, tone) => ({ id, label, amount, how, tone });

export function participantAccountingPanel(state, results) {
  const view = 'participant';
  const { t, tf } = forView(view);
  const band = accountingBand(state, results, view);
  const panel = panelFromBand('accounting', band, t(`${P}.title`));
  if (band.status !== 'ok') return panel;

  const fv = results.accounting.fairValue;
  const cards = [card('expense', t(`${P}.rows.expense`), money(fv.total), tf(`${P}.rows.expenseHow`, { options: state.grant.options, fairValue: fv.perOption }), 'accounting')];
  // The income comes from the Tax result, so it shows only when that has a number.
  if (results.tax.status === 'ok') {
    const ex = results.tx.exercise;
    cards.push(
      card('income', t(`${P}.rows.income`), money(results.tax.exercise.spread), tf(`${P}.rows.incomeHow`, { shares: ex.shares, spreadPerShare: ex.fmv - state.grant.strike }), 'tax'),
    );
  }
  return { ...panel, cards, notes: [t(`${P}.note`)] };
}
