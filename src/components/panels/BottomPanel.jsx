// The bottom panel (How It Works sheet 23): it turns the band in focus into
// something to act on. Participants get money and calendars; administrators
// get forms and tasks. It sits left of Details and follows the lens in focus
// (CLAUDE.md 7.8.6); a lens without a panel yet leaves Details on its own.

import { adminTaxPanel } from './admin/tax.js';
import { participantTaxPanel } from './participant/tax.js';

// The panel each lens draws, by view. The other lenses join with their
// milestones (4 to 6).
const PANELS = { tax: { participant: participantTaxPanel, admin: adminTaxPanel } };

/** The panel for the lens in focus, or null when it has none. */
export function bottomPanel(state, results, view, focus) {
  return focus && PANELS[focus] ? PANELS[focus][view](state, results) : null;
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
                <th scope="col">{panel.columns[0]}</th>
                <th scope="col" className="amount">
                  {panel.columns[1]}
                </th>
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
                <td className="amount">{r.amount}</td>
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
