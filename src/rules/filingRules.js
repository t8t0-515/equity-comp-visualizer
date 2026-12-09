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

// PROVISIONAL: periodic report filing deadlines used for cooling-off. This is
// the proposal in CLAUDE.md 7.10 (large accelerated filer: 10-Q 40 days,
// 10-K 60 days after period end), not a settled rule. Open question 12.
export const periodicReportDays = {
  tenQ: 40,
  tenK: 60,
  source: 'CLAUDE.md 7.10 proposal (large accelerated filer deadlines); not settled',
};
