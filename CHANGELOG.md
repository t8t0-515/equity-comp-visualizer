# Changelog

## Milestone 1: engine (in progress, Dec 4, 2026)

`compute(state)` runs all eight stages and reproduces every figure in CLAUDE.md section 8, including the edge cases. `npm test`: 453 passed, none pending.

- **Forfeitures estimated** (CLAUDE.md 7.6.12):
  - Each tranche's expected cost compounds (1 − rate)^(days ÷ 365) to its vest date, and the tranche is trued up to actual at vest.
  - IFRS 2 at 5% books $9,460 in 2026.
  - Straight-line with an estimate is Not modeled until 7.10.5 is settled.

- **Edge cases:** all 13 from section 8 are in the answer key with confirmed values, plus a $50,000.40 sale and the all-at-once schedule with the default exercise (an input error).
- **Milestone 2 blockers settled** (CLAUDE.md 7.11, open questions 5–8):
  - The sale follows the exercise by default (`plan.sale.allExercised`).
  - Banner buttons that don't change state are `open` actions or dismissals (`ui.dismissed`).
  - Reset returns to the default example.
  - The wage-base, Additional Medicare and over-$1M settings are admin-owned.
  - Version 1 of the state shape is fixed at the first deploy. `defaults.js` and the engine pick up the two new fields in milestone 2.
- **Conventions settled** (CLAUDE.md section 7):
  - Years to vest = days ÷ 365 everywhere (7.6.2). The wireframe's IFRS 2 figure of $9,461 is listed in 7.9.
  - A weekend or holiday transaction counts the next business day as day 1 (7.2.6).
  - Form 144 compares the unrounded sale value (7.2.11).
  - Accounting stays visible for a grant year with no year file (7.2.13).

- **Vesting** (`engine/vesting.js`): cumulative floor, the cliff, monthly, quarterly or yearly periods, and all at once. A typed cliff percent and "round each" rounding are Not modeled (open questions 23 and 24).
- **Fair value** (`engine/valuation.js`): Black-Scholes and the simplified expected term (6.08 years, $4.55, $18,200).
- **Tax** (`engine/tax.js`, `engine/reference.js`):
  - Withholding, FICA and extra tax at filing.
  - Gains, NIIT, the flat state line, net and cash needed.
  - Form due dates.
  - Years after 2026 are labeled "projected from 2026".
- **Accounting** (`engine/accounting.js`):
  - Straight-line by day with the ASC 718-10-35-8 floor, and graded.
  - Fiscal quarters with running-balance rounding, and deferred tax.
  - Exercise entries and the excess tax benefit.
  - The forfeiture reversal, the expiry write-off, and expense stopping at a change in control.
- **What-if** (`engine/whatIf.js`): termination, change in control (assumed), single and double trigger, exercise windows capped at expiration, and the Rule 144 lookback.
- **Filings** (`engine/filings.js`, `rules/filingRules.js`):
  - Form 4 codes A, M, S and D. A same-day sale reports M and S on one form.
  - Form 144 thresholds, quarterly blackouts and 10b5-1 cooling-off.
  - Blackouts carry on after leaving if one is already in progress.
- **Pipeline** (`engine/compute.js`):
  - Validation: field limits first, then the plan against the schedule.
  - Locks: IFRS 2 forces graded attribution and an estimate.
  - Conflict rules: `saleInBlackout`, `coolingOff`, `discountedOption`, `exerciseAfterWindow`, `unexercisedWillLapse`, and `withholdingGap` as a notice.
  - Invariants raise `modelError`.
  - Results are plain data, and the view never changes them (tested).
- **Tests:** the answer key now runs through `compute()`. `tests/invariants.test.js` covers every scenario. It checks that there are no model errors, that every finding has a cite and a content key, that the view doesn't change any number, and that each fix clears its finding.

### Differences from the brief to review

- **Two new files** beyond the CLAUDE.md section 5 list:
  - `engine/validation.js` (stage 2).
  - `state/changes.js` (`applyChanges` for dotted paths, which fixes, the draft and the answer key all use).
- **Not modeled until decided** (shown with no numbers):
  - Sell-to-cover and net exercise.
  - Straight-line with an estimated forfeiture rate.
  - Cash-out and cancel deals.
  - Other event types.
  - The "aggregate" withholding method.
  - Spreads that cross $1M or $200,000.
- **No fix yet:** `exerciseAfterWindow` and `unexercisedWillLapse` have no fix, because the fix date is open question 19.
- **Missing content keys:** some Not-modeled ids have no content.json entry yet: `straightLineEstimate`, `sellToCover`, `netExercise`, `eventNotBuilt`, `cicTreatment`, `sameDaySaleDate`, `crossesOver1M`, `crossesAdditionalMedicare`, `aggregateWithholding`, `windowExtension`, `cliffPercent` and `roundEachSettleLast`. None of them appears in an answer-key scenario. Their wording is for milestone 2 onward.
- **Provisional 10-Q and 10-K dates:** cooling-off uses the 7.10 proposal (40 and 60 days), marked provisional in `rules/filingRules.js`.

## Milestone 0: setup (Dec 4, 2026)

- Vite, React, Vitest, date-fns and d3-scale. `npm test` runs Vitest; `npm run build` builds to `dist/`.
- GitHub Actions: tests and a build run on every push and pull request. Only a passing push to `main` deploys to GitHub Pages.
- `src/rules/years/us-2026.js`: the 2026 rates, thresholds and form deadlines, each with a source. Alex should check the citations.
- `src/rules/holidays.js`: US federal holidays generated by rule for any year. Saturday holidays are observed Friday, Sunday holidays Monday. There's room for one-off closures.
- `src/lib/dates.js`: calendar-day and business-day helpers for `'YYYY-MM-DD'` dates.
- `tests/fixtures/answer-key.json`: every row of CLAUDE.md section 8, plus the 2,083-share example from 7.4.5. The section 8 edge cases are listed without expected values. Figures are pending tests until the engine exists.
- `tests/content.test.js`: checks that every `{placeholder}` in content.json is registered.
- CLAUDE.md: settled the tax-year carry-forward (7.2.13), the excess-only thresholds (7.4.3), extra tax at filing (7.4.5) and the expense day count (7.6.3). The remaining questions moved to `docs/open-questions.md`.
