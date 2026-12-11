const originalFetch = globalThis.fetch;
globalThis.fetch = (input, options = {}) => {
  const url = typeof input === 'string' ? input : input?.url;
  if (process.env.POVESTECA_TEST_HOLD_TEXT !== '1'
      || url !== 'https://integrate.api.nvidia.com/v1/chat/completions')
    return originalFetch(input, options);
  return new Promise((resolve, reject) => {
    const signal = options.signal;
    if (signal?.aborted) return reject(new DOMException('Aborted', 'AbortError'));
    signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once:true });
  });
};
