// Details (How It Works sheet 24). It explains whatever was clicked last;
// with nothing selected it says what it's for (sheet 24A). The three
// suggestions to click arrive with the first topics, in the Tax lens
// (milestone 3), since until then there's nothing for them to open.

import { forView } from '../../lib/text.js';

export function DetailsPanel({ view, dimmed }) {
  const { t } = forView(view);
  return (
    <section className={`card details${dimmed ? ' dimmed' : ''}`} aria-labelledby="details-heading">
      <p className="details-label">{t('details.empty.title')}</p>
      <h3 id="details-heading">{t('details.empty.heading')}</h3>
      <p>{t('details.empty.text')}</p>
    </section>
  );
}
