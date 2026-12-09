// The Filings band (How It Works sheets 8, 12 and 22C; Participant vs Admin
// screens 2 and 6): forms with their due dates, the proxy rows and a row of
// shaded trading windows. Pure: the scenario and its results in, chips out.
// The view decides which chips and words; it never changes a number.
//
// Chips have the shape taxBand.js describes, plus row: 'forms', 'proxy' or
// 'windows'. The band also returns rows (the sub-rows to draw, in order) and
// windows: [{ id, start, end, year, conflict, caption, topic, cite }], the
// shaded blackouts. A window with conflict set is the one a trade lands in.

import { date as formatDate } from '../../lib/format.js';
import { forView } from '../../lib/text.js';
import { notModeledNote } from './taxBand.js';

const CITES = {
  officerStatusEnds: 'Exchange Act §16(a); Rule 16a-2(b)',
  stillAffiliate: 'Rule 144(b)(1)',
  form144: 'Rule 144(h)',
  tenb51: 'Rule 10b5-1(c)(1)(ii)(B)',
  windows: 'Company insider trading policy',
  scope: 'Exchange Act §16(a); Rule 144(h)',
};

// The item a Form 4 reports, by filing rule, for "Form 4 · {item}".
const FORM4_ITEM = { form4Grant: 'grant', form4Exercise: 'exercise', form4Sale: 'sale', form4ExerciseAndSale: 'exerciseAndSale' };

const byDate = (x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0);

function chip(view, id, { date, key, values = {}, kind = 'event', topic = null, cite, row = 'forms' }) {
  const { tf } = forView(view);
  return { id, date, dateText: formatDate(date), title: tf(`${key}.title`, values), sub: tf(`${key}.sub`, values), kind, topic, cite, row };
}

// A form the engine couldn't date: hatched, named by its finding (CLAUDE.md 7.2.13).
function notModeledChip(view, id, date, title, cite) {
  const { tf } = forView(view);
  return { id, date, dateText: formatDate(date), title, sub: tf('chips.filings.notModeled.sub'), kind: 'notModeled', topic: null, cite, row: 'forms' };
}

/** "A", "M and S": a Form 4's codes in words. */
function codeText(codes, view) {
  const { tf } = forView(view);
  return codes.length === 1 ? codes[0] : tf('chips.filings.codeJoin', { code: codes.slice(0, -1).join(', '), nextCode: codes.at(-1) });
}

function form4Chip(item, state, view) {
  const filesForYou = state.settings.filings.companyFilesForm4;
  if (view === 'participant') {
    const key = `chips.filings.participant.${item.id}`;
    return chip(view, item.id, { date: item.date, key, values: { due: item.due }, topic: filesForYou ? 'form4CompanyFiles' : 'form4Holder', cite: item.cite });
  }
  if (item.id === 'form4Conversion') {
    return chip(view, item.id, { date: item.date, key: 'chips.filings.admin.form4Converted', values: { due: item.due }, topic: 'form4Codes', cite: item.cite });
  }
  if (!filesForYou) {
    const { t } = forView(view);
    const values = { item: t(`chips.filings.items.${FORM4_ITEM[item.id]}`), due: item.due };
    return chip(view, item.id, { date: item.date, key: 'chips.filings.admin.form4ByHolder', values, topic: 'form4Holder', cite: item.cite });
  }
  return chip(view, item.id, { date: item.date, key: 'chips.filings.admin.form4', values: { code: codeText(item.codes, view), due: item.due }, topic: 'form4Codes', cite: item.cite });
}

// The Form 144 chip, or the dashed chip that says why there's none (sheet 8).
function form144Chip(form144, view) {
  const { tf } = forView(view);
  const { status, date } = form144;
  if (!form144.thresholds) return notModeledChip(view, 'form144', date, tf('chips.filings.participant.form144.title'), CITES.form144);
  if (status === 'required') {
    const key = view === 'admin' ? 'chips.filings.admin.form144' : 'chips.filings.participant.form144';
    return chip(view, 'form144', { date, key, topic: 'form144', cite: CITES.form144 });
  }
  if (status === 'belowThreshold') {
    const values = { saleValue: form144.saleValue };
    return chip(view, 'noForm144', { date, key: 'chips.filings.participant.noForm144Threshold', values, kind: 'info', topic: 'noForm144', cite: CITES.form144 });
  }
  return chip(view, 'noForm144', { date, key: 'chips.filings.participant.noForm144NotAffiliate', kind: 'info', topic: 'affiliateAfterLeaving', cite: CITES.stillAffiliate });
}

// The proxy row: one chip a year, admin only (CLAUDE.md 7.5.6).
function proxyChips(results, view) {
  const proxy = results.filings.proxy;
  if (view !== 'admin' || !proxy) return [];
  const fair = results.accounting?.status === 'ok' ? results.accounting.fairValue : null;
  const totalExpense = fair ? fair.total : null;
  return proxy.rows.map((r) => {
    if (r.table === 'sct') {
      const key = totalExpense === null ? 'chips.filings.admin.proxySctNoAmount' : 'chips.filings.admin.proxy';
      return chip(view, r.id, { date: r.date, key, values: { year: r.year, totalExpense }, topic: 'summaryCompTable', cite: r.cite, row: 'proxy' });
    }
    const key = r.table === 'exercises' ? 'chips.filings.admin.proxyExercises' : 'chips.filings.admin.proxyOutstanding';
    const topic = r.table === 'exercises' ? 'proxyExercises' : 'proxyOutstanding';
    return chip(view, r.id, { date: r.date, key, values: { year: r.year }, topic, cite: r.cite, row: 'proxy' });
  });
}

// The Item 402(x) check at the grant, admin only (CLAUDE.md 7.5.5).
function grantTimingChip(state, results, view) {
  const timing = results.filings.proxy?.grantTiming;
  if (view !== 'admin' || !timing) return [];
  const c = chip(view, 'item402x', { date: state.grant.date, key: 'chips.filings.admin.item402x', topic: 'item402x', cite: timing.cite, kind: timing.flagged ? 'event' : 'info' });
  if (timing.flagged) c.sub = forView(view).tf('chips.filings.admin.item402x.subFlag', { report: timing.report.kind });
  return [c];
}

function planChips(results, view) {
  const c = results.filings.coolingOff;
  if (!c) return [];
  return [
    chip(view, 'tenb51Adopted', { date: c.adoptionDate, key: 'chips.filings.participant.tenb51Adopted', values: { adoptionDate: c.adoptionDate }, topic: 'tenb51', cite: c.cite }),
    chip(view, 'tenb51FirstSale', { date: c.firstSaleDate, key: 'chips.filings.participant.tenb51FirstSale', values: { firstSaleDate: c.firstSaleDate }, topic: 'tenb51', cite: c.cite }),
  ];
}

// Officer status ends on the last day; affiliate status runs 3 more months (sheet 14).
function leavingChips(results, view) {
  const f = results.filings;
  const side = view === 'admin' ? 'admin' : 'participant';
  const chips = [];
  if (f.officerStatusEnds) {
    const values = { date: f.officerStatusEnds };
    chips.push(chip(view, 'officerStatusEnds', { date: f.officerStatusEnds, key: `chips.filings.${side}.officerStatusEnds`, values, kind: 'info', cite: CITES.officerStatusEnds }));
  }
  if (f.affiliateUntil) {
    const values = { lookbackEnds: f.affiliateUntil };
    chips.push(chip(view, 'stillAffiliate', { date: f.affiliateUntil, key: `chips.filings.${side}.stillAffiliate`, values, kind: 'info', topic: 'affiliateAfterLeaving', cite: CITES.stillAffiliate }));
  }
  return chips;
}

/**
 * The shaded blackouts. The one a blocked sale lands in is marked: it carries
 * the caption under it and opens the conflict's topic (sheet 22C).
 */
function windowsRow(state, results, view) {
  const { t } = forView(view);
  const blocked = results.findings.find((f) => f.id === 'saleInBlackout');
  const preClearance = view === 'admin' && state.settings.filings.preClearance;
  return results.filings.blackouts.map((w) => {
    const conflict = Boolean(blocked && blocked.values.blackoutStart === w.start);
    let caption = null;
    let topic = 'quarterlyBlackout';
    if (conflict) {
      caption = t(preClearance ? 'timeline.windows.requestLandsIn' : 'timeline.windows.landsIn');
      topic = preClearance ? 'preClearance' : 'saleBlocked';
    }
    return { id: `window:${w.start}`, start: w.start, end: w.end, date: w.start, year: Number(w.end.slice(0, 4)), conflict, caption, topic, cite: CITES.windows };
  });
}

/**
 * The Filings band for a scenario with results. Returns the shape taxBand
 * returns ({ status, chips, spans, notes, projected, prompt, error }) plus
 * rows: the sub-rows to draw ('forms', 'proxy', 'windows'), and windows.
 * status is 'ok', 'empty' (nothing to file and no windows), 'notModeled' or
 * 'modelError'.
 */
export function filingsBand(state, results, view = 'participant') {
  const { t } = forView(view);
  const base = { chips: [], spans: [], notes: [], projected: null, prompt: null, error: null, rows: ['forms'], windows: [] };

  const modelError = results.findings.find((f) => f.level === 'modelError' && f.items.includes('filings'));
  if (modelError) return { ...base, status: 'modelError', error: t('states.severity.modelError.text', { lens: t('lenses.filings.name') }) };
  if (results.status !== 'ok') {
    // The schedule couldn't be built: the vesting row names what's left out.
    const finding = results.findings.find((f) => f.level === 'notModeled');
    return { ...base, status: 'notModeled', notes: finding ? [notModeledNote(finding, view)] : [] };
  }

  const f = results.filings;
  const s = state.settings.filings;
  const chips = [];
  for (const item of f.items.filter((i) => i.form === 'form4')) {
    chips.push(item.status === 'ok' ? form4Chip(item, state, view) : notModeledChip(view, item.id, item.date, t(`chips.filings.participant.${item.id}.title`), item.cite));
  }
  if (f.form144) chips.push(form144Chip(f.form144, view));
  chips.push(...grantTimingChip(state, results, view), ...planChips(results, view), ...leavingChips(results, view));

  const insider = s.section16 || s.affiliate;
  if (!insider) {
    chips.push(chip(view, 'nothingToFile', { date: state.grant.date, key: `chips.filings.${view === 'admin' ? 'admin' : 'participant'}.nothingToFile`, kind: 'info', cite: CITES.scope }));
  }
  const proxy = proxyChips(results, view);
  const windows = s.showWindows ? windowsRow(state, results, view) : [];

  const rows = ['forms', ...(proxy.length ? ['proxy'] : []), ...(s.showWindows ? ['windows'] : [])];
  const notes = results.findings.filter((x) => x.id === 'form4AfterLeaving').map((x) => notModeledNote(x, view));
  const unique = notes.filter((n, i) => notes.findIndex((m) => m.id === n.id) === i);

  return {
    ...base,
    status: !insider && !s.showWindows && proxy.length === 0 ? 'empty' : 'ok',
    chips: [...chips.sort(byDate), ...proxy],
    notes: unique,
    rows,
    windows,
  };
}
