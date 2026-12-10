// The Settings editor's impact preview (Settings editor screens 2, 5 and 6;
// CLAUDE.md 7.11.8). Pure: the live state and results, and the draft and its
// results, in; what would change, grouped by lens, out.
//
// Only values, dates and findings that differ are listed. The metrics are a
// fixed list per lens, read from the results, with their words in
// content.json → editor.impact.metrics. A metric that one side doesn't have
// (no sale, no event) reads "None"; one whose lens isn't modeled on that side
// reads "Not modeled", never a number (CLAUDE.md section 4).

import { fieldAt } from '../../fields/registry.js';
import { forView, hasKey } from '../../lib/text.js';
import { date, dateShort, money, money2, shares } from '../../lib/format.js';
import { getPath } from '../../state/changes.js';
import { bannerFindings, FINDING_LENS } from '../ConflictBanner/banner.js';
import { displayValue, fieldLabel } from '../SettingsPanel/fieldText.js';
import { changeCount, changedSettings } from './draft.js';

export const IMPACT_LENSES = ['timeline', 'tax', 'filings', 'accounting', 'whatIf'];

// A card shows this many metric rows; the rest fold into "+ 2 more: …".
export const VISIBLE_ROWS = 4;

// The lens a finding belongs to in the preview: the lens whose button counts
// it (7.5.4), and the 409A warning under Tax. Others count only in the summary.
const LENS_OF = { ...FINDING_LENS, discountedOption: 'tax' };

const NOT_MODELED = Symbol('notModeled');

const FORMAT = { money, money2, shares, date, text: (x) => x };

const sum = (xs) => xs.reduce((a, b) => a + b, 0);
const lastVest = (results) => results.schedule.tranches.at(-1);
const transactionOf = { form4Grant: 'grant', form4Exercise: 'exercise', form4Sale: 'sale', form4ExerciseAndSale: 'exerciseAndSale', form4Conversion: 'conversion' };

/**
 * The metrics of one lens: [{ id, kind, value, label?: { key, values }, prefix?, unit? }].
 * kind 'date' counts as a date that moves; every other kind as a value. A
 * lens whose results aren't modeled returns NOT_MODELED.
 */
const METRICS = {
  timeline: (state, results) => {
    const first = results.schedule.tranches[0];
    return [
      { id: 'expiration', kind: 'date', value: results.expiration },
      first && { id: 'firstVest', kind: 'date', value: first.date },
      first && { id: 'firstVestShares', kind: 'shares', value: first.shares },
      lastVest(results) && { id: 'fullyVested', kind: 'date', value: lastVest(results).date },
    ];
  },
  tax: (state, results, view) => {
    const tax = results.tax;
    if (tax.status !== 'ok') return NOT_MODELED;
    const ex = tax.exercise;
    const sale = tax.sale;
    return [
      ex && { id: 'ordinaryIncome', kind: 'money', value: ex.spread },
      ex && { id: 'withheld', kind: 'money', value: ex.withheld?.total ?? 0 },
      sale && { id: 'gain', kind: 'money', value: sale.gain, labelKey: sale.longTerm ? 'longTermGain' : 'shortTermGain' },
      tax.cash?.status === 'ok' && { id: 'net', kind: 'money', value: tax.cash.net },
      tax.filing && { id: 'extraAtFiling', kind: 'money', value: tax.filing.extraAtFiling },
      tax.cash?.status === 'ok' && { id: 'cashNeeded', kind: 'money', value: tax.cash.cashNeeded },
      view === 'admin' && ex?.employerFica && { id: 'employerFica', kind: 'money', value: ex.employerFica.total },
      view === 'participant' && tax.state && { id: 'stateTax', kind: 'money', value: tax.state.total },
    ];
  },
  filings: (state, results) => {
    const filings = results.filings;
    if (filings.status !== 'ok') return NOT_MODELED;
    const tx = results.tx;
    const sharesOf = { grant: state.grant.options, exercise: tx.exercise?.shares, sale: tx.sale?.shares, exerciseAndSale: tx.exercise?.shares };
    const form4s = filings.items
      .filter((i) => i.form === 'form4' && i.status === 'ok')
      .map((i) => {
        const transaction = transactionOf[i.id];
        return { id: i.id, kind: 'form4', value: { due: i.due, shares: sharesOf[transaction] ?? null }, label: { metric: 'form4', values: { transaction } } };
      });
    const form144 = filings.form144;
    const forms = results.tax.status === 'ok' ? results.tax.forms : null;
    return [
      ...form4s,
      form144 && { id: 'form144', kind: 'text', value: form144.status, valueKey: 'form144' },
      filings.coolingOff && { id: 'firstPlanSale', kind: 'date', value: filings.coolingOff.firstSaleDate },
      forms?.income && { id: 'incomeForm', kind: 'date', value: forms.income.by, label: { metric: 'incomeForm', values: { form: forms.income.form } } },
      forms?.form1099B && { id: 'form1099B', kind: 'date', value: forms.form1099B.by },
    ];
  },
  accounting: (state, results) => {
    const acct = results.accounting;
    if (acct.status !== 'ok') return NOT_MODELED;
    const years = [...new Set(acct.quarters.map((q) => q.fiscalYear))];
    const ex = acct.exercise;
    return [
      ...years.map((year) => ({
        id: `expense${year}`,
        kind: 'money',
        value: sum(acct.quarters.filter((q) => q.fiscalYear === year).map((q) => q.expense)),
        label: { metric: 'expenseYear', values: { year } },
        expense: true,
        // A year one side has no quarters in (after a termination) had no expense.
        missing: 0,
      })),
      { id: 'fairValue', kind: 'money2', value: acct.fairValue.perOption },
      { id: 'totalCost', kind: 'money', value: acct.fairValue.total, expense: true },
      acct.reversal && { id: 'reversal', kind: 'money', value: acct.reversal.reversal },
      ex && { id: 'excessTaxBenefit', kind: 'money', value: ex.excessTaxBenefit, labelKey: ex.kind === 'shortfall' ? 'shortfall' : 'excessTaxBenefit' },
      ex && { id: 'excessTo', kind: 'text', value: ex.excessTo, valueKey: 'excessTo' },
      ex && { id: 'exerciseCash', kind: 'money', value: ex.entries.equity.debit.cash },
      acct.expiry && { id: 'dtaWriteOff', kind: 'money', value: acct.expiry.dtaWriteOff },
    ];
  },
  whatIf: (state, results) => {
    const o = results.outcome;
    if (o.status !== 'ok') return NOT_MODELED;
    // With no events these are the baseline's, so a first event reads 4,000 → 1,666.
    return [
      { id: 'kept', kind: 'shares', value: o.kept },
      { id: 'forfeited', kind: 'shares', value: o.forfeited },
      o.changeInControl && { id: 'accelerated', kind: 'shares', value: o.accelerated },
      o.window && { id: 'windowCloses', kind: 'date', value: o.window.closes },
    ];
  },
};

/** The metrics of every lens for one side, by lens: Map(id → metric), or NOT_MODELED. */
export function impactMetrics(state, results, view) {
  if (results?.status !== 'ok') return Object.fromEntries(IMPACT_LENSES.map((lens) => [lens, NOT_MODELED]));
  return Object.fromEntries(
    IMPACT_LENSES.map((lens) => {
      const list = METRICS[lens](state, results, view);
      return [lens, list === NOT_MODELED ? list : new Map(list.filter(Boolean).map((m) => [m.id, m]))];
    }),
  );
}

// A Form 4 row shows its due date when it moves, or else its shares (screen 2:
// "due Apr 12 → May 3, 2029", "2,000 → 2,083 shares").
function form4Change(from, to) {
  if (from.due !== to.due) return { kind: 'date', from: from.due, to: to.due, prefix: 'due' };
  if (from.shares !== to.shares && from.shares !== null && to.shares !== null) return { kind: 'shares', from: from.shares, to: to.shares, unit: 'shares' };
  return null;
}

function metricChange(from, to) {
  if (from && to && from.kind === 'form4') return form4Change(from.value, to.value);
  const value = (m, other) => (m === NOT_MODELED ? NOT_MODELED : m ? m.value : other && other !== NOT_MODELED && 'missing' in other ? other.missing : null);
  const [a, b] = [value(from, to), value(to, from)];
  if (a === b) return null;
  const kind = (to && to !== NOT_MODELED ? to : from).kind;
  if (kind !== 'form4') return { kind, from: a, to: b };
  // A Form 4 that one side doesn't file reads by its due date.
  const due = (v) => (v && v !== NOT_MODELED ? v.due : v);
  return { kind: 'date', from: due(a), to: due(b), prefix: 'due' };
}

/** One side's value as words: formatted, "None" when it has none, "Not modeled" when its lens isn't. */
function shown(value, metric, kind, view, sameYearAs) {
  const { t } = forView(view);
  if (value === NOT_MODELED) return t('editor.impact.notModeled');
  if (value === null || value === undefined) return t('editor.impact.none');
  if (metric?.valueKey) return t(`editor.impact.values.${metric.valueKey}.${value}`);
  // "Apr 12 → May 3, 2029": the old date drops its year when the new one is in the same year.
  if (kind === 'date' && sameYearAs && sameYearAs.slice(0, 4) === value.slice(0, 4)) return dateShort(value);
  return FORMAT[kind](value);
}

function metricLabel(metric, view) {
  const { t, tf } = forView(view);
  const base = `editor.impact.metrics.${metric.labelKey ?? (metric.label ? metric.label.metric : metric.id)}`;
  const values = { ...(metric.label?.values ?? {}) };
  if (values.transaction) values.transaction = t(`editor.impact.transactions.${values.transaction}`);
  const fill = (key) => (Object.keys(values).length ? tf(key, values) : t(key));
  return { label: fill(`${base}.label`), short: fill(hasKey(`${base}.short`) ? `${base}.short` : `${base}.label`) };
}

/** The rows of one lens that differ, in the lens's metric order. */
function lensRows(lens, before, after, view) {
  const { t } = forView(view);
  const bothNotModeled = before === NOT_MODELED && after === NOT_MODELED;
  if (bothNotModeled) return [];
  const ids = [...new Set([...(before === NOT_MODELED ? [] : before.keys()), ...(after === NOT_MODELED ? [] : after.keys())])];
  const rows = [];
  for (const id of ids) {
    const from = before === NOT_MODELED ? NOT_MODELED : before.get(id);
    const to = after === NOT_MODELED ? NOT_MODELED : after.get(id);
    const change = metricChange(from, to);
    if (!change) continue;
    const metric = to && to !== NOT_MODELED ? to : from;
    const toValue = change.to;
    rows.push({
      id,
      kind: change.kind,
      expense: metric.expense === true,
      ...metricLabel(metric, view),
      prefix: change.prefix ? t(`editor.impact.prefix.${change.prefix}`) : null,
      unit: change.unit ? t(`editor.impact.unit.${change.unit}`) : null,
      from: shown(change.from, metric, change.kind, view, change.kind === 'date' && typeof toValue === 'string' ? toValue : null),
      to: shown(change.to, metric, change.kind, view, null),
    });
  }
  return rows;
}

const findingName = (finding, view) => forView(view).t(`editor.findings.${finding.id}.name`);

/** Conflicts and warnings that the draft adds or clears, by id. */
function findingChanges(results, draftResults, dismissed) {
  const before = bannerFindings(results, dismissed);
  const after = bannerFindings(draftResults, dismissed);
  const has = (list, f) => list.some((g) => g.id === f.id);
  return [
    ...before.filter((f) => !has(after, f)).map((f) => ({ finding: f, change: 'cleared' })),
    ...after.filter((f) => !has(before, f)).map((f) => ({ finding: f, change: 'new' })),
  ];
}

/**
 * The impact preview: { status, cards, unchanged, counts, summary }.
 * status is 'none' (the draft changes nothing), 'waiting' (the draft has
 * input errors: the preview waits, CLAUDE.md section 4) or 'ok'.
 */
export function impact({ state, results, draft, draftResults, changes, view }) {
  const { t, tf } = forView(view);
  if (changes === 0) return { status: 'none', text: t('editor.impact.empty') };
  if (draftResults.status === 'inputError') {
    const errors = draftResults.findings.filter((f) => f.level === 'inputError').length;
    return { status: 'waiting', errors, text: t('editor.impact.waiting'), fixFirst: tf('editor.impact.fixFirst', { count: errors }) };
  }
  const before = impactMetrics(state, results, view);
  const after = impactMetrics(draft, draftResults, view);
  const findings = findingChanges(results, draftResults, state.ui.dismissed);
  const hasEvents = state.events.length > 0 || draft.events.length > 0;

  const cards = [];
  const unchanged = [];
  for (const lens of IMPACT_LENSES) {
    const rows = lensRows(lens, before[lens], after[lens], view);
    const lensFindings = findings
      .filter((f) => LENS_OF[f.finding.id] === lens)
      .map((f) => ({ id: f.finding.id, level: f.finding.level, change: f.change, name: findingName(f.finding, view), text: t(`editor.impact.findingChange.${f.change}`) }));
    if (rows.length === 0 && lensFindings.length === 0) {
      // The timeline isn't a lens: it gets a card only when it moves. What-if
      // counts only when either side has an event.
      if (lens === 'tax' || lens === 'filings' || lens === 'accounting' || (lens === 'whatIf' && hasEvents)) unchanged.push(lens);
      continue;
    }
    const visible = rows.slice(0, VISIBLE_ROWS);
    const hidden = rows.slice(VISIBLE_ROWS);
    cards.push({
      lens,
      title: t(`editor.lensNames.${lens}`),
      note: cardNote(lens, rows, before, after, view),
      rows: visible,
      more: hidden.length ? { rows: hidden, text: tf('editor.impact.more', { count: hidden.length, names: hidden.map((r) => r.short).join(', ') }) } : null,
      findings: lensFindings,
    });
  }

  const allRows = cards.flatMap((c) => [...c.rows, ...(c.more?.rows ?? [])]);
  const counts = {
    values: allRows.filter((r) => r.kind !== 'date').length,
    dates: allRows.filter((r) => r.kind === 'date').length,
    conflictsCleared: findings.filter((f) => f.finding.level === 'conflict' && f.change === 'cleared').length,
    conflictsNew: findings.filter((f) => f.finding.level === 'conflict' && f.change === 'new').length,
    warningsCleared: findings.filter((f) => f.finding.level === 'warning' && f.change === 'cleared').length,
    warningsNew: findings.filter((f) => f.finding.level === 'warning' && f.change === 'new').length,
  };
  const parts = Object.entries(counts)
    .filter(([, n]) => n > 0)
    .map(([id, n]) => ({ id, count: n, text: tf(`editor.impact.counts.${id}`, { count: n }) }));
  return {
    status: 'ok',
    cards,
    unchangedCard: unchanged.length ? { lenses: unchanged, title: listOf(unchanged.map((l) => t(`editor.lensNames.${l}`)), view), text: t('editor.impact.noChange') } : null,
    counts,
    parts: parts.length ? parts : [{ id: 'nothing', count: 0, text: t('editor.impact.counts.nothing') }],
    note: summaryNote(before, after, cards, unchanged, view),
  };
}

/** "Tax", "Tax and Filings", "Tax, Filings and Accounting". */
function listOf(names, view) {
  if (names.length <= 1) return names.join('');
  return forView(view).tf('editor.impact.list', { names: names.slice(0, -1).join(', '), label: names.at(-1) });
}

const metricValue = (side, lens, id) => (side[lens] === NOT_MODELED ? NOT_MODELED : side[lens].get(id)?.value);

// "Withholding unchanged" on a Tax card whose rows don't include withholding,
// "Expense unchanged" on an Accounting card whose expense didn't move.
function cardNote(lens, rows, before, after, view) {
  const { t } = forView(view);
  if (lens === 'tax' && !rows.some((r) => r.id === 'withheld') && typeof metricValue(after, 'tax', 'withheld') === 'number') {
    return t('editor.impact.cardNotes.withholdingUnchanged');
  }
  if (lens === 'accounting' && !rows.some((r) => r.expense) && after.accounting !== NOT_MODELED) {
    return t('editor.impact.cardNotes.expenseUnchanged');
  }
  return null;
}

// Screen 5: a participant's own rates don't move withholding, and the line
// says why. Otherwise the lenses that didn't change are named.
function summaryNote(before, after, cards, unchanged, view) {
  const { t, tf } = forView(view);
  const tax = cards.find((c) => c.lens === 'tax');
  const withheld = metricValue(after, 'tax', 'withheld');
  if (view === 'participant' && tax && tax.note && typeof withheld === 'number' && withheld === metricValue(before, 'tax', 'withheld')) {
    return tf('editor.impact.withholdingStays', { withheld });
  }
  if (unchanged.length && cards.length) return tf('editor.impact.unchanged', { lenses: listOf(unchanged.map((l) => t(`editor.lensNames.${l}`)), view) });
  return null;
}

// The field a finding's note goes under: the first setting its fix changes,
// or else the setting its first item names.
const ITEM_FIELD = { sale: 'plan.sale.date', exercise: 'plan.exercise.shares', grant: 'grant.strike' };

export function findingField(finding) {
  const change = finding.fix?.change;
  if (change) return Object.keys(change)[0];
  return ITEM_FIELD[finding.items?.[0]] ?? null;
}

/**
 * The notes under fields (screens 1 and 2): each conflict or warning in the
 * draft under the field that would fix it ("Falls in the blackout, Mar 15 –
 * Apr 25"), and each one the draft clears ("Clears the blackout conflict").
 * Returns Map(path → [{ id, level, kind: 'open' | 'cleared', text }]).
 */
export function fieldNotes({ state, results, draftResults, view }) {
  const { t, tfUsing } = forView(view);
  const notes = new Map();
  const add = (path, note) => path && notes.set(path, [...(notes.get(path) ?? []), note]);
  if (draftResults?.status === 'inputError') return notes;
  const dismissed = state.ui.dismissed;
  const after = bannerFindings(draftResults, dismissed);
  for (const f of after) {
    add(findingField(f), { id: f.id, level: f.level, kind: 'open', text: tfUsing(`editor.findings.${f.id}.note`, f.values) });
  }
  for (const f of bannerFindings(results, dismissed)) {
    if (after.some((g) => g.id === f.id)) continue;
    add(findingField(f), { id: f.id, level: f.level, kind: 'cleared', text: t(`editor.findings.${f.id}.cleared`) });
  }
  return notes;
}

/**
 * The green note after Apply (screen 4): how many changes, each setting
 * old → new, and what the draft cleared. before and after are the states
 * either side of Apply; their results name the cleared findings.
 */
export function appliedNote({ before, after, beforeResults, afterResults, view }) {
  const { t, tf } = forView(view);
  const paths = changedSettings(before, after);
  const items = paths.map((path) => {
    const entry = fieldAt(path);
    const show = (state) => displayValue(entry, getPath(state, path), view, state, null);
    return tf('editor.applied.item', { label: fieldLabel(entry, view, after), names: `${show(before)} ${t('editor.impact.arrow')} ${show(after)}` });
  });
  const events = changeCount(before, after) - paths.length;
  if (events > 0) items.push(tf('editor.applied.events', { count: events }));
  const cleared = findingChanges(beforeResults, afterResults, before.ui.dismissed)
    .filter((f) => f.change === 'cleared')
    .map((f) => t(`editor.findings.${f.finding.id}.cleared`));
  return { lead: tf('editor.applied.lead', { count: paths.length + events }), items, cleared, lenses: changedLenses(before, after, beforeResults, afterResults, view) };
}

// The spine's own events: a move to any of them updates the Events row.
const SPINE_PATHS = ['plan.exercise.enabled', 'plan.exercise.date', 'plan.exercise.shares', 'plan.sale.enabled', 'plan.sale.date', 'events'];

/**
 * The lenses whose bands the change moved: "Updated" on open bands, a dot on
 * closed ones (screen 4). 'timeline' stands for the Events row.
 */
export function changedLenses(before, after, beforeResults, afterResults, view) {
  const result = impact({ state: before, results: beforeResults, draft: after, draftResults: afterResults, changes: 1, view });
  const lenses = result.status === 'ok' ? result.cards.map((c) => c.lens) : [];
  const spine = SPINE_PATHS.some((path) => JSON.stringify(getPath(before, path)) !== JSON.stringify(getPath(after, path)));
  return spine && !lenses.includes('timeline') ? ['timeline', ...lenses] : lenses;
}
