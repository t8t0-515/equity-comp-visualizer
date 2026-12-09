// The Lens settings tab (How It Works sheets 13 and 18): the settings of the
// lens in focus, drawn from the field registry, so they're the ones the
// Settings editor shows. Each view sees its own (sheet 5, "Shown in"):
// participants their personal estimates, administrators company policy.
// With two or more bands open, small lens tabs switch focus by hand.

import { groupForLens } from '../../fields/groups.js';
import { fieldAt, inPanel, isShown } from '../../fields/registry.js';
import { hasKey, forView } from '../../lib/text.js';
import { LENSES } from '../../state/ui.js';
import { Field } from './Field.jsx';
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

export function LensSettings({ view, ui, state, results, eventCount, onChange, onFocusLens }) {
  const { t, tf } = forView(view);
  const lens = ui.focus;
  const title = lens === 'whatIf' ? tf('lenses.whatIf.panelTitle', { count: eventCount }) : t(`lenses.${lens}.panelTitle`);
  const entries = lensSettingsFields(lens, state, results, view);
  const firstError = erroredPaths(results).find((path) => entries.some((entry) => entry.path === path)) ?? null;
  const note = `lensSettings.${lens}.note`;

  return (
    <div>
      {ui.lenses.length > 1 && <LensTabs view={view} lenses={ui.lenses} focus={lens} onFocusLens={onFocusLens} />}
      <h3 className="eyebrow lens-settings-title">
        <span className={`lens-dot ${lens}`} aria-hidden="true" />
        {title}
      </h3>
      {entries.length === 0 && <p className="field-hint">{t(`lenses.${lens}.question`)}</p>}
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
