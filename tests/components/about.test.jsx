// The About page (How It Works sheet 16, walkthrough page 21), rendered to
// HTML without a browser. A missing key or placeholder throws in tests.

import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import content from '../../src/content/content.json';
import { About, AboutBody, aboutValues } from '../../src/components/About/About.jsx';
import App from '../../src/App.jsx';
import { VIEWS } from '../../src/state/ui.js';

const text = (markup) =>
  markup
    .replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ');

const about = content.app.about;

describe('About page', () => {
  it('reads its year and withholding rate from the latest year file', () => {
    expect(aboutValues()).toEqual({ year: 2026, supplementalRate: 0.22 });
  });

  it.each(VIEWS)('shows every section in the %s view', (view) => {
    const page = text(renderToStaticMarkup(<AboutBody view={view} />));
    for (const title of ['scopeTitle', 'simplifiesTitle', 'sourcesTitle', 'howBuiltTitle', 'notPlannedTitle']) expect(page).toContain(about[title]);
    for (const column of Object.values(about.scope)) {
      expect(page).toContain(column.title);
      for (const item of column.items) expect(page).toContain(item);
    }
    for (const source of about.sources) expect(page).toContain(source.text);
    for (const item of about.notPlanned) expect(page).toContain(item);
    expect(page).toContain('flat 22% supplemental rate');
    expect(page).toContain('Rates and thresholds are from 2026. Later years use them too, labeled "projected from 2026".');
    expect(page).toContain(content.app.disclaimer);
  });

  it('is a dialog named by its title, with a Close button', () => {
    const markup = renderToStaticMarkup(<About view="participant" onClose={() => {}} />);
    expect(markup).toMatch(/^<dialog[^>]*aria-labelledby="about-title"/);
    expect(markup).toContain(`<h2 id="about-title">${about.title}</h2>`);
    expect(text(markup)).toContain(about.close);
  });

  const saved = globalThis.window;
  afterEach(() => {
    globalThis.window = saved;
  });

  it('is opened from a button in the footer, beside the disclaimer', () => {
    globalThis.window = { location: { hash: '', origin: 'http://localhost', pathname: '/', search: '' } };
    const page = renderToStaticMarkup(<App />);
    const footer = page.slice(page.indexOf('<footer'));
    expect(footer).toMatch(new RegExp(`<button type="button" class="link-button">${about.open}</button>`));
  });
});
