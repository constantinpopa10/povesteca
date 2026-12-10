import { requestTextCompletion } from './ai-text-provider.mjs';

// Comic text is generated from catalogue metadata only. Artwork stays a separate,
// replaceable provider so dialogue is always rendered as accessible HTML.
export const COMIC_MODEL = 'nvidia/nemotron-3.5-bolt-e4b';
export const COMIC_IMAGE_MODEL = '@cf/black-forest-labs/flux-1-schnell';
const clean = (s, max) => typeof s === 'string' && s.trim().length > 0 && s.length <= max;

export function validateComic(value, { allowFewerPanels = false } = {}) {
  if (!value || !Array.isArray(value.pages) || value.pages.length !== 4) return null;
  const pages = [];
  let totalPanels = 0;
  for (const page of value.pages) {
    if (!page || !Array.isArray(page.panels)
        || (allowFewerPanels ? page.panels.length < 1 || page.panels.length > 3 : page.panels.length !== 3)) return null;
    totalPanels += page.panels.length;
    const panels = [];
    for (const panel of page.panels) {
      if (!panel || !clean(panel.scene, 400) || !clean(panel.caption, 240)
          || (panel.dialogue !== undefined && (!Array.isArray(panel.dialogue) || panel.dialogue.length > 2
          || !panel.dialogue.every(line => clean(line, 120))))) return null;
      panels.push({
        scene:panel.scene.trim(), alt:clean(panel.alt, 240) ? panel.alt.trim() : panel.scene.trim(), caption:panel.caption.trim(),
        dialogue:(panel.dialogue || []).map(line => line.trim()),
        search:clean(panel.search, 120) ? panel.search.trim() : panel.scene.trim(),
      });
    }
    pages.push({ panels });
  }
  if (allowFewerPanels && totalPanels < 4) return null;
  return { pages };
}
export async function generateComic({
  story, transcript, apiKey, cloudflareAccountId, cloudflareApiToken,
  request = fetch, model = COMIC_MODEL, retries = 3, onProgress = async () => {},
}) {
  if (!clean(transcript, 100000) || transcript.trim().length < 40) return { error:'insufficient_context' };
  if (model.startsWith('@cf/') ? (!cloudflareAccountId || !cloudflareApiToken) : !apiKey)
    return { error:'not_configured' };
  const retryCount = Number.isInteger(retries) ? Math.max(0, Math.min(5, retries)) : 3;
  const fullAttempts = retryCount + 1;
  const totalAttempts = fullAttempts + 1;
  const context = JSON.stringify({ title:story.title, transcript:transcript.trim() });
  const baseSystem = 'Scrii scenariul unui comic pentru copii în limba română, bazat STRICT pe transcrierea înregistrării. Citește toată transcrierea și urmărește evenimentele în ordine. Transcrierea poate avea erori de recunoaștere: nu inventa și nu completa cu presupuneri. search este o căutare în engleză de 2-5 cuvinte pentru o ilustrație existentă a elementului vizual principal (ex. snowdrop flower illustration). scene descrie scena, caption și dialogue sunt text separat, concis și cu diacritice corecte. Folosește doar evenimente, personaje și obiecte explicite în transcriere; nu inventa aventuri sau replici atribuite personajelor. Umor cald, potrivit copiilor; fără violență grafică, date personale sau morală inventată.';
  const strictSystem = `${baseSystem} Returnează JSON cu exact {"pages":[{"panels":[{"scene":"...","alt":"...","caption":"...","dialogue":["..."],"search":"..."}]}]}: exact 4 pagini, fiecare cu exact 3 panouri distincte, în total 12. Caută momente vizuale explicite de-a lungul întregii povești; un gest, o schimbare de loc sau o reacție descrisă clar poate fi un panou separat. Nu răspunde că nu se poate doar fiindcă povestea e scurtă: încearcă să reprezinți fidel fiecare moment descris.`;
  const messages = [{ role:'system', content:strictSystem }, { role:'user', content:context }];
  const send = async (attempt, phase, currentMessages) => {
    await onProgress({ phase, attempt, totalAttempts });
    const providerRequest = await requestTextCompletion({
      model, apiKey, cloudflareAccountId, cloudflareApiToken, request,
      body:{
        stream:false, temperature:0.2, max_tokens:3500,
        ...(model.startsWith('@cf/') ? {} : { chat_template_kwargs:{ enable_thinking:false } }),
        response_format:{ type:'json_object' }, messages:currentMessages,
      },
    });
    if (providerRequest.error) return providerRequest;
    const response = providerRequest.response;
    if (!response.ok) return { error:'provider_unavailable' };
    const data = await response.json();
    if (data.choices?.[0]?.finish_reason === 'length') return { retry:true, content:data.choices?.[0]?.message?.content || '' };
    let parsed;
    try { parsed = JSON.parse(data.choices?.[0]?.message?.content || ''); } catch { parsed = null; }
    return { parsed, content:data.choices?.[0]?.message?.content || '' };
  };
  for (let attempt = 1; attempt <= fullAttempts; attempt++) {
    const result = await send(attempt, 'twelve-panels', messages);
    if (result.error) return result;
    if (result.parsed?.unavailable !== true) {
      const comic = validateComic(result.parsed);
      if (comic) return { comic };
    }
    if (attempt < fullAttempts) {
      messages.push(
        { role:'assistant', content:result.content || '{"unavailable":true}' },
        { role:'user', content:'Reîncearcă pentru că transcrierea are scene și evenimente de urmărit. Citește din nou tot textul și construiește exact 12 panouri, câte 3 pe fiecare dintre cele 4 pagini. Folosește gesturi, reacții și schimbări de loc descrise explicit pentru a reda fidel firul poveștii; nu inventa nimic. Returnează numai JSON în schema cerută.' },
      );
    }
  }
  const shorterSystem = `${baseSystem} Returnează JSON cu exact 4 pagini. Fiecare pagină are între 1 și 3 panouri, iar totalul este între 4 și 12. Creează cât mai multe panouri distincte pe care transcrierea le susține; dacă nu ajung 12 momente, păstrează doar momentele fidele și nu inventa. Nu returna {"unavailable":true} dacă poți reda măcar 4 momente vizuale coerente. Schema fiecărui panou este {"scene":"...","alt":"...","caption":"...","dialogue":["..."],"search":"..."}; returnează numai JSON valid.`;
  const fallbackMessages = [{ role:'system', content:shorterSystem }, { role:'user', content:context }];
  const finalResult = await send(totalAttempts, 'shorter-comic', fallbackMessages);
  if (finalResult.error) return finalResult;
  const shorterComic = validateComic(finalResult.parsed, { allowFewerPanels:true });
  if (shorterComic) return { comic:shorterComic };
  return { error:finalResult.parsed?.unavailable === true ? 'insufficient_context' : 'invalid_response' };
}
export async function generateComicImage({
  story, panel, accountId, apiToken, edenApiKey, pollinationsApiKey,
  request = fetch, model = COMIC_IMAGE_MODEL,
}) {
  const prompt = `A warm hand-painted watercolor children's storybook illustration, gentle colors and clear composition. Story: ${story.title}. Scene: ${panel.scene}. Show only this scene. Friendly, appropriate for children, no graphic violence. No lettering, no captions, no speech bubbles, no watermark.`;
  try {
    if (model.startsWith('edenai:')) {
      if (!edenApiKey) return { error:'image_not_configured' };
      const response = await request('https://api.edenai.run/v3/images/generations', {
        method:'POST',
        headers:{ authorization:`Bearer ${edenApiKey}`, 'content-type':'application/json', accept:'application/json' },
        body:JSON.stringify({
          model:model.slice('edenai:image/generation/'.length), prompt, size:'1024x1024', n:1,
        }),
        signal:AbortSignal.timeout(120000),
      });
      if (!response.ok) {
        console.error(`EdenAI image request: HTTP ${response.status}`);
        return { error:response.status === 429 ? 'image_rate_limit' : 'image_provider_unavailable' };
      }
      const data = await response.json();
      const image = data?.data?.[0]?.b64_json;
      if (typeof image === 'string') return artworkFromBase64(image);
      const remote = data?.data?.[0]?.url;
      if (typeof remote !== 'string') return { error:'invalid_image' };
      const imageUrl = new URL(remote);
      if (imageUrl.protocol !== 'https:' || !imageUrl.hostname.endsWith('.edenai.run'))
        return { error:'invalid_image' };
      const imageResponse = await request(imageUrl.toString(), { signal:AbortSignal.timeout(30000), redirect:'error' });
      if (!imageResponse.ok) return { error:'image_provider_unavailable' };
      const bytes = Buffer.from(await imageResponse.arrayBuffer());
      return artworkFromBytes(bytes);
    }

    if (model.startsWith('pollinations:')) {
      if (!pollinationsApiKey) return { error:'image_not_configured' };
      const url = new URL(`https://gen.pollinations.ai/image/${encodeURIComponent(prompt)}`);
      url.search = new URLSearchParams({
        model:model.slice('pollinations:'.length), width:'1024', height:'1024',
        safe:'true', nologo:'true', private:'true',
      });
      const response = await request(url.toString(), {
        headers:{ authorization:`Bearer ${pollinationsApiKey}`, accept:'image/*' },
        signal:AbortSignal.timeout(120000),
      });
      if (!response.ok) {
        console.error(`Pollinations image request: HTTP ${response.status}`);
        return { error:response.status === 429 ? 'image_rate_limit' : 'image_provider_unavailable' };
      }
      const bytes = Buffer.from(await response.arrayBuffer());
      return artworkFromBytes(bytes);
    }

    if (!apiToken || !/^[a-f0-9]{32}$/i.test(accountId || '')) return { error:'image_not_configured' };
    const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`;
    const multipart = model.startsWith('@cf/black-forest-labs/flux-2-');
    let body;
    const headers = { authorization:`Bearer ${apiToken}`, accept:'application/json' };
    if (multipart) {
      body = new FormData();
      body.set('prompt', prompt);
      body.set('width', '1024');
      body.set('height', '1024');
    } else {
      body = JSON.stringify({ prompt });
      headers['content-type'] = 'application/json';
    }
    const response = await request(url, {
      method:'POST', headers, body, signal:AbortSignal.timeout(120000),
    });
    if (!response.ok) {
      console.error(`Cloudflare Workers AI image request: HTTP ${response.status}`);
      return { error:response.status === 429 ? 'image_rate_limit' : 'image_provider_unavailable' };
    }
    const data = await response.json();
    const image = data?.result?.image;
    if (!data.success || typeof image !== 'string' || image.length > 8_000_000
        || !/^[A-Za-z0-9+/]+={0,2}$/.test(image)) return { error:'invalid_image' };
    return artworkFromBytes(Buffer.from(image, 'base64'));
  } catch (e) {
    console.error('Image provider request failed:', e.name);
    return { error:'image_provider_unavailable' };
  }
}

function artworkFromBase64(image) {
  if (image.length > 8_000_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(image)) return { error:'invalid_image' };
  return artworkFromBytes(Buffer.from(image, 'base64'));
}

function artworkFromBytes(bytes) {
  if (!bytes.length || bytes.length > 6_000_000) return { error:'invalid_image' };
  const mime = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff ? 'image/jpeg'
    : bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) ? 'image/png'
      : bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP' ? 'image/webp'
        : safeSvg(bytes) ? 'image/svg+xml' : null;
  if (!mime) return { error:'invalid_image' };
  return { artwork:`data:${mime};base64,${bytes.toString('base64')}` };
}

function safeSvg(bytes) {
  const text = bytes.toString('utf8').trimStart();
  const svg = text.match(/<svg(?:\s|>)[\s\S]*<\/svg\s*>/i)?.[0];
  return Boolean(svg && !/<!doctype|<!entity|<script\b|<foreignObject\b|\bon[a-z]+\s*=|(?:href|src)\s*=\s*["']\s*(?!#)[^"']+/i.test(svg));
}

export async function searchComicImage({ panel, used = [], request = fetch }) {
  try {
    const validUrl = value => { try { return new URL(value).protocol === 'https:'; } catch { return false; } };
    const query = panel.search || panel.scene;
    const words = query.trim().split(/\s+/);
    const queries = [...new Set([query, ...(words.length > 2 ? [words.slice(0, 2).join(' ')] : [])])];
    for (const q of queries) {
      const url = new URL('https://api.openverse.org/v1/images/');
      url.search = new URLSearchParams({ q, license:'cc0,pdm,by,by-sa,by-nc,by-nc-sa', page_size:'20' });
      const response = await request(url.toString(), { headers:{ accept:'application/json' }, signal:AbortSignal.timeout(30000) });
      if (!response.ok) return { error:'image_search_unavailable' };
      const data = await response.json();
      const image = (data.results || []).find(item => !used.includes(item.id) && item.mature === false
        && ['cc0','pdm','by','by-sa','by-nc','by-nc-sa'].includes(item.license)
        && validUrl(item.url) && validUrl(item.foreign_landing_url) && validUrl(item.license_url)
        && clean(item.title, 500) && (['cc0','pdm'].includes(item.license) || clean(item.creator, 200)));
      if (image) return { image:{
        id:image.id, url:image.url, title:image.title, creator:image.creator || '',
        source:image.foreign_landing_url, license:image.license, licenseVersion:image.license_version || '',
        licenseUrl:image.license_url,
      } };
    }
    return { error:'image_not_found' };
  } catch { return { error:'image_search_unavailable' }; }
}
