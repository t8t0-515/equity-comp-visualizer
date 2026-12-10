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

import { addCalendarDays } from '../../lib/dates.js';
import { centeredLeft, packRows } from '../../lib/layout.js';
import { forView, tf as fill } from '../../lib/text.js';
import { textWidth } from './measure.js';
import { chipSelection } from './taxBand.js';

// A chip's padding and border, left and right; its title is 12px semibold
// and its sub line 11px (app.css).
const CHIP_PADDING = 22;
const CHIP_ROW = 46;
const SPAN_ROW = 30;
const GAP = 8;

const chipWidth = (chip) => Math.max(textWidth(chip.title, 12, 600), textWidth(chip.sub ?? '', 11)) + CHIP_PADDING;
// The prompt's words and its link, 13px, with the space between.
const promptWidth = (prompt) => textWidth(`${prompt.text} ${prompt.action}`, 13) + 4;

// The gap between a span's bar and words beside it.
const SPAN_LABEL_GAP = 8;

/**
 * A span's bar and its words, in pixels. Words go under the bar, centered
 * (the holding period), or beside it (a what-if window): after the bar when
 * they fit, else before it, else under it. Either way they stay inside the
 * track. textLeft is relative to the bar's left edge.
 */
export function placeSpan(span, at, width) {
  const left = Math.min(Math.max(at(span.from), 0), width);
  const w = Math.max(Math.min(at(span.to), width) - left, 1);
  const textW = Math.min(textWidth(span.text, 12, 600), width);
  const under = centeredLeft(left + w / 2, textW, width) - left;
  if (span.label === 'beside') {
    if (left + w + SPAN_LABEL_GAP + textW <= width) return { ...span, left, w, textW, textLeft: w + SPAN_LABEL_GAP, labelAt: 'beside' };
    if (left - SPAN_LABEL_GAP - textW >= 0) return { ...span, left, w, textW, textLeft: -SPAN_LABEL_GAP - textW, labelAt: 'beside' };
  }
  return { ...span, left, w, textW, textLeft: under, labelAt: 'below' };
}

/**
 * Where each chip, span and the prompt go, in pixels. Chips are centered on
 * their dates and kept inside the track; the time-held bracket runs from one
 * date to another in the rows below them. Returns { chips, spans, prompt, height }.
 */
export function layoutBand(band, at, width) {
  const chips = band.chips.map((chip) => {
    const w = Math.min(chipWidth(chip), width);
    const left = centeredLeft(at(chip.date), w, width);
    return { ...chip, left, w };
  });
  const items = chips.map((c) => ({ left: c.left, right: c.left + c.w }));
  let prompt = null;
  if (band.prompt) {
    const w = Math.min(promptWidth(band.prompt), width);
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

  const placedSpans = band.spans.map((s) => placeSpan(s, at, width));
  const spanRows = packRows(placedSpans.map((s) => ({ left: Math.min(s.left, s.left + s.textLeft), right: Math.max(s.left + s.w, s.left + s.textLeft + s.textW) })), GAP);
  const spans = placedSpans.map((s, i) => ({ ...s, top: chipRows * CHIP_ROW + spanRows[i] * SPAN_ROW }));
  const spanRowCount = spans.length ? Math.max(...spanRows) + 1 : 0;

  return { chips, spans, prompt, height: Math.max(chipRows * CHIP_ROW + spanRowCount * SPAN_ROW, CHIP_ROW) + 4 };
}

export function BandLabel({ view, lens, inFocus, onFocusLens, updated = false }) {
  const { t } = forView(view);
  return (
    <div className="row-label band-label">
      <button type="button" className={`band-name ${lens}`} aria-pressed={inFocus} onClick={() => onFocusLens(lens)}>
        <span className="band-lens">
          <span className={`lens-dot ${lens}`} aria-hidden="true" />
          {t(lens === 'whatIf' ? 'lenses.whatIf.short' : `lenses.${lens}.name`)}
        </span>
        <span className="band-side">{t(`lenses.${lens}.band`)}</span>
        {/* After the Settings editor applies a change that moved this band (screen 4). */}
        {updated && <span className="updated-tag">{t('editor.applied.updated')}</span>}
      </button>
    </div>
  );
}

const WINDOW_ROW = 34;
const WINDOW_CAPTION = 18;
const MIN_WINDOW = 6;

/**
 * The shaded windows that fall on the axis, in pixels: [{ ...window, left, w }].
 * A window that runs past either end of the track is cut at the end.
 */
export function layoutWindows(windows, at, width) {
  return windows
    .filter((w) => at(w.end) > 0 && at(w.start) < width)
    .map((w) => {
      const right = Math.min(at(w.end), width);
      const w0 = Math.max(right - Math.max(at(w.start), 0), MIN_WINDOW);
      return { ...w, left: Math.max(Math.min(at(w.start), width - w0), 0), w: w0 };
    });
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
            <span className={`band-span-text ${span.labelAt}`} style={{ left: span.textLeft }}>
              {span.text}
            </span>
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

// The notes under a band: what it leaves out, its locks, its projected years.
// A note with a topic is a button that opens it in Details.
function BandNotes({ band, lens, selection, pick }) {
  if (band.notes.length === 0 && !band.projected) return null;
  return (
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
          const className = `band-note ${note.kind ?? 'not-modeled'}`;
          if (!note.topic) {
            return (
              <p key={note.id} className={className}>
                {words}
              </p>
            );
          }
          const selected = selection === chipSelection(lens, note.id);
          return (
            <button key={note.id} type="button" className={className} aria-pressed={selected} onClick={() => pick(note.id)}>
              {words}
            </button>
          );
        })}
        {band.projected && <p className="band-note projected">{band.projected}</p>}
      </div>
    </>
  );
}

const BAR_AREA = 110;
const BAR_GAP = 2;

/**
 * Where each quarter's bar goes, in pixels: across the quarter's dates, and
 * up from (or, for a reversal, down from) a shared baseline. The compare
 * outline uses the same scale, above the baseline only: the other method's
 * reversal can dwarf every bar, so its amount is in the bar's label and in
 * Details instead. Returns { bars, baseline, height }.
 */
export function layoutBars(quarters, at, area = BAR_AREA) {
  const up = Math.max(0, ...quarters.flatMap((q) => [q.expense, q.compare ?? 0]));
  const down = Math.max(0, ...quarters.map((q) => -q.expense));
  const scale = up + down > 0 ? area / (up + down) : 0;
  const baseline = Math.round(up * scale);
  const place = (value) => ({ top: value >= 0 ? baseline - value * scale : baseline, h: Math.max(Math.abs(value) * scale, value === 0 ? 0 : 1) });
  const bars = quarters.map((q) => {
    const left = at(q.start) + BAR_GAP;
    const w = Math.max(at(addCalendarDays(q.end, 1)) - at(q.start) - 2 * BAR_GAP, 2);
    return { ...q, left, w, bar: place(q.expense), outline: q.compare > 0 ? place(q.compare) : null };
  });
  return { bars, baseline, height: area };
}

// The quarters' bars (sheet 9): solid for the attribution in force, a dashed
// outline for the other one. Each bar is a button that opens its quarter.
function BarsTrack({ view, lens, bars, at, selection, pick }) {
  const { tf } = forView(view);
  const laid = layoutBars(bars.quarters, at);
  return (
    <div className={`track band bars-row ${lens}`}>
      {(bars.caption || bars.legend) && (
        <div className="bars-head">
          {bars.caption && <span className="bars-caption">{bars.caption}</span>}
          {bars.legend && (
            <span className="bars-legend">
              <span className="legend-key solid" aria-hidden="true" />
              {bars.legend.selected}
              <span className="legend-key dashed" aria-hidden="true" />
              {bars.legend.compare}
              <span className="sr-only">{bars.legend.text}</span>
            </span>
          )}
        </div>
      )}
      <div className="bars-area" style={{ height: laid.height }}>
        <span className="bars-baseline" style={{ top: laid.baseline }} aria-hidden="true" />
        <ul className="chip-list">
          {laid.bars.map((b) => {
            const selected = selection === chipSelection(lens, b.id);
            return (
              <li key={b.id}>
                {b.outline && (
                  <span className="bar-outline" style={{ left: b.left, width: b.w, top: b.outline.top, height: b.outline.h }} aria-hidden="true" />
                )}
                <button
                  type="button"
                  className={`bar${b.expense < 0 ? ' negative' : ''}${selected ? ' selected' : ''}`}
                  style={{ left: b.left, width: b.w, top: b.bar.top, height: Math.max(b.bar.h, 4) }}
                  aria-pressed={selected}
                  aria-label={b.compare === null ? b.title : tf('timeline.bars.barLabel', { label: b.title, method: bars.legend.compare, quarterGraded: b.compare })}
                  onClick={() => pick(b.id)}
                />
              </li>
            );
          })}
        </ul>
      </div>
      <div className="bars-quarters" aria-hidden="true">
        {laid.bars.map((b) => (
          <span key={b.id} className="bar-quarter" style={{ left: b.left, width: b.w }}>
            {b.w >= 16 ? tf('timeline.bars.quarter', { n: b.n }) : ''}
          </span>
        ))}
      </div>
      {bars.footnote && <p className="bars-footnote">{bars.footnote}</p>}
    </div>
  );
}

// With no events, the What-if band offers quick-add buttons (sheet 10).
function QuickAdd({ view, band, onAddEvent }) {
  const { t } = forView(view);
  return (
    <div className="track band quick-add">
      <p className="band-empty">{band.text}</p>
      <div className="quick-add-buttons">
        {band.quickAdd.map((q) => (
          <button
            key={q.type}
            type="button"
            className="button small"
            aria-disabled={q.next || undefined}
            title={q.next ? t('app.nextHelp') : undefined}
            onClick={() => (q.next ? null : onAddEvent(q.type))}
          >
            {q.label}
            {q.next && <span className="badge-next">{t('app.next')}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Band({ view, lens, band, at, width, selection, onSelect, onFocusLens, onPlanExercise, onAddEvent = () => {} }) {
  if (band.quickAdd) return <QuickAdd view={view} band={band} onAddEvent={onAddEvent} />;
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

  // A band of bars draws them first, with its chips on a row beneath (sheet 9).
  if (band.bars) {
    return (
      <>
        <BarsTrack view={view} lens={lens} bars={band.bars} at={at} selection={selection} pick={pick} />
        {band.chips.length > 0 && (
          <div className="band-subrow">
            <div className="row-label sub-row-label" />
            {trackFor('forms')}
          </div>
        )}
        <BandNotes band={band} lens={lens} selection={selection} pick={pick} />
      </>
    );
  }

  return (
    <>
      {trackFor(rows[0])}
      {rows.slice(1).map((row) => (
        <div key={row} className="band-subrow">
          <SubRowLabel view={view} row={row} />
          {trackFor(row)}
        </div>
      ))}
      <BandNotes band={band} lens={lens} selection={selection} pick={pick} />
    </>
  );
}
