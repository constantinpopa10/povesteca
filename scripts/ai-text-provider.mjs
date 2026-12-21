import { requestCliCompletion } from './cli-ai-provider.mjs';

const TEXT_ENDPOINTS = Object.freeze({
  nvidia:'https://integrate.api.nvidia.com/v1/chat/completions',
  edenai:'https://api.edenai.run/v3/chat/completions',
  'minimax-coding-plan':'https://api.minimax.io/v1/chat/completions',
  deepseek:'https://api.deepseek.com/v1/chat/completions',
  glm:'https://api.z.ai/api/coding/paas/v4/chat/completions',
  pollinations:'https://gen.pollinations.ai/v1/chat/completions',
  'opencode-go':'https://opencode.ai/inference/go/v1/chat/completions',
});
export const DEFAULT_TEXT_TIMEOUT_SECONDS = 120;
const OPENCODE_USER_AGENT = 'Povesteca/1.0';

// OpenCode Go wants one stable session id per conversation. A conversation only grows
// (retries append messages), so hashing its opening system and user turns keeps the id
// stable without extra state, while different conversations get different ids.
function opencodeSessionId(messages) {
  if (!Array.isArray(messages)) return 'povesteca';
  const seed = [messages.find(message => message?.role === 'system'),
    messages.find(message => message?.role === 'user')]
    .map(message => typeof message?.content === 'string' ? message.content : '').join('\n');
  let hash = 0x811c9dc5;
  for (let index = 0; index < seed.length; index++) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return `povesteca-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

function combinedSignal(signal, timeoutMs) {
  // 0 means no limit. Timers cannot hold more than 2^31-1 ms, so anything longer
  // is treated as no limit rather than silently shortened.
  if (!(timeoutMs > 0) || timeoutMs > 2 ** 31 - 1) return signal;
  const timeout = AbortSignal.timeout(timeoutMs);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

export async function requestTextCompletion({
  provider, model, apiKey, edenApiKey, minimaxApiKey, pollinationsApiKey, deepseekApiKey, glmApiKey,
  opencodeApiKey, cloudflareAccountId, cloudflareApiToken, request = fetch, body,
  timeoutSeconds = DEFAULT_TEXT_TIMEOUT_SECONDS, signal, cliRequest = requestCliCompletion, maxOutputTokens,
}) {
  const resolvedProvider = provider || (model?.startsWith('@cf/') ? 'cloudflare'
    : model?.startsWith('edenai:') ? 'edenai' : 'nvidia');
  if (maxOutputTokens !== undefined && (!Number.isSafeInteger(maxOutputTokens) || maxOutputTokens < 1))
    return { error:'invalid_request' };
  if (resolvedProvider === 'codex-cli' || resolvedProvider === 'antigravity-cli') {
    if (maxOutputTokens !== undefined) return { error:'token_limit_unsupported' };
    if (!Array.isArray(body?.messages) || !body.messages.length
        || body.messages.some(message => !['system', 'user', 'assistant'].includes(message?.role)
          || typeof message.content !== 'string')) return { error:'invalid_request' };
    const prompt = body.messages.map(message =>
      `${message.role.toUpperCase()}:\n${message.content}`).join('\n\n');
    // 0 means no limit; the platform timer bound is the only ceiling left.
    return cliRequest({ provider:resolvedProvider,
      model:!model || ['codex-default', 'antigravity-default'].includes(model) ? undefined : model, prompt,
      timeoutMs:timeoutSeconds > 0 ? Math.min(timeoutSeconds * 1000, 2 ** 31 - 1) : 2 ** 31 - 1, signal });
  }
  const requestBody = maxOutputTokens === undefined ? body : { ...body,
    ...(resolvedProvider === 'minimax-coding-plan'
      ? { max_completion_tokens:maxOutputTokens } : { max_tokens:maxOutputTokens }),
  };
  let endpoint, key;
  if (resolvedProvider === 'cloudflare') {
    if (!cloudflareAccountId || !/^[a-f0-9]{32}$/i.test(cloudflareAccountId)
        || !cloudflareApiToken) return { error:'not_configured' };
    endpoint = `https://api.cloudflare.com/client/v4/accounts/${cloudflareAccountId}/ai/v1/chat/completions`;
    key = cloudflareApiToken;
  } else {
    key = resolvedProvider === 'minimax-coding-plan' ? minimaxApiKey
      : resolvedProvider === 'deepseek' ? deepseekApiKey
      : resolvedProvider === 'pollinations' ? pollinationsApiKey
      : resolvedProvider === 'glm' ? glmApiKey
      : resolvedProvider === 'opencode-go' ? opencodeApiKey
      : resolvedProvider === 'edenai' ? edenApiKey : apiKey;
    endpoint = TEXT_ENDPOINTS[resolvedProvider];
    if (!endpoint) return { error:'invalid_text_provider' };
    if (!key) return { error:'not_configured' };
  }
  const providerModel = resolvedProvider === 'edenai' && model.startsWith('edenai:')
    ? model.slice('edenai:'.length) : model;
  const headers = { 'content-type':'application/json', authorization:`Bearer ${key}` };
  if (resolvedProvider === 'opencode-go') {
    headers['user-agent'] = OPENCODE_USER_AGENT;
    headers['x-opencode-session'] = opencodeSessionId(body?.messages);
  }
  const send = extra => request(endpoint, {
    method:'POST',
    headers,
    signal:combinedSignal(signal, timeoutSeconds * 1000),
    body:JSON.stringify({ ...requestBody, model:providerModel, ...extra }),
  });
  // A long answer can take minutes with no bytes sent back, which is longer than the
  // HTTP client's own idle limits. Streaming keeps the connection fed; the answer is
  // assembled into the same JSON shape the callers already read.
  let response = await send({ stream:true, stream_options:{ include_usage:true } });
  if (!response.ok && [400, 422].includes(response.status) && !signal?.aborted) {
    // A provider that refuses streaming or the usage option still answers the plain request.
    try { await response.body?.cancel(); } catch {}
    response = await send({});
  }
  if (!response.ok || !response.body) return { response };
  return { response: await assembleStreamedChat(response) };
}

// Reads an OpenAI-compatible SSE stream and returns the final answer as a normal response.
async function assembleStreamedChat(upstream) {
  const reader = upstream.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '', content = '', reasoning = '', finishReason = null, usage;
  let sawEvent = false;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream:true });
      let newline;
      while ((newline = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, newline).replace(/\r$/, '');
        buffer = buffer.slice(newline + 1);
        if (!line.startsWith('data:')) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === '[DONE]') continue;
        let event;
        try { event = JSON.parse(payload); } catch { continue; }
        sawEvent = true;
        const choice = event?.choices?.[0];
        const delta = choice?.delta || {};
        const piece = typeof delta.content === 'string' ? delta.content
          : typeof choice?.message?.content === 'string' ? choice.message.content : '';
        content += piece;
        const thought = typeof delta.reasoning_content === 'string' ? delta.reasoning_content
          : typeof choice?.message?.reasoning_content === 'string' ? choice.message.reasoning_content : '';
        reasoning += thought;
        if (choice?.finish_reason) finishReason = choice.finish_reason;
        if (event?.usage) usage = event.usage;
      }
    }
  } finally {
    reader.releaseLock();
  }
  // A provider that ignored stream:true answered with one plain JSON body.
  if (!sawEvent) {
    try {
      const parsed = JSON.parse(buffer.trim());
      if (parsed && Array.isArray(parsed.choices)) return Response.json(parsed);
    } catch { /* not a plain completion */ }
  }
  return Response.json({
    choices:[{ index:0, finish_reason:finishReason || 'stop',
      message:{ role:'assistant', content,
        ...(reasoning ? { reasoning_content:reasoning } : {}) } }],
    ...(usage ? { usage } : {}),
  });
}
