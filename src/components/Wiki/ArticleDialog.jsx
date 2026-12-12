// The article dialog (CLAUDE.md 7.12.4): a wide dialog like the Settings
// editor's, full screen at about 1,100px, closed by Escape. A link to a term
// with its own article opens it here, with "Back to" the one before; a link to
// any other term closes the dialog and opens the term's entry in Details.

import { useEffect, useRef } from 'react';
import { forView } from '../../lib/text.js';
import { LinkedText } from '../DetailsPanel/LinkedText.jsx';
import { W2Exhibit } from './W2Exhibit.jsx';

export function ArticleDialog({ view, article, back = null, onClose, onTerm, onBack }) {
  const { t } = forView(view);
  const dialogRef = useRef(null);
  const titleRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open && dialog.showModal) dialog.showModal();
  }, []);
  // Each article that opens takes focus at its title, and starts at the top.
  useEffect(() => {
    titleRef.current?.focus();
    dialogRef.current?.querySelector('.article-body')?.scrollTo?.(0, 0);
  }, [article.term]);

  return (
    <dialog
      ref={dialogRef}
      className="article-dialog"
      aria-labelledby="article-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <header className="article-head">
        <div className="article-title">
          <p className={`details-eyebrow ${article.lens}`}>{article.eyebrow}</p>
          <h2 id="article-title" ref={titleRef} tabIndex={-1}>
            {article.title}
          </h2>
        </div>
        <button type="button" className="icon-button" aria-label={t('wiki.close')} onClick={onClose}>
          <span aria-hidden="true">×</span>
        </button>
      </header>
      <div className="article-body">
        {back && (
          <p className="article-back">
            <button type="button" className="link-button" onClick={onBack}>
              {back.label}
            </button>
          </p>
        )}
        {article.sections.map((section) => (
          <section key={section.id} className={`article-section ${section.id}`} aria-labelledby={`article-${section.id}`}>
            <h3 id={`article-${section.id}`}>{section.heading}</h3>
            {section.paragraphs.map((paragraph) => (
              <p key={paragraph}>
                <LinkedText text={paragraph} onTerm={onTerm} />
              </p>
            ))}
          </section>
        ))}
        {article.exhibit && (
          <section className="article-section exhibit" aria-labelledby="article-exhibit">
            <h3 id="article-exhibit">{article.exhibit.heading}</h3>
            {article.exhibit.kind === 'w2' && <W2Exhibit exhibit={article.exhibit} />}
          </section>
        )}
        <section className="article-section sources" aria-labelledby="article-sources">
          <h3 id="article-sources">{t('wiki.sections.sources')}</h3>
          <ul>
            {article.sources.map((source) => (
              <li key={source.label}>
                {source.url ? (
                  <a href={source.url} target="_blank" rel="noopener noreferrer">
                    {source.label}
                    <span aria-hidden="true"> ↗</span>
                    <span className="sr-only"> {t('wiki.newTab')}</span>
                  </a>
                ) : (
                  source.label
                )}
              </li>
            ))}
          </ul>
          <p className="article-checked">{article.checked}</p>
        </section>
      </div>
    </dialog>
  );
}
