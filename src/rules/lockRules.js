// Settings the pipeline forces, with the reason (pipeline stage 3).
// Locks are applied to a working copy, never saved into state (CLAUDE.md
// section 4), so switching IFRS 2 off brings back the reader's own choices.
// Adding a lock means adding one entry here. Rules import nothing.

export const lockRules = [
  {
    id: 'ifrs2Graded',
    when: (state) => state.settings.accounting.standard === 'ifrs2',
    path: 'settings.accounting.attribution',
    value: 'graded',
    topic: 'gradedLocked',
    cite: 'IFRS 2.15 and IG11',
  },
  {
    id: 'ifrs2Estimate',
    when: (state) => state.settings.accounting.standard === 'ifrs2',
    path: 'settings.accounting.forfeitures',
    value: 'estimate',
    topic: 'gradedLocked',
    cite: 'IFRS 2.20',
  },
];
