// Details (How It Works sheet 24). It explains whatever was clicked last: what
// the thing is, why it happened, which rule produced it, and what the reader
// can do about it. The eyebrow takes the color of the lens it came from. With
// nothing selected it says what it's for and suggests three things to click
// (CLAUDE.md 7.8.9). Escape clears the selection.

import { useEffect, useRef, useState } from 'react';
import { forView } from '../../lib/text.js';
import { LinkedText } from './LinkedText.jsx';
import { glossarySelection } from './details.js';

function EmptyDetails({ view, suggestions, onPick }) {
  const { t } = forView(view);
  return (
    <>
      <p className="details-label">{t('details.empty.title')}</p>
      <h3 id="details-heading">{t('details.empty.heading')}</h3>
      <p>{t('details.empty.text')}</p>
      {suggestions.length > 0 && (
        <>
          <p className="details-suggest-label">{t('details.empty.suggestions')}</p>
          <ul className="details-suggestions">
            {suggestions.map((s) => (
              <li key={s.selection}>
                <button type="button" className={`link-button lens-link ${s.lens}`} onClick={() => onPick(s)}>
                  <span className={`lens-dot ${s.lens}`} aria-hidden="true" />
                  {s.label}
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

// A list of other topics to open: the chips on a marker's date, or related topics.
function TopicLinks({ label, links = [], onPick }) {
  if (links.length === 0) return null;
  return (
    <>
      <p className="details-suggest-label">{label}</p>
      <ul className="details-suggestions">
        {links.map((s) => (
          <li key={s.selection}>
            <button type="button" className={`link-button lens-link ${s.lens}`} onClick={() => onPick(s)}>
              <span className={`lens-dot ${s.lens}`} aria-hidden="true" />
              {s.label}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

// The math is open only while its button says so; a new selection starts closed.
// A glossary link or "Back to" replaces the topic, and the button that was
// pressed goes with it, so the heading takes focus instead (focusHeading).
function TopicDetails({ view, details, focusHeading, onChange, onPick, onTerm, onBack, onReadArticle }) {
  const { t } = forView(view);
  const [showMath, setShowMath] = useState(false);
  const heading = useRef(null);
  useEffect(() => {
    if (focusHeading) heading.current?.focus();
  }, [focusHeading]);
  return (
    <>
      <p className={`details-eyebrow ${details.lens}`}>{details.eyebrow}</p>
      <h3 id="details-heading" ref={heading} tabIndex={-1}>
        {showMath && details.mathTitle ? details.mathTitle : details.heading}
      </h3>
      {showMath && details.math ? (
        <ol className="details-math">
          {details.math.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ol>
      ) : (
        details.body.map((paragraph) => (
          <p key={paragraph}>
            <LinkedText text={paragraph} onTerm={onTerm} />
          </p>
        ))
      )}
      {details.facts.map((fact) => (
        <p key={fact} className="details-fact">
          <LinkedText text={fact} onTerm={onTerm} />
        </p>
      ))}
      {details.notModeled && (
        <p className="details-not-modeled">
          <strong>{t('details.notModeledPrefix')}</strong> <LinkedText text={details.notModeled} onTerm={onTerm} />
        </p>
      )}
      {details.article && (
        <p className="details-read">
          <button type="button" className="button" onClick={() => onReadArticle(details.article)}>
            {t('wiki.readArticle')}
          </button>
        </p>
      )}
      {details.back && (
        <p className="details-back">
          <button type="button" className="link-button" onClick={() => onBack(details.back.selection)}>
            {details.back.label}
          </button>
        </p>
      )}
      {(details.math || details.actions.length > 0) && (
        <div className="details-actions">
          {details.math && (
            <button type="button" className="button" aria-expanded={showMath} onClick={() => setShowMath((open) => !open)}>
              {t(showMath ? 'details.hideMath' : 'details.showMath')}
            </button>
          )}
          {details.actions.map((action) => (
            <button key={action.label} type="button" className="button" onClick={() => onChange(action.change)}>
              {action.label}
            </button>
          ))}
        </div>
      )}
      {details.commonMistake && (
        <p className="details-mistake">
          <strong>{t('details.commonMistake')}</strong> <LinkedText text={details.commonMistake} onTerm={onTerm} />
        </p>
      )}
      <TopicLinks label={t('details.spine.onThisDate')} links={details.onThisDate} onPick={onPick} />
      <TopicLinks label={t('details.related')} links={details.related} onPick={onPick} />
      {details.rule && (
        <p className="details-rule">
          {t('details.rulePrefix')} {details.rule}
          {details.source && ` · ${details.source}`}
        </p>
      )}
    </>
  );
}

const noop = () => {};

// Warnings the reader dismissed: one line each, with Show again (CLAUDE.md 7.11.2).
function Dismissed({ view, dismissed, onShowAgain }) {
  const { t } = forView(view);
  return (
    <div className="details-dismissed">
      {dismissed.map((d) => (
        <p key={d.key}>
          <span className="details-label">{t('banner.dismissed.label')}</span> <strong>{d.lead}</strong> {d.short}{' '}
          <button type="button" className="link-button" onClick={() => onShowAgain(d.key)}>
            {t('banner.dismissed.showAgain')}
          </button>
        </p>
      ))}
    </div>
  );
}

export function DetailsPanel({
  view,
  dimmed,
  details = null,
  suggestions = [],
  selection = null,
  dismissed = [],
  onSelect = noop,
  onFocusLens = noop,
  onChange = noop,
  onShowAgain = noop,
  onReadArticle = noop,
}) {
  const pick = (s) => {
    onSelect(s.selection);
    onFocusLens(s.lens);
  };
  // A glossary link and "Back to" change only the selection: they don't move
  // the lens focus (CLAUDE.md 7.12.3).
  // Only the selection a link opened takes focus; a chip clicked later doesn't.
  const [focusFor, setFocusFor] = useState(null);
  useEffect(() => {
    if (focusFor !== null && selection !== focusFor) setFocusFor(null);
  }, [selection, focusFor]);
  const goTo = (next) => {
    setFocusFor(next);
    onSelect(next);
  };
  const openTerm = (term) => goTo(glossarySelection(term, selection));
  return (
    <section className={`card details${dimmed ? ' dimmed' : ''}`} aria-labelledby="details-heading" aria-live="polite">
      {details ? (
        <TopicDetails
          key={selection}
          view={view}
          details={details}
          focusHeading={focusFor !== null && focusFor === selection}
          onChange={onChange}
          onPick={pick}
          onTerm={openTerm}
          onBack={goTo}
          onReadArticle={onReadArticle}
        />
      ) : (
        <EmptyDetails view={view} suggestions={suggestions} onPick={pick} />
      )}
      {dismissed.length > 0 && <Dismissed view={view} dismissed={dismissed} onShowAgain={onShowAgain} />}
    </section>
  );
}
