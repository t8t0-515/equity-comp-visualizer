// Scenario values the wiki's articles and exhibits share. Pure: the state and
// its results in, raw values out, formatted later by content.json's
// placeholders.

import { yearOf } from '../../engine/reference.js';

/** The exercise's tax facts, or null when there's no exercise to describe. */
export function exerciseValues(state, results) {
  const { tax, tx } = results;
  if (!tx?.exercise) return null;
  // Withholding the tool doesn't model shows no number for the exercise
  // (section 4): not the spread, not the withholding.
  if (tax?.status === 'notModeled') return { notModeled: true };
  if (tax?.status !== 'ok' || !tax.exercise) return null;
  const ex = tax.exercise;
  return {
    shares: tx.exercise.shares,
    exerciseDate: tx.exercise.date,
    fmvExercise: tx.exercise.fmv,
    strike: state.grant.strike,
    spread: ex.spread,
    year: yearOf(tx.exercise.date),
    exerciseCost: tax.exerciseCost,
    costBasis: tax.costBasis,
    federalWithheld: ex.withheld.federal,
    ssTax: ex.withheld.socialSecurity,
    // Box 6 includes any Additional Medicare Tax (W-2 instructions).
    medicareTax: ex.withheld.medicare + ex.withheld.additionalMedicare,
    addlMedicareTax: ex.withheld.additionalMedicare,
    w2Date: tax.forms?.income?.by,
    notModeled: ex.notModeled.length > 0,
    // Rates from a later year's file are labeled as projected (7.2.13).
    fromYear: tax.projectedFrom ?? null,
  };
}
