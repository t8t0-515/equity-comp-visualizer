// The About page (How It Works sheet 16, walkthrough page 21): what the tool
// covers, what comes next and later, what it simplifies, where its rules come
// from, how it's built, and what it will never do. A dialog over the screen,
// opened from the footer, so the scenario stays as it is. No wireframe draws
// it; its sections follow sheet 16's columns and page 21's three boxes.

import { useEffect, useRef } from 'react';
import content from '../../content/content.json';
import { rulesForYear } from '../../engine/reference.js';
import { forView } from '../../lib/text.js';

const ABOUT = content.app.about;

/** The values the About words name, from the latest year file. */
export function aboutValues() {
  const latest = rulesForYear(Infinity);
  return { year: latest.projectedFrom ?? latest.year, supplementalRate: latest.values.supplementalFlatRate };
}

function List({ base, items, tf, values }) {
  return (
    <ul>
      {items.map((_, i) => (
        <li key={i}>{tf(`${base}.${i}`, values)}</li>
      ))}
    </ul>
  );
}

/** The dialog's body, without the dialog element: rendered on its own in tests. */
export function AboutBody({ view }) {
  const { t, tfUsing } = forView(view);
  const values = aboutValues();
  const tf = tfUsing;
  return (
    <div className="about-body">
      {ABOUT.body.map((_, i) => (
        <p key={i}>{t(`app.about.body.${i}`)}</p>
      ))}

      <h3>{t('app.about.scopeTitle')}</h3>
      <div className="about-scope">
        {Object.keys(ABOUT.scope).map((id) => (
          <section key={id} className={`about-column about-${id}`} aria-labelledby={`about-${id}`}>
            <h4 id={`about-${id}`}>{t(`app.about.scope.${id}.title`)}</h4>
            {ABOUT.scope[id].note && <p className="about-note">{t(`app.about.scope.${id}.note`)}</p>}
            <List base={`app.about.scope.${id}.items`} items={ABOUT.scope[id].items} tf={tf} values={values} />
          </section>
        ))}
      </div>

      <h3>{t('app.about.simplifiesTitle')}</h3>
      <List base="app.about.simplifies" items={ABOUT.simplifies} tf={tf} values={values} />

      <h3>{t('app.about.sourcesTitle')}</h3>
      <p>{t('app.about.sourcesIntro')}</p>
      <dl className="about-sources">
        {ABOUT.sources.map((_, i) => (
          <div key={i}>
            <dt>{t(`app.about.sources.${i}.lens`)}</dt>
            <dd>{t(`app.about.sources.${i}.text`)}</dd>
          </div>
        ))}
      </dl>

      <h3>{t('app.about.howBuiltTitle')}</h3>
      <List base="app.about.howBuilt" items={ABOUT.howBuilt} tf={tf} values={values} />

      <h3>{t('app.about.notPlannedTitle')}</h3>
      <List base="app.about.notPlanned" items={ABOUT.notPlanned} tf={tf} values={values} />

      <p className="about-disclaimer">{t('app.disclaimer')}</p>
    </div>
  );
}

export function About({ view, onClose }) {
  const { t } = forView(view);
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open && dialog.showModal) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      className="about-dialog"
      aria-labelledby="about-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <header className="about-head">
        <h2 id="about-title">{t('app.about.title')}</h2>
        <button type="button" className="button" onClick={onClose}>
          {t('app.about.close')}
        </button>
      </header>
      <AboutBody view={view} />
    </dialog>
  );
}
