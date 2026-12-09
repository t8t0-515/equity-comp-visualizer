// One lens band under the timeline (How It Works sheets 7, 12 and 22). Its
// label names the lens and whose side it shows; clicking the label gives the
// lens focus. Chips sit on their dates, stacked so none collides with
// another (CLAUDE.md 7.8.6 and section 9, milestone 8). Clicking a chip
// selects it for Details and gives its lens focus. The words come from the
// band's model (taxBand.js, filingsBand.js); this file only places them.
//
// A band with rows draws each as its own track under its own label: the
// Filings band has its forms, a proxy row and a row of shaded windows
// (sheets 8 and 22C).

import { packRows } from '../../lib/layout.js';
import { forView, tf as fill } from '../../lib/text.js';
import { chipSelection } from './taxBand.js';

// Rough widths of a character in a chip's title (12px, semibold) and sub
// line (11px), for laying out before anything is measured.
const TITLE_CHAR = 6.9;
const SUB_CHAR = 6.1;
const CHIP_PADDING = 22;
const CHIP_ROW = 46;
const SPAN_ROW = 30;
const PROMPT_CHAR = 6.6;
const GAP = 8;

const chipWidth = (chip) => Math.ceil(Math.max(chip.title.length * TITLE_CHAR, (chip.sub ?? '').length * SUB_CHAR) + CHIP_PADDING);

/**
 * Where each chip, span and the prompt go, in pixels. Chips are centered on
 * their dates and kept inside the track; the time-held bracket runs from one
 * date to another in the rows below them. Returns { chips, spans, prompt, height }.
 */
export function layoutBand(band, at, width) {
  const chips = band.chips.map((chip) => {
    const w = Math.min(chipWidth(chip), width);
    const left = Math.min(Math.max(at(chip.date) - w / 2, 0), width - w);
    return { ...chip, left, w };
  });
  const items = chips.map((c) => ({ left: c.left, right: c.left + c.w }));
  let prompt = null;
  if (band.prompt) {
    const w = Math.ceil((band.prompt.text.length + band.prompt.action.length + 2) * PROMPT_CHAR);
    const after = Math.max(0, ...items.map((i) => i.right)) + 16;
    const left = Math.min(after, Math.max(width - w, 0));
    prompt = { ...band.prompt, left, w };
    items.push({ left, right: left + w });
  }
  const rows = packRows(items, GAP);
  chips.forEach((c, i) => {
    c.top = rows[i] * CHIP_ROW;
  });
  const chipRows = items.length ? Math.max(...rows) + 1 : 0;
  if (prompt) prompt.top = rows.at(-1) * CHIP_ROW + 12;

  const spanRows = packRows(band.spans.map((s) => ({ left: at(s.from), right: at(s.to) })), GAP);
  const spans = band.spans.map((s, i) => ({ ...s, left: at(s.from), w: Math.max(at(s.to) - at(s.from), 1), top: chipRows * CHIP_ROW + spanRows[i] * SPAN_ROW }));
  const spanRowCount = spans.length ? Math.max(...spanRows) + 1 : 0;

  return { chips, spans, prompt, height: Math.max(chipRows * CHIP_ROW + spanRowCount * SPAN_ROW, CHIP_ROW) + 4 };
}

export function BandLabel({ view, lens, inFocus, onFocusLens }) {
  const { t } = forView(view);
  return (
    <div className="row-label band-label">
      <button type="button" className={`band-name ${lens}`} aria-pressed={inFocus} onClick={() => onFocusLens(lens)}>
        <span className="band-lens">
          <span className={`lens-dot ${lens}`} aria-hidden="true" />
          {t(`lenses.${lens}.name`)}
        </span>
        <span className="band-side">{t(`lenses.${lens}.band`)}</span>
      </button>
    </div>
  );
}

const WINDOW_ROW = 34;
const WINDOW_CAPTION = 18;
const MIN_WINDOW = 6;

/** The shaded windows that fall on the axis, in pixels: [{ ...window, left, w }]. */
export function layoutWindows(windows, at, width) {
  return windows
    .map((w) => {
      const left = at(w.start);
      return { ...w, left, w: Math.max(at(w.end) - left, MIN_WINDOW) };
    })
    .filter((w) => w.left + w.w > 0 && w.left < width);
}

// The label of a row under the band's own: what it shows and how to read it.
function SubRowLabel({ view, row }) {
  const { t } = forView(view);
  const [name, side] = row === 'proxy' ? ['timeline.rows.proxy', 'timeline.rows.proxySub'] : ['timeline.rows.windows', 'timeline.rows.windowsKey'];
  return (
    <div className="row-label sub-row-label">
      <span>{t(name)}</span>
      <span className="band-side">{t(side)}</span>
    </div>
  );
}

function WindowsTrack({ view, lens, windows, at, width, selection, pick }) {
  const laid = layoutWindows(windows, at, width);
  const captioned = laid.some((w) => w.caption);
  return (
    <div className={`track band windows-row ${lens}`} style={{ height: WINDOW_ROW + (captioned ? WINDOW_CAPTION : 0) }}>
      <ul className="chip-list">
        {laid.map((w) => {
          const selected = selection === chipSelection(lens, w.id);
          const name = fill('timeline.windows.range', { blackoutStart: w.start, blackoutEnd: w.end, year: w.year }, view);
          return (
            <li key={w.id} className="chip-slot" style={{ left: w.left, top: 6, width: w.w }}>
              <button
                type="button"
                className={`window${w.conflict ? ' conflict' : ''}${selected ? ' selected' : ''}`}
                aria-pressed={selected}
                aria-label={w.caption ? `${name}. ${w.caption}` : name}
                onClick={() => pick(w.id)}
              />
              {w.caption && (
                <span className="window-caption" aria-hidden="true">
                  {w.caption}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function ChipTrack({ lens, layout, selection, pick, onPlanExercise }) {
  return (
    <div className={`track band ${lens}`} style={{ height: layout.height }}>
      <ul className="chip-list">
        {layout.chips.map((chip) => {
          const selected = selection === chipSelection(lens, chip.id);
          return (
            <li key={chip.id} className="chip-slot" style={{ left: chip.left, top: chip.top, width: chip.w }}>
              <button
                type="button"
                className={`chip ${lens} ${chip.kind}${selected ? ' selected' : ''}`}
                aria-pressed={selected}
                onClick={() => pick(chip.id)}
              >
                <span className="chip-title">{chip.title}</span>{' '}
                {chip.sub && <span className="chip-sub">{chip.sub}</span>}
                <span className="sr-only">{` ${chip.dateText}`}</span>
              </button>
            </li>
          );
        })}
      </ul>
      {layout.spans.map((span) => {
        const selected = selection === chipSelection(lens, span.id);
        return (
          <button
            key={span.id}
            type="button"
            className={`band-span ${lens}${selected ? ' selected' : ''}`}
            style={{ left: span.left, top: span.top, width: span.w }}
            aria-pressed={selected}
            onClick={() => pick(span.id)}
          >
            <span className="band-span-text">{span.text}</span>
          </button>
        );
      })}
      {layout.prompt && (
        <p className="band-prompt" style={{ left: layout.prompt.left, top: layout.prompt.top }}>
          {layout.prompt.text}{' '}
          <button type="button" className="link-button" onClick={onPlanExercise}>
            {layout.prompt.action}
          </button>
        </p>
      )}
    </div>
  );
}

export function Band({ view, lens, band, at, width, selection, onSelect, onFocusLens, onPlanExercise }) {
  if (band.status === 'modelError') {
    return (
      <div className="track band band-error-row">
        <p className="band-error" role="status">
          {band.error}
        </p>
      </div>
    );
  }

  const pick = (id) => {
    onSelect(chipSelection(lens, id));
    onFocusLens(lens);
  };
  // A band without rows is one track of chips.
  const rows = band.rows ?? ['forms'];
  const chipsIn = (row) => (band.rows ? band.chips.filter((c) => c.row === row) : band.chips);
  const trackFor = (row) =>
    row === 'windows' ? (
      <WindowsTrack view={view} lens={lens} windows={band.windows} at={at} width={width} selection={selection} pick={pick} />
    ) : (
      <ChipTrack
        lens={lens}
        layout={layoutBand({ ...band, chips: chipsIn(row), spans: row === rows[0] ? band.spans : [], prompt: row === rows[0] ? band.prompt : null }, at, width)}
        selection={selection}
        pick={pick}
        onPlanExercise={onPlanExercise}
      />
    );

  return (
    <>
      {trackFor(rows[0])}
      {rows.slice(1).map((row) => (
        <div key={row} className="band-subrow">
          <SubRowLabel view={view} row={row} />
          {trackFor(row)}
        </div>
      ))}
      {(band.notes.length > 0 || band.projected) && (
        <>
          <div />
          <div className="band-notes">
            {band.notes.map((note) => {
              const words = (
                <>
                  <strong>{note.label}</strong>
                  {note.text && <span>{` ${note.text}`}</span>}
                </>
              );
              if (!note.topic) {
                return (
                  <p key={note.id} className="band-note not-modeled">
                    {words}
                  </p>
                );
              }
              const selected = selection === chipSelection(lens, note.id);
              return (
                <button key={note.id} type="button" className="band-note not-modeled" aria-pressed={selected} onClick={() => pick(note.id)}>
                  {words}
                </button>
              );
            })}
            {band.projected && <p className="band-note projected">{band.projected}</p>}
          </div>
        </>
      )}
    </>
  );
}
