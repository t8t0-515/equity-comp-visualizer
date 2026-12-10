// Pipeline stage 3: locks. Returns the working copy the later stages use and
// one 'locked' finding per forced setting.

import { lockRules } from '../rules/lockRules.js';
import { getPath, setPath } from '../state/changes.js';

export function applyLocks(state) {
  let working = state;
  const findings = [];
  for (const rule of lockRules) {
    if (!rule.when(state)) continue;
    const own = getPath(state, rule.path);
    working = setPath(working, rule.path, rule.value);
    findings.push({
      id: rule.id,
      level: 'locked',
      items: [rule.path],
      values: { path: rule.path, forced: rule.value, own },
      cite: rule.cite,
      fix: null,
    });
  }
  return { working, findings };
}

/** The lock rule forcing a setting in this state, or null (stage 3's own test). */
export const activeLock = (state, id) => lockRules.find((rule) => rule.id === id && rule.when(state)) ?? null;

/** A setting's value after stage 3: the forced value while a lock holds it, else the reader's own. */
export function effectiveValue(state, path) {
  const rule = lockRules.find((r) => r.path === path && r.when(state));
  return rule ? rule.value : getPath(state, path);
}
