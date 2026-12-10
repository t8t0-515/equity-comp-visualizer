// Renders each part of the screen to HTML (react-dom/server, no browser), in
// both views. In tests a missing content key or placeholder throws, so this
// also checks the keys the components build at run time.

import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from '../../src/App.jsx';
import { DetailsPanel } from '../../src/components/DetailsPanel/DetailsPanel.jsx';
import { detailsFor, suggestionsFor } from '../../src/components/DetailsPanel/details.js';
import { GrantStrip } from '../../src/components/GrantStrip/GrantStrip.jsx';
import { Header } from '../../src/components/Header/Header.jsx';
import { LensBar } from '../../src/components/LensBar/LensBar.jsx';
import { LensSettings, lensSettingsFields } from '../../src/components/SettingsPanel/LensSettings.jsx';
import { SettingsPanel } from '../../src/components/SettingsPanel/SettingsPanel.jsx';
import { BottomPanel, bottomPanel } from '../../src/components/panels/BottomPanel.jsx';
import { Band, layoutBand } from '../../src/components/Timeline/Band.jsx';
import { makeScale, toUtc } from '../../src/components/Timeline/model.js';
import { taxBand } from '../../src/components/Timeline/taxBand.js';
import { Timeline } from '../../src/components/Timeline/Timeline.jsx';
import { compute } from '../../src/engine/compute.js';
import { fieldAt, isShown } from '../../src/fields/registry.js';
import { groupById, SCENARIO_GROUPS } from '../../src/fields/groups.js';
import { t } from '../../src/lib/text.js';
import { applyChanges } from '../../src/state/changes.js';
import { defaults } from '../../src/state/defaults.js';
import { LENSES, VIEWS } from '../../src/state/ui.js';
import { hashFor } from '../../src/state/urlSync.js';

const html = (element) => renderToStaticMarkup(element);
const noop = () => {};
// Text as a reader sees it: tags dropped, entities read.
const text = (markup) =>
  markup
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ');

const shownFor = (state) => ({ state, results: compute(state) });

describe('header (sheet 17)', () => {
  it('shows the vehicles, the view and Share, with Reset only when it would change something', () => {
    for (const view of VIEWS) {
      const plain = text(html(<Header view={view} canReset={false} changedSinceLink={false} onReset={noop} onSetView={noop} getLink={noop} />));
      expect(plain).toContain('Equity Comp Visualizer');
      expect(plain).toContain('ISO · coming later');
      expect(plain).toContain('Share');
      expect(plain).not.toContain('Reset');
      const edited = text(html(<Header view={view} canReset changedSinceLink onReset={noop} onSetView={noop} getLink={noop} />));
      expect(edited).toContain('Changed since the shared link');
      expect(edited).toContain('Reset');
    }
  });

  it('marks the header while the pill shows, so the tabs fold sooner and nothing wraps (17E, 17F)', () => {
    const props = { view: 'participant', canReset: true, onReset: noop, onSetView: noop, getLink: noop };
    expect(html(<Header {...props} changedSinceLink />)).toContain('<header class="header with-link">');
    expect(html(<Header {...props} changedSinceLink={false} />)).toContain('<header class="header">');
  });

  it('presses the view in use', () => {
    const markup = html(<Header view="admin" canReset={false} changedSinceLink={false} onReset={noop} onSetView={noop} getLink={noop} />);
    expect(markup).toMatch(/aria-pressed="true"[^>]*>Administrator</);
    expect(markup).toMatch(/aria-pressed="false"[^>]*>Participant</);
  });
});

describe('grant strip (sheet 19)', () => {
  it('states the scenario and offers Edit scenario', () => {
    for (const view of VIEWS) {
      const plain = text(html(<GrantStrip view={view} lenses={['tax']} shown={shownFor(defaults)} currentState={defaults} current={compute(defaults)} onEdit={noop} onFixField={noop} />));
      expect(plain).toContain('4,000 NSOs at $10.00');
      expect(plain).toContain('Edit scenario');
      expect(plain.includes('US GAAP · straight-line · $4.55 fair value')).toBe(view === 'admin');
    }
  });

  it('keeps the last valid scenario and adds the fix pill while an input needs a fix', () => {
    const bad = applyChanges(defaults, { 'plan.exercise.shares': 3000 });
    const plain = text(html(<GrantStrip view="participant" lenses={[]} shown={shownFor(defaults)} currentState={bad} current={compute(bad)} onEdit={noop} onFixField={noop} />));
    expect(plain).toContain('Exercise 2,000 at $25.00');
    expect(plain).toContain('Shares exercised needs a fix');
  });

  it('shows no numbers before there is a valid scenario', () => {
    const bad = applyChanges(defaults, { 'grant.options': 'abc' });
    const plain = text(html(<GrantStrip view="participant" lenses={[]} shown={null} currentState={bad} current={compute(bad)} onEdit={noop} onFixField={noop} />));
    expect(plain).not.toMatch(/\d/);
    expect(plain).toContain('Options granted needs a fix');
  });
});

describe('lens bar (sheet 20)', () => {
  it('renders every combination of open lenses and focus', () => {
    const subsets = LENSES.flatMap((a, i) => [[a], ...LENSES.slice(i + 1).map((b) => [a, b])]);
    for (const lenses of [[], ...subsets, ['tax', 'filings', 'accounting']]) {
      for (const view of VIEWS) {
        const markup = html(<LensBar view={view} ui={{ ...defaults.ui, lenses, focus: lenses.at(-1) ?? null }} eventCount={1} onToggle={noop} />);
        expect(markup).toContain(`${lenses.length} of 3 bands open`);
      }
    }
  });

  it('shows the hint only with nothing open', () => {
    const hint = 'Turn on a lens to add a band under the timeline';
    expect(html(<LensBar view="participant" ui={{ ...defaults.ui, lenses: [], focus: null }} eventCount={0} onToggle={noop} />)).toContain(hint);
    expect(html(<LensBar view="participant" ui={defaults.ui} eventCount={0} onToggle={noop} />)).not.toContain(hint);
  });
});

describe('settings panel (sheet 18)', () => {
  const panel = (state, props = {}) =>
    text(
      html(
        <SettingsPanel
          view={state.ui.view}
          ui={state.ui}
          tab="scenario"
          onTab={noop}
          state={state}
          results={compute(state)}
          eventCount={state.events.length}
          onChange={noop}
          {...props}
        />,
      ),
    );

  it('draws the Scenario tab from the registry: every field it shows, with its label', () => {
    for (const view of VIEWS) {
      const state = applyChanges(defaults, { 'ui.view': view });
      const plain = panel(state);
      for (const groupId of SCENARIO_GROUPS) {
        for (const section of groupById(groupId).sections) {
          for (const path of section.fields) {
            const entry = fieldAt(path);
            if (!isShown(entry, state) || entry.more) continue;
            // Rows only the Settings editor shows (the vehicle, the expiration) stay out.
            if (entry.panel === 'none') expect(plain).not.toContain(t(`${entry.key}.label`, {}, view));
            else expect(plain).toContain(t(`${entry.key}.label`, {}, view));
          }
        }
      }
    }
  });

  it('hides fields their settings turn off', () => {
    const off = panel(applyChanges(defaults, { 'plan.exercise.enabled': false }));
    expect(off).toContain('Nothing is taxed until you exercise.');
    expect(off).not.toContain('Shares exercised');
    expect(off).not.toContain('Sale date');
  });

  it('opens More by itself when a field in it needs a fix', () => {
    expect(panel(defaults)).not.toContain('Vesting start');
    const plain = panel(applyChanges(defaults, { 'vesting.start': '2026-02-30', 'ui.view': 'admin' }));
    expect(plain).toContain('Vesting start');
    expect(plain).toContain('Enter a full date, with the month, day and year.');
  });

  it('names the lens in focus on the Lens settings tab, in each lens and view', () => {
    for (const lens of LENSES) {
      for (const view of VIEWS) {
        const state = applyChanges(defaults, { 'ui.view': view, 'ui.lenses': [lens], 'ui.focus': lens });
        expect(panel(state, { tab: 'lens' })).toMatch(/\S/);
      }
    }
  });
});

describe('Lens settings (sheets 13 and 18)', () => {
  const lensPanel = (state) =>
    text(
      html(
        <LensSettings
          view={state.ui.view}
          ui={state.ui}
          state={state}
          results={compute(state)}
          eventCount={state.events.length}
          onChange={noop}
          onFocusLens={noop}
        />,
      ),
    );

  it("gives the participant their own estimates, with the employer's payroll read-only (18A)", () => {
    const plain = lensPanel(defaults);
    expect(plain).toContain('Tax · your taxes');
    for (const label of ['Withholding at exercise', 'Flat 22% supplemental', 'Set by your employer', 'Federal bracket', 'Long-term rate']) {
      expect(plain).toContain(label);
    }
    expect(plain).toContain('State income tax');
    expect(plain).toContain('Net investment income tax (3.8%)');
    expect(plain).toContain('Rates only drive the estimates. The income amounts come from the grant.');
    for (const label of ['Over $1M supplemental', 'Covered employee under 162(m)', 'Corporate tax rate']) expect(plain).not.toContain(label);
  });

  it("gives the administrator company policy, without the participant's rates (18B)", () => {
    const plain = lensPanel(applyChanges(defaults, { 'ui.view': 'admin' }));
    expect(plain).toContain('Tax · company duties');
    for (const label of ['Federal withholding method', 'Flat 22%', 'Aggregate · next', 'Forces 37% on the excess', 'Covered employee under 162(m)', 'Corporate tax rate']) {
      expect(plain).toContain(label);
    }
    expect(plain).toContain("Policy inputs. The bracket and gains rate aren't here");
    for (const label of ['Federal bracket', 'Long-term rate', 'State income tax']) expect(plain).not.toContain(label);
  });

  const filingsPanel = (view) => lensPanel(applyChanges(defaults, { 'ui.view': view, 'ui.lenses': ['filings'], 'ui.focus': 'filings' }));

  it('gives the participant the windows and the 10b5-1 plan, with holder status read-only (Participant vs Admin screen 2)', () => {
    const plain = filingsPanel('participant');
    expect(plain).toContain('Filings · what you file');
    for (const label of ['Section 16 officer', 'Affiliate (Rule 144)', 'Change in Scenario', 'Show trading windows', 'Sell under a 10b5-1 plan']) {
      expect(plain).toContain(label);
    }
    expect(plain).toContain("Closed from the 15th of each quarter's last month through the 25th of the next");
    expect(plain).toContain('A pre-set plan can sell during a blackout');
    expect(plain).toContain("The company usually files your Form 4s, but you're legally responsible for them.");
    for (const label of ['Fiscal year end', 'Pre-clearance required', 'Show proxy disclosures']) expect(plain).not.toContain(label);
  });

  it('gives the administrator the company duties and the window days (Participant vs Admin screen 6)', () => {
    const plain = filingsPanel('admin');
    expect(plain).toContain('Filings · company compliance');
    for (const label of ['Fiscal year end', 'December 31', 'Company files Form 4s for insiders', 'Adds prep tasks two business days out', 'Pre-clearance required', 'Flags trades against the trading windows', 'Show proxy disclosures', 'Show trading windows', 'Closes on day', 'Stays closed through day']) {
      expect(plain).toContain(label);
    }
    expect(plain).toContain("Closed the 15th of a quarter's last month to the 25th of the next");
    expect(plain).not.toContain('Sell under a 10b5-1 plan');
  });

  it('shows a field that needs a fix in either view, so it can be fixed', () => {
    const bad = applyChanges(defaults, { 'settings.tax.participant.stateRate': 0.2, 'ui.view': 'admin' });
    const paths = lensSettingsFields('tax', bad, compute(bad), 'admin').map((e) => e.path);
    expect(paths).toContain('settings.tax.participant.stateRate');
    expect(lensPanel(bad)).toContain('Enter a value from 0% to 15%.');
  });

  it('adds a tab for each open band, in band order', () => {
    const two = applyChanges(defaults, { 'ui.lenses': ['whatIf', 'tax'], 'ui.focus': 'whatIf' });
    const markup = html(<LensSettings view="participant" ui={two.ui} state={two} results={compute(two)} eventCount={0} onChange={noop} onFocusLens={noop} />);
    expect(text(markup)).toMatch(/Tax .*What-if/);
    expect(markup).toMatch(/aria-pressed="true"[^>]*>.*?What-if/);
    expect(text(markup)).toContain(t('lensSettings.whatIf.addEvent', {}, 'participant'));
    expect(lensPanel(defaults)).not.toContain('Accounting');
  });

  it('shows the Rule 144 lookback as a fixed row from the registry, in both views (sheet 6)', () => {
    for (const view of VIEWS) {
      const state = applyChanges(defaults, { 'ui.view': view, 'ui.lenses': ['whatIf'], 'ui.focus': 'whatIf' });
      const plain = lensPanel(state);
      expect(plain).toContain('Rule 144 lookback 3 months');
      expect(plain).not.toContain('Form 144 still applies after leaving');
    }
  });
});

describe('timeline (sheet 22) and Details (sheet 24)', () => {
  it('draws the axis, the spine and the vesting row', () => {
    const plain = text(html(<Timeline view="participant" shown={shownFor(defaults)} dimmed={false} />));
    expect(plain).toContain('Jan 2026 – Jun 2030');
    for (const label of ['Grant', 'Cliff vest · 1,000', 'Exercise · 2,000', 'Sale · 2,000', 'Fully vested', 'Expires']) {
      expect(plain).toContain(label);
    }
    expect(plain).toContain('25% at the cliff, then 1/48 a month');
  });

  it('draws the Filings band with its proxy and window rows (sheet 22C, screen 6)', () => {
    const state = applyChanges(defaults, { 'ui.view': 'admin', 'ui.lenses': ['filings'], 'ui.focus': 'filings' });
    const markup = html(<Timeline view="admin" shown={shownFor(state)} dimmed={false} ui={state.ui} />);
    const plain = text(markup);
    for (const label of ['File Form 4 · code A', 'Due Jan 20, 2026', '2027 proxy', 'SCT option award $18,200', 'Proxy', 'Trading windows', 'Shaded = closed', 'Pre-clearance request lands here']) {
      expect(plain).toContain(label);
    }
    expect(markup).toContain('aria-label="Blackout · Mar 15 – Apr 25, 2029. Pre-clearance request lands here"');
  });

  it('draws the Accounting band as bars with chips beneath, in both views (sheet 9, screens 3 and 7)', () => {
    const admin = applyChanges(defaults, { 'ui.view': 'admin', 'ui.lenses': ['accounting'], 'ui.focus': 'accounting' });
    const markup = html(<Timeline view="admin" shown={shownFor(admin)} dimmed={false} ui={admin.ui} />);
    expect(markup.match(/class="bar[ "]/g)).toHaveLength(17);
    expect(markup.match(/class="bar-outline"/g)).toHaveLength(17);
    expect(markup).toContain('aria-label="Q2 2027: $1,133. Graded: $1,258"');
    expect(text(markup)).toContain('Excess tax benefit $4,389');
    const participant = applyChanges(admin, { 'ui.view': 'participant' });
    const plain = text(html(<Timeline view="participant" shown={shownFor(participant)} dimmed={false} ui={participant.ui} />));
    expect(plain).toContain('About $1,138 a full quarter, Jan 2026 to Jan 2030');
    expect(plain).toContain('Fair value $4.55');
  });

  it('shows only its title before there is a valid scenario', () => {
    expect(text(html(<Timeline view="participant" shown={null} dimmed />)).trim()).toBe('Timeline');
  });

  const timeline = (state) => text(html(<Timeline view={state.ui.view} shown={shownFor(state)} dimmed={false} ui={state.ui} />));

  it('adds the Tax band under the vesting row while the lens is open (sheet 22A)', () => {
    const plain = timeline(defaults);
    expect(plain).toContain('Tax Your taxes');
    for (const chip of ['No tax at grant', 'Ordinary income $30,000 Withheld $8,895', 'W-2 arrives', 'Long-term gain $14,000 Est. tax $2,632', '1099-B arrives']) {
      expect(plain).toContain(chip);
    }
    expect(plain).toContain('Held 1 yr 1 mo → long-term');
    expect(plain).toContain('Tax for 2028 and 2029 uses rates projected from 2026.');
    expect(plain.indexOf('Vesting')).toBeLessThan(plain.indexOf('Your taxes'));

    const closed = applyChanges(defaults, { 'ui.lenses': [], 'ui.focus': null });
    expect(timeline(closed)).not.toContain('Your taxes');
  });

  it("shows the company's duties in the Administrator view (sheet 7)", () => {
    const plain = timeline(applyChanges(defaults, { 'ui.view': 'admin' }));
    expect(plain).toContain('Tax Company duties');
    for (const chip of ['Nothing to withhold', 'Withhold $8,895', 'Employer FICA $2,295', 'Deduction $30,000', 'Furnish W-2', 'No company tax at sale']) {
      expect(plain).toContain(chip);
    }
  });

  it('marks the selected chip and the band in focus', () => {
    const state = applyChanges(defaults, { 'ui.selection': 'tax:income' });
    const markup = html(<Timeline view="participant" shown={shownFor(state)} dimmed={false} ui={state.ui} />);
    expect(markup).toMatch(/class="chip tax event selected" aria-pressed="true"/);
    expect(markup.match(/aria-pressed="true"/g)).toHaveLength(2);
    expect(markup).toMatch(/class="band-name tax" aria-pressed="true"/);
  });

  it('teaches with an empty band and offers to plan an exercise (22G)', () => {
    const plain = timeline(applyChanges(defaults, { 'plan.exercise.enabled': false }));
    expect(plain).toContain('No tax at vest');
    expect(plain).toContain('Nothing is taxed until you exercise. + Plan an exercise');
    expect(plain).not.toContain('Ordinary income');
  });

  it('names what it leaves out, with no numbers, and replaces a band the engine disagrees with', () => {
    const plain = timeline(applyChanges(defaults, { 'plan.exercise.method': 'netExercise' }));
    expect(plain).toContain('Not modeled yet: net exercise');
    expect(plain).not.toMatch(/Withheld \$/);

    const r = compute(defaults);
    const broken = { ...r, findings: [...r.findings, { id: 'modelError', level: 'modelError', items: ['tax'], values: {}, cite: 'test', fix: null }] };
    const band = taxBand(defaults, broken, 'participant');
    const markup = html(<Band view="participant" lens="tax" band={band} at={() => 0} width={880} selection={null} onSelect={noop} onFocusLens={noop} onPlanExercise={noop} />);
    expect(text(markup)).toContain("Tax couldn't be calculated");
    expect(markup).toContain('role="status"');
  });

  it('keeps every chip inside the track and clear of the others in its row', () => {
    for (const width of [500, 880, 1200]) {
      for (const view of VIEWS) {
        const state = applyChanges(defaults, { 'ui.view': view });
        const band = taxBand(state, compute(state), view);
        const scale = makeScale(['2026-01-01', '2030-07-01'], width);
        const { chips } = layoutBand(band, (d) => Math.round(scale(toUtc(d))), width);
        for (const c of chips) {
          expect(c.left).toBeGreaterThanOrEqual(0);
          expect(c.left + c.w).toBeLessThanOrEqual(width);
          for (const o of chips) {
            if (o === c || o.top !== c.top) continue;
            expect(c.left + c.w <= o.left || o.left + o.w <= c.left, `${c.id} and ${o.id} at ${width}`).toBe(true);
          }
        }
      }
    }
  });

  it('puts the panel for the lens in focus beside Details, as a table (sheet 23)', () => {
    const markup = html(<BottomPanel panel={bottomPanel(defaults, compute(defaults), 'participant', 'tax')} dimmed={false} />);
    expect(markup).toContain('<th scope="row">Net to you</th><td class="amount">$29,473</td>');
    const admin = html(<BottomPanel panel={bottomPanel(defaults, compute(defaults), 'admin', 'tax')} dimmed />);
    expect(admin).toContain('<th scope="col">W-2 box</th>');
    expect(admin).toContain('dimmed');
    expect(bottomPanel(defaults, compute(defaults), 'participant', null)).toBeNull();
    // What-if compares two columns (walkthrough page 11).
    const term = { ...defaults, events: [{ id: 'e1', type: 'termination', date: '2027-10-01', reason: 'withoutCause' }] };
    const whatIf = html(<BottomPanel panel={bottomPanel(term, compute(term), 'participant', 'whatIf')} dimmed={false} />);
    expect(whatIf).toContain('<th scope="col" class="amount">Baseline</th><th scope="col" class="amount">With termination</th>');
    expect(whatIf).toContain('<th scope="row">Forfeited</th><td class="amount">0</td><td class="amount">2,334</td>');
  });

  it('draws the Accounting panels: two cards, or the journal with debits and credits (screens 3 and 7)', () => {
    const cards = html(<BottomPanel panel={bottomPanel(defaults, compute(defaults), 'participant', 'accounting')} dimmed={false} />);
    expect(text(cards)).toContain("Company's expense $18,200 4,000 × $4.55, fixed at grant");
    const journal = html(<BottomPanel panel={bottomPanel(defaults, compute(defaults), 'admin', 'accounting', 'accounting:q2027Q2')} dimmed={false} />);
    expect(journal).toContain('<th scope="rowgroup" rowSpan="2">Q2 2027</th><td>Compensation expense</td><td class="amount">1,133</td>');
    expect(journal).toContain('<td class="credit-account">APIC: stock options</td><td class="amount"></td><td class="amount">1,133</td>');
  });

  it('shows a topic with its eyebrow, math button, common mistake and rule (sheet 24B)', () => {
    const details = detailsFor('tax:income', defaults, compute(defaults), 'participant', ['tax']);
    const markup = html(<DetailsPanel view="participant" dimmed={false} details={details} selection="tax:income" />);
    const plain = text(markup);
    expect(markup).toContain('class="details-eyebrow tax"');
    expect(plain).toContain('Selected · Tax · Mar 2, 2028 The withholding gap');
    expect(markup).toContain('aria-expanded="false">Show the math</button>');
    expect(plain).toContain('Common mistake: the 1099-B may show $20,000 as your basis.');
    expect(plain).toContain('Rule: Optional flat rate for supplemental wages, Treas. Reg. §31.3402(g)-1 · rates projected from 2026');
  });

  it('suggests three things to click with nothing selected (CLAUDE.md 7.8.9)', () => {
    const suggestions = suggestionsFor(defaults, compute(defaults), 'participant', ['tax']);
    const plain = text(html(<DetailsPanel view="participant" dimmed={false} suggestions={suggestions} />));
    expect(plain).toContain('Try one of these Ordinary income $30,000 Long-term gain $14,000 1099-B arrives');
  });

  it('is never blank in Details', () => {
    expect(text(html(<DetailsPanel view="admin" dimmed={false} />))).toContain('Click anything on the timeline');
  });
});

describe('the whole screen', () => {
  let saved;
  beforeEach(() => {
    saved = globalThis.window;
  });
  afterEach(() => {
    globalThis.window = saved;
  });

  const open = (hash) => {
    globalThis.window = { location: { hash, origin: 'http://localhost', pathname: '/', search: '' } };
    return text(html(<App />));
  };

  it('opens on the default example', () => {
    const plain = open('');
    expect(plain).toContain('Exercise 2,000 at $25.00 · Mar 2, 2028');
    expect(plain).toContain('A teaching tool, not tax or legal advice.');
    expect(plain).not.toContain('Reset');
  });

  it('opens a shared link on its own scenario, in its own view', () => {
    const linked = applyChanges(defaults, { 'plan.exercise.date': '2028-06-01', 'ui.view': 'admin' });
    const plain = open(hashFor(linked));
    expect(plain).toContain('Exercise 2,000 at $25.00 · Jun 1, 2028');
    expect(plain).toContain('US GAAP · straight-line');
    expect(plain).toContain('Reset');
    expect(plain).not.toContain('Changed since the shared link');
  });

  it('opens a link with a bad value on the field to fix, with no numbers for it', () => {
    const plain = open(hashFor(applyChanges(defaults, { 'plan.exercise.shares': 3000 })));
    expect(plain).toContain('Only 2,083 are vested on Mar 2, 2028.');
    expect(plain).toContain('Shares exercised needs a fix');
    expect(plain).not.toContain('Cliff vest');
  });

  it('says so when a link can\'t be read', () => {
    expect(open('#s=not-a-scenario')).toContain('This link couldn\'t be read');
  });
});
