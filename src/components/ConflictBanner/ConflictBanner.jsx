// The conflict banner (How It Works sheet 21, CLAUDE.md 7.8.7). It exists only
// when the plan breaks a rule or carries a risk: conflicts first, then
// warnings. The first is shown in full with its buttons; the rest stay as
// one-line rows, and Next brings the following one to the front. After a
// fix, a green "Fixed" line says what moved and offers Undo.

import { useState } from 'react';
import { forView } from '../../lib/text.js';
import { bannerFindings, bannerMessage } from './banner.js';

function Buttons({ view, message, onButton }) {
  const { t } = forView(view);
  return (
    <div className="banner-buttons">
      {message.buttons.map((b, i) =>
        b.kind === 'next' ? (
          <button key={b.id} type="button" className="button small" aria-disabled="true" title={t('app.nextHelp')}>
            {b.label} <span className="badge-next">{t('app.next')}</span>
          </button>
        ) : (
          <button
            key={b.id}
            type="button"
            className={`button small${i === 0 && b.kind === 'change' ? ` primary ${message.level}` : ''}`}
            onClick={() => onButton(message, b)}
          >
            {b.label}
          </button>
        ),
      )}
    </div>
  );
}

export function ConflictBanner({ view, state, results, fixed = null, onButton, onUndo }) {
  const { t, tf } = forView(view);
  const [front, setFront] = useState(0);
  const findings = bannerFindings(results, state.ui.dismissed);
  if (!fixed && findings.length === 0) return null;

  const messages = findings.map((f) => bannerMessage(f, state, view));
  const first = Math.min(front, Math.max(messages.length - 1, 0));
  const order = [...messages.slice(first), ...messages.slice(0, first)];
  const several = messages.length > 1;
  const pager = (m) => tf('banner.pager', { n: messages.indexOf(m) + 1, total: messages.length });

  return (
    <section className="banner-stack" aria-label={t('banner.region')} aria-live="polite">
      {fixed && (
        <div className="banner fixed" role="status">
          <p>
            <strong>{fixed.lead}</strong> {fixed.text}
          </p>
          <div className="banner-buttons">
            <button type="button" className="button small" onClick={onUndo}>
              {t('app.undo')}
            </button>
          </div>
        </div>
      )}
      {order.length > 0 && (
        <div className={`banner ${order[0].level}`}>
          <div className="banner-rows">
            <p className="banner-main">
              {several && <span className="banner-pager">{pager(order[0])}</span>}
              <strong>{order[0].lead}</strong> {several ? order[0].short : order[0].text}
            </p>
            {order.slice(1).map((m) => (
              <p key={m.id} className={`banner-row ${m.level}`}>
                <span className="banner-pager">{pager(m)}</span>
                <strong>{m.lead}</strong> {m.short}
              </p>
            ))}
          </div>
          <div className="banner-side">
            <Buttons view={view} message={order[0]} onButton={onButton} />
            {several && (
              <button type="button" className="button small" onClick={() => setFront((first + 1) % messages.length)}>
                {t('banner.nextFinding')}
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
