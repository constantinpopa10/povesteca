import { requestTextCompletion } from './ai-text-provider.mjs';

// The provider only receives catalogue metadata, never a child's answers.
export const QUIZ_MODEL = 'nvidia/nemotron-3.5-bolt-e4b';
export const DEFAULT_QUIZ_PROMPT = 'Creezi întrebări în limba română pentru copii, folosind exclusiv faptele explicite din transcrierea înregistrării. Transcrierea poate conține greșeli de recunoaștere: nu completa cu presupuneri și nu folosi rezumate sau alte versiuni. Dacă nu poți formula trei întrebări factuale distincte cu câte un singur răspuns cert, returnează exact {"unavailable":true}. Nu cere date personale și nu formula conținut nepotrivit vârstei. Returnează JSON cu exact forma {"questions":[{"question":"...","options":["...","...","..."],"answer":0}],"openQuestion":"..."}. Sunt exact trei întrebări factuale, fiecare cu trei variante distincte și un singur răspuns corect; answer este indicele corect de la 0 la 2. A patra întrebare, openQuestion, este deschisă și invită copilul să-și imagineze sau să-și exprime o părere, de exemplu „Tu ce ai fi făcut?”, fără răspuns corect unic. Nu transforma întrebarea deschisă în întrebare cu variante. Scrie clar și corect gramatical.';
const clean = (s, max) => typeof s === 'string' && s.trim().length > 0 && s.length <= max;

export function validateQuiz(value) {
  if (!value || !Array.isArray(value.questions) || value.questions.length !== 3 || !clean(value.openQuestion, 300)) return null;
  const questions = [];
  for (const q of value.questions) {
    if (!q || !clean(q.question, 300) || !Array.isArray(q.options) || q.options.length !== 3
        || !q.options.every(x => clean(x, 200)) || new Set(q.options.map(x => x.trim().toLocaleLowerCase('ro'))).size !== 3
        || !Number.isInteger(q.answer) || q.answer < 0 || q.answer > 2) return null;
    questions.push({ question:q.question.trim(), options:q.options.map(x => x.trim()), answer:q.answer });
  }
  return { questions, openQuestion:value.openQuestion.trim() };
}
export async function generateQuiz({
  story, version, transcript, provider, apiKey, kimiApiKey, kimiCodeApiKey, minimaxApiKey,
  zaiApiKey, zaiCodingApiKey, cloudflareAccountId, cloudflareApiToken,
  request = fetch, model = QUIZ_MODEL, timeoutSeconds, systemPrompt = DEFAULT_QUIZ_PROMPT,
}) {
  if (!clean(transcript, 100000) || transcript.trim().length < 40) return { error:'insufficient_context' };
  provider ||= model.startsWith('@cf/') ? 'cloudflare' : 'nvidia';
  const configured = provider === 'cloudflare' ? Boolean(cloudflareAccountId && cloudflareApiToken)
    : provider === 'moonshot' ? Boolean(kimiApiKey)
      : provider === 'kimi-code-plan-global' ? Boolean(kimiCodeApiKey)
        : provider === 'minimax-coding-plan' ? Boolean(minimaxApiKey)
          : provider === 'zai' ? Boolean(zaiApiKey)
            : provider === 'zai-coding-plan' ? Boolean(zaiCodingApiKey) : Boolean(apiKey);
  if (!configured)
    return { error:'not_configured' };
  const input = {
    title:story.title, author:story.author, transcript:transcript.trim(),
    recording:version.title, age:version.age || null,
  };
  const system = `${systemPrompt.trim()}\n\nFolosește doar faptele din transcriere, nu cere date personale și păstrează conținutul sigur și potrivit copiilor.`;
  let messages = [
    { role:'system', content:system },
    { role:'user', content:JSON.stringify(input) },
  ];
  // Ask once more when the model breaks the required shape; never show an invalid result.
  for (let attempt = 0; attempt < 2; attempt++) {
    let providerRequest;
    try {
      providerRequest = await requestTextCompletion({
          provider, model, apiKey, kimiApiKey, kimiCodeApiKey, minimaxApiKey, zaiApiKey, zaiCodingApiKey,
          cloudflareAccountId, cloudflareApiToken, request, timeoutSeconds,
          body:{
            stream:false, temperature:0.1, max_tokens:1000,
            ...(provider === 'nvidia' ? { chat_template_kwargs:{ enable_thinking:false } } : {}),
            response_format:{ type:'json_object' }, messages,
        },
      });
    } catch (error) {
      return {
        error:['TimeoutError', 'AbortError'].includes(error.name) ? 'request_timeout' : 'provider_unavailable',
        diagnostic:{
          stage:'quiz_generation', provider,
          model, timeoutSeconds, exception:error.name,
        },
      };
    }
    if (providerRequest.error) return providerRequest;
    const response = providerRequest.response;
    if (!response.ok) return { error:'provider_unavailable' };
    const data = await response.json();
    if (data.choices?.[0]?.finish_reason === 'length') return { error:'invalid_response' };
    let parsed;
    try { parsed = JSON.parse(data.choices?.[0]?.message?.content || ''); } catch { parsed = null; }
    if (parsed?.unavailable === true) return { error:'insufficient_context' };
    const quiz = validateQuiz(parsed);
    if (quiz) return { quiz };
    if (attempt === 0) {
      messages = [
        ...messages,
        { role:'assistant', content:data.choices?.[0]?.message?.content || '' },
         { role:'user', content:'Răspunsul anterior nu respectă schema. Corectează-l: exact 3 întrebări factuale cu 3 opțiuni fiecare și answer între 0 și 2, plus o a patra întrebare deschisă fără variante. Folosește doar faptele din transcriere. Returnează JSON valid.' },
      ];
    }
  }
  return { error:'invalid_response' };
}
