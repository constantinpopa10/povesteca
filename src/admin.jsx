import { useEffect, useState } from 'preact/hooks';
import { set, useT } from './store.js';
import {
  IMAGE_MODELS, IMAGE_PROVIDERS, TEXT_MODELS, TEXT_PROVIDERS,
  TRANSCRIPTION_MODELS, TRANSCRIPTION_PROVIDERS,
} from './ai-models.js';
import { COMIC_STYLES, DEFAULT_COMIC_STYLE_PROMPTS } from './comic-styles.js';

export function AdminPage() {
  const [t, lang] = useT();
  const [settings, setSettings] = useState(null);
  const [models, setModels] = useState({
    text:TEXT_MODELS, image:IMAGE_MODELS, transcription:TRANSCRIPTION_MODELS,
  });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const [textTestProvider, setTextTestProvider] = useState('nvidia');
  const [textTestModel, setTextTestModel] = useState('');
  const [textPrompt, setTextPrompt] = useState('');
  const [textChat, setTextChat] = useState([]);
  const [testingText, setTestingText] = useState(false);
  const [imageTestProvider, setImageTestProvider] = useState('cloudflare');
  const [imageTestModel, setImageTestModel] = useState('');
  const [imagePrompt, setImagePrompt] = useState('');
  const [imageChat, setImageChat] = useState([]);
  const [testingImage, setTestingImage] = useState(false);

  useEffect(() => {
    document.title = `${t.adminTitle} · Povesteca`;
    let active = true;
    fetch('/api/admin/ai-settings').then(async response => {
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body.settings) throw new Error('settings');
      if (active) {
        setSettings({
          ...body.settings,
          comicStylePrompts:body.settings.comicStylePrompts || DEFAULT_COMIC_STYLE_PROMPTS,
          comicStyleOrder:body.settings.comicStyleOrder || COMIC_STYLES.map(style => style.id),
          comicEnabledStyles:body.settings.comicEnabledStyles || COMIC_STYLES.map(style => style.id),
        });
        setTextTestProvider(body.settings.textProvider);
        setTextTestModel(body.settings.textModel);
        setImageTestProvider(body.settings.imageProvider);
        setImageTestModel(body.settings.imageModel);
      }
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
      set({ showActivitiesEarly:body.settings.showActivitiesEarly });
      setMessage('saved');
    } catch {
      setFailed(true);
      setMessage('save-error');
    } finally { setBusy(false); }
  }

  async function testImage(event) {
    event.preventDefault();
    const text = imagePrompt.trim();
    const model = imageTestModel || settings?.imageModel;
    const provider = imageTestProvider || settings?.imageProvider;
    if (!text || !model || testingImage) return;
    setImagePrompt('');
    setTestingImage(true);
    setImageChat(items => [...items, { prompt:text, model, provider, pending:true }]);
    try {
      const response = await fetch('/api/admin/test-image', {
        method:'POST', headers:{ 'content-type':'application/json' },
        body:JSON.stringify({ provider, model, prompt:text }),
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

  const availableTextModels = provider => models.text.filter(model => model.provider === provider);
  const availableImageModels = provider => models.image.filter(model => model.provider === provider);
  const textModels = availableTextModels(settings?.textProvider);
  const imageModels = availableImageModels(settings?.imageProvider);
  const transcriptionModels = models.transcription.filter(model =>
    model.provider === settings?.transcriptionProvider);
  const testTextModels = availableTextModels(textTestProvider);
  const testImageModels = availableImageModels(imageTestProvider);
  const textModelName = model => `${model.name}${model.isFree
    ? (lang === 'en' ? ' · Free' : ' · Gratuit') : ''}`;
  const imageModelName = model => `${model.name}${model.isFree
    ? (lang === 'en' ? ' · Free' : ' · Gratuit') : ''}`;
  const withSelected = (list, id) => id && !list.some(model => model.id === id)
    ? [{ id, provider:'', name:`${id} · salvat` }, ...list] : list;

  function chooseTextProvider(provider, test = false) {
    const first = availableTextModels(provider)[0]?.id || '';
    if (test) {
      setTextTestProvider(provider); setTextTestModel(first); setTextChat([]);
    } else {
      setSettings({ ...settings, textProvider:provider, textModel:first });
    }
  }
  function chooseImageProvider(provider, test = false) {
    const choices = availableImageModels(provider);
    const first = (choices.find(model => model.isFree) || choices[0])?.id || '';
    if (test) {
      setImageTestProvider(provider); setImageTestModel(first); setImageChat([]);
    } else {
      setSettings({ ...settings, imageProvider:provider, imageModel:first });
    }
  }
  function chooseTranscriptionProvider(provider) {
    const first = models.transcription.find(model => model.provider === provider)?.id || '';
    setSettings({ ...settings, transcriptionProvider:provider, transcriptionModel:first });
  }

  async function testText(event) {
    event.preventDefault();
    const text = textPrompt.trim();
    if (!text || testingText || !textTestModel) return;
    const messages = [...textChat, { role:'user', content:text }].slice(-12);
    setTextPrompt('');
    setTextChat(messages);
    setTestingText(true);
    try {
      const response = await fetch('/api/admin/test-text', {
        method:'POST', headers:{ 'content-type':'application/json' },
        body:JSON.stringify({ provider:textTestProvider, model:textTestModel, messages }),
      });
      const body = await response.json().catch(() => ({}));
      setTextChat(items => [...items, {
        role:'assistant',
        content:response.ok ? body.answer : (lang === 'en'
          ? `Generation failed: ${body.error || 'provider_unavailable'}${body.providerStatus ? ` (HTTP ${body.providerStatus})` : ''}`
          : `Generarea a eșuat: ${body.error || 'provider_unavailable'}${body.providerStatus ? ` (HTTP ${body.providerStatus})` : ''}`),
      }]);
    } catch {
      setTextChat(items => [...items, {
        role:'assistant', content:lang === 'en' ? 'Network error. Try again.' : 'Eroare de rețea. Încearcă din nou.',
      }]);
    } finally { setTestingText(false); }
  }

  function moveComicStyle(id, delta) {
    const order = [...settings.comicStyleOrder];
    const index = order.indexOf(id), target = index + delta;
    if (target < 0 || target >= order.length) return;
    [order[index], order[target]] = [order[target], order[index]];
    setSettings({ ...settings, comicStyleOrder:order });
  }

  function toggleComicStyle(id, enabled) {
    const current = settings.comicEnabledStyles;
    const next = enabled ? [...current, id] : current.filter(item => item !== id);
    if (!next.length) return;
    setSettings({ ...settings, comicEnabledStyles:next });
  }

  return (
    <main id="main" tabIndex="-1" class="wrap page admin-page">
      <header class="page-head">
        <h1>{t.adminTitle}</h1>
        <p class="lead">{t.adminDescription}</p>
        <p class="admin-warning" role="note">{t.adminLanWarning}</p>
      </header>
      {!settings && !failed && <p role="status">{t.adminLoading}</p>}
      {settings && <form class="admin-settings" onSubmit={save}>
        <div class="admin-save-bar">
          <button type="submit" class="btn primary" disabled={busy}>{busy ? t.adminSaving : t.adminSave}</button>
          {message && <span role={failed ? 'alert' : 'status'}>
            {message === 'saved' ? t.adminSaved : message === 'load-error' ? t.adminLoadError : t.adminSaveError}
          </span>}
        </div>
        <label>
          <strong>{t.adminTextProvider}</strong>
          <select value={settings.textProvider}
            onChange={event => chooseTextProvider(event.currentTarget.value)}>
            {TEXT_PROVIDERS.map(provider => <option value={provider.id} key={provider.id}>{provider.name}</option>)}
          </select>
        </label>
        <label>
          <strong>{t.adminTextModel}</strong>
          <select value={settings.textModel}
            onChange={event => setSettings({ ...settings, textModel:event.currentTarget.value })}>
            {withSelected(textModels, settings.textModel).map(model =>
              <option value={model.id} key={model.id}>{textModelName(model)}</option>)}
          </select>
        </label>
        <label>
          <strong>{t.adminImageProvider}</strong>
          <select value={settings.imageProvider}
            onChange={event => chooseImageProvider(event.currentTarget.value)}>
            {IMAGE_PROVIDERS.map(provider => <option value={provider.id} key={provider.id}>{provider.name}</option>)}
          </select>
        </label>
        <label>
          <strong>{t.adminImageModel}</strong>
          <select value={settings.imageModel}
            onChange={event => setSettings({ ...settings, imageModel:event.currentTarget.value })}>
            {withSelected(imageModels, settings.imageModel).map(model =>
              <option value={model.id} key={model.id}>{imageModelName(model)}</option>)}
          </select>
        </label>
        <label>
          <strong>{t.adminImagePrompt}</strong>
          <textarea rows={7} maxLength={8000} value={settings.imagePrompt}
            onInput={event => setSettings({ ...settings, imagePrompt:event.currentTarget.value })} />
        </label>
        <p class="muted">{t.adminImagePromptHint}</p>
        <label>
          <strong>{t.adminTranscriptionProvider}</strong>
          <select value={settings.transcriptionProvider}
            onChange={event => chooseTranscriptionProvider(event.currentTarget.value)}>
            {TRANSCRIPTION_PROVIDERS.map(provider =>
              <option value={provider.id} key={provider.id}>{provider.name}</option>)}
          </select>
        </label>
        <label>
          <strong>{t.adminTranscriptionModel}</strong>
          <select value={settings.transcriptionModel}
            onChange={event => setSettings({ ...settings, transcriptionModel:event.currentTarget.value })}>
            {withSelected(transcriptionModels, settings.transcriptionModel).map(model =>
              <option value={model.id} key={model.id}>{model.name}</option>)}
          </select>
        </label>
        <p class="muted">{t.adminTranscriptionHint}</p>
        <p class="muted">{t.adminModelHint}</p>
        <label class="admin-checkbox">
          <input type="checkbox" checked={settings.showActivitiesEarly}
            onChange={event => setSettings({ ...settings, showActivitiesEarly:event.currentTarget.checked })} />
          <span><strong>{t.adminActivitiesEarly}</strong><small>{t.adminActivitiesEarlyHint}</small></span>
        </label>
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
        <section class="admin-comic-styles" aria-labelledby="admin-comic-styles-title">
          <h2 id="admin-comic-styles-title">{t.adminComicStyleTitle}</h2>
          <p class="muted">{t.adminComicStyleHint}</p>
          {settings.comicStyleOrder.map((styleId, index) => {
            const style = COMIC_STYLES.find(item => item.id === styleId);
            if (!style) return null;
            const prompts = settings.comicStylePrompts?.[style.id]
              || DEFAULT_COMIC_STYLE_PROMPTS[style.id];
            return <details class="admin-comic-style" key={style.id}>
              <summary><span>{lang === 'en' ? style.en : style.ro}{style.id === 'acuarela'
              ? ` · ${t.comicStyleDefault}` : ''}</span></summary>
              <div class="admin-comic-style-controls">
                <label class="admin-checkbox">
                  <input type="checkbox" checked={settings.comicEnabledStyles.includes(style.id)}
                    onChange={event => toggleComicStyle(style.id, event.currentTarget.checked)} />
                  <span>{lang === 'en' ? 'Show in comic style menu' : 'Afișează în lista de stiluri'}</span>
                </label>
                <button type="button" class="btn ghost small" disabled={index === 0}
                  aria-label={lang === 'en' ? `Move ${style.en} up` : `Mută ${style.ro} mai sus`}
                  onClick={() => moveComicStyle(style.id, -1)}>↑</button>
                <button type="button" class="btn ghost small" disabled={index === settings.comicStyleOrder.length - 1}
                  aria-label={lang === 'en' ? `Move ${style.en} down` : `Mută ${style.ro} mai jos`}
                  onClick={() => moveComicStyle(style.id, 1)}>↓</button>
              </div>
              <p class="muted">{lang === 'en' ? style.descriptionEn : style.descriptionRo}</p>
              <label>
                <strong>{t.adminComicStyleText}</strong>
                <textarea rows={4} maxLength={2000} value={prompts.text}
                  onInput={event => setSettings({
                    ...settings,
                    comicStylePrompts:{
                      ...settings.comicStylePrompts,
                      [style.id]:{ ...prompts, text:event.currentTarget.value },
                    },
                  })} />
              </label>
              <label>
                <strong>{t.adminComicStyleImage}</strong>
                <textarea rows={4} maxLength={2000} value={prompts.image}
                  onInput={event => setSettings({
                    ...settings,
                    comicStylePrompts:{
                      ...settings.comicStylePrompts,
                      [style.id]:{ ...prompts, image:event.currentTarget.value },
                    },
                  })} />
              </label>
            </details>;
          })}
        </section>
        <p class="muted">{lang === 'en'
          ? 'These prompts are sent to the selected text model. The output format and child-safety checks remain enforced by the app.'
          : 'Aceste prompturi sunt trimise modelului text selectat. Aplicația păstrează verificările de format și siguranță pentru copii.'}</p>
      </form>}
      {settings && <section class="admin-image-chat admin-text-chat" aria-labelledby="admin-text-chat-title">
        <h2 id="admin-text-chat-title">{t.adminTextTestTitle}</h2>
        <p class="muted">{t.adminTestWarning}</p>
        <label>
          <strong>{t.adminTextProvider}</strong>
          <select value={textTestProvider} onChange={event => chooseTextProvider(event.currentTarget.value, true)}>
            {TEXT_PROVIDERS.map(provider => <option value={provider.id} key={provider.id}>{provider.name}</option>)}
          </select>
        </label>
        <label>
          <strong>{t.adminTextModel}</strong>
          <select value={textTestModel} onChange={event => {
            setTextTestModel(event.currentTarget.value); setTextChat([]);
          }}>
            {withSelected(testTextModels, textTestModel).map(model =>
              <option value={model.id} key={model.id}>{textModelName(model)}</option>)}
          </select>
        </label>
        <div class="admin-text-chat-log" aria-live="polite">
          {textChat.map((item, index) => <article class={`admin-text-chat-message ${item.role}`} key={index}>
            <strong>{item.role === 'user' ? t.adminYou : t.adminModelReply}</strong>
            <p>{item.content}</p>
          </article>)}
          {testingText && <p role="status">{t.adminTextWaiting}</p>}
        </div>
        <form class="admin-image-chat-form" onSubmit={testText}>
          <label>
            <strong>{t.adminTextPrompt}</strong>
            <textarea value={textPrompt} maxLength={2000} rows={3}
              placeholder={t.adminTextPlaceholder}
              onInput={event => setTextPrompt(event.currentTarget.value)} />
          </label>
          <button type="submit" class="btn primary" disabled={testingText || !textPrompt.trim()}>
            {testingText ? t.adminTextWaiting : t.adminTextSend}
          </button>
        </form>
      </section>}
      {settings && <section class="admin-image-chat" aria-labelledby="admin-image-chat-title">
        <h2 id="admin-image-chat-title">{lang === 'en' ? 'Test image models' : 'Testează modelele de imagini'}</h2>
        <p class="muted">{lang === 'en'
          ? 'Each test makes a real provider request and may use paid credits. Prompts and test images are not saved.'
          : 'Fiecare test trimite o cerere reală la provider și poate consuma credit. Prompturile și imaginile de test nu se salvează.'}</p>
        <label>
          <strong>{t.adminImageProvider}</strong>
          <select value={imageTestProvider} onChange={event => chooseImageProvider(event.currentTarget.value, true)}>
            {IMAGE_PROVIDERS.map(provider => <option value={provider.id} key={provider.id}>{provider.name}</option>)}
          </select>
        </label>
        <label>
          <strong>{t.adminImageModel}</strong>
          <select value={imageTestModel}
            onChange={event => setImageTestModel(event.currentTarget.value)}>
            {withSelected(testImageModels, imageTestModel).map(model =>
              <option value={model.id} key={model.id}>{imageModelName(model)}</option>)}
          </select>
        </label>
        <div class="admin-image-chat-log" aria-live="polite">
          {imageChat.map((item, index) => <article class="admin-image-chat-message" key={index}>
            <p><strong>{lang === 'en' ? 'Prompt' : 'Prompt'}:</strong> {item.prompt}</p>
            <small>{IMAGE_PROVIDERS.find(provider => provider.id === item.provider)?.name} · {item.model}</small>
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
              <textarea value={imagePrompt} maxLength={2000} rows={3}
              placeholder={lang === 'en' ? 'Describe the image to generate…' : 'Descrie imaginea pe care vrei s-o generezi…'}
              onInput={event => setImagePrompt(event.currentTarget.value)} />
          </label>
          <button type="submit" class="btn primary" disabled={testingImage || !imagePrompt.trim()}>
            {testingImage ? (lang === 'en' ? 'Generating…' : 'Se generează…')
              : (lang === 'en' ? 'Test image' : 'Testează imaginea')}
          </button>
        </form>
      </section>}
    </main>
  );
}
