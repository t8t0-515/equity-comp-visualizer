# Open questions

These questions came from comparing CLAUDE.md with the docs. Each one is settled before the milestone it blocks. A settled answer moves into CLAUDE.md section 7, and its item is deleted from here. Items 1–4 and 9 were settled on Dec 4, 2026.

## Before milestone 2 (state and URL)

5. **Shares sold following shares exercised** (CLAUDE.md 7.10). Add an "All exercised shares" option for the sale, on by default? This changes the state shape. *Recommended: yes.*
6. **Fixes that don't change state.**
   - "Try a 10b5-1 plan" only opens settings.
   - "Add to the notice" and "Deny it" are admin actions.
   - "Keep $9.00" dismisses the 409A warning.

   Are these fixes? Where does a dismissal live? It isn't in state today.
7. **Reset.** Should it return to the default example (How It Works sheet 4), or to the shared link the page was opened from (sheet 17E)?
8. **Who owns two settings.** Who owns "Under the Social Security wage base" and "Additional Medicare"? Editor screen 5 shows them as participant estimates. Groups sheet 5 and the admin Tax panel show them as company payroll. *Recommended: `owner: 'admin'`.*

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
34. **New engine files.** `engine/validation.js` and `state/changes.js` aren't in the CLAUDE.md section 5 list. Add them there, or fold them into `compute.js` and `useAppState.js`?
31. **Cooling-off report dates are provisional.** `rules/filingRules.js` uses the 7.10 proposal (10-Q 40 days, 10-K 60 days). The two section 8 cooling-off rows pass with it. Settles with question 12.

35. **Straight-line with an estimate** (CLAUDE.md 7.10.5). How does a per-tranche estimate apply to straight-line attribution under US GAAP, and does the floor still apply? Not modeled until settled.

## Settled

- **16. Forfeiture estimate:** the rate compounds to each tranche's vest date (days ÷ 365), trued up to actual at vest (CLAUDE.md 7.6.12). IFRS 2 2026 expense at 5% is $9,460.
- **27. Year length for years to vest:** days ÷ 365 everywhere (CLAUDE.md 7.6.2). IFRS 2 2026 expense is $9,460; the wireframe's $9,461 is in 7.9.

## Minor

21. **Partial crossings.** Does "partial crossings show as Not modeled" (CLAUDE.md 7.4.3) mean the spread itself crosses the threshold? The engine can't see other wages.
22. **Export and proxy preview.** "Export CSV" and "Preview the table row" appear in the wireframes, but sheet 16 lists both as Next. Leave them out of v1?
