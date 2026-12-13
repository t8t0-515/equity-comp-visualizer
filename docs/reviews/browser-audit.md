# Browser audit (Dec 13, 2026)

Scheduled review, report only. Nothing in `src/`, `tests/`, `CLAUDE.md`, `CHANGELOG.md` or `content.json` was changed. No screenshots are committed.

## What was on main

`CHANGELOG.md` lists milestones 0 to 9 on main (HEAD `3a740a8`, the merge of PR #10): engine, interface, Tax, Filings, Accounting, What-if, Settings editor, design pass, and the wiki's glossary links, ten articles and the W-2 exhibit. Milestone 10 (ship) is not started. The Form 4 and Form 144 sample exhibits and the Form 4 transaction-code explanation are still "to come" in the changelog, so they weren't audited.

## How it was run

- `npm ci`, then `npm run dev -- --port 5173`, driven by Playwright and the preinstalled Chromium from scripts outside the repo. Playwright was not added to `package.json`.
- **Viewports:** 1400x1000 for the full pass, 1100 wide for a second full pass, and 1100/1130/1160/1250/1360/1400 for the header.
- **Crawl:** both views x 14 lens combinations (4 single, 6 pairs, 4 triples) x 2 widths. Every timeline marker, chip and bar was clicked and Details was read (about 1,900 clicks). Every click gave a non-empty Details topic. No click failed.
- **Scenarios loaded through share links built from `answer-key.json`:** default, termination Oct 1, 2027, same-day sale, change in control Jun 1, 2027, both views. Spot figures checked: default $30,000 / $8,895 / $29,473 / $28,895; termination $7,773 booked, $193 reversed, 1,666 kept, window Dec 30, 2027, cash $16,660; same-day net $18,105, no Form 144, Form 4 M and S due Mar 6, 2028, 1099-B by Feb 15, 2029; change in control $6,254 booked; Q2 2027 $1,133 straight-line and $1,258 graded. All match the answer key.
- **Flows:** input error, Fix button, Undo, Reset, Keep-warning pager, Settings editor (open, preview, Ctrl+Enter apply, Undo, Esc), wiki (glossary link, article dialog, Esc), Add event menu, unreadable and unknown-version links.
- **Automated checks:** a Tab walk of the 3-lens default page (94 stops); the accessibility tree; computed text contrast for every visible text node in four states.

## Results that passed

- **Console:** no errors or warnings in any run.
- **Layout:** no horizontal scroll at 1,100px. No overlapping chips, markers or bars in any of the 28 states at either width.
- **Header (7.8.10):** height is 77px at every width from 1,100 to 1,400, including with Reset and "Changed since the shared link" showing. It never wraps.
- **Keyboard:** all 94 Tab stops show a visible ring. The editor opens with focus in its first field and Esc returns focus to "Edit scenario". The article dialog puts focus on its title and Esc returns it to "Read the full article".
- **Names:** every button and control has an accessible name. Bars read "Q2 2027: $1,133". Switches are named by their labels. Conflict counts are in the lens button names.
- **Contrast (AA):** the only failures are inactive controls (ISO to ESPP tabs, the blocked What-if button, "Next" labels, dimmed "Send the window notice"). CHANGELOG milestone 8 lists these as a WCAG 1.4.3 exemption.
- **Color alone:** lens buttons, conflict counts, strike-through baselines, dashed outlines and the "needs a fix" pill all carry words or shapes.
- **Banners:** conflict before warning, one in full with a pager (7.8.7). The admin pre-clearance wording and the single "Suggest Apr 26" fix match 7.5.7.
- **Details never blank (7.8.9):** with nothing selected it offers three suggestions, and every click in the crawl produced a topic.
- **Links:** an unreadable link and an unknown-version link both reset to the example with a notice.

## Findings

Severity: bug, accessibility, wireframe difference or polish. "Confidence" is how sure I am that this is a defect, not how sure I am it happened.

### Bugs

**B1. A stale "Fixed" note survives Reset and contradicts the screen.** Bug, Participant and Administrator, Tax or Filings.
- Steps: open the default example, press "Move sale to Apr 26", then the header's "Reset".
- Expected: Reset returns to the default example (7.11.3). The "Fixed ... fades after a few seconds" note (7.8.7) describes a change that no longer exists.
- Happened: for about 5 seconds the banner shows "Fixed: sale moved to Apr 26, 2029. The blackout conflict is cleared ... Undo" directly above the blackout conflict, and the strip already reads "Sell at $32.00 · Apr 10, 2029". What its "Undo" does in that state was not tested.
- Confidence: high.

**B2. During an input error the conflict banner stays live and undimmed.** Bug (minor), Participant, Tax.
- Steps: Scenario tab, type 9000 in "Shares exercised".
- Expected (7.8.8): the bad value stays in the field, and "the rest of the screen keeps the last valid result, dimmed".
- Happened: the timeline, panel and Details dim correctly and the strip shows the red "Shares exercised needs a fix" pill. The blackout banner and its "Move sale to Apr 26" button are full strength, and the button works on the stale result.
- Confidence: medium. The banner may count as chrome, but its fix acts on a result the screen says is out of date.

### Accessibility

**A1. The banner's pager button is named just "Next".** Participant, Tax.
- Steps: set the exercise price to $9.00 (`#s=` with `grant.strike` 9). The banner reads "1 of 2" with buttons "Move sale to Apr 26", "Try a 10b5-1 plan" and "Next".
- Expected: names say what they do (WCAG 2.4.6). "Next" is also the label for not-yet-built features (7.8.4), so a screen-reader user can't tell the pager from a dimmed "Next" item.
- Confidence: medium. I read the name from the button text, not from an `aria-label`.

**A2. Two groups are both named "Lenses".** Participant and Administrator, more than one lens open.
- With more than one lens open, the Lens settings tab repeats the lens toggles in a group "Lenses", with buttons "Tax", "Filings", "Accounting". The lens bar has its own group "Lenses" with buttons "Tax · in focus" and so on. Duplicate landmarks and names are confusing in a screen-reader list.
- Confidence: medium. Low impact.

**A3. The Filings band adds 19 Tab stops for trading windows.** Both views, Filings open.
- In the 3-lens default page, 94 stops in total, 19 of them "Blackout · ..." buttons in a row. Each one opens the same "Quarterly blackout" topic. A keyboard user has to pass all of them to reach the Accounting band.
- Expected: reachable by keyboard (section 3). They are, but costly. Consider one stop per band that opens the topic, or a roving tab index.
- Confidence: medium. Polish-level accessibility.

### Wireframe differences (not listed in the changelog)

**W1. The vesting caption is hidden.** Both views, any lens.
- Sheet and screen: Participant vs Admin screen 1, How It Works, Walkthrough page 11 draw "25% at the cliff, then 1/48 a month" under the vesting bar.
- Happened: the caption is in the DOM but in a `sr-only` element (1x1px, clipped) inside the "Vesting" row label. It shows only when a what-if adds "1,666 vested · 2,334 forfeited". So it's visible after a termination and invisible by default.
- Confidence: high.

**W2. No dotted date guides through the bands.**
- Sheets: Participant vs Admin screens 1 and 7, Walkthrough page 11. The wireframes drop a dotted vertical from each spine date through the Vesting, Tax and What-if rows, and the year ticks through the Accounting bars.
- Happened: none. A chip's link to its date, and a bar's quarter, rely on the horizontal position alone. The 17 Accounting labels read "Q1 Q2 Q3 Q4 Q1 ..." with no year anywhere under them. Their accessible names have the year.
- Confidence: high for the difference. Medium on whether you want it (7.8.15 says "labels never collide", not "guides").

**W3. A selected bar or marker is shown weakly.**
- Sheet: Participant vs Admin screen 7 highlights the selected quarter with a filled box and a blue "Q2" label.
- Happened: the bar gets a thin blue outline and the "Q2" label doesn't change. A selected spine marker (Exercise) only underlines its label. The dot is unchanged. That's easy to miss, and for the marker it's the only cue.
- Confidence: medium.

**W4. Accounting legend wording.**
- Screen 7 reads "Straight-line (selected)" and "Graded (compare)" in the Timeline header. The band shows "Straight-line" and "Graded" in its own top-right corner.
- Confidence: low. Polish.

**W5. Admin Accounting Details is prose, not figures.**
- Screen 7 shows two large numbers for the selected quarter, "Straight-line $1,134" and "Graded $1,258", plus the excess tax benefit sentence. The build shows one sentence ("In Q2 2027: $1,133 straight-line, $1,258 graded.") and the Journal alone carries the exercise entries. The $1/$1,133 difference is known (7.9). The layout is not in the changelog's list.
- Confidence: medium.

### Polish

**P1. "Show the baseline" crowds its note (What-if side panel).** In the participant and administrator What-if settings, the toggle row sits directly under the grey "Events apply in date order..." note, with almost no gap. Every other row has about 16px.

**P2. "More on this" links look like Tax links.** In a What-if topic the links "For comparison: the ISO 3-month limit" and "What happens to unvested options" are blue with a purple diamond. The lens color is purple (7.8.1).

**P3. Tax figures for a plan a what-if breaks.** With the Oct 1, 2027 termination and the default exercise on Mar 2, 2028, the Tax lens still shows "Ordinary income $30,000 · Withheld $8,895" and "Net to you $29,473" while the spine shows that exercise struck through. 7.11.7 treats this as a stage-7 conflict, and the banner says so, so this may be intended. It reads oddly, and 7.8.14 says what an event cancels is "dashed and struck through". Question for Alex, not a defect. Confidence: low.

**P4. Subtitle at narrow widths.** Below 1,360px the header subtitle drops to "One NSO grant". Fine for the layout, but the wireframes have the full line. Confidence: low.

## Milestone 8 punch list (wireframe and polish items)

1. W1: show the vesting caption by default.
2. W2: dotted date guides and years under the Accounting quarters.
3. W3: stronger selected state for bars, markers and quarter labels.
4. A3: reduce the 19 blackout Tab stops.
5. W4 and W5: Accounting legend wording and Details figures.
6. P1: spacing under the What-if note.
7. P2: What-if link color.
8. P3: decide how the Tax lens shows an exercise a what-if cancels.

Bug list: B1, B2. Accessibility list: A1, A2, A3.

## Not covered

- **Wireframe sheets not compared by eye:** How It Works sheets 1 to 24 other than the ones behind Participant vs Admin screens 1 and 7 and Walkthrough page 11; Walkthrough pages other than 11; all 15 Settings editor screens and the 8 groups sheets. I compared the editor's behavior (preview figures, note after Apply, Undo, Esc), not its layout against screens 1 to 7. The editor's figures ($8,895 to $9,264 withheld for 2,083 shares) agree with the brief (7.4.5).
- **Not loaded:** the answer-key scenarios other than default, termination, same-day sale and change in control. Edge cases (Jan 31 grant, Feb 29 exercise, IFRS 2 at 5%, a year with no rule file, a director) were not driven in the browser. The engine's tests cover them.
- **Not checked:** the Form 4 and Form 144 exhibits (not built), Share copying to the clipboard, Firefox, Safari and Edge (Chromium only), a screen reader (the accessibility tree was read, not a real reader), the 1,100px editor in full screen, and the Undo behavior of the note in B1.
- **Wiki:** I opened only the Form 4 article and checked its dialog behavior. I did not review the other nine articles' text or sources.
