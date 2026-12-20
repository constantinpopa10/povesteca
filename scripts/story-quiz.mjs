import { requestTextCompletion } from './ai-text-provider.mjs';

// The provider only receives catalogue metadata, never a child's answers.
export const QUIZ_MODEL = 'nvidia/nemotron-3.5-bolt-e4b';
export const DEFAULT_QUIZ_PROMPT = 'Creezi întrebări în limba română pentru copii, folosind exclusiv faptele explicite din transcrierea înregistrării. Transcrierea poate conține greșeli de recunoaștere: nu completa cu presupuneri și nu folosi rezumate sau alte versiuni. Creează exact zece întrebări factuale distincte, fiecare cu un singur răspuns cert. Dacă transcrierea nu susține zece întrebări factuale distincte, returnează exact {"unavailable":true}. Nu cere date personale și nu formula conținut nepotrivit vârstei. Returnează JSON cu exact forma {"questions":[{"question":"...","options":["...","...","..."],"answer":0}],"openQuestion":"..."}. Array-ul questions conține exact zece întrebări; fiecare are trei variante distincte și un singur răspuns corect; answer este indicele corect de la 0 la 2. La sfârșit adaugă openQuestion, o întrebare deschisă care invită copilul să-și imagineze sau să-și exprime o părere, de exemplu „Tu ce ai fi făcut?”, fără răspuns corect unic. Nu transforma întrebarea deschisă în întrebare cu variante. Scrie clar și corect gramatical.';
export const LEGACY_DEFAULT_QUIZ_PROMPT = 'Creezi întrebări în limba română pentru copii, folosind exclusiv faptele explicite din transcrierea înregistrării. Transcrierea poate conține greșeli de recunoaștere: nu completa cu presupuneri și nu folosi rezumate sau alte versiuni. Dacă nu poți formula trei întrebări factuale distincte cu câte un singur răspuns cert, returnează exact {"unavailable":true}. Nu cere date personale și nu formula conținut nepotrivit vârstei. Returnează JSON cu exact forma {"questions":[{"question":"...","options":["...","...","..."],"answer":0}],"openQuestion":"..."}. Sunt exact trei întrebări factuale, fiecare cu trei variante distincte și un singur răspuns corect; answer este indicele corect de la 0 la 2. A patra întrebare, openQuestion, este deschisă și invită copilul să-și imagineze sau să-și exprime o părere, de exemplu „Tu ce ai fi făcut?”, fără răspuns corect unic. Nu transforma întrebarea deschisă în întrebare cu variante. Scrie clar și corect gramatical.';
export const DEFAULT_QUIZ_RULES_PROMPT = 'Folosește doar faptele din transcriere, nu cere date personale și păstrează conținutul sigur și potrivit copiilor. Returnează exact zece întrebări factuale distincte, cu trei opțiuni distincte fiecare și answer între 0 și 2, plus openQuestion. Dacă transcrierea nu susține zece întrebări distincte, returnează {"unavailable":true}.';
const clean = (s, max) => typeof s === 'string' && s.trim().length > 0 && s.length <= max;

function inspectQuiz(value) {
  const rootObject = value && typeof value === 'object' && !Array.isArray(value);
  const questionsValue = rootObject && Array.isArray(value.questions) ? value.questions : null;
  const validation = {
    rootType:Array.isArray(value) ? 'array' : value === null ? 'null' : typeof value,
    rootKeys:rootObject ? Object.keys(value).slice(0, 20) : [],
    questionCount:questionsValue?.length ?? null,
    openQuestionValid:rootObject && clean(value.openQuestion, 300),
    questionDetails:[],
  };
  if (!rootObject) return { quiz:null, validation:{ ...validation, reason:'root_not_object' } };
  if (!questionsValue) return { quiz:null, validation:{ ...validation, reason:'questions_not_array' } };

  const questions = [];
  let failureReason = questionsValue.length !== 10 ? 'wrong_question_count' : '';
  if (!validation.openQuestionValid) failureReason ||= 'invalid_open_question';
  for (const [index, q] of questionsValue.entries()) {
    const options = Array.isArray(q?.options) ? q.options : null;
    const optionCount = options?.length ?? null;
    const optionsAreText = Boolean(options?.every(x => clean(x, 200)));
    const distinctOptions = optionsAreText
      ? new Set(options.map(x => x.trim().toLocaleLowerCase('ro'))).size : null;
    const answerValid = Number.isInteger(q?.answer) && q.answer >= 0 && q.answer <= 2;
    let reason = '';
    if (!q || typeof q !== 'object' || Array.isArray(q)) reason = 'question_not_object';
    else if (!clean(q.question, 300)) reason = 'invalid_question_text';
    else if (!options) reason = 'options_not_array';
    else if (optionCount !== 3) reason = 'wrong_option_count';
    else if (!optionsAreText) reason = 'invalid_option_text';
    else if (distinctOptions !== 3) reason = 'duplicate_options';
    else if (!answerValid) reason = 'invalid_answer_index';
    validation.questionDetails.push({
      index:index + 1,
      questionTextValid:Boolean(q && clean(q.question, 300)),
      optionCount,
      optionsTextValid:options ? optionsAreText : false,
      distinctOptionCount:distinctOptions,
      answerType:q?.answer === null ? 'null' : typeof q?.answer,
      answerValid,
      ...(reason ? { reason } : {}),
    });
    if (reason) {
      failureReason ||= reason;
      continue;
    }
    questions.push({ question:q.question.trim(), options:options.map(x => x.trim()), answer:q.answer });
  }
  if (failureReason) return { quiz:null, validation:{ ...validation, reason:failureReason } };
  return {
    quiz:{ questions, openQuestion:value.openQuestion.trim() },
    validation:{ ...validation, reason:'valid' },
  };
}
export function validateQuiz(value) {
  return inspectQuiz(value).quiz;
}
function excerpt(content, transcript) {
  const redacted = typeof content === 'string'
    ? content.split(transcript).join('[transcript omitted]') : '';
  return {
    responseExcerpt:redacted.slice(0, 2000),
    responseTruncated:redacted.length > 2000,
    responseCharacters:content?.length || 0,
  };
}
function removeThinkBlocks(content) {
  let removed = 0;
  const cleaned = content.replace(/<think\b[^>]*>[\s\S]*?(?:<\/think\s*>|$)/gi, () => {
    removed++;
    return '';
  }).replace(/<\/think\s*>/gi, '').trim();
  return { content:cleaned, removed };
}
export async function generateQuiz({
  story, version, transcript, provider, apiKey, edenApiKey, minimaxApiKey, pollinationsApiKey, deepseekApiKey, glmApiKey,
  opencodeApiKey, cloudflareAccountId, cloudflareApiToken,
  request = fetch, model = QUIZ_MODEL, timeoutSeconds, maxOutputTokens, systemPrompt = DEFAULT_QUIZ_PROMPT,
  rulesPrompt = DEFAULT_QUIZ_RULES_PROMPT, cliRequest,
}) {
  if (!clean(transcript, 100000) || transcript.trim().length < 40) return { error:'insufficient_context' };
  provider ||= model.startsWith('@cf/') ? 'cloudflare'
    : model.startsWith('edenai:') ? 'edenai' : 'nvidia';
  const configured = ['codex-cli', 'antigravity-cli'].includes(provider) ? true
    : provider === 'cloudflare' ? Boolean(cloudflareAccountId && cloudflareApiToken)
    : provider === 'minimax-coding-plan' ? Boolean(minimaxApiKey)
    : provider === 'pollinations' ? Boolean(pollinationsApiKey)
    : provider === 'deepseek' ? Boolean(deepseekApiKey)
    : provider === 'glm' ? Boolean(glmApiKey)
    : provider === 'opencode-go' ? Boolean(opencodeApiKey)
      : provider === 'edenai' ? Boolean(edenApiKey) : Boolean(apiKey);
  if (!configured)
    return { error:'not_configured' };
  const input = {
    title:story.title, author:story.author, transcript:transcript.trim(),
    recording:version.title, age:version.age || null,
  };
  const system = `${systemPrompt.trim()}\n\n${rulesPrompt.trim()}`;
  let messages = [
    { role:'system', content:system },
    { role:'user', content:JSON.stringify(input) },
  ];
  const attempts = [];
  // Ask once more when the model breaks the required shape; never show an invalid result.
  for (let attempt = 0; attempt < 2; attempt++) {
    const attemptNumber = attempt + 1;
    let providerRequest;
    try {
      providerRequest = await requestTextCompletion({
        provider, model, apiKey, edenApiKey, minimaxApiKey, pollinationsApiKey, deepseekApiKey, glmApiKey,
        opencodeApiKey, cloudflareAccountId, cloudflareApiToken, request, timeoutSeconds, cliRequest, maxOutputTokens,
        body:{
          stream:false, temperature:0.1,
          ...(provider === 'minimax-coding-plan' ? { max_completion_tokens:6000 } : {
            max_tokens:provider === 'nvidia' ? 5000 : provider === 'deepseek' ? 8000 : 4000,
          }),
          ...(provider === 'nvidia' ? { chat_template_kwargs:{ enable_thinking:false } } : {}),
          ...(provider === 'minimax-coding-plan' ? {
            reasoning_split:true,
            ...(model === 'MiniMax-M3' ? { thinking:{ type:'disabled' } } : {}),
          } : {}),
          response_format:{ type:'json_object' }, messages,
        },
      });
    } catch (error) {
      return {
        error:['TimeoutError', 'AbortError'].includes(error.name) ? 'request_timeout' : 'provider_unavailable',
        diagnostic:{
          stage:'quiz_generation', provider, model, timeoutSeconds,
          attempts:[...attempts, { attempt:attemptNumber, reason:'request_exception', exception:error.name }],
        },
      };
    }
    if (providerRequest.error) return {
      ...providerRequest,
      diagnostic:{
        stage:'quiz_generation', provider, model,
        attempts:[...attempts, { attempt:attemptNumber, reason:providerRequest.error }],
      },
    };
    const response = providerRequest.response;
    if (!response.ok) {
      attempts.push({ attempt:attemptNumber, httpStatus:response.status, reason:'http_error' });
      return {
        error:'provider_unavailable', providerStatus:response.status,
        diagnostic:{ stage:'quiz_generation', provider, model, attempts },
      };
    }
    let data;
    try { data = await response.json(); } catch (error) {
      attempts.push({ attempt:attemptNumber, httpStatus:response.status, reason:'invalid_provider_json', exception:error.name });
      if (attempt === 0) continue;
      return { error:'invalid_response', diagnostic:{ stage:'quiz_generation', provider, model, attempts } };
    }
    const choice = data && typeof data === 'object' ? data.choices?.[0] : null;
    const rawContent = typeof choice?.message?.content === 'string' ? choice.message.content : '';
    const { content, removed:thinkBlocksRemoved } = removeThinkBlocks(rawContent);
    const finishReason = typeof choice?.finish_reason === 'string' ? choice.finish_reason : 'missing';
    const output = excerpt(content, transcript);
    let parsed;
    try { parsed = JSON.parse(content); } catch { parsed = null; }
    if (parsed?.unavailable === true) {
      attempts.push({
        attempt:attemptNumber, httpStatus:response.status, finishReason, reason:'model_declined',
        jsonParsed:true, thinkBlocksRemoved, ...output,
      });
      return { error:'insufficient_context', diagnostic:{ stage:'quiz_generation', provider, model, attempts } };
    }
    const inspected = inspectQuiz(parsed);
    if (inspected.quiz) return { quiz:inspected.quiz };
    attempts.push({
      attempt:attemptNumber, httpStatus:response.status, finishReason,
      reason:finishReason === 'length' ? 'response_truncated' : parsed ? 'invalid_quiz_shape' : 'invalid_json',
      thinkBlocksRemoved,
      jsonParsed:Boolean(parsed), validation:inspected.validation, ...output,
    });
    if (attempt === 0) {
      const retryInstruction = provider === 'edenai'
        ? `Răspunsul anterior ${finishReason === 'length' ? 'a fost trunchiat sau repetitiv' : 'nu respectă schema'}. Reia de la zero pe baza transcrierii inițiale; nu continua și nu copia răspunsul anterior. Returnează numai JSON în forma {"questions":[{"question":"...","options":["...","...","..."],"answer":0}],"openQuestion":"..."}. Array-ul questions trebuie să conțină exact 10 întrebări factuale distincte; fiecare are trei opțiuni distincte și un singur răspuns corect. Scrie concis. Dacă transcrierea nu susține 10 întrebări distincte, returnează exact {"unavailable":true}.`
        : finishReason === 'length'
          ? 'Răspunsul anterior a fost tăiat. Returnează JSON complet: exact 10 întrebări factuale distincte cu 3 opțiuni fiecare și answer între 0 și 2, plus openQuestion. Folosește doar faptele din transcriere.'
          : 'Răspunsul anterior nu respectă schema. Corectează-l: exact 10 întrebări factuale distincte cu 3 opțiuni fiecare și answer între 0 și 2, plus o întrebare deschisă fără variante. Folosește doar faptele din transcriere. Returnează JSON valid.';
      messages = [
        ...messages,
        ...(provider === 'edenai' || !content ? [] : [{ role:'assistant', content }]),
        { role:'user', content:retryInstruction },
      ];
    }
  }
  return { error:'invalid_response', diagnostic:{ stage:'quiz_generation', provider, model, attempts } };
}
