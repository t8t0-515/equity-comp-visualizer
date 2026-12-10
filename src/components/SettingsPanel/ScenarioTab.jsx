// The Scenario tab: the first four groups of settings, drawn from the field
// registry (CLAUDE.md section 4), so its labels, limits and checks are the
// ones the Settings editor will show. Fields marked "more" fold under a More
// row, which opens by itself when one of them needs a fix.

import { useState } from 'react';
import { groupById, SCENARIO_GROUPS } from '../../fields/groups.js';
import { fieldAt, inSidePanel, isShown } from '../../fields/registry.js';
import { forView } from '../../lib/text.js';
import { Field } from './Field.jsx';

/** The paths of the fields with an input error, in the order the engine reports them. */
export function erroredPaths(results) {
  if (results?.status !== 'inputError') return [];
  return [...new Set(results.findings.filter((f) => f.level === 'inputError').map((f) => f.items[0]))];
}

/** The sections of one group as the Scenario tab shows them for this state: [{ id, heading, main, more }]. */
export function visibleSections(groupId, state, view) {
  const { t } = forView(view);
  const group = groupById(groupId);
  return group.sections.map((section) => {
    const entries = section.fields.map(fieldAt).filter((entry) => inSidePanel(entry) && isShown(entry, state));
    return {
      id: section.id ?? groupId,
      heading: section.id ? t(`${group.key}.sections.${section.id}`) : t(`${group.key}.name`),
      main: entries.filter((entry) => !entry.more),
      more: entries.filter((entry) => entry.more),
    };
  });
}

function MoreFields({ id, entries, open, onToggle, renderField, view }) {
  const { t } = forView(view);
  const panelId = `more-${id}`;
  return (
    <>
      <div className="more-row">
        <span className="field-label">{t('editor.more.label')}</span>
        <span className="note">{t('editor.more.note')}</span>
        <button type="button" className="link-button" aria-expanded={open} aria-controls={panelId} onClick={onToggle}>
          {t(open ? 'editor.more.hide' : 'editor.more.show')}
        </button>
      </div>
      <div id={panelId} hidden={!open}>
        {open && entries.map(renderField)}
      </div>
    </>
  );
}

export function ScenarioTab({ view, state, results, onChange }) {
  const [moreOpen, setMoreOpen] = useState({});
  const errored = erroredPaths(results);
  const firstError = errored[0] ?? null;

  const renderField = (entry) => (
    <Field
      key={entry.path}
      entry={entry}
      view={view}
      state={state}
      results={results}
      onChange={onChange}
      lastValidNote={entry.path === firstError}
    />
  );

  return SCENARIO_GROUPS.map((groupId) =>
    visibleSections(groupId, state, view).map((section) => {
      const headingId = `scenario-${section.id}`;
      const needsFix = section.more.some((entry) => errored.includes(entry.path));
      const open = Boolean(moreOpen[section.id]) || needsFix;
      return (
        <section key={section.id} className="scenario-group" aria-labelledby={headingId}>
          <h3 className="eyebrow" id={headingId}>
            {section.heading}
          </h3>
          {section.main.map(renderField)}
          {section.more.length > 0 && (
            <MoreFields
              id={section.id}
              entries={section.more}
              open={open}
              view={view}
              renderField={renderField}
              onToggle={() => setMoreOpen((was) => ({ ...was, [section.id]: !open }))}
            />
          )}
        </section>
      );
    }),
  );
}
