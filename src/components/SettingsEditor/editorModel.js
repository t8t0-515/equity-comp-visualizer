// What the Settings editor shows (Settings editor screens 1 to 7 and groups
// sheets 1 to 8). Pure: the draft, its results and the view in; the group
// list, each group's rows and the search results out. The dialog draws them.
//
// Every row comes from the field registry (CLAUDE.md section 4), so a label,
// hint, limit or lock reads the same here as in the side panel. Which group
// is open, the search text and "Show only changed" are the dialog's own
// state, passed in here, never saved in the URL.

import { fieldAt, isEditable, isShown, LENS_TAGS, READ_ONLY_CONTROLS } from '../../fields/registry.js';
import { groupById, groups } from '../../fields/groups.js';
import { forView } from '../../lib/text.js';
import { getPath, isEqual } from '../../state/changes.js';
import { defaults } from '../../state/defaults.js';
import content from '../../content/content.json';
import { holderPhrase, vestingPhrase } from '../GrantStrip/phrases.js';
import { displayValue, fieldHint, fieldLabel, fieldLock, readOnlySource, readOnlyValue } from '../SettingsPanel/fieldText.js';
import { changedFromDefault } from './draft.js';

// Fields another group owns that a group shows read-only, with a link home.
// Only Accounting does in the editor: the corporate rate (screen 6). The
// side panel's other borrowings (Section 16 and Affiliate in Filings) sit in
// their home group here, since every group is one click away.
const EDITOR_BORROWS = { acct: ['settings.tax.corporateRate'] };

// Participant view: a group whose company rows are plan terms reads "From
// the plan" (groups sheet 8) instead of "Set by the company".
const PLAN_GROUPS = ['wi'];

const isReadOnlyControl = (entry) => READ_ONLY_CONTROLS.includes(entry.control);

/** The input errors in the draft, by field path (the first error's field first). */
export function draftErrors(draftResults) {
  if (draftResults?.status !== 'inputError') return [];
  return [...new Set(draftResults.findings.filter((f) => f.level === 'inputError').map((f) => f.items[0]))];
}

/** Whether a path belongs to a group: its own fields, and events for What-if. */
const inGroup = (group, path) => (group.events && path.startsWith('events')) || fieldAt(path)?.group === group.id;

// ── The group list ──────────────────────────────────────────────────────

/** The line under a group's name: its current values in short (screen 1). */
export function groupSummary(groupId, draft, draftResults, view) {
  const words = forView(view);
  const { t, tf } = words;
  const ok = draftResults?.status === 'ok';
  const S = 'editor.summaries';
  switch (groupId) {
    case 'grant':
      return tf('grantStrip.grant', { options: draft.grant.options, strike: draft.grant.strike });
    case 'vest':
      return vestingPhrase(draft, ok ? draftResults : null, words);
    case 'plan': {
      const ex = draft.plan.exercise;
      const sale = draft.plan.sale;
      if (!ex.enabled) return t(`${S}.plan.noExercise`);
      const exercise = tf(`${S}.plan.exercise`, { shares: ex.shares, exerciseDate: ex.date });
      if (sale.enabled && ex.method === 'sameDaySale') return tf(`${S}.plan.sameDay`, { label: exercise });
      if (!sale.enabled) return tf(`${S}.plan.noSale`, { label: exercise });
      return tf(`${S}.plan.sale`, { label: exercise, saleDate: sale.date });
    }
    case 'holder':
      return holderPhrase(draft, words);
    case 'tax': {
      const rates = fieldAt('fixed.payrollRates').read(draft, draftResults);
      const p = draft.settings.tax.participant;
      const withheld = draft.holder.type === 'employee' ? tf(`${S}.tax.withheld`, { supplementalRate: rates.supplementalRate }) : t(`${S}.tax.noWithholding`);
      return view === 'admin'
        ? tf(`${S}.tax.admin`, { label: withheld, corporateRate: draft.settings.tax.corporateRate })
        : tf(`${S}.tax.participant`, { label: withheld, bracket: p.bracket });
    }
    case 'fil': {
      const f = draft.settings.filings;
      const windows = t(`${S}.fil.windows.${f.showWindows ? 'on' : 'off'}`);
      const plan = !f.tenb51.enabled
        ? t(`${S}.fil.noPlan`)
        : f.tenb51.adoptionDate
          ? tf(`${S}.fil.plan`, { adoptionDate: f.tenb51.adoptionDate })
          : t(`${S}.fil.planNoDate`);
      return tf(`${S}.list`, { names: windows, label: plan });
    }
    case 'acct': {
      const a = draft.settings.accounting;
      const standard = t(`fields.accountingStandard.options.${a.standard}`);
      const attribution = ok && draftResults.accounting.attribution === 'graded' ? t(`${S}.acct.graded`) : null;
      const fairValue = ok && draftResults.accounting.fairValue.status === 'ok' ? tf(`${S}.acct.fairValue`, { fairValue: draftResults.accounting.fairValue.perOption }) : null;
      return [standard, attribution, fairValue].filter(Boolean).join(t(`${S}.separator`));
    }
    case 'wi': {
      const n = draft.events.length;
      const events = n === 0 ? t(`${S}.wi.noEvents`) : tf(`${S}.wi.events`, { count: n });
      const window = draft.settings.whatIf.windows.voluntaryOrWithoutCause;
      const unit = 'days' in window ? 'days' : 'months';
      return tf(`${S}.list`, { names: events, label: tf(`${S}.wi.window.${unit}`, { n: window[unit] }) });
    }
    default:
      return '';
  }
}

/** How many settings in a group differ from the defaults: each event counts once. */
export function groupChangeCount(group, draft) {
  const own = group.sections.flatMap((s) => s.fields).map(fieldAt).filter((e) => !isReadOnlyControl(e) && changedFromDefault(draft, e.path)).length;
  if (!group.events) return own;
  const before = new Map(defaults.events.map((e) => [e.id, e]));
  return own + draft.events.filter((e) => !isEqual(before.get(e.id), e)).length + defaults.events.filter((e) => !draft.events.some((d) => d.id === e.id)).length;
}

/**
 * The group list (screen 1): each group's name, its summary line, how many
 * settings differ from the defaults, its input errors, whether the view can
 * only read it, and, while searching, how many rows match.
 */
export function groupList({ draft, draftResults, view, search = null }) {
  const { t } = forView(view);
  const errors = draftErrors(draftResults);
  return groups.map((group) => {
    // View only: a participant can change nothing here but how it's worded
    // (Accounting's plain-language switch, groups sheet 7).
    const editable = group.sections.filter((s) => s.id !== 'display').flatMap((s) => s.fields).map(fieldAt).filter((e) => isEditable(e, view));
    const viewOnly = view === 'participant' && !group.events && editable.length === 0;
    const matches = search ? search.groups.find((g) => g.id === group.id)?.rows.length ?? 0 : null;
    return {
      id: group.id,
      name: t(`${group.key}.name`),
      summary: groupSummary(group.id, draft, draftResults, view),
      changed: groupChangeCount(group, draft),
      errors: errors.filter((path) => inGroup(group, path)).length,
      viewOnly,
      matches,
      dimmed: search ? matches === 0 : false,
    };
  });
}

// ── Rows ───────────────────────────────────────────────────────────────

/** The lens tags a row carries: "Every band" when it moves all five (screen 1). */
export const lensTags = (entry) => (LENS_TAGS.every((lens) => entry.lenses.includes(lens)) ? 'every' : LENS_TAGS.filter((lens) => entry.lenses.includes(lens)));

/**
 * One row of the editor: the label and hint, what the control shows, and the
 * right-hand column (the default and Reset, or why it's read-only), with the
 * row's lens tags.
 */
export function editorRow(entry, { draft, draftResults, view, readOnly = null }) {
  const { t, tf } = forView(view);
  const R = 'editor.rows';
  const row = {
    path: entry.path,
    entry,
    label: fieldLabel(entry, view, draft),
    hint: fieldHint(entry, draft, draftResults, view),
    tags: lensTags(entry),
    changed: false,
    readOnly,
    right: null,
    lock: null,
  };
  if (isReadOnlyControl(entry)) {
    return { ...row, readOnly: entry.control, value: readOnlyValue(entry, draft, draftResults, view), right: readOnlySource(entry, draft, draftResults, view) };
  }
  const value = getPath(draft, entry.path);
  const lock = fieldLock(entry, draft, view);
  if (lock) {
    // A locked setting keeps the reader's own choice underneath (screen 6).
    return {
      ...row,
      readOnly: 'locked',
      lock: { text: lock.text, reason: lock.reason },
      right: tf(`${R}.kept`, { label: displayValue(entry, value, view, draft, draftResults) }),
    };
  }
  if (readOnly === 'borrowed') {
    const home = groupById(entry.group);
    return { ...row, right: tf(`${R}.changeIn`, { lens: t(`${home.key}.name`) }), home: entry.group };
  }
  if (readOnly === 'company' || readOnly === 'plan') return { ...row, right: t(`${R}.${readOnly}`) };
  const changed = changedFromDefault(draft, entry.path);
  const fallback = getPath(defaults, entry.path);
  // Affiliate follows Section 16 on, and can then be turned off (CLAUDE.md section 6).
  const follows = entry.path === 'settings.filings.affiliate' && draft.settings.filings.section16 && !changed;
  return {
    ...row,
    changed,
    right: follows ? t(`${R}.affiliateFollows`) : changed ? tf(`${R}.defaultValue`, { label: displayValue(entry, fallback, view, draft, draftResults) }) : t(`${R}.default`),
    reset: changed ? { [entry.path]: fallback } : null,
  };
}

// The company rows of a participant's group, in their original order, with
// the read-only rows of any section that moves with them (Accounting's fair
// value, What-if's lookback).
function splitByOwner(sections, view) {
  if (view === 'admin') return { own: sections, company: [] };
  const own = [];
  const company = [];
  for (const section of sections) {
    const settingsRows = section.entries.filter((e) => !isReadOnlyControl(e) && !e.more);
    const allCompany = settingsRows.length > 0 && settingsRows.every((e) => !isEditable(e, view));
    if (allCompany) {
      company.push(...section.entries.filter((e) => !e.more));
      own.push({ ...section, entries: section.entries.filter((e) => e.more) });
    } else {
      company.push(...section.entries.filter((e) => !e.more && !isReadOnlyControl(e) && !isEditable(e, view)));
      own.push({ ...section, entries: section.entries.filter((e) => e.more || isReadOnlyControl(e) || isEditable(e, view)) });
    }
  }
  return { own, company };
}

/**
 * A group's blocks as the dialog draws them, in order: [{ id, kind, heading,
 * note, rows, action }]. kind is 'section', 'company' (read-only in this
 * view, with "Edit as Administrator"), 'more' (the "More · rarely changed"
 * fold) or 'events' (the event cards, which the dialog draws itself).
 */
export function groupBlocks(groupId, { draft, draftResults, view, onlyChanged = false }) {
  const { t } = forView(view);
  const group = groupById(groupId);
  const ctx = { draft, draftResults, view };
  const errors = draftErrors(draftResults);
  // A field that needs a fix shows whatever its condition, so it can be fixed.
  const shown = (entry) => isShown(entry, draft) || errors.includes(entry.path);
  const sections = group.sections.map((section) => ({ id: section.id, entries: section.fields.map(fieldAt).filter(shown) }));
  const { own, company } = splitByOwner(sections, view);

  const keep = (row) => !onlyChanged || row.changed;
  const blocks = [];
  if (group.events && (!onlyChanged || !isEqual(draft.events, defaults.events))) {
    blocks.push({ id: 'events', kind: 'events', heading: t(`${group.key}.sections.events`), rows: [] });
  }
  for (const section of own) {
    const rows = section.entries.filter((e) => !e.more).map((e) => editorRow(e, ctx)).filter(keep);
    if (rows.length === 0) continue;
    blocks.push({ id: section.id ?? group.id, kind: 'section', heading: section.id ? t(`${group.key}.sections.${section.id}`) : null, rows });
  }
  const borrowed = (EDITOR_BORROWS[group.id] ?? []).map(fieldAt).filter(shown).map((e) => editorRow(e, { ...ctx, readOnly: 'borrowed' })).filter(keep);
  if (borrowed.length) {
    const last = blocks.findLast((b) => b.kind === 'section');
    if (last) last.rows = [...last.rows, ...borrowed];
    else blocks.push({ id: 'borrowed', kind: 'section', heading: null, rows: borrowed });
  }
  if (company.length) {
    const kind = PLAN_GROUPS.includes(group.id) ? 'plan' : 'company';
    const rows = company.map((e) => editorRow(e, { ...ctx, readOnly: isReadOnlyControl(e) ? null : kind })).filter(keep);
    if (rows.length) {
      // Before any trailing sections of fixed rows ("Set by law", "Set by rule").
      let tail = blocks.length;
      while (tail > 0 && blocks[tail - 1].kind === 'section' && blocks[tail - 1].rows.every((r) => r.readOnly === 'fixed')) tail -= 1;
      blocks.splice(tail, 0, { id: 'company', kind: 'company', heading: t(`editor.company.${kind}`), note: t('editor.company.note'), rows, action: 'editAsAdmin' });
    }
  }
  const more = own.flatMap((s) => s.entries.filter((e) => e.more));
  const moreRows = more.map((e) => editorRow(e, { ...ctx, readOnly: isEditable(e, view) ? null : 'company' })).filter(keep);
  if (moreRows.length) blocks.push({ id: 'more', kind: 'more', heading: t('editor.more.label'), note: t('editor.more.note'), rows: moreRows });
  return blocks;
}

/** The group's own words: its heading and the description under it, in this view's voice. */
export function groupHeading(groupId, view) {
  const { t } = forView(view);
  const group = groupById(groupId);
  return { name: t(`${group.key}.name`), description: t(`${group.key}.description`) };
}

// ── The vesting summary ────────────────────────────────────────────────

/**
 * The live line under the vesting fields (groups sheet 2): "1,000 vest on
 * Jan 15, 2027, then 83 or 84 a month. Fully vested Jan 15, 2030." Null
 * while the schedule can't be known.
 */
export function vestingSummary(draft, draftResults, view) {
  if (draftResults?.status !== 'ok') return null;
  const { t, tf } = forView(view);
  const tranches = draftResults.schedule.tranches;
  const last = tranches.at(-1);
  const V = 'editor.vestingSummary';
  if (tranches.length === 1) return tf(`${V}.allAtOnce`, { options: last.shares, fullyVestedDate: last.date });
  const cliff = draft.vesting.schedule === 'cliffThenPeriodic' && draft.vesting.cliffMonths > 0;
  const rest = cliff ? tranches.slice(1) : tranches;
  const sizes = rest.map((x) => x.shares);
  const [fewest, most] = [Math.min(...sizes), Math.max(...sizes)];
  const each = fewest === most ? tf(`${V}.each`, { shares: fewest }) : tf(`${V}.range`, { shares: fewest, held: most });
  const unit = t(`fields.vestingFrequency.unit.${draft.vesting.frequency}`);
  if (cliff) return tf(`${V}.cliff`, { cliffShares: tranches[0].shares, cliffDate: tranches[0].date, label: each, unit, fullyVestedDate: last.date });
  return tf(`${V}.periodic`, { label: each, unit, firstVest: tranches[0].date, fullyVestedDate: last.date });
}

// ── Search ─────────────────────────────────────────────────────────────

const norm = (s) => String(s ?? '').toLowerCase();

/**
 * Settings whose label or hint holds the search text, grouped by group in
 * group order, and glossary terms whose name holds it (screen 7). Read-only
 * rows match too, so a whole rule shows in one search.
 */
export function searchSettings(query, { draft, draftResults, view }) {
  const { t, tf } = forView(view);
  const q = norm(query).trim();
  if (!q) return null;
  const ctx = { draft, draftResults, view };
  const found = groups.map((group) => {
    const blocks = groupBlocks(group.id, ctx);
    const rows = blocks.flatMap((b) => b.rows).filter((row) => norm(row.label).includes(q) || norm(row.hint).includes(q));
    return { id: group.id, name: t(`${group.key}.name`), rows };
  });
  const terms = Object.entries(content.glossary.terms)
    .filter(([term]) => norm(term).includes(q))
    .map(([term, entry]) => ({ term, text: entry.text, lens: entry.lens }));
  const count = found.reduce((n, g) => n + g.rows.length, 0);
  return {
    query: query.trim(),
    count,
    heading: count ? tf('editor.search.heading', { count, label: query.trim() }) : tf('editor.search.none', { label: query.trim() }),
    groups: found.filter((g) => g.rows.length > 0),
    glossary: terms,
  };
}

/** The search text's places in a string, for highlighting: [{ text, match }]. */
export function highlight(text, query) {
  const q = norm(query).trim();
  if (!q || !text) return [{ text: text ?? '', match: false }];
  const parts = [];
  let at = 0;
  const lower = norm(text);
  for (let i = lower.indexOf(q); i !== -1; i = lower.indexOf(q, at)) {
    if (i > at) parts.push({ text: text.slice(at, i), match: false });
    parts.push({ text: text.slice(i, i + q.length), match: true });
    at = i + q.length;
  }
  if (at < text.length) parts.push({ text: text.slice(at), match: false });
  return parts;
}
