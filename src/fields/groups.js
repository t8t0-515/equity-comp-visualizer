// The eight groups of settings (CLAUDE.md section 4), in order, with their
// sections and the order of the fields in each. The Scenario tab draws the
// first four; each lens's side panel draws the group it owns (lens); the
// Settings editor (milestone 7) draws all eight. Each field's own entry, and
// its group, is in registry.js; a test keeps the two in step.

export const groups = [
  { id: 'grant', key: 'editor.groups.grant', sections: [{ id: null, fields: ['grant.date', 'grant.options', 'grant.strike', 'grant.fmvAtGrant', 'grant.termYears'] }] },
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
      { id: 'holder', fields: ['holder.type', 'holder.country'] },
      { id: 'company', fields: ['company.type'] },
    ],
  },
  // Settings editor groups sheet 5. Rates set by law join as fixed rows with the editor.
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
    ],
  },
  // Their fields join the registry with each lens (milestones 4 to 6).
  { id: 'fil', key: 'editor.groups.fil', lens: 'filings', sections: [] },
  { id: 'acct', key: 'editor.groups.acct', lens: 'accounting', sections: [] },
  { id: 'wi', key: 'editor.groups.wi', lens: 'whatIf', sections: [] },
];

/** The groups the Scenario tab shows. */
export const SCENARIO_GROUPS = ['grant', 'vest', 'plan', 'holder'];

export const groupById = (id) => groups.find((g) => g.id === id);

/** The group whose settings a lens's side panel shows. */
export const groupForLens = (lens) => groups.find((g) => g.lens === lens);
