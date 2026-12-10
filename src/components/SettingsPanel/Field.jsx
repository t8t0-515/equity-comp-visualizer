// One setting, drawn from its registry entry (CLAUDE.md section 4). The same
// entry gives the side panel and the Settings editor their label, hint,
// limits and lock, so the two can't differ.
//
// Typed fields keep the text being typed while they have focus. Each keystroke
// that reads as a value updates state at once, so the timeline moves as you
// type, and one visit to a field is one Undo step. Leaving a field whose text
// doesn't read as a value stores it as typed: the bad value stays in the field
// and stage 2 reports it under the field (CLAUDE.md 7.8.8).

import { useState } from 'react';
import { lookup, t as translate } from '../../lib/text.js';
import { controls } from '../../fields/controls.js';
import { isEditable, READ_ONLY_CONTROLS } from '../../fields/registry.js';
import { getPath } from '../../state/changes.js';
import { displayValue, fieldErrors, fieldHint, fieldLabel, fieldLock, fieldOptions, followsText, readOnlyValue } from './fieldText.js';

/**
 * The DOM id of a field's control, so other parts of the screen can focus it.
 * scope keeps two surfaces apart: the Settings editor draws the same fields
 * over the side panel, and ids must stay unique.
 */
export const fieldId = (path, scope = null) => `${scope ? `${scope}-` : ''}field-${path.replace(/\./g, '-')}`;

// Each focus starts a new visit, and so a new Undo step.
let visits = 0;

function TextInput({ id, entry, value, placeholder, invalid, labelId, describedBy, onChange }) {
  const control = controls[entry.control];
  const [draft, setDraft] = useState(null);
  const [visit, setVisit] = useState(0);
  const coalesce = `${entry.path}#${visit}`;
  // An empty window (for cause: none) has no unit to show.
  const unit = entry.control === 'duration' ? (value === null ? null : lookup(`fields.duration.unit.${control.unitOf(value)}`)) : lookup(`${entry.key}.unit`);

  function commit(text, leaving) {
    const read = control.parse(text);
    if (read.ok) onChange({ [entry.path]: control.toValue ? control.toValue(read.value, value) : read.value }, coalesce);
    else if (read.raw === null && entry.nullable) onChange({ [entry.path]: null }, coalesce);
    else if (leaving) onChange({ [entry.path]: read.raw }, coalesce);
  }

  return (
    <div className="input-wrap">
      <input
        id={id}
        className={`input${typeof unit === 'string' ? ' has-unit' : ''}`}
        type="text"
        inputMode={control.inputMode}
        autoComplete="off"
        value={draft ?? control.display(value)}
        placeholder={placeholder}
        aria-labelledby={labelId}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onFocus={() => {
          visits += 1;
          setVisit(visits);
          setDraft(control.display(value));
        }}
        onChange={(event) => {
          setDraft(event.target.value);
          commit(event.target.value, false);
        }}
        onBlur={(event) => {
          commit(event.target.value, true);
          setDraft(null);
        }}
      />
      {typeof unit === 'string' && (
        <span className="unit" aria-hidden="true">
          {unit}
        </span>
      )}
    </div>
  );
}

function Select({ id, entry, value, view, state, invalid, labelId, describedBy, onChange }) {
  // A select's value is text; store the option itself, which may be a number.
  const choose = (text) => entry.options.find((option) => String(option) === text);
  return (
    <select
      id={id}
      className="select"
      value={String(value)}
      aria-labelledby={labelId}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      onChange={(event) => onChange({ [entry.path]: choose(event.target.value) })}
    >
      {fieldOptions(entry, view, { state }).map((option) => (
        <option key={option.value} value={String(option.value)} disabled={option.later}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

function Segment({ id, entry, value, view, state, labelId, describedBy, onChange }) {
  const options = fieldOptions(entry, view, { short: true, state });
  return (
    <div className="segment" role="group" aria-labelledby={labelId} aria-describedby={describedBy}>
      {options.map((option) => {
        const pressed = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            id={pressed ? id : undefined}
            aria-pressed={pressed}
            aria-disabled={option.later || undefined}
            onClick={() => (option.later || pressed ? null : onChange({ [entry.path]: option.value }))}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/**
 * A field's control alone: the input, select, segment or switch, or the
 * read-only value (locked, set by the company, fixed or derived). The side
 * panel's Field and the Settings editor's row both draw it, so a field edits
 * the same way in each.
 */
export function FieldControl({ entry, view, state, results, onChange, id, labelId, describedBy, invalid = false, readOnly = false }) {
  // readOnly: a setting shown away from its home, as the corporate rate in Accounting.
  const editable = isEditable(entry, view) && !readOnly;
  if (READ_ONLY_CONTROLS.includes(entry.control)) {
    return (
      <div className="read-only locked" id={id} tabIndex={-1} aria-labelledby={labelId} aria-describedby={describedBy}>
        {readOnlyValue(entry, state, results, view) ?? translate('app.notModeled', {}, view)}
      </div>
    );
  }
  const value = getPath(state, entry.path);
  // A locked setting shows the value the rule forces and why (stage 3).
  const lock = fieldLock(entry, state, view);
  if (entry.control === 'toggle') {
    return (
      <button
        id={id}
        type="button"
        className="switch"
        role="switch"
        aria-checked={value === true}
        aria-labelledby={labelId}
        aria-describedby={describedBy}
        aria-readonly={!editable || undefined}
        onClick={() => (editable ? onChange({ [entry.path]: !value }) : null)}
      >
        <span className="switch-track" aria-hidden="true" />
      </button>
    );
  }
  if (lock) {
    return (
      <div className="read-only locked" id={id} tabIndex={-1} aria-labelledby={labelId} aria-describedby={describedBy}>
        {lock.text}
        <span className="lock-tag">{lock.tag}</span>
      </div>
    );
  }
  if (!editable) {
    return (
      <div className="read-only" id={id} tabIndex={-1} aria-labelledby={labelId}>
        {displayValue(entry, value, view, state, results)}
        <span className="sr-only"> {translate('app.readOnly', {}, view)}</span>
      </div>
    );
  }
  if (entry.control === 'select') {
    return <Select id={id} entry={entry} value={value} view={view} state={state} invalid={invalid} labelId={labelId} describedBy={describedBy} onChange={onChange} />;
  }
  if (entry.control === 'segment') {
    return <Segment id={id} entry={entry} value={value} view={view} state={state} labelId={labelId} describedBy={describedBy} onChange={onChange} />;
  }
  const placeholder = entry.nullable ? followsText(entry, state, results, view) : undefined;
  // Labeled by id as well as by <label>: the editor's labels are spans, so a
  // search match can be highlighted inside them.
  return <TextInput id={id} entry={entry} value={value} placeholder={placeholder} invalid={invalid} labelId={labelId} describedBy={describedBy} onChange={onChange} />;
}

export function Field({ entry, view, state, results, onChange, lastValidNote = false, scope = null }) {
  const label = fieldLabel(entry, view, state);
  const lock = fieldLock(entry, state, view);
  // A fixed or derived row in the side panel is its label and value alone,
  // as sheet 6 shows the Rule 144 lookback; the editor adds the source.
  const fixed = READ_ONLY_CONTROLS.includes(entry.control);
  const hint = fixed ? null : lock ? lock.reason : fieldHint(entry, state, results, view);
  const errors = fieldErrors(entry, results, view);
  const editable = isEditable(entry, view);
  const id = fieldId(entry.path, scope);
  const labelId = `${id}-label`;
  const invalid = errors.length > 0;
  const hintId = hint && !invalid ? `${id}-hint` : null;
  const errorId = invalid ? `${id}-error` : null;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;
  const control = (
    <FieldControl
      entry={entry}
      view={view}
      state={state}
      results={results}
      onChange={onChange}
      id={id}
      labelId={labelId}
      describedBy={describedBy}
      invalid={invalid}
    />
  );

  if (entry.control === 'toggle') {
    return (
      <div className="field">
        <div className="switch-row">
          <span className="field-label" id={labelId}>
            {label}
          </span>
          {control}
        </div>
        {hintId && (
          <p className="field-hint" id={hintId}>
            {hint}
          </p>
        )}
      </div>
    );
  }

  const LabelTag = entry.control === 'segment' || !editable ? 'span' : 'label';
  return (
    <div className="field">
      <LabelTag className="field-label" id={labelId} htmlFor={LabelTag === 'label' ? id : undefined}>
        {label}
      </LabelTag>
      {control}
      {errors.map((error, i) => (
        <div key={error.id}>
          <p className="field-error" id={i === 0 ? errorId : undefined}>
            {error.message}
          </p>
          {error.fix && (
            <button type="button" className="button small" onClick={() => onChange(error.fix.change)}>
              {error.fix.label}
            </button>
          )}
        </div>
      ))}
      {invalid && lastValidNote && <p className="field-hint">{translate('scenarioTab.lastValidNote', {}, view)}</p>}
      {hintId && (
        <p className="field-hint" id={hintId}>
          {hint}
        </p>
      )}
    </div>
  );
}
