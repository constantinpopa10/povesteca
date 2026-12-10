const NVIDIA_ENDPOINT = 'https://integrate.api.nvidia.com/v1/chat/completions';
export const DEFAULT_TEXT_TIMEOUT_SECONDS = 90;

export async function requestTextCompletion({
  model, apiKey, cloudflareAccountId, cloudflareApiToken, request = fetch, body,
  timeoutSeconds = DEFAULT_TEXT_TIMEOUT_SECONDS,
}) {
  if (model.startsWith('@cf/')) {
    if (!cloudflareAccountId || !/^[a-f0-9]{32}$/i.test(cloudflareAccountId)
        || !cloudflareApiToken) return { error:'not_configured' };
    const endpoint = `https://api.cloudflare.com/client/v4/accounts/${cloudflareAccountId}/ai/v1/chat/completions`;
    const response = await request(endpoint, {
      method:'POST',
      headers:{ 'content-type':'application/json', authorization:`Bearer ${cloudflareApiToken}` },
      signal:AbortSignal.timeout(timeoutSeconds * 1000),
      body:JSON.stringify({ ...body, model }),
    });
    return { response };
  }
  if (!apiKey) return { error:'not_configured' };
  const response = await request(NVIDIA_ENDPOINT, {
    method:'POST',
    headers:{ 'content-type':'application/json', authorization:`Bearer ${apiKey}` },
    signal:AbortSignal.timeout(timeoutSeconds * 1000),
    body:JSON.stringify({ ...body, model }),
  });
  return { response };
}
