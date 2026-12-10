// Conflict checks (pipeline stage 7). Each entry reads results from earlier
// stages and returns findings in the one shape (CLAUDE.md section 4).
// Ids are keys in content.json: banner.messages for conflicts and warnings,
// details.topics for notices. Adding a check means adding one entry here.
// Rules import nothing.
//
// ctx: { state, r (results so far), blackoutOn(date), blackoutAppliesOn(date),
//        baselineVestedOn(date), sellsAllHeld }

const WINDOW_CITE = 'Plan terms: post-termination exercise window';

// A fix that sets the exercise to a number of shares, with any other change
// it needs. The reader's own number of shares sold follows it down, so the
// fix never leaves a sale of more than is held (CLAUDE.md 7.11.1). Stage 2
// checks the exercise against the baseline schedule only, so a count the
// baseline hasn't vested by the exercise date offers no fix: an accelerated
// count is the case (open question 56).
function exerciseFix({ state, baselineVestedOn, sellsAllHeld }, label, change, shares) {
  const date = change['plan.exercise.date'] ?? state.plan.exercise.date;
  if (shares > baselineVestedOn(date)) return null;
  const all = { ...change, 'plan.exercise.shares': shares };
  if (state.plan.sale.enabled && !sellsAllHeld && state.plan.sale.shares > shares) all['plan.sale.shares'] = shares;
  return { label, change: all };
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
        fix: { label: 'moveSale', change: { 'plan.sale.date': w.reopens } },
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
        fix: { label: 'moveSale', change: { 'plan.sale.date': c.firstSaleDate } },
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
    // An exercise a termination leaves after its window closes (CLAUDE.md
    // 7.7.5). The fix writes the window's last day and the kept count (7.7.6).
    id: 'exerciseAfterWindow',
    level: 'conflict',
    check: (ctx) => {
      const { r } = ctx;
      const w = r.outcome.window;
      const ex = r.tx.exercise;
      const kept = r.outcome.kept;
      if (!w || !ex || ex.date <= w.closes || kept === 0) return null;
      return {
        items: ['exercise', 'window'],
        values: { exerciseDate: ex.date, windowClose: w.closes, count: kept, shares: kept },
        cite: WINDOW_CITE,
        fix: exerciseFix(ctx, 'moveExercise', { 'plan.exercise.date': w.closes }, kept),
      };
    },
  },
  {
    // An exercise after the last day, inside the window, for more options
    // than the termination keeps: 2,000 planned, 1,666 kept (CLAUDE.md 7.7.5).
    // An exercise on or before the last day is checked by stage 2.
    id: 'exerciseMoreThanKept',
    level: 'conflict',
    check: (ctx) => {
      const { r } = ctx;
      const w = r.outcome.window;
      const ex = r.tx.exercise;
      const kept = r.outcome.kept;
      if (!w || !ex || ex.date <= w.opens || ex.date > w.closes || ex.shares <= kept || kept === 0) return null;
      return {
        items: ['exercise'],
        values: { exerciseDate: ex.date, exercised: ex.shares, count: kept, shares: kept, lastDay: w.opens },
        cite: WINDOW_CITE,
        fix: exerciseFix(ctx, 'useKept', {}, kept),
      };
    },
  },
  {
    // A termination that keeps nothing, with an exercise planned after the
    // last day: every option was forfeited (CLAUDE.md 7.3.3, 7.7.5).
    id: 'nothingKept',
    level: 'conflict',
    check: ({ r }) => {
      const w = r.outcome.window;
      const ex = r.tx.exercise;
      if (!w || !ex || ex.date <= w.opens || r.outcome.kept > 0) return null;
      return {
        items: ['exercise'],
        values: { exerciseDate: ex.date, lastDay: w.opens, forfeited: r.outcome.forfeited },
        cite: WINDOW_CITE,
        fix: { label: 'removeExercise', change: { 'plan.exercise.enabled': false } },
      };
    },
  },
  {
    id: 'unexercisedWillLapse',
    level: 'warning',
    check: (ctx) => {
      const { state, r } = ctx;
      const w = r.outcome.window;
      if (!w) return null;
      const ex = r.tx.exercise;
      const exercisedInTime = ex && ex.date <= w.closes ? ex.shares : 0;
      const count = r.outcome.kept - exercisedInTime;
      // The conflicts above cover a late exercise or one for too many options.
      if (count <= 0 || (ex && ex.date > w.closes)) return null;
      // Version 1 has one exercise, so the fix plans one only when none is
      // planned (CLAUDE.md 7.7.6). The sale comes back with it, so a stored
      // sale date before the close offers no fix.
      const sale = state.plan.sale;
      const saleBefore = sale.enabled && state.plan.exercise.method !== 'sameDaySale' && sale.date < w.closes;
      const plan = { 'plan.exercise.enabled': true, 'plan.exercise.date': w.closes };
      return {
        items: ['window'],
        values: { count, windowClose: w.closes, shares: count },
        cite: WINDOW_CITE,
        fix: ex || saleBefore ? null : exerciseFix(ctx, 'exercise', plan, count),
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
