import { spawn as spawnProcess } from 'node:child_process';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCliImage } from './cli-image-artifact.mjs';

// The caller chooses when the configured provider is invoked.
import { addComicUsage, outputWithReasoning } from './comic-usage.mjs';
// https://developers.openai.com/codex/cli/reference
// https://antigravity.google/docs/cli/headless
// The CLI owns its authentication; this module never reads credential files.

const ANSI_ESCAPES = /\x1b\[[0-?]*[ -/]*[@-~]|\x1b\][^\x07]*(?:\x07|\x1b\\)/g;
const CLI_SECRET_PATTERNS = [
  [/\b(Bearer)\s+[^\s"',;]+/gi, '$1 [redacted]'],
  [/\bsk-[A-Za-z0-9_-]{6,}\b/g, '[redacted]'],
  [/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, '[redacted]'],
  [/([?&](?:access_token|token|api_key|key)=)[^&#\s]+/gi, '$1[redacted]'],
  [/\b(api[\s_-]?key|access[\s_-]?token|refresh[\s_-]?token|token|secret|password|authorization|cookie)\b(\s*[:=]\s*["']?)[^\s"',;]+/gi, '$1$2[redacted]'],
  [/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[email]'],
];

function sanitizeCliText(value, max = 1200) {
  if (typeof value !== 'string') return '';
  let text = value.replace(ANSI_ESCAPES, '').replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '');
  for (const [pattern, replacement] of CLI_SECRET_PATTERNS) text = text.replace(pattern, replacement);
  text = text.trim();
  if (!text || text.length <= max) return text;
  const head = Math.floor(max / 3);
  const tail = max - head - 14;
  return `${text.slice(0, head).trimEnd()}\n[… start omitted …]\n${text.slice(-tail).trimStart()}`;
}

function parseCliJsonLines(value) {
  const events = [];
  for (const line of String(value || '').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('{')) continue;
    try { events.push(JSON.parse(trimmed)); } catch { /* non-JSON diagnostics stay in stderr */ }
  }
  return events;
}

function extractCliErrorMessages(stdout, provider) {
  const messages = [];
  for (const event of parseCliJsonLines(stdout)) {
    if (!event || typeof event !== 'object') continue;
    const add = value => { if (typeof value === 'string' && value.trim()) messages.push(value); };
    if (event.type === 'error') {
      add(event.message);
      add(event.error?.message);
    } else if (event.type === 'turn.failed') {
      add(event.error?.message);
      add(event.message);
    } else if (provider === 'antigravity-cli' && event.event === 'result'
        && event.result && event.result.status !== 'SUCCESS') {
      add(event.result.error);
      add(event.result.message);
      add(event.result.reason);
    }
  }
  return [...new Set(messages.map(message => sanitizeCliText(message, 600)).filter(Boolean))];
}

function classifyCliFailure(text, signal) {
  const value = String(text || '').toLowerCase();
  if (/(rate[ ._-]?limit|too many requests|\b429\b|quota|usage limit|limit reached|reset(?:s)? in)/.test(value)) return 'rate_limit';
  if (/\bmodel\b/.test(value) && /(not found|unavailable|unsupported|not supported|unknown|does not exist|not available|invalid|not allowed)/.test(value)) return 'model_unavailable';
  if (/(not logged|login required|logged out|authentication|unauthenticated|unauthorized|invalid.*(?:token|key)|expired.*(?:token|key)|\b401\b)/.test(value)) return 'authentication';
  if (/(sandbox|bubblewrap|\bbwrap\b|permission denied|operation not permitted|eacces|read-only file system)/.test(value)) return 'sandbox_or_permission';
  if (/(econn|enotfound|network|dns|temporary failure|timed out|timeout|tls|ssl|certificate)/.test(value)) return 'network';
  if (/(proot|distro|no such file or directory|enoent|command not found)/.test(value)) return 'runtime_unavailable';
  if (signal) return 'terminated';
  return 'command_failed';
}

function cliFailureDiagnostic({ provider, stdout = '', stderr = '', exitCode, signal, spawnError }) {
  const messages = extractCliErrorMessages(stdout, provider);
  const stderrLines = String(stderr || '').replace(ANSI_ESCAPES, '').split(/\r?\n/)
    .map(line => sanitizeCliText(line, 600)).filter(Boolean);
  const stderrExcerpt = sanitizeCliText(stderrLines.slice(-12).join('\n'), 1200);
  const spawnSummary = spawnError
    ? sanitizeCliText([spawnError.code, spawnError.message].filter(Boolean).join(': '), 500) : '';
  const summaryLine = [...stderrLines].reverse().find(line =>
    /(?:error|fail|model|limit|invalid|unavailable|denied|not found|unsupported|timeout)/i.test(line))
    || stderrLines.at(-1);
  const summary = messages.at(-1) || summaryLine || spawnSummary;
  const diagnostic = {
    kind: classifyCliFailure([messages.join('\n'), stderrExcerpt, spawnSummary].filter(Boolean).join('\n'), signal),
    ...(Number.isInteger(exitCode) ? { exitCode } : {}),
    ...(typeof signal === 'string' && signal ? { signal } : {}),
    ...(spawnError?.code ? { code:String(spawnError.code).slice(0, 40) } : {}),
    ...(summary ? { summary:summary.slice(0, 500) } : {}),
    ...(messages.length > 1 ? { errors:messages.slice(0, 4) } : {}),
    ...(stderrExcerpt ? { stderr:stderrExcerpt } : {}),
  };
  return Object.keys(diagnostic).length ? diagnostic : undefined;
}

function run({ spawn, provider, command, args, input, cwd, env, signal, timeoutMs, maxOutputBytes }) {
  return new Promise(resolve => {
    let child, done = false, size = 0, timer;
    const stdout = [], stderr = [];
    const finish = result => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      resolve(result);
    };
    const stop = (error, spawnError) => {
      if (done) return;
      try {
        if (process.platform !== 'win32' && child?.pid) process.kill(-child.pid, 'SIGKILL');
        else child?.kill('SIGKILL');
      } catch { try { child?.kill('SIGKILL'); } catch {} }
      finish({ error, ...(spawnError ? { diagnostic:cliFailureDiagnostic({ provider, spawnError }) } : {}) });
    };
    const abort = () => stop('aborted');
    try {
      child = spawn(command, args, { cwd, env, shell:false,
        detached:process.platform !== 'win32', stdio:['pipe', 'pipe', 'pipe'] });
      child.on('error', error => finish({
        error:error?.code === 'ENOENT' ? 'cli_not_found' : 'cli_failed',
        diagnostic:cliFailureDiagnostic({ provider, spawnError:error }),
      }));
      child.stdin.on('error', () => {});
      const collect = chunks => chunk => {
        size += chunk.length;
        if (size > maxOutputBytes) return stop('output_limit');
        chunks.push(Buffer.from(chunk));
      };
      child.stdout.on('data', collect(stdout));
      child.stderr.on('data', collect(stderr));
      child.on('close', (code, closeSignal) => finish({ code, signal:closeSignal, stdout:Buffer.concat(stdout).toString('utf8'),
        stderr:Buffer.concat(stderr).toString('utf8') }));
      timer = setTimeout(() => stop('timeout'), timeoutMs);
      signal?.addEventListener('abort', abort, { once:true });
      if (signal?.aborted) return abort();
      child.stdin.end(input);
    } catch (error) { stop('cli_failed', error); }
  });
}

export async function requestCliCompletion(options = {}) {
  const { provider, prompt, kind = 'text', model, signal,
    timeoutMs = 90000, maxOutputBytes = 1024 * 1024,
    spawn = spawnProcess, env = process.env, platform = process.platform } = options;
  if (!['codex-cli', 'antigravity-cli'].includes(provider)) return { error:'invalid_provider' };
  if (Object.keys(options).some(k => /(?:api.?key|api.?token)/i.test(k))) return { error:'api_key_forbidden' };
  if (!['text', 'image'].includes(kind)) return { error:'invalid_request' };
  if (typeof prompt !== 'string' || !prompt.trim() || Buffer.byteLength(prompt) > 1024 * 1024 ||
      (model !== undefined && (typeof model !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,200}$/.test(model))) ||
      !Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 2 ** 31 - 1 ||
      !Number.isSafeInteger(maxOutputBytes) || maxOutputBytes < 1 || maxOutputBytes > 16 * 1024 * 1024) {
    return { error:'invalid_request' };
  }
  if (signal?.aborted) return { error:'aborted' };
  const deadline = Date.now() + timeoutMs;
  let job;
  try {
    const app = await realpath(fileURLToPath(new URL('..', import.meta.url)));
    const temp = await realpath(tmpdir());
    const relative = path.relative(app, temp);
    if (!relative || (!relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative))) {
      return { error:'unsafe_temp_directory' };
    }
    job = await mkdtemp(path.join(temp, 'povesteca-cli-'));
    const taskPrompt = kind === 'image'
      ? `${prompt}\n\nCreate the requested image using your built-in image generation capability. Save the finished image as a real PNG file at exactly ${path.join(job, 'result.png')}. Do not use any API key or separately billed API.`
      : prompt;
    // Allowlist, not a credential-name denylist: excludes arbitrary API keys,
    // tokens, cloud ADC variables, injected runtimes, and custom endpoints.
    const childEnv = {};
    for (const key of ['HOME', 'PATH', 'LANG', 'LC_ALL', 'TERM', 'TMPDIR', 'SYSTEMROOT', 'WINDIR', 'PATHEXT', 'CODEX_HOME']) {
      if (typeof env[key] === 'string') childEnv[key] = env[key];
    }
    const androidCodex = platform === 'android' && provider === 'codex-cli';
    if (androidCodex && (!childEnv.HOME || !path.posix.isAbsolute(childEnv.HOME)))
      return { error:'not_configured' };
    const command = androidCodex ? 'proot-distro' : provider === 'codex-cli' ? 'codex'
      : platform === 'android' && childEnv.HOME
        ? path.posix.join(childEnv.HOME, 'povesteca-cli-tools', 'antigravity-1.5.31', 'antigravity') : 'agy';
    const commandPrefix = androidCodex ? ['login', '-w', job, 'debian', '--', '/usr/bin/env',
      `HOME=${childEnv.HOME}`, path.posix.join(childEnv.HOME, 'povesteca-cli-tools', 'codex-0.177.4',
        'package', 'vendor', 'aarch64-unknown-linux-musl', 'bin', 'codex')] : [];
    const runStep = (args, input = '') => {
      if (signal?.aborted) return Promise.resolve({ error:'aborted' });
      const remaining = deadline - Date.now();
      if (remaining <= 0) return Promise.resolve({ error:'timeout' });
      return run({ spawn, provider, command, args:[...commandPrefix, ...args], input, cwd:job, env:childEnv, signal,
        timeoutMs:remaining, maxOutputBytes });
    };
    const status = await runStep(provider === 'codex-cli' ? ['login', 'status'] : ['login', '--status']);
    if (status.error) return { error:status.error, ...(status.diagnostic ? { diagnostic:status.diagnostic } : {}) };
    const statusText = `${status.stdout}\n${status.stderr}`;
    if (status.code !== 0 || /\b(?:not\s+(?:logged|signed)\s+in|unauthenticated|authentication\s+required|api[\s_-]*key)\b/i.test(statusText)) {
      return { error:'not_configured' };
    }
    if (provider === 'codex-cli' && !/\blogged in (?:using|with) chatgpt\b/i.test(statusText)) {
      return { error:'subscription_auth_unverifiable' };
    }
    if (provider === 'antigravity-cli' && !/\bsigned in as .+ \(google oauth\)/i.test(statusText)) {
      return { error:'subscription_auth_unverifiable' };
    }
    let args, input;
    if (provider === 'codex-cli') {
      args = ['exec', '--json', '--skip-git-repo-check', '--ignore-user-config', '--ephemeral',
        ...(androidCodex ? ['--dangerously-bypass-approvals-and-sandbox'] : ['--sandbox', 'read-only']),
        '-c', 'forced_login_method="chatgpt"', '-c', 'model_provider="openai"'];
      if (model) args.push('--model', model);
      args.push('-');
      input = taskPrompt;
    } else {
      // The reference lists "" as default mode, not "default" as a mode flag.
      args = ['--settings', '{"agentMode":"","toolPermission":"strict","allowNonWorkspaceAccess":false}',
        '--sandbox', '--input-format', 'stream-json', '--output-format', 'stream-json'];
      if (model) args.push('--model', model);
      input = JSON.stringify({ event:'user', message:{ content:taskPrompt } }) + '\n';
    }
    const output = await runStep(args, input);
    if (output.error) return { error:output.error, ...(output.diagnostic ? { diagnostic:output.diagnostic } : {}) };
    if (output.code !== 0) return {
      error:'cli_failed',
      diagnostic:cliFailureDiagnostic({
        provider, stdout:output.stdout, stderr:output.stderr, exitCode:output.code, signal:output.signal,
      }),
    };
    let text, usage;
    if (provider === 'codex-cli') {
      let lastMessage, finalMessage;
      for (const line of output.stdout.split(/\r?\n/).filter(line => line.trim())) {
        let event;
        try { event = JSON.parse(line); } catch { return { error:'invalid_output' }; }
        if (event?.type === 'item.completed' && event.item?.type === 'agent_message' &&
            typeof event.item.text === 'string') {
          lastMessage = event.item.text;
          if (event.item.phase === 'final_answer') finalMessage = lastMessage;
        }
        if (event?.type === 'turn.completed' && event.usage) {
          const u = event.usage;
          usage = addComicUsage(usage, { input:u.input_tokens, cachedInput:u.cached_input_tokens,
            cacheWrite:u.cache_write_input_tokens, output:u.output_tokens, reasoningOutput:u.reasoning_output_tokens });
        }
      }
      if (extractCliErrorMessages(output.stdout, provider).length)
        return { error:'cli_failed', diagnostic:cliFailureDiagnostic({
          provider, stdout:output.stdout, stderr:output.stderr, exitCode:output.code, signal:output.signal,
        }) };
      text = (finalMessage ?? lastMessage)?.trim();
    } else {
      let result;
      try {
        const events = output.stdout.split(/\r?\n/).filter(Boolean).map(line => JSON.parse(line));
        const results = events.filter(event => event.event === 'result');
        if (results.length !== 1 || !results[0].result || typeof results[0].result.status !== 'string') {
          return { error:'invalid_output' };
        }
        result = results[0].result;
      } catch { return { error:'invalid_output' }; }
      if (result.status !== 'SUCCESS') return {
        error:'cli_failed',
        diagnostic:cliFailureDiagnostic({
          provider, stdout:output.stdout, stderr:output.stderr, exitCode:output.code, signal:output.signal,
        }),
      };
      if (typeof result.response !== 'string') return { error:'invalid_output' };
      text = result.response.trim();
      const u = result.usage;
      if (u) usage = addComicUsage(undefined, { input:u.input_tokens, cachedInput:u.cache_read_tokens,
        output:outputWithReasoning(u.output_tokens, u.thinking_tokens), reasoningOutput:u.thinking_tokens });
    }
    if (kind === 'image') {
      const artwork = await readCliImage(job);
      return artwork ? { artwork } : { error:'invalid_image' };
    }
    if (!text) return { error:'empty_output' };
    return { text, ...(usage ? { usage } : {}),
      ...(provider === 'antigravity-cli' ? { auth:'signed_in_subscription_unverified' } : {}),
      response:new Response(JSON.stringify({ choices:[{ message:{ role:'assistant', content:text },
        finish_reason:'stop' }] }), { status:200, headers:{ 'content-type':'application/json' } }) };
  } catch {
    return { error:'job_failed' };
  } finally {
    if (job) await rm(job, { recursive:true, force:true }).catch(() => {});
  }
}
