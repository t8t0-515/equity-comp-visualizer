// Rounding (CLAUDE.md 7.1). Compute in full precision and round only where the
// brief says, half up. Values are first cleaned to 9 decimals so float noise
// (3124.4999999999995) can't flip a true half.

export function roundHalfUp(x, decimals = 0) {
  const factor = 10 ** decimals;
  const scaled = Number((Math.abs(x) * factor).toFixed(9));
  const rounded = Math.floor(scaled + 0.5) / factor;
  return x < 0 ? -rounded : rounded;
}

/** Whole dollars, half up (CLAUDE.md 7.1.3). */
export const dollars = (x) => roundHalfUp(x, 0);

/** Cents, half up (CLAUDE.md 7.1.2). */
export const cents = (x) => roundHalfUp(x, 2);
