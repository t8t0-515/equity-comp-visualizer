// The Settings editor (CLAUDE.md section 4, Settings editor screens 1 to 7,
// groups sheets 1 to 8): one dialog over the dimmed screen, with every
// setting in eight groups. It edits a draft; nothing on the screen moves
// until Apply, which writes every change as one Undo step.
//
// The draft is the one copy of state a component may hold, and only while
// the dialog is open. Every edit reruns compute(draft) about 150 ms after
// typing stops; the impact preview compares that with the screen's results.

import { useEffect, useMemo, useRef, useState } from 'react';
import { compute } from '../../engine/compute.js';
import { fieldAt, withLinks } from '../../fields/registry.js';
import { forView } from '../../lib/text.js';
import { getPath } from '../../state/changes.js';
import { defaults } from '../../state/defaults.js';
import { EventCards } from '../SettingsPanel/EventCards.jsx';
import { FieldControl, fieldId } from '../SettingsPanel/Field.jsx';
import { displayValue, fieldErrors } from '../SettingsPanel/fieldText.js';
import { changeCount, draftChanges, editDraft, isDirty } from './draft.js';
import { draftErrors, groupBlocks, groupHeading, groupList, highlight, searchSettings, vestingSummary } from './editorModel.js';
import { fieldNotes, impact } from './impact.js';
import { LinkedText } from '../DetailsPanel/LinkedText.jsx';

/** How long the draft waits after the last edit before it reruns (CLAUDE.md section 4). */
export const RECOMPUTE_MS = 150;

const SCOPE = 'editor';

// The scenario parts compute reads: the draft reruns only when one changes.
const scenarioOf = (s) => [s.version, s.vehicle, s.grant, s.vesting, s.plan, s.holder, s.company, s.settings, s.events];

function useDraftResults(draft) {
  const [results, setResults] = useState(() => compute(draft));
  const parts = scenarioOf(draft);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return undefined;
    }
    const timer = setTimeout(() => setResults(compute(draft)), RECOMPUTE_MS);
    return () => clearTimeout(timer);
  }, parts);
  return results;
}

function Highlighted({ text, query }) {
  if (!query) return text;
  return highlight(text, query).map((part, i) => (part.match ? <mark key={i}>{part.text}</mark> : <span key={i}>{part.text}</span>));
}

function LensTags({ tags, view }) {
  const { t } = forView(view);
  if (tags === 'every') return <span className="lens-tag every">{t('editor.rows.everyBand')}</span>;
  return (
    <span className="lens-tags" aria-label={t('editor.rows.tagsLabel')}>
      {tags.map((lens) => (
        <span key={lens} className={`lens-tag ${lens}`}>
          {t(`editor.lensNames.${lens}`)}
        </span>
      ))}
    </span>
  );
}

/** One row: label and hint, the control with its notes, and the default or why it's read-only. */
function EditorRow({ row, view, draft, draftResults, notes, query, onChange, onGoToGroup }) {
  const { t, tf } = forView(view);
  const { entry } = row;
  const id = fieldId(entry.path, SCOPE);
  const labelId = `${id}-label`;
  const errors = fieldErrors(entry, draftResults, view);
  const invalid = errors.length > 0;
  const errorId = invalid ? `${id}-error` : null;
  const hintId = row.hint ? `${id}-hint` : null;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;
  const value = entry.control === 'toggle' ? getPath(draft, entry.path) : null;
  const classes = ['editor-row', row.changed && 'changed', invalid && 'invalid', row.readOnly && `read-${row.readOnly}`].filter(Boolean).join(' ');
  return (
    <div className={classes}>
      <div className="editor-row-label">
        <span className="field-label" id={labelId}>
          <Highlighted text={row.label} query={query} />
        </span>
        {row.hint && (
          <span className="field-hint" id={hintId}>
            <Highlighted text={row.hint} query={query} />
          </span>
        )}
      </div>
      <div className="editor-row-control">
        <div className="control-line">
          <FieldControl
            entry={entry}
            view={view}
            state={draft}
            results={draftResults}
            onChange={onChange}
            id={id}
            labelId={labelId}
            describedBy={describedBy}
            invalid={invalid}
            readOnly={row.readOnly === 'borrowed'}
          />
          {entry.control === 'toggle' && <span className="switch-text">{displayValue(entry, value, view, draft, draftResults)}</span>}
        </div>
        {row.lock && <p className="lock-reason">{row.lock.reason}</p>}
        {errors.map((error, i) => (
          <div key={error.id} className="row-error">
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
        {!invalid &&
          (notes ?? []).map((note) => (
            <p key={`${note.id}-${note.kind}`} className={`row-note ${note.kind} ${note.level}`}>
              {note.text}
            </p>
          ))}
      </div>
      <div className="editor-row-meta">
        <div className="meta-line">
          {row.home ? (
            <button type="button" className="link-button" onClick={() => onGoToGroup(row.home, entry.path)}>
              {row.right}
            </button>
          ) : (
            <span className="meta-text">{row.right}</span>
          )}
          {row.reset && (
            <button type="button" className="button small reset" onClick={() => onChange(row.reset)} aria-label={tf('editor.rows.resetLabel', { label: row.label })}>
              <span aria-hidden="true">↺ </span>
              {t('editor.rows.reset')}
            </button>
          )}
        </div>
        <LensTags tags={row.tags} view={view} />
      </div>
    </div>
  );
}

function Block({ block, children, view, moreOpen, onToggleMore, onEditAsAdmin }) {
  const { t } = forView(view);
  const headingId = `editor-block-${block.id}`;
  if (block.kind === 'more') {
    return (
      <section className="editor-block more" aria-labelledby={headingId}>
        <div className="block-head">
          <h4 id={headingId}>
            {block.heading}
            <span className="note"> · {block.note}</span>
          </h4>
          <button type="button" className="link-button" aria-expanded={moreOpen} onClick={onToggleMore}>
            {t(moreOpen ? 'editor.more.hide' : 'editor.more.show')}
          </button>
        </div>
        {moreOpen && children}
      </section>
    );
  }
  return (
    <section className={`editor-block ${block.kind}`} aria-labelledby={block.heading ? headingId : undefined}>
      {(block.heading || block.action) && (
        <div className="block-head">
          {block.heading && (
            <h4 id={headingId}>
              {block.heading}
              {block.note && <span className="note"> · {block.note}</span>}
            </h4>
          )}
          {block.action === 'editAsAdmin' && view === 'participant' && (
            <button type="button" className="button small" onClick={onEditAsAdmin}>
              {t('editor.company.editAsAdmin')}
            </button>
          )}
        </div>
      )}
      {children}
    </section>
  );
}

function ImpactFooter({ preview, errors, applyLabel, canApply, view, detailsShown, onToggleDetails, onCancel, onApply }) {
  const { t } = forView(view);
  return (
    <footer className="editor-foot">
      {preview.status === 'ok' && detailsShown && (
        <div className="impact-cards">
          {preview.cards.map((card) => (
            <ImpactCard key={card.lens} card={card} view={view} />
          ))}
          {preview.unchangedCard && (
            <section className="impact-card unchanged">
              <h4>{preview.unchangedCard.title}</h4>
              <p className="muted">{preview.unchangedCard.text}</p>
            </section>
          )}
        </div>
      )}
      <div className="editor-foot-row">
        {preview.status === 'none' && (
          <p className="impact-line">
            <strong>{t('editor.impact.label')}</strong>
            <span className="sep"> · </span>
            {preview.text}
          </p>
        )}
        {preview.status === 'waiting' && (
          <div className="impact-waiting">
            <p>
              {preview.text} {errors[0]}
            </p>
            <p className="impact-line">{preview.fixFirst}</p>
          </div>
        )}
        {preview.status === 'ok' && (
          <p className="impact-line" aria-live="polite">
            {preview.parts.map((part, i) => (
              <span key={part.id}>
                {i > 0 && <span className="sep"> · </span>}
                {part.text}
              </span>
            ))}
            {preview.note && (
              <>
                <span className="sep"> · </span>
                <span className="muted">{preview.note}</span>
              </>
            )}
            <button type="button" className="link-button" aria-expanded={detailsShown} onClick={onToggleDetails}>
              {t(detailsShown ? 'editor.impact.hideDetails' : 'editor.impact.showDetails')}
            </button>
          </p>
        )}
        <div className="editor-actions">
          <button type="button" className="button" onClick={onCancel}>
            {t('editor.buttons.cancel')}
          </button>
          <button type="button" className="button primary" aria-disabled={!canApply || undefined} onClick={() => canApply && onApply()}>
            {applyLabel}
          </button>
        </div>
      </div>
    </footer>
  );
}

function ImpactCard({ card, view }) {
  const { t } = forView(view);
  const [open, setOpen] = useState(false);
  const rows = open && card.more ? [...card.rows, ...card.more.rows] : card.rows;
  return (
    <section className={`impact-card ${card.lens}`}>
      <div className="impact-card-head">
        <h4>
          <span className={`lens-dot ${card.lens}`} aria-hidden="true" />
          {card.title}
        </h4>
        {card.note && <span className="muted">{card.note}</span>}
      </div>
      <dl>
        {rows.map((row) => (
          <div key={row.id} className="impact-row">
            <dt>{row.label}</dt>
            <dd>
              {row.prefix && <span className="muted">{row.prefix} </span>}
              <span className="muted">{row.from}</span>
              <span className="muted"> {t('editor.impact.arrow')} </span>
              <strong>{row.to}</strong>
              {row.unit && <strong> {row.unit}</strong>}
            </dd>
          </div>
        ))}
        {card.findings.map((f) => (
          <div key={f.id} className={`impact-row finding ${f.change}`}>
            <dt>{f.name}</dt>
            <dd>
              <strong>{f.text}</strong>
            </dd>
          </div>
        ))}
      </dl>
      {card.more && !open && (
        <button type="button" className="link-button" onClick={() => setOpen(true)}>
          {card.more.text}
        </button>
      )}
    </section>
  );
}

/**
 * state: the live state. base: the { state, results } on screen, which the
 * preview compares with. start: { group, field } to open at.
 */
export function SettingsEditor({ view, state, base, start, onApply, onClose, onSetView, onOpenTerm = () => {} }) {
  const { t, tf } = forView(view);
  const dialogRef = useRef(null);
  const [draft, setDraft] = useState(state);
  const draftResults = useDraftResults(draft);
  const [groupId, setGroupId] = useState(start.group);
  const [query, setQuery] = useState('');
  const [onlyChanged, setOnlyChanged] = useState(false);
  const [moreOpen, setMoreOpen] = useState(true);
  const [detailsShown, setDetailsShown] = useState(true);
  const [confirming, setConfirming] = useState(false);
  // A glossary term waiting to open in Details once the draft is discarded.
  const [pendingTerm, setPendingTerm] = useState(null);
  const [focusPath, setFocusPath] = useState(start.field);

  // The draft follows the screen's view: "Edit as Administrator" keeps every edit.
  const current = draft.ui === state.ui ? draft : { ...draft, ui: state.ui };
  const ctx = { draft: current, draftResults, view };

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open && dialog.showModal) dialog.showModal();
  }, []);

  // Land on the field the reader came for (screen 1).
  useEffect(() => {
    if (!focusPath) return;
    const el = document.getElementById(fieldId(focusPath, SCOPE));
    if (el) {
      el.focus();
      el.scrollIntoView?.({ block: 'center' });
    }
    setFocusPath(null);
  }, [focusPath, groupId]);

  const edit = (changes) => setDraft((d) => editDraft(d, withLinks(changes)));
  const changes = changeCount(state, current);
  const fromDefaults = changeCount(defaults, current);
  const errors = draftErrors(draftResults);
  const errorMessages = errors.flatMap((path) => {
    const entry = fieldAt(path);
    return entry ? fieldErrors(entry, draftResults, view).map((e) => e.message) : [];
  });
  const preview = useMemo(
    () => impact({ state: base.state, results: base.results, draft: current, draftResults, changes, view }),
    [base, current, draftResults, changes, view],
  );
  const notes = useMemo(() => fieldNotes({ state: base.state, results: base.results, draftResults, view }), [base, draftResults, view]);
  const search = query.trim() ? searchSettings(query, ctx) : null;
  const list = groupList({ ...ctx, search });
  const lockedCount = groupBlocks('acct', ctx).flatMap((b) => b.rows).filter((r) => r.readOnly === 'locked').length;

  const canApply = changes > 0 && errors.length === 0;
  const applyLabel =
    errors.length > 0 ? tf('editor.buttons.fixErrors', { count: errors.length }) : changes > 0 ? tf('editor.buttons.applyCount', { count: changes }) : t('editor.buttons.apply');

  const apply = () => {
    // The results may trail the last keystroke by 150 ms: check the draft itself.
    if (!canApply || compute(current).status === 'inputError') return;
    onApply(draftChanges(state, current));
  };
  const cancel = () => {
    if (isDirty(state, current) && !confirming) setConfirming(true);
    else onClose();
  };
  // "Open in Details" closes the editor like Cancel, asking first if the
  // draft changed (CLAUDE.md 7.12.3).
  const openTerm = (term) => {
    if (isDirty(state, current)) {
      setPendingTerm(term);
      setConfirming(true);
    } else onOpenTerm(term);
  };
  const goToGroup = (id, path = null) => {
    setQuery('');
    setGroupId(id);
    if (path) setFocusPath(path);
  };

  const onKeyDown = (event) => {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      apply();
    }
  };

  const renderRows = (block) =>
    block.rows.map((row) => (
      <EditorRow
        key={row.path}
        row={row}
        view={view}
        draft={current}
        draftResults={draftResults}
        notes={notes.get(row.path)}
        query={search ? query.trim() : null}
        onChange={edit}
        onGoToGroup={goToGroup}
      />
    ));

  const heading = groupHeading(groupId, view);
  const blocks = groupBlocks(groupId, { ...ctx, onlyChanged });
  const summary = groupId === 'vest' ? vestingSummary(current, draftResults, view) : null;

  return (
    <dialog
      ref={dialogRef}
      className="settings-editor"
      aria-labelledby="editor-title"
      onKeyDown={onKeyDown}
      onCancel={(event) => {
        // Escape cancels too, and asks first if anything changed.
        event.preventDefault();
        if (confirming) setConfirming(false);
        else cancel();
      }}
    >
      <header className="editor-head">
        <div className="editor-title">
          <h2 id="editor-title">{t('editor.title')}</h2>
          <p className="muted">{t('editor.subtitle')}</p>
        </div>
        <div className="editor-chips" aria-live="polite">
          <span className={`chip${fromDefaults ? ' changed' : ''}`}>{fromDefaults ? tf('editor.chips.fromDefaults', { count: fromDefaults }) : t('editor.chips.noChanges')}</span>
          {errors.length > 0 && <span className="chip error">{tf('editor.chips.errors', { count: errors.length })}</span>}
          {lockedCount > 0 && view === 'admin' && <span className="chip">{tf('editor.chips.locked', { count: lockedCount })}</span>}
        </div>
        <div className="editor-search">
          <label className="sr-only" htmlFor="editor-search">
            {t('editor.search.label')}
          </label>
          <input id="editor-search" className="input" type="search" placeholder={t('editor.search.placeholder')} value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <div className="editor-only-changed">
          <button type="button" id="editor-only-changed" className="switch" role="switch" aria-checked={onlyChanged} aria-labelledby="editor-only-changed-label" onClick={() => setOnlyChanged(!onlyChanged)}>
            <span className="switch-track" aria-hidden="true" />
          </button>
          <span id="editor-only-changed-label">{t('editor.onlyChanged.label')}</span>
        </div>
        <button type="button" className="icon-button" aria-label={t('editor.close')} onClick={cancel}>
          <span aria-hidden="true">×</span>
        </button>
      </header>

      <div className="editor-body">
        <nav className="editor-groups" aria-label={t('editor.groupList')}>
          <ul>
            {list.map((g) => (
              <li key={g.id}>
                <button
                  type="button"
                  className={`group-item${g.id === groupId && !search ? ' current' : ''}${g.dimmed ? ' dimmed' : ''}`}
                  aria-current={g.id === groupId && !search ? 'true' : undefined}
                  onClick={() => goToGroup(g.id)}
                >
                  <span className="group-name">{g.name}</span>
                  <span className="group-summary">{g.summary}</span>
                  {g.viewOnly && <span className="group-view-only">{t('editor.viewOnly')}</span>}
                  {g.errors > 0 ? (
                    <span className="badge error" aria-label={tf('editor.badges.errors', { count: g.errors })}>
                      {g.errors}
                    </span>
                  ) : search && g.matches > 0 ? (
                    <span className="badge match" aria-label={tf('editor.badges.matches', { count: g.matches })}>
                      {g.matches}
                    </span>
                  ) : g.changed > 0 ? (
                    <span className="badge" aria-label={tf('editor.badges.changed', { count: g.changed })}>
                      {g.changed}
                    </span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
          <p className="editor-keys">
            <kbd>{t('editor.keys.tab')}</kbd> {t('editor.keys.next')} · <kbd>{t('editor.keys.ctrl')}</kbd>+<kbd>{t('editor.keys.enter')}</kbd> {t('editor.keys.apply')} ·{' '}
            <kbd>{t('editor.keys.esc')}</kbd> {t('editor.keys.cancel')}
          </p>
        </nav>

        <div className="editor-main">
          {search ? (
            <>
              <h3>{search.heading}</h3>
              <p className="muted">
                {t('editor.search.sub')}{' '}
                <button type="button" className="link-button" onClick={() => setQuery('')}>
                  {t('editor.search.clear')}
                </button>
              </p>
              {search.groups.map((g) => (
                <section key={g.id} className="editor-block">
                  <div className="block-head">
                    <h4>
                      <button type="button" className="link-button" onClick={() => goToGroup(g.id, g.rows[0]?.path)}>
                        {g.name} ›
                      </button>
                    </h4>
                  </div>
                  {renderRows({ rows: g.rows })}
                </section>
              ))}
              {search.glossary.map((term) => (
                <p key={term.term} className="glossary-row">
                  <strong>{t('editor.search.glossary')} · </strong>
                  <mark>{term.term}</mark>: <LinkedText text={term.text} />{' '}
                  <button type="button" className="link-button" onClick={() => openTerm(term.term)}>
                    {t('editor.search.openInDetails')}
                  </button>
                </p>
              ))}
            </>
          ) : (
            <>
              <h3>{heading.name}</h3>
              <p className="muted">{heading.description}</p>
              {blocks.length === 0 && <p className="muted">{t('editor.onlyChanged.empty')}</p>}
              {blocks.map((block, i) => (
                <div key={block.id}>
                  <Block block={block} view={view} moreOpen={moreOpen} onToggleMore={() => setMoreOpen(!moreOpen)} onEditAsAdmin={() => onSetView('admin')}>
                    {block.kind === 'events' ? <EventCards view={view} state={current} results={draftResults} onChange={edit} scope={SCOPE} headingLevel={4} /> : renderRows(block)}
                  </Block>
                  {summary && i === 0 && <p className="vesting-summary">{summary}</p>}
                </div>
              ))}
            </>
          )}
        </div>
      </div>

      <ImpactFooter
        preview={preview}
        errors={errorMessages}
        applyLabel={applyLabel}
        canApply={canApply}
        view={view}
        detailsShown={detailsShown}
        onToggleDetails={() => setDetailsShown(!detailsShown)}
        onCancel={cancel}
        onApply={apply}
      />

      {confirming && (
        <div className="editor-confirm" role="alertdialog" aria-labelledby="editor-confirm-title" aria-describedby="editor-confirm-text">
          <h3 id="editor-confirm-title">{t('editor.discard.title')}</h3>
          <p id="editor-confirm-text">{tf('editor.discard.text', { count: changes })}</p>
          <div className="editor-actions">
            <button
              type="button"
              className="button"
              autoFocus
              onClick={() => {
                setConfirming(false);
                setPendingTerm(null);
              }}
            >
              {t('editor.discard.keep')}
            </button>
            <button type="button" className="button primary" onClick={() => (pendingTerm ? onOpenTerm(pendingTerm) : onClose())}>
              {t('editor.discard.discard')}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
