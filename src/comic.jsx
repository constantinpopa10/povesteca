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
  const [comic, setComic] = useState(null);
  const [selectedStyleId, setSelectedStyleId] = useState(DEFAULT_COMIC_STYLE);
  const [selectedToneId, setSelectedToneId] = useState(DEFAULT_COMIC_TONE);
  const [defaultToneId, setDefaultToneId] = useState(DEFAULT_COMIC_TONE);
  const [availableStyles, setAvailableStyles] = useState(COMIC_STYLES);
  const [availableTones, setAvailableTones] = useState(COMIC_TONES);
  const [storyFreedom, setStoryFreedom] = useState(DEFAULT_COMIC_STORY_FREEDOM);
  const [pageCountText, setPageCountText] = useState(String(DEFAULT_COMIC_PAGES));
  const [pageCountTouched, setPageCountTouched] = useState(false);
  const [maxPages, setMaxPages] = useState(DEFAULT_COMIC_MAX_PAGES);
  const [availableStoryFreedoms, setAvailableStoryFreedoms] = useState(COMIC_STORY_FREEDOM_LEVELS);
  const [generatedStyleIds, setGeneratedStyleIds] = useState([]);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [preparingPhase, setPreparingPhase] = useState('starting');
  const [error, setError] = useState('');
  const [logsOpen, setLogsOpen] = useState(false);
  const [dismissedToneNotice, setDismissedToneNotice] = useState(null);
  const [now, setNow] = useState(() => Date.now());
  const previousImageStep = useRef(null);
  const [requestStartedAt, setRequestStartedAt] = useState(0);
  const [page, setPage] = useState(0);
  const sourceVersion = version || versionById.get(comic?.sourceVersionId) || null;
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
        setAvailableStyles(styles);
        setAvailableTones(tones);
        setAvailableStoryFreedoms(freedoms);
        setMaxPages(settingsMaxPages);
        setPageCountText(String(settingsPages));
        setPageCountTouched(false);
        setStoryFreedom(freedoms.some(level => level.id === settings.comicStoryFreedom)
          ? settings.comicStoryFreedom : freedoms[0]?.id || DEFAULT_COMIC_STORY_FREEDOM);
        setGeneratedStyleIds(Object.entries(body.comics || {})
          .filter(([, savedComic]) => savedComic?.pages?.length).map(([styleId]) => styleId));
        setSelectedStyleId(initialStyle);
        setComic(initialComic);
        setDefaultToneId(configuredDefaultTone);
        setSelectedToneId(configuredDefaultTone);
        setLoading(false);
        setError(messageFor(initialComic?.error, initialComic?.diagnostic));
      } catch { if (active) { setLoading(false); setError(t.error); } }
    };
    load();
    return () => { active = false; dialog?.close(); };
  }, [story.id]);

  async function start({ action, styleId = selectedStyleId, toneId = selectedToneId } = {}) {
    setError('');
    const reimages = action === 'reimages';
    const pages = parseComicCount(pageCountText);
    if (!reimages && (pages === null || !isComicPages(pages, maxPages))) {
      setPageCountTouched(true);
      return;
    }
    setWorking(true);
    setRequestStartedAt(Date.now());
    setPreparingPhase('starting');
    let transcript = reimages || storyFreedom === 'unrelated' ? '' : getTranscript(sourceVersion?.id)?.text || '';
    if (!reimages && storyFreedom !== 'unrelated'
        && (action === 'regenerate' || comic?.styleId !== styleId || comicToneId !== toneId || !comic?.pages?.length)) {
      if (!sourceVersion) {
        setError(t.sourceUnavailable); setWorking(false); setPreparingPhase('starting'); return;
      }
      if (!transcript) {
        setPreparingPhase('transcribing');
        const result = await transcribeVersion(sourceVersion.id);
        transcript = result.transcript;
        if (!transcript) {
          setError(transcriptionMessage(result.error));
          setWorking(false);
          setPreparingPhase('starting');
          return;
        }
      }
    }
    setPreparingPhase('starting');
    try {
      const r = await fetch('/api/comics', {
        method:'POST', headers:{ 'content-type':'application/json' },
        body:JSON.stringify({
          storyId:story.id, versionId:sourceVersion?.id,
          styleId, toneId, storyFreedom,
          ...(reimages ? {} : { transcript, pages }),
          ...(action ? { action } : {}),
        }),
      });
      const body = await r.json().catch(() => ({}));
      if (!r.ok && r.status !== 202) {
        if (body.error === 'comic_generating') {
          const refreshed = await fetch(`/api/comics?story=${encodeURIComponent(story.id)}&style=${encodeURIComponent(styleId)}`);
          const refreshedBody = await refreshed.json().catch(() => ({}));
          if (refreshed.ok && refreshedBody.comic?.status === 'generating') {
            setComic(refreshedBody.comic);
            return;
          }
          setError(ui.comicAlreadyGenerating);
          return;
        }
        setError(body.error === 'insufficient_context' ? t.unavailable
            : body.error === 'transcription_required' ? t.sourceUnavailable
            : body.error === 'no_text_to_reuse' ? ui.comicNoTextToReuse
            : messageFor(body.error, body.diagnostic) || t.error);
        return;
      }
      setComic(body.comic || { status:'generating', pages:[] });
    } catch {
      setError(ui.comicNetworkError || t.error);
    } finally { setWorking(false); setPreparingPhase('starting'); }
  }

  async function selectStyle(styleId) {
    setSelectedStyleId(styleId);
    setSelectedToneId(defaultToneId);
    setPage(0);
    setError('');
    setLoading(true);
    try {
      const response = await fetch(`/api/comics?story=${encodeURIComponent(story.id)}&style=${encodeURIComponent(styleId)}`);
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error('request');
      setComic(body.comic || null);
      if (body.comic?.pages?.length)
        setGeneratedStyleIds(current => current.includes(styleId) ? current : [...current, styleId]);
      setLoading(false);
      setError(messageFor(body.comic?.error, body.comic?.diagnostic));
    } catch {
      setLoading(false);
      setError(t.error);
    }
  }

  async function cancelGeneration() {
    if (cancelling || comic?.status !== 'generating') return;
    setCancelling(true);
    try {
      const response = await fetch('/api/comics', {
        method:'POST', headers:{ 'content-type':'application/json' },
        body:JSON.stringify({
          storyId:story.id, versionId:sourceVersion?.id, styleId:selectedStyleId, action:'cancel',
        }),
      });
      const body = await response.json().catch(() => ({}));
      if (response.status === 409) {
        const latest = await fetch(`/api/comics?story=${encodeURIComponent(story.id)}&style=${encodeURIComponent(selectedStyleId)}`);
        const latestBody = await latest.json().catch(() => ({}));
        if (latest.ok) setComic(latestBody.comic || null);
        return;
      }
      if (!response.ok) throw new Error('cancel');
      if (body.comic) setComic(body.comic);
    } catch { setError(ui.comicCancelError); }
    finally { setCancelling(false); }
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
    setWorking(true);
    setError('');
    try {
      const response = await fetch('/api/comics', {
        method:'POST', headers:{ 'content-type':'application/json' },
        body:JSON.stringify({ storyId:story.id, versionId:sourceVersion?.id, styleId:selectedStyleId, action:'delete-images' }),
      });
      const body = await response.json().catch(() => ({}));
      if (!response.ok || !body.comic) throw new Error('delete-images');
      setComic(body.comic);
      setPage(0);
      void loadGeneratedComicStories();
    } catch { setError(lang === 'en' ? 'Could not delete the images. Try again.' : t.deleteImagesError); }
    finally { setWorking(false); }
  }

  function transcriptionMessage(code) {
    if (code === 'transcription_source_unavailable') return t.sourceUnavailable;
    if (code === 'transcription_audio_too_large') return t.audioTooLarge;
    if (code === 'transcription_audio_too_long') return t.audioTooLong;
    if (code === 'transcription_not_configured') return t.transcriptionNotConfigured;
    if (code === 'transcription_rate_limit') return ui.quizTranscriptionRateLimit;
    return t.transcriptionUnavailable;
  }

  useEffect(() => {
    if (comic?.status !== 'generating') return;
    let active = true, timer;
    const poll = async () => {
      try {
        const r = await fetch(`/api/comics?story=${encodeURIComponent(story.id)}&style=${encodeURIComponent(selectedStyleId)}`);
        const body = await r.json();
        if (!active) return;
        setComic(body.comic || null);
        setError('');
        if (body.comic?.pages?.length)
          setGeneratedStyleIds(current => current.includes(selectedStyleId) ? current : [...current, selectedStyleId]);
        if (body.comic?.status === 'generating') timer = setTimeout(poll, 1200);
        else {
          if (body.comic?.error) {
            setError(messageFor(body.comic.error, body.comic.diagnostic));
          }
          void loadGeneratedComicStories();
        }
      } catch { if (active) timer = setTimeout(poll, 2000); }
    };
    timer = setTimeout(poll, 800);
    return () => { active = false; clearTimeout(timer); };
  }, [comic?.status, story.id, selectedStyleId]);

  useEffect(() => {
    if (comic?.status !== 'generating' || comic.phase !== 'illustrating'
        || !Number.isInteger(comic.currentImage) || !comic.stepStartedAt) {
      if (comic?.status !== 'generating') previousImageStep.current = null;
      return;
    }
    const key = `${comic.imageProvider}:${comic.imageModel}:${comic.currentImage}:${comic.stepStartedAt}`;
    const previous = previousImageStep.current;
    if (previous && previous.key !== key && previous.provider === comic.imageProvider
        && previous.model === comic.imageModel) {
      rememberComicImageDuration(previous.provider, previous.model, Number(comic.stepStartedAt) - previous.startedAt);
    }
    previousImageStep.current = {
      key, provider:comic.imageProvider, model:comic.imageModel,
      startedAt:Number(comic.stepStartedAt),
    };
  }, [comic?.status, comic?.phase, comic?.currentImage, comic?.stepStartedAt, comic?.imageProvider, comic?.imageModel]);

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
        <p class="comic-progress-detail">{waitingText}</p>
        {elapsedText && <p class="comic-progress-detail comic-progress-time" aria-live="off">{elapsedText}</p>}
        <button type="button" class="btn ghost comic-cancel" disabled={cancelling} onClick={cancelGeneration}>
          {cancelling ? ui.comicCancelling : ui.comicCancel}
        </button>
      </section>}
      {error && <p role="alert">{error}</p>}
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
      {!loading && comic?.status !== 'generating' &&
        <div class="comic-style-select">
          <label for="comic-style-choice"><strong>{ui.comicStyleLabel}</strong></label>
          <div class="comic-style-picker">
            <select id="comic-style-choice" value={selectedStyleId} disabled={working}
              onChange={event => selectStyle(event.currentTarget.value)}>
              {orderedAvailableStyles.map(style =>
                <option value={style.id} key={style.id}>
                  {generatedStyleIds.includes(style.id) ? '✓ ' : ''}{likedStyles.has(style.id) ? '★ ' : ''}{lang === 'en' ? style.en : style.ro}
                </option>)}
            </select>
            <button type="button" class="btn ghost comic-style-like" disabled={working || comic?.status !== 'complete'}
              aria-pressed={selectedStyleLiked} onClick={toggleSelectedStyleLike}>
              {selectedStyleLiked ? `★ ${ui.comicStyleLiked}` : `☆ ${ui.comicStyleLike}`}
            </button>
          </div>
          {generatedStyleIds.includes(selectedStyleId) && <small>{ui.comicGeneratedMarker}</small>}
          <small>{selectedStyle?.[lang === 'en' ? 'descriptionEn' : 'descriptionRo']}</small>
          {selectedStyle && <figure class="comic-style-sample" key={selectedStyle.id}>
            <img src={comicStyleSampleSrc(selectedStyle.id)} width="1024" height="1024"
              alt={`${lang === 'en' ? 'Style sample' : 'Exemplu de stil'}: ${lang === 'en' ? selectedStyle.en : selectedStyle.ro}`}
              loading="lazy" decoding="async" />
            <figcaption>{selectedStyle.id === 'real-world' ? ui.comicStyleGeneratedSampleCaption
              : ['minecraft', 'super-mario'].includes(selectedStyle.id)
                ? ui.comicStyleEditedSampleCaption : ui.comicStyleSampleCaption}</figcaption>
          </figure>}
          <label for="comic-tone-choice"><strong>{ui.comicToneLabel}</strong></label>
          <div class="comic-style-picker comic-tone-picker">
            <select id="comic-tone-choice" value={selectedToneId} disabled={working}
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
