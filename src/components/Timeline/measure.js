// Text widths for the timeline's layout (lib/layout.js). In the browser they
// are measured with a canvas in the font the stylesheet uses; where there's
// no canvas (tests), they're estimated from the text's length.

import { estimateWidth } from '../../lib/layout.js';

const FALLBACK_FONT = 'Inter, system-ui, sans-serif';
let context;
let family;
const cache = new Map();

function canvasContext() {
  if (context !== undefined) return context;
  context = null;
  if (typeof OffscreenCanvas !== 'undefined') {
    try {
      context = new OffscreenCanvas(1, 1).getContext('2d');
    } catch {
      context = null;
    }
  }
  if (context && typeof document !== 'undefined') {
    family = getComputedStyle(document.documentElement).getPropertyValue('--font').trim() || FALLBACK_FONT;
  }
  return context;
}

/** A text's width in pixels at a font size and weight, as the timeline draws it. */
export function textWidth(text, size, weight = 400) {
  const ctx = canvasContext();
  if (!ctx) return estimateWidth(text, size, weight);
  const key = `${weight} ${size} ${text}`;
  if (!cache.has(key)) {
    ctx.font = `${weight} ${size}px ${family ?? FALLBACK_FONT}`;
    cache.set(key, Math.ceil(ctx.measureText(String(text ?? '')).width));
  }
  return cache.get(key);
}

/** Forget measured widths: the fonts changed (document.fonts finished loading). */
export function clearWidths() {
  cache.clear();
}
