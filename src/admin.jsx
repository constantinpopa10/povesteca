import { useEffect, useState } from 'preact/hooks';
import { set, useT } from './store.js';
import { DICT } from './i18n.js';
import { adminFetch } from './admin-auth.js';
import { COMFYUI_ERRORS } from './comic-errors.js';
import { sortComfyuiByEstimatedSpeed } from './comfyui-model-order.js';
import { supportsTextTokenLimit } from './text-token-limits.js';
import {
  IMAGE_MODELS, IMAGE_PROVIDERS, TEXT_MODELS, TEXT_PROVIDERS, CLI_TEXT_MODELS,
  TRANSCRIPTION_MODELS, TRANSCRIPTION_PROVIDERS,
} from './ai-models.js';
import { COMIC_STYLES, DEFAULT_COMIC_STYLE_PROMPTS } from './comic-styles.js';
import { COMIC_TONES } from './comic-tones.js';
import { COMIC_IMAGE_RESOLUTIONS } from './comic-image-resolutions.js';
import { COMIC_STORY_FREEDOM_LEVELS, DEFAULT_COMIC_STORY_FREEDOM, isComicStoryFreedom } from './comic-story-freedom.js';
import {
  COMIC_PAGES_LIMIT, COMIC_PANELS_PER_PAGE_LIMIT, DEFAULT_COMIC_MAX_PAGES, DEFAULT_COMIC_PAGES,
  DEFAULT_COMIC_PANELS_PER_PAGE, isComicPages, isComicPanelsPerPage, parseComicCount,
} from './comic-structure.js';
import {
  DEFAULT_VIDEO_MODEL, DEFAULT_VIDEO_PROVIDER, DEFAULT_VIDEO_SECONDS, VIDEO_PROVIDERS, VIDEO_SECONDS_LIMIT,
  findVideoModel, formatVideoCost, planVideoClips,
} from './video-models.js';
import { DEFAULT_VIDEO_SOUNDTRACK, VIDEO_SOUNDTRACK_KINDS, VIDEO_SOUNDTRACK_PROVIDERS } from './video-soundtrack.js';

// Each preset stores sampler, scheduler, steps and checkpoint CFG, in that order.
const COMFYUI_PRESETS = {
  flux:[['euler', 'kl_optimal', 8, 2], ['euler', 'beta', 8, 2], ['euler', 'simple', 4, 2]],
  xlturbo:[['dpmpp_sde', 'karras', 8, 2], ['dpmpp_sde', 'normal', 6, 2], ['dpmpp_2m_sde', 'karras', 25, 6]],
  lcm:[['lcm', 'sgm_uniform', 8, 1.5], ['lcm', 'simple', 6, 1.2], ['euler', 'sgm_uniform', 8, 1.5]],
  zimage:[['res_multistep', 'simple', 8, 1], ['euler', 'simple', 8, 1], ['euler', 'beta', 8, 1]],
  animagine:[['euler_ancestral', 'normal', 28, 5], ['euler_ancestral', 'normal', 20, 5.5], ['dpmpp_2m_sde', 'karras', 20, 5.5]],
  sd35:[['euler', 'simple', 24, 4], ['dpmpp_2m_sde', 'karras', 20, 4], ['euler', 'simple', 12, 3.5]],
  lightning:[['dpmpp_sde', 'karras', 6, 2], ['dpmpp_sde', 'normal', 4, 2], ['dpmpp_sde', 'karras', 4, 1.5]],
  fluxdev:[['euler', 'simple', 24, 1], ['euler', 'simple', 20, 1], ['euler', 'simple', 28, 1]],
};

// The saved preset rank is remembered per model family: each ComfyUI model family has its own presets.
function comfyuiPresetFamily(model) {
  const name = String(model || '').toLowerCase();
  if (name.includes('z-image-turbo')) return 'zimage';
  if (name.includes('animagine')) return 'animagine';
  if (name.includes('sd3.5_medium') || name.includes('sd3_5_medium')) return 'sd35';
  if (name.includes('lightning')) return 'lightning';
  if (name.includes('flux1-dev')) return 'fluxdev';
  if (name.includes('flux1-schnell')) return 'flux';
  if (name.includes('lcm')) return 'lcm';
  return 'xlturbo';
}

function withComfyuiPreset(settings, model) {
  const family = comfyuiPresetFamily(model);
  const rank = (settings.comfyuiPresetRanks || {})[family] || 1;
  const [comfyuiSampler, comfyuiScheduler, comfyuiSteps, comfyuiCfg] =
    COMFYUI_PRESETS[family][rank - 1] || COMFYUI_PRESETS[family][0];
  return { ...settings, comfyuiSampler, comfyuiScheduler, comfyuiSteps, comfyuiCfg };
}

// The saved settings always carry the comic structure; older servers or files fall back to the defaults.
function comicStructureFrom(saved) {
  const maxPages = isComicPages(saved?.comicMaxPages) ? saved.comicMaxPages : DEFAULT_COMIC_MAX_PAGES;
  const pages = isComicPages(saved?.comicPages, maxPages) ? saved.comicPages : Math.min(DEFAULT_COMIC_PAGES, maxPages);
  const panelsPerPage = isComicPanelsPerPage(saved?.comicPanelsPerPage)
    ? saved.comicPanelsPerPage : DEFAULT_COMIC_PANELS_PER_PAGE;
  return { comicMaxPages:maxPages, comicPages:pages, comicPanelsPerPage:panelsPerPage };
}

export function AdminPage() {
  const [t, lang] = useT();
  const [settings, setSettings] = useState(null);
  const [models, setModels] = useState({
    text:[...TEXT_MODELS, ...CLI_TEXT_MODELS], image:IMAGE_MODELS, transcription:TRANSCRIPTION_MODELS,
  });
  const [videoProviders, setVideoProviders] = useState([]);
  const [comfyuiOptions, setComfyuiOptions] = useState({ comfyuiSampler:[], comfyuiScheduler:[] });
  const [videoCatalogLoaded, setVideoCatalogLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [structureText, setStructureText] = useState({ maxPages:'', pages:'', panelsPerPage:'' });
  const [structureTouched, setStructureTouched] = useState({});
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
    adminFetch('/api/admin/ai-settings').then(async response => {
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body.settings) throw new Error('settings');
      if (active) {
        setSettings({
          ...body.settings,
          ...comicStructureFrom(body.settings),
          comicStoryFreedom:isComicStoryFreedom(body.settings.comicStoryFreedom)
            ? body.settings.comicStoryFreedom : DEFAULT_COMIC_STORY_FREEDOM,
          comicEnabledStoryFreedoms:body.settings.comicEnabledStoryFreedoms
            || COMIC_STORY_FREEDOM_LEVELS.map(level => level.id),
          comicStylePrompts:body.settings.comicStylePrompts || DEFAULT_COMIC_STYLE_PROMPTS,
          comicStyleOrder:body.settings.comicStyleOrder || COMIC_STYLES.map(style => style.id),
          comicEnabledStyles:body.settings.comicEnabledStyles || COMIC_STYLES.map(style => style.id),
          videoProvider:body.settings.videoProvider || DEFAULT_VIDEO_PROVIDER,
          videoModel:body.settings.videoModel || DEFAULT_VIDEO_MODEL,
          videoSeconds:Number.isInteger(body.settings.videoSeconds) ? body.settings.videoSeconds : DEFAULT_VIDEO_SECONDS,
          videoSoundtrack:body.settings.videoSoundtrack || DEFAULT_VIDEO_SOUNDTRACK,
        });
        const structure = comicStructureFrom(body.settings);
        setStructureText({
          maxPages:String(structure.comicMaxPages),
          pages:String(structure.comicPages),
          panelsPerPage:String(structure.comicPanelsPerPage),
        });
        setStructureTouched({});
        setTextTestProvider(body.settings.textProvider);
        setTextTestModel(body.settings.textModel);
        setImageTestProvider(body.settings.imageProvider);
        setImageTestModel(body.settings.imageModel);
      }
    }).catch(() => {
      if (active) { setFailed(true); setMessage('load-error'); }
    });
    adminFetch('/api/admin/ai-models').then(async response => {
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !Array.isArray(body.models?.text) || !Array.isArray(body.models?.image))
        throw new Error('models');
      if (active) {
        setModels(body.models);
        setComfyuiOptions({
          comfyuiSampler:body.comfyuiSamplers || [], comfyuiScheduler:body.comfyuiSchedulers || [],
        });
        if (Array.isArray(body.videoProviders)) setVideoProviders(body.videoProviders);
      }
    }).catch(() => {}).finally(() => { if (active) setVideoCatalogLoaded(true); });
    return () => { active = false; };
  }, [t.adminTitle, t.adminLoadError]);

  async function save(event) {
    event.preventDefault();
    if (!settings || busy) return;
    if (!structureValid) {
      setStructureTouched({ maxPages:true, pages:true, panelsPerPage:true });
      setFailed(true);
      setMessage('structure-invalid');
      return;
    }
    const textTokenLimits = {};
    for (const [provider, entries] of Object.entries(settings.textTokenLimits || {})) {
      textTokenLimits[provider] = {};
      for (const [model, raw] of Object.entries(entries)) {
        const n = Number(raw);
        if (!/^[0-9]+$/.test(String(raw)) || !Number.isSafeInteger(n) || n < 1) {
          setFailed(true);
          setMessage('token-limit-invalid');
          return;
        }
        Object.defineProperty(textTokenLimits[provider], model, { value:n, enumerable:true });
      }
    }
    setBusy(true);
    setMessage('');
    setFailed(false);
    try {
      const response = await adminFetch('/api/admin/ai-settings', {
        method:'POST',
        headers:{ 'content-type':'application/json' },
        body:JSON.stringify({
          ...settings,
          textTokenLimits,
          comicMaxPages:typedMaxPages, comicPages:typedPages, comicPanelsPerPage:typedPanelsPerPage,
          comicRetries:Number(settings.comicRetries),
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body.settings) throw new Error('settings');
      setSettings(body.settings);
      const saved = comicStructureFrom(body.settings);
      setStructureText({
        maxPages:String(saved.comicMaxPages),
        pages:String(saved.comicPages),
        panelsPerPage:String(saved.comicPanelsPerPage),
      });
      setStructureTouched({});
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
      const response = await adminFetch('/api/admin/test-image', {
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
  const imageModels = settings?.imageProvider === 'comfyui'
    ? sortComfyuiByEstimatedSpeed(availableImageModels(settings.imageProvider))
    : availableImageModels(settings?.imageProvider);
  const transcriptionModels = models.transcription.filter(model =>
    model.provider === settings?.transcriptionProvider);
  const testTextModels = availableTextModels(textTestProvider);
  const testImageModels = imageTestProvider === 'comfyui'
    ? sortComfyuiByEstimatedSpeed(availableImageModels(imageTestProvider))
    : availableImageModels(imageTestProvider);
  const textModelName = model => `${model.name}${model.isFree
    ? (lang === 'en' ? ' · Free' : ' · Gratuit') : ''}`;
  const imageModelName = model => `${model.name}${model.isFree
    ? (lang === 'en' ? ' · Free' : ' · Gratuit') : ''}`;
  const withSelected = (list, id) => id && !list.some(model => model.id === id)
    ? [{ id, provider:'', name:`${id} · salvat` }, ...list] : list;
  const availableVideoModels = provider => (models.video || []).filter(model => model.provider === provider);
  const videoModels = availableVideoModels(settings?.videoProvider);
  const videoModel = findVideoModel(models.video || [], settings?.videoProvider, settings?.videoModel);
  const videoPlan = videoModel && planVideoClips(settings?.videoSeconds, videoModel);
  const videoProviderInfo = id => videoProviders.find(provider => provider.id === id);
  const videoPrice = model => model.provider === 'comfyui' ? ''
    : Number.isFinite(model.usdPerVideo)
    ? t.adminVideoPricePerVideo(formatVideoCost(model.usdPerVideo, lang))
    : Number.isFinite(model.usdPerSecond)
      ? t.adminVideoPricePerSecond(formatVideoCost(model.usdPerSecond + (model.usdPerAudioSecond || 0), lang))
      : '';
  const videoModelName = model => `${model.name}${videoPrice(model) ? ` · ${videoPrice(model)}` : ''}${model.sound === 'native' ? ` · ${t.adminVideoNativeSound}` : ''}${model.available === false ? ` · ${model.reason === 'cogvideox_wrapper_unavailable' ? t.adminCogVideoMissing : t.adminVideoUnavailable}` : model.availabilityUnchecked ? ` · ${t.adminVideoCheckOnUse}` : ''}`;

  function setSoundtrack(kind, changes) {
    setSettings(current => ({ ...current, videoSoundtrack:{
      ...current.videoSoundtrack, [kind]:{ ...current.videoSoundtrack[kind], ...changes },
    } }));
  }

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
      setSettings(current => {
        const next = { ...current, imageProvider:provider, imageModel:first };
        return provider === 'comfyui' && first ? withComfyuiPreset(next, first) : next;
      });
    }
  }
  function chooseTranscriptionProvider(provider) {
    const first = models.transcription.find(model => model.provider === provider)?.id || '';
    setSettings({ ...settings, transcriptionProvider:provider, transcriptionModel:first });
  }
  function chooseVideoProvider(provider) {
    const first = availableVideoModels(provider)[0]?.id || '';
    setSettings({ ...settings, videoProvider:provider, videoModel:first });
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
      const response = await adminFetch('/api/admin/test-text', {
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

  function toggleStoryFreedom(id, enabled) {
    const current = settings.comicEnabledStoryFreedoms;
    const next = enabled ? [...current, id] : current.filter(item => item !== id);
    if (!next.length) return;
    setSettings({
      ...settings, comicEnabledStoryFreedoms:next,
      comicStoryFreedom:next.includes(settings.comicStoryFreedom) ? settings.comicStoryFreedom : next[0],
    });
  }

  function changeStructure(field, text) {
    setStructureText(current => ({ ...current, [field]:text }));
  }

  function blurStructure(field) {
    setStructureTouched(current => ({ ...current, [field]:true }));
    setStructureText(current => {
      const next = { ...current };
      const maxPages = parseComicCount(next.maxPages);
      const maxOk = maxPages !== null && isComicPages(maxPages);
      // A maximum below the default pulls the default down with it, as the list did when it changed.
      if (field === 'maxPages' && maxOk) {
        const pages = parseComicCount(next.pages);
        if (pages !== null && pages > maxPages) next.pages = String(maxPages);
      }
      const value = parseComicCount(next[field]);
      const limit = field === 'maxPages' ? COMIC_PAGES_LIMIT
        : field === 'pages' ? (maxOk ? maxPages : settings.comicMaxPages)
        : COMIC_PANELS_PER_PAGE_LIMIT;
      if (value !== null && value <= limit) next[field] = String(value);
      return next;
    });
  }

  function moveComicTone(id, delta) {
    const order = [...settings.comicToneOrder];
    const index = order.indexOf(id), target = index + delta;
    if (target < 0 || target >= order.length) return;
    [order[index], order[target]] = [order[target], order[index]];
    setSettings({ ...settings, comicToneOrder:order });
  }

  const typedMaxPages = parseComicCount(structureText.maxPages);
  const typedPages = parseComicCount(structureText.pages);
  const typedPanelsPerPage = parseComicCount(structureText.panelsPerPage);
  const pagesLimit = typedMaxPages !== null && isComicPages(typedMaxPages)
    ? typedMaxPages : settings?.comicMaxPages ?? DEFAULT_COMIC_MAX_PAGES;
  const structureErrors = {
    maxPages:typedMaxPages === null || !isComicPages(typedMaxPages),
    pages:typedPages === null || !isComicPages(typedPages, pagesLimit),
    panelsPerPage:typedPanelsPerPage === null || !isComicPanelsPerPage(typedPanelsPerPage),
  };
  const structureValid = !structureErrors.maxPages && !structureErrors.pages && !structureErrors.panelsPerPage;
  // A wrong value is shown as soon as it is typed, or once the box was left or the save was refused.
  const structureErrorShown = field => structureErrors[field]
    && (structureTouched[field] || structureText[field].trim() !== '');

  return (
    <main id="main" tabIndex="-1" class="wrap page admin-page">
      <header class="page-head">
        <h1>{t.adminTitle}</h1>
        <p class="lead">{t.adminDescription}</p>
        <p class="admin-warning" role="note">{t.adminLanWarning}</p>
        <p><a class="btn ghost" href="/admin/prompts">{t.adminPromptsLink}</a></p>
      </header>
      {!settings && !failed && <p role="status">{t.adminLoading}</p>}
      {settings && <form class="admin-settings" onSubmit={save}>
        <div class="admin-save-bar">
          <button type="submit" class="btn primary" disabled={busy}>{busy ? t.adminSaving : t.adminSave}</button>
          {message && <span role={failed ? 'alert' : 'status'}>
            {message === 'saved' ? t.adminSaved : message === 'load-error' ? t.adminLoadError
              : message === 'structure-invalid' ? t.adminComicStructureInvalid
                : message === 'token-limit-invalid' ? t.adminTextTokenLimitInvalid : t.adminSaveError}
          </span>}
        </div>
        <label class="admin-checkbox">
          <input type="checkbox" checked={settings.adminRequirePassword !== false}
            onChange={event => setSettings({ ...settings, adminRequirePassword:event.currentTarget.checked })} />
          <span><strong>{DICT.ro.adminRequirePassword}</strong><small>{DICT.ro.adminRequirePasswordHint}</small></span>
        </label>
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
          <strong>{t.adminTextTokenLimit}</strong>
          <input type="text" inputMode="numeric" autoComplete="off"
            disabled={!supportsTextTokenLimit(settings.textProvider)}
            value={settings.textTokenLimits?.[settings.textProvider]?.[settings.textModel] ?? ''}
            placeholder={t.adminTextTokenLimitAutomatic}
            onInput={event => {
              const value = event.currentTarget.value;
              const provider = settings.textProvider;
              const model = settings.textModel;
              setSettings(current => {
                const limits = { ...(current.textTokenLimits || {}) };
                const entries = { ...(limits[provider] || {}) };
                if (value === '') delete entries[model];
                else Object.defineProperty(entries, model, { value, enumerable:true, configurable:true, writable:true });
                limits[provider] = entries;
                return { ...current, textTokenLimits:limits };
              });
            }} />
          <small>{supportsTextTokenLimit(settings.textProvider) ? t.adminTextTokenLimitHint : t.adminTextTokenLimitUnsupported}</small>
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
            onChange={event => {
              const model = event.currentTarget.value;
              setSettings(current => {
                const next = { ...current, imageModel:model };
                return current.imageProvider === 'comfyui' ? withComfyuiPreset(next, model) : next;
              });
            }}>
            {withSelected(imageModels, settings.imageModel).map(model =>
              <option value={model.id} key={model.id}>{imageModelName(model)}</option>)}
          </select>
          {settings.imageProvider === 'comfyui' && <small>{t.adminComfyuiSpeedOrder}</small>}
        </label>
        <label>
          <strong>{t.adminComicImageResolution}</strong>
          <select value={settings.comicImageResolution}
            onChange={event => setSettings({ ...settings, comicImageResolution:event.currentTarget.value })}>
            {COMIC_IMAGE_RESOLUTIONS.map(resolution =>
              <option value={resolution.id} key={resolution.id}>
                {resolution.label.replace('foarte mic', t.adminVerySmall)}
              </option>)}
          </select>
        </label>
        <p class="muted">{t.adminComicImageResolutionHint}</p>
        {settings.imageProvider === 'comfyui' && <>
          <label class="admin-checkbox">
            <input type="checkbox" checked={settings.comfyuiRefinePass}
              onChange={event => setSettings({ ...settings, comfyuiRefinePass:event.currentTarget.checked })} />
            <span><strong>{DICT.ro.adminComfyuiRefinePass}</strong><small>{DICT.ro.adminComfyuiRefinePassHint}</small></span>
          </label>
          {[
            ['comfyuiSampler', DICT.ro.adminComfyuiSampler],
            ['comfyuiScheduler', DICT.ro.adminComfyuiScheduler],
          ].map(([key, label]) => <label key={key}>
            <strong>{label}</strong>
            <select value={settings[key]} aria-describedby="admin-comfyui-sampling-hint"
              onChange={event => setSettings({ ...settings, [key]:event.currentTarget.value })}>
              {withSelected(comfyuiOptions[key].map(id => ({ id, name:id })), settings[key]).map(option =>
                <option value={option.id} key={option.id}>{option.name}</option>)}
            </select>
          </label>)}
          <p class="muted" id="admin-comfyui-sampling-hint">
            {DICT.ro.adminComfyuiSamplingHint}
          </p>
          <label>
            <strong>{DICT.ro.adminComfyuiSteps}</strong>
            <input type="text" inputMode="numeric" autoComplete="off" value={settings.comfyuiSteps}
              onInput={event => setSettings({ ...settings, comfyuiSteps:event.currentTarget.value })} />
          </label>
          <label>
            <strong>{DICT.ro.adminComfyuiCfg}</strong>
            <input type="text" inputMode="decimal" autoComplete="off" value={settings.comfyuiCfg}
              aria-describedby="admin-comfyui-cfg-hint"
              onInput={event => setSettings({ ...settings, comfyuiCfg:event.currentTarget.value })} />
          </label>
          <p class="muted" id="admin-comfyui-cfg-hint">{DICT.ro.adminComfyuiCfgHint}</p>
          <div class="admin-comic-style-controls">
            <label>
              <strong>{DICT.ro.adminComfyuiPresets}</strong>
              <select value={(settings.comfyuiPresetRanks || {})[comfyuiPresetFamily(settings.imageModel)] || 1}
                onChange={event => setSettings(current => ({
                  ...current,
                  comfyuiPresetRanks:{ flux:1, xlturbo:1, lcm:1, ...(current.comfyuiPresetRanks || {}),
                    [comfyuiPresetFamily(current.imageModel)]:Number(event.currentTarget.value) },
                }))}>
                {DICT.ro.adminComfyuiPresetRanks.map((label, index) =>
                  <option value={index + 1} key={index + 1}>{label}</option>)}
              </select>
            </label>
            <button type="button" class="btn ghost" onClick={() => setSettings(current => {
              if (current.imageProvider !== 'comfyui') return current;
              return withComfyuiPreset(current, current.imageModel);
            })}>{DICT.ro.adminComfyuiLoadPreset}</button>
          </div>
          <label>
            <strong>{DICT.ro.adminComfyuiTimeout}</strong>
            <input type="text" inputMode="numeric" autoComplete="off"
              value={settings.comfyuiTimeoutSeconds}
              aria-describedby="admin-comfyui-timeout-hint"
              onInput={event => setSettings({ ...settings, comfyuiTimeoutSeconds:event.currentTarget.value })} />
          </label>
          <p class="muted" id="admin-comfyui-timeout-hint">{DICT.ro.adminComfyuiTimeoutHint}</p>
        </>}
        <h2>{t.adminComicStoryFreedom}</h2>
        <label>
          <strong>{t.adminComicStoryFreedomDefault}</strong>
          <select value={settings.comicStoryFreedom || DEFAULT_COMIC_STORY_FREEDOM}
            aria-describedby="admin-comic-story-freedom-hint"
            onChange={event => setSettings({ ...settings, comicStoryFreedom:event.currentTarget.value })}>
            {COMIC_STORY_FREEDOM_LEVELS.filter(level => settings.comicEnabledStoryFreedoms.includes(level.id)).map(level =>
              <option value={level.id} key={level.id}>{t[level.labelKey]}</option>)}
          </select>
        </label>
        <p class="muted" id="admin-comic-story-freedom-hint">{t.adminComicStoryFreedomHint}</p>
        <fieldset class="admin-freedom-levels">
          <legend>{t.adminComicStoryFreedomEnabled}</legend>
          {COMIC_STORY_FREEDOM_LEVELS.map(level => {
            const enabled = settings.comicEnabledStoryFreedoms.includes(level.id);
            return <label class="admin-checkbox" key={level.id}>
              <input type="checkbox" checked={enabled}
                disabled={enabled && settings.comicEnabledStoryFreedoms.length === 1}
                onChange={event => toggleStoryFreedom(level.id, event.currentTarget.checked)} />
              <span>{t[level.labelKey]}</span>
            </label>;
          })}
        </fieldset>
        <label class="admin-checkbox">
          <input type="checkbox" checked={settings.comicContinuityEnabled}
            onChange={event => setSettings({ ...settings, comicContinuityEnabled:event.currentTarget.checked })} />
          <span><strong>{t.adminComicContinuity}</strong><small>{t.adminComicContinuityHint}</small></span>
        </label>
        <label class="admin-checkbox">
          <input type="checkbox" checked={settings.comicMergeProofreading}
            onChange={event => setSettings({ ...settings, comicMergeProofreading:event.currentTarget.checked })} />
          <span><strong>{t.adminComicMergeProofreading}</strong><small>{t.adminComicMergeProofreadingHint}</small></span>
        </label>
        <label class="admin-checkbox">
          <input type="checkbox" checked={settings.comicShowTextOnVerifyFail !== false}
            onChange={event => setSettings({ ...settings, comicShowTextOnVerifyFail:event.currentTarget.checked })} />
          <span><strong>{DICT.ro.adminComicShowTextOnVerifyFail}</strong><small>{DICT.ro.adminComicShowTextOnVerifyFailHint}</small></span>
        </label>
        <section class="admin-comic-styles" aria-labelledby="admin-comic-structure-title">
          <h2 id="admin-comic-structure-title">{t.adminComicStructureTitle}</h2>
          <p class="muted">{t.adminComicStructureHint}</p>
          <label>
            <strong>{t.adminComicMaxPages}</strong>
            <input type="text" id="admin-comic-max-pages" inputMode="numeric" autoComplete="off"
              value={structureText.maxPages}
              aria-invalid={structureErrorShown('maxPages') ? 'true' : undefined}
              aria-describedby="admin-comic-max-pages-hint"
              onInput={event => changeStructure('maxPages', event.currentTarget.value)}
              onBlur={() => blurStructure('maxPages')} />
          </label>
          <p class="muted" id="admin-comic-max-pages-hint">{t.adminComicMaxPagesHint}</p>
          {structureErrorShown('maxPages') &&
            <p class="admin-field-error" role="alert">{t.adminComicMaxPagesError(COMIC_PAGES_LIMIT)}</p>}
          <label>
            <strong>{t.adminComicPages}</strong>
            <input type="text" id="admin-comic-pages" inputMode="numeric" autoComplete="off"
              value={structureText.pages}
              aria-invalid={structureErrorShown('pages') ? 'true' : undefined}
              aria-describedby="admin-comic-pages-hint"
              onInput={event => changeStructure('pages', event.currentTarget.value)}
              onBlur={() => blurStructure('pages')} />
          </label>
          <p class="muted" id="admin-comic-pages-hint">{t.adminComicPagesHint}</p>
          {structureErrorShown('pages') &&
            <p class="admin-field-error" role="alert">{t.adminComicPagesError(pagesLimit)}</p>}
          <label>
            <strong>{t.adminComicPanelsPerPage}</strong>
            <input type="text" id="admin-comic-panels-per-page" inputMode="numeric" autoComplete="off"
              value={structureText.panelsPerPage}
              aria-invalid={structureErrorShown('panelsPerPage') ? 'true' : undefined}
              aria-describedby="admin-comic-panels-per-page-hint"
              onInput={event => changeStructure('panelsPerPage', event.currentTarget.value)}
              onBlur={() => blurStructure('panelsPerPage')} />
          </label>
          <p class="muted" id="admin-comic-panels-per-page-hint">{t.adminComicPanelsPerPageHint}</p>
          {structureErrorShown('panelsPerPage') &&
            <p class="admin-field-error" role="alert">{t.adminComicPanelsPerPageError(COMIC_PANELS_PER_PAGE_LIMIT)}</p>}
          <label class="admin-checkbox">
            <input type="checkbox" checked={settings.showActivitiesEarly}
              onChange={event => setSettings({ ...settings, showActivitiesEarly:event.currentTarget.checked })} />
            <span><strong>{t.adminActivitiesEarly}</strong><small>{t.adminActivitiesEarlyHint}</small></span>
          </label>
        </section>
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
          <input type="text" inputMode="numeric" autoComplete="off" value={settings.textTimeoutSeconds}
            onChange={event => {
              const digits = event.currentTarget.value.replace(/\D/g, '').slice(0, 3);
              setSettings({ ...settings, textTimeoutSeconds:digits === '' ? '' : Number(digits) });
            }} />
        </label>
        <p class="muted">{t.adminTextTimeoutHint}</p>
        <section class="admin-comic-styles" aria-labelledby="admin-comic-styles-title">
          <h2 id="admin-comic-styles-title">{t.adminComicStyleTitle}</h2>
          <p class="muted">{t.adminComicStyleHint}</p>
          {settings.comicStyleOrder.map((styleId, index) => {
            const style = COMIC_STYLES.find(item => item.id === styleId);
            if (!style) return null;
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
            </details>;
          })}
        </section>
        <section class="admin-comic-styles" aria-labelledby="admin-comic-tones-title">
          <h2 id="admin-comic-tones-title">{t.adminComicToneTitle}</h2>
          <p class="muted">{t.adminComicToneHint}</p>
          <label class="admin-checkbox">
            <input type="checkbox" checked={settings.comicToneRewriteEnabled !== false}
              onChange={event => setSettings({ ...settings, comicToneRewriteEnabled:event.currentTarget.checked })} />
            <span><strong>{t.adminComicToneRewrite}</strong><small>{t.adminComicToneRewriteHint}</small></span>
          </label>
          <label>
            <strong>{t.adminComicToneDefault}</strong>
            <select value={settings.defaultComicTone}
              onChange={event => setSettings({ ...settings, defaultComicTone:event.currentTarget.value })}>
              {settings.comicToneOrder.map(id => COMIC_TONES.find(tone => tone.id === id)).filter(Boolean).map(tone =>
                <option value={tone.id} key={tone.id}>{lang === 'en' ? tone.en : tone.ro}</option>)}
            </select>
          </label>
          {settings.comicToneOrder.map((id, index) => {
            const tone = COMIC_TONES.find(item => item.id === id);
            if (!tone) return null;
            return <div class="admin-comic-style-controls" key={tone.id}>
              <strong>{lang === 'en' ? tone.en : tone.ro}{settings.defaultComicTone === tone.id ? ` · ${t.comicStyleDefault}` : ''}</strong>
              <button type="button" class="btn ghost small" disabled={index === 0}
                aria-label={lang === 'en' ? `Move ${tone.en} up` : `Mută ${tone.ro} mai sus`}
                onClick={() => moveComicTone(tone.id, -1)}>↑</button>
              <button type="button" class="btn ghost small" disabled={index === settings.comicToneOrder.length - 1}
                aria-label={lang === 'en' ? `Move ${tone.en} down` : `Mută ${tone.ro} mai jos`}
                onClick={() => moveComicTone(tone.id, 1)}>↓</button>
            </div>;
          })}
        </section>
        <section class="admin-comic-styles" aria-labelledby="admin-video-title">
          <h2 id="admin-video-title">{t.adminVideoTitle}</h2>
          <p class="muted">{t.adminVideoHint}</p>
          <label>
            <strong>{t.adminVideoProvider}</strong>
            <select value={settings.videoProvider}
              onChange={event => chooseVideoProvider(event.currentTarget.value)}>
              {VIDEO_PROVIDERS.map(provider => {
                const info = videoProviderInfo(provider.id);
                const count = info ? info.models : availableVideoModels(provider.id).length;
                return <option value={provider.id} key={provider.id} disabled={videoCatalogLoaded && !count}>
                  {provider.name}{!videoCatalogLoaded ? ''
                    : !count ? ` · ${t.adminVideoNoModels}`
                      : info && !info.configured ? ` · ${t.adminVideoNotConfigured}` : ''}
                </option>;
              })}
            </select>
          </label>
          <label>
            <strong>{t.adminVideoModel}</strong>
            <select value={settings.videoModel} disabled={!videoCatalogLoaded || !videoModels.length}
              onChange={event => setSettings({ ...settings, videoModel:event.currentTarget.value })}>
              {withSelected(videoModels, settings.videoModel).map(model =>
                <option value={model.id} key={model.id} disabled={model.available === false}>{videoModelName(model)}</option>)}
            </select>
          </label>
          {!videoCatalogLoaded ? <p class="muted">{t.adminLoading}</p>
            : !videoModels.length ? <p class="muted">{t.adminVideoNoModels}</p>
              : videoModel && <p class="muted">{t.adminVideoModelInfo(videoModel.resolution, videoModel.minSeconds, videoModel.maxSeconds)} · {videoModel.provider === 'comfyui' ? t.adminLocalVideoNote : t.adminVideoResolutionNote}{videoModel.sound === 'native' ? ` ${t.adminVideoNativeSoundNote}` : ''}</p>}
          <label>
            <strong>{t.adminVideoSeconds}</strong>
            <select value={settings.videoSeconds}
              onChange={event => setSettings({ ...settings, videoSeconds:Number(event.currentTarget.value) })}>
              {Array.from({ length:VIDEO_SECONDS_LIMIT }, (_, index) => index + 1).map(seconds =>
                <option value={seconds} key={seconds}>{seconds}</option>)}
            </select>
          </label>
          <p class="muted">{t.adminVideoSecondsHint}</p>
          {videoPlan && <p class="muted">
            {settings.videoProvider === 'comfyui'
              ? t.adminLocalVideoPlan(videoPlan.clips, videoPlan.clipSeconds, videoPlan.totalSeconds)
              : t.adminVideoPlan(videoPlan.clips, videoPlan.clipSeconds, videoPlan.totalSeconds, formatVideoCost(videoPlan.estimatedUsd, lang))}
            {videoPlan.exact ? '' : ` ${t.adminVideoPlanAdjusted}`}
          </p>}
          {settings.videoProvider === 'comfyui' && <fieldset>
            <legend>{t.adminSoundtrackTitle}</legend>
            <p class="muted">{t.adminSoundtrackHint}</p>
            {VIDEO_SOUNDTRACK_KINDS.map(kind => {
              const track = settings.videoSoundtrack[kind];
              const choices = (models.soundtrack || []).filter(model => model.provider === track.provider);
              return <div key={kind}>
                <label><input type="checkbox" checked={track.enabled}
                  onChange={event => setSoundtrack(kind, { enabled:event.currentTarget.checked })} />
                  {kind === 'music' ? t.adminSoundtrackMusic : t.adminSoundtrackEffects}</label>
                {track.enabled && <>
                  <label><strong>{t.adminSoundtrackProvider}</strong>
                    <select value={track.provider} onChange={event => {
                      const provider = event.currentTarget.value;
                      setSoundtrack(kind, { provider, model:provider === 'comfyui' ? 'mmaudio-large-44k' : '' });
                    }}>
                      {VIDEO_SOUNDTRACK_PROVIDERS.map(provider => <option value={provider.id} key={provider.id}>
                        {provider.name}{provider.available ? '' : ` · ${t.adminVideoUnavailable}`}
                      </option>)}
                    </select>
                  </label>
                  {track.provider === 'comfyui'
                    ? <p class="muted">{t.adminSoundtrackLocalModel}</p>
                    : <label><strong>{t.adminSoundtrackModel}</strong>
                      <select value={track.model} onChange={event => setSoundtrack(kind, { model:event.currentTarget.value })}>
                        <option value="">{t.adminSoundtrackChoose}</option>
                        {withSelected(choices, track.model).map(model => <option value={model.id}
                          key={model.id} disabled={model.available === false}>{model.name} · {model.id}</option>)}
                      </select>
                    </label>}
                  {!VIDEO_SOUNDTRACK_PROVIDERS.find(provider => provider.id === track.provider)?.available
                    && <p class="muted">{t.adminSoundtrackUnverified}</p>}
                  {track.provider === 'pollinations' && !choices.length && <p class="muted">{t.adminSoundtrackCatalogUnavailable}</p>}
                  {choices.find(model => model.id === track.model)?.description
                    && <p class="muted">{choices.find(model => model.id === track.model).description}</p>}
                </>}
              </div>;
            })}
          </fieldset>}
        </section>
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
              {Object.hasOwn(COMFYUI_ERRORS, item.error) ? COMFYUI_ERRORS[item.error]
                : lang === 'en' ? `Generation failed: ${item.error}` : `Generarea a eșuat: ${item.error}`}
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
