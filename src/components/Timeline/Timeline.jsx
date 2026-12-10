// Timeline (How It Works sheet 22): the date axis, the events row and the
// vesting row, then a band for each open lens, in the order of the lens
// buttons. Filled dots are events and hollow dots milestones (CLAUDE.md
// 7.8.4). The expiration sits at the right end; when it falls past the axis,
// an arrow says it's later.

import { useLayoutEffect, useRef, useState } from 'react';
import { packRows, placeCentered } from '../../lib/layout.js';
import { forView } from '../../lib/text.js';
import { LENSES } from '../../state/ui.js';
import { spineSelection } from '../DetailsPanel/details.js';
import { Band, BandLabel } from './Band.jsx';
import { makeScale, timelineModel, toUtc } from './model.js';
import { clearWidths, textWidth } from './measure.js';
import { accountingBand } from './accountingBand.js';
import { filingsBand } from './filingsBand.js';
import { chipSelection, taxBand } from './taxBand.js';
import { whatIfBand } from './whatIfBand.js';

// The band each lens draws.
export const BANDS = { tax: taxBand, filings: filingsBand, accounting: accountingBand, whatIf: whatIfBand };

// A width to lay out with before the track is measured (and on the server).
const FALLBACK_WIDTH = 880;
const LABEL_ROW = 34;
// Space between two labels on the same line.
const LABEL_GAP = 12;
// A what-if label starts this far left of its date (the diamond's half) and
// adds the diamond and its gap to the text.
const WHAT_IF_INSET = 5;
const WHAT_IF_MARK = 20;
// Room under the spine for the what-if diamonds (sheet 10).
const WHAT_IF_ROW = 26;
// Each further line of what-if labels, when two would collide.
const WHAT_IF_LINE = 20;

function useTrackWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(FALLBACK_WIDTH);
  useLayoutEffect(() => {
    const track = ref.current;
    if (!track || typeof ResizeObserver === 'undefined') return undefined;
    const measure = () => setWidth(track.getBoundingClientRect().width || FALLBACK_WIDTH);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(track);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

// A spine label's width: its name (semibold) or its date, whichever is wider.
const labelWidth = (mark) => Math.max(textWidth(mark.past ? `${mark.name} →` : mark.name, 12, 600), textWidth(mark.dateText, 12)) + 4;

/**
 * Where each spine label goes: centered on its date, kept inside the track,
 * and lifted a line for each label it would run into (open question 43).
 * Returns the labels with left, w and row, and how many rows they use.
 */
export function placeLabels(marks, width) {
  const items = marks.map((mark) => ({ x: mark.x, w: Math.min(labelWidth(mark), width) }));
  const { placed, rows } = placeCentered(items, width, LABEL_GAP);
  return { labels: marks.map((m, i) => ({ ...m, w: items[i].w, left: placed[i].left, row: placed[i].row })), rows: Math.max(rows, 1) };
}

/** The spine's labels, the expiration's included, laid out (placeLabels). */
export function spineLabels(model, at, width) {
  const marks = model.events.map((e) => ({ ...e, x: at(e.date) }));
  if (model.expiry) {
    const { expiry } = model;
    marks.push({ id: 'expires', kind: 'event', name: expiry.name, dateText: expiry.dateText, x: expiry.past ? width : at(expiry.date), past: expiry.past });
  }
  return placeLabels(marks, width);
}

/** Rows for the what-if labels, which run right from their diamonds. */
export function placeWhatIf(marks, at) {
  return packRows(marks.map((m) => ({ left: at(m.date) - WHAT_IF_INSET, right: at(m.date) - WHAT_IF_INSET + WHAT_IF_MARK + textWidth(m.name, 12, 600) })));
}

// Measured widths change once the page's fonts have loaded: lay out again.
function useFontsLoaded() {
  const [, setLoaded] = useState(0);
  useLayoutEffect(() => {
    if (typeof document === 'undefined' || !document.fonts?.ready) return undefined;
    let live = true;
    document.fonts.ready.then(() => {
      if (!live) return;
      clearWidths();
      setLoaded((n) => n + 1);
    });
    return () => {
      live = false;
    };
  }, []);
}

const noop = () => {};

// The chip a what-if diamond opens in Details: the event's own chip.
const WHAT_IF_CHIP = { termination: 'termination', changeInControl: { participant: 'assumed', admin: 'assumedDeal' } };
export const whatIfChipFor = (type, view) => {
  const id = WHAT_IF_CHIP[type];
  return typeof id === 'string' ? id : (id?.[view === 'admin' ? 'admin' : 'participant'] ?? null);
};

export function Timeline({ view, shown, dimmed, ui, updated = [], onSelect = noop, onFocusLens = noop, onPlanExercise = noop, onWhatIfMark = noop, onAddEvent = noop }) {
  const { t } = forView(view);
  const [trackRef, width] = useTrackWidth();
  useFontsLoaded();
  const model = shown ? timelineModel(shown.state, shown.results, view, ui?.lenses ?? []) : null;
  const x = model ? makeScale(model.domain, width) : null;
  const at = (date) => Math.round(x(toUtc(date)));

  const { labels, rows: rowsUsed } = model ? spineLabels(model, at, width) : { labels: [], rows: 1 };
  const spineTop = rowsUsed * LABEL_ROW + 14;
  // What-if labels run right from their diamond; one that would run into
  // another drops a line.
  const whatIfRows = model ? placeWhatIf(model.whatIf, at) : [];
  const whatIfHeight = whatIfRows.length ? WHAT_IF_ROW + Math.max(...whatIfRows) * WHAT_IF_LINE : 0;

  return (
    <section className={`card timeline${dimmed ? ' dimmed' : ''}`} aria-label={t('timeline.title')}>
      <div className="timeline-head">
        <h2>{t('timeline.title')}</h2>
        {model && <span className="range">{model.range}</span>}
      </div>
      <div className="timeline-grid">
        <div />
        <div className="track axis" ref={trackRef} aria-hidden="true">
          {model?.years.map((y) => (
            <span key={y.year} className="axis-tick" style={{ left: at(y.date) }}>
              {y.year}
            </span>
          ))}
        </div>

        {model && (
          <>
            <div className={`row-label${updated.includes('timeline') ? ' updated' : ''}`}>
              {t('timeline.rows.events')}
              {updated.includes('timeline') && <span className="updated-tag">{t('editor.applied.updated')}</span>}
              {model.whatIf.length > 0 && <span className="row-sub">{t('timeline.rows.whatIfBelow')}</span>}
            </div>
            <div className="track events-row" style={{ height: spineTop + 22 + whatIfHeight }}>
              <div className="spine" style={{ top: spineTop - 1 }} aria-hidden="true" />
              <ol className="event-list">
                {labels.map((mark) => (
                  <li
                    key={mark.id}
                    className={`event-label${mark.past ? ' past' : ''}${mark.conflict ? ' conflict' : ''}${mark.cancelled ? ' cancelled' : ''}`}
                    style={{ left: mark.left, width: mark.w, top: (rowsUsed - 1 - mark.row) * LABEL_ROW + 4 }}
                  >
                    <button
                      type="button"
                      className="event-button"
                      aria-pressed={ui?.selection === spineSelection(mark.id)}
                      onClick={() => onSelect(spineSelection(mark.id))}
                    >
                      <span className="name">
                        {mark.name}
                        {mark.past && <span aria-hidden="true"> →</span>}
                      </span>
                      <span className="date">{mark.dateText}</span>
                    </button>
                  </li>
                ))}
              </ol>
              {labels
                .filter((mark) => !mark.past)
                .map((mark) => (
                  <span
                    key={mark.id}
                    className={`dot${mark.kind === 'milestone' ? ' milestone' : ''}${mark.conflict ? ' conflict' : ''}${mark.cancelled ? ' cancelled' : ''}`}
                    style={{ left: mark.x, top: spineTop }}
                    aria-hidden="true"
                  />
                ))}
              {model.whatIf.length > 0 && (
                <ol className="what-if-list">
                  {model.whatIf.map((mark, i) => {
                    const chip = whatIfChipFor(mark.type, view);
                    const selected = Boolean(chip) && ui?.selection === chipSelection('whatIf', chip);
                    return (
                      <li key={mark.id} className="what-if-mark" style={{ left: at(mark.date), top: spineTop + 14 + whatIfRows[i] * WHAT_IF_LINE }}>
                        <button type="button" className="what-if-button" aria-pressed={selected} onClick={() => chip && onWhatIfMark(chip)}>
                          <span className="diamond" aria-hidden="true" />
                          <span className="what-if-name">{mark.name}</span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>

            <div className="row-label">
              {t('timeline.rows.vesting')}
              {model.vesting.summary && <span className="sr-only">{model.vesting.summary}</span>}
            </div>
            <div className={`track vesting-row${model.vesting.stop ? ' stopped' : ''}`} aria-hidden={model.vesting.status === 'ok' && !model.vesting.stop ? 'true' : undefined}>
              <VestingRow vesting={model.vesting} at={at} selected={ui?.selection === spineSelection('vesting')} onSelect={onSelect} />
            </div>

            {LENSES.filter((lens) => ui?.lenses.includes(lens) && BANDS[lens]).map((lens) => (
              <div key={lens} className={`band-rows${updated.includes(lens) ? ' updated' : ''}`} role="group" aria-label={t(`lenses.${lens}.name`)}>
                <BandLabel view={view} lens={lens} inFocus={ui.focus === lens} onFocusLens={onFocusLens} updated={updated.includes(lens)} />
                <Band
                  view={view}
                  lens={lens}
                  band={BANDS[lens](shown.state, shown.results, view)}
                  at={at}
                  width={width}
                  selection={ui.selection}
                  onSelect={onSelect}
                  onFocusLens={onFocusLens}
                  onPlanExercise={onPlanExercise}
                  onAddEvent={onAddEvent}
                />
              </div>
            ))}
          </>
        )}
      </div>
    </section>
  );
}

// The Not modeled line is a button: Details shows its reason (CLAUDE.md 7.8.12).
function VestingRow({ vesting, at, selected, onSelect }) {
  if (vesting.status !== 'ok') {
    const left = at(vesting.start);
    return (
      <>
        <span className="vest-bar unvested" style={{ left, width: at(vesting.end) - left }} aria-hidden="true" />
        <button type="button" className="vest-note link-button" style={{ left }} aria-pressed={selected} onClick={() => onSelect(spineSelection('vesting'))}>
          {vesting.label}
        </button>
      </>
    );
  }
  const start = at(vesting.start);
  const first = at(vesting.firstVest);
  const { stop } = vesting;
  // A what-if ends the solid bar on the last day; the dashed remainder is
  // what's forfeited (walkthrough page 11). An acceleration adds a tick.
  const end = stop ? Math.max(at(stop.date), first) : at(vesting.lastVest);
  const vests = stop ? vesting.vests.filter((vest) => vest.date <= stop.date) : vesting.vests;
  return (
    <>
      <span className="vest-bar unvested" style={{ left: start, width: Math.max(Math.min(first, end) - start, 0) }} />
      <span className="vest-bar" style={{ left: first, width: Math.max(end - first, 0) }} />
      {vests.map((vest) => (
        <span key={vest.date} className={`vest-tick${vest.cliff ? ' cliff' : ''}`} style={{ left: at(vest.date) }} />
      ))}
      {stop && (
        <>
          {stop.showBaseline && <span className="vest-bar cancelled" style={{ left: end, width: Math.max(at(stop.baselineEnd) - end, 0) }} />}
          {stop.accelerated && <span className="vest-tick accelerated" style={{ left: end }} />}
          <span className="vest-label kept" style={{ right: `calc(100% - ${end}px)` }}>
            {stop.accelerated ?? stop.kept}
          </span>
          {stop.forfeited && (
            <span className="vest-label forfeited" style={{ left: end }}>
              {stop.forfeited}
            </span>
          )}
        </>
      )}
    </>
  );
}
