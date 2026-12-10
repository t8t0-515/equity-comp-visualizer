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
import { isEditable } from '../../fields/registry.js';
import { getPath } from '../../state/changes.js';
import { displayValue, fieldErrors, fieldHint, fieldLabel, fieldLock, fieldOptions, followsText } from './fieldText.js';

/** The DOM id of a field's control, so other parts of the screen can focus it. */
export const fieldId = (path) => `field-${path.replace(/\./g, '-')}`;

// Each focus starts a new visit, and so a new Undo step.
let visits = 0;

function TextInput({ entry, value, placeholder, invalid, describedBy, onChange }) {
  const control = controls[entry.control];
  const [draft, setDraft] = useState(null);
  const [visit, setVisit] = useState(0);
  const coalesce = `${entry.path}#${visit}`;
  const unit = lookup(`${entry.key}.unit`);

  function commit(text, leaving) {
    const read = control.parse(text);
    if (read.ok) onChange({ [entry.path]: read.value }, coalesce);
    else if (read.raw === null && entry.nullable) onChange({ [entry.path]: null }, coalesce);
    else if (leaving) onChange({ [entry.path]: read.raw }, coalesce);
  }

  return (
    <div className="input-wrap">
      <input
        id={fieldId(entry.path)}
        className={`input${typeof unit === 'string' ? ' has-unit' : ''}`}
        type="text"
        inputMode={control.inputMode}
        autoComplete="off"
        value={draft ?? control.display(value)}
        placeholder={placeholder}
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

function Select({ entry, value, view, state, invalid, describedBy, onChange }) {
  // A select's value is text; store the option itself, which may be a number.
  const choose = (text) => entry.options.find((option) => String(option) === text);
  return (
    <select
      id={fieldId(entry.path)}
      className="select"
      value={String(value)}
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

function Segment({ entry, value, view, state, labelId, describedBy, onChange }) {
  const options = fieldOptions(entry, view, { short: true, state });
  return (
    <div className="segment" role="group" aria-labelledby={labelId} aria-describedby={describedBy}>
      {options.map((option) => {
        const pressed = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            id={pressed ? fieldId(entry.path) : undefined}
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

export function Field({ entry, view, state, results, onChange, lastValidNote = false }) {
  const value = getPath(state, entry.path);
  const label = fieldLabel(entry, view, state);
  // A locked setting shows the value the rule forces and why (stage 3).
  const lock = fieldLock(entry, state, view);
  const hint = lock ? lock.reason : fieldHint(entry, state, results, view);
  const errors = fieldErrors(entry, results, view);
  const editable = isEditable(entry, view);
  const id = fieldId(entry.path);
  const labelId = `${id}-label`;
  const invalid = errors.length > 0;
  const hintId = hint && !invalid ? `${id}-hint` : null;
  const errorId = invalid ? `${id}-error` : null;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;

  if (entry.control === 'toggle') {
    // A Next setting isn't built: it shows dimmed, labeled Next, and stays off.
    const fixed = !editable || entry.next;
    return (
      <div className={`field${entry.next ? ' is-next' : ''}`}>
        <div className="switch-row">
          <span className="field-label" id={labelId}>
            {label}
            {entry.next && <span className="badge-next">{translate('app.next', {}, view)}</span>}
          </span>
          <button
            id={id}
            type="button"
            className="switch"
            role="switch"
            aria-checked={value === true}
            aria-labelledby={labelId}
            aria-describedby={describedBy}
            aria-readonly={(fixed && !entry.next) || undefined}
            aria-disabled={entry.next || undefined}
            title={entry.next ? translate('app.nextHelp', {}, view) : undefined}
            onClick={() => (fixed ? null : onChange({ [entry.path]: !value }))}
          >
            <span className="switch-track" aria-hidden="true" />
          </button>
        </div>
        {hintId && (
          <p className="field-hint" id={hintId}>
            {hint}
          </p>
        )}
      </div>
    );
  }

  let control;
  if (lock) {
    control = (
      <div className="read-only locked" id={id} tabIndex={-1} aria-labelledby={labelId} aria-describedby={describedBy}>
        {lock.text}
        <span className="lock-tag">{lock.tag}</span>
      </div>
    );
  } else if (!editable) {
    control = (
      <div className="read-only" id={id} tabIndex={-1} aria-labelledby={labelId}>
        {displayValue(entry, value, view, state, results)}
        <span className="sr-only"> {translate('app.readOnly', {}, view)}</span>
      </div>
    );
  } else if (entry.control === 'select') {
    control = <Select entry={entry} value={value} view={view} state={state} invalid={invalid} describedBy={describedBy} onChange={onChange} />;
  } else if (entry.control === 'segment') {
    control = <Segment entry={entry} value={value} view={view} state={state} labelId={labelId} describedBy={describedBy} onChange={onChange} />;
  } else {
    const placeholder = entry.nullable ? followsText(entry, state, results, view) : undefined;
    control = (
      <TextInput
        entry={entry}
        value={value}
        placeholder={placeholder}
        invalid={invalid}
        describedBy={describedBy}
        onChange={onChange}
      />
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
