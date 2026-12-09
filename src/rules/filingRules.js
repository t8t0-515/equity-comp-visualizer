// When each form applies and when it's due (CLAUDE.md 7.5, 7.2.6, 7.2.11).
// Rules import nothing: helpers and year values arrive in `ctx`.
// Adding a form means adding one entry here.
//
// ctx: { tx (transactions by type), insiderOn(date), affiliateOn(date),
//        rulesFor(date), addBusinessDays(date, n) }

// ctx.rulesFor(date) is null for a year before the earliest rule file:
// the item is then not modeled and carries no due date (CLAUDE.md 7.2.13).
const form4 = (ctx, id, date, codes) => {
  const rules = ctx.rulesFor(date);
  return {
    id,
    form: 'form4',
    status: rules ? 'ok' : 'notModeled',
    codes,
    date,
    due: rules ? ctx.addBusinessDays(date, rules.form4BusinessDays) : null,
    cite: 'Exchange Act §16(a); Rule 16a-3',
  };
};

export const filingRules = [
  {
    id: 'form4Grant',
    applies: (ctx) => ctx.insiderOn(ctx.tx.grant.date),
    make: (ctx) => form4(ctx, 'form4Grant', ctx.tx.grant.date, ['A']),
  },
  {
    id: 'form4Exercise',
    applies: (ctx) => ctx.tx.exercise && !ctx.tx.sameDaySale && ctx.insiderOn(ctx.tx.exercise.date),
    make: (ctx) => form4(ctx, 'form4Exercise', ctx.tx.exercise.date, ['M']),
  },
  {
    id: 'form4Sale',
    applies: (ctx) => ctx.tx.sale && !ctx.tx.sameDaySale && ctx.insiderOn(ctx.tx.sale.date),
    make: (ctx) => form4(ctx, 'form4Sale', ctx.tx.sale.date, ['S']),
  },
  {
    // A same-day sale reports M and S on one Form 4 (7.5.1).
    id: 'form4ExerciseAndSale',
    applies: (ctx) => ctx.tx.sameDaySale && ctx.insiderOn(ctx.tx.exercise.date),
    make: (ctx) => form4(ctx, 'form4ExerciseAndSale', ctx.tx.exercise.date, ['M', 'S']),
  },
  {
    // Options converted or cancelled in a merger (7.5.1).
    id: 'form4Conversion',
    applies: (ctx) => ctx.tx.conversion && ctx.insiderOn(ctx.tx.conversion.date),
    make: (ctx) => form4(ctx, 'form4Conversion', ctx.tx.conversion.date, ['D']),
  },
  {
    // More than 5,000 shares or more than $50,000 in the 3 months ending on
    // the sale date. Exactly $50,000 doesn't need one (7.2.11).
    id: 'form144',
    applies: (ctx) => {
      const sale = ctx.tx.sale;
      if (!sale || !ctx.affiliateOn(sale.date)) return false;
      const rules = ctx.rulesFor(sale.date);
      if (!rules) return true; // shown as not modeled
      const t = rules.form144;
      return sale.shares > t.shares || sale.value > t.dollars;
    },
    make: (ctx) => ({
      id: 'form144',
      form: 'form144',
      status: ctx.rulesFor(ctx.tx.sale.date) ? 'ok' : 'notModeled',
      thresholds: ctx.rulesFor(ctx.tx.sale.date)?.form144 ?? null,
      date: ctx.tx.sale.date,
      due: ctx.tx.sale.date, // no later than placing the sale order
      saleValue: ctx.tx.sale.value,
      cite: 'Rule 144(h)',
    }),
  },
];

// 10b5-1 cooling-off for officers and directors (7.2.9).
export const coolingOffRule = {
  minDays: 90,
  maxDays: 120,
  businessDaysAfterReport: 2,
  cite: 'Rule 10b5-1(c)(1)(ii)(B)(1)',
};

// Proxy rows (CLAUDE.md 7.5.2, 7.5.6): each proxy is dated by the 10-K's
// deadline for the Part III information it supplies, 120 days after the
// fiscal year end.
export const proxyRule = {
  daysAfterFiscalYearEnd: 120,
  cite: 'Form 10-K General Instruction G(3)',
  tables: { sct: 'Regulation S-K Item 402(c)', outstanding: 'Regulation S-K Item 402(f)', exercises: 'Regulation S-K Item 402(g)' },
};

// Item 402(x) grant timing (CLAUDE.md 7.5.5): a grant to a named executive
// officer from 4 business days before to 1 business day after a 10-Q or 10-K.
// MNPI 8-Ks aren't modeled.
export const grantTimingRule = {
  businessDaysBefore: 4,
  businessDaysAfter: 1,
  cite: 'Regulation S-K Item 402(x)(1)',
};

// After officer status ends, a trade matched with one from before can still
// need a Form 4 for 6 months. Not modeled: the band says so (CLAUDE.md 7.5.8).
export const matchedTradeRule = {
  months: 6,
  cite: 'Rule 16a-2(b)',
};

// Periodic report filing dates (CLAUDE.md 7.5.5): the large accelerated filer
// deadlines, used for cooling-off and the Item 402(x) check.
export const periodicReportDays = {
  tenQ: 40,
  tenK: 60,
  source: 'Form 10-Q General Instruction A.1; Form 10-K General Instruction A.(2) (large accelerated filer)',
};
