// Layout helpers for the timeline (CLAUDE.md section 9, milestone 8 grows
// these). Pure: positions in, rows out.

/**
 * Stacks items so none overlaps another in its row. Each item is
 * { left, right } in pixels; items are placed in the order given, each in the
 * first row where it clears every item already there by `gap`. Returns the
 * row of each item, in the order given.
 */
export function packRows(items, gap = 8) {
  const rows = [];
  return items.map(({ left, right }) => {
    let row = rows.findIndex((placed) => placed.every((p) => left >= p.right + gap || right + gap <= p.left));
    if (row === -1) {
      rows.push([]);
      row = rows.length - 1;
    }
    rows[row].push({ left, right });
    return row;
  });
}
