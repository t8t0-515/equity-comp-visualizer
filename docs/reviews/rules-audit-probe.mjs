// Reproduces the findings in docs/reviews/rules-audit.md (Dec 12, 2026).
// Not a test: it lives outside tests/ so `npm test` never runs it.
//
//   npx vite-node docs/reviews/rules-audit-probe.mjs
//
// For each case it prints the state change, what the engine returns, and a
// share link built with the app's own encoder (src/state/urlSync.js).

import { compute } from '../../src/engine/compute.js';
import { defaults } from '../../src/state/defaults.js';
import { encodeState } from '../../src/state/urlSync.js';
import { whatIfBand } from '../../src/components/Timeline/whatIfBand.js';

const SITE = 'https://t8t0-515.github.io/equity-comp-visualizer/#s=';
const clone = (x) => JSON.parse(JSON.stringify(x));
const termination = { id: 'e1', type: 'termination', date: '2027-10-01', reason: 'withoutCause' };

const cases = [
  {
    id: 'R1',
    title: 'Sale on Saturday Apr 28, 2029: the Form 144 "due" date is the sale date, so the stage 8 due-date invariant raises a model error',
    change: (s) => { s.plan.sale.date = '2029-04-28'; s.ui.lenses = ['filings']; s.ui.focus = 'filings'; },
    show: (r) => ({ findings: r.findings.map((f) => `${f.level}:${f.id}${f.values?.due ? ' ' + f.values.due : ''}`), items: r.filings.items.map((i) => `${i.id} ${i.date} due ${i.due}`) }),
  },
  {
    id: 'R2',
    title: 'Sale after the option expires (Jun 2, 2036): no input error',
    change: (s) => { s.plan.sale.date = '2036-06-02'; },
    show: (r) => ({ status: r.status, inputErrors: r.findings.filter((f) => f.level === 'inputError').map((f) => f.id) }),
  },
  {
    id: 'R3',
    title: 'Spread of $190,000 with "under the wage base" on: 6.2% on all of it, no wage-base check',
    change: (s) => { s.plan.exercise.fmv = 105; },
    show: (r) => ({ spread: r.tax.exercise.spread, withheld: r.tax.exercise.withheld, notModeled: r.findings.filter((f) => f.level === 'notModeled').map((f) => f.id) }),
  },
  {
    id: 'R4',
    title: 'Covered 162(m) employee with a $1.2M spread: the deduction and excess tax benefit are not capped',
    change: (s) => {
      s.grant.options = 200000; s.plan.exercise.shares = 50000; s.plan.exercise.fmv = 34;
      s.settings.tax.over1M = true; s.settings.tax.additionalMedicare = true; s.ui.view = 'admin'; s.ui.lenses = ['accounting']; s.ui.focus = 'accounting';
    },
    show: (r) => ({ spread: r.tax.exercise.spread, taxesPayable: r.accounting.exercise.entries.tax.debit.incomeTaxesPayable, excessTaxBenefit: r.accounting.exercise.excessTaxBenefit }),
  },
  {
    id: 'R5',
    title: 'Window extension switched on: Not modeled, window unchanged (rules doc: a notice)',
    change: (s) => { s.events = [termination]; s.settings.whatIf.extendWindow = true; s.ui.view = 'admin'; s.ui.lenses = ['whatIf']; s.ui.focus = 'whatIf'; },
    show: (r) => ({ findings: r.findings.map((f) => `${f.level}:${f.id}`), window: r.outcome.window }),
  },
  {
    id: 'R6',
    title: 'Short-term sale Nov 1, 2028: no notice finding (rules doc: notice)',
    change: (s) => { s.plan.sale.date = '2028-11-01'; },
    show: (r) => ({ longTerm: r.tax.sale.longTerm, findings: r.findings.map((f) => `${f.level}:${f.id}`) }),
  },
  {
    id: 'R7',
    title: 'Default plan: 2,000 vested options never exercised; no deferred tax write-off at expiration',
    change: (s) => { s.ui.view = 'admin'; s.ui.lenses = ['accounting']; s.ui.focus = 'accounting'; },
    show: (r) => ({ dtaAfterLastQuarter: r.accounting.quarters.at(-1).dtaBalance, releasedAtExercise: r.accounting.exercise.entries.tax.credit.deferredTaxAsset, expiry: r.accounting.expiry, ledger: r.accounting.deferredTax }),
  },
  {
    id: 'R8',
    title: 'Change in control, cash-out: the Not modeled chip cites "Scope of version 1 (CLAUDE.md section 2)", shown as the Details rule line',
    change: (s) => { s.events = [{ id: 'e1', type: 'changeInControl', date: '2027-06-01', treatment: 'cashOut', dealPrice: 30 }]; s.ui.lenses = ['whatIf']; s.ui.focus = 'whatIf'; },
    show: (r, s) => ({ chips: whatIfBand(s, r, 'participant').chips.map((c) => ({ id: c.id, topic: c.topic, cite: c.cite })) }),
  },
  {
    id: 'R9',
    title: 'State rate 5%: the stateRules finding cites "CLAUDE.md 7.4.6"',
    change: (s) => { s.settings.tax.participant.stateRate = 0.05; },
    show: (r) => ({ cites: r.findings.filter((f) => f.level === 'notModeled').map((f) => `${f.id}: ${f.cite}`) }),
  },
];

for (const c of cases) {
  const s = clone(defaults);
  c.change(s);
  const r = compute(s);
  console.log(`\n${c.id}. ${c.title}`);
  console.log(JSON.stringify(c.show(r, s), null, 2));
  console.log(`link: ${SITE}${encodeState(s)}`);
}
