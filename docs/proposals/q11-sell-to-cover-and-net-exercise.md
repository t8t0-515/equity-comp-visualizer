# Open question 11: sell-to-cover and net exercise

**Status:** a proposal for Alex to decide. Nothing here is settled, and the engine still shows both methods as Not modeled. Drafted Dec 14, 2026.

When a decision is made, it goes into CLAUDE.md 7.10.1 (moved to 7.4 and 7.5 as settled) and 7.11.1 ("held"), and the question moves to "Settled" in `docs/open-questions.md`.

## What has to be decided

CLAUDE.md 7.10.1 lists three choices. Two more came up while working through the figures.

| # | Decision | Recommended |
|---|---|---|
| A | What the shares sold or withheld pay for: the price, the tax, or both | **Both** |
| B | Rounding | **Whole shares, rounded up** (as 7.10.1 already says) |
| C | Where the leftover cash goes | **Paid to the participant** |
| D | How the sell-to-cover sale is treated for tax and filings | **Like a same-day sale, for those shares only** |
| E | How net exercise is booked | **No cash for the price; the company pays the tax from its own cash** |

With these answers neither method needs a new setting, so `STATE_VERSION` stays 1 (section 6). Choosing "price only" or "tax only" per scenario would need a new setting, which means version 2 and a migration.

## The figures, with the defaults

2,000 options exercised on Mar 2, 2028 at $10.00, FMV $25.00. The price is $20,000 and the tax withheld is $8,895 ($6,600 + $1,860 + $435), so $28,895 must be covered.

### A. What the shares pay for

| Option | Shares sold or withheld | Cash the participant pays | Shares held |
|---|---|---|---|
| **Price and tax** | ⌈28,895 ÷ 25⌉ = **1,156** ($28,900) | **$0** | **844** |
| Price only | 20,000 ÷ 25 = 800 ($20,000) | $8,895 (the tax) | 1,200 |
| Tax only | ⌈8,895 ÷ 25⌉ = 356 ($8,900) | $20,000 (the price) | 1,644 |

"Price and tax" is what makes these methods differ from a cash exercise. The other two are mixtures of cash and shares.

### B and C. Rounding and the leftover

| Option | Shares | Leftover |
|---|---|---|
| **Round up, leftover to the participant** | 1,156 ($28,900) | $5 paid to the participant |
| Round up, leftover added to federal withholding | 1,156 | Federal withheld becomes $6,605 |
| Round down, the participant pays the rest | 1,155 ($28,875) | $20 paid in cash |

Adding the leftover to withholding changes a section 8 figure ($6,600), and the 22% flat rate would no longer hold. Rounding down needs cash, which defeats the point. So: round up and pay the leftover out.

### Results under the recommended answers

Sale of the 844 held shares on Apr 10, 2029 at $32.00:

| Figure | Cash (today) | Sell-to-cover | Net exercise |
|---|---|---|---|
| Shares held after the exercise | 2,000 | 844 | 844 |
| Cash needed at exercise | $28,895 | **$0** | **$0** |
| Leftover paid to the participant | — | $5 | $5 |
| Income (W-2), withheld, extra at filing | $30,000; $8,895; $3,000 | same | same |
| Later sale: proceeds; long-term gain | $64,000; $14,000 | $27,008; $5,908 | $27,008; $5,908 |
| Gain tax (15% + 3.8% NIIT) | $2,632 | $886 + $225 = **$1,111** | $1,111 |
| Net to the participant | $29,473 | 27,008 + 5 − 3,000 − 1,111 = **$22,902** | **$22,902** |

The net to the participant is the same for both methods, because the cover shares are sold at the FMV that sets their basis, so they have no gain.

## D. The sell-to-cover sale

The recommendation treats the 1,156 cover shares the way 7.11.1 already treats a same-day sale: sold on the exercise date at the FMV at exercise.

- **Gain:** $0. The basis is the FMV ($25.00), the same as the price.
- **1099-B:** one for the cover sale, for 2028, furnished by Feb 15, 2029. It shows a basis of 1,156 × $10.00 = **$11,560** against proceeds of $28,900, an apparent gain of $17,340 where the real one is $0. Brokers may not add the income to the basis for options granted on or after Jan 1, 2014: Treas. Reg. §1.6045-1(d)(6)(ii). The tool already shows this for the later sale (7.4.7). A second 1099-B, for 2029, covers the 844.
- **Form 4:** codes M and S on one Form 4, due Mar 6, 2028, as for a same-day sale (7.5.1), then S for the later sale.
- **Form 144:** the cover sale is a sale under Rule 144 by an affiliate, so it counts toward the 3-month total (Rule 144(h): securities "sold in reliance upon this rule during any period of three months"). By default it's 1,156 shares and $28,900, so no Form 144 is required. The later sale of $27,008 doesn't need one either. **The default Form 144 chip goes away under sell-to-cover.** If both sales fell within 3 months, they'd be added together. Today the engine checks a single sale, so this needs the 3-month total of 7.2.11 to be built.
- **Blackout:** the cover sale is a market sale, so an exercise in a blackout is a conflict. The fix moves the exercise, as today's same-day sale fix does (CHANGELOG, Dec 14, 2026).
- **Not modeled:** broker fees and the T+1 settlement gap. The sale price is the FMV.
- **Accounting:** the same as a cash exercise. The company receives $20,000 from the broker and remits $8,895.

## E. Net exercise

The company keeps 1,156 of the 2,000 shares. It receives no cash for the price, deposits the $8,895 of tax from its own cash, and pays the $5 leftover to the participant.

- **Form 4:** codes M (2,000) and F (1,156), "payment of exercise price or tax liability by delivering or withholding securities", due Mar 6, 2028. Code F is already in 7.5.1.
- **No Form 144 and no market sale:** the shares go back to the issuer. Rule 16b-3(e) exempts "the disposition to the issuer of issuer equity securities" when approved in advance, as 16b-3(d) requires.
- **No blackout conflict:** nothing is sold in the market. Many insider trading policies exempt withholding by the company, but not all do. Proposed: no conflict, and a Details notice saying it depends on the company's policy.
- **No 1099-B for the withheld shares:** the participant sells nothing to a broker. The gain on them is $0 either way. *This needs a cited source before it's built. None is in hand.*
- **Proposed journal entries:**
  - Dr APIC – stock options $9,100 / Cr Common stock and APIC $9,100 (book value of the exercised options, 2,000 × $4.55).
  - Dr Common stock and APIC $8,900 / Cr Cash $8,900 (withheld shares worth the $8,895 tax plus the $5 leftover, in cash).
  - The tax entry is unchanged: Taxes payable $6,300 / DTA $1,911 + Income tax expense $4,389.
  - Withholding shares up to the maximum statutory rate keeps the award equity-classified (ASC 718-10-25-18). The cash paid to the tax authority is a financing outflow (ASC 230-10-45-15). *These paragraph numbers come from memory: ASC isn't free to read, so Alex should confirm them before they're cited.*
  - The other choice is to show net exercise accounting as Not modeled for now, and build only its tax and filings.

## What changes in the build, once decided

- `engine/limits.js`: `heldOnSaleDate` returns shares exercised − shares sold or withheld (7.11.1).
- `engine/tax.js`: `cashAndNet` stops returning Not modeled for the two methods. Add the cover sale for sell-to-cover.
- `rules/filingRules.js`: the M + S Form 4 for sell-to-cover and the M + F Form 4 for net exercise. Form 144 counts every sale in the 3 months ending on the sale date (7.2.11).
- `engine/accounting.js`: net exercise entries.
- Participant and admin Tax and Filings panels, the timeline, Details topics and the impact preview. The wording goes in `content.json`.
- Answer key: new rows from the tables above, once Alex has checked them. Brief: 7.10.1 settled, 7.11.1 "held", and the About page's "What it simplifies" line.

## Sources

- Treas. Reg. §1.6045-1(d)(6)(ii): no basis adjustment for compensatory options granted on or after Jan 1, 2014 (eCFR, current to Dec 10, 2026).
- 17 CFR 230.144(h): Form 144 thresholds, counted over three months.
- 17 CFR 240.16b-3(d) and (e): exempt grants and dispositions to the issuer.
- Form 4 General Instructions, transaction codes M, S and F (as in CLAUDE.md 7.5.1).
- ASC 718-10-25-18 and ASC 230-10-45-15: to confirm.
