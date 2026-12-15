# RSUs: a draft brief

**Status:** a draft for Alex to review. Nothing here is settled or built. RSUs are a "Later" vehicle in CLAUDE.md section 2, so building them changes the scope of version 1. Every judgment call below (R1 to R12) needs Alex's decision before the engine uses it. Drafted Dec 15, 2026.

When approved, the settled parts move into CLAUDE.md as their own sections (scope, state, conventions), and the seed figures become answer-key rows.

## 1. Before RSUs can start

1. **Open question 11 is settled.** RSU tax is almost always paid by withholding shares, so the rounding and leftover rules (11 B and C) carry over. See `docs/proposals/q11-sell-to-cover-and-net-exercise.md`.
2. **The vehicle split** (section 5 below). `src/vehicles/nso.js` is in the brief's file structure but doesn't exist: today the engine assumes an NSO throughout.
3. **State version 2** (section 4 below). RSUs need fields an NSO doesn't have, and section 6 says any change to the shape bumps `STATE_VERSION` and adds a migration. Version 1 links must keep opening, as `tests/fixtures/share-links-v1.json` checks.

## 2. Scope proposed for the first RSU release

**Build:** one RSU grant at a US public company, settled in shares on each vest date, with any vesting schedule. Shares are withheld for tax at each vest. There is one later sale of shares held. Participant and Administrator views, with the Tax, Filings and Accounting lenses.

**Show as Not modeled:**
- Settlement deferred past vesting.
- Retirement-eligible vesting, where FICA comes before income tax (section 3, R4).
- Dividend equivalents.
- Cash settlement, which is a liability award.
- Performance conditions.
- What-if events, at first. Termination forfeits unvested units, which is simple, but change in control needs its own rules.

**Not in scope:** Section 83(i) deferral and Section 83(b). An 83(b) election isn't available for RSUs: they aren't property (Treas. Reg. §1.83-3(e)).

## 3. Judgment calls to decide

Each has a recommendation and its source. "From memory" marks a citation still to be checked against the primary text before it's used.

| # | Question | Recommendation | Source |
|---|---|---|---|
| R1 | When is the RSU taxed as income? | At settlement, when shares are delivered, valued at that day's FMV. Nothing at grant. | Treas. Reg. §1.83-3(e): "property" excludes "an unfunded and unsecured promise to pay money or property in the future". So §83 applies when shares are transferred. |
| R2 | When does settlement happen? | On the vest date. A vest on a weekend or holiday settles that day; the Form 4 count starts at the next business day (7.2.6). | Plan terms. Settling within the short-term deferral period keeps the award outside §409A: Treas. Reg. §1.409A-1(b)(4)(i), payment by the 15th day of the third month after the year of vesting. |
| R3 | How is it withheld? | Supplemental flat rate (22%), Social Security and Medicare, as 7.4.2 and 7.4.3. The same settings (over $1M, Additional Medicare, wage base). | Treas. Reg. §31.3402(g)-1(a)(7). |
| R4 | When is FICA due? | With income tax, at settlement. An RSU that settles in the year it vests isn't deferred compensation for FICA. Retirement-eligible awards, where the special timing rule taxes FICA at vest and income tax at a later settlement, show as Not modeled. | Treas. Reg. §31.3121(v)(2)-1(a)(1), the general timing rule, and (b)(3)(i): deferral needs pay "payable … in a later year". The special timing rule is (a)(2)(ii). |
| R5 | How many shares are withheld? | Whatever question 11 decides for shares withheld: rounded up, with the leftover paid to the participant. | Question 11. |
| R6 | What FMV applies at each vest? | One assumed "price at vest", used for every vest, defaulting to $25.00 (the NSO's FMV at exercise). The tool notes that real prices differ at each vest. Per-year prices come later. | A modeling choice: no rule decides it. |
| R7 | Cost basis and holding period | Basis = FMV at settlement per share. The holding period starts the day after settlement (7.2.12). Each vest is its own lot. The one later sale sells oldest lots first. | Basis: Treas. Reg. §1.83-4(b) (from memory). Oldest-first: Treas. Reg. §1.1012-1(c) (from memory). |
| R8 | Form 4 codes | A at grant. At each settlement, M for the units converted and F for the shares withheld. S for the later sale. | Form 4 General Instructions, transaction codes (7.5.1 already lists A, M, S and F). Withholding is exempt as a disposition to the issuer: Rule 16b-3(e). |
| R9 | Blackouts | Settlement and withholding aren't market trades, so no blackout conflict. The later sale is checked as today. | Rule 16b-3(e). Insider trading policies differ, so Details says it depends on the policy. |
| R10 | Fair value | The grant-date share price ($10.00 by default, `grant.fmvAtGrant`). No Black-Scholes. Reduced for expected dividends only if units earn no dividend equivalents. With the default dividend yield of 0 there's no reduction. | ASC 718 (paragraph to confirm; ASC isn't free to read). |
| R11 | Expense and deferred tax | As 7.6.3 to 7.6.13, with $10.00 for the fair value. The straight-line floor applies. Graded and IFRS 2 work as for NSOs. | 7.6, unchanged. |
| R12 | Tax benefit at each settlement | Excess or shortfall = (FMV at settlement − $10.00) × shares × corporate rate. It goes to income tax expense under US GAAP and to equity under IFRS 2 (as 7.6.9). The DTA for those shares is released. | 7.6.9. |

Also to decide:
- **The default RSU schedule:** keep the NSO's monthly vesting after the cliff, or default to quarterly? Monthly means 37 settlements, each with its own W-2 wages and its own Form 4 for an officer. Quarterly is common for RSUs and gives 13. Recommended: quarterly, and the reader can change it.
- **How the timeline shows 13 to 37 settlements:** one chip per settlement, or one chip per year with Details listing them?

## 4. Proposed state, version 2

```js
export const STATE_VERSION = 2;

// added
vehicle: 'nso',                        // nso | rsu (now selectable)
grant: { ..., fmvAtGrant: 10.00 },     // already there; the RSU's fair value
plan: {
  exercise: { ... },                   // NSO only; ignored for an RSU
  vestPrice: 25.00,                    // RSU only: the assumed FMV at every vest (R6)
  sale: { enabled, date, allExercised, shares, price },   // allExercised reads "all held" for an RSU
},
```

- `grant.strike` and `grant.termYears` aren't used for an RSU, but they're kept, so switching back to an NSO restores them (as 7.11.1 keeps the sale's values).
- The **migration** from version 1 adds `plan.vestPrice: 25.00`. Every version 1 link opens as the same NSO scenario. `share-links-v1.json` stays frozen, and a `share-links-v2.json` freezes the new shape at its first deploy.
- **Recommended:** rename nothing (for example, keep `allExercised`). Each rename adds a migration step and risk, for no change a reader can see.

## 5. The vehicle split

Today `engine/compute.js` assumes an NSO: stage 4 builds an exercise, and stage 6 computes the spread. The proposal:

- `src/vehicles/nso.js` and `src/vehicles/rsu.js` each export the same shape:
  - `baseline(state, schedule)`: stage 4's taxable events (an exercise; or settlements) and the sale lots.
  - `taxEvents(…)`: what stage 6 taxes.
  - `filingEvents(…)`: Form 4 lines.
  - `fairValue(…)`: Black-Scholes for the NSO; the grant price for the RSU.
  - `fields`: which registry entries apply.
- `compute.js` picks the vehicle from `state.vehicle` and otherwise keeps its eight stages.
- The registry gains a `vehicles` tag per entry, so an NSO-only field (exercise price, term, exercise method) leaves the Scenario tab and the editor for an RSU.
- **First step, with no change a reader can see:** move today's NSO code behind `vehicles/nso.js`. All 1,045 tests and the answer key must pass unchanged before any RSU code is written.

## 6. Seed figures (proposed; Alex to check by hand)

Defaults: 4,000 RSUs granted Jan 15, 2026, FMV at grant $10.00, the NSO's vesting (cliff 12 months, then monthly), a price at vest of $25.00, an employee who is an officer, under the wage base.

| Scenario | Figure | Proposed |
|---|---|---|
| Default | Fair value; total cost | $10.00; $40,000 |
| Default | Expense Q1 2026 | 40,000 × 76 ÷ 1,461 = $2,080.77 → **$2,081** |
| Default | Floor on Jan 15, 2027 | Straight-line $9,993.16 < vested value $10,000, so **$10,000** (7.6.4) |
| Cliff Jan 15, 2027 | Income; withheld | 1,000 × $25 = **$25,000**; $5,500 + $1,550 + $363 = **$7,413** |
| Cliff | Shares withheld; delivered; leftover | ⌈7,413 ÷ 25⌉ = **297** ($7,425); **703**; **$12** (if question 11 C is "paid to the participant") |
| Cliff | Form 4 | Codes M 1,000 and F 297, due **Jan 20, 2027** (MLK Day is Jan 18) |
| Cliff | Excess tax benefit; DTA released | (25 − 10) × 1,000 × 21% = **$3,150**; 10,000 × 21% = **$2,100** |
| Feb 15, 2027 vest | Shares; income; withheld | 83; $2,075; $457 + $129 + $30 = **$616** |
| Feb 15, 2027 vest | Shares withheld; Form 4 due | ⌈616 ÷ 25⌉ = 25 ($625, $9 leftover); due **Feb 17, 2027** (vest on Presidents' Day) |
| Default | Vested during 2027; 2027 W-2 wages | 1,916; 1,916 × $25 = **$47,900** |
| Default | Grant Form 4 | Code A, due Jan 20, 2026 (as the NSO) |

Withholding is rounded per vest and per component (7.1.3), so a year's total is the sum of each vest's rounded parts, not 22% of the year's wages.

## 7. Questions for Alex

1. Should RSUs come into scope after version 1, with this brief as their contract?
2. R1 to R12: agree, or change?
3. Quarterly or monthly as the RSU default, and one chip per settlement or per year?
4. Is state version 2 approved, with the migration in section 4?
5. Should the first release leave out what-if events (section 2)?
