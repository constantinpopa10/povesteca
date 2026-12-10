// Comic text is generated from catalogue metadata only. Artwork stays a separate,
// replaceable provider so dialogue is always rendered as accessible HTML.
export const COMIC_MODEL = 'nvidia/nemotron-3.5-bolt-e4b';
const ENDPOINT = 'https://integrate.api.nvidia.com/v1/chat/completions';
export const COMIC_IMAGE_MODEL = '@cf/black-forest-labs/flux-1-schnell';
const clean = (s, max) => typeof s === 'string' && s.trim().length > 0 && s.length <= max;

export function validateComic(value) {
  if (!value || !Array.isArray(value.pages) || value.pages.length !== 4) return null;
  const pages = [];
  for (const page of value.pages) {
    if (!page || !Array.isArray(page.panels) || page.panels.length !== 3) return null;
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
  return { pages };
}

export async function generateComic({ story, transcript, apiKey, request = fetch }) {
  if (!clean(transcript, 100000) || transcript.trim().length < 40) return { error:'insufficient_context' };
  if (!apiKey) return { error:'not_configured' };
  const system = 'Scrii scenariul unui comic pentru copii în limba română, bazat STRICT pe transcrierea înregistrării. Transcrierea poate avea erori de recunoaștere: nu inventa și nu completa cu presupuneri. Returnează JSON cu exact {"pages":[{"panels":[{"scene":"...","alt":"...","caption":"...","dialogue":["..."],"search":"..."}]}]}: exact 4 pagini, fiecare cu 3 panouri. search este o căutare în engleză de 2-5 cuvinte pentru o ilustrație existentă a elementului vizual principal (ex. snowdrop flower illustration). scene descrie scena, caption și dialogue sunt text separat, concis și cu diacritice corecte. Folosește doar evenimente, personaje și obiecte explicite în transcriere; nu inventa aventuri sau replici atribuite personajelor. Dacă înregistrarea nu susține 12 momente vizuale distincte și coerente, răspunde exact {"unavailable":true}. Umor cald, potrivit copiilor; fără violență grafică, date personale sau morală inventată.';
  let messages = [
    { role:'system', content:system },
    { role:'user', content:JSON.stringify({ title:story.title, transcript:transcript.trim() }) },
  ];
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await request(ENDPOINT, {
      method:'POST', headers:{ 'content-type':'application/json', authorization:`Bearer ${apiKey}` },
      signal:AbortSignal.timeout(45000),
      body:JSON.stringify({
        model:COMIC_MODEL, stream:false, temperature:0.2, max_tokens:3500,
        chat_template_kwargs:{ enable_thinking:false }, response_format:{ type:'json_object' }, messages,
      }),
    });
    if (!response.ok) return { error:'provider_unavailable' };
    const data = await response.json();
    if (data.choices?.[0]?.finish_reason === 'length') {
      console.error('Comic text response exceeded the token limit.');
      return { error:'invalid_response' };
    }
    let parsed;
    try { parsed = JSON.parse(data.choices?.[0]?.message?.content || ''); } catch { parsed = null; }
    if (parsed?.unavailable === true) return { error:'insufficient_context' };
    const comic = validateComic(parsed);
    if (comic) return { comic };
    if (attempt === 0) messages = [
      ...messages,
      { role:'assistant', content:data.choices?.[0]?.message?.content || '' },
      { role:'user', content:'Corectează formatul: exact 4 pagini cu 3 panouri fiecare, cu scene, alt, caption și dialogue conform instrucțiunilor. Folosește numai transcrierea; nu adăuga fapte. Dacă nu se poate face fidel, răspunde {"unavailable":true}.' },
    ];
  }
  return { error:'invalid_response' };
}

export async function generateComicImage({ story, panel, accountId, apiToken, request = fetch }) {
  if (!apiToken || !/^[a-f0-9]{32}$/i.test(accountId || '')) return { error:'image_not_configured' };
  const prompt = `A warm hand-painted watercolor children's storybook illustration, gentle colors and clear composition. Story: ${story.title}. Scene: ${panel.scene}. Show only this scene. Friendly, appropriate for children, no graphic violence. No lettering, no captions, no speech bubbles, no watermark.`;
  try {
    const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${COMIC_IMAGE_MODEL}`;
    const response = await request(url, {
      method:'POST', headers:{ authorization:`Bearer ${apiToken}`, 'content-type':'application/json', accept:'application/json' },
      body:JSON.stringify({ prompt, steps:4 }), signal:AbortSignal.timeout(120000),
    });
    if (!response.ok) {
      console.error(`Cloudflare Workers AI image request: HTTP ${response.status}`);
      return { error:response.status === 429 ? 'image_rate_limit' : 'image_provider_unavailable' };
    }
    const data = await response.json();
    const image = data?.result?.image;
    if (!data.success || typeof image !== 'string' || image.length > 8_000_000
        || !/^[A-Za-z0-9+/]+={0,2}$/.test(image) || !image.startsWith('/9j/')) return { error:'invalid_image' };
    return { artwork:`data:image/jpeg;base64,${image}` };
  } catch (e) {
    console.error('Cloudflare Workers AI image request failed:', e.name);
    return { error:'image_provider_unavailable' };
  }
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
