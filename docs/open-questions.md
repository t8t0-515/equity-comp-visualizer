# Open questions

These questions came from comparing CLAUDE.md with the docs. Each one is settled before the milestone it blocks. A settled answer moves into CLAUDE.md section 7, and its item is deleted from here. Items 1–9 were settled on Dec 4, 2026. Items 5–8 are now CLAUDE.md 7.11, so nothing blocks milestone 2.

## Before milestone 3 (Tax)

10. **The "Aggregate" withholding method** appears in sheets 5 and 18B, but there's no rule for it. *Recommended: show it as Not modeled, or label it Next.*
11. **Sell-to-cover and net exercise** (CLAUDE.md 7.10).
    - Do the shares cover the price, the tax or both?
    - Are shares rounded up to whole shares?
    - Where does leftover cash go?

## Before milestone 4 (Filings)

12. **Earnings dates** (CLAUDE.md 7.10).
    - Is the 10-Q filed 40 days after quarter end, or on May 3 as sheet 21E assumes?
    - What counts as an "MNPI 8-K" date for the Item 402(x) check?
13. **Proxy date.** What date places the proxy row on the timeline? The wireframes only say "Spring 2027".
14. **Pre-clearance banner.** What severity and fix does the admin "Pre-clearance:" wording of `saleInBlackout` get?
15. **Form 4 after leaving.** Should we model the rule that a matched trade can need a Form 4 for up to 6 months after leaving (sheet 14)? CLAUDE.md 7.5.3 doesn't mention it.

## Before milestone 5 (Accounting)

17. **IFRS 2 fair value** (CLAUDE.md 7.10). Should IFRS 2 show a notice that every tranche uses one fair value?

## Before milestone 6 (What-if)

18. **Exercise after the window: input error or conflict?** content.json has both `scenarioTab.errors.afterWindow` and `banner.messages.exerciseAfterWindow`. *Recommended:* stage 2 checks only the baseline vesting schedule, and anything a what-if causes is a stage-7 conflict. That includes exercising 2,000 shares when only 1,666 are kept.
19. **Fix date.** Which date does "Exercise 1,666 by Dec 30" write? The walkthrough and section 8 use Dec 1, 2027.
20. **Change in control.** "Cash-out" and "Cancel" appear on the event card, but there are rules only for "Assumed". Build them, or show them as Not modeled?

## Raised in milestone 1 (vesting)

23. **Typed cliff percent.** When a cliff percent is typed, how do the remaining options vest after the cliff? The engine shows it as Not modeled for now.
24. **"Round each vest and settle the remainder at the end."** Is each vest rounded half up, rounded down, or something else? Shown as Not modeled for now.
25. **"All at once" vesting date.** The engine vests everything at the start plus the length (Jan 15, 2030 by default). Confirm.
26. **Months that vest 0 shares** (a small grant over many periods). The engine shows no vest that month. Confirm.

## Raised in milestone 1 (engine)

28. **Which terminations trigger double-trigger acceleration.** The engine accelerates only on "without cause". Should "good reason" (if added) or death and disability also qualify? CLAUDE.md 7.3.4 says "a qualifying termination" without listing them.
29. **Form 144 due date.** The engine dates the Form 144 on the sale date (filed no later than placing the order, Rule 144(h)). Confirm the timeline should show it there.
30. **Gain tax rounding.** The engine rounds the income-tax part and the NIIT part separately, then adds them (7.1.3: round each component). Every section 8 figure is the same either way. Confirm.
32. **Blackouts and a 10b5-1 plan.** The engine doesn't raise the blackout conflict for a sale on or after the plan's first permitted sale date. The banner text implies this ("or set up a 10b5-1 plan well before"), but the brief doesn't say it. Confirm.
33. **Same-day sale date.** With the same-day sale method, the sale date is still its own field. The engine flags a different sale date as Not modeled. Should the sale date follow the exercise date instead, or be locked to it?
34. **New engine files.** `engine/validation.js` and `state/changes.js` aren't in the CLAUDE.md section 5 list. Add them there, or fold them into `compute.js` and `useAppState.js`? Milestone 2 adds more beyond the list: `fields/controls.js`, `state/ui.js`, and pure helpers beside their components (`GrantStrip/phrases.js`, `SettingsPanel/fieldText.js`, `Timeline/model.js`). *Recommended: add them all to section 5, since each one keeps a component thin and testable without a browser.*
31. **Cooling-off report dates are provisional.** `rules/filingRules.js` uses the 7.10 proposal (10-Q 40 days, 10-K 60 days). The two section 8 cooling-off rows pass with it. Settles with question 12.

35. **Straight-line with an estimate** (CLAUDE.md 7.10.5). How does a per-tranche estimate apply to straight-line attribution under US GAAP, and does the floor still apply? Not modeled until settled.

## Raised in milestone 2 (interface)

36. **Which tab the settings panel opens on.** The wireframes open on Lens settings, following the lens in focus (sheet 13). Milestone 2 opens on Scenario, because no lens has fields yet. *Recommended: switch to Lens settings in milestone 3, once the Tax fields exist.*
37. **When the band count names the focus.** Sheet 20D reads "2 of 3 bands open · Filings in focus", but 20C (three open) and 20E (two open) leave it out. The build names the focus whenever two or more bands are open. *Recommended: keep that rule, so the count reads the same in every state.*
38. **Term and FMV at grant in the strip.** Sheet 19A has no words for either, so a 7-year term or a discounted FMV only outlines the grant part. *Recommended: add a short phrase only when either differs from the default, for example "7-yr term" or "FMV $12.00 at grant". Both need new content keys.*
39. **Same-day sale fields.** Sheet 19C says the sale date and price leave the Scenario tab for a same-day sale. Today the engine still reads them and flags a different sale date as Not modeled (question 33). *Recommended: with a same-day sale, hide them and have stage 4 sell on the exercise date at the FMV at exercise. This changes the engine, so it needs your OK.*
40. **Outlining part of the holder phrase.** Sheets 19B and 19E outline only the holder part ("Employee, not an insider"), not "public". The content keeps each holder phrase as one string. *Recommended: split the company part into its own key in the design pass.*
41. **Where Undo lives.** The wireframes show Undo only on the "Fixed" banner (milestone 4). The build also takes Ctrl+Z outside text fields. Is a visible Undo wanted anywhere else, such as the header?
42. **Hints that read an invalid field.** While shares exercised needs a fix, "Shares sold" still says "Up to the 3,000 exercised". *Recommended: hide a hint whose value comes from a field with an input error.*
43. **Timeline labels that collide.** Sheet 22 never shows two labels close together. The build lifts the later label onto a second line. *Recommended: settle the layout in the design pass, with `lib/layout.js`.*
44. **Cents in the strip.** CLAUDE.md 7.1.2 shows per-share prices to the cent, but sheet 19 drops them in the strip ("Exercise 2,000 at $25"). The build follows the brief. Confirm.
45. **Vesting in words for other shapes.** `timeline.vesting.summary` describes only the cliff-then-periodic shape. Periodic and all-at-once vesting have no screen-reader words yet. *Recommended: add two content keys.*
46. **Why vesting is Not modeled.** A typed cliff percent or "round each" rounding leaves the vesting row reading only "Not modeled" (questions 23 and 24). *Recommended: add `states.notModeledItems.cliffPercent` and `roundEachSettleLast` with a line each, shown in Details.*
47. **The switch for planning an exercise.** Sheet 22G shows a scenario with no exercise planned, but no sheet shows the switch that turns the exercise off. The Scenario tab has one (`plan.exercise.enabled`, "Plan an exercise"), tagged like the exercise date: every lens. Confirm the switch and its tags.
48. **Lens tags for the sale price.** Sheet 11 tags the whole sale row (date, shares, price) Timeline, Tax, Filings and What-if. Settings editor groups sheet 3 agrees for the switch, date and shares, but tags the price Tax and Filings only. The registry follows sheet 11, the source of truth for tags. *Recommended: keep sheet 11, which CLAUDE.md section 4 names as the source of lens tags, and fix sheet 3.*

## Settled

- **16. Forfeiture estimate:** the rate compounds to each tranche's vest date (days ÷ 365), trued up to actual at vest (CLAUDE.md 7.6.12). IFRS 2 2026 expense at 5% is $9,460.
- **27. Year length for years to vest:** days ÷ 365 everywhere (CLAUDE.md 7.6.2). IFRS 2 2026 expense is $9,460; the wireframe's $9,461 is in 7.9.

## Minor

21. **Partial crossings.** Does "partial crossings show as Not modeled" (CLAUDE.md 7.4.3) mean the spread itself crosses the threshold? The engine can't see other wages.
22. **Export and proxy preview.** "Export CSV" and "Preview the table row" appear in the wireframes, but sheet 16 lists both as Next. Leave them out of v1?
