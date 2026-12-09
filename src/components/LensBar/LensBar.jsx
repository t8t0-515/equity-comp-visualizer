// Lens bar (How It Works sheet 20): four toggle buttons and a count. Open
// lenses take their color, with their name, and the one in focus gets a dark
// ring. With three open, a fourth button goes dashed and its tooltip says how
// to get it (CLAUDE.md 7.8.5). The red conflict count and the "changed" dot
// on closed lenses arrive with the banner and the bands (milestones 3 and 4).

import { forView } from '../../lib/text.js';
import { canOpenLens, LENSES } from '../../state/ui.js';

/** The words on one lens button and its accessible name. */
export function lensButton(lens, ui, eventCount, view = 'participant') {
  const { t, tf } = forView(view);
  const name = t(`lenses.${lens}.name`);
  const open = ui.lenses.includes(lens);
  const shown = lens === 'whatIf' && eventCount > 0 ? tf('lensBar.whatIfCount', { lens: name, count: eventCount }) : name;
  const label = t(open ? 'lensBar.on' : 'lensBar.off', { lens: shown });
  const inFocus = open && ui.focus === lens;
  const blocked = !canOpenLens(ui, lens);
  return {
    lens,
    open,
    inFocus,
    blocked,
    label,
    // The ring and the color carry no words, so the name says it (CLAUDE.md section 3).
    ariaLabel: inFocus ? t('lensBar.inFocus', { lens: shown }) : shown,
    tooltip: blocked ? t('lensBar.limitTooltip', { lens: name }) : null,
  };
}

/** The count at the right: how many bands are open, and with two or more, which has focus. */
export function lensCount(ui, view = 'participant') {
  const { t, tf } = forView(view);
  const open = ui.lenses.length;
  if (open > 1 && ui.focus) return tf('lensBar.openCountFocus', { open, lens: t(`lenses.${ui.focus}.name`) });
  return tf('lensBar.openCount', { open });
}

export function LensBar({ view, ui, eventCount, onToggle }) {
  const { t } = forView(view);
  return (
    <section className="card lens-bar" aria-label={t('sections.lensBar')}>
      <span className="eyebrow" aria-hidden="true">
        {t('lensBar.label')}
      </span>
      <div className="lens-buttons" role="group" aria-label={t('lensBar.label')}>
        {LENSES.map((lens) => {
          const b = lensButton(lens, ui, eventCount, view);
          const className = `lens-button ${lens}${b.inFocus ? ' in-focus' : ''}${b.tooltip ? ' has-tip' : ''}`;
          return (
            <button
              key={lens}
              type="button"
              className={className}
              aria-pressed={b.open}
              aria-label={b.ariaLabel}
              aria-disabled={b.blocked || undefined}
              aria-describedby={b.tooltip ? `lens-tip-${lens}` : undefined}
              onClick={() => (b.blocked ? null : onToggle(lens))}
            >
              {b.label}
              {b.tooltip && (
                <span className="tip" role="tooltip" id={`lens-tip-${lens}`}>
                  {b.tooltip}
                </span>
              )}
            </button>
          );
        })}
      </div>
      {ui.lenses.length === 0 && <span className="hint">{t('lensBar.noneHint')}</span>}
      <span className="count" aria-live="polite">
        {lensCount(ui, view)}
      </span>
    </section>
  );
}
