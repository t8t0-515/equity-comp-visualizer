// Timeline (How It Works sheet 22): the date axis, the events row and the
// vesting row, then a band for each open lens, in the order of the lens
// buttons. Filled dots are events and hollow dots milestones (CLAUDE.md
// 7.8.4). The expiration sits at the right end; when it falls past the axis,
// an arrow says it's later.

import { useLayoutEffect, useRef, useState } from 'react';
import { forView } from '../../lib/text.js';
import { LENSES } from '../../state/ui.js';
import { spineSelection } from '../DetailsPanel/details.js';
import { Band, BandLabel } from './Band.jsx';
import { makeScale, stackLabels, timelineModel, toUtc } from './model.js';
import { accountingBand } from './accountingBand.js';
import { filingsBand } from './filingsBand.js';
import { taxBand } from './taxBand.js';
import { whatIfBand } from './whatIfBand.js';

// The band each lens draws.
export const BANDS = { tax: taxBand, filings: filingsBand, accounting: accountingBand, whatIf: whatIfBand };

// A width to lay out with before the track is measured (and on the server).
const FALLBACK_WIDTH = 880;
// Roughly the width of one character of a 12px label, for the overlap check.
const CHAR_WIDTH = 6.8;
const LABEL_ROW = 34;
// Room under the spine for the what-if diamonds (CLAUDE.md 7.8.4).
const DIAMOND_ROW = 26;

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

const labelWidth = (mark) => Math.max(mark.name.length, mark.dateText.length) * CHAR_WIDTH + 8;

// Where each label goes: centered on its date, kept inside the track, and
// lifted to a second line when it would run into the one before.
function placeLabels(marks, width) {
  const placed = marks.map((mark) => {
    const w = labelWidth(mark);
    const center = Math.min(Math.max(mark.x, w / 2), width - w / 2);
    return { ...mark, w, center };
  });
  const rows = stackLabels(placed.map((m) => ({ x: m.center, width: m.w })));
  return placed.map((m, i) => ({ ...m, row: rows[i] }));
}

const noop = () => {};

export function Timeline({ view, shown, dimmed, ui, onSelect = noop, onFocusLens = noop, onPlanExercise = noop, onAddEvent = noop }) {
  const { t } = forView(view);
  const [trackRef, width] = useTrackWidth();
  const model = shown ? timelineModel(shown.state, shown.results, view, ui?.lenses ?? []) : null;
  const x = model ? makeScale(model.domain, width) : null;
  const at = (date) => Math.round(x(toUtc(date)));

  let labels = [];
  let rowsUsed = 1;
  if (model) {
    const marks = model.events.map((e) => ({ ...e, x: at(e.date) }));
    if (model.expiry) {
      const { expiry } = model;
      marks.push({ id: 'expires', kind: 'event', name: expiry.name, dateText: expiry.dateText, x: expiry.past ? width : at(expiry.date), past: expiry.past, cancelled: expiry.cancelled, now: expiry.now });
    }
    labels = placeLabels(marks, width);
    rowsUsed = Math.max(...labels.map((l) => l.row)) + 1;
  }
  const spineTop = rowsUsed * LABEL_ROW + 14;
  const diamonds = model?.diamonds ?? [];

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
            <div className="row-label">
              {t('timeline.rows.events')}
              {diamonds.length > 0 && <span className="band-side">{t('timeline.rows.whatIfBelow')}</span>}
            </div>
            <div className="track events-row" style={{ height: spineTop + 22 + (diamonds.length ? DIAMOND_ROW : 0) }}>
              <div className="spine" style={{ top: spineTop - 1 }} aria-hidden="true" />
              <ol className="event-list">
                {labels.map((mark) => (
                  <li
                    key={mark.id}
                    className={`event-label${mark.past ? ' past' : ''}${mark.conflict ? ' conflict' : ''}${mark.cancelled ? ' cancelled' : ''}`}
                    style={{ left: mark.center - mark.w / 2, width: mark.w, top: (rowsUsed - 1 - mark.row) * LABEL_ROW + 4 }}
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
                      {mark.now && <span className="now">{mark.now}</span>}
                      {mark.cancelled && <span className="sr-only">{` ${t('timeline.cancelled')}`}</span>}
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
              {diamonds.length > 0 && (
                <ol className="diamond-list">
                  {diamonds.map((d) => (
                    <li key={d.id} className="diamond-slot" style={{ left: at(d.date), top: spineTop + 12 }}>
                      <button
                        type="button"
                        className={`diamond-button${d.notModeled ? ' not-modeled' : ''}`}
                        aria-pressed={ui?.selection === spineSelection(d.id)}
                        onClick={() => onSelect(spineSelection(d.id))}
                      >
                        <span className="diamond" aria-hidden="true" />
                        {d.name}
                      </button>
                    </li>
                  ))}
                </ol>
              )}
            </div>

            <div className="row-label">
              {t('timeline.rows.vesting')}
              {model.vesting.summary && <span className="sr-only">{model.vesting.summary}</span>}
            </div>
            <div className="track vesting-row" aria-hidden={model.vesting.status === 'ok' ? 'true' : undefined}>
              <VestingRow vesting={model.vesting} at={at} selected={ui?.selection === spineSelection('vesting')} onSelect={onSelect} />
            </div>

            {LENSES.filter((lens) => ui?.lenses.includes(lens) && BANDS[lens]).map((lens) => (
              <div key={lens} className="band-rows" role="group" aria-label={t(`lenses.${lens}.name`)}>
                <BandLabel view={view} lens={lens} inFocus={ui.focus === lens} onFocusLens={onFocusLens} />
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
  const last = at(vesting.lastVest);
  const { stop } = vesting;
  if (stop) {
    // Vesting stops, or speeds up, here: solid up to it, then the baseline
    // dashed, or left out when it's hidden (sheet 22D–E).
    const end = at(stop.date);
    const solidFrom = Math.min(first, end);
    return (
      <>
        <span className="vest-bar unvested" style={{ left: start, width: Math.max(solidFrom - start, 0) }} />
        <span className="vest-bar stopped" style={{ left: solidFrom, width: Math.max(end - solidFrom, 0) }} />
        <span className="vest-stop" style={{ left: end }} />
        <span className="vest-label before" style={{ right: `calc(100% - ${end}px + 6px)` }}>
          {stop.vestedLabel}
        </span>
        {stop.accelerated && <span className="vest-accelerated" style={{ left: end }} />}
        {vesting.showBaseline && <span className="vest-bar baseline" style={{ left: end, width: Math.max(last - end, 0) }} />}
        <span className={`vest-label after${stop.accelerated ? ' whatIf' : ''}`} style={{ left: end + 8 }}>
          {stop.accelerated ? stop.accelerated.label : stop.forfeitedLabel}
        </span>
      </>
    );
  }
  return (
    <>
      <span className="vest-bar unvested" style={{ left: start, width: Math.max(first - start, 0) }} />
      <span className="vest-bar" style={{ left: first, width: Math.max(last - first, 0) }} />
      {vesting.vests.map((vest) => (
        <span key={vest.date} className={`vest-tick${vest.cliff ? ' cliff' : ''}`} style={{ left: at(vest.date) }} />
      ))}
    </>
  );
}
