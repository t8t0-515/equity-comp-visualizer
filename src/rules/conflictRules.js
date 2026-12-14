// Conflict checks (pipeline stage 7). Each entry reads results from earlier
// stages and returns findings in the one shape (CLAUDE.md section 4).
// Ids are keys in content.json: banner.messages for conflicts and warnings,
// details.topics for notices. Adding a check means adding one entry here.
// Rules import nothing.
//
// ctx: { state, r (results so far), blackoutOn(date), blackoutAppliesOn(date),
//        addMonths(date, n) (CLAUDE.md 7.2.3) }

const WINDOW_CITE = 'Plan terms: post-termination exercise window';

// The window the admin's "Try a {window} window" suggests (CLAUDE.md 7.11.7).
// A suggestion to try, not a rule: the plan sets the real window.
export const TRY_WINDOW_MONTHS = 12;

// Whether a 12-month voluntary or without-cause window would reach the
// exercise. For cause has no window to lengthen, and no window runs past
// the original expiration (7.7.3).
function tryWindowReaches({ state, r, addMonths }, exerciseDate) {
  if (r.outcome.terminationReason === 'forCause') return false;
  const current = state.settings.whatIf.windows.voluntaryOrWithoutCause;
  if (current && current.months != null && current.months >= TRY_WINDOW_MONTHS) return false;
  const closes = addMonths(r.outcome.lastDay, TRY_WINDOW_MONTHS);
  return exerciseDate <= closes && exerciseDate <= r.expiration;
}

// The lapse warning's fix (CLAUDE.md 7.11.7): with no exercise planned, plan
// one for every kept option on the day the window closes; with one in the
// window for fewer, exercise every kept option on its date. An exercise
// before the last day can't take more: version 1 has one exercise.
function lapseFix(r, ex, w) {
  const kept = r.outcome.kept;
  if (!ex) return { label: 'exercise', change: { 'plan.exercise.enabled': true, 'plan.exercise.date': w.closes, 'plan.exercise.shares': kept } };
  if (ex.date >= r.outcome.lastDay) return { label: 'exercise', change: { 'plan.exercise.shares': kept } };
  return null;
}

// Moving the sale (CLAUDE.md 7.5.7). A same-day sale is on the exercise date
// (7.11.1), so moving it moves the exercise; the sale's own date isn't used.
function moveSaleTo(r, date) {
  return r.tx.sameDaySale ? { 'plan.exercise.date': date } : { 'plan.sale.date': date };
}

export const conflictRules = [
  {
    id: 'saleInBlackout',
    level: 'conflict',
    check: ({ state, r, blackoutOn, blackoutAppliesOn }) => {
      const sale = r.tx.sale;
      if (!sale || !state.settings.filings.showWindows || !blackoutAppliesOn(sale.date)) return null;
      // A sale under a 10b5-1 plan past its cooling-off isn't blocked (open question 32).
      if (r.filings.coolingOff && sale.date >= r.filings.coolingOff.firstSaleDate) return null;
      const w = blackoutOn(sale.date);
      if (!w) return null;
      return {
        items: ['sale'],
        values: { saleDate: sale.date, blackoutStart: w.start, blackoutEnd: w.end, reopen: w.reopens },
        cite: 'Company insider trading policy',
        fix: { label: 'moveSale', change: moveSaleTo(r, w.reopens) },
      };
    },
  },
  {
    id: 'coolingOff',
    level: 'conflict',
    check: ({ state, r }) => {
      const c = r.filings.coolingOff;
      const sale = r.tx.sale;
      if (!c || !sale || !state.settings.filings.section16 || sale.date < c.adoptionDate || sale.date > c.through) return null;
      return {
        items: ['sale', 'tenb51'],
        values: { adoptionDate: c.adoptionDate, coolingOffEnds: c.through, saleDate: sale.date, report: c.report.kind, firstSaleDate: c.firstSaleDate },
        cite: c.cite,
        fix: { label: 'moveSale', change: moveSaleTo(r, c.firstSaleDate) },
      };
    },
  },
  {
    id: 'discountedOption',
    level: 'warning',
    check: ({ state }) => {
      const { strike, fmvAtGrant } = state.grant;
      if (!(strike < fmvAtGrant)) return null;
      return {
        items: ['grant'],
        values: { strike, fmvGrant: fmvAtGrant },
        cite: 'IRC §409A; Treas. Reg. §1.409A-1(b)(5)',
        fix: { label: 'setPrice', change: { 'grant.strike': fmvAtGrant } },
      };
    },
  },
  {
    id: 'exerciseAfterWindow',
    level: 'conflict',
    check: (ctx) => {
      const { r } = ctx;
      const w = r.outcome.window;
      const ex = r.tx.exercise;
      if (!w || !ex || ex.date <= w.closes) return null;
      const kept = r.outcome.kept;
      return {
        items: ['exercise', 'window'],
        values: {
          exerciseDate: ex.date,
          windowClose: w.closes,
          count: kept,
          shares: kept,
          // The admin's "Try a 12-month window", when that would reach the exercise.
          tryWindowMonths: tryWindowReaches(ctx, ex.date) ? TRY_WINDOW_MONTHS : null,
        },
        cite: WINDOW_CITE,
        // Exercise every kept option on the day the window closes (7.11.7).
        fix: kept > 0 ? { label: 'moveExercise', change: { 'plan.exercise.date': w.closes, 'plan.exercise.shares': kept } } : null,
      };
    },
  },
  {
    id: 'unexercisedWillLapse',
    level: 'warning',
    check: ({ r }) => {
      const w = r.outcome.window;
      if (!w) return null;
      const ex = r.tx.exercise;
      const exercisedInTime = ex && ex.date <= w.closes ? ex.shares : 0;
      const count = r.outcome.kept - exercisedInTime;
      if (count <= 0 || (ex && ex.date > w.closes)) return null; // the conflict above covers a late exercise
      return {
        items: ['window'],
        values: { count, windowClose: w.closes, shares: count },
        cite: WINDOW_CITE,
        fix: lapseFix(r, ex, w),
      };
    },
  },
  {
    // More options exercised than the events leave the holder (open question
    // 18, CLAUDE.md 7.11.7). An exercise after the window is the conflict above.
    id: 'exerciseMoreThanVested',
    level: 'conflict',
    check: ({ r }) => {
      const ex = r.tx.exercise;
      const available = r.outcome.exercisable;
      if (!ex || available == null || ex.shares <= available) return null;
      if (r.outcome.window && ex.date > r.outcome.window.closes) return null;
      return {
        items: ['exercise'],
        values: { exerciseDate: ex.date, shares: ex.shares, vested: available, count: available },
        cite: r.outcome.lastDay && ex.date >= r.outcome.lastDay ? WINDOW_CITE : 'Plan terms: vesting schedule',
        fix: available > 0 ? { label: 'useVested', change: { 'plan.exercise.shares': available } } : null,
      };
    },
  },
  {
    // IFRS 2 values each tranche on its own expected term; version 1 uses one
    // fair value for all of them, and says so (CLAUDE.md 7.6.14).
    id: 'ifrs2OneFairValue',
    level: 'notice',
    check: ({ state, r }) => {
      const a = r.accounting;
      if (state.settings.accounting.standard !== 'ifrs2' || !a || a.status !== 'ok' || r.schedule.tranches.length < 2) return null;
      return {
        items: ['accounting'],
        values: { fairValue: a.fairValue.perOption, expectedTerm: a.fairValue.expectedTermYears, count: r.schedule.tranches.length },
        cite: 'IFRS 2.B6 and IG11',
        fix: null,
      };
    },
  },
  {
    // The rules doc lists this as a warning; CLAUDE.md 7.9 makes it a notice.
    id: 'withholdingGap',
    level: 'notice',
    check: ({ r }) => {
      const t = r.tax;
      if (!t || t.status !== 'ok' || t.exercise.form !== 'W-2' || t.filing.extraAtFiling <= 0) return null;
      return {
        items: ['exercise'],
        values: { extraAtFiling: t.filing.extraAtFiling, federalAtBracket: t.filing.federalAtBracket, federalWithheld: t.exercise.withheld.federal },
        cite: 'Treas. Reg. §31.3402(g)-1',
        fix: null,
      };
    },
  },
];
