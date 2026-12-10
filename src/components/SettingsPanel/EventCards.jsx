// The What-if side panel's events (Settings editor groups sheet 8,
// walkthrough page 11): a card per event with its fields, the window from the
// plan and a one-line result, then "+ Add event" with every type, the ones
// not built yet dimmed with "Next" (sheet 14). Adding or removing an event is
// one Undo step.

import { useState } from 'react';
import { latestRules } from '../../engine/reference.js';
import { forView } from '../../lib/text.js';
import { addEvent, removeEvent } from '../../state/events.js';
import { addEventOptions, eventCards } from './eventCards.js';
import { Field, fieldId } from './Field.jsx';

/** The Add event button's place, for links that open the menu (the band's "+ More events"). */
export const ADD_EVENT = 'add-event';

function AddEvent({ view, state, onChange }) {
  const { t } = forView(view);
  const [open, setOpen] = useState(false);
  const options = addEventOptions(view);
  return (
    <div className="add-event">
      <button type="button" id={fieldId(ADD_EVENT)} className="button" aria-expanded={open} onClick={() => setOpen(!open)}>
        {t('lensSettings.whatIf.addEvent')}
      </button>
      {open && (
        <ul className="add-event-menu" aria-label={t('lensSettings.whatIf.addEventLabel')}>
          {options.map((option) => (
            <li key={option.type}>
              <button
                type="button"
                className="menu-item"
                aria-disabled={option.next || undefined}
                title={option.next ? t('app.nextHelp') : undefined}
                onClick={() => {
                  if (option.next) return;
                  onChange(addEvent(state, option.type));
                  setOpen(false);
                }}
              >
                {option.label}
                {option.next && <span className="badge-next">{t('app.next')}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function EventCards({ view, state, results, onChange }) {
  const { t } = forView(view);
  const cards = eventCards(state, results, view);
  return (
    <>
      {cards.map((card) => (
        <section key={card.id} className="event-card" aria-label={card.title}>
          <div className="event-card-head">
            <h4 className="event-card-title">
              <span className="diamond" aria-hidden="true" />
              {card.title}
            </h4>
            <button type="button" className="link-button" onClick={() => onChange(removeEvent(state, card.index))}>
              {t('lensSettings.whatIf.remove')}
              <span className="sr-only"> {card.title}</span>
            </button>
          </div>
          {card.entries.map((entry) => (
            <Field key={entry.path} entry={entry} view={view} state={state} results={results} onChange={onChange} />
          ))}
          {card.window && (
            <div className="field">
              <span className="field-label">{t('events.types.termination.fields.window')}</span>
              <div className="read-only">{card.window}</div>
            </div>
          )}
          {card.notModeled && <p className="field-hint not-modeled">{card.notModeled}</p>}
          {card.result && <p className="field-hint event-result">{card.result}</p>}
        </section>
      ))}
      <AddEvent view={view} state={state} onChange={onChange} />
      {cards.length > 0 && <p className="panel-note">{t('events.applyOrder')}</p>}
    </>
  );
}

/** The Rule 144 lookback: fixed by rule, shown in both views (sheet 6). */
export function LookbackRow({ view }) {
  const { t, tf } = forView(view);
  return (
    <div className="field">
      <span className="field-label">{t('lensSettings.whatIf.admin.rule144Lookback.label')}</span>
      <div className="read-only locked">{tf('lensSettings.whatIf.admin.rule144Lookback.value', { months: latestRules().rule144LookbackMonths })}</div>
    </div>
  );
}
