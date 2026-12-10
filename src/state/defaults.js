// The default example (CLAUDE.md section 6). Every number on the wireframes
// comes from it. Any change to this shape bumps STATE_VERSION and adds a
// migration, except before the first deploy: version 1 is fixed then.

export const STATE_VERSION = 1;

export const defaults = {
  version: STATE_VERSION,
  vehicle: 'nso',
  grant: { date: '2026-01-15', options: 4000, strike: 10.0, fmvAtGrant: 10.0, termYears: 10 }, // term: 5 | 7 | 10
  vesting: {
    schedule: 'cliffThenPeriodic', // cliffThenPeriodic | periodic | allAtOnce
    start: null, // null = grant date
    lengthMonths: 48,
    cliffMonths: 12,
    cliffPercent: null, // null = follows the length
    frequency: 'month', // month | quarter | year
    rounding: 'cumulativeFloor', // cumulativeFloor | roundEachSettleLast
  },
  plan: {
    exercise: { enabled: true, date: '2028-03-02', shares: 2000, fmv: 25.0, method: 'cash' }, // cash | sellToCover | sameDaySale | netExercise
    // allExercised: the sale is every share still held (CLAUDE.md 7.11.1); shares is used only when it's off.
    sale: { enabled: true, date: '2029-04-10', allExercised: true, shares: 2000, price: 32.0 },
  },
  holder: { type: 'employee', country: 'US' }, // employee | director | consultant
  company: { type: 'public', fiscalYearEnd: '12-31' },
  settings: {
    tax: {
      withholdingMethod: 'flat',
      over1M: false,
      underSSWageBase: true,
      additionalMedicare: false,
      covered162m: true,
      corporateRate: 0.21,
      participant: { bracket: 0.32, ltRate: 0.15, niit: true, stateRate: null },
    },
    filings: {
      section16: true,
      affiliate: true,
      showWindows: true,
      windowCloseDay: 15,
      windowClosedThroughDay: 25,
      tenb51: { enabled: false, adoptionDate: null },
      companyFilesForm4: true,
      preClearance: true,
      proxy: true, // the holder is a named executive officer
    },
    accounting: {
      standard: 'usgaap',
      attribution: 'straight',
      forfeitures: 'asOccur',
      forfeitureRate: 0.05,
      model: 'blackScholes',
      expectedTerm: { method: 'simplified', years: null },
      volatility: 0.4,
      riskFreeRate: 0.04,
      dividendYield: 0,
      plainLanguage: true,
    },
    whatIf: {
      windows: { voluntaryOrWithoutCause: { days: 90 }, deathOrDisability: { months: 12 }, forCause: null },
      extendWindow: null,
      acceleration: { type: 'double', windowMonths: 12 },
      showBaseline: true,
    },
  },
  events: [], // e.g. { id: 'e1', type: 'termination', date: '2027-10-01', reason: 'withoutCause' }
  // dismissed: warnings the reader chose to keep, as '{id}:{values as JSON}' (CLAUDE.md 7.11.2).
  ui: { view: 'participant', lenses: ['tax'], focus: 'tax', selection: null, dismissed: [] },
};

// The fields a new what-if event starts with: the walkthrough's examples
// (pages 11 and 14). They aren't part of state until the reader adds an event.
export const eventDefaults = {
  termination: { date: '2027-10-01', reason: 'withoutCause' },
  changeInControl: { date: '2027-06-01', dealPrice: 30, treatment: 'assumed' },
};
