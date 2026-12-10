# Open questions

These questions came from comparing CLAUDE.md with the docs. Each one is settled before the milestone it blocks. A settled answer moves into CLAUDE.md section 7, and its item is deleted from here. Items 1–9 were settled on Dec 4, 2026. Items 5–8 are now CLAUDE.md 7.11, so nothing blocks milestone 2.

## Before milestone 3 (Tax)

11. **Sell-to-cover and net exercise** (CLAUDE.md 7.10). Until this is settled, the Tax lens shows both methods as Not modeled.
    - Do the shares cover the price, the tax or both?
    - Are shares rounded up to whole shares?
    - Where does leftover cash go?

## Raised in milestone 1 (vesting)

23. **Typed cliff percent.** When a cliff percent is typed, how do the remaining options vest after the cliff? The engine shows it as Not modeled for now.
24. **"Round each vest and settle the remainder at the end."** Is each vest rounded half up, rounded down, or something else? Shown as Not modeled for now.
25. **"All at once" vesting date.** The engine vests everything at the start plus the length (Jan 15, 2030 by default). Confirm.
26. **Months that vest 0 shares** (a small grant over many periods). The engine shows no vest that month. Confirm.

## Raised in milestone 1 (engine)

29. **Form 144 due date.** The engine dates the Form 144 on the sale date (filed no later than placing the order, Rule 144(h)). Confirm the timeline should show it there.
30. **Gain tax rounding.** The engine rounds the income-tax part and the NIIT part separately, then adds them (7.1.3: round each component). Every section 8 figure is the same either way. Confirm.
32. **Blackouts and a 10b5-1 plan.** The engine doesn't raise the blackout conflict for a sale on or after the plan's first permitted sale date. The banner text implies this ("or set up a 10b5-1 plan well before"), but the brief doesn't say it. Confirm.

## Raised in milestone 2 (interface)

41. **Where Undo lives.** The wireframes show Undo only on the "Fixed" banner (milestone 4). The build also takes Ctrl+Z outside text fields. Is a visible Undo wanted anywhere else, such as the header?

## Raised in milestone 3 (Tax)

52. **Self-employment tax for a director or consultant.** The participant's money card leaves it out and says so; the admin 1099-NEC note says the holder pays it with their own return. Model it (it needs the year's SE rate and wage base), or keep the note? CLAUDE.md 7.4.1 is silent.

## Raised in milestone 5 (Accounting)

54. **A typed expected term.** The Expected term select shows "Typed" dimmed with "Next", like the lattice model, because section 6 gives no limits for `expectedTerm.years`. If it's built: what range (the contractual term caps it), and is it rounded to 2 decimals like the simplified term (7.6.1)?
55. **Plain language for administrators.** "Explain in plain language" changes only the Participant view's words (CLAUDE.md 7.8.13), and only the participant's side panel shows the switch. Settings editor groups sheet 7 lists it in the Accounting group without saying whose view it changes. Should it also simplify the Administrator view, or stay a participant setting?

## Raised in milestone 6 (What-if)

56. **Accelerated options and the exercise limit.** Stage 2 limits an exercise to the options the baseline schedule has vested on its date. After a single trigger, or a double trigger that's met, more are vested: the walkthrough's "Exercise 4,000 by Nov 30" (page 14) would be an input error, because the baseline has 1,833 vested on Nov 30, 2027. Until this is settled, a fix that writes more than the baseline count offers no button. *Recommended:* stage 2's limit adds the options accelerated on or before the exercise date.
57. **Numbers for an exercise a what-if cancels.** While `exerciseAfterWindow` stands, the Tax and Filings lenses still show the exercise and sale as planned, as they do for a sale in a blackout. Accounting books only an exercise inside the window. Should Tax and Filings show them as cancelled instead?
58. **Exercise window limits.** Section 6 gives none. The build takes whole days from 0 to 3,650 for the voluntary window and whole months from 0 to 120 for death or disability: 0 ends the options on the last day, and the window is capped at the expiration anyway. Confirm, or set narrower limits.

## Settled

- **18. Exercise after the window:** a stage-7 conflict with a one-click fix, never an input error. Stage 2 checks the baseline schedule only, and exercising more than the termination keeps is a conflict too (CLAUDE.md 7.7.5). Settled Dec 10, 2026.
- **19. Fix date:** "Exercise 1,666 by Dec 30" writes the window's last day and the kept count (CLAUDE.md 7.7.6). The walkthrough's Dec 1, 2027 is in 7.9. Settled Dec 10, 2026.
- **20. Cash-out and Cancel:** can be picked, but are Not modeled, with the reason and no numbers (CLAUDE.md 7.7.7). Settled Dec 10, 2026.
- **28. Double-trigger terminations:** only a termination without cause accelerates (CLAUDE.md 7.3.4). Settled Dec 10, 2026.
- **12. Earnings dates:** 10-Q 40 days and 10-K 60 days after period end, fixed in `rules/filingRules.js`; MNPI 8-Ks aren't modeled (CLAUDE.md 7.5.5). Settled Dec 9, 2026, with 31.
- **13. Proxy date:** 120 days after the fiscal year end, one row per proxy from the grant through the exercise (CLAUDE.md 7.5.6). Settled Dec 9, 2026.
- **14. Pre-clearance banner:** the same conflict and fix in the admin voice (CLAUDE.md 7.5.7). Settled Dec 9, 2026.
- **15. Form 4 after leaving:** a Not modeled note, no Form 4 chip (CLAUDE.md 7.5.8). Settled Dec 9, 2026.
- **51. Details for spine markers:** a short topic per marker, then the open bands' chips on that date (CLAUDE.md 7.8.12). Settled Dec 9, 2026.
- **10. Aggregate withholding:** shown dimmed with "Next" and can't be picked (CLAUDE.md 7.4.9). Settled Dec 9, 2026.
- **49. State rate limits:** a flat state rate is 0% to 15%, or empty for none (CLAUDE.md section 6). Settled Dec 9, 2026.
- **50. Labeling projected figures in a lens:** one note under the band, repeated in the bottom panel's footnote and in Details' rule line (CLAUDE.md 7.2.13). Settled Dec 9, 2026.
- **53. Trading window day limits:** whole days from 1 to 31; a day past the end of a short month means its last day (CLAUDE.md section 6). Settled Dec 9, 2026.
- **17. IFRS 2 fair value:** one fair value for every tranche, with a notice under IFRS 2 saying so (CLAUDE.md 7.6.14). Settled Dec 9, 2026.
- **35. Straight-line with an estimate:** the award's expected cost recognized straight-line, trued up as tranches vest, with the floor (CLAUDE.md 7.6.13). Default 2026 expense at 5% is $3,920. Settled Dec 9, 2026.
- **16. Forfeiture estimate:** the rate compounds to each tranche's vest date (days ÷ 365), trued up to actual at vest (CLAUDE.md 7.6.12). IFRS 2 2026 expense at 5% is $9,460.
- **27. Year length for years to vest:** days ÷ 365 everywhere (CLAUDE.md 7.6.2). IFRS 2 2026 expense is $9,460; the wireframe's $9,461 is in 7.9.
- **33. Same-day sale date:** with a same-day sale, the sale follows the exercise date (CLAUDE.md 7.11.1). Settled with question 39.
- **34. New engine files:** every file the build added is now in CLAUDE.md section 5, with what it holds.
- **36. Which tab the settings panel opens on:** the panel opens on Lens settings and follows the lens in focus, as the wireframes show, falling back to Scenario with no lens open. Built in milestone 3.
- **37. When the band count names the focus:** the band count names the lens in focus whenever two or more bands are open, so it reads the same in every state.
- **38. Term and FMV at grant in the strip:** the strip adds "7-yr term" for a term other than the default, and "FMV $12.00 at grant" for an FMV at grant other than the exercise price, each as its own outlined part (`grantStrip.term`, `grantStrip.fmvAtGrant`). The FMV is compared with the price, not the default, so a grant priced at FMV never mentions it.
- **39. Same-day sale fields:** a same-day sale sells every share held on the exercise date at the FMV at exercise. The sale date, price and "all exercised" switch leave the Scenario tab, and their stored values are kept (CLAUDE.md 7.11.1, sheet 19C).
- **40. Outlining part of the holder phrase:** split the company part of the holder phrase into its own content key in the design pass (milestone 8), so only the holder part is outlined, as on sheets 19B and 19E.
- **42. Hints that read an invalid field:** a hint whose value comes from a field that needs a fix is hidden (`HINT_SOURCES` in `SettingsPanel/fieldText.js`).
- **43. Timeline labels that collide:** lifting a colliding label onto a second line stays until the design pass (milestone 8) settles the layout with `lib/layout.js`.
- **44. Cents in the strip:** per-share prices show cents in the strip too ("$25.00"), per CLAUDE.md 7.1.2. Sheet 19's "$25" is the wireframe's shorthand.
- **45. Vesting in words for other shapes:** `timeline.vesting.summaryPeriodic` ("1/48 a month, with no cliff", also used for a 0-month cliff) and `summaryAllAtOnce` ("All at once on Jan 15, 2030").
- **46. Why vesting is Not modeled:** `states.notModeledItems.cliffPercent` and `roundEachSettleLast` each name what's left out. The vesting row shows the label and gives screen readers the line; Details shows them once it has topics (milestone 3).
- **47. The switch for planning an exercise:** the Scenario tab keeps the "Plan an exercise" switch, tagged like the exercise date: every lens.
- **48. Lens tags for the sale price:** the sale price keeps sheet 11's tags (Timeline, Tax, Filings, What-if). Settings editor groups sheet 3, which tags it Tax and Filings only, is the one to fix.

## Minor

21. **Partial crossings.** Does "partial crossings show as Not modeled" (CLAUDE.md 7.4.3) mean the spread itself crosses the threshold? The engine can't see other wages.
22. **Export and proxy preview.** "Export CSV" and "Preview the table row" appear in the wireframes, but sheet 16 lists both as Next. Leave them out of v1?
