import { useEffect, useState } from 'preact/hooks';
import { useT } from './store.js';
import { IMAGE_MODELS, TEXT_MODELS } from './ai-models.js';

export function AdminPage() {
  const [t, lang] = useT();
  const [settings, setSettings] = useState(null);
  const [models, setModels] = useState({ text:TEXT_MODELS, image:IMAGE_MODELS });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const [testModel, setTestModel] = useState('');
  const [prompt, setPrompt] = useState('');
  const [imageChat, setImageChat] = useState([]);
  const [testingImage, setTestingImage] = useState(false);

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

  async function testImage(event) {
    event.preventDefault();
    const text = prompt.trim();
    const model = testModel || settings?.imageModel;
    if (!text || !model || testingImage) return;
    setPrompt('');
    setTestingImage(true);
    setImageChat(items => [...items, { prompt:text, model, pending:true }]);
    try {
      const response = await fetch('/api/admin/test-image', {
        method:'POST', headers:{ 'content-type':'application/json' },
        body:JSON.stringify({ model, prompt:text }),
      });
      const body = await response.json().catch(() => ({}));
      setImageChat(items => items.map((item, index) => index === items.length - 1
        ? { ...item, pending:false, artwork:response.ok ? body.artwork : null,
          error:response.ok ? '' : body.error || 'image_provider_unavailable',
          providerStatus:body.providerStatus }
        : item));
    } catch {
      setImageChat(items => items.map((item, index) => index === items.length - 1
        ? { ...item, pending:false, error:'network_error' } : item));
    } finally { setTestingImage(false); }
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
        <label>
          <strong>{t.adminTextTimeout}</strong>
          <select value={settings.textTimeoutSeconds}
            onChange={event => setSettings({ ...settings, textTimeoutSeconds:Number(event.currentTarget.value) })}>
            {[30, 45, 60, 90, 120, 180, 240, 300].map(seconds =>
              <option value={seconds} key={seconds}>{seconds} {lang === 'en' ? 'seconds' : 'secunde'}</option>)}
          </select>
        </label>
        <p class="muted">{t.adminTextTimeoutHint}</p>
        <label>
          <strong>{lang === 'en' ? 'Question-generation prompt' : 'Prompt pentru întrebări'}</strong>
          <textarea rows={7} maxLength={8000} value={settings.quizPrompt}
            onInput={event => setSettings({ ...settings, quizPrompt:event.currentTarget.value })} />
        </label>
        <label>
          <strong>{lang === 'en' ? 'Comic-script prompt' : 'Prompt pentru scenariul comic-ului'}</strong>
          <textarea rows={7} maxLength={8000} value={settings.comicPrompt}
            onInput={event => setSettings({ ...settings, comicPrompt:event.currentTarget.value })} />
        </label>
        <p class="muted">{lang === 'en'
          ? 'These prompts are sent to the selected text model. The output format and child-safety checks remain enforced by the app.'
          : 'Aceste prompturi sunt trimise modelului text selectat. Aplicația păstrează verificările de format și siguranță pentru copii.'}</p>
        <button type="submit" class="btn primary" disabled={busy}>{busy ? t.adminSaving : t.adminSave}</button>
        {message && <p role={failed ? 'alert' : 'status'}>
          {message === 'saved' ? t.adminSaved : message === 'load-error' ? t.adminLoadError : t.adminSaveError}
        </p>}
      </form>}
      {settings && <section class="admin-image-chat" aria-labelledby="admin-image-chat-title">
        <h2 id="admin-image-chat-title">{lang === 'en' ? 'Test image models' : 'Testează modelele de imagini'}</h2>
        <p class="muted">{lang === 'en'
          ? 'Each test makes a real provider request and may use paid credits. Prompts and test images are not saved.'
          : 'Fiecare test trimite o cerere reală la provider și poate consuma credit. Prompturile și imaginile de test nu se salvează.'}</p>
        <label>
          <strong>{lang === 'en' ? 'Image model' : t.adminImageModel}</strong>
          <select value={testModel || settings.imageModel}
            onChange={event => setTestModel(event.currentTarget.value)}>
            {imageModels.map(model => <option value={model.id} key={model.id}>{model.name}</option>)}
          </select>
        </label>
        <div class="admin-image-chat-log" aria-live="polite">
          {imageChat.map((item, index) => <article class="admin-image-chat-message" key={index}>
            <p><strong>{lang === 'en' ? 'Prompt' : 'Prompt'}:</strong> {item.prompt}</p>
            <small>{imageModels.find(model => model.id === item.model)?.name || item.model}</small>
            {item.pending && <p role="status">{lang === 'en' ? 'Generating…' : 'Se generează…'}</p>}
            {item.artwork && <img src={item.artwork} alt={lang === 'en' ? 'Generated test image' : 'Imagine generată pentru test'} />}
            {item.error && <p role="alert">
              {lang === 'en' ? `Generation failed: ${item.error}` : `Generarea a eșuat: ${item.error}`}
              {item.providerStatus ? ` (HTTP ${item.providerStatus})` : ''}
            </p>}
          </article>)}
        </div>
        <form class="admin-image-chat-form" onSubmit={testImage}>
          <label>
            <strong>{lang === 'en' ? 'Your prompt' : 'Promptul tău'}</strong>
            <textarea value={prompt} maxLength={2000} rows={3}
              placeholder={lang === 'en' ? 'Describe the image to generate…' : 'Descrie imaginea pe care vrei s-o generezi…'}
              onInput={event => setPrompt(event.currentTarget.value)} />
          </label>
          <button type="submit" class="btn primary" disabled={testingImage || !prompt.trim()}>
            {testingImage ? (lang === 'en' ? 'Generating…' : 'Se generează…')
              : (lang === 'en' ? 'Test image' : 'Testează imaginea')}
          </button>
        </form>
      </section>}
    </main>
  );
}
