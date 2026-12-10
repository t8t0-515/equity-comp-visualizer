// Form exhibits (CLAUDE.md 7.12.6): HTML recreations of the parts of a form an
// article explains, filled from the current scenario's results. Pure: the
// term, the scenario and its results in, words and values out.
//
// An exhibit is { kind, heading, ... }. When the scenario has no form to show,
// it is { kind, heading, none } with the reason in words, never an empty form.

import { forView } from '../../lib/text.js';
import { exerciseValues } from './values.js';

const W2 = 'wiki.exhibits.w2';

// The boxes the W-2 exhibit fills, in the form's own order. Each names the
// value it adds, or null when the exercise adds nothing to it.
function w2Boxes(values, underSSWageBase) {
  const addl = values.addlMedicareTax > 0;
  return [
    { box: '1', amount: values.spread, callout: '1' },
    { box: '2', amount: values.federalWithheld, callout: '2' },
    { box: '3', amount: underSSWageBase ? values.spread : null, callout: underSSWageBase ? '3' : '3over' },
    { box: '4', amount: underSSWageBase ? values.ssTax : null, callout: underSSWageBase ? '4' : '4over' },
    { box: '5', amount: values.spread, callout: '5' },
    { box: '6', amount: values.medicareTax, callout: addl ? '6addl' : '6' },
    { box: '12a', amount: values.spread, code: 'V', callout: '12a' },
  ];
}

const IDENTITY = ['a', 'b', 'c', 'd', 'e', 'f'];

/**
 * The sample W-2 for the exercise. Returns { kind: 'w2', heading, none } when
 * there's nothing to fill, else { kind, heading, label, stamp, formName, year,
 * identity: [{ box, label, value }], boxes: [{ box, label, amount, code,
 * codeLabel, callout }], projected, edition, calloutsHeading }. Amounts are
 * formatted; a box the exercise adds nothing to reads "Adds nothing".
 */
export function w2Exhibit(state, results, view) {
  const { t, tf, tfUsing } = forView(view);
  const heading = t(`${W2}.heading`);
  const none = (reason) => ({ kind: 'w2', heading, none: t(`${W2}.none.${reason}`) });

  if (results.status !== 'ok') return none('notShown');
  const values = exerciseValues(state, results);
  if (!values) return none('noExercise');
  if (values.notModeled) return none('notModeled');
  if (state.holder.type !== 'employee') return none('nonEmployee');

  const boxes = w2Boxes(values, state.settings.tax.underSSWageBase).map((b) => ({
    box: b.box,
    label: t(`${W2}.boxes.${b.box}`),
    amount: b.amount === null ? t(`${W2}.nothing`) : tf(`${W2}.amount`, { amount: b.amount }),
    adds: b.amount !== null,
    code: b.code ?? null,
    codeLabel: b.code ? t(`${W2}.boxes.code`) : null,
    callout: tfUsing(`${W2}.callouts.${b.callout}`, values),
  }));

  return {
    kind: 'w2',
    heading,
    label: tf(`${W2}.label`, { year: values.year }),
    stamp: t(`${W2}.stamp`),
    formName: t(`${W2}.formName`),
    year: tf(`${W2}.formYear`, { year: values.year }),
    identity: IDENTITY.map((box) => ({
      box,
      label: t(`${W2}.boxes.${box}`),
      // The control number is the employer's own; the sample leaves it empty.
      value: box === 'd' ? '' : t(`${W2}.sample`),
    })),
    boxes,
    projected: values.fromYear ? tf('wiki.projected', { year: values.year, fromYear: values.fromYear }) : null,
    edition: t(`${W2}.edition`),
    calloutsHeading: t(`${W2}.calloutsHeading`),
  };
}

const EXHIBITS = {
  'W-2 Box 12 code V': w2Exhibit,
};

/** The exhibit an article shows, or null when it has none. */
export function exhibitFor(term, state, results, view) {
  return EXHIBITS[term]?.(state, results, view) ?? null;
}
