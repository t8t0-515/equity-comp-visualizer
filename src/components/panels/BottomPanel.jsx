// The bottom panel (How It Works sheet 23): it turns the band in focus into
// something to act on. Participants get money and calendars; administrators
// get forms and tasks. It sits left of Details and follows the lens in focus
// (CLAUDE.md 7.8.6); a lens without a panel yet leaves Details on its own.

import { adminAccountingPanel } from './admin/accounting.js';
import { adminFilingsPanel } from './admin/filings.js';
import { adminTaxPanel } from './admin/tax.js';
import { participantAccountingPanel } from './participant/accounting.js';
import { participantFilingsPanel } from './participant/filings.js';
import { participantTaxPanel } from './participant/tax.js';
import { adminWhatIfPanel } from './admin/whatIf.js';
import { participantWhatIfPanel } from './participant/whatIf.js';

// The panel each lens draws, by view.
const PANELS = {
  tax: { participant: participantTaxPanel, admin: adminTaxPanel },
  filings: { participant: participantFilingsPanel, admin: adminFilingsPanel },
  accounting: { participant: participantAccountingPanel, admin: adminAccountingPanel },
  whatIf: { participant: participantWhatIfPanel, admin: adminWhatIfPanel },
};

/** The panel for the lens in focus, or null when it has none. The selection picks the journal's quarter. */
export function bottomPanel(state, results, view, focus, selection = null) {
  return focus && PANELS[focus] ? PANELS[focus][view](state, results, selection) : null;
}

export function BottomPanel({ panel, dimmed }) {
  const headingId = `bottom-panel-${panel.lens}`;
  return (
    <section className={`card bottom-panel ${panel.lens}${dimmed ? ' dimmed' : ''}`} aria-labelledby={headingId}>
      <h3 id={headingId}>{panel.title}</h3>
      {panel.error && (
        <p className="band-error" role="status">
          {panel.error}
        </p>
      )}
      {panel.rows.length > 0 && (
        <table className="panel-table">
          {panel.columns && (
            <thead>
              <tr>
                <th scope="col">{panel.cornerHidden ? <span className="sr-only">{panel.columns[0]}</span> : panel.columns[0]}</th>
                {panel.columns.slice(1).map((c) => (
                  <th key={c} scope="col" className="amount">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {panel.rows.map((r) => (
              <tr key={r.id} className={r.kind}>
                <th scope="row">
                  {r.label}
                  {r.tag && <span className="row-tag">{r.tag}</span>}
                </th>
                {(r.values ?? [r.amount]).map((v, i) => (
                  <td key={i} className="amount">
                    {v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {panel.cards?.length > 0 && (
        <div className="panel-cards">
          {panel.cards.map((c) => (
            <div key={c.id} className={`panel-card ${c.tone}`}>
              <span className="panel-card-label">{c.label}</span>
              <strong className="panel-card-amount">{c.amount}</strong>
              <span className="panel-card-how">{c.how}</span>
            </div>
          ))}
        </div>
      )}
      {panel.journal && (
        <table className="panel-journal">
          <thead>
            <tr>
              {panel.journal.columns.map((c, i) => (
                <th key={c} scope="col" className={i > 1 ? 'amount' : undefined}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          {panel.journal.entries.map((entry) => (
            <tbody key={entry.id} className="journal-entry">
              {entry.lines.map((line, i) => (
                <tr key={`${entry.id}-${i}`}>
                  {i === 0 ? (
                    <th scope="rowgroup" rowSpan={entry.lines.length}>
                      {entry.when}
                    </th>
                  ) : null}
                  <td className={line.credit ? 'credit-account' : undefined}>{line.account}</td>
                  <td className="amount">{line.debit}</td>
                  <td className="amount">{line.credit}</td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      )}
      {panel.calendar?.length > 0 && (
        <table className="panel-calendar">
          <tbody>
            {panel.calendar.map((line) => (
              <tr key={line.id} className={line.alert ? 'alert' : undefined}>
                <th scope="row">{line.dateText}</th>
                <td>
                  {line.text}
                  {line.tag && <span className="calendar-tag">{line.tag}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {panel.notes.map((note) => (
        <p key={note} className="panel-line">
          {note}
        </p>
      ))}
      {panel.notModeled.map((note) => (
        <p key={note.id} className="band-note not-modeled">
          <strong>{note.label}</strong>
          {note.text && <span>{` ${note.text}`}</span>}
        </p>
      ))}
      {panel.footnote && <p className="panel-footnote">{panel.footnote}</p>}
    </section>
  );
}
