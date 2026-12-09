// Reference values for tax year 2026, as data. Rules import nothing.
// Each entry: { value, source }. A year with no file of its own uses the
// latest file, labeled "projected from {year}" (CLAUDE.md 7.2.13).

export default {
  year: 2026,

  // Federal income tax withholding on supplemental wages
  supplementalFlatRate: {
    value: 0.22,
    source: 'Treas. Reg. §31.3402(g)-1(a)(7)(iii)(F); IRS Pub. 15',
  },
  mandatorySupplementalRate: {
    value: 0.37,
    source: 'Treas. Reg. §31.3402(g)-1(a)(2)',
  },
  mandatorySupplementalThreshold: {
    value: 1_000_000,
    source: 'Treas. Reg. §31.3402(g)-1(a)(2)',
  },

  // FICA
  socialSecurityRate: {
    value: 0.062,
    source: 'IRC §3101(a) (employee), §3111(a) (employer)',
  },
  socialSecurityWageBase: {
    // Not used in v1: the "under the wage base" setting decides (CLAUDE.md 7.4.2–7.4.3).
    value: null,
    source: 'SSA annual wage base announcement',
  },
  medicareRate: {
    value: 0.0145,
    source: 'IRC §3101(b)(1) (employee), §3111(b) (employer)',
  },
  additionalMedicareRate: {
    value: 0.009,
    source: 'IRC §3101(b)(2); withholding under IRC §3102(f)',
  },
  additionalMedicareThreshold: {
    value: 200_000,
    source: 'IRC §3102(f)(1)',
  },

  // Participant estimates. The bracket and long-term rate are the reader's
  // own choices; these are the rates they choose from (How It Works sheet 5).
  incomeTaxRates: {
    value: [0.1, 0.12, 0.22, 0.24, 0.32, 0.35, 0.37],
    source: 'IRC §1(j)(2)',
  },
  longTermGainRates: {
    value: [0, 0.15, 0.2],
    source: 'IRC §1(h)(1)',
  },
  niitRate: {
    value: 0.038,
    source: 'IRC §1411',
  },
  longTermHoldingYears: {
    value: 1,
    source: 'IRC §1222(3)',
  },

  // Filings
  form4BusinessDays: {
    value: 2,
    source: 'Exchange Act §16(a)(2)(C); Rule 16a-3',
  },
  form144: {
    value: { shares: 5_000, dollars: 50_000, months: 3 },
    source: 'Rule 144(h)',
  },
  rule144LookbackMonths: {
    value: 3,
    source: 'Rule 144(b)(1)',
  },

  // Holder tax forms: furnished by month-day of the next year, moved to the
  // next business day when it falls on a weekend or holiday (CLAUDE.md 7.2.7).
  furnishW2: {
    value: { month: 1, day: 31 },
    source: 'IRC §6051(a); IRC §7503',
  },
  furnish1099NEC: {
    value: { month: 1, day: 31 },
    source: 'IRC §6041(d); IRC §7503',
  },
  furnish1099B: {
    value: { month: 2, day: 15 },
    source: 'IRC §6045(b); IRC §7503',
  },
};
