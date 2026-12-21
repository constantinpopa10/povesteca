import { useEffect, useRef, useState } from 'preact/hooks';
import { storyById, storyFits, versionById, storyPageCover, cover, versionsByStory, byRecommended, bestVersion } from './data.js';
import { Cover, Pick } from './ui.jsx';
import { DEFAULT_COMIC_SORT, sortSavedComicStories } from './comic-sort.js';
import { getTranscript, transcribeVersion, usesYouTubeCaptions } from './transcription.js';
import { getComicImageProgress, getComicProgressTiming, formatComicDuration, getComicImageEstimate, rememberComicImageDuration, getComicPanelProgress } from './comic-progress.js';
import { getComicGenerationInfo } from './comic-generation-info.js';
import { set, useStore, useT, loadGeneratedComicStories } from './store.js';
import { play } from './player.jsx';
import { COMIC_STYLES, DEFAULT_COMIC_STYLE } from './comic-styles.js';
import { COMIC_TONES, DEFAULT_COMIC_TONE } from './comic-tones.js';
import { pickComicToneId } from './comic-tone-default.js';
import { orderComicStylesByLikes, toggleComicStyleLike } from './comic-style-likes.js';
import { comicStyleSampleSrc } from './comic-style-samples.js';
import { comicErrorMessage, comicStoryTooShortMessage, comicStructureTimeoutMessage } from './comic-errors.js';
import { COMIC_STORY_FREEDOM_LEVELS, DEFAULT_COMIC_STORY_FREEDOM } from './comic-story-freedom.js';
import { DEFAULT_COMIC_MAX_PAGES, DEFAULT_COMIC_PAGES, isComicPages, parseComicCount } from './comic-structure.js';
import { DICT } from './i18n.js';

const COPY = {
    title:'Povestea în imagini', open:'Citește povestea în imagini', close:'Închide',
    intro:'La cerere, înregistrarea este transcrisă cu providerul selectat în Administrare. Textul este apoi trimis modelului ales pentru scenariul comic-ului. Transcrierea se salvează pe server și este disponibilă pe celelalte dispozitive.',
    unavailable:'Transcrierea nu oferă destule momente pentru un comic fidel.',
    error:'Nu am putut pregăti povestea în imagini. Încearcă mai târziu.',
    filtered:'Modelul nu a putut crea o imagine pentru acest panou.',
    imageError:'Ilustrația nu s-a generat. Apasă „Reia panourile lipsă” ca să încerci din nou.',
    searchUnavailable:'Nu am putut căuta imagini acum. Încearcă din nou mai târziu.',
    prev:'Pagina anterioară', next:'Pagina următoare', page:(n, total) => `Pagina ${n} din ${total}`,
    unavailableKey:'Generarea de text nu este configurată pe server.',
    invalidResponse:'Modelul de text nu a returnat un scenariu de comic valid după mai multe încercări. Transcrierea este salvată; poți încerca din nou mai târziu.',
    deleteImages:'Șterge imaginile generate',
    confirmRegenerate:'Se vor regenera scenariul și toate ilustrațiile în stilul și tonul alese. Se vor face apeluri noi către modelele AI, care pot costa. Continui?',
    confirmDeleteImages:'Ștergi definitiv de pe server imaginile generate pentru acest stil? Textul și panourile vor rămâne.',
    deleteImagesError:'Nu am putut șterge imaginile. Încearcă din nou.',
    viewLogs:'Vezi logurile reale', hideLogs:'Ascunde logurile',
    sourceUnavailable:'Nu am putut accesa audio-ul acestei înregistrări pentru transcriere. Înregistrările disponibile doar pe YouTube nu se transcriu automat.',
    audioTooLarge:'Fișierul audio este prea mare pentru transcrierea automată.',
    audioTooLong:'Înregistrarea depășește durata maximă acceptată de modelul de transcriere selectat.',
    transcriptionNotConfigured:'Transcrierea nu este configurată pe server.',
    transcriptionUnavailable:'Nu am putut transcrie înregistrarea. Încearcă mai târziu.',
};

function enabledComicStyles(settings = {}) {
  const enabled = new Set(settings.comicEnabledStyles || COMIC_STYLES.map(style => style.id));
  const order = settings.comicStyleOrder || COMIC_STYLES.map(style => style.id);
  const ordered = order.map(id => COMIC_STYLES.find(style => style.id === id)).filter(style => style && enabled.has(style.id));
  return ordered.length ? ordered : COMIC_STYLES.filter(style => enabled.has(style.id));
}
function initialComicStyleId(styles) {
  return styles.some(style => style.id === DEFAULT_COMIC_STYLE) ? DEFAULT_COMIC_STYLE : styles[0]?.id || DEFAULT_COMIC_STYLE;
}

export function Comic({ story, version, onClose }) {
  const [ui, lang] = useT();
  const store = useStore();
  const ref = useRef();
  const [selectedStyleId, setSelectedStyleId] = useState(DEFAULT_COMIC_STYLE);
  const [stylePickerOpen, setStylePickerOpen] = useState(false);
  const [styleStates, setStyleStates] = useState({});
  const [initialLoading, setInitialLoading] = useState(true);
  const requestSequences = useRef({});
  const busyStyles = useRef(new Set());
  const selectedStyleRef = useRef(DEFAULT_COMIC_STYLE);
  const selectedState = styleStates[selectedStyleId] || {};
  const comic = selectedState.comic || null;
  const loading = initialLoading || !!selectedState.loading;
  const working = !!selectedState.working;
  const cancelling = !!selectedState.cancelling;
  const preparingPhase = selectedState.preparingPhase || 'starting';
  const error = selectedState.error || '';
  const requestStartedAt = selectedState.requestStartedAt || 0;
  function updateStyle(styleId, patch) {
    setStyleStates(current => ({ ...current, [styleId]:{ ...current[styleId], ...patch } }));
  }
  function invalidateRequests(styleId) {
    requestSequences.current[styleId] = (requestSequences.current[styleId] || 0) + 1;
    return requestSequences.current[styleId];
  }
  const [selectedToneId, setSelectedToneId] = useState(DEFAULT_COMIC_TONE);
  const [defaultToneId, setDefaultToneId] = useState(DEFAULT_COMIC_TONE);
  const [availableStyles, setAvailableStyles] = useState(COMIC_STYLES);
  const [availableTones, setAvailableTones] = useState(COMIC_TONES);
  const [toneRewriteEnabled, setToneRewriteEnabled] = useState(true);
  const [storyFreedom, setStoryFreedom] = useState(DEFAULT_COMIC_STORY_FREEDOM);
  const [pageCountText, setPageCountText] = useState(String(DEFAULT_COMIC_PAGES));
  const [pageCountTouched, setPageCountTouched] = useState(false);
  const [maxPages, setMaxPages] = useState(DEFAULT_COMIC_MAX_PAGES);
  const [availableStoryFreedoms, setAvailableStoryFreedoms] = useState(COMIC_STORY_FREEDOM_LEVELS);
  const [generatedStyleIds, setGeneratedStyleIds] = useState([]);
  const [logsOpen, setLogsOpen] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);
  const [requestEntries, setRequestEntries] = useState([]);
  const [selectedRequestIndex, setSelectedRequestIndex] = useState(-1);
  const [requestLoading, setRequestLoading] = useState(false);
  const [requestCopied, setRequestCopied] = useState(false);
  const requestMessages = requestEntries[selectedRequestIndex]?.messages || null;
  const [dismissedToneNotice, setDismissedToneNotice] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const previousImageStep = useRef({});
  const [page, setPage] = useState(0);
  const [fallbackVersionId, setFallbackVersionId] = useState(version?.id || null);
  const sourceVersion = version || versionById.get(comic?.sourceVersionId)
    || versionById.get(fallbackVersionId) || null;
  const likedStyleIds = store.comicStyleLikes?.[story.id] || [];
  const likedStyles = new Set(likedStyleIds);
  const orderedAvailableStyles = orderComicStylesByLikes(availableStyles, likedStyleIds);
  const selectedStyleLiked = likedStyles.has(selectedStyleId);
  const selectedStyle = availableStyles.find(style => style.id === selectedStyleId);
  const selectedTone = availableTones.find(tone => tone.id === selectedToneId) || availableTones[0];
  const comicToneId = comic?.toneId || DEFAULT_COMIC_TONE;
  const toneDiagnostic = comic?.toneRewriteDiagnostic;
  const toneNoticeKey = JSON.stringify([comic?.styleId, comicToneId, comic?.startedAt]);
  const toneNotice = error || !toneDiagnostic ? null
    : comic.toneRewriteSkipped ? DICT.ro.comicToneRewriteSkippedNotice(
      COMIC_TONES.find(tone => tone.id === comicToneId)?.ro || comicToneId,
      toneDiagnostic.attempts?.at(-1)?.attempt ?? toneDiagnostic.attempts?.length ?? 0)
    : toneDiagnostic.partial ? DICT.ro.comicToneRewritePartialNotice(toneDiagnostic.keptPanels.join(', ')) : null;
  const youtubeCaptions = usesYouTubeCaptions(sourceVersion);
  const t = {
    ...COPY,
    intro:youtubeCaptions
      ? 'Folosim subtitrările românești disponibile ale clipului YouTube, apoi textul este trimis modelului ales pentru scenariul comic-ului. Transcrierea se salvează pe server și este disponibilă pe celelalte dispozitive.'
      : COPY.intro,
    sourceUnavailable:youtubeCaptions
      ? 'Nu am găsit subtitrări românești disponibile pentru acest clip YouTube.'
      : COPY.sourceUnavailable,
  };

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    let active = true;
    const load = async () => {
      try {
        const [r, settingsResponse] = await Promise.all([
          fetch(`/api/comics?story=${encodeURIComponent(story.id)}`),
          fetch('/api/app-settings'),
        ]);
        const body = await r.json().catch(() => ({}));
        const settings = await settingsResponse.json().catch(() => ({}));
        if (!active) return;
        if (!r.ok) throw new Error('request');
        const toneOrder = settings.comicToneOrder || COMIC_TONES.map(tone => tone.id);
        const orderedTones = toneOrder.map(id => COMIC_TONES.find(tone => tone.id === id)).filter(Boolean);
        const styles = enabledComicStyles(settings);
        const tones = orderedTones.length ? orderedTones : COMIC_TONES;
        const enabledFreedoms = new Set(Array.isArray(settings.comicEnabledStoryFreedoms)
          ? settings.comicEnabledStoryFreedoms : COMIC_STORY_FREEDOM_LEVELS.map(level => level.id));
        const freedoms = COMIC_STORY_FREEDOM_LEVELS.filter(level => enabledFreedoms.has(level.id));
        const configuredDefaultTone = pickComicToneId(settings);
        const settingsMaxPages = isComicPages(settings.comicMaxPages) ? settings.comicMaxPages : DEFAULT_COMIC_MAX_PAGES;
        const settingsPages = isComicPages(settings.comicPages, settingsMaxPages)
          ? settings.comicPages : Math.min(DEFAULT_COMIC_PAGES, settingsMaxPages);
        const initialStyle = initialComicStyleId(styles);
        const initialComic = body.comics?.[initialStyle] || (initialStyle === DEFAULT_COMIC_STYLE ? body.comic : null);
        const savedVersionId = [body.comic, ...Object.values(body.comics || {})]
          .map(savedComic => savedComic?.sourceVersionId)
          .find(id => versionById.get(id)?.storyId === story.id);
        setFallbackVersionId(version?.id || savedVersionId || null);
        setAvailableStyles(styles);
        setAvailableTones(tones);
        setToneRewriteEnabled(settings.comicToneRewriteEnabled !== false);
        setAvailableStoryFreedoms(freedoms);
        setMaxPages(settingsMaxPages);
        setPageCountText(String(settingsPages));
        setPageCountTouched(false);
        setStoryFreedom(freedoms.some(level => level.id === settings.comicStoryFreedom)
          ? settings.comicStoryFreedom : freedoms[0]?.id || DEFAULT_COMIC_STORY_FREEDOM);
        setGeneratedStyleIds(Object.entries(body.comics || {})
          .filter(([, savedComic]) => savedComic?.pages?.length).map(([styleId]) => styleId));
        selectedStyleRef.current = initialStyle;
        setSelectedStyleId(initialStyle);
        setStyleStates(Object.fromEntries(Object.entries({
          ...(body.comics || {}), [initialStyle]:initialComic,
        }).map(([styleId, savedComic]) => [styleId, {
          comic:savedComic, error:messageFor(savedComic?.error, savedComic?.diagnostic),
        }])));
        setDefaultToneId(configuredDefaultTone);
        setSelectedToneId(configuredDefaultTone);
        setInitialLoading(false);
      } catch { if (active) { setInitialLoading(false); updateStyle(selectedStyleRef.current, { error:t.error }); } }
    };
    load();
    return () => { active = false; dialog?.close(); };
  }, [story.id]);

  async function start({ action, styleId = selectedStyleId, toneId = selectedToneId } = {}) {
    if (busyStyles.current.has(styleId)) return;
    updateStyle(styleId, { error:'' });
    const reimages = action === 'reimages';
    const resumeImages = action === 'resume-images';
    const reuseImages = reimages || resumeImages;
    const pages = parseComicCount(pageCountText);
    if (!reuseImages && (pages === null || !isComicPages(pages, maxPages))) {
      setPageCountTouched(true);
      return;
    }
    busyStyles.current.add(styleId);
    invalidateRequests(styleId);
    updateStyle(styleId, { working:true, loading:false, requestStartedAt:Date.now(), preparingPhase:'starting' });
    let transcript = reuseImages || storyFreedom === 'unrelated' ? '' : getTranscript(sourceVersion?.id)?.text || '';
    if (!reuseImages && storyFreedom !== 'unrelated'
        && (action === 'regenerate' || comic?.styleId !== styleId || comicToneId !== toneId || !comic?.pages?.length)) {
      if (!sourceVersion) {
        updateStyle(styleId, { error:t.sourceUnavailable, working:false, preparingPhase:'starting' });
        busyStyles.current.delete(styleId);
        return;
      }
      if (!transcript) {
        updateStyle(styleId, { preparingPhase:'transcribing' });
        let result;
        try { result = await transcribeVersion(sourceVersion.id); }
        catch { result = { error:'transcription_unavailable' }; }
        transcript = result.transcript;
        if (!transcript) {
          updateStyle(styleId, { error:transcriptionMessage(result.error), working:false, preparingPhase:'starting' });
          busyStyles.current.delete(styleId);
          return;
        }
      }
    }
    updateStyle(styleId, { preparingPhase:'starting' });
    try {
      const r = await fetch('/api/comics', {
        method:'POST', headers:{ 'content-type':'application/json' },
        body:JSON.stringify({
          storyId:story.id, versionId:sourceVersion?.id,
          styleId, toneId, storyFreedom,
          ...(reuseImages ? {} : { transcript, pages }),
          ...(action ? { action } : {}),
        }),
      });
      const body = await r.json().catch(() => ({}));
      if (!r.ok && r.status !== 202) {
        if (body.error === 'comic_generating') {
          const refreshed = await fetch(`/api/comics?story=${encodeURIComponent(story.id)}&style=${encodeURIComponent(styleId)}`);
          const refreshedBody = await refreshed.json().catch(() => ({}));
          if (refreshed.ok && refreshedBody.comic?.status === 'generating') {
            invalidateRequests(styleId);
            updateStyle(styleId, { comic:refreshedBody.comic });
            return;
          }
          updateStyle(styleId, { error:ui.comicAlreadyGenerating });
          return;
        }
        updateStyle(styleId, { error:body.error === 'insufficient_context' ? t.unavailable
            : body.error === 'transcription_required' ? t.sourceUnavailable
            : body.error === 'no_text_to_reuse' ? ui.comicNoTextToReuse
            : messageFor(body.error, body.diagnostic) || t.error });
        return;
      }
      invalidateRequests(styleId);
      updateStyle(styleId, { comic:body.comic || { styleId, status:'generating', pages:[] } });
    } catch {
      updateStyle(styleId, { error:ui.comicNetworkError || t.error });
    } finally {
      busyStyles.current.delete(styleId);
      updateStyle(styleId, { working:false, preparingPhase:'starting' });
    }
  }

  async function selectStyle(styleId) {
    selectedStyleRef.current = styleId;
    setSelectedStyleId(styleId);
    setSelectedToneId(defaultToneId);
    setPage(0);
    setLogsOpen(false);
    setRequestOpen(false);
    setRequestEntries([]);
    setSelectedRequestIndex(-1);
    if (busyStyles.current.has(styleId)) return;
    const sequence = invalidateRequests(styleId);
    updateStyle(styleId, { error:'', loading:true });
    try {
      const response = await fetch(`/api/comics?story=${encodeURIComponent(story.id)}&style=${encodeURIComponent(styleId)}`);
      const body = await response.json().catch(() => ({}));
      if (requestSequences.current[styleId] !== sequence) return;
      if (!response.ok) throw new Error('request');
      updateStyle(styleId, { comic:body.comic || null, loading:false,
        error:messageFor(body.comic?.error, body.comic?.diagnostic) });
      if (body.comic?.pages?.length)
        setGeneratedStyleIds(current => current.includes(styleId) ? current : [...current, styleId]);
    } catch {
      if (requestSequences.current[styleId] === sequence) updateStyle(styleId, { loading:false, error:t.error });
    }
  }

  // What the chosen request was for, and what each message inside it does.
  const requestPurpose = (() => {
    const phase = requestEntries[selectedRequestIndex]?.phase || '';
    if (/-panels$/.test(phase)) return ui.comicRequestPurposeScript;
    if (phase === 'final-attempt') return ui.comicRequestPurposeFinal;
    if (phase === 'proofreading') return ui.comicRequestPurposeProofreading;
    if (phase.startsWith('tone')) return ui.comicRequestPurposeTone;
    return '';
  })();
  function messagePurpose(role) {
    return role === 'system' ? ui.comicRequestRoleSystem
      : role === 'assistant' ? ui.comicRequestRoleAssistant : ui.comicRequestRoleUser;
  }

  function requestText(messages) {
    return messages.map(message => `${String(message?.role || '').toUpperCase()}:\n${typeof message?.content === 'string'
      ? message.content : JSON.stringify(message?.content)}`).join('\n\n────\n\n');
  }

  // The clipboard API needs a secure context; over plain http the selection fallback works.
  async function copyRequest() {
    if (!requestMessages) return;
    const text = requestText(requestMessages);
    let copied = false;
    try { await navigator.clipboard.writeText(text); copied = true; }
    catch {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      try { copied = document.execCommand('copy'); } catch { copied = false; }
      area.remove();
    }
    setRequestCopied(copied);
    setTimeout(() => setRequestCopied(false), 2000);
  }

  // The messages of the attempt in flight are kept by the server in memory only.
  async function toggleRequest() {
    if (requestOpen) { setRequestOpen(false); return; }
    setRequestOpen(true);
    setRequestLoading(true);
    try {
      const response = await fetch(`/api/comics/prompt?story=${encodeURIComponent(story.id)}&style=${encodeURIComponent(selectedStyleId)}`);
      const body = await response.json().catch(() => ({}));
      const entries = Array.isArray(body.requests) ? body.requests.filter(entry => Array.isArray(entry?.messages)) : [];
      setRequestEntries(entries);
      setSelectedRequestIndex(entries.length ? entries.length - 1 : -1);
    } catch { setRequestEntries([]); setSelectedRequestIndex(-1); }
    finally { setRequestLoading(false); }
  }

  async function cancelGeneration() {
    if (cancelling || comic?.status !== 'generating') return;
    const styleId = selectedStyleId;
    invalidateRequests(styleId);
    updateStyle(styleId, { cancelling:true });
    try {
      const response = await fetch('/api/comics', {
        method:'POST', headers:{ 'content-type':'application/json' },
        body:JSON.stringify({
          storyId:story.id, versionId:sourceVersion?.id, styleId, action:'cancel',
        }),
      });
      if (response.status === 409) {
        const latest = await fetch(`/api/comics?story=${encodeURIComponent(story.id)}&style=${encodeURIComponent(styleId)}`);
        const latestBody = await latest.json().catch(() => ({}));
        if (latest.ok) {
          invalidateRequests(styleId);
          updateStyle(styleId, { comic:latestBody.comic || null, loading:false,
            error:messageFor(latestBody.comic?.error, latestBody.comic?.diagnostic) });
        }
        return;
      }
      if (!response.ok) throw new Error('cancel');
      // The response can still be "generating"; let polling fetch the final state.
    } catch { updateStyle(styleId, { error:ui.comicCancelError }); }
    finally { updateStyle(styleId, { cancelling:false }); }
  }

  function toggleSelectedStyleLike() {
    if (comic?.status !== 'complete') return;
    set({ comicStyleLikes:toggleComicStyleLike(store.comicStyleLikes, story.id, selectedStyleId) });
  }

  async function startRegeneration() {
    if (working || !window.confirm(lang === 'en'
      ? 'The script and all illustrations will be regenerated in the selected style and tone. This makes new AI calls, which may cost money. Continue?'
      : t.confirmRegenerate)) return;
    await start({ action:'regenerate' });
  }

  async function generateSelectedComic() {
    if (comic?.pages?.length) await startRegeneration();
    else await start();
  }

  async function removeGeneratedImages() {
    if (working || !window.confirm(lang === 'en'
      ? 'Permanently delete the generated images for this style from the server? The story text and panels will remain.'
      : t.confirmDeleteImages)) return;
    const styleId = selectedStyleId;
    if (busyStyles.current.has(styleId)) return;
    busyStyles.current.add(styleId);
    invalidateRequests(styleId);
    updateStyle(styleId, { working:true, loading:false, error:'' });
    try {
      const response = await fetch('/api/comics', {
        method:'POST', headers:{ 'content-type':'application/json' },
        body:JSON.stringify({ storyId:story.id, versionId:sourceVersion?.id, styleId, action:'delete-images' }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body.comic) throw new Error('delete-images');
      invalidateRequests(styleId);
      updateStyle(styleId, { comic:body.comic });
      if (selectedStyleRef.current === styleId) setPage(0);
      void loadGeneratedComicStories();
    } catch { updateStyle(styleId, { error:lang === 'en' ? 'Could not delete the images. Try again.' : t.deleteImagesError }); }
    finally { busyStyles.current.delete(styleId); updateStyle(styleId, { working:false }); }
  }

  function transcriptionMessage(code) {
    if (code === 'transcription_source_unavailable') return t.sourceUnavailable;
    if (code === 'transcription_audio_too_large') return t.audioTooLarge;
    if (code === 'transcription_audio_too_long') return t.audioTooLong;
    if (code === 'transcription_not_configured') return t.transcriptionNotConfigured;
    if (code === 'transcription_rate_limit') return ui.quizTranscriptionRateLimit;
    return t.transcriptionUnavailable;
  }

  const generatingStyleIds = Object.entries(styleStates)
    .filter(([, state]) => state.comic?.status === 'generating')
    .map(([styleId]) => styleId).sort().join(',');
  useEffect(() => {
    if (!generatingStyleIds) return;
    let active = true;
    const timers = new Set();
    const schedule = (callback, delay) => {
      const timer = setTimeout(() => { timers.delete(timer); callback(); }, delay);
      timers.add(timer);
    };
    for (const styleId of generatingStyleIds.split(',')) {
      const poll = async () => {
        if (!active) return;
        if (!busyStyles.current.has(styleId)) {
          const sequence = invalidateRequests(styleId);
          try {
            const r = await fetch(`/api/comics?story=${encodeURIComponent(story.id)}&style=${encodeURIComponent(styleId)}`);
            if (!r.ok) throw new Error('request');
            const body = await r.json();
            if (!active) return;
            if (requestSequences.current[styleId] === sequence) {
              updateStyle(styleId, { comic:body.comic || null, loading:false,
                error:messageFor(body.comic?.error, body.comic?.diagnostic) });
              if (body.comic?.pages?.length)
                setGeneratedStyleIds(current => current.includes(styleId) ? current : [...current, styleId]);
              if (body.comic?.status !== 'generating') void loadGeneratedComicStories();
            }
          } catch {
            if (active && requestSequences.current[styleId] === sequence)
              updateStyle(styleId, { loading:false });
          }
        }
        if (active) schedule(poll, styleId === selectedStyleRef.current ? 1200 : 5000);
      };
      schedule(poll, styleId === selectedStyleId ? 800 : 5000);
    }
    return () => { active = false; timers.forEach(clearTimeout); };
  }, [generatingStyleIds, story.id, selectedStyleId]);

  useEffect(() => {
    if (comic?.status !== 'generating' || comic.phase !== 'illustrating'
        || !Number.isInteger(comic.currentImage) || !comic.stepStartedAt) {
      if (comic?.status !== 'generating') delete previousImageStep.current[selectedStyleId];
      return;
    }
    const key = `${comic.imageProvider}:${comic.imageModel}:${comic.currentImage}:${comic.stepStartedAt}`;
    const previous = previousImageStep.current[selectedStyleId];
    if (previous && previous.key !== key && previous.provider === comic.imageProvider
        && previous.model === comic.imageModel && previous.runStartedAt === comic.startedAt
        && comic.currentImage === previous.panel + 1) {
      rememberComicImageDuration(previous.provider, previous.model, Number(comic.stepStartedAt) - previous.startedAt);
    }
    previousImageStep.current[selectedStyleId] = {
      key, provider:comic.imageProvider, model:comic.imageModel,
      startedAt:Number(comic.stepStartedAt), runStartedAt:comic.startedAt, panel:comic.currentImage,
    };
  }, [selectedStyleId, comic?.status, comic?.phase, comic?.currentImage, comic?.stepStartedAt, comic?.imageProvider, comic?.imageModel]);

  // The elapsed time keeps ticking between polls, so a slow provider is visible right away.
  useEffect(() => {
    if (comic?.status !== 'generating' && !working) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [comic?.status, working]);

  const typedPages = parseComicCount(pageCountText);
  const pageCountValid = typedPages !== null && isComicPages(typedPages, maxPages);
  // A wrong value is shown as soon as it is typed, or once the box was left or a generation was refused.
  const showPageCountError = !pageCountValid && (pageCountTouched || pageCountText.trim() !== '');

  function changePageCount(text) {
    setPageCountText(text);
  }

  function blurPageCount() {
    setPageCountTouched(true);
    if (pageCountValid) setPageCountText(String(typedPages));
  }

  const pageTotal = comic?.pages?.length || 0;
  // A regenerated comic can have fewer pages than the one being read.
  const pageIndex = Math.min(page, Math.max(0, pageTotal - 1));
  const pageData = comic?.error === 'verification_failed' ? null : comic?.pages?.[pageIndex];
  const imageProgress = getComicImageProgress(comic);
  const imageEstimateMs = getComicImageEstimate(comic?.imageProvider, comic?.imageModel);
  const textAttempts = Math.max(1, comic?.totalAttempts || comic?.attempt || 1);
  // Tone-rewrite and proofreading passes number their attempts beyond the text budget,
  // so their labels show the raw attempt without a denominator.
  const rawAttempt = Math.max(1, comic?.attempt || 1);
  const currentAttempt = Math.min(textAttempts, rawAttempt);
  const completedTextAttempts = Math.max(0, currentAttempt - 1);
  const isIllustrating = comic?.phase === 'illustrating';
  const isToneRewriting = comic?.phase === 'tone-rewrite' || comic?.phase === 'tone-review';
  const isProofreading = comic?.phase === 'proofreading';
  const comicProgress = isIllustrating
    ? imageProgress.currentImage
      ? ui.comicImageCurrent(imageProgress.currentImage, imageProgress.total)
      : ui.comicImageWorking
    : isToneRewriting ? ui.comicToneRewriting(rawAttempt)
    : isProofreading ? ui.comicProofreading(rawAttempt)
    : comic?.phase === 'shorter-comic'
      ? ui.comicFallbackAttempt(currentAttempt, textAttempts)
      : ui.comicAttempt(currentAttempt, textAttempts);
  const comicProgressDetail = isIllustrating
    ? ui.comicImageCount(imageProgress.generated, imageProgress.total, imageProgress.remaining)
    : isToneRewriting ? ui.comicToneRewritingDetail
    : isProofreading ? ui.comicProofreadingDetail
    : ui.comicTextAttemptsDone(completedTextAttempts, textAttempts);
  const timing = getComicProgressTiming(comic, now);
  const stepElapsed = formatComicDuration(timing.step);
  const totalElapsed = formatComicDuration(timing.total);
  const elapsedText = [stepElapsed ? ui.comicElapsedStep(stepElapsed) : '', totalElapsed ? ui.comicElapsedTotal(totalElapsed) : '']
    .filter(Boolean).join(' · ');
  const waitingText = isIllustrating
    ? ui.comicWaitingImage(comic?.imageProvider, comic?.imageModel)
    : isProofreading ? ui.comicWaitingProofreading(comic?.textProvider, comic?.textModel)
    : isToneRewriting ? ui.comicWaitingTone(comic?.textProvider, comic?.textModel)
    : ui.comicWaitingText(comic?.textProvider, comic?.textModel);
  const preparingElapsed = requestStartedAt ? formatComicDuration(now - requestStartedAt) : '';
  const info = !loading && comic?.status === 'complete' && comic.pages?.length
    ? getComicGenerationInfo(comic) : null;
  const recommendedTokens = error ? Math.max(0, ...[
    comic?.diagnostic, ...(comic?.diagnostic?.attempts || []),
  ].flatMap(item => Number.isInteger(item?.recommendedMaxOutputTokens) ? [item.recommendedMaxOutputTokens] : [])) : 0;
  const billingLabel = (billing, stage) => ({
    subscription:ui.comicBillingSubscription,
    free:ui.comicBillingFree,
    paid:stage === 'image' ? ui.comicBillingPaidImage : ui.comicBillingPaid,
  })[billing];
  function messageFor(code, diagnostic = {}) {
    if (code === 'verification_failed') return DICT.ro.comicVerificationFailed;
    const providerMessage = comicErrorMessage(code, lang, diagnostic, ui);
    if (providerMessage) return providerMessage;
    if (code === 'insufficient_context') return t.unavailable;
    if (code === 'story_too_short') return comicStoryTooShortMessage(diagnostic, ui) || t.unavailable;
    if (code === 'timeout') return comicStructureTimeoutMessage(diagnostic, ui) || t.error;
    if (code === 'bad_pages') return ui.comicBadPages;
    if (code === 'invalid_response') return lang === 'en'
      ? 'The text model did not return a valid comic script after several attempts. The transcript is saved; try again later.'
      : t.invalidResponse;
    if (code === 'image_search_unavailable') return t.searchUnavailable;
    if (code === 'image_review_required') return 'Am găsit o imagine, dar trebuie verificată înainte să poată fi arătată copiilor.';
    if (code === 'image_not_found') return 'Nu am găsit o imagine reutilizabilă pentru un panou. Poți încerca din nou mai târziu.';
    if (code === 'image_filtered') return t.filtered;
    if (code === 'cancelled') return ui.comicCancelled;
    if (['image_timeout', 'image_provider_unavailable', 'invalid_image'].includes(code)) return t.imageError;
    if (code === 'interrupted') return ui.comicInterrupted
      || (lang === 'en' ? 'The server restarted during generation. Nothing was lost — start the comic again.'
        : 'Serverul a fost repornit în timpul generării. Nu s-a pierdut nimic — pornește comicul din nou.');
    return code ? (lang === 'en'
      ? `Generation failed: ${code}${typeof diagnostic?.reason === 'string' && diagnostic.reason ? ` (${diagnostic.reason})` : ''}.`
      : `Generarea a eșuat: ${code}${typeof diagnostic?.reason === 'string' && diagnostic.reason ? ` (${diagnostic.reason})` : ''}.`) : '';
  }
  return (
    <dialog ref={ref} class="comic-dialog" aria-labelledby="comic-title"
      onCancel={e => { e.preventDefault(); onClose(); }}>
      <header class="comic-head">
        <div><h2 id="comic-title">{t.title}</h2><p>{story.title}</p></div>
        <button type="button" class="btn ghost" onClick={onClose}>{t.close}</button>
      </header>
      <p class="comic-note">{storyFreedom === 'unrelated'
        ? (lang === 'en' ? 'Ultra mode creates a new story without using the recording or its transcript.' : 'Modul Ultra creează o poveste nouă fără să folosească înregistrarea sau transcrierea ei.')
        : t.intro}</p>
      {working && !comic?.pages?.length && <section class="comic-progress" role="status" aria-live="polite">
        <p>{preparingPhase === 'transcribing' ? ui.comicTranscribing : ui.comicPreparing}</p>
        <progress class="comic-progress-bar" max="1" aria-label={ui.comicPreparing} />
        <p class="comic-progress-detail">{preparingPhase === 'transcribing' ? ui.comicWaitingTranscription : ui.comicWaitingRequest}</p>
        {preparingElapsed && <p class="comic-progress-detail comic-progress-time" aria-live="off">{ui.comicElapsedTotal(preparingElapsed)}</p>}
      </section>}
      {comic?.status === 'generating' && <section class="comic-progress" role="status" aria-live="polite">
        <p>{comicProgress}</p>
        <progress class="comic-progress-bar" max={isIllustrating ? Math.max(1, imageProgress.total) : textAttempts}
          value={isIllustrating ? imageProgress.generated : completedTextAttempts}
          aria-label={comicProgress} />
        <p class="comic-progress-detail">{comicProgressDetail}</p>
        <div class="comic-waiting-bubble">
          <p class="comic-waiting-line">
            <span class="comic-typing" aria-hidden="true"><i /><i /><i /></span>
            <span>{waitingText}</span>
          </p>
          <p class="comic-waiting-meta">{[isIllustrating ? comic?.imageProvider : comic?.textProvider,
            isIllustrating ? comic?.imageModel : comic?.textModel, comic?.phase,
            comic?.attempt && comic?.totalAttempts ? `${comic.attempt}/${comic.totalAttempts}` : '',
          ].filter(Boolean).join(' · ')}</p>
          {!isIllustrating && comic?.currentRequest && <>
            <button type="button" class="btn ghost small" aria-expanded={requestOpen}
              onClick={toggleRequest}>
              {requestOpen ? ui.comicRequestHide : ui.comicRequestShow}
            </button>
            {requestOpen && <div class="comic-request">
              {requestLoading ? <p class="muted">{ui.comicRequestLoading}</p>
                : requestMessages
                  ? <>
                    {requestEntries.length > 1 && <label class="comic-request-step">
                      <span class="muted">{ui.comicRequestStep}</span>
                      <select value={selectedRequestIndex}
                        onChange={event => setSelectedRequestIndex(Number(event.currentTarget.value))}>
                        {requestEntries.map((entry, index) => <option value={index} key={`${entry.at}-${index}`}>
                          {entry.phase} · {entry.attempt}/{entry.totalAttempts}
                        </option>)}
                      </select>
                    </label>}
                    <p class="comic-request-purpose">{requestPurpose}</p>
                    <button type="button" class="btn ghost small" onClick={copyRequest}>
                      {requestCopied ? ui.comicRequestCopied : ui.comicRequestCopy}
                    </button>
                    {requestMessages.map((message, index) =>
                      <details class="comic-request-message" key={index} open={index === requestMessages.length - 1}>
                        <summary>
                          <strong>{String(message?.role || '').toUpperCase()}</strong>
                          <span>{messagePurpose(message?.role)}</span>
                        </summary>
                        <pre class="comic-logs comic-request-log">{typeof message?.content === 'string'
                          ? message.content : JSON.stringify(message?.content, null, 2)}</pre>
                      </details>)}
                  </>
                  : <p class="muted">{ui.comicRequestUnavailable}</p>}
            </div>}
          </>}
        </div>
        {elapsedText && <p class="comic-progress-detail comic-progress-time" aria-live="off">{elapsedText}</p>}
        <button type="button" class="btn ghost comic-cancel" disabled={cancelling} onClick={cancelGeneration}>
          {cancelling ? ui.comicCancelling : ui.comicCancel}
        </button>
      </section>}
      {error && <p role="alert">{error}</p>}
      {recommendedTokens > 0 && <p class="muted"><small>{ui.comicTokenLimitHint(recommendedTokens)}</small></p>}
      {comic?.proofreadingSkipped && <p role="status">{ui.comicProofreadingSkipped}</p>}
      {comic?.toneRewriteSkipped && !toneDiagnostic && <p role="status">{ui.comicToneRewriteSkipped}</p>}
      {toneNotice && dismissedToneNotice !== toneNoticeKey && <p class="muted">
        <small role="status">{toneNotice}</small>{' '}
        <button type="button" class="btn ghost small" aria-label={DICT.ro.dismissTranscriptNotice}
          onClick={() => setDismissedToneNotice(toneNoticeKey)}>×</button>
      </p>}
      {((error && comic?.diagnostic) || toneDiagnostic || comic?.toneRewriteSkipped || comic?.proofreadingSkipped) && <>
        <button type="button" class="btn ghost comic-log-toggle" aria-expanded={logsOpen}
          onClick={() => setLogsOpen(!logsOpen)}>
          {lang === 'en' ? (logsOpen ? 'Hide technical logs' : 'Show technical logs')
            : (logsOpen ? t.hideLogs : t.viewLogs)}
        </button>
        {logsOpen && <div role="region" aria-label={lang === 'en' ? 'Comic generation logs' : 'Loguri de generare comic'}>
          <pre class="comic-logs">{JSON.stringify({ diagnostic:comic.diagnostic, toneRewriteDiagnostic:comic.toneRewriteDiagnostic || null, events:comic.logs || [] }, null, 2)}</pre>
        </div>}
      </>}
      {loading && <p role="status">Se încarcă…</p>}
      {!initialLoading &&
        <div class="comic-style-select">
          <label for="comic-style-choice"><strong>{ui.comicStyleLabel}</strong></label>
          <div class="comic-style-picker">
            <select id="comic-style-choice" value={selectedStyleId}
              size={stylePickerOpen ? Math.min(8, orderedAvailableStyles.length) : 1}
              onFocus={() => setStylePickerOpen(true)}
              onBlur={() => setStylePickerOpen(false)}
              onKeyDown={event => {
                if (event.key === 'Escape' && stylePickerOpen) {
                  event.preventDefault();
                  event.stopPropagation();
                  setStylePickerOpen(false);
                  event.currentTarget.blur();
                }
              }}
              onChange={event => { void selectStyle(event.currentTarget.value); }}>
              {orderedAvailableStyles.map(style =>
                <option value={style.id} key={style.id}>
                  {generatedStyleIds.includes(style.id) ? '✓ ' : ''}{likedStyles.has(style.id) ? '★ ' : ''}{lang === 'en' ? style.en : style.ro}
                </option>)}
            </select>
            <button type="button" class="btn ghost comic-style-like" disabled={loading || working || comic?.status !== 'complete'}
              aria-pressed={selectedStyleLiked} onClick={toggleSelectedStyleLike}>
              {selectedStyleLiked ? `★ ${ui.comicStyleLiked}` : `☆ ${ui.comicStyleLike}`}
            </button>
          </div>
          {generatedStyleIds.includes(selectedStyleId) && <small>{ui.comicGeneratedMarker}</small>}
          <small>{selectedStyle?.[lang === 'en' ? 'descriptionEn' : 'descriptionRo']}</small>
          {selectedStyle && selectedStyle.sample !== false && <figure class="comic-style-sample" key={selectedStyle.id}>
            <img src={comicStyleSampleSrc(selectedStyle.id)} width="1024" height="1024"
              alt={`${lang === 'en' ? 'Style sample' : 'Exemplu de stil'}: ${lang === 'en' ? selectedStyle.en : selectedStyle.ro}`}
              loading="lazy" decoding="async" />
            <figcaption>{selectedStyle.id === 'real-world' ? ui.comicStyleGeneratedSampleCaption
              : ['minecraft', 'super-mario'].includes(selectedStyle.id)
                ? ui.comicStyleEditedSampleCaption : ui.comicStyleSampleCaption}</figcaption>
          </figure>}
        </div>}
      {!loading && comic?.status !== 'generating' &&
        <div class="comic-style-select">
          <label for="comic-tone-choice"><strong>{ui.comicToneLabel}</strong></label>
          <div class="comic-style-picker comic-tone-picker">
            <select id="comic-tone-choice" value={selectedToneId} disabled={working || !toneRewriteEnabled}
              onChange={event => setSelectedToneId(event.currentTarget.value)}>
              {availableTones.map(tone =>
                <option value={tone.id} key={tone.id}>
                  {comic?.pages?.length && comic.toneId === tone.id ? '✓ ' : ''}{lang === 'en' ? tone.en : tone.ro}
                </option>)}
            </select>
          </div>
          <small>{selectedTone?.[lang === 'en' ? 'descriptionEn' : 'descriptionRo']}</small>
          {!!comic?.pages?.length && availableTones.some(tone => tone.id === comic.toneId) &&
            <small>{ui.comicToneUsedMarker}</small>}
          <label for="comic-story-freedom-choice"><strong>{ui.adminComicStoryFreedom}</strong></label>
          <div class="comic-style-picker">
            <select id="comic-story-freedom-choice" value={storyFreedom} disabled={working || !availableStoryFreedoms.length}
              onChange={event => setStoryFreedom(event.currentTarget.value)}>
              {availableStoryFreedoms.map(level =>
                <option value={level.id} key={level.id}>{ui[level.labelKey]}</option>)}
            </select>
          </div>
          <small>{ui.adminComicStoryFreedomHint} {ui.comicStoryFreedomSavedHint}</small>
          <label for="comic-pages-choice"><strong>{ui.comicPagesLabel}</strong></label>
          <div class="comic-style-picker">
            <input type="text" id="comic-pages-choice" inputMode="numeric" autoComplete="off"
              value={pageCountText} disabled={working}
              aria-invalid={showPageCountError ? 'true' : undefined}
              aria-describedby="comic-pages-hint"
              onInput={event => changePageCount(event.currentTarget.value)}
              onBlur={blurPageCount} />
          </div>
          <small id="comic-pages-hint">{ui.comicPagesHint(maxPages)}</small>
          {showPageCountError && <small class="comic-field-error" role="alert">{ui.comicPagesInvalid(maxPages)}</small>}
          {comic?.status !== 'generating' &&
            <button type="button" class="btn primary comic-start" disabled={working} onClick={generateSelectedComic}>
              {ui.comicGenerateStyleTone}
            </button>}
          {comic?.status !== 'generating' && imageProgress.remaining > 0 &&
            <button type="button" class="btn primary comic-start" disabled={working} onClick={() => start({ action:'resume-images' })}>
              {ui.comicResumeImages}
            </button>}
          {comic?.status !== 'generating' && (imageProgress.generated > 0 || comic?.pages?.some(page => page.panels?.length)) &&
            <button type="button" class="btn primary comic-start" disabled={working} onClick={() => start({ action:'reimages' })}>
              {ui.comicRegenerateImages}
            </button>}
        </div>}
      {!loading && comic && comic.status !== 'generating' && <div class="comic-actions">
        {imageProgress.generated > 0 && <button type="button" class="btn ghost" disabled={working} onClick={removeGeneratedImages}>
          {lang === 'en' ? 'Delete generated images' : t.deleteImages}
        </button>}
      </div>}
      {info && <section class="comic-generation-info" aria-label={ui.comicGenerationInfoTitle}>
        {info.text && <p class="comic-credit"><strong>{ui.comicInfoText}:</strong>{' '}
          {[info.text.model, info.text.provider].filter(Boolean).join(' · ')}
          {info.text.usage && <><br /><small>{ui.comicInfoTokens(info.text.usage.input,
            ui.comicInfoCache(info.text.usage.cachedInput ?? 0), info.text.usage.output)}</small></>}
          {info.text.apiCostUsd !== undefined && <><br /><small>{ui.comicInfoApiCost(
            info.text.apiCostUsd.toLocaleString(lang, { maximumFractionDigits:10 }))}</small></>}
          {info.text.billing && (info.text.apiCostUsd === undefined || info.text.billing === 'subscription' ||
            comic.textProvider === 'deepseek') && <><br />{billingLabel(info.text.billing, 'text')}</>}
        </p>}
        {info.image && <p class="comic-credit"><strong>{ui.comicInfoImages}:</strong>{' '}
          {[info.image.model, info.image.provider].filter(Boolean).join(' · ')}
          {info.image.pollenCost ? <><br />{ui.comicInfoImagesCost(info.image.pollenCost.count,
            info.image.pollenCost.unit, info.image.pollenCost.total)}</>
            : info.image.billing && <><br />{billingLabel(info.image.billing, 'image')}</>}
        </p>}
        {info.durationMs !== null && <p class="comic-credit comic-progress-time"><strong>{ui.comicInfoTime}:</strong> {formatComicDuration(info.durationMs)}</p>}
        {info.missing && <p class="comic-credit">{ui.comicInfoMissing}</p>}
      </section>}
      {pageData && <section class={`comic-page comic-style--${comic?.styleId || DEFAULT_COMIC_STYLE}`} aria-label={t.page(pageIndex + 1, pageTotal)}>
        <div class="comic-panels">
          {pageData.panels.map((panel, i) => {
            const panelIndex = comic.pages.slice(0, pageIndex).reduce((sum, item) => sum + item.panels.length, 0) + i;
            const panelPercent = getComicPanelProgress(comic, panelIndex, now, imageEstimateMs);
            return <article class="comic-panel" key={`${pageIndex}-${i}`}>
            {panel.artwork && <img src={panel.artwork} alt={panel.alt} loading="lazy" />}
            {!panel.artwork && comic.status === 'generating' && <div class="comic-panel-progress" role="status">
              <progress max="100" value={panelPercent} aria-label={lang === 'en'
                ? `Illustration ${panelIndex + 1}: ${panelPercent}%`
                : `Ilustrația ${panelIndex + 1}: ${panelPercent}%`} />
              <span>{panelPercent}%</span>
            </div>}
            <div class="comic-copy">
              {panel.caption && <p>{panel.caption}</p>}
              {panel.dialogue.map((line, j) => <p class="comic-dialogue" key={j}>{line}</p>)}
            </div>
          </article>;
          })}
        </div>
        <nav class="comic-nav" aria-label={t.title}>
          <button type="button" class="btn ghost" disabled={pageIndex === 0}
            aria-label={t.prev} onClick={() => setPage(pageIndex - 1)}>←</button>
          <span aria-live="polite">{t.page(pageIndex + 1, pageTotal)}</span>
          <button type="button" class="btn ghost" disabled={pageIndex >= pageTotal - 1}
            aria-label={t.next} onClick={() => setPage(pageIndex + 1)}>→</button>
        </nav>
      </section>}
    </dialog>
  );
}

// The story card shows the picture the story's own page shows when its title is opened: its real
// cover, taken with the same helper that page uses. When that page draws its cover in code, a real
// cover of another recording of the same story is used instead. Only when the story has no real
// cover at all does the card show the existing illustration the comic viewer opens with (the first
// artwork of the saved comic in the initially selected style); nothing is drawn or generated.
function savedStoryThumbnail(story, saved = [], initialStyle = DEFAULT_COMIC_STYLE, ratings = {}) {
  const pageCover = storyPageCover(story, ratings);
  if (pageCover) return pageCover;
  const catalogCover = [...(versionsByStory.get(story.id) || [])]
    .sort(byRecommended(ratings)).map((v) => cover(v, 240)).find(Boolean);
  if (catalogCover) return catalogCover;
  const withArt = saved.filter(item => item?.thumbnail);
  return (withArt.find(item => item.styleId === initialStyle) || withArt[0])?.thumbnail || null;
}

export function SavedComics({ showEmpty = false }) {
  const [ui] = useT();
  const { ratings } = useStore();
  const [items, setItems] = useState([]);
  const [initialStyle, setInitialStyle] = useState(DEFAULT_COMIC_STYLE);
  const [status, setStatus] = useState('loading');
  const [selected, setSelected] = useState(null);
  const [sort, setSort] = useState(DEFAULT_COMIC_SORT);
  useEffect(() => {
    let active = true;
    Promise.all([
      fetch('/api/comics').then(r => {
        if (!r.ok || !/json/i.test(r.headers.get('content-type') || '')) throw new Error('unavailable');
        return r.json();
      }),
      fetch('/api/app-settings').then(r => r.ok ? r.json() : {}).catch(() => ({})),
    ]).then(([body, settings]) => {
      if (!Array.isArray(body?.comics)) throw new Error('unavailable');
      if (!active) return;
      setItems(body.comics);
      setInitialStyle(initialComicStyleId(enabledComicStyles(settings)));
      setStatus('ready');
    }).catch(() => { if (active) setStatus('error'); });
    return () => { active = false; };
  }, []);
  const available = [...new Set(items.map(item => item.storyId))]
    .map(id => storyById.get(id)).filter(story => story && storyFits(story));
  const savedByStory = new Map();
  for (const item of items) {
    if (!savedByStory.has(item.storyId)) savedByStory.set(item.storyId, []);
    savedByStory.get(item.storyId).push(item);
  }
  const replayByStory = new Map();
  for (const item of [...items].sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0))) {
    if (item.sourceVersionId && !replayByStory.has(item.storyId))
      replayByStory.set(item.storyId, item.sourceVersionId);
  }
  const shownStories = sortSavedComicStories(available, sort, {
    savedByStory,
    minutesOf: (storyId) => {
      const version = versionById.get(replayByStory.get(storyId)) || bestVersion(storyId, ratings);
      return Math.round((version?.duration || 0) / 60);
    },
  });
  if (!available.length) return showEmpty ? <p role="status">{status === 'loading' ? 'Se încarcă…'
    : status === 'error' ? 'Nu am putut încărca benzile desenate. Verifică legătura cu serverul Povesteca.'
      : 'Nu ai încă benzi desenate salvate.'}</p> : null;
  return <>
    <section class="shelf-section" aria-labelledby="saved-comics-heading">
      <div class="shelf-head"><h2 id="saved-comics-heading">Povești în imagini salvate {available.length}</h2>
        <Pick label={ui.sortBy} value={sort} items={Object.entries(ui.comicSorts)} onPick={setSort} /></div>
      <ul class="comic-saved-list">{shownStories.map(story => {
        const thumb = savedStoryThumbnail(story, savedByStory.get(story.id), initialStyle, ratings);
        return <li key={story.id}>
          {thumb
            ? <div class="comic-saved-thumb"><Cover src={thumb} title={story.title} seed={replayByStory.get(story.id)} /></div>
            : <div class="comic-saved-thumb" aria-hidden="true"><div class="cover" data-initial={story.title[0]} /></div>}
          <button type="button" class="btn ghost" disabled={!replayByStory.has(story.id)}
            aria-label={`${story.title}: ${ui.comicReplayAudio}`}
            onClick={() => play(replayByStory.get(story.id), 'start')}>{story.title}</button>
          <button type="button" class="btn ghost comic-saved-view"
            aria-label={`${story.title}: ${ui.comicViewSaved}`}
            onClick={() => setSelected(story)}>{ui.comicViewShort}</button>
        </li>;
      })}</ul>
    </section>
    {selected && <Comic story={selected} onClose={() => setSelected(null)} />}
  </>;
}

export function ComicLibrary() {
  useEffect(() => { document.title = 'Benzi desenate · Povesteca'; }, []);
  return <main id="main" tabindex="-1" class="wrap page">
    <header class="page-head">
      <h1>Benzi desenate</h1>
      <p class="muted">Alege orice poveste din catalog și apasă „Benzi desenate” pe pagina ei. Benzile pregătite apar aici și pe celelalte dispozitive conectate la server. Dacă rezumatul nu este suficient, nu se poate crea o bandă fidelă.</p>
    </header>
    <SavedComics showEmpty />
    <p><a class="btn primary" href="/explorare">Alege o poveste</a></p>
  </main>;
}
