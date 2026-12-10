// What every bottom panel shares (How It Works sheet 23). A panel is
// { lens, title, columns, rows, notes, notModeled, footnote, error }. A row
// is { id, label, amount, kind, tag }; a row that compares (What-if) has
// values: [baseline, withEvents] in place of amount, under three columns. A calendar panel (Filings) lists
// dated lines instead: calendar is [{ id, date, dateText, text, tag, alert }].
// A row: kind 'row', 'total' (the line the
// rows above add up to) or 'aside' (shown under the total, not in it).

/** One row of a panel table. */
export const row = (id, label, amount, kind = 'row', tag = null) => ({ id, label, amount, kind, tag });

/**
 * A panel for a lens, built from its band: the band's not-modeled notes,
 * its projected years and its model error carry over, so the panel never
 * shows a number the band doesn't (CLAUDE.md section 4).
 */
export function panelFromBand(lens, band, title) {
  return {
    lens,
    title,
    columns: null,
    rows: [],
    notes: [],
    notModeled: band.status === 'notModeled' ? band.notes : [],
    footnote: band.projected,
    error: band.error,
  };
}
