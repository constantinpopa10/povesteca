import { useEffect, useState } from 'preact/hooks';
import { useT } from './store.js';
import { IMAGE_MODELS, TEXT_MODELS } from './ai-models.js';

export function AdminPage() {
  const [t] = useT();
  const [settings, setSettings] = useState(null);
  const [models, setModels] = useState({ text:TEXT_MODELS, image:IMAGE_MODELS });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    document.title = `${t.adminTitle} · Povesteca`;
    let active = true;
    fetch('/api/admin/ai-settings').then(async response => {
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body.settings) throw new Error('settings');
      if (active) setSettings(body.settings);
    }).catch(() => {
      if (active) { setFailed(true); setMessage('load-error'); }
    });
    fetch('/api/admin/ai-models').then(async response => {
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !Array.isArray(body.models?.text) || !Array.isArray(body.models?.image))
        throw new Error('models');
      if (active) setModels(body.models);
    }).catch(() => {});
    return () => { active = false; };
  }, [t.adminTitle, t.adminLoadError]);

  async function save(event) {
    event.preventDefault();
    if (!settings || busy) return;
    setBusy(true);
    setMessage('');
    setFailed(false);
    try {
      const response = await fetch('/api/admin/ai-settings', {
        method:'POST',
        headers:{ 'content-type':'application/json' },
        body:JSON.stringify({ ...settings, comicRetries:Number(settings.comicRetries) }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body.settings) throw new Error('settings');
      setSettings(body.settings);
      setMessage('saved');
    } catch {
      setFailed(true);
      setMessage('save-error');
    } finally { setBusy(false); }
  }

  const savedTextName = settings
    ? settings.textModel.startsWith('@cf/')
      ? `Cloudflare · ${settings.textModel} · salvat`
      : `NVIDIA · ${settings.textModel} · salvat`
    : '';
  const textModels = settings && models.text.some(model => model.id === settings.textModel)
    ? models.text : settings ? [{ id:settings.textModel, name:savedTextName }, ...models.text] : models.text;
  const imageModels = settings && models.image.some(model => model.id === settings.imageModel)
    ? models.image : settings ? [{ id:settings.imageModel, name:`${settings.imageModel} · salvat` }, ...models.image] : models.image;

  return (
    <main id="main" tabIndex="-1" class="wrap page admin-page">
      <header class="page-head">
        <h1>{t.adminTitle}</h1>
        <p class="lead">{t.adminDescription}</p>
        <p class="admin-warning" role="note">{t.adminLanWarning}</p>
      </header>
      {!settings && !failed && <p role="status">{t.adminLoading}</p>}
      {settings && <form class="admin-settings" onSubmit={save}>
        <label>
          <strong>{t.adminTextModel}</strong>
          <select value={settings.textModel}
            onChange={event => setSettings({ ...settings, textModel:event.currentTarget.value })}>
            {textModels.map(model => <option value={model.id} key={model.id}>{model.name}</option>)}
          </select>
        </label>
        <label>
          <strong>{t.adminImageModel}</strong>
          <select value={settings.imageModel}
            onChange={event => setSettings({ ...settings, imageModel:event.currentTarget.value })}>
            {imageModels.map(model => <option value={model.id} key={model.id}>{model.name}</option>)}
          </select>
        </label>
        <p class="muted">{t.adminModelHint}</p>
        <label>
          <strong>{t.adminComicRetries}</strong>
          <select value={settings.comicRetries}
            onChange={event => setSettings({ ...settings, comicRetries:Number(event.currentTarget.value) })}>
            {[0, 1, 2, 3, 4, 5].map(count => <option value={count} key={count}>{count}</option>)}
          </select>
        </label>
        <p class="muted">{t.adminRetriesHint}</p>
        <button type="submit" class="btn primary" disabled={busy}>{busy ? t.adminSaving : t.adminSave}</button>
        {message && <p role={failed ? 'alert' : 'status'}>
          {message === 'saved' ? t.adminSaved : message === 'load-error' ? t.adminLoadError : t.adminSaveError}
        </p>}
      </form>}
    </main>
  );
}
