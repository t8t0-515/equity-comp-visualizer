// The words around one field: its label, hint, option labels, the text of a
// read-only value, and the input errors under it. Everything comes from the
// field's content key (CLAUDE.md section 4, "Words"), so the side panel and
// the Settings editor say the same thing. Pure: state and results in.

import { lookup, t as translate } from '../../lib/text.js';
import { formatValue, money2, shares, date as formatDate } from '../../lib/format.js';
import { controls, limitFormat } from '../../fields/controls.js';
import { helpers } from '../../fields/registry.js';
import { getPath } from '../../state/changes.js';

const isNumber = (x) => typeof x === 'number' && Number.isFinite(x);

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
};

// The other fields a hint's value is read from. While one of them needs a fix,
// the hint is hidden rather than repeat a bad value (open question 42). Hints
// read from results are hidden already: an input error leaves no results.
const HINT_SOURCES = {
  'plan.exercise.fmv': ['grant.strike'],
  'plan.sale.allExercised': ['plan.exercise.shares'],
  'plan.sale.shares': ['plan.exercise.shares'],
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

// A template may be a plural or voice object: look through all its forms.
const placeholdersIn = (template) => [...JSON.stringify(template).matchAll(/\{(\w+)\}/g)].map(([, name]) => name);

export function fieldLabel(entry, view) {
  return translate(`${entry.key}.label`, {}, view);
}

/** The hint under a field, or null. A toggle that's off shows its hintOff instead. */
export function fieldHint(entry, state, results, view) {
  const value = getPath(state, entry.path);
  if (entry.control === 'toggle' && value === false) {
    return lookup(`${entry.key}.hintOff`) ? translate(`${entry.key}.hintOff`, {}, view) : null;
  }
  const template = lookup(`${entry.key}.hint`);
  if (template === undefined) return null;
  if (placeholdersIn(template).length === 0) return translate(`${entry.key}.hint`, {}, view);
  if ((HINT_SOURCES[entry.path] ?? []).some((path) => needsFix(results, path))) return null;
  const values = HINT_VALUES[entry.path]?.(entry, state, results) ?? null;
  return values ? translate(`${entry.key}.hint`, values, view) : null;
}

/**
 * The choices of a select or segment: [{ value, label, later }]. Segments use
 * the short labels where content has them, since the side panel is narrow.
 */
export function fieldOptions(entry, view, { short = false } = {}) {
  const shortLabels = short && lookup(`${entry.key}.short`);
  return entry.options.map((value) => ({
    value,
    label: translate(`${entry.key}.${shortLabels ? 'short' : 'options'}.${value}`, {}, view),
    later: (entry.later ?? []).includes(value),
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
    const option = fieldOptions(entry, view).find((o) => o.value === value);
    return option ? option.label : String(value);
  }
  if (entry.control === 'toggle') return translate(value ? 'editor.toggle.on' : 'editor.toggle.off', {}, view);
  return controls[entry.control] ? controls[entry.control].display(value) : String(value ?? '');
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
