# Equity Comp Visualizer

A browser tool that puts one nonqualified stock option (NSO) grant on one timeline and shows what it means for tax, SEC filings and accounting, from the participant's side and the company's.

**Live site:** https://t8t0-515.github.io/equity-comp-visualizer/

> A teaching tool, not tax or legal advice. Real outcomes depend on the plan documents and each person's facts.

It's for Certified Equity Professional (CEP) candidates, stock plan administrators and participants who want to see how one decision, such as the exercise date, moves the numbers in every discipline at once.

## What it does

- **One grant, one timeline.** Grant, vesting, exercise, sale and expiration sit on one spine. Four lenses open bands above and below it: **Tax**, **Filings**, **Accounting** and **What-if**, up to three at once.
- **Two views, one set of numbers.** The Participant view speaks to the holder ("what you owe, and when"). The Administrator view speaks to the company ("what to withhold, deposit and report"). Switching views never changes a number.
- **Conflicts with one-click fixes.** A sale in a blackout, an exercise after the post-termination window, a discounted option under Section 409A: each shows as a banner with a fix that changes the scenario, and Undo.
- **Every result names its rule.** Click any chip, bar or marker and Details shows the math and the citation.
- **A built-in wiki.** Terms in Details link to glossary entries. Ten core terms have full articles, each with a section on what the tool simplifies and links to primary sources, and sample Form 4, Form 144 and W-2 forms fill in with the scenario's own numbers.
- **A Settings editor** holds every setting in eight groups, previews the impact of a change by lens before you apply it, and applies all changes as one Undo step.
- **The scenario lives in the link.** Share copies a URL that opens the same screen for anyone. Nothing is stored on a server.

## Scope of version 1

| Built | Next (shown dimmed, "Next") | Later (disabled tabs) | Never |
|---|---|---|---|
| One NSO grant at a US public company, any vesting schedule | Death, disability, leave, stock split, repricing, divorce transfer and gift events | ISO, RSU, RSA, SAR and ESPP | Tax or legal advice |
| One exercise (cash or same-day sale) and one sale | A lattice model beside Black-Scholes | Private companies | Accounts, logins or a server |
| Federal tax; state tax as a flat rate | | | Real account data |
| Form 4, Rule 144 and Form 144, trading windows, 10b5-1 plans, pre-clearance, proxy rows | | | Filing anything with the SEC or IRS |
| ASC 718 and IFRS 2, Black-Scholes, straight-line or graded, forfeitures as they occur or estimated, journal entries | | | Analytics |
| Termination and change in control | | | |
| A glossary, ten articles and sample Form 4, Form 144 and W-2 forms | | | |

Sell-to-cover and net exercise can be picked, but show as Not modeled until their rules are settled.

## Assumptions

These are the judgment calls the engine makes. The full list, with examples, is section 7 of [`CLAUDE.md`](CLAUDE.md).

### Money and rounding

- Calculations run in full precision and round half up only at set points.
- Per-share prices and fair value are to the cent. Tax amounts round each part to whole dollars, so a shown total always equals the sum of its shown parts.
- Expense and deferred tax use running-balance rounding: the cumulative balance is rounded and each period posts the difference. Quarters add up exactly to options × fair value.

### Dates

- Dates are calendar dates with no time zone.
- "N days after" counts calendar days; "N months after" keeps the day of the month and clamps at month end. Windows include their last day.
- Business days skip weekends and US federal holidays, observed on the nearest weekday.
- Form 4 is due 2 business days after the transaction. W-2 and 1099-NEC are furnished by Jan 31 and 1099-B by Feb 15 of the next year, moved to the next business day when needed.
- Trading windows close on a set day of each fiscal quarter's last month and reopen after a set day of the next month (Mar 15 – Apr 25 by default).
- 10-Q and 10-K filing dates are taken as 40 and 60 days after the period, the large accelerated filer deadlines. They set the 10b5-1 cooling-off period and the Item 402(x) check.
- Long-term holding starts the day after exercise and means a sale after the one-year anniversary.
- Rates and thresholds come from a year file. A later year with no file uses the latest one, labeled "projected from 2026"; an earlier year is Not modeled.

### Vesting

- Vests fall on the vesting start's day of the month and round by cumulative floor; the last vest brings the total to the grant.
- A termination keeps vests dated on or before the last day. A double-trigger change in control accelerates every unvested option on a termination without cause within the window.

### Tax

- The spread is wages for an employee, and 1099-NEC income with no withholding or FICA for a director or consultant.
- Federal withholding uses the flat supplemental rate (22%), or 37% above $1M when that setting is on. Social Security is 6.2% when under the wage base, Medicare 1.45%, and Additional Medicare 0.9% when that setting is on.
- On/off threshold settings mean the year's wages had already passed the threshold before the exercise. A spread that itself crosses one is Not modeled.
- Participant estimates use a chosen bracket and long-term rate, plus NIIT when on. State tax is one flat rate on the spread and any gain, marked Not modeled.
- Cost basis is exercise cost plus spread; the 1099-B basis is shown for comparison.

### Filings

- Form 4 codes: A (grant), M (exercise), S (sale), F (shares withheld), D (merger). A same-day sale reports M and S on one Form 4.
- Form 144 is needed when sales in the 3 months ending on the sale date exceed 5,000 shares or $50,000 (exactly $50,000 does not).
- An affiliate stays one for 3 months after the last day. Blackouts and pre-clearance stop when insider status ends, after any blackout already in progress.
- Proxies are dated 120 days after the fiscal year end, with one row per proxy from the grant through the exercise.

### Accounting

- Black-Scholes with the simplified expected term (SAB Topic 14.D.2), rounded to 2 decimals. Fair value is rounded to the cent. Years to vest are calendar days ÷ 365.
- Expense runs by day from the grant date to the last vest date. Straight-line never recognizes less than the grant-date value of options vested (ASC 718-10-35-8).
- IFRS 2 locks graded attribution and an estimated forfeiture rate, with one fair value for every tranche.
- The excess tax benefit or shortfall at exercise goes to income tax expense under US GAAP and to equity under IFRS (IAS 12).
- An assumed award's acquirer-side cost (ASC 805) is Not modeled. Cash-out and cancel treatments are Not modeled.

### Known differences from the wireframes

Three figures differ by $1 from the wireframes because of running-balance rounding and the 365-day year: Q2 2027 straight-line expense is $1,133 (not $1,134), the deferred tax reversal on termination is $40 (not $41), and IFRS 2 expense for 2026 with a 5% estimate is $9,460 (not $9,461). See section 7.9 of `CLAUDE.md`.

## Sources

Every chip, banner and Details topic carries a `cite`. The authorities behind them:

- **Tax:** Internal Revenue Code §§1, 83, 162(m), 280G, 409A, 1222, 1411, 3101, 3102, 3111, 6041, 6045, 6051 and 7503; Treas. Reg. §31.3402(g)-1; IRS Publication 15.
- **Filings:** Exchange Act §16(a) and Rules 16a-2 and 16a-3; Rule 144 and Form 144; Rule 10b5-1(c); Regulation S-K Item 402; the Form 10-Q and 10-K general instructions.
- **Accounting:** ASC 718 (including 718-740), ASC 805-30-30, SEC Staff Accounting Bulletin Topic 14, IFRS 2 and IAS 12.
- **Dates:** US federal holidays under 5 U.S.C. §6103(a). Trading windows and pre-clearance follow a typical insider trading policy, set in Filings.

Rates and thresholds live in [`src/rules/years/us-2026.js`](src/rules/years/us-2026.js), each with its source. The design documents are in [`docs/`](docs/):

| Document | What it holds |
|---|---|
| `Equity-Comp-Visualizer-Rules-Settings-Conflicts.pdf` | The 8-stage pipeline, rule families, conflict catalog and severity levels |
| `Equity-Comp-Visualizer-How-Its-Built.pdf` | Architecture, tools and file structure |
| `NSO-Wireframes-How-It-Works.pdf` | 24 sheets: every screen, state and rule |
| `NSO-Wireframes-Participant-vs-Admin.pdf` | 8 screens comparing the two views |
| `Equity-Comp-Visualizer-Walkthrough.pdf` | 21 pages following one grant through each lens |
| `Settings-Editor-Design-and-Fit.pdf`, `NSO-Wireframes-Settings-Editor.pdf`, `NSO-Wireframes-Settings-Editor-Groups.pdf` | The Settings editor |
| `open-questions.md` | Decisions still open, each with what it blocks |

## How it's built

- **Stack:** Vite, React, date-fns and d3-scale, tested with Vitest. No other runtime dependencies and no network requests.
- **One state object.** Every choice the reader makes lives in `state`; nothing calculated is stored there.
- **A pure engine.** `src/engine/` runs an 8-stage pipeline on every change: reference values, validation, locks, the baseline, what-if events, calculations, conflict checks and invariants. It never touches React, the DOM, the clock or randomness, so the same state always gives the same results.
- **Rules as data.** Rates, thresholds and holidays are in `src/rules/`; filings, conflicts and locks are rule lists. Adding a check means adding an entry.
- **One definition per setting.** `src/fields/registry.js` defines each setting once. The side panel, the Scenario tab and the Settings editor all read it.
- **Every word in one file.** All user-facing text is in `src/content/content.json`.

### Share links

The state is stored in the URL as `#s=` plus base64url-encoded JSON. Version 1 of that format was fixed at the first deploy. Any change to the state's shape bumps `STATE_VERSION` and adds a step to `src/state/migrations.js`; `tests/fixtures/share-links-v1.json` holds version 1 links that must keep opening. A link from an unknown version opens the default example with a notice.

## Running it

Requires Node 22.

```sh
npm ci
npm run dev      # dev server at http://localhost:5173
npm test         # unit tests, answer key, invariants and the content check
npm run build    # static site in dist/
```

Every push runs the tests and the build in GitHub Actions. A passing push to `main` publishes `dist/` to GitHub Pages.

### Tests

- `tests/fixtures/answer-key.json` holds figures worked out by hand: the default grant and its variations. Code is correct when it matches.
- `tests/invariants.test.js` runs every answer-key scenario through checks such as "vested + accelerated + forfeited = granted" and "no due date falls on a holiday".
- `tests/content.test.js` checks every content key and placeholder the code uses.
- `tests/components/` renders the screen without a browser and lays out every scenario at three widths to check that no label collides.

## Browsers and accessibility

Current Chrome, Edge, Safari and Firefox, desktop first at 1,100px wide and up. Everything is reachable by keyboard with a visible focus ring, color never carries meaning alone, and text meets WCAG AA contrast.
