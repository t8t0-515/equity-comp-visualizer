// One entry per setting the reader can change (CLAUDE.md section 4, "The
// registry"). The side panel, the Scenario tab and the Settings editor all
// draw their fields from here, so a label, limit, lock or check can't differ
// between them. Words live in content.json under each entry's key; defaults
// are read from state/defaults.js; numeric limits from the engine.
//
// Beyond the brief's shape, an entry may have:
//   when      (state) → boolean: whether the field shows. Hidden fields keep
//             their values in state.
//   later     option values shown dimmed and never chosen; their labels say
//             "coming later" or "next" (CLAUDE.md section 2).
//   nullable  null is a valid value: { key } is the content shown in its place,
//             and value names a helper that gives the number it follows.
//   panel     the views whose lens side panel shows the field: both |
//             participant | admin (How It Works sheet 5, "Shown in"). The
//             Settings editor shows every field in both views.
//   optionFormat  options that are numbers labeled by a format ('percent'),
//             not by content keys.
//   duration  (control) a length kept with its unit, { days } or { months },
//             as the plan states it: 90 days, 12 months (sheet 6).
//   links     (value) → changes: other settings a change to this one turns on
//             with it, in the same Undo step (CLAUDE.md section 6: Section 16
//             turns Affiliate on, and Affiliate can then be turned off).
//   read      (fixed and derived rows) (state, results) → the raw values its
//             words name, or null while they can't be known. These rows have
//             a path under fixed. or derived. that is never in state.
//
// panel 'none' marks a row only the Settings editor shows.

import { FIELD_LIMITS } from '../engine/validation.js';
import { heldOnSaleDate, sellsAllHeld, separateSale, vestedOnExerciseDate } from '../engine/limits.js';
import { latestRules, rulesForYear, yearOf } from '../engine/reference.js';
import { isIsoDate } from '../lib/dates.js';
import { effectiveValue } from '../engine/locks.js';
import { cliffPercentFromLength } from '../engine/vesting.js';
import { getPath } from '../state/changes.js';
import { defaults } from '../state/defaults.js';

export const GROUPS = ['grant', 'vest', 'plan', 'holder', 'tax', 'fil', 'acct', 'wi'];
export const CONTROLS = ['number', 'money', 'percent', 'date', 'select', 'segment', 'toggle', 'duration', 'fixed', 'derived'];
export const LENS_TAGS = ['timeline', 'tax', 'filings', 'accounting', 'whatIf'];
export const PANELS = ['both', 'participant', 'admin', 'none'];
// Rows shown beside the settings that the reader can't change: a value set by
// law or a rule (fixed), or one that follows from the settings (derived).
export const READ_ONLY_CONTROLS = ['fixed', 'derived'];

/** Engine helpers a registry entry can name, in limits or nullable.value. */
export const helpers = { vestedOnExerciseDate, heldOnSaleDate, cliffPercentFromLength };

const EVERY_BAND = LENS_TAGS;
const VESTING_ROW = ['timeline', 'accounting', 'whatIf']; // sheet 11: vesting schedule and start
const SALE_ROW = ['timeline', 'tax', 'filings', 'whatIf']; // sheet 11: sale date, shares, price
const WINDOW_ROW = ['timeline', 'whatIf']; // sheet 11: exercise windows, show the baseline
const PLAN_TERM_ROW = ['timeline', 'accounting', 'whatIf']; // sheet 11: extend the window, acceleration

const exercising = (s) => s.plan.exercise.enabled;
const selling = (s) => s.plan.exercise.enabled && s.plan.sale.enabled;
// A same-day sale sells every share on the exercise date at the FMV at
// exercise (CLAUDE.md 7.11.1), so the sale's date, price and the switch for
// selling all have nothing to set then (sheet 19C). Shares sold shows only
// while the sale isn't every share held.
const sellingPart = (s) => selling(s) && !sellsAllHeld(s);
const hasCliff = (s) => s.vesting.schedule === 'cliffThenPeriodic';
const showsWindows = (s) => s.settings.filings.showWindows;
const hasPlan = (s) => s.settings.filings.tenb51.enabled;
// The rate shows only while forfeitures are estimated, by choice or by the
// IFRS 2 lock (Settings editor groups sheet 7: "Hidden until needed").
const estimating = (s) => effectiveValue(s, 'settings.accounting.forfeitures') === 'estimate';

function field(entry) {
  return {
    options: null,
    limits: FIELD_LIMITS[entry.path] ?? null,
    owner: 'both',
    lock: null,
    more: false,
    when: null,
    later: null,
    nullable: null,
    panel: 'both',
    optionFormat: null,
    links: null,
    ...entry,
    default: getPath(defaults, entry.path),
  };
}

// A fixed or derived row: never in state, never edited, shown by the editor
// (and by a side panel only where its panel says so).
function readOnlyRow(entry) {
  return { ...field({ panel: 'none', ...entry }), default: null, limits: null };
}

// The rules file for the exercise's year, or the latest one (CLAUDE.md 7.2.13).
function exerciseRules(state) {
  const { enabled, date } = state.plan.exercise;
  const r = enabled && isIsoDate(date) ? rulesForYear(yearOf(date)) : null;
  return r?.status === 'ok' ? r : rulesForYear(Infinity);
}

export const registry = [
  // The vehicle: only NSO is modeled; the others show so the scope is visible
  // (Settings editor groups sheet 1). The header's tabs show it too.
  field({
    path: 'vehicle',
    group: 'grant',
    control: 'select',
    options: ['nso', 'iso', 'rsu', 'rsa', 'sar', 'espp'],
    later: ['iso', 'rsu', 'rsa', 'sar', 'espp'],
    panel: 'none',
    lenses: EVERY_BAND,
    key: 'fields.vehicle',
  }),
  // Grant: editor group 1, How It Works sheet 4
  field({ path: 'grant.date', group: 'grant', control: 'date', lenses: EVERY_BAND, key: 'fields.grantDate' }),
  field({ path: 'grant.options', group: 'grant', control: 'number', lenses: ['timeline', 'filings', 'accounting', 'whatIf'], key: 'fields.optionsGranted' }),
  field({ path: 'grant.strike', group: 'grant', control: 'money', lenses: ['tax', 'accounting', 'whatIf'], key: 'fields.exercisePrice' }),
  field({ path: 'grant.fmvAtGrant', group: 'grant', control: 'money', lenses: ['accounting'], key: 'fields.fmvAtGrant' }),
  field({ path: 'grant.termYears', group: 'grant', control: 'segment', options: [5, 7, 10], lenses: ['timeline', 'accounting', 'whatIf'], key: 'fields.term' }),
  readOnlyRow({
    path: 'derived.expiration',
    group: 'grant',
    control: 'derived',
    lenses: ['timeline', 'whatIf'],
    read: (state, results) => (results?.status === 'ok' ? { expiration: results.expiration } : null),
    key: 'fields.expiration',
  }),

  // Vesting: editor group 2. "All at once" hides the cliff and rhythm fields.
  field({ path: 'vesting.schedule', group: 'vest', control: 'select', options: ['cliffThenPeriodic', 'periodic', 'allAtOnce'], lenses: VESTING_ROW, key: 'fields.vestingSchedule' }),
  field({ path: 'vesting.lengthMonths', group: 'vest', control: 'number', lenses: VESTING_ROW, key: 'fields.vestingLength' }),
  field({ path: 'vesting.cliffMonths', group: 'vest', control: 'number', lenses: VESTING_ROW, when: hasCliff, key: 'fields.cliffMonths' }),
  field({
    path: 'vesting.cliffPercent',
    group: 'vest',
    control: 'percent',
    lenses: VESTING_ROW,
    when: hasCliff,
    nullable: { key: 'fields.cliffPercent.followsLength', value: 'cliffPercentFromLength' },
    key: 'fields.cliffPercent',
  }),
  field({
    path: 'vesting.frequency',
    group: 'vest',
    control: 'segment',
    options: ['month', 'quarter', 'year'],
    lenses: VESTING_ROW,
    when: (s) => s.vesting.schedule !== 'allAtOnce',
    key: 'fields.vestingFrequency',
  }),
  field({
    path: 'vesting.start',
    group: 'vest',
    control: 'date',
    owner: 'admin',
    more: true,
    lenses: VESTING_ROW,
    nullable: { key: 'fields.vestingStart.followsGrant' },
    key: 'fields.vestingStart',
  }),
  // Not on sheet 11: tags from editor group 2.
  field({
    path: 'vesting.rounding',
    group: 'vest',
    control: 'select',
    options: ['cumulativeFloor', 'roundEachSettleLast'],
    owner: 'admin',
    more: true,
    lenses: ['timeline', 'accounting'],
    key: 'fields.vestingRounding',
  }),

  // Exercise and sale: editor group 3. No sheet shows the switch that turns
  // the exercise off; it carries the exercise date's tags (open question 47, settled).
  field({ path: 'plan.exercise.enabled', group: 'plan', control: 'toggle', lenses: EVERY_BAND, key: 'fields.exercisePlanned' }),
  field({ path: 'plan.exercise.date', group: 'plan', control: 'date', lenses: EVERY_BAND, when: exercising, key: 'fields.exerciseDate' }),
  field({ path: 'plan.exercise.shares', group: 'plan', control: 'number', lenses: ['timeline', 'tax', 'filings', 'accounting'], when: exercising, key: 'fields.sharesExercised' }),
  field({ path: 'plan.exercise.fmv', group: 'plan', control: 'money', lenses: ['tax', 'accounting'], when: exercising, key: 'fields.fmvAtExercise' }),
  field({
    path: 'plan.exercise.method',
    group: 'plan',
    control: 'select',
    options: ['cash', 'sellToCover', 'sameDaySale', 'netExercise'],
    lenses: ['timeline', 'tax', 'filings', 'accounting'],
    when: exercising,
    key: 'fields.exerciseMethod',
  }),
  field({ path: 'plan.sale.enabled', group: 'plan', control: 'toggle', lenses: SALE_ROW, when: exercising, key: 'fields.sellShares' }),
  field({ path: 'plan.sale.date', group: 'plan', control: 'date', lenses: SALE_ROW, when: separateSale, key: 'fields.saleDate' }),
  field({ path: 'plan.sale.allExercised', group: 'plan', control: 'toggle', lenses: SALE_ROW, when: separateSale, key: 'fields.sellAllExercised' }),
  field({ path: 'plan.sale.shares', group: 'plan', control: 'number', lenses: SALE_ROW, when: sellingPart, key: 'fields.sharesSold' }),
  field({ path: 'plan.sale.price', group: 'plan', control: 'money', lenses: SALE_ROW, when: separateSale, key: 'fields.salePrice' }),

  // Holder and company: editor group 4. Country and company type aren't on
  // sheet 11: tags from editor group 4.
  field({ path: 'holder.type', group: 'holder', control: 'segment', options: ['employee', 'director', 'consultant'], lenses: ['tax'], key: 'fields.holderType' }),
  // Section 16 and Affiliate describe the holder, so they live here and show
  // read-only in the Filings panel (CLAUDE.md 7.11.6, editor group 4).
  field({
    path: 'settings.filings.section16',
    group: 'holder',
    control: 'toggle',
    lenses: ['filings'],
    links: (on) => (on ? { 'settings.filings.affiliate': true } : {}),
    key: 'fields.section16',
  }),
  field({ path: 'settings.filings.affiliate', group: 'holder', control: 'toggle', lenses: ['filings', 'whatIf'], key: 'fields.affiliate' }),
  field({ path: 'holder.country', group: 'holder', control: 'select', options: ['US'], lenses: ['tax'], key: 'fields.country' }),
  field({ path: 'company.type', group: 'holder', control: 'segment', options: ['public', 'private'], later: ['private'], lenses: ['filings'], key: 'fields.companyType' }),

  // Tax: editor group 5, How It Works sheet 5. Company payroll is the
  // administrator's (CLAUDE.md 7.11.4); the holder's own rates only drive
  // estimates. Aggregate withholding has no rule yet, so it shows as Next
  // (open question 10, settled). The corporate rate lives here and is tagged with Tax and  // Accounting, as sheet 11 marks it.
  field({
    path: 'settings.tax.withholdingMethod',
    group: 'tax',
    control: 'segment',
    options: ['flat', 'aggregate'],
    later: ['aggregate'],
    owner: 'admin',
    lenses: ['tax'],
    key: 'fields.withholdingMethod',
  }),
  field({ path: 'settings.tax.over1M', group: 'tax', control: 'toggle', owner: 'admin', panel: 'admin', lenses: ['tax'], key: 'fields.over1M' }),
  field({ path: 'settings.tax.underSSWageBase', group: 'tax', control: 'toggle', owner: 'admin', lenses: ['tax'], key: 'fields.underSSWageBase' }),
  field({ path: 'settings.tax.additionalMedicare', group: 'tax', control: 'toggle', owner: 'admin', lenses: ['tax'], key: 'fields.additionalMedicare' }),
  field({ path: 'settings.tax.covered162m', group: 'tax', control: 'toggle', owner: 'admin', panel: 'admin', lenses: ['tax'], key: 'fields.covered162m' }),
  field({ path: 'settings.tax.corporateRate', group: 'tax', control: 'percent', owner: 'admin', panel: 'admin', lenses: ['tax', 'accounting'], key: 'fields.corporateRate' }),
  field({
    path: 'settings.tax.participant.bracket',
    group: 'tax',
    control: 'select',
    options: latestRules().incomeTaxRates,
    optionFormat: 'percent',
    panel: 'participant',
    lenses: ['tax'],
    key: 'fields.federalBracket',
  }),
  field({
    path: 'settings.tax.participant.ltRate',
    group: 'tax',
    control: 'select',
    options: latestRules().longTermGainRates,
    optionFormat: 'percent',
    panel: 'participant',
    lenses: ['tax'],
    key: 'fields.longTermRate',
  }),
  field({
    path: 'settings.tax.participant.stateRate',
    group: 'tax',
    control: 'percent',
    panel: 'participant',
    nullable: { key: 'fields.stateRate.none' },
    lenses: ['tax'],
    key: 'fields.stateRate',
  }),
  field({ path: 'settings.tax.participant.niit', group: 'tax', control: 'toggle', panel: 'participant', lenses: ['tax'], key: 'fields.niit' }),
  // Set by law: the year's rates, from the rules file (Settings editor groups sheet 5).
  readOnlyRow({
    path: 'fixed.payrollRates',
    group: 'tax',
    control: 'fixed',
    lenses: ['tax'],
    read: (state) => {
      const r = exerciseRules(state);
      const v = r.values;
      return {
        supplementalRate: v.supplementalFlatRate,
        mandatoryRate: v.mandatorySupplementalRate,
        ssRate: v.socialSecurityRate,
        medicareRate: v.medicareRate,
        // With no exercise the latest file's own year; otherwise the exercise's, and the file it's projected from.
        year: r.year === Infinity ? r.projectedFrom : r.year,
        fromYear: r.year === Infinity ? null : r.projectedFrom,
      };
    },
    key: 'fields.payrollRates',
  }),

  // Filings: editor group 6, How It Works sheet 5. Company duties and the
  // window days are the administrator's; the 10b5-1 plan is the holder's.
  // The Form 4 deadline and Form 144 thresholds join as fixed rows with the
  // editor (milestone 7).
  field({
    path: 'company.fiscalYearEnd',
    group: 'fil',
    control: 'select',
    options: ['12-31', '06-30', '09-30'],
    owner: 'admin',
    panel: 'admin',
    lenses: ['filings', 'accounting'],
    key: 'fields.fiscalYearEnd',
  }),
  field({ path: 'settings.filings.companyFilesForm4', group: 'fil', control: 'toggle', owner: 'admin', panel: 'admin', lenses: ['filings'], key: 'fields.companyFilesForm4' }),
  field({ path: 'settings.filings.preClearance', group: 'fil', control: 'toggle', owner: 'admin', panel: 'admin', lenses: ['filings'], key: 'fields.preClearance' }),
  field({ path: 'settings.filings.proxy', group: 'fil', control: 'toggle', owner: 'admin', panel: 'admin', lenses: ['filings'], key: 'fields.proxy' }),
  field({ path: 'settings.filings.showWindows', group: 'fil', control: 'toggle', lenses: ['filings'], key: 'fields.showWindows' }),
  field({
    path: 'settings.filings.windowCloseDay',
    group: 'fil',
    control: 'number',
    owner: 'admin',
    panel: 'admin',
    more: true,
    when: showsWindows,
    lenses: ['filings'],
    key: 'fields.windowCloseDay',
  }),
  field({
    path: 'settings.filings.windowClosedThroughDay',
    group: 'fil',
    control: 'number',
    owner: 'admin',
    panel: 'admin',
    more: true,
    when: showsWindows,
    lenses: ['filings'],
    key: 'fields.windowClosedThroughDay',
  }),
  field({ path: 'settings.filings.tenb51.enabled', group: 'fil', control: 'toggle', panel: 'participant', lenses: ['filings'], key: 'fields.tenb51' }),
  field({
    path: 'settings.filings.tenb51.adoptionDate',
    group: 'fil',
    control: 'date',
    panel: 'participant',
    when: hasPlan,
    nullable: { key: 'fields.tenb51Adoption.none' },
    lenses: ['filings'],
    key: 'fields.tenb51Adoption',
  }),
  // Set by rule (Settings editor groups sheet 6).
  readOnlyRow({
    path: 'fixed.form4Deadline',
    group: 'fil',
    control: 'fixed',
    lenses: ['filings'],
    read: (state) => ({ count: exerciseRules(state).values.form4BusinessDays }),
    key: 'fields.form4Deadline',
  }),
  readOnlyRow({
    path: 'fixed.form144Thresholds',
    group: 'fil',
    control: 'fixed',
    lenses: ['filings'],
    read: (state) => {
      const { shares, dollars } = exerciseRules(state).values.form144;
      return { form144Shares: shares, form144Dollars: dollars };
    },
    key: 'fields.form144Thresholds',
  }),
  // Accounting: editor group 7, How It Works sheet 6. Every setting is the
  // administrator's except plain language, which only changes the
  // participant's words. IFRS 2 locks attribution and forfeitures (stage 3);
  // the fields show the forced value and the reason. A typed expected term
  // and the lattice model aren't built, so they show as Next (open question 54).
  field({
    path: 'settings.accounting.standard',
    group: 'acct',
    control: 'segment',
    options: ['usgaap', 'ifrs2'],
    owner: 'admin',
    lenses: ['accounting'],
    key: 'fields.accountingStandard',
  }),
  field({
    path: 'settings.accounting.attribution',
    group: 'acct',
    control: 'segment',
    options: ['straight', 'graded'],
    owner: 'admin',
    panel: 'admin',
    lock: 'ifrs2Graded',
    lenses: ['accounting'],
    key: 'fields.attribution',
  }),
  field({
    path: 'settings.accounting.forfeitures',
    group: 'acct',
    control: 'segment',
    options: ['asOccur', 'estimate'],
    owner: 'admin',
    panel: 'admin',
    lock: 'ifrs2Estimate',
    lenses: ['accounting', 'whatIf'],
    key: 'fields.forfeitures',
  }),
  field({
    path: 'settings.accounting.forfeitureRate',
    group: 'acct',
    control: 'percent',
    owner: 'admin',
    panel: 'admin',
    when: estimating,
    lenses: ['accounting', 'whatIf'],
    key: 'fields.forfeitureRate',
  }),
  field({
    path: 'settings.accounting.model',
    group: 'acct',
    control: 'segment',
    options: ['blackScholes', 'lattice'],
    later: ['lattice'],
    owner: 'admin',
    lenses: ['filings', 'accounting'],
    key: 'fields.valuationModel',
  }),
  field({
    path: 'settings.accounting.expectedTerm.method',
    group: 'acct',
    control: 'select',
    options: ['simplified', 'typed'],
    later: ['typed'],
    owner: 'admin',
    panel: 'admin',
    lenses: ['filings', 'accounting'],
    key: 'fields.expectedTerm',
  }),
  field({ path: 'settings.accounting.volatility', group: 'acct', control: 'percent', owner: 'admin', panel: 'admin', lenses: ['filings', 'accounting'], key: 'fields.volatility' }),
  field({ path: 'settings.accounting.riskFreeRate', group: 'acct', control: 'percent', owner: 'admin', panel: 'admin', lenses: ['filings', 'accounting'], key: 'fields.riskFreeRate' }),
  field({ path: 'settings.accounting.dividendYield', group: 'acct', control: 'percent', owner: 'admin', panel: 'admin', lenses: ['filings', 'accounting'], key: 'fields.dividendYield' }),
  // The fair value, under the inputs that produce it (Settings editor groups sheet 7).
  readOnlyRow({
    path: 'derived.fairValue',
    group: 'acct',
    control: 'derived',
    lenses: ['filings', 'accounting'],
    read: (state, results) => {
      const a = results?.status === 'ok' ? results.accounting : null;
      return a?.status === 'ok' ? { fairValue: a.fairValue.perOption, options: state.grant.options, totalExpense: a.fairValue.total } : null;
    },
    key: 'fields.fairValue',
  }),
  field({ path: 'settings.accounting.plainLanguage', group: 'acct', control: 'toggle', panel: 'participant', lenses: ['accounting'], key: 'fields.plainLanguage' }),

  // What-if and plan terms: editor group 8, How It Works sheets 6 and 11.
  // Events are cards (eventFields below); these are the rules they follow.
  // Plan terms are the administrator's; the participant's event card reads
  // the window "From the plan" (Settings editor groups sheet 8).
  field({ path: 'settings.whatIf.showBaseline', group: 'wi', control: 'toggle', lenses: WINDOW_ROW, key: 'fields.showBaseline' }),
  field({ path: 'settings.whatIf.windows.voluntaryOrWithoutCause', group: 'wi', control: 'duration', owner: 'admin', panel: 'admin', lenses: WINDOW_ROW, key: 'fields.windowVoluntary' }),
  field({ path: 'settings.whatIf.windows.deathOrDisability', group: 'wi', control: 'duration', owner: 'admin', panel: 'admin', lenses: WINDOW_ROW, key: 'fields.windowDeathDisability' }),
  field({
    path: 'settings.whatIf.windows.forCause',
    group: 'wi',
    control: 'duration',
    owner: 'admin',
    panel: 'admin',
    nullable: { key: 'fields.windowForCause.none' },
    lenses: WINDOW_ROW,
    key: 'fields.windowForCause',
  }),
  field({ path: 'settings.whatIf.extendWindow', group: 'wi', control: 'toggle', owner: 'admin', panel: 'admin', lenses: PLAN_TERM_ROW, key: 'fields.extendWindow' }),
  field({
    path: 'settings.whatIf.acceleration.type',
    group: 'wi',
    control: 'segment',
    options: ['none', 'single', 'double'],
    owner: 'admin',
    lenses: PLAN_TERM_ROW,
    key: 'fields.acceleration',
  }),
  field({
    path: 'settings.whatIf.acceleration.windowMonths',
    group: 'wi',
    control: 'number',
    owner: 'admin',
    when: (s) => s.settings.whatIf.acceleration.type === 'double',
    lenses: PLAN_TERM_ROW,
    key: 'fields.accelerationWindow',
  }),
  // Affiliate status after the last day (CLAUDE.md 7.2.10); the side panel shows it too.
  readOnlyRow({
    path: 'fixed.rule144Lookback',
    group: 'wi',
    control: 'fixed',
    panel: 'both',
    lenses: ['filings', 'whatIf'],
    read: (state) => ({ count: exerciseRules(state).values.rule144LookbackMonths }),
    key: 'fields.rule144Lookback',
  }),
];

/** The entries that are settings, each at a state path. */
export const settings = registry.filter((entry) => !READ_ONLY_CONTROLS.includes(entry.control));

/**
 * The fields of each event type, as templates: path is relative to the
 * event. Events live in an array that starts empty, so their fields can't be
 * entries above; eventEntry() makes one for a given event (CLAUDE.md
 * section 4). Every event touches every band (sheet 11, "Events").
 */
export const EVENT_TYPES = ['termination', 'changeInControl', 'death', 'disability', 'leave', 'stockSplit', 'repricing', 'divorce', 'gift'];
export const BUILT_EVENTS = ['termination', 'changeInControl'];
export const eventFields = {
  termination: [
    { name: 'date', control: 'date', key: 'fields.lastDay' },
    { name: 'reason', control: 'select', options: ['withoutCause', 'voluntary', 'forCause', 'retirement'], key: 'fields.terminationReason' },
  ],
  changeInControl: [
    { name: 'date', control: 'date', key: 'fields.closingDate' },
    { name: 'dealPrice', control: 'money', key: 'fields.dealPrice' },
    { name: 'treatment', control: 'select', options: ['assumed', 'cashOut', 'cancelled'], key: 'fields.treatment' },
  ],
};

/** The registry entry for one field of the event at index i. */
export function eventEntry(template, i) {
  return {
    ...field({ ...template, path: `events.${i}.${template.name}`, group: 'wi', lenses: EVERY_BAND }),
    default: null,
    limits: template.name === 'dealPrice' ? { above: 0 } : null,
  };
}

const BY_PATH = new Map(registry.map((entry) => [entry.path, entry]));

/** The registry entry for a state path, or undefined. */
export const fieldAt = (path) => BY_PATH.get(path);

/**
 * A change map with the settings its fields turn on with them (the registry's
 * links). Every editing surface sends its changes through this, so a linked
 * switch moves in the same Undo step wherever it's flipped.
 */
export function withLinks(changes) {
  const linked = Object.entries(changes).map(([path, value]) => BY_PATH.get(path)?.links?.(value) ?? {});
  return Object.assign({}, ...linked, changes);
}

/** Whether a field shows for this state. */
export const isShown = (entry, state) => (entry.when ? entry.when(state) : true);

/** Whether the field can be edited in this view: admin-owned fields are read-only for participants, and fixed and derived rows for everyone. */
export const isEditable = (entry, view) => !READ_ONLY_CONTROLS.includes(entry.control) && (entry.owner === 'both' || view === 'admin');

/** Whether this view's lens side panel shows the field (sheet 5, "Shown in"). */
export const inPanel = (entry, view) => entry.panel === 'both' || entry.panel === view;

/** Whether a side panel (the Scenario tab or a lens's) shows the field at all. */
export const inSidePanel = (entry) => entry.panel !== 'none';

/**
 * Whether a value is one this field could hold. Typed fields accept any plain
 * value, since a half-typed number stays in state for stage 2 to report.
 * Choices must be an option that isn't "later"; toggles must be true or false.
 */
export function acceptsValue(entry, value) {
  // A switch that starts unset (null) reads as off.
  if (entry.control === 'toggle') return typeof value === 'boolean' || (value === null && entry.default === null);
  if (entry.control === 'duration' && value !== null && typeof value === 'object') return ['days', 'months'].some((unit) => unit in value);
  if (entry.options) return entry.options.includes(value) && !(entry.later ?? []).includes(value);
  if (entry.nullable && value === null) return true;
  return value === null || ['string', 'number', 'boolean'].includes(typeof value);
}

/** Resolves a limit that names a helper: the number, or null when it isn't known yet. */
export function resolveLimit(limit, state, results) {
  if (typeof limit === 'number' || limit === undefined) return limit ?? null;
  return helpers[limit](state, results);
}
