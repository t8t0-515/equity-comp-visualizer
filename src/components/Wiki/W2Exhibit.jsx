// The sample W-2 (CLAUDE.md 7.12.6): the boxes the article explains, filled
// from the scenario, with each filled box's words in a list beside the form.
// The form reads in the official form's order; the list then reads the boxes
// in the same order, so a screen reader meets them in turn.

export function W2Exhibit({ exhibit }) {
  if (exhibit.none) return <p className="exhibit-none">{exhibit.none}</p>;
  return (
    <div className="exhibit-layout">
      <figure className="w2-form" aria-label={exhibit.label}>
        <p className="exhibit-stamp">{exhibit.stamp}</p>
        <div className="w2-grid">
          <div className="w2-identity">
            {exhibit.identity.map((field) => (
              <div key={field.box} className={`w2-box w2-box-${field.box}`}>
                <span className="w2-label">
                  <b>{field.box}</b> {field.label}
                </span>
                <span className="w2-value">{field.value}</span>
              </div>
            ))}
          </div>
          <div className="w2-amounts">
            {exhibit.boxes.map((box) => (
              <div key={box.box} className={`w2-box w2-box-${box.box}${box.adds ? ' filled' : ''}`}>
                <span className="w2-label">
                  <b>{box.box}</b> {box.label}
                </span>
                {box.code ? (
                  <span className="w2-code-row">
                    <span className="w2-code">
                      <span className="w2-code-label">{box.codeLabel}</span> {box.code}
                    </span>
                    <span className="w2-value">{box.amount}</span>
                  </span>
                ) : (
                  <span className={`w2-value${box.adds ? '' : ' empty'}`}>{box.amount}</span>
                )}
              </div>
            ))}
          </div>
        </div>
        <figcaption className="w2-foot">
          <span>{exhibit.formName}</span> <b>{exhibit.year}</b>
        </figcaption>
      </figure>
      <div className="exhibit-callouts">
        <h4>{exhibit.calloutsHeading}</h4>
        <ol>
          {exhibit.boxes.map((box) => (
            <li key={box.box}>{box.callout}</li>
          ))}
        </ol>
        {exhibit.projected && <p className="exhibit-note">{exhibit.projected}</p>}
        <p className="exhibit-note">{exhibit.edition}</p>
      </div>
    </div>
  );
}
