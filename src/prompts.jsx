import { useEffect, useState } from 'preact/hooks';
import { useT } from './store.js';
import { adminFetch } from './admin-auth.js';
import { COMIC_STYLES, DEFAULT_COMIC_STYLE_PROMPTS } from './comic-styles.js';
import { COMIC_TONES } from './comic-tones.js';

const GLOBAL_PROMPTS = [
  { id:'imagePrompt', max:8000, ro:'Prompt de bază pentru ilustrații', en:'Base image-generation prompt' },
  { id:'quizPrompt', max:8000, ro:'Prompt pentru întrebările quizului', en:'Quiz-question prompt' },
  { id:'quizRulesPrompt', max:8000, ro:'Format și reguli pentru quiz', en:'Quiz format and rules' },
  { id:'comicPrompt', max:8000, ro:'Prompt pentru scenariul comic', en:'Comic-script prompt' },
  { id:'comicContinuityPrompt', max:8000, ro:'Instrucțiuni pentru fișa vizuală și continuitate', en:'Visual continuity sheet instructions' },
  { id:'comicRulesPrompt', max:8000, ro:'Reguli de siguranță și folosire a transcrierii', en:'Transcript and safety rules' },
  { id:'comicLanguagePrompt', max:8000, ro:'Reguli de limbă română', en:'Romanian-language rules' },
  { id:'comicFormatPrompt', max:8000, ro:'Structura scenariului comic', en:'Comic-script format' },
  { id:'comicRetryPrompt', max:8000, ro:'Instrucțiuni la răspuns invalid', en:'Instructions for an invalid response' },
  { id:'comicFinalPrompt', max:8000, ro:'Instrucțiuni pentru ultima încercare', en:'Final-attempt instructions' },
  { id:'comicProofreadingPrompt', max:8000, ro:'Prompt pentru corectarea scenariului', en:'Comic proofreading prompt' },
];

export function PromptSettingsPage() {
  const [t, lang] = useT();
  const [settings, setSettings] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const english = lang === 'en';

  useEffect(() => {
    document.title = `${english ? 'AI prompts' : 'Prompturi AI'} · Povesteca`;
    let active = true;
    adminFetch('/api/admin/ai-settings').then(async response => {
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body.settings) throw new Error('settings');
      if (active) setSettings(body.settings);
    }).catch(() => {
      if (active) { setFailed(true); setMessage('load-error'); }
    });
    return () => { active = false; };
  }, [english]);

  async function save(event) {
    event.preventDefault();
    if (!settings || busy) return;
    setBusy(true);
    setMessage('');
    setFailed(false);
    try {
      const response = await adminFetch('/api/admin/ai-settings', {
        method:'POST',
        headers:{ 'content-type':'application/json' },
        body:JSON.stringify(settings),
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

  function setGlobal(id, value) {
    setSettings(current => ({ ...current, [id]:value }));
  }

  return (
    <main id="main" tabIndex="-1" class="wrap page admin-page">
      <header class="page-head">
        <h1>{english ? 'AI prompts' : 'Prompturi AI'}</h1>
        <p class="lead">{english
          ? 'Review and edit the prompts and rules sent to text and image models.'
          : 'Vezi și modifică prompturile și regulile trimise modelelor de text și imagini.'}</p>
        <p><a class="btn ghost" href="/admin">{english ? '← Administration' : '← Administrare'}</a></p>
      </header>
      {!settings && !failed && <p role="status">{t.adminLoading}</p>}
      {failed && <p role="alert">{message === 'load-error' ? t.adminLoadError : t.adminSaveError}</p>}
      {settings && <form class="admin-settings admin-prompt-settings" onSubmit={save}>
        <div class="admin-save-bar">
          <button type="submit" class="btn primary" disabled={busy}>{busy ? t.adminSaving : t.adminSave}</button>
          {message && <span role={failed ? 'alert' : 'status'}>
            {message === 'saved' ? t.adminSaved : message === 'load-error' ? t.adminLoadError : t.adminSaveError}
          </span>}
        </div>
        <p class="muted">{english
          ? 'The app still checks the returned data format. Text prompts affect new generations; they do not rewrite saved comics.'
          : 'Aplicația verifică în continuare formatul răspunsurilor. Prompturile noi se aplică generărilor viitoare și nu rescriu benzile salvate.'}</p>
        <section class="admin-comic-styles">
          <h2>{english ? 'General prompts' : 'Prompturi generale'}</h2>
          {GLOBAL_PROMPTS.map(field => <label key={field.id}>
            <strong>{english ? field.en : field.ro}</strong>
            <textarea rows={7} maxLength={field.max} value={settings[field.id] || ''}
              onInput={event => setGlobal(field.id, event.currentTarget.value)} />
          </label>)}
        </section>
        <section class="admin-comic-styles">
          <h2>{english ? 'Comic styles' : 'Stilurile benzilor desenate'}</h2>
          {COMIC_STYLES.map(style => {
            const prompts = settings.comicStylePrompts?.[style.id] || DEFAULT_COMIC_STYLE_PROMPTS[style.id];
            return <details class="admin-comic-style" key={style.id}>
              <summary>{english ? style.en : style.ro}</summary>
              <label>
                <strong>{english ? 'Text direction' : 'Instrucțiuni pentru text'}</strong>
                <textarea rows={4} maxLength={2000} value={prompts.text}
                  onInput={event => setSettings(current => ({
                    ...current,
                    comicStylePrompts:{
                      ...current.comicStylePrompts,
                      [style.id]:{ ...prompts, text:event.currentTarget.value },
                    },
                  }))} />
              </label>
              <label>
                <strong>{english ? 'Illustration direction' : 'Instrucțiuni pentru ilustrații'}</strong>
                <textarea rows={4} maxLength={2000} value={prompts.image}
                  onInput={event => setSettings(current => ({
                    ...current,
                    comicStylePrompts:{
                      ...current.comicStylePrompts,
                      [style.id]:{ ...prompts, image:event.currentTarget.value },
                    },
                  }))} />
              </label>
            </details>;
          })}
        </section>
        <section class="admin-comic-styles">
          <h2>{english ? 'Story tones' : 'Tonurile poveștii'}</h2>
          {COMIC_TONES.map(tone => {
            const prompts = settings.comicTonePrompts?.[tone.id] || {
              text:tone.textPrompt, image:tone.imagePrompt,
            };
            return <details class="admin-comic-style" key={tone.id}>
              <summary>{english ? tone.en : tone.ro}</summary>
              <label>
                <strong>{english ? 'Text direction' : 'Instrucțiuni pentru text'}</strong>
                <textarea rows={4} maxLength={2000} value={prompts.text}
                  onInput={event => setSettings(current => ({
                    ...current,
                    comicTonePrompts:{
                      ...current.comicTonePrompts,
                      [tone.id]:{ ...prompts, text:event.currentTarget.value },
                    },
                  }))} />
              </label>
              <label>
                <strong>{english ? 'Illustration direction' : 'Instrucțiuni pentru ilustrații'}</strong>
                <textarea rows={4} maxLength={2000} value={prompts.image}
                  onInput={event => setSettings(current => ({
                    ...current,
                    comicTonePrompts:{
                      ...current.comicTonePrompts,
                      [tone.id]:{ ...prompts, image:event.currentTarget.value },
                    },
                  }))} />
              </label>
            </details>;
          })}
        </section>
      </form>}
    </main>
  );
}
