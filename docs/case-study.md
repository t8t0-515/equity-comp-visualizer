# Case study: Equity Comp Visualizer

> **Draft for Alex to edit.** Text in [brackets] is a note or a fact only you can supply. Figures are from the build as of Dec 10, 2026.

**One stock option grant, seen through tax, securities law and accounting at the same time.**
Live: https://t8t0-515.github.io/equity-comp-visualizer/ · Code: https://github.com/t8t0-515/equity-comp-visualizer

## The problem

An exercise of a nonqualified stock option is one event, but it means something different to almost everyone involved. Payroll withholds on it. The participant owes more at filing than was withheld. An officer has two business days to file a Form 4. Finance books the exercise against a deferred tax asset it has carried for two years. Each discipline has its own textbook, and none of them shows the others.

[Your own experience here: where you saw this gap. For example, explaining an exercise to a participant, or studying for the CEP exam and moving between the tax, securities and accounting material.]

I wanted one screen where you could move the exercise date and watch the withholding, the Form 4 deadline, the trading window and the quarterly expense all move with it.

## What I built

A browser tool that puts one NSO grant on one timeline. Four lenses open bands around it: **Tax**, **Filings**, **Accounting** and **What-if**. Two views, Participant and Administrator, describe the same numbers in two voices: "what you owe, and when" versus "what to withhold, deposit and report."

When the scenario breaks a rule, such as a sale in a blackout or an exercise after the window closes, a banner names the conflict and offers a one-click fix, with Undo. Every figure names the rule behind it: click a chip and Details shows the math and the citation. The whole scenario lives in the link, so a shared URL opens the same screen.

A built-in wiki links terms in Details to glossary entries. Ten core terms have full articles that cite primary sources and say plainly where the tool simplifies. Sample Form 4, Form 144 and W-2 forms fill in with the scenario's own numbers.

It's a teaching tool, and it says so: it explains the rules and doesn't advise on anyone's situation.

## How I approached it

**Design first, in detail.** Before any code, I drew [24 sheets of wireframes, an 8-screen comparison of the two views, a 21-page walkthrough and a rules document] covering every screen, state and rule. The default example, a 4,000-option grant at $10.00, drives every number on every sheet.

**A written contract for the build.** A single brief set the scope, the architecture and about [70] conventions, each a decision a reasonable person could make either way. Is a holiday on a Saturday observed on Friday? Does "90 days after" count calendar days or business days? Does a 13-month hold read "1 yr 1 mo"? Each one is decided once, in writing, so the engine, the tests and the screens agree.

**An answer key before the engine.** I worked [16 scenarios and 15 edge cases] out by hand. Examples: $8,895 withheld on the default exercise, a Form 4 due Jan 20 because Jan 19 is MLK Day, and a $193 expense reversal when the holder is let go on Oct 1, 2027. Code was correct when it matched. When the code and the key disagreed, the rule was to stop and find out which was wrong, never to edit the expected value.

[How you built it: the commit history shows the build was done with Claude Code working from the brief, with you setting scope, settling open questions and reviewing each milestone. Decide how you want to describe that.]

## Decisions that shaped it

- **Rules as data.** Rates, thresholds and holidays live in year files, each value with its source. Conflicts, filings and locks are rule lists, so adding a check means adding an entry, not engine code.
- **A pure engine.** Every change reruns all eight pipeline stages and redraws. Nothing on screen is patched by hand, so nothing goes stale.
- **A missing number beats a wrong one.** Where the tool doesn't model something, such as an acquirer's fair value after a merger or a spread that crosses a withholding threshold, it says "Not modeled" instead of guessing.
- **The view never changes a number.** A test computes every scenario in both views and compares the results.

## What was hard

- **Making the parts add up.** Rounding each tax component and adding the rounded parts means a displayed total always equals its displayed parts. Running-balance rounding makes 17 quarters of expense sum to exactly $18,200. It also moved three wireframe figures by $1, which the brief records rather than hides.
- **Dates.** Business days, observed holidays, month-end clamping, Feb 29 anniversaries and 10b5-1 cooling-off periods each needed a written convention and a test.
- **Events that interact.** A change in control and a termination on the same day, an exercise on the window's last day, and acceleration that changes what can be exercised all had to apply in a defined order.
- **Open questions, kept open.** Some rules weren't settled by the source documents, such as how sell-to-cover rounds shares. Rather than invent an answer, the tool shows those as Not modeled and tracks them in a list. [14] remain open.

## Results

- [Number] tests, including the answer key, engine invariants that run on every scenario, and a check that every content key exists.
- Every chip, banner and Details topic cites its rule.
- Keyboard-accessible, with no axe-core violations and WCAG AA contrast.
- [Feedback from people who used it: CEP candidates, administrators, colleagues.]

## What's next

Seven more events (death, disability, leave, stock split, repricing, divorce transfer and gift), sell-to-cover and net exercise, and a lattice model. Then other vehicles, ISOs, RSUs, RSAs, SARs and ESPPs, each with its own rule set.

[What you learned, or what you'd do differently.]
