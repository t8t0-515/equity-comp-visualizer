// "Where the money goes" (How It Works sheet 23A to D, Participant vs Admin
// screen 1): the participant's Tax panel. Pure: the scenario and its results
// in, rows of words and formatted amounts out.

import { rulesForYear, yearOf } from '../../../engine/reference.js';
import { addCalendarDays } from '../../../lib/dates.js';
import { money } from '../../../lib/format.js';
import { forView } from '../../../lib/text.js';
import { taxBand } from '../../Timeline/taxBand.js';
import { panelFromBand, row } from '../panel.js';

const EMPLOYEE = 'employee';
const P = 'bottomPanels.participant.tax';

/** "Where the money goes" (sheet 23A to D). */
export function participantTaxPanel(state, results) {
  const view = 'participant';
  const { t, tf } = forView(view);
  const band = taxBand(state, results, view);
  const panel = panelFromBand('tax', band, t(`${P}.title`));
  if (band.status === 'empty') return { ...panel, notes: [band.prompt.text] };
  if (band.status !== 'ok') return panel;

  const { tax, tx } = results;
  const ex = tax.exercise;
  const sale = tax.sale;
  const p = state.settings.tax.participant;
  const employee = state.holder.type === EMPLOYEE;
  const rows = [];

  if (sale) rows.push(row('proceeds', tf(`${P}.rows.proceeds`, { shares: tx.sale.shares, salePrice: tx.sale.price }), money(sale.proceeds)));
  rows.push(
    row(
      'exerciseCost',
      tx.sameDaySale ? t(`${P}.rows.exerciseCostFromSale`) : tf(`${P}.rows.exerciseCost`, { shares: tx.exercise.shares, strike: state.grant.strike }),
      money(-tax.exerciseCost),
    ),
  );
  if (employee) {
    rows.push(row('withheld', tf(`${P}.rows.withheld`, { supplementalRate: ex.federalRate }), money(-ex.withheld.total)));
    rows.push(row('extraAtFiling', tf(`${P}.rows.extraAtFiling`, { bracket: p.bracket, supplementalRate: ex.federalRate }), money(-tax.filing.extraAtFiling)));
  } else {
    rows.push(row('extraAtFiling', tf(`${P}.rows.federalAtFiling`, { bracket: p.bracket }), money(-tax.filing.extraAtFiling)));
  }

  if (sale) {
    const niitRate = rulesForYear(yearOf(tx.sale.date)).values.niitRate;
    let key = 'gainTaxNone';
    if (sale.gain > 0) key = `${sale.longTerm ? 'gainTax' : 'gainTaxShortTerm'}${p.niit ? '' : 'NoNiit'}`;
    rows.push(row('gainTax', tf(`${P}.rows.${key}`, { ltRate: p.ltRate, bracket: p.bracket, niitRate }), money(-sale.gainTax.total)));
    rows.push(row('net', t(`${P}.rows.net`), money(tax.cash.net), 'total'));
  }

  // State tax is its own estimate, outside the net (CLAUDE.md 7.4.6).
  if (tax.state) {
    rows.push(row('stateTax', tf(`${P}.rows.stateTax`, { stateRate: p.stateRate }), money(-tax.state.total), 'aside', t(`${P}.notInNet`)));
  }

  const notes = [];
  const { cashNeeded } = tax.cash;
  if (tx.sameDaySale) notes.push(t(`${P}.cashNeededNone`));
  else notes.push(tf(employee ? `${P}.cashNeeded` : `${P}.cashNeededPriceOnly`, { cashNeeded }));
  if (!employee) notes.push(tf(`${P}.selfEmployment`, { income: ex.spread }));
  if (!sale) notes.push(tf(`${P}.noSale`, { costBasis: tax.costBasis }));
  else if (sale.longTermAlternative) {
    // "Selling after" the anniversary: long-term starts the day after (7.2.12).
    const longTermDate = addCalendarDays(sale.longTermAlternative.saleDate, -1);
    notes.push(tf(`${P}.longTermTip`, { longTermDate, difference: sale.longTermAlternative.saving }));
  } else if (sale.gain < 0) notes.push(tf(`${P}.lossNote`, { gain: sale.capitalLoss }));

  return { ...panel, rows, notes };
}
