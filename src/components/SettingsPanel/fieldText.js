// The words around one field: its label, hint, option labels, the text of a
// read-only value, and the input errors under it. Everything comes from the
// field's content key (CLAUDE.md section 4, "Words"), so the side panel and
// the Settings editor say the same thing. Pure: state and results in.

import { lookup, placeholdersIn, t as translate, tfUsing } from '../../lib/text.js';
import { formatValue, money, money2, ordinal, percent, shares, date as formatDate } from '../../lib/format.js';
import { controls, limitFormat } from '../../fields/controls.js';
import { helpers } from '../../fields/registry.js';
import { latestRules, rulesForExercise } from '../../engine/reference.js';
import { activeLock } from '../../engine/locks.js';
import { getPath } from '../../state/changes.js';

const isNumber = (x) => typeof x === 'number' && Number.isFinite(x);

// Rates a field's words can name ("Flat 22% supplemental"), from the rules
// file for the exercise's year: placeholder → rules key.
const RULE_PLACEHOLDERS = {
  supplementalRate: 'supplementalFlatRate',
  mandatoryRate: 'mandatorySupplementalRate',
  ssRate: 'socialSecurityRate',
  medicareRate: 'medicareRate',
  addlMedicareRate: 'additionalMedicareRate',
  niitRate: 'niitRate',
};

/** The rates a field's words name, formatted. With no state, the latest rules file's. */
export function ruleValues(state = null) {
  const rules = state ? rulesForExercise(state) : latestRules();
  return Object.fromEntries(Object.entries(RULE_PLACEHOLDERS).map(([name, key]) => [name, formatValue(name, rules[key])]));
}

// Labels for options that are numbers, by the registry's optionFormat.
const OPTION_FORMATS = { percent };

// Values for hints with placeholders, already formatted; null hides the hint
// until the value can be known.
const HINT_VALUES = {
  'grant.options': (entry) => rangeValues(entry),
  'vesting.lengthMonths': (entry) => rangeValues(entry),
  'vesting.cliffMonths': (entry) => rangeValues(entry),
  'plan.exercise.date': (entry, state, results) => vestedValues(state, results),
  'plan.exercise.shares': (entry, state, results) => vestedValues(state, results),
  'plan.exercise.fmv': (entry, state) => (isNumber(state.grant.strike) ? { strike: money2(state.grant.strike) } : null),
  'plan.sale.date': (entry, state, results) => {
    const from = results?.status === 'ok' ? results.tax?.sale?.longTermFrom : null;
    return from ? { longTermDate: formatDate(from) } : null;
  },
  'plan.sale.allExercised': (entry, state) => {
    const held = helpers.heldOnSaleDate(state);
    return isNumber(held) ? { count: shares(held) } : null;
  },
  'plan.sale.shares': (entry, state) => {
    const held = helpers.heldOnSaleDate(state);
    return isNumber(held) ? { held: shares(held) } : null;
  },
  'settings.tax.corporateRate': (entry) => rangeValues(entry),
  'settings.accounting.forfeitureRate': (entry) => rangeValues(entry),
  'settings.whatIf.acceleration.windowMonths': (entry) => rangeValues(entry),
  'settings.accounting.volatility': (entry) => rangeValues(entry),
  'settings.accounting.riskFreeRate': (entry) => rangeValues(entry),
  'settings.accounting.dividendYield': (entry) => rangeValues(entry),
  'settings.accounting.expectedTerm.method': (entry, state, results) => {
    const fv = results?.status === 'ok' && results.accounting?.status === 'ok' ? results.accounting.fairValue : null;
    return fv ? { expectedTerm: formatValue('expectedTerm', fv.expectedTermYears.toFixed(2)) } : null;
  },
  'settings.filings.affiliate': (entry, state) => {
    const { shares: n, dollars } = rulesForExercise(state).form144;
    return { form144Shares: shares(n), form144Dollars: money(dollars) };
  },
  'settings.filings.showWindows': (entry, state) => {
    const f = state.settings.filings;
    return isNumber(f.windowCloseDay) && isNumber(f.windowClosedThroughDay)
      ? { closeDay: ordinal(f.windowCloseDay), reopenDay: ordinal(f.windowClosedThroughDay) }
      : null;
  },
  'settings.filings.tenb51.adoptionDate': (entry, state, results) => {
    const c = results?.status === 'ok' ? results.filings.coolingOff : null;
    return c ? { coolingOffEnds: formatDate(c.through), firstSaleDate: formatDate(c.firstSaleDate) } : null;
  },
};

// The other fields a hint's value is read from. While one of them needs a fix,
// the hint is hidden rather than repeat a bad value (open question 42). Hints
// read from results are hidden already: an input error leaves no results.
const HINT_SOURCES = {
  'plan.exercise.fmv': ['grant.strike'],
  'plan.sale.allExercised': ['plan.exercise.shares'],
  'plan.sale.shares': ['plan.exercise.shares'],
  'settings.filings.showWindows': ['settings.filings.windowCloseDay', 'settings.filings.windowClosedThroughDay'],
};

const needsFix = (results, path) => (results?.findings ?? []).some((f) => f.level === 'inputError' && f.items.includes(path));

function rangeValues(entry) {
  const format = limitFormat(entry.control);
  return { min: format(entry.limits.min), max: format(entry.limits.max) };
}

function vestedValues(state, results) {
  const vested = helpers.vestedOnExerciseDate(state, results?.status === 'ok' ? results : null);
  return isNumber(vested) ? { vested: shares(vested) } : null;
}

/** A field's label. Rates it names come from the rules for the exercise's year. */
export function fieldLabel(entry, view, state = null) {
  return translate(`${entry.key}.label`, ruleValues(state), view);
}

/**
 * The hint under a field, or null. A toggle that's off shows its hintOff,
 * when it has one. A hint whose values can't be known yet is hidden.
 */
export function fieldHint(entry, state, results, view) {
  const off = entry.control === 'toggle' && getPath(state, entry.path) === false && lookup(`${entry.key}.hintOff`) !== undefined;
  const key = `${entry.key}.${off ? 'hintOff' : 'hint'}`;
  const template = lookup(key);
  if (template === undefined) return null;
  const needed = placeholdersIn(template);
  if (needed.length === 0) return translate(key, {}, view);
  if ((HINT_SOURCES[entry.path] ?? []).some((path) => needsFix(results, path))) return null;
  const own = HINT_VALUES[entry.path] ? HINT_VALUES[entry.path](entry, state, results) : {};
  if (own === null) return null;
  const values = { ...ruleValues(state), ...own };
  return needed.every((name) => values[name] !== undefined) ? translate(key, values, view) : null;
}

/**
 * A setting a lock rule forces in this state (pipeline stage 3): the value it
 * takes, the reason and the tag, or null. The reader's own value stays in
 * state and comes back when the lock lifts (CLAUDE.md section 4).
 */
export function fieldLock(entry, state, view) {
  if (!entry.lock || !state) return null;
  const rule = activeLock(state, entry.lock);
  if (!rule) return null;
  return {
    value: rule.value,
    text: displayValue(entry, rule.value, view, state),
    reason: translate(`${entry.key}.lockReason`, {}, view),
    tag: translate('lensSettings.accounting.lockedTag', {}, view),
    cite: rule.cite,
    topic: rule.topic,
  };
}

/**
 * The choices of a select or segment: [{ value, label, later }]. Segments use
 * the short labels where content has them, since the side panel is narrow.
 * Numeric choices are labeled by the registry's optionFormat.
 */
export function fieldOptions(entry, view, { short = false, state = null } = {}) {
  const later = (value) => (entry.later ?? []).includes(value);
  if (entry.optionFormat) {
    return entry.options.map((value) => ({ value, label: OPTION_FORMATS[entry.optionFormat](value), later: later(value) }));
  }
  const shortLabels = short && lookup(`${entry.key}.short`);
  const values = ruleValues(state);
  return entry.options.map((value) => ({
    value,
    label: translate(`${entry.key}.${shortLabels ? 'short' : 'options'}.${value}`, values, view),
    later: later(value),
  }));
}

/**
 * What an unset nullable field follows ("Grant date", "25% · follows the
 * length"). A placeholder in the words is filled with the value the field
 * takes while unset, from the helper the registry names.
 */
export function followsText(entry, state, results, view) {
  const template = lookup(entry.nullable.key);
  const [name] = placeholdersIn(template);
  if (!name) return translate(entry.nullable.key, {}, view);
  const value = entry.nullable.value ? helpers[entry.nullable.value](state, results) : null;
  if (!isNumber(value)) return '';
  return translate(entry.nullable.key, { [name]: controls[entry.control].display(value) }, view);
}

/** The text a field shows: a typed value formatted, a choice by its label, an unset value by what it follows. */
export function displayValue(entry, value, view, state = null, results = null) {
  if (value === null && entry.nullable) return followsText(entry, state, results, view);
  if (entry.options) {
    const option = fieldOptions(entry, view, { state }).find((o) => o.value === value);
    return option ? option.label : String(value);
  }
  if (entry.control === 'toggle') {
    // A switch worded as a question reads Yes or No (Settings editor groups sheets 4 to 6).
    const own = `${entry.key}.${value ? 'on' : 'off'}`;
    return translate(lookup(own) !== undefined ? own : value ? 'editor.toggle.on' : 'editor.toggle.off', {}, view);
  }
  if (entry.control === 'duration' && value && typeof value === 'object') {
    const unit = controls.duration.unitOf(value);
    return translate(`fields.duration.${unit}`, { count: shares(value[unit]) }, view);
  }
  return controls[entry.control] ? controls[entry.control].display(value) : String(value ?? '');
}

/**
 * What a fixed or derived row shows ("5,000 shares or $50,000", "Jan 15,
 * 2036"), or null while its values can't be known (a derived value with no
 * valid result).
 */
export function readOnlyValue(entry, state, results, view) {
  const values = entry.read(state, results);
  if (!values) return null;
  return tfUsing(`${entry.key}.value`, values, view);
}

/** Where a fixed or derived row's value comes from: "Fixed · Rule 144(h)", "Calculated". */
export function readOnlySource(entry, state, results, view) {
  const values = entry.read(state, results) ?? {};
  const key = values.fromYear && lookup(`${entry.key}.sourceProjected`) ? 'sourceProjected' : 'source';
  return tfUsing(`${entry.key}.${key}`, values, view);
}

/**
 * The input errors reported for a field: [{ id, message, fix }]. fix is
 * { label, change } when the engine offers a one-click correction.
 */
export function fieldErrors(entry, results, view) {
  if (results?.status !== 'inputError') return [];
  return results.findings
    .filter((f) => f.level === 'inputError' && f.items[0] === entry.path)
    .map((f) => {
      const values = errorValues(entry, f.values);
      const base = `scenarioTab.errors.${f.id}`;
      return {
        id: f.id,
        message: translate(`${base}.message`, values, view),
        fix: f.fix && lookup(`${base}.fix`) ? { label: translate(`${base}.fix`, values, view), change: f.fix.change } : null,
      };
    });
}

// Limits read in the field's own format (10,000,000; 50%); everything else by
// its placeholder name.
function errorValues(entry, values) {
  const format = limitFormat(entry.control);
  return Object.fromEntries(
    Object.entries(values).map(([name, v]) => [name, name === 'min' || name === 'max' ? format(v) : formatValue(name, v)]),
  );
}
