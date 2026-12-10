// The About dialog (CLAUDE.md 7.13): opened from the footer, built like the
// article dialog (7.12.4). Escape closes it, its title takes focus, and
// closing returns focus to the footer link. Not saved in the link.

import { useEffect, useRef } from 'react';

function List({ items }) {
  return (
    <ul>
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

export function AboutDialog({ about, onClose }) {
  const dialogRef = useRef(null);
  const titleRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open && dialog.showModal) dialog.showModal();
    titleRef.current?.focus();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="article-dialog about-dialog"
      aria-labelledby="about-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <header className="article-head">
        <div className="article-title">
          <p className="details-eyebrow">{about.eyebrow}</p>
          <h2 id="about-title" ref={titleRef} tabIndex={-1}>
            {about.title}
          </h2>
        </div>
        <button type="button" className="icon-button" aria-label={about.close} onClick={onClose}>
          <span aria-hidden="true">×</span>
        </button>
      </header>
      <div className="article-body">
        <section className="article-section">
          {about.body.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
          <p className="about-disclaimer">{about.disclaimer}</p>
        </section>
        <section className="article-section" aria-labelledby="about-scope">
          <h3 id="about-scope">{about.scope.heading}</h3>
          <p>{about.scope.intro}</p>
          <div className="about-stages">
            {about.scope.stages.map((stage) => (
              <section key={stage.id} className={`about-stage ${stage.id}`} aria-labelledby={`about-stage-${stage.id}`}>
                <h4 id={`about-stage-${stage.id}`}>{stage.title}</h4>
                <p className="about-note">{stage.note}</p>
                <List items={stage.items} />
              </section>
            ))}
          </div>
        </section>
        <section className="article-section" aria-labelledby="about-built">
          <h3 id="about-built">{about.howBuilt.heading}</h3>
          <List items={about.howBuilt.items} />
        </section>
        <section className="article-section" aria-labelledby="about-never">
          <h3 id="about-never">{about.notPlanned.heading}</h3>
          <List items={about.notPlanned.items} />
        </section>
      </div>
    </dialog>
  );
}
