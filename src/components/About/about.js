// The About page (CLAUDE.md 7.13): what the tool is, what it covers, how it's
// built, and what it will never do. Opened from the footer, in a dialog like
// the wiki's articles. Pure: the view in, words out. The scope stages are How
// It Works sheet 17's V1, Next and Later columns; "Not planned" is the "never
// do" list.

import { rulesForYear } from '../../engine/reference.js';
import { forView, lookup } from '../../lib/text.js';

const STAGES = ['v1', 'next', 'later'];

/**
 * { eyebrow, title, close, body: [text], disclaimer, scope: { heading, intro,
 * stages: [{ id, title, note, items }] }, howBuilt: { heading, items },
 * notPlanned: { heading, items } }.
 */
export function aboutFor(view) {
  const { t, tf } = forView(view);
  const about = lookup('app.about');
  // The newest year file; a later year reuses it, labeled as projected (7.2.13).
  const year = rulesForYear(Infinity).projectedFrom;
  return {
    eyebrow: t('app.about.eyebrow'),
    title: t('app.about.title'),
    close: t('app.about.close'),
    body: [...about.body, tf('app.about.rulesYear', { year })],
    disclaimer: t('app.disclaimer'),
    scope: {
      heading: t('app.about.scopeTitle'),
      intro: t('scope.intro'),
      stages: STAGES.map((id) => ({
        id,
        title: t(`scope.stages.${id}.title`),
        note: t(`scope.stages.${id}.note`),
        items: lookup(`scope.stages.${id}.items`),
      })),
    },
    howBuilt: { heading: t('app.about.howBuiltTitle'), items: about.howBuilt },
    notPlanned: { heading: t('app.about.notPlannedTitle'), items: about.notPlanned },
  };
}
