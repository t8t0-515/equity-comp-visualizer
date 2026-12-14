# Changelog

## Fix: moving a same-day sale (Dec 14, 2026)

With a same-day sale in a blackout or a 10b5-1 cooling-off, "Move sale to…" and the admin's "Suggest…" wrote the sale's own date, which a same-day sale doesn't use (CLAUDE.md 7.11.1), so the conflict stayed after the fix. The fix now moves the exercise date, which the sale follows, and the "Fixed" banner says the exercise moved too ("exercise and same-day sale moved to Apr 26, 2028…"). One Undo step, as before. A sale on its own date is unchanged. Tests: `tests/components/banner.test.js`, a blackout and a cooling-off case.

## Milestone 10: Ship (Dec 10, 2026)

The README, an About page, a check of the deploy, a frozen share-link format, and a case study draft. No open question was settled. Merged with the wiki work on `main`; the README and About page list the wiki among what version 1 covers. `npm test`: 1,043 passed.

- **Share links:** version 1 is fixed. The site was first published with Share on Dec 9, 2026 (70401d6), and the state's shape hasn't changed since. All 203 links that deploy could write (every setting at each option and limit, typed bad values, each view and lens set, a dismissal) still open with today's code. `tests/fixtures/share-links-v1.json` freezes the key tree and 11 links covering today's features (events, durations, IFRS 2, 10b5-1, a value that needs a fix); `tests/state/shareLinkV1.test.js` fails on a change to the shape until `STATE_VERSION` is bumped and a migration added. The brief's section 6 and the comments in `defaults.js` and `migrations.js` now say version 1 is fixed.
- **About page** (`components/About/`): a dialog opened from "About this tool" in the footer. It holds what version 1 covers, what comes next and later (How It Works sheet 16), what the tool simplifies, where the rules come from, how it's built (walkthrough page 21) and what it will never do. The year and withholding rate it names come from the latest year file. Escape and Close return focus to the footer button. Full screen below 1,100px, like the editor. axe-core finds no violations at 1,100 and 1,440px.
- **README:** what the tool does, the scope of version 1, the assumptions from the brief's section 7, the sources, the design documents, how it's built, share links, and how to run and test it.
- **Deploy:** the last push to `main` (b3e0bb0) passed test and build, and `deploy-pages` reported success for https://t8t0-515.github.io/equity-comp-visualizer/. The live site couldn't be loaded from the build container, whose network doesn't allow github.io, so the production build was checked served under `/equity-comp-visualizer/`, as Pages serves it: it loads with no console errors and no outside requests, and every frozen link opens with no notice.
- **Case study:** `docs/case-study.md`, a draft for Alex to edit, with bracketed notes where only Alex can supply the facts.

### Differences from the wireframes

- **No wireframe draws the About page.** Sheet 16 names it ("Said plainly on the About page"); its sections follow sheet 16's columns and page 21's boxes. Sell-to-cover and net exercise appear under "What it simplifies" as Not modeled, not under "Next", since open question 11 is still open.

## Milestone 9: articles reviewed (Dec 10, 2026)

Alex reviewed the ten articles on Dec 10, 2026 and approved them as written (CLAUDE.md 7.12.5). The Form 4 and Form 144 articles were checked in a browser at 1,280 and 1,100px by keyboard: each opens from its link in the Section 16 and Rule 144 articles, with "Back to" and focus on the title; Escape closes it. No sideways scrolling, no console errors or warnings.

## Open question 56 settled (Dec 10, 2026)

Affiliate status after leaving stays 3 months, counted with `addMonths` (CLAUDE.md 7.2.10), though Rule 144(b)(2) says 90 days. No figure changes: the termination keeps "affiliate until Jan 1, 2028", and the Rule 144 article already says the rule counts 90 days.

## Milestone 9, part 6: Form 4 and Form 144 articles, drafted (Dec 10, 2026)

All ten articles of the first batch are now written. Form 4 and Form 144 are drafted from the eCFR texts of Rule 16a-3, Rule 16b-3(d) and Rule 144(h), current to Dec 8, 2026. `npm test`: 1,026 passed.

- **Form 4:** what it reports, when a filing counts as filed, the two-business-day deadline, which transactions need one, and how a 10b5-1 trade is dated. "In this scenario" lists each Form 4 in date order with its due date: Jan 20, 2026, Mar 6, 2028 and Apr 12, 2029 by default; one form for a same-day sale; Apr 30, 2029 after the blackout fix; Jun 3, 2027 for a change in control. After a termination it says the duty ends on the last day.
- **Form 144:** a notice of a proposed sale, the 5,000-share and $50,000 thresholds, filed with the sale order, signed with a good-faith intention to sell. The $64,000 sale needs one; exactly $50,000 doesn't, and the article says why.
- **Still to come, from the SEC's own Form 4 and Form 144 files:** the transaction codes and columns, and the two sample forms. Until then the Form 4 article says its codes aren't explained yet.

## Milestone 9, part 5: articles after a termination (Dec 10, 2026)

Three articles now read correctly after a termination, from Alex's first review pass. `npm test`: 1,018 passed.

- **Section 16:** one Form 4 now reads "files it", not "files them". After a termination it says the Form 4 duty ends with the last day (7.5.8), and names an exercise or sale within six months after it: Rule 16a-2(b) can still cover such a trade, and the tool shows a Not modeled note instead of a Form 4.
- **Blackout:** after a termination, a later sale is free of blackouts because they stop applying, through the end of any blackout under way on the last day (7.5.3). With the Oct 1, 2027 termination that's Oct 25, 2027. The engine's filings results now give that date (`blackoutsEnd`).
- **ASC 718:** a termination stops the expense and reverses what never vests: $7,773 booked, $7,580 kept, $193 reversed. Straight-line with a 5% estimate reverses nothing (7.6.13), and says so. Sources add IFRS 2.20.
- **`tfUsing`** now passes `count` to a plural whose words don't show it.

## Milestone 9, part 4: the W-2 exhibit (Dec 10, 2026)

The Form W-2 article now ends with a sample W-2 filled from the scenario (CLAUDE.md 7.12.6). `npm test`: 1,011 passed.

- **The form:** an HTML recreation with the 2026 Form W-2's box titles: identity boxes a to f reading "Sample", and boxes 1 to 6 and 12 (code V) with what the exercise adds. "Sample, not a filing" is on its face. The 2026 Form W-2 is added to the article's sources.
- **Beside it,** each filled box's words in the form's order, then the notes: rates projected from 2026 when the exercise year has no file, and what the sample leaves out.
- **Section 8 figures:** $30,000 in boxes 1, 3, 5 and 12; $6,600, $1,860 and $435 withheld. After a termination with an exercise on Dec 1, 2027: $24,990, and $5,498, $1,549 and $362. Past the wage base, boxes 3 and 4 add nothing; with Additional Medicare on, box 6 reads $705 and names the $270.
- **No form to show:** with no exercise, for a director or consultant, with an input error, or when withholding isn't modeled, the exhibit says why instead.
- **Articles fixed on the way:** the Spread and W-2 articles said "No exercise is planned" when the exercise's withholding wasn't modeled; they now say it isn't modeled and show no number. The W-2 article's withholding now says when its rates are projected (7.2.13).
- **Checked in a browser** at 1,280 and 1,100px: the form and its words sit side by side, nothing scrolls sideways, nothing in the form takes focus, and there are no console errors or warnings.

## Milestone 9, part 3: articles, second batch (Dec 10, 2026)

Three more articles, so eight of the ten are written. `npm test`: 997 passed.

- **Blackout**, from Regulation S-K Item 408(b) and Regulation BTR Rules 100 and 101 (eCFR, current to Dec 8, 2026). A quarterly blackout is company policy; the article says so, and sets apart Regulation BTR's pension-plan blackout, which is law.
- **Fair value** and **ASC 718** say only what CLAUDE.md 7.6 settles, citing its paragraphs without links: the FASB Codification and IFRS aren't free to read, and the rules doc has no accounting rules. 7.12.5 now says so.
- **In this scenario:** the Mar 15 – Apr 25 blackout and Apr 26 reopening; $4.55 an option over 6.08 years, $18,200 in all; the $9,100 booked at exercise and the $4,389 excess, to income tax expense under US GAAP and equity under IFRS. A shortfall reads as one.
- **Tests:** every article renders in both views with no markup or empty placeholder, and lists every source.
- **Still waiting:** Form 4 and Form 144 need the SEC's forms and instructions.

## Milestone 9, part 2: articles, first batch (Dec 10, 2026)

"Read the full article" on a glossary entry opens a longer article in a dialog (CLAUDE.md 7.12.4 and 7.12.5). Five of the ten articles are written, from the IRS and eCFR texts. `npm test`: 993 passed.

- **Articles:** Spread, Form W-2 and code V, Section 16, Rule 144, and 10b5-1 plans. Each has five parts: what it is, when it applies, in this scenario, what this tool simplifies, and sources, with the date they were checked.
- **Sources read for this batch** (Dec 10, 2026; eCFR current to Dec 8, 2026):
  - Treas. Reg. §1.83-7, Rules 16a-1, 16a-2, 16a-3, 16b-3, 16b-6, 10b5-1 and 144.
  - The 2026 W-2 and W-3 instructions, Publications 15-B (2026) and 525 (2025), and the 1099-MISC and 1099-NEC instructions.
- **In this scenario:** filled from the results, in the view's voice, with the section 8 figures: the $30,000 spread and $50,000 basis, the W-2 boxes and withholding, the three Form 4s, the $64,000 sale's Form 144, and the 10b5-1 cooling-off through May 30, 2029. With an input error it shows no numbers. Tests check that both views give the same numbers.
- **The dialog:** links to a term with its own article open it in the dialog, with "Back to"; other terms close it and open their entry in Details. Escape closes it, and focus returns to the button that opened it. Sources open in a new tab, and say so to a screen reader. At 1,100px it goes full screen.
- **Content checks:** each article belongs to a glossary term, has every part, cites sources that link only to sec.gov, irs.gov or ecfr.gov over https, names its checked date, and never cites the brief.
- **Brief:** 7.12.4 adds how links and focus work in the dialog; 7.12.5 says article text never cites the brief. Section 11 notes the SEC's contact requirement and eCFR's quirks.
- **Open questions 56 and 57:** Rule 144 says 90 days where 7.2.10 counts 3 months, and no IRS text in hand names a non-employee's option spread on Form 1099-NEC.
- **Checked in a browser** at 1,280 and 1,100px, by keyboard: the article opens from the entry, links move between articles and back, a term with no article opens in Details, and Escape returns focus. Nothing scrolls sideways; there are no console errors or warnings.
- **Not yet written:** Form 4 and Form 144 need the SEC's forms and instructions; Blackout, Fair value and ASC 718 come next.

## Milestone 9, part 1: glossary links (Dec 10, 2026)

Terms in Details text open their glossary entries, as How It Works sheet 15 planned ("each underlined term opens its entry"). Built to CLAUDE.md 7.12.2 and 7.12.3, settled in this change's decision round. `npm test`: 969 passed.

- **Brief:** section 2 adds the wiki to v1 as milestone 9, and Ship moves to 10. 7.12 records the decisions, section 3 allows links out to official sources, 10.3 lets articles explain rules from cited primary sources, and section 11 notes the hosts a session needs for sourcing.
- **Links:** marked by hand in `content.json` as `[[Term]]` or `[[Term|other words]]` (`lib/links.js`). 103 links: 80 in Details topics and spine markers, 23 between glossary entries. Each links a term's first mention only. "Window" is linked only where it means the exercise window after leaving, never pre-clearance's "open window".
- **Glossary entries in Details:** the term, "Glossary · {lens}", its definition with its own links, and "Back to {topic}". A link inside an entry keeps the first topic for "Back to". Opening one is a selection: it isn't an Undo step, isn't saved in the link, and doesn't move the lens focus. Keyboard focus moves to the heading.
- **Settings editor:** glossary matches in search get "Open in Details" (the milestone 7 note said Details had no glossary topics yet).
- **Content checks:** links sit only in Details text and glossary entries, are well formed, name a term that exists, aren't repeated within one topic's wording, and no entry links to itself.
- **Checked in a browser** (headless Chromium at 1,280px, scripts not in the repo): by keyboard, a Details link opens its entry, a link inside the entry opens the next, and "Back to" returns to the topic. The lens focus and the address bar don't change. "Open in Details" closes the editor and opens the entry. No `[[` shows anywhere, and there are no console errors or warnings.

### Differences from the wireframes

- **Sheet 15 draws the glossary as a page;** the tool shows each entry in Details (7.12.3). No wireframe shows the entry in Details.

## Milestone 8: Design pass (Dec 10, 2026)

Labels that never collide, the 1,100px layout, design tokens, and keyboard and screen-reader checks. Settles open questions 40 and 43. `npm test`: 945 passed.

- **Brief:** 7.8.15 records the layout and accessibility conventions. Section 5 adds `Timeline/measure.js`.
- **Labels never collide:** spine labels, what-if labels, band chips and the exercise prompt are sized from their text, measured with a canvas in the page's font (`Timeline/measure.js`), with a length estimate in tests. Spine labels stack into as many lines as they need, where they used to stop at two and overlap ("Fully vested" ran into "Expires" at 1,100px). The placement is pure, in `lib/layout.js`.
- **Spans and windows:** a what-if window's words sit after its bar, or before it when they'd run off the end ("90-day exercise window · closes Oct 30, 2028" was cut off). Every span is packed with its words, and trading windows stop at the ends of the axis.
- **1,100px:** the tooltip of a right-hand lens button opens leftward; hidden, it had made the page 1,152px wide and scroll sideways.
- **Tokens:** every color, shadow and the dialog's backdrop in `app.css` is a token. New tokens: the What-if card border, the search highlight, three shadows and the backdrop. `tests/components/tokens.test.js` checks the brief's palette and WCAG AA contrast for every lens, banner and text pair.
- **Screen readers:** the editor's text fields and selects are named by their labels (they weren't), side panel headings no longer skip a level, a lens button's name starts with its visible words ("Filings 1 conflict · in focus"), and the What-if comparison table's corner header is named.
- **Keyboard:** a selected chip, bar or window, or a pressed segment, keeps the focus ring when focused (its own ring used to replace it).
- **Grant strip:** the holder phrase outlines only the segment that changed, as sheets 19B and 19E show: "Employee, not an insider" beside a plain "public", and "Non-employee director" beside a plain "Section 16 · affiliate · public" (open question 40).
- **Checked in a browser** (headless Chromium, scripts not in the repo):
  - Every answer-key scenario, in both views, with three sets of open lenses, at 1,100, 1,160, 1,280 and 1,440px. At 1,100px every open lens was also put in focus. Nothing overlaps, leaves its track, is clipped or scrolls sideways, and the header doesn't wrap.
  - The Settings editor, every group, in both views at 1,100 and 1,440px.
  - axe-core 4.14 on all 186 scenario pages, a selected chip and the editor (with and without a search): no violations.
  - Rendered text contrast: every failure was an inactive control.
  - Tab reaches every control except those skipped on purpose (`tabindex="-1"`: the inactive panel tab and read-only values), and each shows the focus ring.

### Differences from the wireframes

- **Spine labels can take three lines or more** where dates crowd. The sheets draw one or two.
- **A what-if window near the end of the axis** puts its words before the bar. The walkthrough (page 11) shows them after it, which there would run off the end.
- **Inactive controls** (a blocked lens button, "Next" options, a dimmed group during search) keep the light gray the sheets draw, below AA contrast. WCAG exempts inactive controls.

## Milestone 7: Settings editor (Dec 10, 2026)

The Settings editor: one dialog with every setting in eight groups, opened from any part of the grant strip. It edits a draft, previews the impact by lens, and applies every change as one Undo step. Built from the Settings editor design doc, Settings editor screens 1 to 7 and groups sheets 1 to 8. `npm test`: 931 passed.

- **Brief:** 7.11.8 records the editor's judgment calls: change counts, the impact preview's values, notes under fields, read-only rows in the Participant view, search, the note after Apply and where the editor opens from. Section 4 adds fixed and derived rows (`read`) and editor-only rows (`panel: 'none'`). Section 5 lists the new files.
- **Registry:** fixed and derived rows join it under `fixed.` and `derived.` paths, never written to state: the year's payroll rates, the Form 4 deadline, the Form 144 thresholds and the Rule 144 lookback (fixed), and expiration and fair value (derived). The vehicle is an editor-only select with ISO to ESPP marked "coming later". Switches worded as questions read Yes or No. The side panel's Rule 144 lookback row now comes from the registry. The new rows' lens tags join `dependency-matrix.json`, each citing its groups sheet.
- **The draft** (`SettingsEditor/draft.js`): opening copies state; every edit reruns `compute(draft)` 150 ms after typing stops. Apply writes one change map, one Undo step, and equals the same changes made one at a time (`tests/fields/editor.test.jsx`). Cancel and Escape ask first when the draft changed. "Edit as Administrator" switches the view and keeps the draft.
- **The impact preview** (`SettingsEditor/impact.js`): Tax, Filings, Accounting and What-if cards list only what differs, old → new, with conflicts and warnings cleared or new, then "9 values change · 1 date moves · 1 conflict clears". Input errors hold the preview ("The impact preview waits until every field is valid") and turn Apply into "Fix 1 error to apply". Notes under fields show a conflict where its fix would go ("Falls in the blackout, Mar 15 – Apr 25") and say when the draft clears it.
- **Groups and rows** (`SettingsEditor/editorModel.js`): the group list with summaries, change and error counts, and "View only" on Accounting for the participant. Each row shows its default or "Default: 2,000" with Reset, its lens tags ("Every band" when it moves all five), and its lock with "Your choice, kept". Company settings sit under "Set by the company · read-only in this view" in the Participant view ("From the plan" for What-if), and the vesting group shows a live summary ("1,000 vest on Jan 15, 2027, then 83 or 84 a month. Fully vested Jan 15, 2030.").
- **Search and Show only changed:** search matches labels, hints and glossary terms across all groups, read-only rows included, highlights the match, and counts matches in the group list ("Form 144" finds Affiliate, the Form 144 thresholds and the Rule 144 lookback).
- **The main screen:** each part of the grant strip, the What-if pill and the administrator's accounting pill open the editor at their setting; "Edit scenario" opens it at the grant date. The banner's open buttons ("Try a 10b5-1 plan", "Adopt earlier", "Extend the window") now open the editor at their setting, as 7.11.2 describes, where they went to the side panel before. After Apply a green note says what changed, with Undo and Edit again. Open bands that moved read "Updated", and closed lenses get a dot with "band changed". Focus returns to whatever opened the editor. Below 1,100px the dialog goes full screen.

### Differences from the wireframes

- **Screen 2 makes two changes, not three:** with "Sell all exercised shares" on (CLAUDE.md 7.11.1), the shares sold follow the shares exercised, so moving the exercise to 2,083 and the sale to May 1, 2029 is two changes. Screens 1 and 2 draw a "Shares sold" field; the build shows the switch.
- **The header chip** always reads "N changes from the defaults". Screen 6 reads "1 change".
- **Screen 5:** "Under the Social Security wage base" and "Wages over $200,000 this year" are company settings (7.11.4), so they show under "Set by the company", not with the participant's estimates.
- **Screen 6's accounting card** lists expense by fiscal year (2026 $4,372 → $9,460, per 7.9), where the screen lists "2026 expense, front-loaded", "Q2 2027 expense" and "Expected at grant, 5% a year forfeiting", and the note "Trued up as options vest". The card note reads "Expense unchanged" only when no year's expense moves.
- **Screen 4's note** lists each setting old → new ("Shares exercised 2,000 → 2,083 · Sale date Apr 10, 2029 → May 1, 2029. Clears the blackout conflict."), where the screen writes it as prose.
- **Screen 7:** glossary matches have no "Open in Details", since Details has no glossary topics yet. The Rule 144 lookback's hint is screen 7's "Form 144 still applies after leaving", not groups sheet 8's "Affiliate status after leaving".
- **Groups sheet 4:** the fiscal year end stays in Filings, as 7.11.6 places it. The holder's summary line is the strip's ("Section 16 officer · affiliate · public").
- **Groups sheet 6:** Company duties come before Trading, the side panel's order. The window days are two rows under More, and on sheet 7 volatility, risk-free rate and dividend yield are three rows, where the sheets draw one row with several inputs.
- **Groups sheet 8's footer line** ("Adds a termination: 2,334 options forfeited, window closes Dec 30, 2027") isn't built; the What-if impact card shows the same values.
- **Discarding a changed draft** asks in a small panel inside the dialog. The design doc says only that it asks first.

## Milestone 6: What-if lens (Dec 10, 2026)

The What-if lens in both views: termination and change in control as event cards, the band with the baseline ghost and the vesting stop, the plan conflicts a what-if breaks with their fixes, the bottom panels, Details topics and the grant strip pill. Built from How It Works sheets 10, 11, 14 and 23, Participant vs Admin screens 4 and 8, and walkthrough pages 11 to 17. `npm test`: 886 passed.

- **Brief:** open questions 18, 19, 20 and 28 settled with Alex and recorded as CLAUDE.md 7.3.4 (only a termination without cause is a qualifying termination), 7.7.5 (cash-out and cancel are Not modeled) and 7.11.7 (what a what-if breaks). 7.8.14 records the band and panel choices. Sections 4 and 6 add the duration control, the event field templates and their limits.
- **Engine:** an exercise after the window is a stage-7 conflict (`exerciseAfterWindow`), and so is exercising more than the events leave (`exerciseMoreThanVested`). A change in control on or before the exercise skips stage 2's vested checks, since acceleration can change them. `exercisableOn` says what can be exercised on a date. The participant's fix writes the window's close date and every kept option ("Exercise 1,666 by Dec 30"). The administrator gets "Add to the notice" (Next), "Extend the window" and "Try a 12-month window". The lapse warning plans or raises the exercise.
- **Settings:** the What-if settings join the registry (group `wi`): show the baseline, the three exercise windows as durations that keep their unit, extend the window, and acceleration with its window. Events are cards drawn from `eventFields` templates, with an "+ Add event" menu that shows the seven later events dimmed with "Next". Each card states its result ("Keeps 1,666 vested · forfeits 2,334 · window closes Dec 30, 2027 · affiliate until Jan 1, 2028").
- **Band** (`Timeline/whatIfBand.js`): purple diamonds under the spine, the cancelled baseline dashed and struck through, the vesting row cut short on the last day with the forfeited rest dashed, the acceleration tick, and the window drawn from the last day to its close. With no events the band offers quick-add buttons, a stock split marked Next. Participant chips speak to the person, administrator chips to the work and the 280G flag.
- **Bottom panels:** "Baseline vs. with termination" (4,000 → 1,666 vested, 0 → 2,334 forfeited, Jan 15, 2036 → Dec 30, 2027, $40,000 → $16,660) and "Administrator tasks", a dated list from the termination or closing to the end of the lookback, or "No what-if tasks".
- **Details:** the post-termination window (with "Try a 12-month window" where it would reach the exercise), no window after a termination for cause, the double trigger and the protection window (each with "Try a single trigger"), the acceleration in a deal, extending the window, forfeiture accounting, and "More on this" links to the ISO comparison, unvested options at each event, and affiliate status after leaving.
- **Grant strip:** a purple "What-if: termination Oct 1, 2027" pill, or "What-if: 2 events", and the plan the event cancels dimmed and struck through.
- **Section 8 figures on screen:** termination Oct 1, 2027 keeps 1,666, forfeits 2,334, window closes Dec 30, 2027, affiliate until Jan 1, 2028, reversal $193; exercise Dec 1, 2027 withholds $7,409 with $1,911 employer FICA and a $3,656 excess tax benefit; change in control Jun 1, 2027 with $6,254 booked before closing and the conversion Form 4 due Jun 3; let go Sep 1, 2027 accelerates 2,417 with the window closing Nov 30, 2027; let go Aug 1, 2028 falls outside the protection window.
- **Fixed in passing:** `setPath` turned an array into an object when writing a path inside it (`events.0.date`).

### Differences from the wireframes

- **The fix date:** "Exercise 1,666 by Dec 30" writes Dec 30, 2027, the date its button names, not the walkthrough's Dec 1 (CLAUDE.md 7.9).
- **Event cards:** the administrator sees the full card (last day, reason, window and result), as the participant does. Page 13 draws a compact card. The reason is a select rather than a segment, which didn't fit four reasons in the side panel.
- **Prices** in panel notes show cents ("At $25.00", "the $30.00 deal price"), as per-share prices do everywhere (7.1.5). The walkthrough writes "$25" and "$30".
- **Administrator tasks** are sorted by date, so "Cancel anything still unexercised" (Dec 30, 2027) comes before the lookback (to Jan 1, 2028); sheet 11 lists them the other way. The recognition task reads "the rest of the cost", from `content.json`, where page 17 says "the replacement awards' cost".
- **"Add to calendar"** (Participant vs Admin screen 8) isn't built: it doesn't change state, and exporting a calendar waits on open question 22.
- **"Send the window notice"** shows in the administrator's side panel, dimmed with "Next", since the tool sends nothing.
- **Two events close together** put their diamond labels on two lines, so they never overlap.

## Milestone 5: Accounting lens (Dec 10, 2026)

The Accounting lens in both views: its settings with the IFRS 2 locks, the quarterly bars with the compare outline, its chips, its bottom panels with the journal, and its Details topics. Built from How It Works sheets 6, 9, 11, 23 and 24, Participant vs Admin screens 3 and 7, and the Walkthrough. `npm test`: 822 passed.

- **Brief:** 7.8.13 records the even-quarter caption, the journal's default quarter, the compare outline and what "Explain in plain language" changes. Section 5 lists the new helper files. Open questions 54 (a typed expected term) and 55 (plain language for administrators) are new.
- **Settings:** the ten Accounting settings join the field registry (group `acct`), with lens tags checked against sheet 11 and Settings editor groups sheet 7. The Lattice model and a typed expected term show dimmed with "Next". The corporate rate is borrowed from Tax, read-only, with "Change in Tax". Participants see the standard and model read-only, the plain-language switch, a summary ("Spread over 4 years, evenly") and the fair value box, with "Switch to Administrator".
- **Locks** (stage 3): under IFRS 2, attribution and forfeitures show as locked fields ("Graded", "Estimate") with "Locked by IFRS 2" and the reason, and the 5% rate appears. `engine/locks.js` adds `activeLock` and `effectiveValue`, so a field reads the forced value without it being saved. Switching back to US GAAP brings back the reader's own choices.
- **Engine:** a reversal under estimated forfeitures now cites the true-up rule (ASC 718-10-35-3, or IFRS 2.20) instead of "forfeitures as they occur".
- **Band** (`Timeline/accountingBand.js`): one bar per fiscal quarter, as keyboard buttons that open the quarter's straight-line vs. graded topic. Administrators see the other attribution as a dashed outline and a legend; participants see the even-quarter caption. Chips: fair value, the true-up at the first vest under an estimate, cost booked to date and the reversal on a termination or closing, the excess tax benefit (or shortfall, or the IAS 12 equity effect under IFRS), no reversal on expiry, and replacement awards (Not modeled). Under IFRS 2 the band notes the lock and the one fair value (7.6.14).
- **Bottom panels:** for the participant, "Your value vs. the company's cost": $18,200 of expense (4,000 × $4.55, fixed at grant) against $30,000 of income (2,000 × $15.00). For the administrator, journal entries: the selected quarter's expense and deferred tax, then the reversal, the exercise and any expiry write-off.
- **Details:** topics for every Accounting chip and bar, with values from `DetailsPanel/accountingValues.js`. Under IFRS 2, "Why graded is locked" offers "Switch the standard to US GAAP", one Undo step.
- **Section 8 figures on screen:** Q1 2026 $947; Q2 2027 $1,133 (graded $1,258); Q4 2027 $1,146 with deferred tax $241; the exercise entries (Cash $20,000 + APIC $9,100 / $29,100; Taxes payable $6,300 / DTA $1,911 + income tax expense $4,389); on a termination Oct 1, 2027, the $193 reversal, $40 deferred tax reversal and the $1,592 write-off if the 1,666 expire.
- **Fixed in passing:** a borrowed field's element id replaced every character with a dash (`/./g` for `/\./g`), so two borrowed fields could share one id. Day counts in the forfeiture math read "1,461", not "1461".

### Differences from the wireframes

- **Figures:** Q2 2027 is $1,133 and the termination's deferred tax reversal is $40, not $1,134 and $41 (CLAUDE.md 7.9).
- **Chips** (fair value, excess tax benefit, and the termination's reversal) sit on their own row under the bars, so a label never covers a bar. Screen 7 draws the band without chips. The design pass (milestone 8) may revisit this with `lib/layout.js`.
- **The journal** follows the selected bar. Screen 7 keeps Q4 2027 in the journal while Q2 2027 is selected. With no bar selected, the build shows Q4 2027, the last quarter before the exercise (7.8.13).
- **The bars** have no y-axis maximum label (screen 7's "$2,700"). Each bar's amount is in its accessible name and in Details.
- **"Export CSV"** (screen 7) isn't built: sheet 16 lists it as Next (open question 22).
- **Percent settings** show without trailing zeros: the risk-free rate reads "4%", not "4.00%".
- **Expected term** is a select (Simplified, or Typed with "Next"), with "6.08 years, by the simplified method" as its hint. Screen 7 draws a text field reading "6.08 yrs". A typed term waits on open question 54.
- **Participant side panel:** the registry fields come first (Standard, Valuation model, Explain in plain language), then Spread over and the fair value box. Screen 3 puts the switch last, after the fair value. Each field also shows its hint, and the fair value box adds "× 4,000 = $18,200 to expense".
- **The corporate rate** shows at the end of the Accounting side panel, read-only with "Change in Tax", because Settings editor groups sheet 7 lists it in the Accounting group. It belongs to Tax (section 6). Screen 7 leaves it out.


## Milestone 4: Filings lens (Dec 9, 2026)

The Filings lens in both views: its settings, its band with the proxy and trading-window rows, the conflict banner with fixes and Undo, its bottom panels, and Details topics for Filings chips and the spine markers. From How It Works sheets 5, 8, 11, 12, 21 to 24 and Participant vs Admin screens 2 and 6. `npm test`: 770 passed.

- **Brief:** questions 12 to 15 and 51 settled with Alex and recorded as CLAUDE.md 7.5.5 to 7.5.8 and 7.8.12. 7.11.6 records where holder status lives. Open question 53 (trading window day limits) is new.
- **Settings:** the Filings settings join the field registry (group `fil`), with lens tags checked against sheet 11. Section 16 and Affiliate live in the holder group (Scenario tab). Turning Section 16 on turns Affiliate on in the same Undo step (`links`). The Filings side panel shows both read-only with "Change in Scenario".
- **Engine:** proxy rows dated 120 days after the fiscal year end, the Item 402(x) check against the 10-Q and 10-K dates, the Form 144 status (required, below the thresholds, or no longer an affiliate), and a Not modeled finding for a trade within 6 months after leaving (Rule 16a-2(b)).
- **Band** (`Timeline/filingsBand.js`): Form 4s with their due dates and codes, Form 144, the 10b5-1 plan, officer and affiliate status after leaving, the admin-only Item 402(x) and proxy rows, and the shaded blackouts, with the one a sale lands in marked red.
- **Conflict banner** (`ConflictBanner/`): conflicts before warnings; the first in full, the rest as one-line rows; one-click fixes that change state; "Fixed" with Undo, fading after 6 seconds; dismissals in `ui.dismissed` with "Show again" in Details. The lens button shows a red conflict count even when closed, and the conflicted spine marker turns red while the lens is open.
- **Bottom panels:** "Your filing calendar" for the participant, with the red "in a blackout" tag, and "Compliance checklist" for the administrator.
- **Details:** topics for every Filings chip and window. The grant, cliff, exercise, sale, fully vested and expiration markers are clickable, with "On this date" listing the open bands' chips. The vesting row's Not modeled line is clickable. Selecting a marker doesn't move focus.
- **Section 8 figures on screen:** Form 4 due Jan 20, 2026, Mar 6, 2028 and Apr 12, 2029; Form 144 required ($64,000); the blackout conflict and its fix to Apr 26, 2029 with the sale's Form 4 due Apr 30; 10b5-1 cooling-off through Mar 8, 2029 (adopted Dec 8, 2028) and through May 30, 2029 with first sale May 31 (adopted Mar 1, 2029).

### Differences from the wireframes

- **Lens settings:** Section 16 and Affiliate show read-only in the participant panel with "Change in Scenario". Screen 2 draws them as checkboxes (CLAUDE.md 7.11.6).
- **Proxy dates:** chips and checklist rows use the 120-day date (Apr 30, 2027) instead of "Spring 2027" (7.5.6). The proxy sub-row reads "After each fiscal year", not "Filed each spring".
- **Compliance checklist:** no checkboxes. Ticking a task isn't part of the scenario, so it waits for a decision on where task state would live.
- **"Try a 10b5-1 plan" and "Adopt earlier"** go to the field in the Filings side panel. They open the Settings editor once it exists (milestone 7).
- **Trading windows** are drawn at their real date spans rather than as evenly spaced squares.
- **Omitted actions:** "Read the policy rule" (screen 2) and "Preview the table row" (screen 6) don't change state, so they aren't buttons. Their topics' rule lines name the source instead.
- **Banner:** with several findings, the first shows its short form with a pager to the next; screens show only one finding.


## Milestone 3: Tax lens (in progress, Dec 9, 2026)

The Tax lens in both views: its settings, its band under the timeline, its bottom panel and its Details topics, from How It Works sheets 5, 7, 12, 18, 22 to 24 and Participant vs Admin screens 1 and 5. `npm test`: 702 passed.

- **Settings** (sheets 5 and 18):
  - The ten Tax settings join the field registry, each with its owner, its lens tags and the view whose panel shows it (`panel`, from sheet 5's "Shown in").
  - The federal bracket and long-term rate are picked from lists in the year file (CLAUDE.md 7.4.10). Rates named in labels and hints come from the exercise year's file.
  - A flat state rate is 0% to 15%, or empty for none (question 49). Aggregate withholding shows dimmed with "Next" and can't be picked (question 10).
  - The Lens settings tab draws the lens in focus from the registry, with its note beneath. A field that needs a fix shows in either view. With two or more bands open, small lens tabs move focus.
  - The panel opens on Lens settings and follows the lens in focus (question 36). A link to a Tax field opens its lens.
- **Band** (sheets 7 and 22): `Timeline/taxBand.js` pins every tax moment to its date, and `Timeline/Band.jsx` draws it under the vesting row.
  - Participant: no tax at grant or vest, the income, the gain or loss, the time-held bracket, and the W-2 (or 1099-NEC) and 1099-B.
  - Administrator: nothing to withhold, withholding, employer FICA, the deduction with its 162(m) note, the W-2 to furnish, and no company tax at sale. A director or consultant gets the 1099-NEC instead.
  - With no exercise planned, the two dashed "No tax" chips and a prompt that opens the exercise fields (22G).
  - Not modeled (sell-to-cover, net exercise, crossing $1M or $200,000, a year with no rules file): a hatched mark at the exercise, a note naming what's left out, and no numbers. A model error replaces the band.
  - A note under the band names the years whose rates are projected (CLAUDE.md 7.2.13, question 50).
  - Chips stack so none collides (`lib/layout.js`). Clicking a chip selects it and gives the lens focus; clicking the band label gives it focus.
- **Bottom panels** (sheet 23): left of Details, following the lens in focus.
  - Participant (`panels/participant/tax.js`): "Where the money goes", adding to the net, then the cash needed and the long-term tip or the loss note.
  - Administrator (`panels/admin/tax.js`): the W-2 boxes for the exercise, or the 1099-NEC panel.
  - Both repeat the band's projected note in a footnote.
- **Details** (sheet 24): `DetailsPanel/details.js` opens the selected chip's topic, with the eyebrow in the lens color, Show the math, facts, what isn't modeled, the common mistake, and the rule line. A rate topic's rule line names its year file, or the year it's projected from. A chip with no topic explains itself from its own words and cite. With nothing selected, Details suggests three chips of the open bands (CLAUDE.md 7.8.9). Escape clears the selection.
- **Engine:** the tax stage says what a short-term gain would owe on the first long-term day (`sale.longTermAlternative`), so the tip's $2,380 comes from the engine (section 8).
- **Brief:** CLAUDE.md 7.8.11 (time held, rounded to the nearest month); 7.4.9 and 7.4.10; the state rate limit in section 6; 7.2.13's lens labeling; and the new files in section 5.

### Differences from the wireframes

- **Lens settings:**
  - The participant panel lists the employer's settings first, then the holder's estimates, in group order. Sheet 18A interleaves them.
  - Sheet 5 shows "Wages over $200,000" in both views, and the build follows it; sheets 18A and 18B leave it out.
  - The state rate is a percent field that reads "None" when empty. Sheet 18A shows a select.
  - The Social Security base and Additional Medicare are read-only for participants (CLAUDE.md 7.11.4). Sheet 18A draws them as checkboxes.
- **Chip words** come from content.json, which matches sheet 22A and screen 5: "By Jan 31, 2029" under the W-2, "Counts toward the 162(m) cap", "The broker issues the 1099-B". Sheet 7's catalog shows older sub-lines ("Box 12 code V", "Check the basis", "To the employee").
- **Chip positions:** chips are centered on their dates and stacked by rule. Sheet 22A places them by hand, so rows differ. The final layout is the design pass (milestone 8).
- **The empty band's prompt** follows 22G: "Nothing is taxed until you exercise. + Plan an exercise". It replaces content's "Plan an exercise to see the tax." The administrator's wording is new.
- **Money card:**
  - Prices show cents ("2,000 × $10.00"), per CLAUDE.md 7.1.2. Sheet 23 shows $10 and $32.
  - The cash needed shows on every card, with the long-term tip or the loss note after it. Sheets 23C and 23D show only the tip or the note.
  - The cash and loss lines use content.json's wording, as on screen 1, not sheet 23's.
  - A flat state rate is its own line under the net, tagged "Not in the net", because the engine leaves it out of the net (CLAUDE.md 7.4.6). No sheet shows it.
  - A director or consultant gets "Federal tax at filing (32%)" instead of the withholding rows, and a note that self-employment tax isn't counted (question 52). No sheet shows the participant side.
- **Details:**
  - Spine markers aren't clickable yet, so the suggestions come from the band chips, not sheet 24A's "Exercise · Mar 2, 2028" and "Form 144" (question 51).
  - The W-2 chip opens "The withholding gap"; no sheet names its topic.
  - The state note under the band opens "State tax: a flat estimate", whose button removes the rate.
- **Not built until their milestone:** the conflict banner and red counts (milestone 4), the Settings editor (milestone 7).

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
