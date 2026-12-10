// Lens bar (How It Works sheet 20): four toggle buttons and a count. Open
// lenses take their color, with their name, and the one in focus gets a dark
// ring. With three open, a fourth button goes dashed and its tooltip says how
// to get it (CLAUDE.md 7.8.5). A lens with conflicts shows a red count, open
// or closed (7.5.4). After the Settings editor applies a change, a closed lens
// whose band it moved gets a dot (Settings editor screen 4).

import { forView } from '../../lib/text.js';
import { canOpenLens, LENSES } from '../../state/ui.js';

/** The words on one lens button and its accessible name. */
export function lensButton(lens, ui, eventCount, view = 'participant', conflicts = 0, changed = false) {
  const { t, tf } = forView(view);
  const name = t(`lenses.${lens}.name`);
  const open = ui.lenses.includes(lens);
  const shown = lens === 'whatIf' && eventCount > 0 ? tf('lensBar.whatIfCount', { lens: name, count: eventCount }) : name;
  const label = t(open ? 'lensBar.on' : 'lensBar.off', { lens: shown });
  const inFocus = open && ui.focus === lens;
  const blocked = !canOpenLens(ui, lens);
  const conflictText = conflicts > 0 ? tf('lensBar.conflictCount', { count: conflicts }) : null;
  // The name starts with the words on the button, so a voice command that
  // reads them reaches it (WCAG 2.5.3); what only the ring shows comes after.
  const visible = conflictText ? `${shown} ${conflictText}` : shown;
  const named = inFocus ? t('lensBar.inFocus', { lens: visible }) : visible;
  return {
    lens,
    open,
    inFocus,
    blocked,
    label,
    // The ring and the color carry no words, so the name says it (CLAUDE.md section 3).
    ariaLabel: [named, changed && !open ? t('lensBar.changedDot') : null].filter(Boolean).join(', '),
    changed: changed && !open,
    conflicts: conflictText,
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

export function LensBar({ view, ui, eventCount, conflicts = {}, changed = [], onToggle }) {
  const { t } = forView(view);
  return (
    <section className="card lens-bar" aria-label={t('sections.lensBar')}>
      <span className="eyebrow" aria-hidden="true">
        {t('lensBar.label')}
      </span>
      <div className="lens-buttons" role="group" aria-label={t('lensBar.label')}>
        {LENSES.map((lens, i) => {
          const b = lensButton(lens, ui, eventCount, view, conflicts[lens] ?? 0, changed.includes(lens));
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
              {b.changed && <span className="lens-changed-dot" aria-hidden="true" title={t('lensBar.changedDot')} />}
              {b.conflicts && ' '}
              {b.conflicts && (
                <span className="lens-conflicts" aria-hidden="true">
                  {b.conflicts}
                </span>
              )}
              {b.tooltip && (
                // The right-hand buttons open their tip leftward, so it stays on the page at 1,100px.
                <span className={`tip${i >= LENSES.length / 2 ? ' align-end' : ''}`} role="tooltip" id={`lens-tip-${lens}`}>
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
      {changed.some((lens) => !ui.lenses.includes(lens)) && (
        <span className="changed-legend" aria-hidden="true">
          <span className="lens-changed-dot" />
          {t('lensBar.changedLegend')}
        </span>
      )}
    </section>
  );
}
