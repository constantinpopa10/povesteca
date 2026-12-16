import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import path from 'node:path';
import { CLI_TEXT_MODELS } from '../src/ai-models.js';

const exec = promisify(execFile);
const realRun = async (command, args, options) => (await exec(command, args, options)).stdout;
const validId = id => typeof id === 'string' && /^[a-z0-9][a-z0-9._:/-]{0,200}$/i.test(id);

// Model discovery uses the official CLIs, not an API key or a generation call.
export async function fetchCliTextModels({ platform = process.platform, env = process.env, run = realRun } = {}) {
  const fallback = provider => CLI_TEXT_MODELS.filter(model => model.provider === provider);
  const offline = provider => fallback(provider).map(model =>
    ({ ...model, name:`${model.name} · offline fallback` }));
  if (platform !== 'android' && run === realRun)
    return [...offline('codex-cli'), ...offline('antigravity-cli')];
  const childEnv = {};
  for (const key of ['HOME', 'PATH', 'LANG', 'LC_ALL', 'TERM', 'TMPDIR', 'SYSTEMROOT', 'WINDIR', 'PATHEXT', 'CODEX_HOME']) {
    if (typeof env[key] === 'string') childEnv[key] = env[key];
  }
  const options = { env:childEnv, timeout:15000, maxBuffer:8 * 1024 * 1024, windowsHide:true };
  const home = childEnv.HOME;
  const codex = platform === 'android' && home
    ? ['proot-distro', ['login', 'debian', '--', '/usr/bin/env', `HOME=${home}`,
      path.posix.join(home, 'povesteca-cli-tools/codex-0.177.4/package/vendor/aarch64-unknown-linux-musl/bin/codex'),
      'debug', 'models']]
    : ['codex', ['debug', 'models']];
  const agy = platform === 'android' && home
    ? path.posix.join(home, 'povesteca-cli-tools/antigravity-1.5.31/antigravity') : 'agy';
  const [codexResult, agyResult] = await Promise.allSettled([
    run(codex[0], codex[1], options), run(agy, ['models'], options),
  ]);
  let codexModels = [];
  if (codexResult.status === 'fulfilled') {
    try {
      const data = JSON.parse(codexResult.value);
      if (Array.isArray(data.models)) codexModels = data.models
        .filter(model => validId(model?.slug))
        .map(model => ({ id:model.slug, provider:'codex-cli',
          name:`Codex · ${typeof model.display_name === 'string' ? model.display_name : model.slug}${model.visibility === 'hide' ? ' · hidden in CLI' : ''}` }));
    } catch {}
  }
  let agyModels = [];
  if (agyResult.status === 'fulfilled' && typeof agyResult.value === 'string') {
    agyModels = agyResult.value.split(/\r?\n/).flatMap(line => {
      const [id, label] = line.split('\t');
      return validId(id) && label?.trim()
        ? [{ id, provider:'antigravity-cli', name:`Antigravity · ${label.trim()}` }] : [];
    });
  }
  return [
    ...(codexModels.length ? [fallback('codex-cli')[0], ...codexModels] : offline('codex-cli')),
    ...(agyModels.length ? [fallback('antigravity-cli')[0], ...agyModels] : offline('antigravity-cli')),
  ];
}
