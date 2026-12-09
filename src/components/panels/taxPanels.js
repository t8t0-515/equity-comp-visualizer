// The Tax bottom panels (How It Works sheet 23, Participant vs Admin screens
// 1 and 5). The participant gets "Where the money goes"; the administrator
// gets the W-2 boxes, or the 1099-NEC for a director or consultant. Pure: the
// scenario and its results in, rows of words and formatted amounts out.
//
// A panel is { lens, title, columns, rows, notes, notModeled, footnote, error }.
// A row is { id, label, amount, kind, tag }: kind 'row', 'total' (the line
// the rows above add up to) or 'aside' (shown under the total, not in it).

import { rulesForYear, yearOf } from '../../engine/reference.js';
import { addCalendarDays } from '../../lib/dates.js';
import { money } from '../../lib/format.js';
import { forView } from '../../lib/text.js';
import { taxBand } from '../Timeline/taxBand.js';

const EMPLOYEE = 'employee';
const P = 'bottomPanels.participant.tax';
const A = 'bottomPanels.admin.tax';

const row = (id, label, amount, kind = 'row', tag = null) => ({ id, label, amount, kind, tag });

// What every panel starts from: the band's notes, its projected years, and
// whether there are numbers to show at all (CLAUDE.md section 4).
function base(state, results, view, title) {
  const band = taxBand(state, results, view);
  return {
    band,
    panel: {
      lens: 'tax',
      title,
      columns: null,
      rows: [],
      notes: [],
      notModeled: band.status === 'notModeled' ? band.notes : [],
      footnote: band.projected,
      error: band.error,
    },
  };
}

/** "Where the money goes" (sheet 23A to D). */
export function participantTaxPanel(state, results) {
  const view = 'participant';
  const { t, tf } = forView(view);
  const { band, panel } = base(state, results, view, t(`${P}.title`));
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

/** The W-2 boxes for the exercise (screen 5), or the 1099-NEC (sheet 23E). */
export function adminTaxPanel(state, results) {
  const view = 'admin';
  const { t, tf } = forView(view);
  const employee = state.holder.type === EMPLOYEE;
  const title = employee ? t(`${A}.title`) : t(`${A}.nec.title`);
  const { band, panel } = base(state, results, view, title);
  if (band.status === 'empty') return { ...panel, notes: [band.prompt.text] };
  if (band.status !== 'ok') return panel;

  const ex = results.tax.exercise;
  const { by } = results.tax.forms.income;

  if (!employee) {
    const holderRole = t(`${A}.nec.roles.${state.holder.type}`);
    const none = t(`${A}.nec.rows.none`);
    return {
      ...panel,
      rows: [
        row('box1', t(`${A}.nec.rows.box1`), money(ex.spread)),
        row('federal', t(`${A}.nec.rows.federal`), none),
        row('fica', t(`${A}.nec.rows.fica`), none),
        row('employerFica', t(`${A}.nec.rows.employerFica`), none),
        row('furnish', tf(`${A}.nec.rows.furnish`, { holderRole }), tf('chips.tax.admin.furnishW2.sub', { w2Date: by })),
      ],
      notes: [tf(`${A}.nec.note`, { holderRole, income: ex.spread })],
    };
  }

  const w = ex.withheld;
  const ssWages = w.socialSecurity > 0 ? ex.spread : 0;
  const pair = (wages, tax) => tf(`${A}.pair`, { wages, tax });
  return {
    ...panel,
    columns: [t(`${A}.columns.box`), t(`${A}.columns.amount`)],
    rows: [
      row('box1', t(`${A}.rows.box1`), money(ex.spread)),
      row('box2', t(`${A}.rows.box2`), money(w.federal)),
      row('box3and4', t(`${A}.rows.box3and4`), pair(ssWages, w.socialSecurity)),
      row('box5and6', t(`${A}.rows.box5and6`), pair(ex.spread, w.medicare + w.additionalMedicare)),
      row('box12V', t(`${A}.rows.box12V`), money(ex.spread)),
    ],
    notes: [t(`${A}.note`)],
  };
}

/** The Tax panel for a view. */
export const taxPanel = (state, results, view) => (view === 'admin' ? adminTaxPanel(state, results) : participantTaxPanel(state, results));
