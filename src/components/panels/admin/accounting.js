// "Journal entries" (How It Works sheet 9; Participant vs Admin screens 7 and
// 8): the administrator's Accounting panel. The selected quarter's expense and
// deferred tax entries, then the entries for the events that change the
// books, in date order: a termination's reversal, the exercise, and the
// write-off when vested options expire. Pure: the scenario, its results and
// the selection in, words and formatted amounts out.

import { dollars } from '../../../lib/money.js';
import { shares as grouped } from '../../../lib/format.js';
import { forView, lookup } from '../../../lib/text.js';
import { accountingBand, barId } from '../../Timeline/accountingBand.js';
import { chipSelection } from '../../Timeline/taxBand.js';
import { panelFromBand } from '../panel.js';
import { date as formatDate } from '../../../lib/format.js';

const A = 'bottomPanels.admin.accounting';
const E = `${A}.entries`;

// Amounts read as whole dollars with no sign, as on the wireframes ("1,146").
const amount = (x) => grouped(dollars(x));

/** One line of an entry: debits first, credits indented under them. */
const debit = (account, x) => ({ account, debit: amount(x), credit: null });
const credit = (account, x) => ({ account, debit: null, credit: amount(x) });

/**
 * The quarter the panel shows: the selected bar's, or else the last quarter
 * ending before the exercise, or the last quarter of expense (screen 7 shows
 * Q4 2027 for a Mar 2, 2028 exercise).
 */
export function journalQuarter(results, selection) {
  const { quarters } = results.accounting;
  const picked = quarters.find((q) => selection === chipSelection('accounting', barId(q)));
  if (picked) return picked;
  const ex = results.accounting.exercise;
  const before = ex ? quarters.filter((q) => q.end < ex.date) : [];
  return before.at(-1) ?? quarters.at(-1);
}

// An entry that posts in either direction: a positive amount debits the
// first account, a negative one the second.
function twoWay(id, when, accounts, x) {
  const [dr, cr] = x >= 0 ? accounts : [...accounts].reverse();
  return { id, when, lines: [debit(dr, Math.abs(x)), credit(cr, Math.abs(x))] };
}

export function adminAccountingPanel(state, results, selection = null) {
  const view = 'admin';
  const { t, tf } = forView(view);
  const band = accountingBand(state, results, view);
  const panel = panelFromBand('accounting', band, t(`${A}.title`));
  if (band.status !== 'ok') return panel;

  const a = results.accounting;
  const words = (key) => lookup(`${E}.${key}`);
  const entries = [];

  // The quarter's accrual. A reversal in the quarter posts as its own entry,
  // so the accrual leaves it out, and so does the deferred tax.
  const q = journalQuarter(results, selection);
  const quarter = tf('timeline.bars.quarterName', { n: q.quarter, year: q.fiscalYear });
  const inQuarter = (date) => date >= q.start && date <= q.end;
  const reversal = a.reversal && a.reversal.reversal !== 0 ? a.reversal : null;
  const dtaReversal = reversal && inQuarter(reversal.date) ? reversal.deferredTaxReversal : 0;
  if (q.accrual !== 0) entries.push(twoWay('quarterlyExpense', quarter, [words('quarterlyExpense.debit'), words('quarterlyExpense.credit')], q.accrual));
  const dtaAccrual = q.deferredTax + dtaReversal;
  if (dtaAccrual !== 0) entries.push(twoWay('quarterlyDta', quarter, [words('quarterlyDta.debit'), words('quarterlyDta.credit')], dtaAccrual));

  // The events, in date order.
  const dated = [];
  if (reversal) {
    const when = formatDate(reversal.date);
    dated.push({ date: reversal.date, entry: twoWay('reversal', when, [words('reversal.debit'), words('reversal.credit')], reversal.reversal) });
    if (reversal.deferredTaxReversal !== 0) {
      dated.push({ date: reversal.date, entry: twoWay('dtaReversal', when, [words('dtaReversal.debit'), words('dtaReversal.credit')], reversal.deferredTaxReversal) });
    }
  }
  const ex = a.exercise;
  if (ex) {
    const when = formatDate(ex.date);
    const eq = ex.entries.equity;
    dated.push({
      date: ex.date,
      entry: {
        id: 'exercise',
        when,
        lines: [debit(words('exercise.debit')[0], eq.debit.cash), debit(words('exercise.debit')[1], eq.debit.apicStockOptions), credit(words('exercise.credit'), eq.credit.commonStockAndApic)],
      },
    });
    // The excess goes to income tax expense under US GAAP and to equity under
    // IAS 12; a shortfall is a debit (7.6.9).
    const tx = ex.entries.tax;
    const excessAccount = ex.excessTo === 'equity' ? words('exerciseTax.creditEquity') : words('exerciseTax.credit')[1];
    const lines = [debit(words('exerciseTax.debit'), tx.debit.incomeTaxesPayable)];
    if (ex.excessTaxBenefit < 0) lines.push(debit(ex.excessTo === 'equity' ? excessAccount : words('exerciseTax.debitShortfall'), -ex.excessTaxBenefit));
    lines.push(credit(words('exerciseTax.credit')[0], tx.credit.deferredTaxAsset));
    if (ex.excessTaxBenefit > 0) lines.push(credit(excessAccount, ex.excessTaxBenefit));
    dated.push({ date: ex.date, entry: { id: 'exerciseTax', when, lines } });
  }
  if (a.expiry && a.expiry.dtaWriteOff !== 0) {
    dated.push({ date: a.expiry.date, entry: twoWay('dtaWriteOff', formatDate(a.expiry.date), [words('dtaWriteOff.debit'), words('dtaWriteOff.credit')], a.expiry.dtaWriteOff) });
  }
  dated.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
  entries.push(...dated.map((d) => d.entry));

  const notes = [];
  if (ex) {
    const book = dollars(ex.bookExpense);
    const deduction = results.tax.exercise.spread;
    notes.push(
      tf(`${A}.excessLine`, { deduction, bookExpense: book, excessAmount: deduction - book, corporateRate: state.settings.tax.corporateRate, excessTaxBenefit: ex.excessTaxBenefit }),
      t(`${A}.excessWhere`),
    );
  }
  if (a.expiry && reversal) notes.push(tf(`${A}.expiredNote`, { vestedValue: reversal.vestedValue }));
  if (!selection?.startsWith('accounting:q')) notes.push(t(`${A}.quarterHint`));

  return {
    ...panel,
    journal: {
      columns: ['when', 'account', 'debit', 'credit'].map((c) => t(`${A}.columns.${c}`)),
      entries,
    },
    notes,
  };
}
