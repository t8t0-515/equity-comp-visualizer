// "W-2 and payroll for the exercise" (Participant vs Admin screen 5), or the
// 1099-NEC panel for a director or consultant (How It Works sheet 23E): the
// administrator's Tax panel. Pure: the scenario and its results in, rows of
// words and formatted amounts out.

import { money } from '../../../lib/format.js';
import { forView } from '../../../lib/text.js';
import { taxBand } from '../../Timeline/taxBand.js';
import { panelFromBand, row } from '../panel.js';

const EMPLOYEE = 'employee';
const A = 'bottomPanels.admin.tax';

/** The W-2 boxes for the exercise (screen 5), or the 1099-NEC (sheet 23E). */
export function adminTaxPanel(state, results) {
  const view = 'admin';
  const { t, tf } = forView(view);
  const employee = state.holder.type === EMPLOYEE;
  const title = employee ? t(`${A}.title`) : t(`${A}.nec.title`);
  const band = taxBand(state, results, view);
  const panel = panelFromBand('tax', band, title);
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
