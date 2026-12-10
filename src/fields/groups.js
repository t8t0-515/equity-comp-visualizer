// The eight groups of settings (CLAUDE.md section 4), in order, with their
// sections and the order of the fields in each. A lens group may borrow
// fields from another group: its side panel shows them read-only, with a link
// to their home. The Scenario tab draws the
// first four; each lens's side panel draws the group it owns (lens); the
// Settings editor (milestone 7) draws all eight. Each field's own entry, and
// its group, is in registry.js; a test keeps the two in step.

export const groups = [
  {
    id: 'grant',
    key: 'editor.groups.grant',
    sections: [{ id: null, fields: ['vehicle', 'grant.date', 'grant.options', 'grant.strike', 'grant.fmvAtGrant', 'grant.termYears', 'derived.expiration'] }],
  },
  {
    id: 'vest',
    key: 'editor.groups.vest',
    sections: [
      {
        id: null,
        fields: ['vesting.schedule', 'vesting.lengthMonths', 'vesting.cliffMonths', 'vesting.cliffPercent', 'vesting.frequency', 'vesting.start', 'vesting.rounding'],
      },
    ],
  },
  {
    id: 'plan',
    key: 'editor.groups.plan',
    sections: [
      { id: 'exercise', fields: ['plan.exercise.enabled', 'plan.exercise.date', 'plan.exercise.shares', 'plan.exercise.fmv', 'plan.exercise.method'] },
      { id: 'sale', fields: ['plan.sale.enabled', 'plan.sale.date', 'plan.sale.allExercised', 'plan.sale.shares', 'plan.sale.price'] },
    ],
  },
  {
    id: 'holder',
    key: 'editor.groups.holder',
    sections: [
      { id: 'holder', fields: ['holder.type', 'settings.filings.section16', 'settings.filings.affiliate', 'holder.country'] },
      { id: 'company', fields: ['company.type'] },
    ],
  },
  // Settings editor groups sheet 5, with the rates set by law as a fixed row.
  {
    id: 'tax',
    key: 'editor.groups.tax',
    lens: 'tax',
    sections: [
      {
        id: 'payroll',
        fields: [
          'settings.tax.withholdingMethod',
          'settings.tax.over1M',
          'settings.tax.underSSWageBase',
          'settings.tax.additionalMedicare',
          'settings.tax.covered162m',
          'settings.tax.corporateRate',
        ],
      },
      {
        id: 'estimates',
        fields: ['settings.tax.participant.bracket', 'settings.tax.participant.ltRate', 'settings.tax.participant.stateRate', 'settings.tax.participant.niit'],
      },
      { id: 'law', fields: ['fixed.payrollRates'] },
    ],
  },
  // Settings editor groups sheet 6. Section 16 and Affiliate live in the
  // holder group; the Filings panel shows them read-only with a link there
  // (borrows, CLAUDE.md 7.11.6).
  {
    id: 'fil',
    key: 'editor.groups.fil',
    lens: 'filings',
    borrows: ['settings.filings.section16', 'settings.filings.affiliate'],
    sections: [
      {
        id: 'duties',
        fields: ['company.fiscalYearEnd', 'settings.filings.companyFilesForm4', 'settings.filings.preClearance', 'settings.filings.proxy'],
      },
      {
        id: 'trading',
        fields: [
          'settings.filings.showWindows',
          'settings.filings.windowCloseDay',
          'settings.filings.windowClosedThroughDay',
          'settings.filings.tenb51.enabled',
          'settings.filings.tenb51.adoptionDate',
        ],
      },
      { id: 'rules', fields: ['fixed.form4Deadline', 'fixed.form144Thresholds'] },
    ],
  },
  // Settings editor groups sheet 7. The corporate rate lives in Tax and shows
  // here read-only with "Change in Tax" (borrows), after the group's own fields.
  {
    id: 'acct',
    key: 'editor.groups.acct',
    lens: 'accounting',
    borrows: ['settings.tax.corporateRate'],
    borrowsLast: true,
    sections: [
      { id: 'standard', fields: ['settings.accounting.standard', 'settings.accounting.attribution', 'settings.accounting.forfeitures', 'settings.accounting.forfeitureRate'] },
      {
        id: 'valuation',
        fields: [
          'settings.accounting.model',
          'settings.accounting.expectedTerm.method',
          'settings.accounting.volatility',
          'settings.accounting.riskFreeRate',
          'settings.accounting.dividendYield',
          'derived.fairValue',
        ],
      },
      { id: 'display', fields: ['settings.accounting.plainLanguage'] },
    ],
  },
  // Settings editor groups sheet 8: the events (cards, drawn from
  // eventFields), the baseline switch, then the plan terms.
  {
    id: 'wi',
    key: 'editor.groups.wi',
    lens: 'whatIf',
    events: true,
    // The forfeiture policy decides what a termination reverses; it's set
    // in Accounting (walkthrough page 13).
    borrows: ['settings.accounting.forfeitures'],
    borrowsLast: true,
    sections: [
      { id: 'display', fields: ['settings.whatIf.showBaseline'] },
      {
        id: 'planTerms',
        fields: [
          'settings.whatIf.windows.voluntaryOrWithoutCause',
          'settings.whatIf.windows.deathOrDisability',
          'settings.whatIf.windows.forCause',
          'settings.whatIf.extendWindow',
          'settings.whatIf.acceleration.type',
          'settings.whatIf.acceleration.windowMonths',
          'fixed.rule144Lookback',
        ],
      },
    ],
  },
];

/** The groups the Scenario tab shows. */
export const SCENARIO_GROUPS = ['grant', 'vest', 'plan', 'holder'];

export const groupById = (id) => groups.find((g) => g.id === id);

/** The group whose settings a lens's side panel shows. */
export const groupForLens = (lens) => groups.find((g) => g.lens === lens);
