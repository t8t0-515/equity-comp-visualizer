// The settings panel (How It Works sheet 18): two tabs, Scenario and Lens
// settings. Lens settings follows the lens in focus; with no lens open the
// panel falls back to the Scenario tab (sheet 20A). Each lens's own fields
// join with its milestone (3 to 6); until then its tab names the lens and
// what it answers.

import { forView } from '../../lib/text.js';
import { ScenarioTab } from './ScenarioTab.jsx';

export const PANEL_TABS = ['scenario', 'lens'];

/** The tab that shows: Lens settings needs a lens in focus. */
export const activeTab = (tab, ui) => (tab === 'lens' && ui.focus ? 'lens' : 'scenario');

function LensSettings({ view, lens, eventCount }) {
  const { t, tf } = forView(view);
  const title = lens === 'whatIf' ? tf('lenses.whatIf.panelTitle', { count: eventCount }) : t(`lenses.${lens}.panelTitle`);
  return (
    <div>
      <h3 className="eyebrow lens-settings-title">
        <span className={`lens-dot ${lens}`} aria-hidden="true" />
        {title}
      </h3>
      <p className="field-hint">{t(`lenses.${lens}.question`)}</p>
    </div>
  );
}

export function SettingsPanel({ view, ui, tab, onTab, state, results, eventCount, onChange }) {
  const { t } = forView(view);
  const active = activeTab(tab, ui);
  const labels = { scenario: t('scenarioTab.tab'), lens: t('scenarioTab.settingsTab') };

  function onKeyDown(event) {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const next = PANEL_TABS[(PANEL_TABS.indexOf(active) + 1) % PANEL_TABS.length];
    if (next === 'lens' && !ui.focus) return;
    event.preventDefault();
    onTab(next);
    document.getElementById(`panel-tab-${next}`)?.focus();
  }

  return (
    <aside className="card settings-panel" aria-label={t('sections.settings')}>
      <div className="segment panel-tabs" role="tablist" onKeyDown={onKeyDown}>
        {PANEL_TABS.map((id) => {
          const unavailable = id === 'lens' && !ui.focus;
          return (
            <button
              key={id}
              id={`panel-tab-${id}`}
              type="button"
              role="tab"
              aria-selected={active === id}
              aria-controls={`panel-${id}`}
              aria-disabled={unavailable || undefined}
              tabIndex={active === id ? 0 : -1}
              onClick={() => (unavailable ? null : onTab(id))}
            >
              {labels[id]}
            </button>
          );
        })}
      </div>
      {/* Both panels stay mounted, so the Scenario tab keeps its open More rows. */}
      <div id="panel-scenario" role="tabpanel" aria-labelledby="panel-tab-scenario" hidden={active !== 'scenario'}>
        <ScenarioTab view={view} state={state} results={results} onChange={onChange} />
      </div>
      <div id="panel-lens" role="tabpanel" aria-labelledby="panel-tab-lens" hidden={active !== 'lens'}>
        {ui.focus && <LensSettings view={view} lens={ui.focus} eventCount={eventCount} />}
      </div>
    </aside>
  );
}
