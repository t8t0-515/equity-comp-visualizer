# Equity Comp Visualizer

A browser tool that puts one nonqualified stock option (NSO) grant on one timeline and shows what it means for tax, SEC filings and accounting, from the participant's side and the company's.

**Live:** https://t8t0-515.github.io/equity-comp-visualizer/

> A teaching tool, not tax or legal advice. Real outcomes depend on the plan documents and each person's facts.

## What it does

- **One grant, one timeline.** Grant, vesting, one exercise and one sale, with the dates that follow from them.
- **Two views of the same numbers.** The Participant view and the Administrator view word things differently; the numbers never change between them.
- **Four lenses,** three open at once:
  - **Tax:** the spread at exercise, withholding and FICA, extra tax at filing, the gain or loss on sale, NIIT, the W-2, 1099-NEC and 1099-B. State tax is a flat rate only.
  - **Filings:** Form 4, Rule 144 and Form 144, trading windows and blackouts, 10b5-1 cooling-off, pre-clearance, and proxy rows for a named executive officer.
  - **Accounting:** ASC 718 and IFRS 2, Black-Scholes fair value, straight-line or graded attribution, forfeitures as they occur or estimated, quarterly expense, journal entries, deferred tax and the excess tax benefit.
  - **What-if:** a termination or a change in control, with the baseline kept on screen.
- **Conflicts with one-click fixes,** such as a sale in a blackout, each with Undo.
- **A Settings editor** that edits a draft, previews the impact lens by lens, and applies it as one Undo step.
- **A wiki:** glossary links in the explanations, ten articles with their primary sources, and a sample W-2 filled from the scenario.
- **A shareable link.** The whole scenario lives in the URL. Nothing is stored on a server, and the app makes no network requests.

## Run it

Requires Node 22.

```sh
npm install
npm run dev      # dev server on http://localhost:5173
npm test         # every test: units, the answer key, invariants, content checks
npm run build    # production build in dist/
```

Every push runs the tests and the build in GitHub Actions. A passing push to `main` publishes the site to GitHub Pages.

## How it's built

- **Vite and React,** plain JavaScript, with date-fns for dates and d3-scale for the timeline. Vitest for tests. No other dependencies.
- **One state object.** Every choice the reader makes lives in one object, which is also what the link carries.
- **A pure engine.** `src/engine/` runs an eight-stage pipeline on that state: reference values, validation, locks, the baseline, what-if events, calculations, conflict checks and invariants. It never touches the DOM, the clock or randomness, so the same state always gives the same results.
- **Rules as data.** Rates, thresholds and deadlines live in `src/rules/years/us-2026.js`, and holidays in `src/rules/holidays.js`, each with its source. Filing, conflict and lock rules are lists in `src/rules/`.
- **Every word in one file.** All user-facing text is in `src/content/content.json`, in the participant's and the administrator's voice.
- **One definition per setting.** Each setting has one entry in `src/fields/registry.js`, which the side panel and the Settings editor both draw from.
- **An answer key.** `tests/fixtures/answer-key.json` holds hand-checked figures; the code is correct when it matches them.

`CLAUDE.md` is the build brief: scope, architecture and every convention the engine follows. The design documents are in `docs/`.

## Assumptions

The tool simplifies on purpose, and says so on screen where it does. The main assumptions:

- **One NSO grant at a US public company,** one exercise and one sale.
- **Federal tax only.** Withholding at the 22% supplemental flat rate, or 37% over $1 million; Social Security and Medicare; Additional Medicare as an on/off setting. State tax is one flat rate, marked Not modeled.
- **2026 rules.** A later year reuses the 2026 file, and its figures say "projected from 2026". An earlier year is Not modeled.
- **Rounding.** Tax amounts are rounded per component to whole dollars, then added. Expense and deferred tax use running-balance rounding, so quarters add up exactly.
- **Dates** are calendar dates. Business days skip weekends and US federal holidays. Form 4 is due two business days after the trade.
- **Trading windows** close on a set day of each quarter's last month and reopen after a set day of the next. 10-Qs and 10-Ks are taken as filed 40 and 60 days after the period.
- **Affiliate status** lasts 3 months after the last day of employment, counted by calendar month (Rule 144(b)(2) says 90 days).
- **Fair value** is Black-Scholes with the SEC's simplified expected term. Expense runs by day from the grant to the last vest. IFRS 2 uses one fair value for every tranche.
- **What-if events:** exercise windows after leaving are settings (90 days, 12 months, none for cause by default). A change in control is modeled only when the options are assumed, with double-trigger acceleration.

`CLAUDE.md` section 7 lists every convention, each with a worked figure.

## Known gaps

Shown on screen as Not modeled, with no numbers:

- **Sell-to-cover and net exercise** can be picked but aren't modeled yet.
- A spread that crosses the $1 million or Additional Medicare threshold.
- A typed cliff percent, and rounding each vest with the remainder settled last.
- Cash-out and cancel in a change in control, and the acquirer's cost for assumed options.
- Form 4s within six months after leaving (Rule 16a-2(b)).
- Self-employment tax for a director or consultant.

Open questions are tracked in `docs/open-questions.md`.

## Sources

Every rule in the engine carries a citation, shown in Details. The main ones:

- **Tax:** IRC §§83, 1, 1222, 1411, 3101, 3102, 3111, 6041, 6045, 6051 and 7503; Treas. Reg. §§1.83-7 and 31.3402(g)-1; IRS Publications 15, 15-B and 525; the 2026 Form W-2 and its instructions; the Form 1099-MISC and 1099-NEC instructions.
- **Securities:** Exchange Act §16; Rules 16a-1, 16a-2, 16a-3, 16b-3, 16b-6, 10b5-1 and 144; Regulation S-K Items 402 and 408; Regulation BTR.
- **Accounting:** ASC 718 (including 718-10-35-3, 35-8 and 718-20-35-3), ASC 718-740, ASC 805-30-30-9 to 30-13, SEC SAB Topic 14.D.2, IFRS 2 and IAS 12.
- **Holidays:** 5 U.S.C. §6103 and Executive Order 11582.

The wiki's articles link each source to its official page (eCFR, IRS). ASC 718 and IFRS 2 aren't free to read, so they're cited by paragraph.

## Status

Milestones 0 to 9 are built: the engine, the interface, all four lenses, the Settings editor, the design pass and the wiki. Still to come for the wiki: the Form 4 transaction codes and sample Form 4 and Form 144. `CHANGELOG.md` records each milestone. The case study is in [`docs/case-study.md`](docs/case-study.md).
