// The Lens settings tab (How It Works sheets 13 and 18): the settings of the
// lens in focus, drawn from the field registry, so they're the ones the
// Settings editor shows. Each view sees its own (sheet 5, "Shown in"):
// participants their personal estimates, administrators company policy.
// With two or more bands open, small lens tabs switch focus by hand.

import { groupForLens } from '../../fields/groups.js';
import { fieldAt, inPanel, isShown } from '../../fields/registry.js';
import { hasKey, forView } from '../../lib/text.js';
import { LENSES } from '../../state/ui.js';
import { getPath } from '../../state/changes.js';
import { Field } from './Field.jsx';
import { displayValue, fieldLabel } from './fieldText.js';
import { erroredPaths } from './ScenarioTab.jsx';

/**
 * The fields the lens's side panel shows for this view, in group order. A
 * field that needs a fix shows in either view, so it can always be fixed.
 */
export function lensSettingsFields(lens, state, results, view) {
  const group = groupForLens(lens);
  const errored = erroredPaths(results);
  return group.sections
    .flatMap((section) => section.fields.map(fieldAt))
    .filter((entry) => isShown(entry, state) && (inPanel(entry, view) || errored.includes(entry.path)));
}

/**
 * Fields another group owns that this lens's panel shows read-only, with a
 * link to their home (CLAUDE.md section 6 and 7.11.6).
 */
export const borrowedFields = (lens, state) => (groupForLens(lens).borrows ?? []).map(fieldAt).filter((entry) => isShown(entry, state));

// A setting owned elsewhere: its value, and a link to where it's set.
function BorrowedField({ entry, view, state, results, onGoToField }) {
  const { t } = forView(view);
  const id = `borrowed-${entry.path.replace(/./g, '-')}`;
  return (
    <div className="field borrowed">
      <span className="field-label" id={id}>
        {fieldLabel(entry, view, state)}
      </span>
      <div className="read-only" aria-labelledby={id}>
        {displayValue(entry, getPath(state, entry.path), view, state, results)}
      </div>
      <button type="button" className="link-button" onClick={() => onGoToField(entry.path)}>
        {t('app.changeIn', { lens: t('scenarioTab.tab') })}
      </button>
    </div>
  );
}

// One tab per open lens, in the order of the bands (sheet 13).
function LensTabs({ view, lenses, focus, onFocusLens }) {
  const { t } = forView(view);
  return (
    <div className="lens-tabs" role="group" aria-label={t('lensBar.label')}>
      {LENSES.filter((lens) => lenses.includes(lens)).map((lens) => (
        <button key={lens} type="button" className={`lens-tab ${lens}`} aria-pressed={lens === focus} onClick={() => onFocusLens(lens)}>
          <span className={`lens-dot ${lens}`} aria-hidden="true" />
          {t(lens === 'whatIf' ? 'lenses.whatIf.short' : `lenses.${lens}.name`)}
        </button>
      ))}
    </div>
  );
}

const noop = () => {};

export function LensSettings({ view, ui, state, results, eventCount, onChange, onFocusLens, onGoToField = noop }) {
  const { t, tf } = forView(view);
  const lens = ui.focus;
  const title = lens === 'whatIf' ? tf('lenses.whatIf.panelTitle', { count: eventCount }) : t(`lenses.${lens}.panelTitle`);
  const entries = lensSettingsFields(lens, state, results, view);
  const borrowed = borrowedFields(lens, state);
  const firstError = erroredPaths(results).find((path) => entries.some((entry) => entry.path === path)) ?? null;
  const note = `lensSettings.${lens}.note`;

  return (
    <div>
      {ui.lenses.length > 1 && <LensTabs view={view} lenses={ui.lenses} focus={lens} onFocusLens={onFocusLens} />}
      <h3 className="eyebrow lens-settings-title">
        <span className={`lens-dot ${lens}`} aria-hidden="true" />
        {title}
      </h3>
      {entries.length === 0 && borrowed.length === 0 && <p className="field-hint">{t(`lenses.${lens}.question`)}</p>}
      {borrowed.map((entry) => (
        <BorrowedField key={entry.path} entry={entry} view={view} state={state} results={results} onGoToField={onGoToField} />
      ))}
      {entries.map((entry) => (
        <Field
          key={entry.path}
          entry={entry}
          view={view}
          state={state}
          results={results}
          onChange={onChange}
          lastValidNote={entry.path === firstError}
        />
      ))}
      {entries.length > 0 && hasKey(note) && <p className="panel-note">{t(note)}</p>}
    </div>
  );
}
