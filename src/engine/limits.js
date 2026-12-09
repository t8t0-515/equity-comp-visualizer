// Limits that depend on the scenario (CLAUDE.md section 4). FIELD_LIMITS in
// validation.js and the field registry name these helpers; stage 2 enforces
// the same rules, and the Settings editor shows them as hints ("Up to 2,083").

import { vestedOn } from './vesting.js';

/**
 * Options vested on the exercise date: the most that can be exercised. Read
 * from a run's schedule, so it's null when that run stopped before building
 * one (an input error) or when no exercise is planned.
 */
export function vestedOnExerciseDate(state, results) {
  if (!state.plan.exercise.enabled || !results?.schedule) return null;
  return vestedOn(results.schedule, state.plan.exercise.date);
}

/**
 * Shares held on the sale date: every share exercised, since nothing is sold
 * or withheld at exercise yet (CLAUDE.md 7.11.1). Sell-to-cover and net
 * exercise will make it fewer once 7.10.1 is settled.
 */
export function heldOnSaleDate(state) {
  return state.plan.exercise.enabled ? state.plan.exercise.shares : 0;
}

/**
 * Whether the sale is every share held (CLAUDE.md 7.11.1): the reader's own
 * setting, which a same-day sale forces on without changing state.
 */
export function sellsAllHeld(state) {
  return state.plan.sale.allExercised === true || state.plan.exercise.method === 'sameDaySale';
}

/**
 * Whether the sale is its own transaction, with its own date and price. A
 * same-day sale isn't: it sells on the exercise date at the FMV at exercise,
 * and the sale's own date and price are kept but not used (CLAUDE.md 7.11.1).
 */
export function separateSale(state) {
  const { exercise, sale } = state.plan;
  return exercise.enabled && sale.enabled && exercise.method !== 'sameDaySale';
}

/**
 * Shares sold on the sale date. Stage 4 calculates it and it's never stored:
 * every share held, or the reader's own number while "all exercised" is off.
 */
export function sharesSold(state) {
  return sellsAllHeld(state) ? heldOnSaleDate(state) : state.plan.sale.shares;
}
