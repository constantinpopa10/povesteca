import { useEffect, useRef, useState } from 'preact/hooks';
import { versionById } from './data.js';
import { fmtTime } from './i18n.js';
import { getTranscript, transcribeVersion, usesYouTubeCaptions } from './transcription.js';
import { loadGeneratedVideoStories, useT } from './store.js';
import { DEFAULT_VIDEO_STYLE, VIDEO_STYLES, getVideoStyle } from './video-styles.js';
import { formatVideoCost } from './video-models.js';
import { videoErrorMessage } from './video-errors.js';

const videoUrl = (storyId, styleId) => `/api/videos?story=${encodeURIComponent(storyId)}${styleId ? `&style=${encodeURIComponent(styleId)}` : ''}`;
const secondsBetween = (from, to) => Math.max(0, Math.floor((to - from) / 1000));

// One story's video: the style picker, the cost estimate and its confirmation, the progress of a
// generation with the time spent in every stage, and the saved clips with the text of each scene
// under them.
export function StoryVideo({ story, version, onClose }) {
  const [ui, lang] = useT();
  const ref = useRef();
  const confirmRef = useRef();
  const clipRefs = useRef([]);
  const [video, setVideo] = useState(null);
  const [savedStyles, setSavedStyles] = useState([]);
  const [selectedStyleId, setSelectedStyleId] = useState(DEFAULT_VIDEO_STYLE);
  const [estimate, setEstimate] = useState(null);
  const [estimateFailed, setEstimateFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [switching, setSwitching] = useState(false);
  const [working, setWorking] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [confirming, setConfirming] = useState(null);
  const [preparingPhase, setPreparingPhase] = useState('starting');
  const [error, setError] = useState('');
  const [playingAll, setPlayingAll] = useState(false);
  // The elapsed times tick every second, and the server's timestamps are read with the server's
  // clock, so a device whose clock is off still shows the right durations.
  const [now, setNow] = useState(() => Date.now());
  const [clockOffset, setClockOffset] = useState(0);
  const [runStartedAt, setRunStartedAt] = useState(null);
  const [transcribeStartedAt, setTranscribeStartedAt] = useState(null);
  const sourceVersion = version || versionById.get(video?.sourceVersionId) || null;
  const selectedStyle = getVideoStyle(selectedStyleId);
  const clips = video?.clips || [];
  const readyClips = clips.filter(clip => clip.url).length;
  const generating = video?.status === 'generating';
  const scriptPhase = generating && video.phase !== 'clips';
  const preparing = working && !generating;
  const cost = estimate ? formatVideoCost(estimate.estimatedUsd, lang) : '';
  const timing = video?.timing || null;
  const serverNow = now + clockOffset;
  // what was spent before the server started the job, measured from this dialog's own run
  const preparationMs = timing && runStartedAt ? Math.max(0, timing.startedAt - clockOffset - runStartedAt) : 0;
  const preparationSeconds = Math.round(preparationMs / 1000);
  const stageName = preparing
    ? (preparingPhase === 'transcribing' ? ui.videoStageTranscribing : ui.videoStagePreparing)
    : scriptPhase ? ui.videoStageScript : ui.videoStageClips;
  const doingText = preparing
    ? (preparingPhase === 'transcribing' ? ui.videoDoingTranscribing : ui.videoDoingPreparing)
    : scriptPhase ? ui.videoDoingScript
      : video?.currentClip ? ui.videoDoingClips(video.currentClip, clips.length) : ui.videoDoingClipsSoon;
  const waitingText = preparing
    ? (preparingPhase === 'transcribing' ? ui.videoWaitingTranscribing : ui.videoWaitingPreparing)
    : scriptPhase
      ? (video.attempt && video.totalAttempts ? ui.videoWaitingScriptAttempt(video.attempt, video.totalAttempts) : ui.videoWaitingScript)
      : video?.modelName ? ui.videoWaitingClipModel(video.modelName) : ui.videoWaitingClip;
  const stageSeconds = preparing
    ? secondsBetween(preparingPhase === 'transcribing' && transcribeStartedAt ? transcribeStartedAt : runStartedAt || now, now)
    : timing
      ? secondsBetween(scriptPhase ? timing.scriptStartedAt || timing.startedAt : timing.clipsStartedAt || timing.startedAt, serverNow)
      : null;
  const totalSeconds = preparing
    ? secondsBetween(runStartedAt || now, now)
    : timing ? secondsBetween(timing.startedAt, serverNow) + preparationSeconds : null;
  const progressMax = preparing ? 1 : scriptPhase ? Math.max(1, video.totalAttempts || 1) : Math.max(1, clips.length);
  const progressValue = preparing ? undefined : scriptPhase ? Math.max(0, (video.attempt || 1) - 1) : readyClips;
  // what the last finished run took, stage by stage
  const timingParts = [];
  if (timing?.finishedAt && !generating) {
    if (preparationSeconds > 0) timingParts.push(`${ui.videoTimingPreparation}: ${fmtTime(preparationSeconds)}`);
    if (timing.scriptStartedAt)
      timingParts.push(`${ui.videoTimingScript}: ${fmtTime(secondsBetween(timing.scriptStartedAt, timing.scriptFinishedAt || timing.finishedAt))}`);
    if (timing.clipsStartedAt)
      timingParts.push(`${ui.videoTimingClips}: ${fmtTime(secondsBetween(timing.clipsStartedAt, timing.finishedAt))}`);
    timingParts.push(`${ui.videoTimingTotal}: ${fmtTime(secondsBetween(timing.startedAt, timing.finishedAt) + preparationSeconds)}`);
  }

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    let active = true;
    const load = async () => {
      try {
        const [saved, estimateResponse] = await Promise.all([
          fetch(videoUrl(story.id)),
          fetch('/api/videos/estimate'),
        ]);
        const body = await saved.json().catch(() => ({}));
        const planned = estimateResponse.ok ? await estimateResponse.json().catch(() => null) : null;
        if (!active) return;
        if (!saved.ok) throw new Error('request');
        applyServerTime(body);
        const variants = body.videos || {};
        const initial = variants[DEFAULT_VIDEO_STYLE] || body.video || null;
        setSavedStyles(Object.entries(variants)
          .filter(([, item]) => item?.status === 'complete').map(([styleId]) => styleId));
        setVideo(initial);
        setSelectedStyleId(initial?.styleId || DEFAULT_VIDEO_STYLE);
        if (planned) setEstimate(planned); else setEstimateFailed(true);
        setLoading(false);
        setError(messageFor(initial?.error, initial?.diagnostic));
      } catch { if (active) { setLoading(false); setError(ui.videoError); } }
    };
    load();
    return () => { active = false; dialog?.close(); };
  }, [story.id]);

  useEffect(() => {
    if (!generating) return;
    let active = true, timer;
    const poll = async () => {
      try {
        const response = await fetch(videoUrl(story.id, selectedStyleId));
        const body = await response.json();
        if (!active) return;
        applyServerTime(body);
        setVideo(body.video || null);
        if (body.video?.status === 'generating') { timer = setTimeout(poll, 1500); return; }
        if (body.video?.error) setError(messageFor(body.video.error, body.video.diagnostic));
        if (body.video?.status === 'complete')
          setSavedStyles(current => current.includes(selectedStyleId) ? current : [...current, selectedStyleId]);
        void loadGeneratedVideoStories();
      } catch { if (active) timer = setTimeout(poll, 2500); }
    };
    timer = setTimeout(poll, 1000);
    return () => { active = false; clearTimeout(timer); };
  }, [generating, story.id, selectedStyleId]);

  // on a small screen the confirmation opens below the fold of the dialog: bring its buttons into view
  useEffect(() => { if (confirming) confirmRef.current?.scrollIntoView({ block:'nearest' }); }, [confirming]);

  useEffect(() => {
    if (!working && !generating) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [working, generating]);

  function applyServerTime(body) {
    if (Number.isFinite(body?.serverTime)) setClockOffset(body.serverTime - Date.now());
  }

  async function post(body) {
    const response = await fetch('/api/videos', {
      method:'POST', headers:{ 'content-type':'application/json' }, body:JSON.stringify(body),
    });
    const payload = await response.json().catch(() => ({}));
    applyServerTime(payload);
    return { response, payload };
  }

  async function refresh() {
    try {
      const response = await fetch(videoUrl(story.id, selectedStyleId));
      const body = await response.json().catch(() => ({}));
      if (response.ok) { applyServerTime(body); setVideo(body.video || null); }
    } catch {}
  }

  async function selectStyle(styleId) {
    stopAll();
    setSelectedStyleId(styleId);
    setConfirming(null);
    setError('');
    setVideo(null);
    setSwitching(true);
    try {
      const response = await fetch(videoUrl(story.id, styleId));
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error('request');
      applyServerTime(body);
      setVideo(body.video || null);
      setSwitching(false);
      setError(messageFor(body.video?.error, body.video?.diagnostic));
    } catch {
      setSwitching(false);
      setError(ui.videoError);
    }
  }

  async function start(regenerate) {
    if (working) return;
    setConfirming(null);
    if (!sourceVersion) { setError(ui.videoSourceUnavailable); return; }
    setError('');
    setWorking(true);
    setPreparingPhase('starting');
    setRunStartedAt(Date.now());
    setTranscribeStartedAt(null);
    const base = {
      storyId:story.id, versionId:sourceVersion.id, styleId:selectedStyleId, confirmed:true,
      ...(regenerate ? { action:'regenerate' } : {}),
    };
    try {
      const cached = getTranscript(sourceVersion.id)?.text;
      let { response, payload } = await post(cached ? { ...base, transcript:cached } : base);
      // The server asks for the transcript only when it has to write the scenes; a generation
      // that resumes with its script already saved goes on without one.
      if (response.status === 422 && payload.error === 'transcription_required') {
        setPreparingPhase('transcribing');
        setTranscribeStartedAt(Date.now());
        const result = await transcribeVersion(sourceVersion.id);
        if (!result.transcript) { setError(transcriptionMessage(result.error)); return; }
        ({ response, payload } = await post({ ...base, transcript:result.transcript }));
      }
      if (!response.ok && response.status !== 202) {
        setError(messageFor(payload.error, payload.diagnostic) || ui.videoError);
        return;
      }
      setVideo(payload.video || { status:'generating', clips:[] });
    } catch { setError(ui.videoError); }
    finally { setWorking(false); setPreparingPhase('starting'); }
  }

  async function cancelGeneration() {
    if (cancelling || !generating) return;
    setCancelling(true);
    try {
      const { response, payload } = await post({
        storyId:story.id, versionId:sourceVersion?.id, styleId:selectedStyleId, action:'cancel',
      });
      if (response.status === 409) { await refresh(); return; }
      if (!response.ok) throw new Error('cancel');
      if (payload.video) setVideo(payload.video);
      // the progress just disappears when a generation stops, so say what happened and what was kept
      setError(messageFor(payload.video?.error, payload.video?.diagnostic));
    } catch { setError(ui.videoCancelError); }
    finally { setCancelling(false); }
  }

  async function removeVideo() {
    if (working || generating || !video) return;
    if (!window.confirm(ui.videoConfirmDelete)) return;
    setWorking(true);
    setError('');
    try {
      const { response } = await post({
        storyId:story.id, versionId:sourceVersion?.id, styleId:selectedStyleId, action:'delete',
      });
      if (!response.ok) throw new Error('delete');
      setVideo(null);
      setSavedStyles(current => current.filter(styleId => styleId !== selectedStyleId));
      void loadGeneratedVideoStories();
    } catch { setError(ui.videoDeleteError); }
    finally { setWorking(false); }
  }

  // Plays the clips one after another, in the order of the story.
  function playAll() {
    setPlayingAll(true);
    clipRefs.current[0]?.play?.().catch?.(() => setPlayingAll(false));
  }
  function stopAll() {
    setPlayingAll(false);
    for (const element of clipRefs.current) element?.pause?.();
  }
  function onClipEnded(index) {
    if (!playingAll) return;
    const next = clipRefs.current[index + 1];
    if (!next) { setPlayingAll(false); return; }
    next.scrollIntoView?.({ block:'nearest' });
    next.play?.().catch?.(() => setPlayingAll(false));
  }

  function transcriptionMessage(code) {
    if (code === 'transcription_source_unavailable')
      return youtubeCaptions ? ui.videoSourceUnavailableYoutube : ui.videoSourceUnavailable;
    if (code === 'transcription_audio_too_large') return ui.videoAudioTooLarge;
    if (code === 'transcription_audio_too_long') return ui.videoAudioTooLong;
    if (code === 'transcription_not_configured') return ui.videoTranscriptionNotConfigured;
    if (code === 'transcription_rate_limit') return ui.quizTranscriptionRateLimit;
    return ui.videoTranscriptionUnavailable;
  }

  function messageFor(code, diagnostic = {}) {
    const providerMessage = videoErrorMessage(code, lang, diagnostic || {}, ui);
    if (providerMessage) return providerMessage;
    if (code === 'insufficient_context') return ui.videoUnavailable;
    if (code === 'invalid_response') return ui.videoInvalidResponse;
    if (code === 'video_not_configured') return ui.videoNotConfigured;
    if (code === 'video_model_unavailable') return ui.videoModelUnavailable;
    if (code === 'comfyui_unavailable' || code === 'comfyui_error' || code === 'comfyui_timeout')
      return ui.videoLocalUnavailable(ui.videoLocalReasons.comfyui_unavailable);
    if (code === 'video_settings_changed') return ui.videoSettingsChanged;
    if (code?.startsWith('soundtrack_')) return ui.videoSoundtrackError;
    if (code === 'video_too_large') return ui.videoTooLarge;
    if (code === 'invalid_video') return ui.videoInvalidVideo;
    if (code === 'video_storage_unavailable' || code === 'transcript_storage_unavailable')
      return ui.videoStorageUnavailable;
    if (code === 'cancelled') return ui.videoCancelled;
    if (code === 'interrupted') return ui.videoInterrupted;
    if (code === 'transcription_required') return ui.videoTranscriptionUnavailable;
    return code ? ui.videoError : '';
  }

  const youtubeCaptions = usesYouTubeCaptions(sourceVersion);
  return (
    <dialog ref={ref} class="video-dialog" aria-labelledby="video-title"
      onCancel={event => { event.preventDefault(); onClose(); }}>
      <header class="comic-head">
        <div><h2 id="video-title">{ui.videoTitle}</h2><p>{story.title}</p></div>
        <button type="button" class="btn ghost" onClick={onClose}>{ui.videoClose}</button>
      </header>
      <p class="comic-note">{youtubeCaptions ? ui.videoIntroYoutube : ui.videoIntro}</p>
      {loading && <p role="status">{ui.videoLoading}</p>}
      {!loading && <div class="comic-style-select">
        <label for="video-style-choice"><strong>{ui.videoStyleLabel}</strong></label>
        <div class="comic-style-picker">
          <select id="video-style-choice" value={selectedStyleId} disabled={working || generating || switching}
            onChange={event => selectStyle(event.currentTarget.value)}>
            {VIDEO_STYLES.map(style => <option value={style.id} key={style.id}>
              {savedStyles.includes(style.id) ? '✓ ' : ''}{lang === 'en' ? style.en : style.ro}
            </option>)}
          </select>
        </div>
        {savedStyles.includes(selectedStyleId) && <small>{ui.videoGeneratedMarker}</small>}
        <small>{lang === 'en' ? selectedStyle.descriptionEn : selectedStyle.descriptionRo}</small>
        {estimate
          ? <section class="video-estimate" aria-labelledby="video-estimate-title">
              <strong id="video-estimate-title">{ui.videoEstimateTitle}</strong>
              <p>{ui.videoEstimateLine(estimate.modelName, estimate.clips, estimate.clipSeconds)}</p>
              <p>{ui.videoEstimateTotal(estimate.totalSeconds)} · {estimate.sound === 'separate'
                ? estimate.silent ? ui.videoLocalSilent
                  : Number.isFinite(estimate.estimatedUsd) ? ui.videoLocalKnownCost(cost) : ui.videoLocalCost
                : ui.videoEstimateCost(cost)}</p>
              {!estimate.exact && <p><small>{ui.videoEstimateAdjusted(estimate.requestedSeconds, estimate.totalSeconds)}</small></p>}
              <small>{estimate.sound === 'separate' ? ui.adminLocalVideoNote : ui.videoEstimateNote(estimate.resolution)}{estimate.sound === 'native' ? ` ${ui.videoEstimateNativeSound}` : ''}</small>
              {!estimate.configured && <p role="alert">{estimate.sound === 'separate'
                ? ui.videoLocalUnavailable(ui.videoLocalReasons[estimate.unavailableReason] || estimate.unavailableReason || 'ComfyUI')
                : ui.videoNotConfigured}</p>}
            </section>
          : estimateFailed && <p role="alert">{ui.videoEstimateUnavailable}</p>}
        {switching && <p role="status">{ui.videoLoading}</p>}
        {!generating && <button type="button" class="btn primary video-start"
          disabled={working || switching || !estimate || !estimate.configured}
          onClick={() => { if (!confirming) { setError(''); setConfirming(video?.status === 'complete' ? 'regenerate' : 'generate'); } }}>
          {video?.status === 'complete' ? ui.videoRegenerate : video ? ui.videoResume : ui.videoGenerate}
        </button>}
      </div>}
      {confirming && estimate && <section ref={confirmRef} class="video-confirm" role="group" aria-labelledby="video-confirm-title">
        <strong id="video-confirm-title">{ui.videoConfirmTitle}</strong>
        <p>{estimate.sound === 'separate'
          ? estimate.silent
            ? (confirming === 'regenerate' ? ui.videoLocalSilentConfirmRegenerate : ui.videoLocalSilentConfirm)(estimate.clips, estimate.clipSeconds)
            : Number.isFinite(estimate.estimatedUsd)
              ? (confirming === 'regenerate' ? ui.videoLocalKnownConfirmRegenerate : ui.videoLocalKnownConfirm)(estimate.clips, estimate.clipSeconds, cost)
              : (confirming === 'regenerate' ? ui.videoLocalConfirmRegenerate : ui.videoLocalConfirm)(estimate.clips, estimate.clipSeconds)
          : (confirming === 'regenerate' ? ui.videoConfirmRegenerate : ui.videoConfirm)(estimate.clips, estimate.clipSeconds, cost)}</p>
        <div class="video-confirm-actions">
          <button type="button" class="btn primary" disabled={working} onClick={() => start(confirming === 'regenerate')}>{ui.videoConfirmYes}</button>
          <button type="button" class="btn ghost" disabled={working} onClick={() => setConfirming(null)}>{ui.videoConfirmNo}</button>
        </div>
      </section>}
      {(working || generating) && <section class="comic-progress">
        <div role="status" aria-live="polite">
          <p class="video-stage">{ui.videoStageLabel(stageName)}</p>
          <p>{doingText}</p>
          <p>{waitingText}</p>
          {generating && <p class="comic-progress-detail">{ui.videoClipCount(readyClips, clips.length)}</p>}
        </div>
        <progress class="comic-progress-bar" max={progressMax} value={progressValue} aria-label={waitingText} />
        {stageSeconds !== null && <p class="comic-progress-detail video-elapsed">
          {ui.videoElapsedStage(fmtTime(stageSeconds))} · {ui.videoElapsedTotal(fmtTime(totalSeconds))}
        </p>}
        {generating && <button type="button" class="btn ghost comic-cancel" disabled={cancelling} onClick={cancelGeneration}>
          {cancelling ? ui.videoCancelling : ui.videoCancel}
        </button>}
      </section>}
      {error && <p role="alert">{error}</p>}
      {error && video?.diagnostic && <details class="video-details">
        <summary>{ui.videoTechnicalDetails}</summary>
        <pre class="comic-logs">{JSON.stringify({ diagnostic:video.diagnostic, events:video.logs || [] }, null, 2)}</pre>
      </details>}
      {timingParts.length > 0 && <p class="video-timing">
        <strong>{video.status === 'complete' && !video.error ? ui.videoTimingTitle : ui.videoTimingLastAttempt}:</strong>{' '}
        {timingParts.join(' · ')}
      </p>}
      {clips.length > 0 && <section class="video-clips" aria-label={ui.videoClipsLabel}>
        {clips.map((clip, index) => <article class="video-clip" key={clip.index ?? index}>
          {clip.url
            ? <video controls preload="metadata" playsInline src={clip.url}
                ref={element => { clipRefs.current[index] = element; }}
                onEnded={() => onClipEnded(index)} />
            : <p class="video-clip-missing">{ui.videoClipMissing}</p>}
          {clip.text && <p class="video-clip-text">{clip.text}</p>}
          {clip.startedAt && clip.finishedAt && <small class="video-clip-took">
            {ui.videoClipTook(fmtTime(secondsBetween(clip.startedAt, clip.finishedAt)))}
          </small>}
        </article>)}
      </section>}
      {!generating && readyClips > 0 && <div class="video-actions">
        {readyClips > 1 && <button type="button" class="btn ghost" onClick={playingAll ? stopAll : playAll}>
          {playingAll ? ui.videoStopAll : ui.videoPlayAll}
        </button>}
        {video && <button type="button" class="btn ghost" disabled={working} onClick={removeVideo}>{ui.videoDelete}</button>}
      </div>}
    </dialog>
  );
}
