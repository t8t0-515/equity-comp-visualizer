// Grant strip (How It Works sheet 19). While an input needs a fix, the strip
// keeps the last valid scenario and adds a red pill that leads to the field
// (sheet 19H), so a screenshot never shows numbers that don't add up.

import { forView } from '../../lib/text.js';
import { accountingPill, fixPills, stripParts, whatIfPill } from './phrases.js';

/**
 * shown: the { state, results } on screen, or null before any valid result.
 * currentState and current: the state as it is now and its results, which
 * name the fields that need a fix.
 */
export function GrantStrip({ view, lenses, shown, currentState, current, onEdit, onFixField, onOpenField = () => {} }) {
  const { t } = forView(view);
  const parts = shown ? stripParts(shown.state, shown.results, view) : [];
  const basis = shown ? accountingPill(shown.results, view, lenses) : null;
  const fixes = fixPills(currentState, current, view);
  const whatIf = shown ? whatIfPill(shown.state, view) : null;

  return (
    <section className="card grant-strip" aria-label={t('sections.grantStrip')}>
      <div className="grant-strip-body">
        <p className="grant-strip-line">
          <span className="label">{t('grantStrip.label')}</span>
          {parts.map((part) => (
            <button
              key={part.id}
              type="button"
              className={`strip-part${part.changed && !part.segments ? ' changed' : ''}${part.segments ? ' segmented' : ''}${part.cancelled ? ' cancelled' : ''}`}
              aria-describedby="strip-part-hint"
              onClick={() => onOpenField(part.field)}
            >
              {part.segments ? <Segments segments={part.segments} /> : part.text}
            </button>
          ))}
          <span id="strip-part-hint" className="sr-only">
            {t('grantStrip.partHint')}
          </span>
        </p>
        {(basis || whatIf || fixes.length > 0) && (
          <div className="strip-pills">
            {whatIf && (
              <button type="button" className="pill whatIf" aria-describedby="strip-part-hint" onClick={() => onOpenField('events')}>
                <span className="lens-diamond" aria-hidden="true" />
                {whatIf}
              </button>
            )}
            {/* The basis is company policy: a link for the administrator, plain text for the participant. */}
            {basis && view === 'admin' && (
              <button type="button" className="pill accounting" aria-describedby="strip-part-hint" onClick={() => onOpenField('settings.accounting.standard')}>
                <span className="lens-dot accounting" aria-hidden="true" />
                {basis}
              </button>
            )}
            {basis && view !== 'admin' && (
              <span className="pill accounting">
                <span className="lens-dot accounting" aria-hidden="true" />
                {basis}
              </span>
            )}
            {fixes.map((fix) => (
              <button key={fix.path} type="button" className="pill fix" onClick={() => onFixField(fix.path)}>
                {fix.text}
              </button>
            ))}
          </div>
        )}
      </div>
      <button type="button" className="button" onClick={onEdit}>
        {t('grantStrip.edit')}
      </button>
    </section>
  );
}

// A part in segments outlines only the ones that changed (sheets 19B and
// 19E). Plain neighbors keep the "·" between them; an outline is its own
// separator.
function Segments({ segments }) {
  return segments.map((segment, i) => {
    const prev = segments[i - 1];
    const dot = prev && !prev.changed && !segment.changed;
    return (
      <span key={segment.text}>
        {prev && (dot ? ' · ' : ' ')}
        <span className={`strip-segment${segment.changed ? ' changed' : ''}`}>{segment.text}</span>
      </span>
    );
  });
}
