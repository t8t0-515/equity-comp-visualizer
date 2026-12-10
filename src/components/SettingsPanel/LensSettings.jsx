// The Lens settings tab (How It Works sheets 13 and 18): the settings of the
// lens in focus, drawn from the field registry, so they're the ones the
// Settings editor shows. Each view sees its own (sheet 5, "Shown in"):
// participants their personal estimates, administrators company policy.
// With two or more bands open, small lens tabs switch focus by hand.

import { groupById, groupForLens } from '../../fields/groups.js';
import { fieldAt, inPanel, isShown } from '../../fields/registry.js';
import { hasKey, forView } from '../../lib/text.js';
import { LENSES } from '../../state/ui.js';
import { getPath } from '../../state/changes.js';
import { accountingSummary } from './accountingSummary.js';
import { EventCards, LookbackRow } from './EventCards.jsx';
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
export const borrowedFields = (lens, state, view = 'admin') =>
  (groupForLens(lens).borrows ?? []).map(fieldAt).filter((entry) => isShown(entry, state) && inPanel(entry, view));

// A setting owned elsewhere: its value, and a link to where it's set.
function BorrowedField({ entry, view, state, results, onGoToField }) {
  const { t } = forView(view);
  const id = `borrowed-${entry.path.replace(/\./g, '-')}`;
  // The link names the field's home: a lens's settings, or the Scenario tab.
  const home = groupById(entry.group).lens;
  return (
    <div className="field borrowed">
      <span className="field-label" id={id}>
        {fieldLabel(entry, view, state)}
      </span>
      <div className="read-only" aria-labelledby={id}>
        {displayValue(entry, getPath(state, entry.path), view, state, results)}
      </div>
      <button type="button" className="link-button" onClick={() => onGoToField(entry.path)}>
        {t('app.changeIn', { lens: t(home ? `lenses.${home}.name` : 'scenarioTab.tab') })}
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

// The spread, the fair value under its inputs, and the estimate hint.
function AccountingSummary({ summary }) {
  if (!summary) return null;
  return (
    <>
      {summary.rows.length > 0 && (
        <dl className="summary-rows">
          {summary.rows.map((row) => (
            <div key={row.id} className="summary-row">
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="fair-value-box">
        <span className="field-label">{summary.fairValue.label}</span>
        <strong className="fair-value">{summary.fairValue.perOption}</strong>
        <span className="field-hint">{summary.fairValue.line}</span>
      </div>
      {summary.estimateHint && <p className="field-hint">{summary.estimateHint}</p>}
    </>
  );
}

export function LensSettings({ view, ui, state, results, eventCount, onChange, onFocusLens, onGoToField = noop, onSetView = noop }) {
  const { t, tf } = forView(view);
  const lens = ui.focus;
  const title = lens === 'whatIf' ? tf('lenses.whatIf.panelTitle', { count: eventCount }) : t(`lenses.${lens}.panelTitle`);
  const entries = lensSettingsFields(lens, state, results, view);
  const borrowed = borrowedFields(lens, state, view);
  const last = Boolean(groupForLens(lens).borrowsLast);
  const borrowedList = borrowed.map((entry) => (
    <BorrowedField key={entry.path} entry={entry} view={view} state={state} results={results} onGoToField={onGoToField} />
  ));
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
      {groupForLens(lens).events && <EventCards view={view} state={state} results={results} onChange={onChange} />}
      {!last && borrowedList}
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
      {last && borrowedList}
      {lens === 'whatIf' && <LookbackRow view={view} />}
      {/* Sending the notice is an admin task outside the model (CLAUDE.md 7.11.2). */}
      {lens === 'whatIf' && view === 'admin' && (
        <button type="button" className="button" aria-disabled="true" title={t('app.nextHelp')}>
          {t('lensSettings.whatIf.admin.sendNotice')} <span className="badge-next">{t('app.next')}</span>
        </button>
      )}
      {lens === 'accounting' && <AccountingSummary summary={accountingSummary(state, results, view)} />}
      {entries.length > 0 && hasKey(note) && <p className="panel-note">{t(note)}</p>}
      {/* Accounting is the administrator's: participants get a way there (sheet 9, "Read-only state"). */}
      {lens === 'accounting' && view === 'participant' && (
        <button type="button" className="button" onClick={() => onSetView('admin')}>
          {t('app.switchToAdmin')}
        </button>
      )}
    </div>
  );
}
