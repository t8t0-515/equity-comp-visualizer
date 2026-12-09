// Conflict checks (pipeline stage 7). Each entry reads results from earlier
// stages and returns findings in the one shape (CLAUDE.md section 4).
// Ids are keys in content.json: banner.messages for conflicts and warnings,
// details.topics for notices. Adding a check means adding one entry here.
// Rules import nothing.
//
// ctx: { state, r (results so far), blackoutOn(date), blackoutAppliesOn(date) }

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
    id: 'exerciseAfterWindow',
    level: 'conflict',
    check: ({ r }) => {
      const w = r.outcome.window;
      const ex = r.tx.exercise;
      if (!w || !ex || ex.date <= w.closes) return null;
      return {
        items: ['exercise', 'window'],
        values: { exerciseDate: ex.date, windowClose: w.closes, count: r.outcome.kept, shares: r.outcome.kept },
        cite: 'Plan terms: post-termination exercise window',
        fix: null, // which date the fix writes is open question 19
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
        cite: 'Plan terms: post-termination exercise window',
        fix: null, // open question 19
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
