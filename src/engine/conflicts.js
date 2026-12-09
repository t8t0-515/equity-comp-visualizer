// Pipeline stage 7: conflict checks. Conflicts come before warnings, then
// notices (CLAUDE.md 7.8.7).

import { conflictRules } from '../rules/conflictRules.js';

const ORDER = { conflict: 0, warning: 1, notice: 2 };

export function checkConflicts(ctx) {
  const findings = [];
  for (const rule of conflictRules) {
    const hit = rule.check(ctx);
    if (hit) findings.push({ id: rule.id, level: rule.level, ...hit });
  }
  return findings.sort((a, b) => ORDER[a.level] - ORDER[b.level]);
}
