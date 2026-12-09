# Changelog

## Milestone 2: interface (in progress, Dec 9, 2026)

The screen from Participant vs Admin screen 2, without the lens bands. Changing a Scenario field moves the timeline, and a copied link restores the scenario in a new tab. `npm test`: 622 passed.

- **State** (`state/`):
  - One store with Undo. Each change to the scenario is one step, and one visit to a field is one step however many keys are typed.
  - Reset keeps the view. URL sync writes `#s=` 400 ms after the last change.
  - A link with an unknown version, or one that can't be read, opens the default example with a notice.
- **Words** (`lib/format.js`, `lib/text.js`): `t()` and `tf()` pick the voice and the plural and fill placeholders. They throw in development when a key or placeholder is missing.
- **Field registry** (`fields/registry.js`, `fields/groups.js`, `fields/controls.js`): the 24 Scenario settings, each with its group, control, limits, owner and lens tags. Lens tags are checked against the sheet 11 dependency matrix.
- **Header** (sheet 17): the vehicle tabs, with a tooltip on each later vehicle, the view switch, Share and Reset. "Changed since the shared link" shows once a linked scenario is edited. At narrower widths the tabs fold into a select, so the header never wraps.
- **Grant strip** (sheet 19): the scenario in one line, outlining what differs from the default example. Administrators also see the accounting basis pill. While an input needs a fix, the strip keeps the last valid scenario and shows a red pill that leads to the field.
- **Lens bar** (sheet 20): four toggles, a ring on the lens in focus, the three-band limit with its tooltip, and the band count.
- **Settings panel** (sheet 18):
  - The Scenario tab is drawn from the registry. Errors show under the field, with their one-click fix. Admin-owned fields are read-only for participants.
  - A hint whose number comes from a field that needs a fix is hidden until it's fixed (open question 42).
  - The Lens settings tab names the lens in focus.
- **Timeline** (sheet 22): the date axis, the events row and the vesting row. Events are filled dots and milestones hollow. The vesting row is described in words for screen readers, in every shape. A schedule that isn't modeled names what's left out (open questions 45 and 46).
- **Details** (sheet 24A): the empty state.
- **The sale follows the exercise** (CLAUDE.md 7.11.1), on branch `milestone-2/sale-follows-exercise`, waiting for Alex's OK:
  - `plan.sale.allExercised`, on by default. Stage 4 derives the shares sold and never stores them.
  - The `tooManySold` and whole-number checks on shares sold apply only while it's off. A same-day sale forces it on.
  - The Scenario tab shows "Sell all exercised shares", and shows "Shares sold" only while it's off. The switch's words are new: no sheet has them.
  - The answer-key scenarios `sale50001` and `sale50000_40` gain `"plan.sale.allExercised": false` in their inputs. No expected value changed.
- **Same-day sale** (open questions 33 and 39): stage 4 sells every share held on the exercise date at the FMV at exercise. The sale date and price leave the Scenario tab, as on sheet 19C, and the `sameDaySaleDate` Not-modeled finding is gone.
- **Engine fix:** with no exercise planned, stage 2 no longer checks the hidden sale. It used to report `tooManySold` and dim the screen (CLAUDE.md 7.11.1, new bullet).
- **Tests:**
  - Pure tests for the strip phrases, lens bar, field words and timeline model.
  - Render tests (`react-dom/server`, no new dependency) for each part in both views, and for the whole screen opened from a link.

### Differences from the wireframes

- **Prices in the strip** show cents ($25.00, $32.00), per CLAUDE.md 7.1.2. Sheet 19 shows $25 and $32 (open question 44, settled: cents stay).
- **The holder phrase** is outlined as a whole. Sheets 19B and 19E outline only the holder part. The split comes in the design pass (open question 40).
- **The settings panel** opens on the Scenario tab. The wireframes open on Lens settings, whose fields arrive with each lens. It switches in milestone 3 (open question 36).
- **The focus in the band count** is named whenever two or more bands are open. Sheets 20C and 20E leave it out (open question 37).
- **Not built until their milestone:**
  - The conflict banner, red counts and red markers (milestone 4). The default blackout conflict is computed but not shown yet.
  - The "changed" dot on closed lenses.
  - The What-if pill.
  - Details' three suggestions (from milestone 3, once there are topics to open).
- **"Sell all exercised shares"** isn't in the wireframes, which were drawn before CLAUDE.md 7.11.1. Settings editor group 3 shows "Shares sold" as a plain field.
- **The term and FMV at grant** have words in the strip when they're worth saying: "7-yr term", or "FMV $12.00 at grant" when it differs from the exercise price. Sheet 19A has none (open question 38).
- **Layout left to the design pass** (milestone 8):
  - Fields sit one per row. Sheet 18F pairs FMV at exercise with Method.
  - Timeline labels that would collide move to a second line.
- **Where the tabs fold** (CLAUDE.md 7.8.10): below 1,160px, not at about 1,100px, because with Reset showing the full header needs about 1,130px. While "Changed since the shared link" shows, they fold below 1,360px; sheet 17E shows that state only at full width.
- **Not in the wireframes:**
  - Under the first field with an error, the panel repeats `scenarioTab.lastValidNote`.
  - Ctrl+Z undoes the last change outside a text field (open question 41).

### Settled with Alex, Dec 9, 2026

- The sale follows the exercise (`plan.sale.allExercised`), merged into this branch.
- The CLAUDE.md additions: 7.11.1 (no exercise means no sale; a same-day sale sells on the exercise date at the FMV at exercise), 7.11.5 (Undo steps and typing) and 7.8.10 (where the header folds).
- Open questions 33 to 48 as recommended, except 41 (where Undo lives), which stays open. Built now: 38, 39, 42, 45 and 46. Recorded for later milestones: 36 (milestone 3), 40 and 43 (milestone 8).
- CLAUDE.md section 5 lists every file the build added (question 34).

### Provisional choices to review

- **The axis** runs from the grant's month (or an earlier vesting start) to six months past the last dated item, by month. The expiration sits at the right end with an arrow when it falls later. With the defaults that's Jan 2026 – Jun 2030, as on screen 2.
- **"Changed since the shared link"** counts changes Undo tracks, not the view, lenses or focus.

### Still to do in milestone 2

- A screen-reader pass with NVDA or VoiceOver. Keyboard order and accessible names were checked in the browser, and the screen was checked at 1,100, 1,159, 1,160, 1,280, 1,360 and 1,440px.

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
