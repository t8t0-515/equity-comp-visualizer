// The screen (Participant vs Admin screen 2): the header, the settings panel on
// the left, and on the right the grant strip, the lens bar, the timeline and
// Details. Every change goes through the one state object and reruns the
// whole pipeline (CLAUDE.md section 4).

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { compute } from './engine/compute.js';
import { applyChanges } from './state/changes.js';
import { groupById } from './fields/groups.js';
import { fieldAt, withLinks } from './fields/registry.js';
import { forView } from './lib/text.js';
import { canOpenLens, LENSES } from './state/ui.js';
import { addEvent } from './state/events.js';
import { decodeHash, shareUrl, useUrlSync } from './state/urlSync.js';
import { canReset, changedSinceLink, useAppState } from './state/useAppState.js';
import { bannerMessage, conflictCount, dismissedFindings, dismissKey, fixedMessage } from './components/ConflictBanner/banner.js';
import { ConflictBanner } from './components/ConflictBanner/ConflictBanner.jsx';
import { DetailsPanel } from './components/DetailsPanel/DetailsPanel.jsx';
import { detailsFor, glossarySelection, suggestionsFor } from './components/DetailsPanel/details.js';
import { GrantStrip } from './components/GrantStrip/GrantStrip.jsx';
import { Header, LinkNotice } from './components/Header/Header.jsx';
import { LensBar } from './components/LensBar/LensBar.jsx';
import { BottomPanel, bottomPanel } from './components/panels/BottomPanel.jsx';
import { fieldId } from './components/SettingsPanel/Field.jsx';
import { SettingsPanel } from './components/SettingsPanel/SettingsPanel.jsx';
import { Timeline } from './components/Timeline/Timeline.jsx';
import { chipSelection } from './components/Timeline/taxBand.js';
import { ADD_EVENT } from './components/SettingsPanel/EventCards.jsx';
import { SettingsEditor } from './components/SettingsEditor/SettingsEditor.jsx';
import { AppliedNote } from './components/SettingsEditor/AppliedNote.jsx';
import { appliedNote } from './components/SettingsEditor/impact.js';
import { ArticleDialog } from './components/Wiki/ArticleDialog.jsx';
import { articleFor, hasArticle } from './components/Wiki/article.js';
import { AboutDialog } from './components/About/AboutDialog.jsx';
import { aboutFor } from './components/About/about.js';

const FIRST_FIELD = 'grant.date';

// How long "Fixed" stays before it fades (sheet 21H: "a few seconds").
const FIXED_MS = 6000;

function openedLink() {
  const loaded = decodeHash(window.location.hash);
  return { ...loaded, linked: loaded.notice === null && window.location.hash ? loaded.state : null };
}

// Text fields take Ctrl+Z as their own; elsewhere it undoes the last change.
const isTextField = (el) => el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);

// The panel for the band in focus, left of Details (sheet 23).
function BottomRow({ view, shown, ui, dimmed, actions, onReadArticle }) {
  const panel = shown ? bottomPanel(shown.state, shown.results, view, ui.focus, ui.selection) : null;
  const details = shown ? detailsFor(ui.selection, shown.state, shown.results, view, ui.lenses) : null;
  const suggestions = shown && !details ? suggestionsFor(shown.state, shown.results, view, ui.lenses) : [];
  const dismissed = shown
    ? dismissedFindings(shown.results, ui.dismissed).map((f) => ({ key: dismissKey(f), ...bannerMessage(f, shown.state, view) }))
    : [];
  const showAgain = (key) => actions.change({ 'ui.dismissed': ui.dismissed.filter((k) => k !== key) });
  return (
    <div className={`bottom-row${panel ? ' with-panel' : ''}`}>
      {panel && <BottomPanel panel={panel} dimmed={dimmed} />}
      <DetailsPanel
        view={view}
        dimmed={dimmed}
        details={details}
        suggestions={suggestions}
        selection={ui.selection}
        dismissed={dismissed}
        onShowAgain={showAgain}
        onSelect={actions.select}
        onFocusLens={actions.focusLens}
        onChange={actions.change}
        onReadArticle={onReadArticle}
      />
    </div>
  );
}

export default function App() {
  const [opened] = useState(openedLink);
  const { state, actions } = useAppState(opened.state);
  const [notice, setNotice] = useState(opened.notice);
  const [linked, setLinked] = useState(opened.linked);
  // The panel follows the lens in focus on Lens settings, and falls back to
  // Scenario with no lens open (open question 36, settled).
  const [tab, setTab] = useState('lens');
  const [focusField, setFocusField] = useState(null);
  // The Settings editor, while open: the group and field it opened at. Which
  // group is open and what's typed in it are the dialog's own (section 4).
  const [editor, setEditor] = useState(null);
  // The article dialog, while open: the terms read, the last one shown. Like
  // the selection, it isn't saved in the link (CLAUDE.md 7.12.4).
  const [reading, setReading] = useState(null);
  const reader = useRef(null);
  // The green note after Apply, and the bands the change moved (screen 4).
  const [applied, setApplied] = useState(null);
  const opener = useRef(null);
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

  // A field lives on the Scenario tab, or on the Lens settings of the lens
  // whose group holds it, which opens or takes focus to show it.
  const openLenses = state.ui.lenses;
  const goToField = useCallback(
    (path) => {
      const lens = groupById(fieldAt(path)?.group)?.lens;
      if (lens && openLenses.includes(lens)) actions.focusLens(lens);
      else if (lens) actions.toggleLens(lens);
      setTab(lens ? 'lens' : 'scenario');
      setFocusField(path);
    },
    [actions, openLenses],
  );

  // A newly opened lens takes focus, so its settings are ready the moment its
  // band appears (sheet 13).
  const onToggleLens = (lens) => {
    if (!state.ui.lenses.includes(lens) && canOpenLens(state.ui, lens)) setTab('lens');
    actions.toggleLens(lens);
  };

  useEffect(() => {
    const onKeyDown = (event) => {
      // The Settings editor takes its own keys: Escape cancels it, and Undo waits.
      if (document.querySelector('dialog.settings-editor[open], dialog.article-dialog[open]')) return;
      // Escape empties Details (sheet 24A), unless a field is being typed in.
      if (event.key === 'Escape' && !isTextField(document.activeElement)) {
        actions.select(null);
        return;
      }
      if (event.key.toLowerCase() !== 'z' || !(event.ctrlKey || event.metaKey) || event.shiftKey) return;
      if (isTextField(document.activeElement)) return;
      event.preventDefault();
      actions.undo();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [actions]);

  // The banner's buttons (CLAUDE.md 7.11.2): a fix changes state in one Undo
  // step and says what moved; open opens the Settings editor at the setting,
  // where the impact preview shows the effect; dismiss hides a warning.
  const [fixed, setFixed] = useState(null);
  useEffect(() => {
    if (!fixed) return undefined;
    const timer = setTimeout(() => setFixed(null), FIXED_MS);
    return () => clearTimeout(timer);
  }, [fixed]);
  const onBannerButton = (message, button) => {
    const finding = results.findings.find((f) => f.id === message.id);
    if (button.kind === 'change') {
      setFixed(fixedMessage(finding, button, compute(applyChanges(state, button.change)), view));
      actions.change(button.change);
    } else if (button.kind === 'open') {
      openEditor(button.field);
    } else if (button.kind === 'dismiss') {
      actions.change({ 'ui.dismissed': [...state.ui.dismissed, button.key] });
    }
  };
  // A what-if diamond opens its event's chip in Details, opening the What-if
  // lens when there's room for it (sheet 10).
  const onWhatIfMark = (chip) => {
    if (!state.ui.lenses.includes('whatIf')) {
      if (!canOpenLens(state.ui, 'whatIf')) return;
      onToggleLens('whatIf');
    } else actions.focusLens('whatIf');
    actions.select(chipSelection('whatIf', chip));
  };
  // The band's quick-add buttons: one adds an event, "More events" opens the
  // What-if settings at the Add event menu.
  const onAddEvent = (type) => {
    if (type !== 'more') {
      actions.change(addEvent(state, type));
      return;
    }
    if (state.ui.lenses.includes('whatIf')) actions.focusLens('whatIf');
    else onToggleLens('whatIf');
    setTab('lens');
    setFocusField(ADD_EVENT);
  };

  const onUndoFix = () => {
    actions.undo();
    setFixed(null);
  };
  const conflicts = Object.fromEntries(LENSES.map((lens) => [lens, conflictCount(shown?.results, lens)]));

  // A setting's linked switches move with it, in the same Undo step.
  const onFieldChange = useCallback((changes, coalesce) => actions.change(withLinks(changes), coalesce), [actions]);

  const getLink = () => shareUrl(state, window.location);

  // The editor opens at a setting: its group, with the field focused (screen 1).
  const openEditor = (path) => {
    opener.current = document.activeElement;
    const entry = fieldAt(path);
    const group = path === 'events' || path?.startsWith('events.') ? 'wi' : entry?.group ?? 'grant';
    const field = path === 'events' ? (state.events.length ? 'events.0.date' : ADD_EVENT) : path;
    setEditor({ group, field });
  };
  // Focus goes back to whatever opened the editor (design doc, page 3).
  const closeEditor = () => {
    setEditor(null);
    const back = opener.current;
    if (back && document.contains(back)) setTimeout(() => back.focus(), 0);
  };
  // "Open in Details" on a glossary match: the editor closes, the entry opens
  // in Details, and its heading takes focus (CLAUDE.md 7.12.3).
  const openTermFromEditor = (term) => {
    setEditor(null);
    actions.select(glossarySelection(term, state.ui.selection));
    setTimeout(() => document.getElementById('details-heading')?.focus(), 0);
  };
  // Articles (CLAUDE.md 7.12.4). Focus goes back to whatever opened the dialog.
  const openArticle = (term) => {
    reader.current = document.activeElement;
    setReading([term]);
  };
  const closeArticle = () => {
    setReading(null);
    const back = reader.current;
    if (back && document.contains(back)) setTimeout(() => back.focus(), 0);
  };
  // A link inside an article: the term's own article, or its entry in Details.
  const followArticleLink = (term) => {
    if (hasArticle(term)) {
      setReading([...reading, term]);
      return;
    }
    setReading(null);
    actions.select(glossarySelection(term, state.ui.selection));
    setTimeout(() => document.getElementById('details-heading')?.focus(), 0);
  };
  // About (CLAUDE.md 7.13): a dialog from the footer, not saved in the link.
  const [aboutOpen, setAboutOpen] = useState(false);
  const aboutOpener = useRef(null);
  const openAbout = () => {
    aboutOpener.current = document.activeElement;
    setAboutOpen(true);
  };
  const closeAbout = () => {
    setAboutOpen(false);
    const back = aboutOpener.current;
    if (back && document.contains(back)) setTimeout(() => back.focus(), 0);
  };
  const onApplyDraft = (changes) => {
    const after = applyChanges(state, changes);
    setApplied({ ...appliedNote({ before: state, after, beforeResults: results, afterResults: compute(after), view }), firstPath: Object.keys(changes)[0] });
    actions.change(changes);
    closeEditor();
  };
  // The note stays until the next change to the scenario.
  const appliedFor = useRef(null);
  useEffect(() => {
    if (!applied) {
      appliedFor.current = null;
      return;
    }
    if (appliedFor.current === null) appliedFor.current = results;
    else if (appliedFor.current !== results) setApplied(null);
  }, [applied, results]);
  const updated = applied ? applied.lenses : [];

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
          onChange={onFieldChange}
          onFocusLens={actions.focusLens}
          onGoToField={goToField}
          onSetView={actions.setView}
        />
        <main className="main">
          <GrantStrip
            view={view}
            lenses={state.ui.lenses}
            shown={shown}
            currentState={state}
            current={results}
            onEdit={() => openEditor(FIRST_FIELD)}
            onFixField={goToField}
            onOpenField={openEditor}
          />
          <LensBar view={view} ui={state.ui} eventCount={state.events.length} conflicts={conflicts} changed={updated} onToggle={onToggleLens} />
          {applied && (
            <AppliedNote
              view={view}
              note={applied}
              onUndo={() => {
                actions.undo();
                setApplied(null);
              }}
              onEditAgain={() => openEditor(applied.firstPath)}
              onDismiss={() => setApplied(null)}
            />
          )}
          {shown && (
            <ConflictBanner view={view} state={shown.state} results={shown.results} fixed={fixed} onButton={onBannerButton} onUndo={onUndoFix} />
          )}
          <Timeline
            view={view}
            shown={shown}
            dimmed={needsFix}
            ui={state.ui}
            updated={updated}
            onSelect={actions.select}
            onFocusLens={actions.focusLens}
            onPlanExercise={() => goToField('plan.exercise.enabled')}
            onWhatIfMark={onWhatIfMark}
            onAddEvent={onAddEvent}
          />
          <BottomRow view={view} shown={shown} ui={state.ui} dimmed={needsFix} actions={actions} onReadArticle={openArticle} />
        </main>
      </div>
      <footer className="footer">
        <p>{t('app.disclaimer')}</p>
        <button type="button" className="link-button" onClick={openAbout}>
          {t('app.about.open')}
        </button>
      </footer>
      {aboutOpen && <AboutDialog about={aboutFor(view)} onClose={closeAbout} />}
      {reading && (
        <ArticleDialog
          view={view}
          article={articleFor(reading.at(-1), (shown ?? { state }).state, (shown ?? { results }).results, view)}
          back={reading.length > 1 ? { label: t('wiki.back', { label: articleFor(reading.at(-2), state, results, view).title }) } : null}
          onClose={closeArticle}
          onTerm={followArticleLink}
          onBack={() => setReading(reading.slice(0, -1))}
        />
      )}
      {editor && (
        <SettingsEditor
          view={view}
          state={state}
          base={shown ?? { state, results }}
          start={editor}
          onApply={onApplyDraft}
          onClose={closeEditor}
          onSetView={actions.setView}
          onOpenTerm={openTermFromEditor}
        />
      )}
    </>
  );
}
