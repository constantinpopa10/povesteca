import { useEffect, useRef, useState } from 'preact/hooks';
import { getTranscript, transcribeVersion, usesYouTubeCaptions } from './transcription.js';
import { useT } from './store.js';

export function Quiz({ version, onClose }) {
  const [, lang] = useT();
  const ref = useRef();
  const [quiz, setQuiz] = useState(null);
  const [lookupDone, setLookupDone] = useState(false);
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  const [answers, setAnswers] = useState({});
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    let active = true;
    fetch(`/api/quiz?versionId=${encodeURIComponent(version.id)}`)
      .then(async response => {
        const body = await response.json().catch(() => ({}));
        if (active && response.ok && body.quiz) setQuiz(body.quiz);
      }).catch(() => {}).finally(() => { if (active) setLookupDone(true); });
    return () => { active = false; dialog?.close(); };
  }, []);

  function messageFor(code) {
    if (code === 'transcription_source_unavailable') return usesYouTubeCaptions(version)
      ? 'Nu am găsit subtitrări românești disponibile pentru acest clip YouTube.'
      : 'Nu am putut accesa audio-ul acestei înregistrări pentru transcriere.';
    if (code === 'transcription_audio_too_large') return 'Fișierul audio este prea mare pentru transcrierea automată.';
    if (code === 'transcription_audio_too_long') return 'Înregistrarea depășește durata maximă acceptată de modelul de transcriere selectat.';
    if (code === 'transcription_not_configured') return 'Transcrierea nu este configurată pe server.';
    if (code === 'transcription_rate_limit' || code === 'rate_limit') return 'Ai cerut prea multe transcrieri. Încearcă mai târziu.';
    if (code === 'transcription_provider_unavailable') return 'Nu am putut transcrie înregistrarea. Încearcă mai târziu.';
    if (code === 'request_timeout') return lang === 'en'
      ? 'The model did not respond within the configured time. Increase the limit in Admin and try again.'
      : 'Modelul nu a răspuns în timpul maxim configurat. Poți mări timpul din Administrare și reîncerca.';
    if (code === 'insufficient_context') return 'Transcrierea nu oferă destule informații pentru întrebări sigure.';
    return 'Nu am putut pregăti întrebările. Încearcă mai târziu.';
  }

  async function prepare() {
    if (working) return;
    setWorking(true); setError('');
    let transcript = getTranscript(version.id)?.text || '';
    if (!transcript) {
      const result = await transcribeVersion(version.id);
      transcript = result.transcript;
      if (!transcript) {
        setError(messageFor(result.error));
        setWorking(false);
        return;
      }
    }
    try {
      const r = await fetch('/api/quiz', {
        method:'POST', headers:{ 'content-type':'application/json' },
        body:JSON.stringify({ versionId:version.id, transcript }),
      });
      const body = await r.json().catch(() => ({}));
      if (!r.ok || !body.quiz) { setError(messageFor(body.error)); return; }
      setQuiz(body.quiz);
    } catch { setError(messageFor('request_failed')); }
    finally { setWorking(false); }
  }

  return (
    <dialog ref={ref} class="quiz-dialog" aria-labelledby="quiz-title" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <div class="quiz-head">
        <div><h2 id="quiz-title">Stăm puțin de vorbă?</h2><p>{version.title}</p></div>
        <button type="button" class="btn ghost" onClick={onClose}>Închide</button>
      </div>
      <p class="quiz-disclaimer">{usesYouTubeCaptions(version)
        ? 'Folosim subtitrările românești disponibile ale clipului YouTube, apoi textul este trimis modelului ales pentru întrebări. Răspunsurile rămân pe dispozitiv.'
        : 'La cerere, înregistrarea este transcrisă cu providerul selectat în Administrare. Textul este apoi trimis modelului ales pentru întrebări. Răspunsurile rămân pe dispozitiv.'}</p>
      {!quiz && !working && lookupDone && <button type="button" class="btn primary" onClick={prepare}>Transcrie și pregătește întrebările</button>}
      {!quiz && !lookupDone && <p role="status">Verificăm dacă întrebările sunt deja pregătite…</p>}
      {working && <p role="status">Transcriem înregistrarea și pregătim întrebările…</p>}
      {error && <p role="alert">{error}</p>}
      {quiz && <>
        {quiz.questions.map((q, i) => (
          <fieldset class="quiz-question" key={i}>
            <legend>{i + 1}. {q.question}</legend>
            <div class="quiz-options">
              {q.options.map((option, j) => (
                <button type="button" class={'btn ' + (answers[i] === j ? 'primary' : 'ghost')}
                  aria-pressed={answers[i] === j} onClick={() => setAnswers({ ...answers, [i]:j })}>{option}</button>
              ))}
            </div>
            {answers[i] !== undefined && <p role="status">{answers[i] === q.answer ? 'Așa este!' : `Mai încercăm? Răspunsul propus: ${q.options[q.answer]}.`}</p>}
          </fieldset>
        ))}
        <div class="quiz-question"><h3>De vorbit împreună</h3><p>{quiz.openQuestion}</p></div>
      </>}
    </dialog>
  );
}
