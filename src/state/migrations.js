// Old share links (CLAUDE.md section 6). STEPS[n] turns a version-n state into
// a version n + 1 state. Version 1 was fixed at the first deploy (Dec 9, 2026)
// and is still current, so there are no steps yet. From now on a change to the
// shape bumps STATE_VERSION and adds a step here; tests/fixtures/
// share-links-v1.json holds version 1 links that must keep opening.

import { STATE_VERSION } from './defaults.js';

export const STEPS = {};

/**
 * Brings a decoded state up to the current version.
 * Returns { status: 'ok', state } or { status: 'unknownVersion', version }.
 * A version above the current one, or one with no path of steps, is unknown.
 */
export function migrate(decoded, steps = STEPS, current = STATE_VERSION) {
  let { version } = decoded;
  if (!Number.isInteger(version) || version < 1 || version > current) return { status: 'unknownVersion', version };

  let state = decoded;
  while (version < current) {
    const step = steps[version];
    if (!step) return { status: 'unknownVersion', version: decoded.version };
    version += 1;
    state = { ...step(state), version };
  }
  return { status: 'ok', state };
}
