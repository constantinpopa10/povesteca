import { useEffect, useRef, useState } from 'preact/hooks';
import { getTranscript, transcribeVersion, usesYouTubeCaptions } from './transcription.js';
import { quizErrorMessage } from './quiz-errors.js';
import { useT } from './store.js';

export function Quiz({ version, onClose }) {
  const [ui, lang] = useT();
  const ref = useRef();
  const [quiz, setQuiz] = useState(null);
  const [lookupDone, setLookupDone] = useState(false);
  const [error, setError] = useState('');
  const [diagnostic, setDiagnostic] = useState(null);
  const [logsOpen, setLogsOpen] = useState(false);
  const [working, setWorking] = useState(false);
  const [workingStatus, setWorkingStatus] = useState('');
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

  async function prepare() {
    if (working) return;
    setWorking(true); setError(''); setDiagnostic(null); setLogsOpen(false);
    let transcript = getTranscript(version.id)?.text || '';
    setWorkingStatus(transcript ? ui.quizUsingSavedTranscript : ui.quizCheckingTranscript);
    if (!transcript) {
      const result = await transcribeVersion(version.id);
      transcript = result.transcript;
      if (!transcript) {
        setError(quizErrorMessage(result.error, lang, result.providerStatus, usesYouTubeCaptions(version)));
        setDiagnostic(result.diagnostic || null);
        setWorking(false);
        setWorkingStatus('');
        return;
      }
    }
    try {
      const r = await fetch('/api/quiz', {
        method:'POST', headers:{ 'content-type':'application/json' },
        body:JSON.stringify({ versionId:version.id, transcript }),
      });
      const body = await r.json().catch(() => ({}));
      if (!r.ok || !body.quiz) {
        setError(quizErrorMessage(body.error, lang, body.providerStatus || body.diagnostic?.httpStatus,
          usesYouTubeCaptions(version)));
        setDiagnostic(body.diagnostic || null);
        return;
      }
      setQuiz(body.quiz);
    } catch { setError(quizErrorMessage('request_failed', lang)); }
    finally { setWorking(false); setWorkingStatus(''); }
  }

  const allCorrect = quiz?.questions?.length === 10
    && quiz.questions.every((question, index) => answers[index] === question.answer);

  return (
    <dialog ref={ref} class="quiz-dialog" aria-labelledby="quiz-title" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <div class="quiz-head">
        <div><h2 id="quiz-title">Stăm puțin de vorbă?</h2><p>{version.title}</p></div>
        <button type="button" class="btn ghost" onClick={onClose}>Închide</button>
      </div>
      <p class="quiz-disclaimer">{usesYouTubeCaptions(version)
        ? ui.quizYoutubeTranscriptHint
        : ui.quizTranscriptReuseHint}</p>
      {!quiz && !working && lookupDone && <button type="button" class="btn primary" onClick={prepare}>{ui.quizPrepare}</button>}
      {!quiz && !lookupDone && <p role="status">Verificăm dacă întrebările sunt deja pregătite…</p>}
      {working && <p role="status">{workingStatus}</p>}
      {error && <p role="alert">{error}</p>}
      {diagnostic && <>
        <button type="button" class="btn ghost quiz-log-toggle" aria-expanded={logsOpen}
          onClick={() => setLogsOpen(!logsOpen)}>
          {logsOpen ? ui.quizHideLogs : ui.quizViewLogs}
        </button>
        {logsOpen && <pre class="quiz-logs" role="region" aria-label={ui.quizLogsLabel}>
          {JSON.stringify(diagnostic, null, 2)}
        </pre>}
      </>}
      {quiz && <>
        {quiz.questions.map((q, i) => (
          <fieldset class="quiz-question" key={i}>
            <legend>{i + 1}. {q.question}</legend>
            <div class="quiz-options">
              {q.options.map((option, j) => (
                <button type="button" class={'btn ' + (answers[i] === j ? 'primary' : 'ghost')}
                  aria-pressed={answers[i] === j} disabled={answers[i] === q.answer}
                  onClick={() => setAnswers({ ...answers, [i]:j })}>{option}</button>
              ))}
            </div>
            {answers[i] !== undefined && <p role="status">{answers[i] === q.answer ? 'Așa este!' : `Mai încercăm? Răspunsul propus: ${q.options[q.answer]}.`}</p>}
          </fieldset>
        ))}
        <div class="quiz-question"><h3>De vorbit împreună</h3><p>{quiz.openQuestion}</p></div>
        {allCorrect && <figure class="quiz-surprise">
          <figcaption>{ui.quizPerfectReward}</figcaption>
          <img src="/quiz-surprise.jpg" width="1024" height="1024"
            alt={ui.quizPerfectRewardAlt} loading="eager" decoding="async" />
        </figure>}
      </>}
    </dialog>
  );
}
