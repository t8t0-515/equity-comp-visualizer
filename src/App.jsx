// The screen (Participant vs Admin screen 2): the header, the settings panel on
// the left, and on the right the grant strip, the lens bar, the timeline and
// Details. Every change goes through the one state object and reruns the
// whole pipeline (CLAUDE.md section 4).

import { useCallback, useEffect, useMemo, useState } from 'react';
import { compute } from './engine/compute.js';
import { forView } from './lib/text.js';
import { decodeHash, shareUrl, useUrlSync } from './state/urlSync.js';
import { canReset, changedSinceLink, useAppState } from './state/useAppState.js';
import { DetailsPanel } from './components/DetailsPanel/DetailsPanel.jsx';
import { GrantStrip } from './components/GrantStrip/GrantStrip.jsx';
import { Header, LinkNotice } from './components/Header/Header.jsx';
import { LensBar } from './components/LensBar/LensBar.jsx';
import { fieldId } from './components/SettingsPanel/Field.jsx';
import { SettingsPanel } from './components/SettingsPanel/SettingsPanel.jsx';
import { Timeline } from './components/Timeline/Timeline.jsx';

const FIRST_FIELD = 'grant.date';

function openedLink() {
  const loaded = decodeHash(window.location.hash);
  return { ...loaded, linked: loaded.notice === null && window.location.hash ? loaded.state : null };
}

// Text fields take Ctrl+Z as their own; elsewhere it undoes the last change.
const isTextField = (el) => el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);

export default function App() {
  const [opened] = useState(openedLink);
  const { state, actions } = useAppState(opened.state);
  const [notice, setNotice] = useState(opened.notice);
  const [linked, setLinked] = useState(opened.linked);
  const [tab, setTab] = useState('scenario');
  const [focusField, setFocusField] = useState(null);
  const view = state.ui.view;
  const { t } = forView(view);

  const onLoad = useCallback(
    (loaded) => {
      actions.load(loaded.state);
      setNotice(loaded.notice);
      setLinked(loaded.notice === null && window.location.hash ? loaded.state : null);
    },
    [actions],
  );
  useUrlSync(state, onLoad);

  // compute never reads ui, so switching the view or a lens doesn't rerun it.
  // State changes copy only the objects on the changed path, so these stay the
  // same objects until the scenario itself changes.
  const { version, vehicle, grant, vesting, plan, holder, company, settings, events } = state;
  const results = useMemo(() => compute(state), [version, vehicle, grant, vesting, plan, holder, company, settings, events]);

  // While an input needs a fix, the rest of the screen keeps the last valid
  // result, dimmed (CLAUDE.md 7.8.8).
  const [lastValid, setLastValid] = useState(null);
  if (results.status !== 'inputError' && lastValid?.results !== results) setLastValid({ state, results });
  const needsFix = results.status === 'inputError';
  const shown = needsFix ? lastValid : { state, results };

  // Bring a field into view and focus it once the Scenario tab shows it.
  useEffect(() => {
    if (!focusField) return;
    const el = document.getElementById(fieldId(focusField));
    if (el) {
      el.focus();
      el.scrollIntoView?.({ block: 'center' });
    }
    setFocusField(null);
  }, [focusField]);

  const goToField = useCallback((path) => {
    setTab('scenario');
    setFocusField(path);
  }, []);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key.toLowerCase() !== 'z' || !(event.ctrlKey || event.metaKey) || event.shiftKey) return;
      if (isTextField(document.activeElement)) return;
      event.preventDefault();
      actions.undo();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [actions]);

  const getLink = () => shareUrl(state, window.location);

  return (
    <>
      <Header
        view={view}
        canReset={canReset(state)}
        changedSinceLink={changedSinceLink(state, linked)}
        onReset={actions.reset}
        onSetView={actions.setView}
        getLink={getLink}
      />
      {notice && <LinkNotice view={view} notice={notice} onDismiss={() => setNotice(null)} />}
      <div className="layout">
        <SettingsPanel
          view={view}
          ui={state.ui}
          tab={tab}
          onTab={setTab}
          state={state}
          results={results}
          eventCount={state.events.length}
          onChange={actions.change}
        />
        <main className="main">
          <GrantStrip
            view={view}
            lenses={state.ui.lenses}
            shown={shown}
            currentState={state}
            current={results}
            onEdit={() => goToField(FIRST_FIELD)}
            onFixField={goToField}
          />
          <LensBar view={view} ui={state.ui} eventCount={state.events.length} onToggle={actions.toggleLens} />
          <Timeline view={view} shown={shown} dimmed={needsFix} />
          <div className="bottom-row">
            <DetailsPanel view={view} dimmed={needsFix} />
          </div>
        </main>
      </div>
      <footer className="footer">
        <p>{t('app.disclaimer')}</p>
      </footer>
    </>
  );
}
