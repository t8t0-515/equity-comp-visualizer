# Equity Comp Visualizer: build brief

Read this file at the start of every coding session. It is the contract for how the tool is built. When this brief, the design documents and your own judgment disagree, this brief wins. When it says nothing, stop and ask instead of guessing.

Last updated Dec 10, 2026. Owner: Alex.

---

## 1. What we're building

A browser tool that puts one nonqualified stock option (NSO) grant on one timeline and shows what it means for tax, SEC filings and accounting. It shows the participant's side and the company's side, through four lenses: Tax, Filings, Accounting and What-if.

- **Who it's for:** CEP candidates, stock plan administrators and participants. It's also Alex's portfolio piece, so correctness and clarity matter more than features.
- **What it is not:** advice. It teaches the rules; it never advises on a person's own situation.

### Sources of truth, in order

1. **This brief:** scope, stack, conventions and working rules.
2. **`docs/Equity-Comp-Visualizer-Rules-Settings-Conflicts.pdf`:** the 8-stage pipeline, rule families, the conflict catalog and severity levels.
3. **`docs/Equity-Comp-Visualizer-How-Its-Built.pdf`:** architecture, tools and file structure.
4. **`docs/NSO-Wireframes-How-It-Works.pdf`** (24 sheets), **`docs/NSO-Wireframes-Participant-vs-Admin.pdf`** (8 screens) and **`docs/Equity-Comp-Visualizer-Walkthrough.pdf`** (21 pages): what each screen shows, and when.
   - For the Settings editor: **`docs/Settings-Editor-Design-and-Fit.pdf`** (the design), **`docs/NSO-Wireframes-Settings-Editor.pdf`** (7 screens of how it behaves) and **`docs/NSO-Wireframes-Settings-Editor-Groups.pdf`** (one screen per group, every field).
5. **`src/content/content.json`:** every user-facing word.
6. **`tests/fixtures/answer-key.json`** (to be built; seeded by section 8 below): expected outputs. Code is correct when it matches the answer key.

If two sources disagree on a figure, the conventions in section 7 decide. Section 7.9 lists the known cases.

---

## 2. Scope of version 1

**Build:**

- One NSO grant at a US public company, with any vesting schedule.
- One exercise and one sale. Methods: cash, sell-to-cover, same-day sale, net exercise.
- Two views, Participant and Administrator, with the same numbers in both.
- Four lenses, at most three open at once.
- Federal tax: withholding, FICA, the deduction, gains and NIIT. State tax is a flat rate only.
- Filings: Form 4, Rule 144 and Form 144, trading windows, 10b5-1 plans, pre-clearance, and proxy rows for a named executive officer.
- Accounting: ASC 718 and IFRS 2, Black-Scholes, straight-line or graded attribution, forfeitures as they occur or estimated, journal entries, and the excess tax benefit.
- What-if events: termination and change in control.
- Conflict banners with one-click fixes, Undo, a shareable link, and Reset.
- A Settings editor: one dialog that holds every setting in eight groups, opened from the grant strip. It edits a draft, previews the impact, and applies all changes as one Undo step (section 4).
- A wiki (7.12): glossary terms in Details text open their entries, ten terms to start have full articles, and Form 4, Form 144 and the W-2 have sample exhibits filled from the scenario.

**Show but don't build:**

- **Next** items appear dimmed with a "Next" label. These are seven more events (death, disability, leave, stock split, repricing, divorce transfer, gift) and the lattice model.
- **Later** items appear as disabled tabs with a "Coming later" tooltip. These are the ISO, RSU, RSA, SAR and ESPP vehicles, and private companies.

**Never build:** accounts or logins, a server, real account data, filing with the SEC or IRS, or analytics.

---

## 3. Stack and constraints

| Tool | Use |
|---|---|
| Vite | Dev server and build |
| React | UI, one component folder per wireframe section |
| JavaScript now, TypeScript later | Engine first, typed once it settles |
| date-fns | Date math |
| d3-scale | Dates to pixel positions on the timeline |
| Vitest | Tests |
| GitHub Actions and GitHub Pages | Test, build and publish on every push |

**Constraints:**

- No other dependency without asking first.
- No network requests at runtime. Links out to official sources are allowed: the reader's click opens a new tab, and the app fetches nothing (7.12.5).
- Scenario state lives in the URL only, not in cookies or localStorage. localStorage is allowed only for UI conveniences, such as a dismissed tip.
- Desktop first, at 1,100px wide and up. At about 1,100px the vehicle tabs fold into a select, and the Settings editor goes full screen. The phone layout comes later.
- Current Chrome, Edge, Safari and Firefox.
- Accessibility:
  - Everything is reachable by keyboard, with visible focus.
  - Color never carries meaning alone: every lens color is paired with its name.
  - Chips and markers have accessible names.
  - Text meets WCAG AA contrast.

---

## 4. Architecture

These six rules hold everything together.

1. **One state object.** Every choice the reader makes lives in `state`, and nothing calculated is stored there. Components never keep their own copy of a value.
2. **A pure engine.** `engine/` and `rules/` are plain functions: state and rules go in, results come out.
   - They never import React, touch the DOM, read the clock (`Date.now()`, `new Date()` without arguments) or use randomness.
   - The same state always gives the same results.
3. **Rules as data.**
   - Rates, thresholds and holidays live in `rules/years/us-YYYY.js` and `rules/holidays.js`, each with its source.
   - Trigger logic lives in rule lists: `filingRules`, `conflictRules`, `lockRules`.
   - Adding a form or a check means adding one entry, not new engine code.
4. **Render everything.** Every change updates state, reruns the whole pipeline and redraws. Nothing on screen is patched by hand.
5. **Imports run one way.** Components → fields → engine → rules. Rules import nothing.
6. **One definition per setting.** Every setting the reader can change has exactly one entry in `src/fields/registry.js`. The side panel, the Scenario tab and the Settings editor all draw their fields from it, so a label, limit, lock or check can't differ between them.

### The pipeline (`engine/compute.js`)

Each stage reads only what earlier stages produced.

| # | Stage | Produces |
|---|---|---|
| 1 | Reference values | Year files for every event date, or "not modeled" |
| 2 | Validation | Input errors: too many shares exercised, dates outside the grant's life, a sale before the exercise |
| 3 | Locks | Forced settings with reasons, such as IFRS 2 forcing graded attribution and an estimate |
| 4 | Baseline | Vesting schedule, exercise, sale |
| 5 | What-if events | Applied in date order. On the same date, a change in control comes before a termination |
| 6 | Calculations and triggers | Tax, filings, expense, journal entries, timeline items with due dates |
| 7 | Conflict checks | Conflicts, warnings and notices, each with a fix |
| 8 | Invariants | Model errors when the engine disagrees with itself |

### Every finding has one shape

```js
{
  id: 'saleInBlackout',               // the key in content.json → banner.messages
  level: 'conflict',                  // inputError | modelError | notModeled | conflict | warning | notice | locked
  items: ['sale'],                    // timeline items to mark
  values: { saleDate: '2029-04-10' }, // fills the message placeholders
  cite: 'Company insider trading policy',
  fix: { label: 'moveSale', change: { 'plan.sale.date': '2029-04-26' } },
}
```

- Words come from `content.json` by the finding's level and `id`:
  - Conflicts and warnings: `banner.messages.{id}`.
  - Notices: `details.topics.{id}`.
  - Input errors: `scenarioTab.errors.{id}`.
- A fix is always a change to state, never to a result. Applying it reruns all eight stages.
- A banner button that doesn't change state isn't a fix. It's either `{ kind: 'open', … }`, which opens the Settings editor at a field, or a dismissal, which writes to `ui.dismissed` (7.11.2).
- Undo restores the previous state exactly.
- `inputError`, `modelError` and `notModeled` never show a number for the affected item or lens. A wrong number does more harm than a missing one.

### Editing: the field registry and the draft

**The registry (`src/fields/registry.js`).** One entry per setting:

```js
{
  path: 'plan.exercise.shares',     // where it lives in state
  group: 'plan',                    // grant | vest | plan | holder | tax | fil | acct | wi
  control: 'number',                // number | money | percent | date | select | segment | toggle
  options: null,                    // for select and segment: values whose labels come from content.json
  limits: { min: 1, max: 'vestedOnExerciseDate' },  // a number, or the name of an engine helper
  default: 2000,                    // read from state/defaults.js, never typed twice
  owner: 'both',                    // both | admin; admin-owned fields are read-only in the Participant view
  lenses: ['timeline', 'tax', 'filings', 'accounting'],  // from the dependency matrix, How It Works sheet 11
  lock: null,                       // the lockRules id that can force it, if any
  more: false,                      // true = folded under "More" (vesting start, rounding, window days)
  key: 'fields.sharesExercised',    // label, hint and errors in content.json
}
```

- Fixed values (the Form 4 deadline, the Form 144 thresholds, the year's rates, the Rule 144 lookback) have entries with `control: 'fixed'`. They show as locked rows and are never written to state.
- A derived value shown beside its inputs (expiration, fair value) has `control: 'derived'` and reads from the results.
- Both kinds have a path under `fixed.` or `derived.`, which is never in state, and a `read(state, results)` that gives the values their words name: fixed ones from the year file, derived ones from the results. Their source line ("Fixed · Rule 144(h)", "Calculated") is in `content.json` with their label.
- `panel` names the views whose side panel shows a field. `panel: 'none'` marks a row only the Settings editor shows: the vehicle, and fixed and derived rows unless they say otherwise.
- An exercise window has `control: 'duration'`: its value keeps its unit, `{ days: 90 }` or `{ months: 12 }`, as the plan states it. The field reads the number, and the unit stays.
- **Event fields.** Events live in an array that starts empty, so their fields aren't registry entries. `eventFields` in `registry.js` holds a template per event type (date, reason, closing date, deal price, treatment), and `eventEntry(template, i)` makes the entry for event *i*, with the path `events.{i}.{name}`. Every editing surface draws event fields from these, and they take the Events row's lens tags (every lens, sheet 11).
- Validation and limits live in the engine (pipeline stage 2), not in the registry. The registry only names which check applies.

**The editor works on a draft.**

- Opening the editor copies `state` into a draft. The draft is the one copy of state a component may hold, and only while the editor is open. It's never written to the URL.
- Every edit reruns `compute(draft)`, about 150 ms after typing stops, and compares the result with the current results. The impact preview lists only values, dates and findings that differ, grouped by lens.
- Input errors in the draft mark their field and group and block Apply. Conflicts, warnings and notices don't block Apply.
- Apply replaces `state` with the draft in one change: one pipeline pass, one Undo step. Applying a draft must give the same results as making the same changes one at a time.
- Cancel and Escape discard the draft, asking first if anything changed.
- Locks are applied by the pipeline (stage 3), not saved into the draft. Switching IFRS 2 off brings back the reader's own attribution and forfeiture choices.
- The editor follows the view: in the Participant view, `owner: 'admin'` fields are read-only, and their group offers "Edit as Administrator", which switches `ui.view` and keeps the draft.
- Which group is open, the search text and "Show only changed" are component state. They're not saved in the URL.

**Words.** Two new sections in `content.json`, added in milestone 2 and grown with each lens: `fields` (each setting's label, hint, options and error messages, read by every editing surface) and `editor` (the dialog's title, group names and summaries, buttons, search and impact phrases). Field wording moves out of `scenarioTab` and `lensSettings` into `fields` as each field joins the registry.

**Tests (`tests/fields/`).**
- Every registry entry has a content key that exists, a valid state path, and lens tags that match the dependency matrix.
- Every field round-trips through the URL.
- The side panel and the editor render the same label, limits and lock for each field.
- Applying a draft equals applying the same changes one at a time, and Undo restores the state before Apply exactly.

### View, focus and lenses never change a number

`state.ui` holds the view, the open lenses, the lens in focus, the selection and the dismissed warnings. The engine ignores `ui`. Components read it to pick wording and panels.

---

## 5. File structure

```
equity-comp-visualizer/
├── CLAUDE.md                  this brief
├── docs/                      the PDFs listed in section 1
├── index.html
├── package.json · vite.config.js · README.md
├── .github/workflows/deploy.yml
├── .claude/launch.json        the dev server for the preview (section 11)
├── tools/                     pdfpage.cjs, a dev tool (section 11)
├── src/
│   ├── main.jsx · App.jsx
│   ├── state/       defaults.js · useAppState.js · urlSync.js · migrations.js · changes.js · ui.js · events.js
│   ├── engine/      compute.js · vesting.js · tax.js · filings.js · accounting.js
│   │                valuation.js · whatIf.js · conflicts.js · locks.js · invariants.js
│   │                validation.js · limits.js · reference.js
│   ├── rules/       years/us-2026.js … · holidays.js · filingRules.js · conflictRules.js · lockRules.js
│   ├── fields/      registry.js · groups.js · controls.js
│   ├── vehicles/    nso.js
│   ├── lib/         dates.js · money.js · format.js · text.js · layout.js
│   ├── content/     content.json
│   ├── components/  Header/ SettingsPanel/ GrantStrip/ LensBar/ ConflictBanner/
│   │                Timeline/ DetailsPanel/ panels/participant/ panels/admin/
│   │                SettingsEditor/
│   └── styles/      tokens.css · app.css
└── tests/
    ├── engine/ · rules/ · fields/ · state/ · lib/ · components/
    ├── answer-key.test.js · content.test.js · invariants.test.js
    └── fixtures/      answer-key.json · dependency-matrix.json
```

This differs from the How It's Built doc in five places:

- `content/explanations.js` is replaced by `content.json`.
- `lib/format.js` (value formatting) and `lib/text.js` (template filling) are new.
- `state/migrations.js` is new, for old share links.
- `tests/content.test.js` is new. It checks that every placeholder used is registered and every key the code reads exists.
- The build added these (open question 34):
  - `engine/validation.js` (stage 2), `engine/limits.js` (limits that depend on the scenario, such as shares held on the sale date) and `engine/reference.js` (stage 1, the year files).
  - `state/changes.js` (reading and writing state paths) and `state/ui.js` (the view, lenses, focus and selection).
  - `fields/controls.js` (how each control shows, parses and formats a value).
  - A pure helper beside a component that needs one, so its words and layout are tested without a browser: `GrantStrip/phrases.js`, `SettingsPanel/fieldText.js`, `SettingsPanel/accountingSummary.js` (the Accounting panel's summary rows and fair-value box), `Timeline/model.js`, `Timeline/taxBand.js`, `Timeline/filingsBand.js`, `Timeline/accountingBand.js` and `Timeline/whatIfBand.js` (one band model per lens), `DetailsPanel/details.js` and `DetailsPanel/accountingValues.js` (the Accounting topics' values), `ConflictBanner/banner.js` (the banner's words, buttons and the lens conflict counts), and the panel models `panels/participant/tax.js`, `panels/admin/tax.js`, `panels/participant/filings.js`, `panels/admin/filings.js`, `panels/participant/accounting.js`, `panels/admin/accounting.js`, `panels/participant/whatIf.js` and `panels/admin/whatIf.js`.
  - `panels/panel.js` (what every bottom panel shares), `panels/filingsCalendar.js` (the dated lines both Filings panels share) and `panels/BottomPanel.jsx`, which draws whichever panel the lens in focus has. The panel folders hold models, not components.
  - `tests/fixtures/dependency-matrix.json`, How It Works sheet 11 as data, which the registry's lens tags are checked against.
  - `state/events.js` (adding and removing what-if events, and a new event's starting values), with `SettingsPanel/eventCards.js` (the event cards' words) and `SettingsPanel/EventCards.jsx` (the cards and the Add event menu).
  - The Settings editor's pure models beside its components: `SettingsEditor/draft.js` (the draft, its changes and the change counts), `SettingsEditor/impact.js` (the impact preview, the notes under fields and the note after Apply) and `SettingsEditor/editorModel.js` (the groups, their rows, read-only blocks, search and "Show only changed"). `SettingsEditor/SettingsEditor.jsx` is the dialog, and `SettingsEditor/AppliedNote.jsx` the note after Apply. `tests/fields/editor.test.jsx` holds section 4's editor tests.
  - `Timeline/measure.js` (text widths for the timeline's layout, measured with a canvas), with the pure placement in `lib/layout.js`.
  - `tools/pdfpage.cjs`, which extracts a wireframe page as an image (section 11). Nothing in `src/` or `tests/` imports it.
  - The wiki's articles (7.12.4): `Wiki/article.js` (each article's parts and its "In this scenario" paragraphs from the results) and `Wiki/ArticleDialog.jsx`, tested in `tests/components/wikiArticles.test.jsx`.
  - The wiki's form exhibits (7.12.6): `Wiki/exhibits.js` (each exhibit's boxes, values and words from the results), `Wiki/values.js` (the exercise values articles and exhibits share) and `Wiki/W2Exhibit.jsx`, tested in `tests/components/wikiExhibits.test.jsx`.
  - The About page (7.13): `About/about.js` (its words and the scope stages) and `About/AboutDialog.jsx`, tested in `tests/components/about.test.jsx`.
  - The wiki's glossary links (7.12): `lib/links.js` (reading `[[Term]]` markup) and `DetailsPanel/LinkedText.jsx` (drawing it as links). `tests/components/glossaryDetails.test.jsx` tests the entries, and `tests/components/readable.js` lets wording tests read Details text without its markup.

### Using content.json

- Vite imports JSON directly: `import content from '../content/content.json'`.
- `lib/text.js` exports `t(key, values)`. It looks up the key, picks the participant or admin voice, picks the plural form from `values.count`, fills `{placeholders}`, and throws in development if a placeholder is missing.
- Values reach `t()` already formatted by `lib/format.js`, using the formats named in `content._placeholders`.

---

## 6. State model

`src/state/defaults.js` holds the default example. Every number on the wireframes comes from it.

```js
export const STATE_VERSION = 1;

export const defaults = {
  version: STATE_VERSION,
  vehicle: 'nso',
  grant:   { date: '2026-01-15', options: 4000, strike: 10.00, fmvAtGrant: 10.00, termYears: 10 },  // term: 5 | 7 | 10
  vesting: { schedule: 'cliffThenPeriodic',   // cliffThenPeriodic | periodic | allAtOnce
             start: null,                     // null = grant date
             lengthMonths: 48, cliffMonths: 12, cliffPercent: null,   // null = follows the length
             frequency: 'month',              // month | quarter | year
             rounding: 'cumulativeFloor' },   // cumulativeFloor | roundEachSettleLast
  plan: {
    exercise: { enabled: true, date: '2028-03-02', shares: 2000, fmv: 25.00, method: 'cash' },  // cash | sellToCover | sameDaySale | netExercise
    sale:     { enabled: true, date: '2029-04-10', allExercised: true, shares: 2000, price: 32.00 },  // shares is used only when allExercised is off
  },
  holder:  { type: 'employee', country: 'US' },   // employee | director | consultant
  company: { type: 'public', fiscalYearEnd: '12-31' },
  settings: {
    tax: { withholdingMethod: 'flat', over1M: false, underSSWageBase: true, additionalMedicare: false,
           covered162m: true, corporateRate: 0.21,
           participant: { bracket: 0.32, ltRate: 0.15, niit: true, stateRate: null } },
    filings: { section16: true, affiliate: true, showWindows: true, windowCloseDay: 15, windowClosedThroughDay: 25,
               tenb51: { enabled: false, adoptionDate: null },
               companyFilesForm4: true, preClearance: true, proxy: true },   // proxy = holder is a named executive officer
    accounting: { standard: 'usgaap', attribution: 'straight', forfeitures: 'asOccur', forfeitureRate: 0.05,
                  model: 'blackScholes', expectedTerm: { method: 'simplified', years: null },
                  volatility: 0.40, riskFreeRate: 0.04, dividendYield: 0, plainLanguage: true },
    whatIf: { windows: { voluntaryOrWithoutCause: { days: 90 }, deathOrDisability: { months: 12 }, forCause: null },
              extendWindow: null, acceleration: { type: 'double', windowMonths: 12 }, showBaseline: true },
  },
  events: [],   // e.g. { id: 'e1', type: 'termination', date: '2027-10-01', reason: 'withoutCause' }
  ui: { view: 'participant', lenses: ['tax'], focus: 'tax', selection: null, dismissed: [] },
};
```

**Input limits** (from How It Works sheets 4 to 6):

- Options granted: 1 to 10,000,000.
- Prices: above $0.
- Vesting length: 1 to 120 months.
- Cliff: 0 to 24 months.
- Forfeiture rate: 0% to 50% a year.
- Volatility: 5% to 150%. Risk-free rate and dividend yield: 0% to 10%.
- Corporate rate: 0% to 40%.
- State income tax rate: 0% to 15%, or empty for none (open question 49).
- Acceleration window: 3 to 24 months.
- Trading window days (close day and closed-through day): whole days from 1 to 31. A day past the end of a short month means its last day (open question 53).
- Exercise windows: a whole number of days or months, 1 or more. For cause may be empty, for none. There's no upper limit, since a window never runs past the original expiration (7.7.3).
- Deal price: above $0.
- Event dates fall within the grant's life.

**One definition per setting:**

- Each setting has one registry entry (section 4). It may be edited in more than one place, the side panel and the Settings editor, but both read the same entry.
- The side panel still shows settings owned by another lens read-only, with a "Change in…" link.
- Section 16 turns Affiliate on, and Affiliate can then be turned off.
- The editor adds no fields to state. `STATE_VERSION` doesn't change for it.

**The URL:**

- The state is stored as `#s=` plus base64url-encoded JSON. `ui.selection` is left out.
- A link with an older `version` runs through `migrations.js`.
- An unknown version resets to the defaults with a notice.
- Any change to the shape of state bumps `STATE_VERSION` and adds a migration.
- Version 1 is fixed at the first deploy, not before. No share link exists until the site is published, so changes to the shape before then edit version 1 directly, with no migration. `plan.sale.allExercised` and `ui.dismissed` were added this way.

---

## 7. Conventions

These are the judgment calls. Each one is decided here so the engine, the tests and the screens agree. If a new judgment call comes up, add it to this section in the same change.

### 7.1 Money and rounding

1. Compute in full precision. Round only at the points listed here, half up.
2. **Per-share prices and fair value:** shown and stored to the cent ($4.55, $25.00).
3. **Tax amounts:** round each component to whole dollars, then add the rounded parts. A displayed total always equals the sum of its displayed parts.
   - Example: on a $24,990 spread, $5,498 + $1,549 + $362 = $7,409 withheld.
4. **Expense and deferred tax use running-balance rounding:**
   - Compute the cumulative amount by day, round the cumulative balance, and post the difference between balances.
   - So quarters always add up to exactly options × fair value, and balances return exactly to zero.
5. **Money on screen:** whole dollars with comma grouping. Per-share prices show cents.

### 7.2 Dates and calendars

1. **Store dates as calendar dates**, `'YYYY-MM-DD'` strings, with no time and no time zone.
   - Parse with date-fns `parseISO` and format with date-fns.
   - Never use `toISOString()` on a local date: it can shift the day.
2. **"N days after"** adds calendar days. Oct 1, 2027 + 90 days = Dec 30, 2027.
3. **"N months after"** uses `addMonths`, which keeps the day of the month and clamps at month end.
4. **Windows include their last day.** An exercise on the close date is allowed.
5. **Business days** skip Saturdays, Sundays and US federal holidays. Holidays on a weekend move to the observed Friday or Monday.
   - Holidays are generated by rule for any year, with a manual list for one-off closures.
6. **Form 4** is due 2 business days after the transaction.
   - Jan 15, 2026 → Jan 20, 2026, because MLK Day is Jan 19.
   - For a transaction on a weekend or holiday, the next business day is day 1. Saturday, Jan 31, 2026 → Tuesday, Feb 3, 2026.
7. **Holder tax forms:**
   - W-2 and 1099-NEC are furnished by Jan 31 of the next year.
   - 1099-B is furnished by Feb 15 of the next year.
   - A due date on a weekend or holiday moves to the next business day.
8. **Trading windows:**
   - Closed from the close day of each fiscal quarter's last month through the closed-through day of the next month, inclusive.
   - The first open day is the day after. With the defaults, the blackout is Mar 15 – Apr 25 and the first open day is Apr 26.
9. **10b5-1 cooling-off for officers and directors:**
   - The later of day 90 after adoption, or 2 business days after the 10-Q or 10-K for the fiscal quarter of adoption, capped at day 120.
   - The first permitted trade is the day after it ends. Day 1 is the day after adoption.
   - Mar 1, 2029 → cooling off through May 30, 2029, first sale May 31.
10. **Rule 144 lookback:** a holder stays an affiliate through the last day of employment plus 3 months (`addMonths`).
    - Rule 144(b)(2) says 90 days, which can end a day or two earlier: Oct 1, 2027 + 90 days is Dec 30, 2027, against Jan 1, 2028. The tool keeps 3 months (open question 56, settled Dec 10, 2026), and the Rule 144 article's "What this tool simplifies" says so.
11. **Form 144** is required when sales in the 3 months ending on the sale date are more than 5,000 shares or more than $50,000. Exactly $50,000 does not need one.
    - Compare the unrounded sale value (shares × price, to the cent) with the thresholds. Round only for display. $50,000.40 needs one.
12. **Long-term holding:**
    - The holding period starts the day after exercise.
    - Long-term means sold after the one-year anniversary. For a Mar 2, 2028 exercise, long-term starts Mar 3, 2029.
    - The anniversary of Feb 29 is Feb 28.
13. **Years with no rule file:**
    - An event in a year after the latest `rules/years/us-YYYY.js` uses that latest file.
    - Every figure it produces is labeled "projected from {year}" wherever it shows (2026 today).
      - In a lens, one note under the band names the projected years. The bottom panel repeats it in its footnote, and Details' rule line says "projected from {year}". Chips keep their two lines.
    - A year before the earliest file stays Not modeled. Only figures that use year-file values are affected. The Accounting lens uses none, so it stays visible for a grant in such a year, and any accounting figure that later uses a year-file value shows Not modeled there.
    - This replaces the Rules doc's "a missing year shows Not modeled" for later years.

### 7.3 Vesting

1. **Vest dates** fall on the vesting start's day of the month. A vest is in hand from the start of its date.
2. **Cumulative floor:**
   - Vested after period *k* = floor(options × *k* ÷ total periods).
   - The cliff vests floor(options × cliff months ÷ length) unless a percent is typed.
   - The last vest brings the total to the grant.
3. **Termination:** vests dated on or before the last day count. Everything later is forfeited.
4. **Change in control, double trigger:** a qualifying termination within the window, counted with `addMonths` from closing, accelerates every unvested option on the termination date. Only a termination without cause qualifies (open question 28, settled Dec 10, 2026).

### 7.4 Tax

1. **Spread** = shares × (FMV at exercise − exercise price). For an employee it's wages; for a director or consultant it's 1099-NEC income, with no withholding and no FICA.
2. **Withholding:**
   - Federal: the supplemental flat rate from the year file (22%).
   - Social Security: 6.2% when the "under the wage base" setting is on.
   - Medicare: 1.45%.
3. **Thresholds apply to the excess only:**
   - "Over $1M" withholds 37% federal on supplemental wages over $1M for the year, and the flat rate on the rest.
   - "Additional Medicare" adds 0.9% on wages over $200,000 for the year, employee side only.
   - "Under the wage base" applies 6.2% to the whole spread.
   - The settings are on/off, so turning one on means the year's wages had already passed the threshold before the exercise. The whole spread is then the excess.
   - A spread that itself crosses a threshold shows as Not modeled.
4. **Employer FICA** matches the employee's Social Security and Medicare, with no Additional Medicare match.
5. **Participant estimates:**
   - Extra at filing = round(spread × bracket) − rounded federal withheld. A negative result reads "less at filing".
     - Default: $9,600 − $6,600 = $3,000. With 2,083 shares: $9,998 − $6,874 = $3,124 (editor screens 2 and 4).
   - Long-term gain tax = gain × (long-term rate + NIIT if on).
   - Short-term gain tax = gain × (bracket + NIIT if on).
   - A loss has no tax and gets the capital-loss note.
6. **State, when set:** a flat rate on the spread and on any gain, shown as its own line and marked Not modeled.
7. **Cost basis** = exercise cost + spread. The 1099-B basis shown for comparison is the exercise cost only.
8. **Cash needed:**
   - Cash method: exercise cost + total withheld.
   - Same-day sale: $0.
9. **Aggregate withholding** has no rule in version 1. Its option shows dimmed with "Next" and can't be picked (open question 10).
10. **Rate choices:** the federal bracket and the long-term rate are picked from lists in the year file (`incomeTaxRates`, `longTermGainRates`), with their sources.

### 7.5 Filings

1. **Form 4 codes:**
   - A: grant.
   - M: exercise.
   - S: sale. A same-day sale reports M and S on one Form 4.
   - F: shares withheld for the price or tax.
   - D: options converted or cancelled in a merger.
2. **Proxy rows** apply only when `proxy` is on, meaning the holder is a named executive officer. The grant appears in the Summary Compensation Table of the proxy filed after the fiscal year of the grant.
3. **Blackouts and pre-clearance** apply while the holder is an insider, and through the end of any blackout already in progress when employment ends. After that they stop. The Rule 144 lookback continues for its 3 months.
4. **A conflict shows even when its lens is closed:**
   - The lens button gets a red count.
   - The banner still appears.
   - Its fix works without opening the band.
5. **Periodic report dates** (open question 12, settled Dec 9, 2026):
   - A 10-Q is taken as filed 40 days, and a 10-K 60 days, after the period ends: the large accelerated filer deadlines, kept in `rules/filingRules.js` with their source. They aren't settings.
   - Cooling-off (7.2.9) and the Item 402(x) check use them. The check flags a grant to a named executive officer from 4 business days before to 1 business day after a 10-Q or 10-K.
   - MNPI 8-K dates aren't modeled. The 402(x) chip and its Details topic say so.
6. **Proxy dates and rows** (open question 13, settled Dec 9, 2026):
   - Each proxy is dated 120 days after the fiscal year end (Form 10-K General Instruction G(3)): Apr 30, 2027 for 2026. It is named by the year it's filed in ("2027 proxy").
   - One row per proxy, from the one after the grant's fiscal year through the one after the exercise's fiscal year. The first names the Summary Compensation Table, the one after the exercise year names the Option Exercises table, and those in between name the Outstanding Awards table. When the first and last are the same proxy, it names the Summary Compensation Table.
   - With no exercise planned, the rows run through the proxy after the fiscal year of the last vest.
   - Proxy rows show in the Administrator view only.
7. **Pre-clearance** (open question 14, settled Dec 9, 2026):
   - The admin wording of `saleInBlackout` is the same finding: a conflict, with the same red count and the same fix. "Suggest {date}" writes the sale date, one Undo step.
   - With pre-clearance off, the Administrator view words it as a blackout conflict in the admin voice, with the same fix, and the band has no pre-clearance chip.
8. **Form 4 after leaving** (open question 15, settled Dec 9, 2026): Form 4 duties end on the last day. An exercise or sale within 6 months after it shows a Not modeled note in the Filings band naming the matched-trade rule (Rule 16a-2(b)), with no Form 4 chip.

### 7.6 Accounting

1. **Fair value:**
   - Black-Scholes with the expected term rounded to 2 decimals before valuation.
   - Fair value per option rounded to the cent.
   - Total = options × rounded fair value.
   - With the defaults: 6.08 years and $4.55.
2. **Simplified expected term** = (average time to vest + contractual term) ÷ 2, with average time to vest weighted by tranche. The source is SEC SAB Topic 14.D.2.
   - **Years to vest** = calendar days from the grant date ÷ 365, everywhere: the expected term and the forfeiture estimate. With the defaults, the average time to vest is 2.16 years (How It Works sheet 3).
3. **Service period:** expense runs by day from the grant date to the last vest date. A vesting start before the grant date moves the vest dates, not the start of expense.
   - Cost recognized at the start of day d = total × (d − grant date) ÷ (last vest date − grant date), counting calendar days. The default has 1,461 days.
   - A quarter's balance is read at the start of the day after the quarter ends.
   - Checks: Q1 2026 = 76 days → $947; Mar 15, 2027 = 424 days → $5,281.86; change in control on Jun 1, 2027 = 502 days → $6,254; termination on Oct 1, 2027 = 624 days → $7,773.
4. **Straight-line floor:** cumulative cost recognized is never below the grant-date value of the options vested to date (ASC 718-10-35-8).
   - With the defaults the floor applies on 44 days, by up to $23, always on or just after a vest date.
   - It never applies on a quarter-end or on any date the wireframes show. The answer key tests it on Mar 15, 2027.
5. **Graded attribution:** each vesting tranche is expensed by day over its own period. IFRS 2 locks graded attribution and an estimated forfeiture rate.
6. **Quarters:**
   - Fiscal quarters from the fiscal year end. A Jan 15 grant with 4-year vesting touches 17 calendar quarters, and the first and last are partial.
   - Bars and journal entries use running-balance rounding (7.1).
7. **Forfeitures as they occur:**
   - On termination, reverse cumulative cost recognized − (vested options × fair value).
   - The deferred tax balance moves to the rounded deferred tax on the remaining cost.
8. **Deferred tax asset:** balance = round(cumulative cost recognized × corporate rate). Quarterly entries are differences of balances.
9. **At exercise:**
   - Book expense for the exercised options = shares × fair value.
   - The excess or shortfall = (deduction − book expense) × corporate rate. Under US GAAP it goes to income tax expense; under IFRS (IAS 12) it goes to equity.
10. **Vested options that expire:**
    - No expense reverses.
    - The remaining deferred tax asset is written off to income tax expense.
11. **Change in control, assumed:**
    - The target's expense stops at closing.
    - The acquirer's cost uses its own fair value under ASC 805-30-30-9 to 30-13. The tool flags this as Not modeled and shows no amount.
    - Acceleration under the original terms is not a modification.
12. **Forfeitures estimated** (required under IFRS 2, a choice under US GAAP):
    - Each tranche's expected cost = shares × fair value × (1 − annual rate)^(years to vest), with years to vest per 7.6.2. It's expensed by day over the tranche's own period, as in graded attribution (7.6.5).
    - When a tranche vests, it's trued up to actual: from the start of its vest date it carries its full cost.
    - On a termination, unvested tranches are trued up to zero, so the reversal is cumulative cost recognized − (vested options × fair value), as in 7.6.7.
    - With the defaults under IFRS 2 at 5%: 2026 expense $9,460, against $10,310 graded with no estimate and $4,372 straight-line.
    - Under straight-line attribution the estimate applies as in 7.6.13.
13. **Straight-line with an estimate** (US GAAP only, settled Dec 9, 2026; open question 35):
    - The award's expected cost on a day = the full cost of tranches vested by then + the 7.6.12 expected cost of the rest.
    - Cost recognized at the start of day d = expected cost on d × (d − grant date) ÷ (last vest date − grant date). When a tranche vests and is trued up, the change is a cumulative catch-up (ASC 718-10-35-3).
    - The 7.6.4 floor still applies (ASC 718-10-35-8), and terminations reverse as in 7.6.12.
    - The compare outline uses the same forfeiture policy, so it differs only by attribution.
    - With the defaults at 5%: 2026 expense $3,920; the floor sets Jan 15, 2027 at $4,550; the 17 quarters sum to $18,200. A termination on Oct 1, 2027 reverses $0, because the floor already holds the vested value of $7,580.
14. **IFRS 2 and one fair value** (settled Dec 9, 2026; open question 17): every tranche uses the one fair value of 7.6.1. Under IFRS 2, with more than one tranche, the notice `ifrs2OneFairValue` says so in Details, citing IFRS 2.B6 and IG11. It changes no number.

### 7.7 Events

1. Events apply in date order. On the same date, a change in control applies before a termination.
2. Exercise windows:
   - Voluntary, without cause or retirement: 90 days.
   - Death or disability: 12 months.
   - For cause: none.
   - All three are settings.
3. Extending a window is a modification (ASC 718-20-35-3). The window can't run past the original expiration.
4. Assumed options are shown in the original share terms.
5. **Cash-out and cancel** (open question 20, settled Dec 10, 2026): a change in control's treatment can be picked as either, but only Assumed has rules in version 1. The other two show as Not modeled, with no numbers, and change no outcome.

### 7.8 Display

1. Lens colors:

   | Lens | Line | Fill | Text |
   |---|---|---|---|
   | Tax | #2563EB | #DBEAFE | #1E3A8A |
   | Filings | #C2410C | #FFEDD5 | #7C2D12 |
   | Accounting | #3F3F46 | #E4E4E7 | #18181B |
   | What-if | #6D28D9 | #EDE9FE | #4C1D95 |

2. Banners:

   | Banner | Fill | Border | Text |
   |---|---|---|---|
   | Conflict | #FEF2F2 | #FCA5A5 | #7F1D1D, red #B91C1C |
   | Warning | #FFFBEB | #FCD34D | #78350F |
   | Fixed | #F0FDF4 | #86EFAC | #14532D |

3. Neutrals are #18181B, #3F3F46, #52525B, #A1A1AA, #D4D4D8, #E4E4E7, #F4F4F5 and #FFFFFF. The font is Inter, then system-ui.
4. Timeline marks:
   - Filled dot: an event.
   - Hollow dot: a milestone.
   - Dashed and struck through: cancelled by a what-if.
   - Red: a conflict.
   - Purple diamond below the spine: a what-if.
   - Hatched: flagged and not modeled.
5. **At most three bands** are open at once. The fourth lens button goes dashed with a tooltip.
6. **Focus** follows the lens touched last: turning a lens on, clicking its band label, or clicking a chip or bar. Baseline events on the spine fill Details but don't move focus.
7. **Banner order:**
   - Conflicts come before warnings.
   - Only the first finding shows in full, and the rest stay as one-line rows.
   - "Fixed" fades after a few seconds, with Undo.
8. **Input errors:**
   - The bad value stays in the field.
   - The rest of the screen keeps the last valid result, dimmed.
   - The grant strip shows a red "needs a fix" pill.
9. **Details** is never blank. With nothing selected it suggests three things to click.
10. **The header never wraps.** The vehicle tabs fold into a select below 1,160px, or below 1,360px while "Changed since the shared link" shows. That is section 3's "about 1,100px", measured: with Reset showing, the full header needs about 1,130px.
11. **Time held** reads in years and months, rounded to the nearest month: 15 days or more rounds up, counted with `addMonths` from the exercise. Under half a month it reads in days.
   - Mar 2, 2028 → Apr 10, 2029 is 13 months and 8 days: "1 yr 1 mo" (Participant vs Admin screen 1).
   - Mar 2, 2028 → Nov 1, 2028 is 7 months and 30 days: "8 mos" (How It Works sheet 23C).
   - The words only describe; long-term or short-term is decided by 7.2.12.
12. **Spine markers in Details** (open question 51, settled Dec 9, 2026):
   - The grant, cliff, exercise, sale, fully vested and expiration markers are clickable. Each has a short topic in `content.json`: what it is, its facts from the scenario, and a rule line citing the plan terms.
   - Below it, "On this date" lists the open bands' chips on the marker's date, each opening its own topic.
   - Clicking a marker doesn't move focus (7.8.6).
   - The vesting row's Not modeled line is clickable too, and Details shows its reason.
13. **The Accounting band and journal** (milestone 5):
   - One bar per fiscal quarter, in the attribution in force (7.6.6). In the Administrator view the other attribution is a dashed outline. An outline is drawn only above zero and is left out of the bar scale, so a large graded reversal doesn't flatten the bars.
   - The participant caption's "about {amount} a full quarter" = total cost × 3 ÷ months of service, to whole dollars, counting months from the grant date to the last vest date: $18,200 × 3 ÷ 48 = $1,138. It shows only for straight-line attribution with no termination or change in control. It describes the pace; the bars still post 7.6.3's amounts.
   - The administrator's journal shows one quarter: its expense and deferred tax entries, then the dated entries that fall in it (a reversal, the exercise, an expiry). With no bar selected it shows the last quarter that ends before the exercise, or the last quarter when there's no exercise. By default that's Q4 2027: $1,146 and $241, then the exercise entries.
   - "Explain in plain language" changes only the Participant view's words. With it off, the participant reads the administrator's terms. It never changes a number (open question 55).
14. **The What-if band and panels** (milestone 6):
   - A new event starts on the wireframes' example date (a termination Oct 1, 2027 without cause; a change in control Jun 1, 2027, assumed, at $30), or 12 months after the grant when that date falls outside the grant's life. The reader then edits it.
   - What an event cancels stays on screen: dashed and struck through on the spine, dimmed and struck through in the grant strip, unless "Show the baseline" is off. It cancels the full vest when vesting stops before the last vest, and the exercise and sale when the exercise falls after the window.
   - The purple pill names a single event and its date ("What-if: termination Oct 1, 2027"), or counts several ("What-if: 2 events").
   - The participant panel compares the baseline with the events. Without acceleration it shows options that vest, forfeited, last day to exercise and cash to exercise all vested (walkthrough page 11). With acceleration it shows vested on schedule, accelerated, forfeited and last day to exercise (page 15). Its note values every kept option at the deal price when a deal accelerated them, or else at the plan's FMV in the year the exercise would happen, with the plan's date moved into the window.
   - The administrator's tasks are dated and sorted by date. The window notice and the 280G check carry a month, not a day. The Rule 144 lookback reads "To {date}". An exercise inside the window adds its withholding and its excess tax benefit (or shortfall). "Cancel anything still unexercised" shows on the close date only while the plan leaves kept options unexercised.
   - Events the tool doesn't model show in both panels as notes, with no numbers (section 4).
   - Details topics that no chip opens (the ISO comparison, what happens to unvested options, affiliate status after leaving) are listed under the topic they belong to as "More on this". A termination for cause, which has no window, opens "No exercise window" (7.7.2) instead of the window topic.
15. **Layout and accessibility** (milestone 8, settled Dec 10, 2026; open questions 40 and 43):
   - **Labels never collide.** Timeline labels, chips and span words are sized from their text, measured in the browser with a canvas in the page's font (`Timeline/measure.js`). Tests, which have no canvas, use `estimateWidth` in `lib/layout.js`, which leans wide.
   - Spine labels are centered on their dates, kept inside the track, and lifted a line for each label they'd run into, with no limit on lines. Chips stack the same way in their band.
   - A span is packed together with its words. The holding period's words sit under it. A what-if window's words sit after the bar, or before it when they'd run off the end. Trading windows are cut at the ends of the axis.
   - `tests/components/timelineLayout.test.js` lays out every answer-key scenario in both views at three widths and checks that nothing overlaps or leaves its track.
   - **The holder phrase** in the grant strip is segments: who holds the grant and whether they're an insider, a director's "Section 16 · affiliate", and the company. Each is outlined only when its own settings differ from the default (sheets 19B and 19E). Plain neighbors keep the "·" between them.
   - **Colors live in `tokens.css` only.** Lens text, banner text and the text neutrals (ink 900, 700 and 600) meet WCAG AA on white, on the lightest gray and on their fills; lens lines meet 3:1. Ink 400 is only for inactive controls (dimmed, disabled, "Next"), which WCAG 1.4.3 exempts.
   - **Focus is always visible.** One `:focus-visible` ring for every control, and the end of `app.css` keeps it on controls that draw their own selected or pressed ring.
   - **Names include the visible words.** A control whose name adds words puts its visible text first ("Filings 1 conflict · in focus", WCAG 2.5.3).
   - **Tooltips stay on the page.** On the right-hand lens buttons they open leftward, so nothing makes the page scroll sideways at 1,100px.

### 7.9 Known differences from the wireframes

Three figures differ by $1. The wireframes still show the old values, and the answer key uses the new ones. Running-balance rounding (7.1) moves the first two. The third comes from years to vest (7.6.2): the wireframe matches days ÷ 365.25 ($9,460.60), while days ÷ 365 gives $9,460.05.

| Figure | Wireframes show | Under this brief | Where it appears |
|---|---|---|---|
| Q2 2027 straight-line expense | $1,134 | $1,133 | Admin Accounting screen, sheet 9, sheet 24 |
| Deferred tax reversal on termination | $41 | $40 | Sheet 23, card I |
| IFRS 2 expense for 2026, 5% forfeiture estimate | $9,461 | $9,460 | Settings editor screen 6 |

With $40, the deferred tax account closes to exactly zero: $1,632 booked, then $40 reversed and $1,592 written off. With $41 it would be off by $1.

One fix also differs. The walkthrough (page 12) applies "Exercise 1,666 by Dec 30" as an exercise on Dec 1, 2027. The fix writes Dec 30, 2027, the date its button names (7.11.7). Every tax figure is the same: the same FMV, and wages on the 2027 W-2. Section 8's "exercise Dec 1, 2027" rows stay as their own scenario.

One severity also differs. The rules doc lists "withholding below the estimated tax" as a warning, but the screens show it only in Details, as the withholding gap. Treat it as a notice, so the default screen has no amber banner.

### 7.10 Open decisions (settle before building the affected part)

1. **Sell-to-cover and net exercise.** The wireframes show neither.
   - Decide whether shares sold or withheld cover the price, the tax or both.
   - Decide the rounding: whole shares, rounded up.
   - Decide where the leftover cash goes.
2. *Settled Dec 9, 2026: see 7.5.5.*
3. *Settled Dec 4, 2026: see 7.11.1. The number is kept so references to 7.10.4 and 7.10.5 stay valid.*
4. *Settled Dec 9, 2026: see 7.6.14.*
5. *Settled Dec 9, 2026: see 7.6.13.*

Everything else open is listed in `docs/open-questions.md`, each with the milestone it blocks.

### 7.11 Scenario and editing

1. **The sale follows the exercise.**
   - `plan.sale.allExercised` is on by default. While it's on, the sale is every share still held from the exercise. Stage 4 calculates that number, and it's never stored.
   - "Held" means after any shares sold or withheld at exercise. Today that's every share exercised. Sell-to-cover and net exercise (7.10.1) will make it fewer.
   - Turning it off uses `plan.sale.shares`, the reader's own number, which was kept while the setting was on. The `tooManySold` check applies only then.
   - A same-day sale sells every share held, on the exercise date at the FMV at exercise. It forces the setting on without changing state: the switch, "Shares sold", the sale date and the sale price leave the Scenario tab, and the reader's own values are kept.
   - With no exercise planned, the sale is off too, whatever its own switch says. Stage 2 skips its checks, and its settings are kept for when the exercise comes back.
2. **Buttons that don't change state.**
   - "Try a 10b5-1 plan" is `{ kind: 'open', group: 'fil', field: 'settings.filings.tenb51.enabled' }`. It opens the Settings editor at that field, and the impact preview shows the effect. The tool doesn't pick an adoption date.
   - "Add to the notice" is an admin task outside the model. It shows dimmed with the "Next" label.
   - "Deny it" stays in the admin text only, with no button. "Suggest {date}" shows what happens.
   - "Keep {strike}" dismisses the warning. It adds `'{id}:{values as JSON}'` to `ui.dismissed`, which is saved in the URL. If the values change, the key no longer matches and the warning shows again, so nothing has to clean up old keys.
   - Only warnings can be dismissed, never conflicts. The engine still produces the finding. Details shows it as one line with "Show again". Dismissing is one Undo step.
3. **Reset** returns to the default example (How It Works sheet 4) in one Undo step. It keeps `ui.view`. It doesn't return to the shared link the page was opened from: the address bar history and Undo cover that.
4. **Owner of the withholding settings.**
   - `underSSWageBase`, `additionalMedicare` and `over1M` are `owner: 'admin'`. They decide withholding, which depends on wages this employer has paid during the year (IRC §3102(f) for Additional Medicare).
   - What the participant actually owes in Additional Medicare depends on filing status and is settled on the return. That would be a separate participant setting, and it isn't in version 1.
   - Editor screen 5 shows these settings as participant estimates. Follow this item, not the screen.
6. **Where holder status lives.** Section 16 and Affiliate describe the holder, so they're in the `holder` group and on the Scenario tab (Rules doc page 1, editor group 4). The Filings side panel shows them read-only with a "Change in Scenario" link. The fiscal year end is in the `fil` group, an admin setting, as the Rules doc and sheet 5 place it; editor group 4 shows it under Holder and company.
5. **Undo steps and typing.**
   - A change to the scenario is one Undo step: a field edit, a fix, Reset, a dismissal or an applied draft. Undo keeps the last 100.
   - One visit to a field is one step, however many keys are typed. A visit that ends where it began leaves no step.
   - Switching the view, opening or closing lenses, moving the focus and selecting aren't steps. Undo leaves them as they are, unless the step it undoes changed them (Reset changes the lenses). Everything else returns exactly to the state before the step.
   - A typed field updates state on every keystroke that reads as a value. On leaving the field, text that doesn't is stored as typed, so it stays in the field, shows its input error and travels in the link. A field that can follow another value stores null when left empty.
   - A link opened in the tab starts a fresh history.
7. **What a what-if breaks** (open questions 18 and 19, settled Dec 10, 2026).
   - Stage 2 checks the exercise against the baseline schedule only. A plan that a what-if breaks is a stage-7 conflict: an exercise after the window (`exerciseAfterWindow`), or more options exercised than the events leave (`exerciseMoreThanVested`, checked only when the exercise is inside any window).
   - A change in control on or before the exercise date can accelerate vesting, so stage 2 skips its vested checks then, and `exerciseMoreThanVested` does the checking. What can be exercised on a date: vested on the schedule; every option from an acceleration on; and from the last day on, only what was kept.
   - The participant's fix for an exercise after the window writes the window's close date and every kept option: "Exercise 1,666 by Dec 30" writes Dec 30, 2027 and 1,666. The walkthrough's Dec 1, 2027 is listed in 7.9.
   - The lapse warning's fix: with no exercise planned, it plans one for every kept option on the close date. With an exercise in the window for fewer, it raises the shares to every kept option and keeps the date. With the exercise before the last day it offers none, since version 1 has one exercise.
   - The administrator's words offer no exercise fix. They offer "Add to the notice" (Next), "Extend the window" (opens the setting) and "Try a 12-month window", which sets the voluntary or without-cause window to 12 months. It shows only when that window would reach the exercise date and the original expiration, and not for cause. The 12 months is a suggestion to try, not a rule; it lives in `rules/conflictRules.js`. The participant's Details topic on the window offers the same button.
8. **The Settings editor** (milestone 7, settled Dec 10, 2026).
   - **Counting changes.** A change is one registry setting that differs, plus one for each event added, removed or edited (matched by id). An exercise window is one change whatever its unit. The header chip counts the draft against the defaults ("3 changes from the defaults"). Apply, its button and the note after it count the draft against the live state.
   - **The impact preview** compares a fixed list of values per lens, read from both sides' results:
     - Timeline: expiration, the first vest and its shares, fully vested.
     - Tax: income at exercise, withheld, the gain, net, extra at filing, cash needed; employer FICA for the administrator and state tax for the participant.
     - Filings: each Form 4 (its due date when that moves, else its shares), Form 144, the first sale under a 10b5-1 plan, the income form and the 1099-B.
     - Accounting: expense by fiscal year, fair value, total cost, a reversal, the excess tax benefit or shortfall and where it goes, the cash at exercise, a deferred tax write-off.
     - What-if: options kept, forfeited and accelerated, and the window's close.
   - Only values that differ show, old → new, four to a card, the rest under "+ N more". A value one side lacks reads "None", a lens one side can't model reads "Not modeled", and a fiscal year with no quarters on one side reads $0. The Timeline card shows only when it moves, and the What-if card only when either side has an event.
   - Conflicts and warnings the draft clears or adds show on their lens's card (the lens whose button counts them, 7.5.4; the 409A warning under Tax) and in the summary line ("9 values change · 1 date moves · 1 conflict clears"). Notices aren't listed.
   - "Withholding unchanged" tops a Tax card without a withholding row, and "Expense unchanged" an Accounting card where no year's expense moved. When the participant's Tax card changes but withholding doesn't, the summary adds "Withholding stays {amount}: the company sets it" (screen 5). Otherwise it names the lenses that didn't change.
   - **Notes under fields.** Each conflict or warning in the draft shows under the first setting its fix writes, or else the setting its first item names (sale → sale date, exercise → shares exercised, grant → exercise price). One the draft clears says so in the same place.
   - **Read-only rows.** In the Participant view, `owner: 'admin'` rows sit in a block headed "Set by the company · read-only in this view" ("From the plan" for What-if), with "Edit as Administrator". A group the participant can only reword reads "View only" (Accounting). The Accounting group also shows the corporate rate, read-only, with "Change in Tax" (groups sheet 7); it stays a Tax setting.
   - **Search** looks at labels, hints and glossary term names in every group, read-only rows included.
   - **After Apply** a green note lists each setting old → new and the conflicts cleared, with Undo and Edit again, until the scenario next changes. An open band the change moved reads "Updated", and a closed lens's button gets a dot. A band moved when its impact card would show; the Events row moved when the exercise, the sale or an event changed.
   - **Where it opens.** Each part of the grant strip opens the editor at its setting, the What-if pill at the events, the administrator's accounting pill at the standard, "Edit scenario" at the grant date, and a banner's open button at its setting (section 4). The strip's red "needs a fix" pills still go to the side panel field, where the bad value is.

### 7.12 The wiki (milestone 9, settled Dec 10, 2026)

1. **What it is.** Three parts, built in this order:
   - Glossary links: a term in Details text opens its glossary entry in Details (How It Works sheet 15).
   - Articles: a longer page on a core set of terms, in a dialog.
   - Form exhibits: Form 4, Form 144 and the W-2, filled with the scenario's own numbers.
2. **Links are marked by hand.**
   - In `content.json`, `[[Form 4]]` links to the glossary term of that name, and `[[Form 4|Form 4s]]` shows other words.
   - Words are never matched automatically. The glossary's "Window" is the exercise window after leaving, not a trading window.
   - Only a term's first mention in each topic or article is linked.
   - Links go in Details text, glossary entries and articles. Chips, buttons, banners and field labels have none, since a link can't sit inside another control.
   - `tests/content.test.js` checks that every link names a term that exists.
3. **The glossary entry opens in Details.**
   - It shows the term, its lens, the short definition, "Read the full article" when there is one, and a link back to the topic it was opened from.
   - Opening it is a selection. It isn't an Undo step, isn't saved in the link (section 6), and doesn't move focus (7.8.6).
   - Opening an entry, or going back, moves keyboard focus to the Details heading, since the link that was pressed is gone. The heading draws no focus ring: it isn't a control.
   - The back link names the topic's heading ("Back to The withholding gap"), and disappears when that topic is gone, such as when its band is closed.
   - In the Settings editor's search, each glossary match gets "Open in Details". It closes the editor like Cancel, asking first if the draft changed, and opens the entry with no back link.
4. **Articles open in a dialog** like the Settings editor's: full screen at about 1,100px, closed by Escape, with focus back on the link that opened it. It isn't saved in the link either. No wireframe sheet covers it yet.
   - Each article has five parts: what it is, when it applies, in this scenario, what this tool simplifies, and sources.
   - The text is neutral reference that names roles ("the insider files…"), like the glossary. "In this scenario" uses the view's voice (`meta.style`).
   - Every number in "In this scenario" comes from the results, never typed. With an input error, a model error or Not modeled for that item, it shows no number (section 4).
   - "Read the full article" in a glossary entry opens it. Its title takes focus, and closing returns focus to the button.
   - A link inside an article opens that term's article in the dialog when it has one, with "Back to" the article before. A term with no article closes the dialog and opens its entry in Details.
   - The first batch is ten articles: Form 4, Form 144, W-2 (on the term "W-2 Box 12 code V"), Section 16, Rule 144, 10b5-1 plan, Blackout, Spread, Fair value and ASC 718. Later batches add more.
   - A term with no article shows no "Read the full article".
   - The words live in a new `wiki` section of `content.json`.
5. **Sources and accuracy.**
   - An article may explain rules this brief doesn't hold, but every fact cites its primary source: the statute, the regulation, the SEC or IRS form and its instructions, or the standard's paragraph. An article never changes what the engine computes.
   - Where the full rule and the engine's convention differ, "What this tool simplifies" says so in plain words. For example, 7.5.5 takes every 10-Q as filed 40 days after the quarter. Readers can't see this brief, so article text never cites it; a content test checks this.
   - Each source links to its official page, opening in a new tab. The app fetches nothing (section 3).
   - ASC 718 and IFRS 2 aren't free to read, so they're cited by paragraph with no link. The rules doc has no accounting rules, so articles on them say only what 7.6 settles, with its citations.
   - Each article shows the date its sources were last checked. Alex reviews every article before it merges.
6. **Form exhibits** are HTML recreations of the parts the article explains, not images of the official form.
   - Column titles and box numbers follow the official form's current edition, named with its date in the article's sources.
   - Values come from the current scenario's results, so the exhibit changes with the scenario.
   - The boxes the article explains are numbered, and each number has its words beside the form, so a screen reader reads them in order.
   - Every exhibit says "Sample, not a filing" on its face. Names, addresses and identifiers read "Sample" and never look like a real person, company or ticker.
   - Where the scenario has more than one form (three Form 4s by default), the reader picks which. Where it has none (no sale, or a sale under the Form 144 thresholds), the exhibit says why instead of showing an empty form.
   - The W-2 shows only what the exercise adds to each box. The rest of the year's wages aren't modeled, and the exhibit says so.
     - It fills boxes 1 to 6 and box 12 with code V. A box the exercise adds nothing to (boxes 3 and 4 past the wage base) reads "Adds nothing". The control number is left empty, and the state and local boxes aren't shown.
   - An exhibit follows section 4 and 7.2.13 like the article around it: with an input error, or withholding Not modeled, it shows the reason and no form, and figures from a projected year say so.

### 7.13 Ship (milestone 10, settled Dec 10, 2026)

1. **The About page** opens from "About this tool" in the footer, beside the not-advice disclaimer. The header is unchanged, so 7.8.10's fold widths stand.
   - It's a dialog built like the article dialog (7.12.4): full screen at about 1,100px, closed by Escape, its title takes focus, and closing returns focus to the footer link. It isn't saved in the link.
   - It says what the tool is, names the newest rules year (7.2.13), repeats the disclaimer, shows How It Works sheet 17's V1, Next and Later columns, says how the tool is built (walkthrough page 21), and lists what it will never do (sheet 17's "Not planned", "said plainly on the About page").
   - Its words are in `content.json` under `app.about` and `scope`. It reads the same in both views.
2. **The README** says what the tool is, how to run it, how it's built, its main assumptions, its known gaps and its sources. It's for people reading the repository, so its words aren't in `content.json`.
3. **The case study** is `docs/case-study.md`, drafted in Alex's first person from the brief, the changelog and the build history. Lines marked "[Alex: …]" are left for Alex's own words, and Alex finishes it.

---

## 8. Reference figures (seed for the answer key)

Every build must reproduce these. They are the default example and its variations, checked by hand.

| Scenario | Figure | Expected |
|---|---|---|
| Default | Expiration | Jan 15, 2036 |
| Default | Cliff vest | 1,000 on Jan 15, 2027; then 83 or 84 a month |
| Default | Vested on Mar 2, 2028 | 2,083 |
| Default | Spread | $30,000 |
| Default | Withheld | $8,895 = $6,600 + $1,860 + $435 |
| Default | Employer FICA | $2,295 |
| Default | Extra at filing (32%) | $3,000 |
| Default | Long-term gain, tax | $14,000; $2,632 |
| Default | Net to participant; cash needed | $29,473; $28,895 |
| Default | Cost basis; 1099-B basis | $50,000; $20,000 |
| Default | Form 4 due | Jan 20, 2026 · Mar 6, 2028 · Apr 12, 2029 |
| Default | Form 144 | Required ($64,000 > $50,000) |
| Default | Blackout conflict | Apr 10, 2029 in Mar 15 – Apr 25; fix moves the sale to Apr 26, 2029 |
| After fix | Form 4 for the sale | Due Apr 30, 2029 (Thursday sale) |
| Default | W-2; 1099-B | By Jan 31, 2029; by Feb 15, 2030 |
| Default | Expected term; fair value; total | 6.08 years; $4.55; $18,200 |
| Default | Quarterly expense | Q1 2026 $947 · Q2 2027 $1,133 · Q4 2027 $1,146 · Q1 2030 $174 · 17 quarters sum to $18,200 |
| Default | Graded, Q2 2027 | $1,258 |
| Default | Deferred tax, Q4 2027 | $241 |
| Default | Exercise entries | Cash $20,000 + APIC $9,100 / Common stock and APIC $29,100; Taxes payable $6,300 / DTA $1,911 + Income tax expense $4,389 |
| Default | Floor check | Mar 15, 2027: recognized = vested value $5,305.30, not straight-line $5,281.86 |
| Termination Oct 1, 2027 | Kept; forfeited | 1,666; 2,334 |
| Termination | Window closes; affiliate until | Dec 30, 2027; Jan 1, 2028 |
| Termination | Booked; vested value; reversal | $7,773; $7,580; $193 |
| Termination | Deferred tax reversal | $40 (balance $1,632 → $1,592) |
| Termination | If the 1,666 expire | DTA write-off $1,592; no expense reversal |
| Termination, exercise Dec 1, 2027 | Income; withheld | $24,990; $7,409 = $5,498 + $1,549 + $362 |
| Same | Employer FICA; cash needed | $1,911; $24,069 |
| Same | Extra at filing; gain; gain tax; net | $2,499; $11,662; $2,192; $24,552 |
| Same | Excess tax benefit; W-2 | $3,656; for 2027, by Jan 31, 2028 |
| Change in control Jun 1, 2027, assumed, double trigger 12 months | Booked before closing; Form 4 code D | $6,254; due Jun 3, 2027 |
| Let go Sep 1, 2027 | Vested; accelerated; window | 1,583; 2,417; closes Nov 30, 2027 |
| Let go Aug 1, 2028 | Vested; forfeited; window | 2,500; 1,500; closes Oct 30, 2028; warning for 500 unexercised |
| Same-day sale at $25, Mar 2, 2028 | Proceeds; net; Form 144 | $50,000; $18,105; not required (exactly $50,000) |
| Same-day sale | Form 4; 1099-B | Codes M and S, due Mar 6, 2028; by Feb 15, 2029 |
| Sale Nov 1, 2028 at $32 | Short-term tax; net | $5,012; $27,093; long-term from Mar 3, 2029 saves $2,380 |
| Sale Apr 26, 2029 at $18 | Proceeds; net; loss | $36,000; $4,105; $14,000 long-term (1099-B could show a $16,000 gain) |
| Non-employee director | 1099-NEC; withholding | $30,000; none; furnished by Jan 31, 2029 |
| 10b5-1 adopted Dec 8, 2028 | Cooling-off | Through Mar 8, 2029 |
| 10b5-1 adopted Mar 1, 2029 | Cooling-off; first sale | Through May 30, 2029; May 31, 2029 |
| Exercise price $9.00, FMV $10.00 | Finding | Section 409A warning |

### Edge cases the answer key must add

- A termination on a vest date.
- A grant on Jan 31, so monthly vests clamp to the end of the month.
- An exercise on Feb 29, for the holding period.
- A Form 4 due date that crosses a holiday that falls on a weekend.
- A sale of exactly $50,000, one of $50,001, and one of $50,000.40.
- A change in control and a termination on the same day.
- An exercise on the window's close date.
- A short-term loss.
- A cliff of 0 months.
- Vesting all at once.
- IFRS 2 with a 5% forfeiture estimate.
- A year with no reference file.

### Invariants (`tests/invariants.test.js`, run for every answer-key scenario)

- Vested on schedule + accelerated + forfeited = options granted.
- Quarterly expense sums to options × fair value, less reversals.
- Cumulative cost recognized ≥ the grant-date value of vested options, on every day.
- The deferred tax balance ends at zero once every option is exercised, forfeited or expired.
- No due date falls on a weekend or a federal holiday.
- Every displayed total equals the sum of its displayed parts.
- Every chip, banner and Details topic has a `cite` and a content key that exists.
- The view never changes a number: compute with each view and compare the results.

---

## 9. Build order

Each milestone ends with every test passing and a short note in `CHANGELOG.md`.

0. **Setup.**
   - Repo, Vite, React, Vitest, the deploy workflow.
   - `docs/` with the PDFs; `content.json` in place.
   - `rules/years/us-2026.js` with sources, and `holidays.js`.
   - `answer-key.json` seeded from section 8.
1. **Engine for one NSO, no UI.** Vesting, exercise tax, Black-Scholes, both attribution methods, journal entries and invariants. Done when every default and termination figure in section 8 passes.
2. **Bare interface.** State, URL sync and migrations; the header, grant strip and lens bar; the timeline with the spine and vesting row; Details with nothing selected.
   - Create `src/fields/registry.js` with the Scenario fields, and draw the Scenario tab from it.
   - From here on, every milestone that adds a setting adds its registry entry, and its side panel draws from the registry.
3. **Tax lens,** both views, with its settings, bottom panels and Details topics.
4. **Filings lens,** with windows, conflicts, the banner, fixes and Undo.
5. **Accounting lens,** with bars, the compare outline, IFRS 2 locks and journal entries.
6. **What-if lens,** with termination, change in control, the baseline ghost and admin tasks.
7. **Settings editor.** The dialog, the eight groups, search and "Show only changed", the draft, the impact preview, Apply, Cancel and Undo, and links from each part of the grant strip. Done when the 15 editor wireframe screens match, and the draft tests pass.
8. **Design pass.** Tokens, chip stacking (`lib/layout.js` so labels never collide), keyboard and screen-reader checks, and the 1,100px layout.
9. **Wiki** (7.12). Glossary links in Details, the article dialog with its first ten articles, and the Form 4, Form 144 and W-2 exhibits.
   - Done when every link names a term that exists, every article cites its sources and has Alex's review, and every exhibit value matches the answer key for its scenario.
10. **Ship.** README with assumptions and sources, an About page, GitHub Pages, and a short case study.

---

## 10. Working rules for every session

1. **Start by restating the task and how you'll know it's done:** the tests or answer-key rows it must pass.
2. **Small steps.** One engine function or one component per change, with its tests. No drive-by refactors.
3. **Never invent a rule.**
   - Tax, securities and accounting logic must trace to this brief, the rules doc or the answer key.
   - If a rule you need isn't there, stop and ask. Don't fill the gap from memory.
   - Wiki articles may explain rules beyond this brief, each from a cited primary source (7.12.5). They never change what the engine computes.
   - Every rule result carries a `cite`.
4. **No hard-coded words.**
   - User-facing text goes in `content.json`, and new placeholders go in its `_placeholders` registry.
   - Follow `content.meta.style`.
5. **No hard-coded rule values.** Rates, thresholds, deadlines and holidays live in `rules/`.
6. **Keep the engine pure:** no React, DOM, clock or randomness in `engine/` or `rules/`.
7. **Ask before** adding a dependency, changing the state shape, or changing a convention in section 7.
8. **Tests decide.**
   - Run `npm test` before calling anything done, and report what ran and the result.
   - If an answer-key test fails, fix the code.
   - If you believe the answer key is wrong, say why and stop. Don't edit the expected value yourself.
9. **Keep this brief current.** A new judgment call adds a line to section 7, and a settled open decision moves out of 7.10, in the same change.
10. **Commits:** one change each, with an imperative subject, for example "Add Form 144 trigger with 3-month aggregation".

### Definition of done for any change

- `npm test` passes: unit tests, answer key, invariants and the content check.
- Every new number has a test, every new chip has a citation, and every new string is in `content.json`.
- Every new setting has one registry entry, with a content key and its lens tags.
- There are no console errors or warnings.
- New UI is reachable by keyboard.
- New UI was compared against its wireframe sheet, and differences are noted in the change.

---

## 11. Working notes

Practical know-how for any session, on Alex's laptop or in the cloud. These are how-tos, not rules: section 7 still decides every judgment call.

### Reading the wireframe PDFs

- Every page in `docs/*.pdf` is one full-page JPEG (about 4,320px wide) with an invisible text layer. Text extraction gets the words but loses everything drawn: dots, marks, colors and dashed outlines.
- **To see a page:** `node tools/pdfpage.cjs <pdf> <pageNo> <outPrefix>` writes `<outPrefix>.jpg`. Write it to a scratch folder, not the repo, and open it as an image. Text and marks stay legible when downsized (How It Works sheet 11's dependency-matrix marks read fine).
- **To find a sheet's text:** `pdftotext -layout`, where installed, then search for the sheet's footer, such as "HOW IT WORKS · 22 OF 24". On Alex's laptop it's xpdf 4.06 in Git Bash's `/ucrt64/bin`, its output is Windows-1252 (the "·" reads as `Â·`), and there's no `pdftoppm`, `mutool` or PyMuPDF, which is why `pdfpage.cjs` exists.

### Running the dev server for a preview

- `.claude/launch.json` has one configuration, `dev`: `npm run dev` on port 5173 with `--strictPort`.
- On Alex's laptop, Alex often has their own Vite server running on 5173, and Vite then refuses a second one ("Found another Vite dev process… Pass --bypass-lock"). Don't stop it: it's Alex's. Add a temporary configuration (`npm run dev -- --port 5175 --strictPort --bypass-lock`), preview with it, then stop it and remove the entry.
- Check layouts at 1,100px wide or more (section 3), and reset the viewport afterward.

### Editing content.json

- `src/content/content.json` is written exactly as `JSON.stringify(content, null, 2) + '\n'`. A small Node script can parse it, add keys and write it back without reformatting anything else.
- Every new `{placeholder}` name goes in `_placeholders.<format>.names` (money, money2, shares, date, percent, number, text…), or `tf()` throws.
- `tf()` formats every value it's given and throws on null, so pass only the names the template uses. `tfUsing()` in `lib/text.js` picks them from a larger set of values.

### Sourcing wiki articles

- Articles are drafted from primary sources, not memory (7.12.5). A cloud session's environment must allow www.sec.gov, www.irs.gov and www.ecfr.gov, which are blocked by default.
- The SEC refuses automated clients unless the User-Agent names a contact (a name and an email). A cloud session's privacy guard won't let Claude send Alex's email even with approval, so Alex downloads the SEC files and puts them where the session can read them. IRS and eCFR need no contact.
- eCFR's API needs `Accept-Encoding` (curl `--compressed`). Its reader pages (`www.ecfr.gov/current/title-17/section-230.144`) send automated clients to a block page, but open in a browser; articles link to them.

### Git

- Write source files with LF line endings. On Alex's laptop `core.autocrlf` is on, so git's CRLF warnings on commit are harmless.
- Every push runs the tests in GitHub Actions. Only a passing push to `main` publishes the site to GitHub Pages: https://t8t0-515.github.io/equity-comp-visualizer/
- Work on a branch and open a pull request into `main`. A PR stacked on another branch merges into that branch, not `main`, so point it at `main` and check the base before merging. `gh pr edit --base` can fail on this repo with an error about classic Projects; change the base on GitHub instead, or with `gh api -X PATCH repos/t8t0-515/equity-comp-visualizer/pulls/<n> -f base=main`.
