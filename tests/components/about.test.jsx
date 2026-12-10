// The About page (CLAUDE.md 7.13): opened from the footer, in a dialog like
// the articles. Its scope is How It Works sheet 17's columns.

import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { AboutDialog } from '../../src/components/About/AboutDialog.jsx';
import { aboutFor } from '../../src/components/About/about.js';

describe('the About page', () => {
  const about = aboutFor('participant');

  it('says what the tool is, names the rules year, and says it is not advice', () => {
    expect(about.title).toBe('About this tool');
    expect(about.body[0]).toMatch(/^The Equity Comp Visualizer puts one stock option grant on one timeline/);
    expect(about.body.at(-1)).toBe('Rates, thresholds and deadlines come from the 2026 rules, each with its source. A later year uses them too, and its figures say "projected from 2026".');
    expect(about.disclaimer).toBe("A teaching tool, not tax or legal advice. Real outcomes depend on the plan documents and each person's facts.");
  });

  it('shows sheet 17\'s V1, Next and Later columns, then what it will never do', () => {
    expect(about.scope.stages.map((s) => [s.title, s.note])).toEqual([
      ['First release', 'In this release'],
      ['Next', 'Labeled "Next" where it shows'],
      ['Later', 'Shown as disabled tabs and options'],
    ]);
    expect(about.scope.stages[0].items).toHaveLength(9);
    expect(about.scope.stages[1].items[0]).toMatch(/^Seven more events/);
    expect(about.notPlanned.heading).toBe('What it will never do');
    expect(about.notPlanned.items[0]).toMatch(/^Give tax or legal advice/);
    expect(about.howBuilt.items).toHaveLength(4);
  });

  it('reads the same in both views', () => {
    expect(aboutFor('admin')).toEqual(about);
  });

  it('draws a labeled dialog with its sections and no placeholders', () => {
    const html = renderToStaticMarkup(<AboutDialog about={about} onClose={() => {}} />);
    expect(html).toContain('<dialog class="article-dialog about-dialog" aria-labelledby="about-title">');
    expect(html).toContain('<h2 id="about-title" tabindex="-1">About this tool</h2>');
    expect(html).toContain('aria-label="Close About"');
    for (const heading of ['What it covers', "How it&#x27;s built", 'What it will never do']) expect(html).toContain(heading);
    expect(html).not.toMatch(/\{\w+\}|\[\[/);
  });
});
