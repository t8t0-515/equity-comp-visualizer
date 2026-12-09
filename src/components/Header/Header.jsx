// Header (How It Works sheet 17): the title, the vehicle, the view and Share.
// Only NSO is built; the other vehicles stay visible, dashed, each with a
// tooltip saying it's coming later. Reset shows when it would change something
// (sheet 17E). At about 1,100px the tabs fold into a select (17F); while the
// "Changed since the shared link" pill shows, they fold sooner, so the header
// stays on one line.

import { useEffect, useRef, useState } from 'react';
import content from '../../content/content.json';
import { forView } from '../../lib/text.js';
import { VIEWS } from '../../state/ui.js';

const VEHICLES = Object.keys(content.app.vehicles);
const COPIED_MS = 3000;

// "ISO · coming later. ISOs follow…" → the bold first sentence, then the rest.
function splitTooltip(text) {
  const at = text.indexOf('. ');
  return at < 0 ? [text, ''] : [text.slice(0, at), text.slice(at + 2)];
}

function VehicleTabs({ t }) {
  return (
    <div className="vehicle-tabs" role="group" aria-label={t('app.vehicleLabel')}>
      {VEHICLES.map((id) => {
        const vehicle = content.app.vehicles[id];
        if (vehicle.status !== 'later') {
          return (
            <button key={id} type="button" className="vehicle-tab" aria-pressed="true">
              {t(`app.vehicles.${id}.label`)}
            </button>
          );
        }
        const [title, body] = splitTooltip(t(`app.vehicles.${id}.tooltip`));
        return (
          <button key={id} type="button" className="vehicle-tab has-tip" aria-pressed="false" aria-disabled="true" aria-describedby={`tip-${id}`}>
            {t(`app.vehicles.${id}.label`)}
            <span className="tip" role="tooltip" id={`tip-${id}`}>
              <strong>{title}</strong>
              {body}
            </span>
          </button>
        );
      })}
    </div>
  );
}

function VehicleSelect({ t }) {
  return (
    <label className="vehicle-select">
      {t('app.vehicleLabel')}
      <select value="nso" onChange={() => {}}>
        {VEHICLES.map((id) => {
          const later = content.app.vehicles[id].status === 'later';
          return (
            <option key={id} value={id} disabled={later}>
              {later ? splitTooltip(t(`app.vehicles.${id}.tooltip`))[0] : t(`app.vehicles.${id}.label`)}
            </option>
          );
        })}
      </select>
    </label>
  );
}

function ShareButton({ t, getLink }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function share() {
    const link = getLink();
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      // Clipboard refused (an insecure page, say): copy through a hidden field.
      const field = document.createElement('textarea');
      field.value = link;
      field.setAttribute('readonly', '');
      field.style.position = 'fixed';
      field.style.opacity = '0';
      document.body.append(field);
      field.select();
      document.execCommand('copy');
      field.remove();
    }
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), COPIED_MS);
  }

  return (
    <>
      <button type="button" className={`button share-button has-tip${copied ? ' copied' : ''}`} onClick={share} aria-describedby="share-tip">
        {copied ? t('app.linkCopied') : t('app.share')}
        <span className="tip align-end" role="tooltip" id="share-tip">
          {t('app.shareHelp')}
        </span>
      </button>
      <span className="sr-only" role="status">
        {copied ? t('app.linkCopied') : ''}
      </span>
    </>
  );
}

export function Header({ view, canReset, changedSinceLink, onReset, onSetView, getLink }) {
  const { t } = forView(view);
  return (
    <header className={changedSinceLink ? 'header with-link' : 'header'}>
      <div className="header-title">
        <h1>{t('app.title')}</h1>
        <p>
          <span className="subtitle-long">{t('app.subtitle')}</span>
          <span className="subtitle-short">{t('app.subtitleShort')}</span>
        </p>
      </div>
      {changedSinceLink && <span className="pill">{t('app.changedSinceLink')}</span>}
      {canReset && (
        <button type="button" className="button has-tip" onClick={onReset} aria-describedby="reset-tip">
          {t('app.reset')}
          <span className="tip" role="tooltip" id="reset-tip">
            {t('app.resetHelp')}
          </span>
        </button>
      )}
      <VehicleTabs t={t} />
      <VehicleSelect t={t} />
      <div className="view-switch" role="group" aria-labelledby="view-as">
        <span id="view-as">{t('app.viewAs')}</span>
        <span className="segment">
          {VIEWS.map((id) => (
            <button key={id} type="button" aria-pressed={view === id} onClick={() => onSetView(id)}>
              {t(`app.views.${id}`)}
            </button>
          ))}
        </span>
      </div>
      <ShareButton t={t} getLink={getLink} />
    </header>
  );
}

export function LinkNotice({ view, notice, onDismiss }) {
  const { t } = forView(view);
  return (
    <div className="link-notice" role="status">
      <p>{t(`app.linkNotice.${notice}`)}</p>
      <button type="button" className="button small" onClick={onDismiss}>
        {t('app.linkNotice.dismiss')}
      </button>
    </div>
  );
}
