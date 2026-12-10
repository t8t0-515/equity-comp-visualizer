// Layout helpers for the timeline (CLAUDE.md section 9, milestone 8): where
// each label, chip and span goes so that none collides with another or leaves
// its track. Pure: widths and positions in, positions and rows out. The
// widths come from the browser (Timeline/measure.js), or from estimateWidth
// where there's nothing to measure with.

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

// Average character widths of the app's font (Inter, then system-ui) at 1px,
// regular and semibold: a fallback where text can't be measured. They lean
// wide, so an estimated layout leaves room rather than overlapping.
const EM_PER_CHAR = { 400: 0.56, 600: 0.6 };

/** A text's width in pixels, estimated from its length, size and weight. */
export function estimateWidth(text, size, weight = 400) {
  return Math.ceil(String(text ?? '').length * size * (EM_PER_CHAR[weight] ?? EM_PER_CHAR[400]));
}

/** A left edge that keeps an item of width w centered on x, inside [0, width]. */
export function centeredLeft(x, w, width) {
  return Math.min(Math.max(x - w / 2, 0), Math.max(width - w, 0));
}

/**
 * Centers each item on its x, keeps it inside the track, and stacks the ones
 * that would collide into rows. Items are { x, w }, in date order; returns
 * { left, row } for each, and how many rows were used.
 */
export function placeCentered(items, width, gap = 8) {
  const lefts = items.map(({ x, w }) => centeredLeft(x, w, width));
  const rows = packRows(
    items.map(({ w }, i) => ({ left: lefts[i], right: lefts[i] + w })),
    gap,
  );
  return { placed: items.map((_, i) => ({ left: lefts[i], row: rows[i] })), rows: rows.length ? Math.max(...rows) + 1 : 0 };
}

/** Whether any two boxes { left, right, top, bottom } overlap: for tests and checks. */
export function overlaps(boxes) {
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i];
      const b = boxes[j];
      if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) return [i, j];
    }
  }
  return null;
}
