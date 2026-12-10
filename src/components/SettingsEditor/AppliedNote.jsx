// The green note after the editor applies a draft (Settings editor screen 4):
// what changed, with Undo, which restores every change at once, and Edit
// again, which reopens the editor.

import { forView } from '../../lib/text.js';

export function AppliedNote({ view, note, onUndo, onEditAgain, onDismiss }) {
  const { t } = forView(view);
  return (
    <section className="card applied-note" role="status" aria-label={t('editor.applied.region')}>
      <p>
        <strong>{note.lead}</strong> {note.items.join(t('editor.summaries.separator'))}
        {note.items.length > 0 && '.'}
        {note.cleared.map((text) => (
          <span key={text}> {text}.</span>
        ))}
      </p>
      <div className="applied-actions">
        <button type="button" className="button small" onClick={onUndo}>
          {t('editor.applied.undo')}
        </button>
        <button type="button" className="button small" onClick={onEditAgain}>
          {t('editor.applied.editAgain')}
        </button>
        <button type="button" className="icon-button" aria-label={t('editor.applied.dismiss')} onClick={onDismiss}>
          <span aria-hidden="true">×</span>
        </button>
      </div>
    </section>
  );
}
