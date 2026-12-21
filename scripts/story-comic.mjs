import { DEFAULT_TEXT_TIMEOUT_SECONDS, requestTextCompletion } from './ai-text-provider.mjs';
import { requestCliCompletion } from './cli-ai-provider.mjs';
import { generateComfyUIImage } from './comfyui-image.mjs';
import { addComicUsage, outputWithReasoning } from './comic-usage.mjs';
import { DEFAULT_COMIC_IMAGE_RESOLUTION, getComicImageResolution } from '../src/comic-image-resolutions.js';
import { DEFAULT_COMIC_STORY_FREEDOM, isComicStoryFreedom } from '../src/comic-story-freedom.js';
import {
  DEFAULT_COMIC_PAGES, DEFAULT_COMIC_PANELS_PER_PAGE, isComicPages, isComicPanelsPerPage,
} from '../src/comic-structure.js';

// Comic text is generated from catalogue metadata only. Artwork stays a separate,
// replaceable provider so dialogue is always rendered as accessible HTML.
export const COMIC_MODEL = 'nvidia/nemotron-3.5-bolt-e4b';
export const COMIC_IMAGE_MODEL = '@cf/black-forest-labs/flux-1-schnell';
export const LEGACY_DEFAULT_IMAGE_PROMPT = "A warm hand-painted watercolor children's storybook illustration, gentle colors and clear composition. Story: {{story_title}}. Scene: {{scene}}. Show only this scene. Friendly, appropriate for children, no graphic violence. No lettering, no captions, no speech bubbles, no watermark.";
export const LEGACY_CONTINUITY_IMAGE_PROMPT = "Depict this exact action as the main subject: {{visual}}. Scene details: {{scene}}. Supporting visual anchor: {{search}}. Visual style: {{style}}. Keep the people, setting, and action from the scene; do not substitute decorative imagery suggested by the story title. Do not add unrelated people, animals, plants, or objects. Show only this scene, with the main action clearly visible. Friendly and suitable for children. No lettering, captions, speech bubbles, or watermark.";
export const DEFAULT_IMAGE_PROMPT = "Depict the scene using the exact recurring visual designs and details in the continuity notes: {{continuity}}. These notes are fixed references for every recurring character, object, and setting, not suggestions. Keep each character's species, silhouette, proportions, face, eyes, colors, horns, clothing, and accessories identical. Keep each recurring object's shape, size, color, material, markings, and distinctive details identical; change its state only when the scene explicitly requires it. Keep each recurring location's layout, landmarks, and palette recognizable; change it only as the scene requires. Do not redesign, recolor, replace, merge, move, or omit recurring elements except as explicit story action requires. Scene and action: {{visual}}. Scene details: {{scene}}. Supporting visual anchor: {{search}}. Visual style: {{style}}. Change only pose, expression, camera angle, and temporary states explicitly required by the scene; do not let these change recurring identities or designs. Draw every character and animal with coherent, correctly oriented anatomy: the head attaches at the front of the neck and faces the direction of movement, a rider and their mount face the same direction, and limbs appear in their natural number and placement for the pose. Avoid reversed, twisted, swapped, fused, duplicated, or missing body parts and impossible joints or poses. If the scene text is vague, follow the continuity notes. Keep the people, objects, setting, and action from the scene; do not substitute decorative imagery suggested by the story title. Do not add unrelated people, animals, plants, or objects. Show only this scene, with the main action clearly visible. Friendly and suitable for children. No lettering, captions, speech bubbles, or watermark.";
export const DEFAULT_COMIC_PROMPT = 'Scrii scenariul unui comic pentru copii în limba română, bazat STRICT pe transcrierea înregistrării. Citește toată transcrierea și urmărește evenimentele în ordine. Transcrierea poate avea erori de recunoaștere: nu inventa și nu completa cu presupuneri. search este o căutare în engleză de 2-5 cuvinte pentru o ilustrație existentă a elementului vizual principal (ex. snowdrop flower illustration). scene descrie scena, caption și dialogue sunt text separat, concis și cu diacritice corecte. Scrie fiecare caption și replică în română firească, corectă gramatical, cu forme și acorduri corecte; verifică atent fiecare propoziție înainte de răspuns, inclusiv pronumele și formele neaccentuate (de exemplu, „i se spunea”, niciodată „îi se spunea”). Nu inventa cuvinte, nu folosi formulări fără sens și nu lăsa erori de exprimare. Păstrează o exprimare colocvială, regională sau o greșeală intenționată numai dacă transcrierea arată clar că aceasta face parte din felul în care este spusă povestea ori din vocea unui personaj; nu imita erori de recunoaștere. Tonul și stilul schimbă alegerea cuvintelor, nu regulile limbii române. Folosește doar evenimente, personaje și obiecte explicite în transcriere; nu inventa aventuri sau replici atribuite personajelor. Potrivit copiilor; fără violență grafică, date personale sau morală inventată.';
export const DEFAULT_COMIC_PROOFREADING_PROMPT = 'Ești corector de limbă română pentru un comic pentru copii. Primești scenariul deja scris și transcrierea sursă. Rolul tău este să găsești și să corectezi greșeli de gramatică, ortografie, acord, diacritice și formulări nenaturale (de exemplu, „la cuptorul cu microunde”, nu „la cuptorul cu microonde”). Verifică fiecare caption și replică, una câte una. Nu rescrie ce este deja corect. Nu schimba faptele, personajele, ordinea, sensul, tonul sau diferența dintre narațiune și replici. Nu adăuga și nu elimina panouri ori replici. Returnează numai JSON valid cu exact forma {"panels":[{"caption":"...","dialogue":["..."]}]}, cu exact 16 panouri în aceeași ordine. Păstrează fiecare caption și replică scurtă și firească în română.';
export const DEFAULT_COMIC_RULES_PROMPT = 'Folosește exclusiv transcrierea, nu inventa fapte; conținutul trebuie să fie sigur și potrivit copiilor, fără date personale.';
export const DEFAULT_COMIC_LANGUAGE_PROMPT = 'Regulă obligatorie de limbă: fiecare caption și replică trebuie să fie în română firească și corectă gramatical, cu ortografie, acorduri și forme pronominale corecte. Aplică vizibil tonul ales folosind română corectă; nici tonul, nici corectitudinea limbii nu le înlocuiesc pe celelalte. Recitește și corectează fiecare text înainte de a returna JSON-ul (de exemplu, forma corectă este „i se spunea”, nu „îi se spunea”). Nu inventa cuvinte și nu produce formulări fără sens: „Puiținește” nu este un cuvânt românesc. Păstrează un regionalism, o exprimare colocvială sau o greșeală intenționată numai dacă transcrierea arată clar că face parte din felul în care este spusă povestea ori din vocea unui personaj; nu copia erori de recunoaștere.';
export const LEGACY_COMIC_FORMAT_PROMPT = 'Returnează un singur obiect JSON cu forma {"panels":[{"scene":"...","visual":"...","alt":"...","caption":"...","dialogue":["..."],"search":"..."}]}. Array-ul panels trebuie să conțină exact 16 momente vizuale distincte, în ordinea poveștii; aplicația le va aranja în 4 pagini, cu câte 4 panouri pe pagină. Pentru fiecare panou, visual este o descriere concisă în engleză destinată generatorului de imagini: numește personajele, acțiunea și decorul care apar efectiv în scene; nu folosi simboluri sau motive decorative din titlu. search rămâne o căutare în engleză de 2-5 cuvinte. Caută momente vizuale explicite de-a lungul întregii povești; un gest, o schimbare de loc sau o reacție descrisă clar poate fi un panou separat. Nu inventa fapte sau momente; dacă transcrierea nu susține 16 momente distincte, returnează {"unavailable":true}.';
export const DEFAULT_COMIC_FORMAT_PROMPT = 'Returnează un singur obiect JSON cu forma {"continuity":[{"id":"story-world","kind":"world","description":"..."}],"panels":[{"scene":"...","visual":"...","alt":"...","caption":"...","dialogue":["..."],"search":"...","continuityRefs":["..."]}]}. Array-ul panels trebuie să conțină exact 16 momente vizuale distincte, în ordinea poveștii; aplicația le va aranja în 4 pagini, cu câte 4 panouri pe pagină. continuity este fișa vizuală canonică pentru toate panourile; fiecare element are id ASCII unic, kind egal cu world, character, location sau object și descriere concisă în engleză cu repere vizuale concrete. Creează repere distincte pentru personajele, obiectele și locurile recurente, nu doar pentru personaje. Fixează trăsăturile care le fac recognoscibile: pentru personaje, silueta, proporțiile, fața, culorile, coarnele, hainele și accesoriile; pentru obiecte, forma, mărimea, culoarea, materialul, marcajele și ornamentele; pentru locuri, planul, reperele, culorile și detaliile distinctive. Include cel puțin un reper world care fixează aspectul general al lumii. Nu folosi etichete vagi când transcrierea oferă detalii concrete și nu inventa fapte. continuityRefs este un array obligatoriu cu ID-urile tuturor reperelor vizibile în cadru — personaje, obiecte și locuri — inclusiv cele văzute din spate, parțial sau la distanță; nu omite un reper recurent doar fiindcă nu vorbește sau nu este acțiunea principală. Folosește [] când nu există repere specifice, iar reperul world se aplică automat tuturor imaginilor. Păstrează în visual identitatea stabilită de fișă; descrie acțiunea, poziția și detaliile care se schimbă în acest panou. search rămâne o căutare în engleză de 2-5 cuvinte. Caută momente vizuale explicite de-a lungul întregii povești; nu inventa fapte sau momente. Dacă transcrierea nu susține 16 momente distincte, returnează {"unavailable":true}.';
export const LEGACY_COMIC_RETRY_PROMPT = 'Răspunsul anterior nu a trecut validarea. Reîncearcă și returnează un obiect cu un singur array "panels" de exact 16 panouri distincte, în ordinea poveștii; nu adăuga un array "pages". Aplicația va afișa câte 4 panouri pe fiecare dintre cele 4 pagini. Pentru fiecare panou, "visual" trebuie să fie o propoziție în engleză care descrie exact personajele, acțiunea și locul din "scene"; nu descrie doar simboluri decorative dacă acestea nu apar în scenă. Fiecare panou trebuie să aibă scene și caption nenule (scene max. 400 caractere, caption max. 240), iar dialogue trebuie să fie o listă de cel mult 2 replici de maximum 120 de caractere fiecare. Folosește gesturi, reacții și schimbări de loc descrise explicit; nu inventa nimic. Dacă transcrierea nu susține 16 momente distincte, returnează {"unavailable":true}. Returnează numai JSON valid.';
export const DEFAULT_COMIC_RETRY_PROMPT = 'Răspunsul anterior nu a trecut validarea. Reîncearcă și returnează un obiect cu un singur array "panels" de exact 16 panouri distincte și un array "continuity" cu fișa vizuală canonică; nu adăuga un array "pages". Aplicația va afișa câte 4 panouri pe fiecare dintre cele 4 pagini. Păstrează identice toate reperele vizuale recurente: personajele (siluetă, proporții, față, culori, coarne, haine și accesorii), obiectele (formă, mărime, culoare, material și marcaje) și locurile (plan, repere și paletă). Nu schimba, înlocui sau omite un reper recurent decât dacă transcrierea descrie explicit o schimbare. Fiecare panou trebuie să includă în continuityRefs ID-urile tuturor personajelor, obiectelor și locurilor vizibile, chiar dacă sunt văzute parțial sau la distanță. Fișa stabilește identitatea și aspectul; visual descrie acțiunea și schimbările din panou. Fiecare panou trebuie să aibă scene și caption nenule (scene max. 400 caractere, caption max. 240), iar dialogue trebuie să fie o listă de cel mult 2 replici de maximum 120 de caractere fiecare. Folosește numai momente susținute de transcriere; dacă nu sunt 16, returnează {"unavailable":true}. Returnează numai JSON valid.';
export const DEFAULT_COMIC_FINAL_PROMPT = 'Dacă nu poți susține toate cele 16 momente fără să inventezi, returnează {"unavailable":true}.';
export const LEGACY_COMIC_CONTINUITY_PROMPT = 'Pe lângă scenariu, creează o fișă vizuală comună pentru toate cele 16 panouri. Returnează obligatoriu continuity cu cel puțin un reper de tip world și, când povestea le conține, repere distincte pentru personajele, locurile și obiectele recurente. Folosește identificatori ASCII stabili și unici. Descrierile sunt în engleză, scurte și concrete, pentru generatorul de imagini. Detaliile explicite din transcriere au prioritate. Pentru trăsături vizuale necesare dar nespecificate, alege o singură variantă neutră și păstreaz-o identic în toată fișa; nu inventa fapte, obiecte sau întâmplări importante. Descrierile fișei stabilesc numai identitatea și aspectul stabil; scena și visual stabilesc acțiunea, poziția și starea curentă. Pentru fiecare panou, continuityRefs enumeră numai identificatorii reperelor efectiv vizibile în acel cadru. Nu include repere ascunse sau aflate în alt loc. Schimbările cerute de poveste, precum haine ude, obiecte mutate ori trecerea într-un alt decor, se descriu în panoul respectiv fără să schimbe identitatea reperului.';
export const DEFAULT_COMIC_CONTINUITY_PROMPT = 'Creează o fișă de continuitate vizuală canonică pentru toate cele 16 panouri. Este referința obligatorie pentru generatorul de imagini, nu o inspirație. Include cel puțin un reper world și repere distincte pentru fiecare personaj, obiect și loc recurent. Scrie în engleză descrieri concise, concrete și recognoscibile: stabilește paleta și aspectul lumii; pentru personaje, specia, silueta, proporțiile, fața, culorile, coarnele, hainele și accesoriile; pentru obiecte, forma, mărimea, culoarea, materialul, marcajele și ornamentele; pentru locuri, planul, reperele, culorile și detaliile distinctive. Folosește detaliile explicite din transcriere. Când trăsături secundare lipsesc, alege o singură variantă neutră și păstreaz-o în toate panourile; nu inventa fapte, personaje sau obiecte importante. Aspectul fiecărui reper recurent rămâne stabil: nu îl redesena, recolora, înlocui, muta fără motiv în scenă sau omite. Schimbările temporare de stare, poziție ori decor apar numai când povestea le cere explicit. continuityRefs enumeră toate reperele vizibile în cadru — personaje, obiecte și locuri — inclusiv cele parțiale sau la distanță; nu include repere ascunse ori aflate în alt loc.';
const CREATIVE_FREEDOM_PROMPTS = Object.freeze({
  light:'ABATERE UȘOARĂ: păstrează firul principal, personajele și finalul poveștii, dar poți inventa mici scene, reacții și replici care se potrivesc tonului.',
  medium:'ABATERE MEDIE: păstrează câteva personaje și ideea centrală, dar sunt permise schimbări semnificative ale întâmplărilor, scene noi și replici inventate.',
  high:'ABATERE MARE: poate schimba intriga, personajele, locurile și finalul; folosește povestea sursă doar ca punct de plecare vag și inventează o aventură nouă.',
  unrelated:'ABATERE FOARTE MARE: creează o poveste complet nouă, independentă de orice poveste sau înregistrare deschisă, cu personaje, locuri și întâmplări inventate.',
});
const CREATIVE_TONE_PROMPTS = Object.freeze({
  bland:'calm, cald, liniștitor și încurajator',
  amuzant:'foarte amuzant, cu umor prietenos, situații comice și replici jucăușe',
  aventuros:'plin de aventură, descoperiri și obstacole potrivite copiilor',
  misterios:'misterios, cu indicii, curiozitate și suspans blând',
  poetic:'în versuri scurte cu rimă în fiecare caption și replică, potrivite copiilor',
  jucaus:'foarte jucăuș, plin de energie și surprize amuzante',
  duios:'duios, cald și emoționant, cu relații apropiate',
  curajos:'curajos, cu inițiativă, provocări și gesturi pline de încredere',
  fermecat:'fermecat, cu magie și atmosferă de basm',
  intelept:'înțelept și reflexiv, cu alegeri și observații potrivite copiilor',
});
const CREATIVE_FORMAT_PROMPT = 'Returnează numai JSON valid cu forma {"continuity":[{"id":"story-world","kind":"world","description":"..."}],"panels":[{"scene":"...","visual":"...","alt":"...","caption":"...","dialogue":["..."],"search":"...","continuityRefs":["..."]}]}. Creează exact 16 momente vizuale distincte în ordinea poveștii noi. Scrie scene, visual și alt concis în engleză, caption și dialogue în română, search ca o căutare în engleză. continuity este fișa vizuală comună a lumii și a tuturor personajelor, obiectelor și locurilor recurente; include un reper world și descrieri vizuale concrete în engleză. Pentru fiecare reper, kind este exact unul dintre world, character, location, object. În continuityRefs enumeră reperele vizibile din fiecare panou; lumea se aplică automat. Păstrează aspectul reperelor consecvent în toate panourile.';
const CREATIVE_NO_CONTINUITY_FORMAT_PROMPT = 'Returnează numai JSON valid cu forma {"panels":[{"scene":"...","visual":"...","alt":"...","caption":"...","dialogue":["..."],"search":"..."}]}. Creează exact 16 momente vizuale distincte în ordinea poveștii noi. Scrie scene, visual și alt concis în engleză, caption și dialogue în română, search ca o căutare în engleză.';
const CREATIVE_RETRY_PROMPT = 'Reia povestea creativă cu tonul ales și returnează exact 16 panouri distincte în JSON valid. Păstrează consecvența personajelor, obiectelor și locurilor.';
const CREATIVE_PROOFREADING_PROMPT = 'Ești corector de limbă română pentru un comic pentru copii. Corectează ortografia, gramatica și formulările nenaturale ale scenariului primit, fără a schimba întâmplările inventate, personajele, ordinea sau tonul ales. Nu adăuga și nu elimina panouri ori replici. Returnează numai JSON cu forma {"panels":[{"caption":"...","dialogue":["..."]}]}, cu exact 16 panouri în aceeași ordine.';
// The built-in prompts were written for sixteen panels on four pages. Another structure states its own
// numbers everywhere and asks the model to split existing moments instead of refusing; a sixteen-panel
// comic keeps the original prompts unchanged.
const splitMomentsRule = (panels, creative) => (creative
  ? `Dacă povestea are mai puține momente distincte decât ${panels}, nu returna mai puține panouri: împarte momentele existente în mai multe panouri (aceeași acțiune văzută din unghiuri diferite, un detaliu diferit, o reacție diferită). Returnează întotdeauna exact ${panels} panouri.`
  : `Dacă transcrierea are mai puține momente distincte decât ${panels}, nu refuza și nu returna mai puține panouri: împarte momentele existente în mai multe panouri (aceeași acțiune văzută din unghiuri diferite, un detaliu diferit, o reacție diferită), fără a inventa fapte noi. Returnează întotdeauna exact ${panels} panouri.`);
const withStructure = (prompt, { pages, panelsPerPage, creative = false }) => {
  const panels = pages * panelsPerPage;
  if (panels === 16 || typeof prompt !== 'string') return prompt;
  const rule = splitMomentsRule(panels, creative);
  const lowercaseRule = rule.charAt(0).toLowerCase() + rule.slice(1);
  const replaceRule = match => (match.startsWith('Dacă') ? rule : lowercaseRule);
  return prompt
    .replace(/[Dd]acă transcrierea nu susține \d+ momente distincte, returnează \{"unavailable":true}\./g, replaceRule)
    .replace(/[Dd]acă nu sunt \d+, returnează \{"unavailable":true}\./g, replaceRule)
    .replace(/Dacă nu poți susține toate cele \d+ momente fără să inventezi, returnează \{"unavailable":true}\./g, replaceRule)
    .replaceAll('exact 16', `exact ${panels}`)
    .replaceAll('cele 16 panouri', `cele ${panels} panouri`)
    .replaceAll('16 momente', `${panels} momente`)
    .replaceAll('nu sunt 16', `nu sunt ${panels}`)
    .replaceAll('4 pagini, cu câte 4 panouri pe pagină', `${pages} pagini, cu câte ${panelsPerPage} panouri pe pagină`)
    .replaceAll('câte 4 panouri pe fiecare dintre cele 4 pagini', `câte ${panelsPerPage} panouri pe fiecare dintre cele ${pages} pagini`);
};
const clean = (s, max) => typeof s === 'string' && s.trim().length > 0 && s.length <= max;
const timeoutSignal = (signal, ms) => {
  const timeout = AbortSignal.timeout(ms);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
};
function waitForSignal(promise, signal) {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'));
  return new Promise((resolve, reject) => {
    const abort = () => reject(new DOMException('Aborted', 'AbortError'));
    signal.addEventListener('abort', abort, { once:true });
    promise.then(resolve, reject).finally(() => signal.removeEventListener('abort', abort));
  });
}
function retryAfterSeconds(response) {
  const header = response.headers?.get?.('retry-after');
  if (!header) return null;
  const numeric = Number(header);
  const at = Number.isNaN(numeric) ? Date.parse(header) : NaN;
  const seconds = Number.isNaN(numeric)
    ? Number.isFinite(at) ? Math.max(0, Math.ceil((at - Date.now()) / 1000)) : null
    : numeric;
  return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}
function removeThinkBlocks(content) {
  let removed = 0;
  const cleaned = content.replace(/<think\b[^>]*>[\s\S]*?(?:<\/think\s*>|$)/gi, () => {
    removed++;
    return '';
  }).replace(/<\/think\s*>/gi, '').trim();
  return { content:cleaned, removed };
}

// Keep every line in order when a model returns three short lines for two bubbles.
// If they cannot fit without truncation, leave validation to reject the panel.
function fitDialogue(lines) {
  if (!Array.isArray(lines) || lines.length <= 2 || lines.length > 10
      || !lines.every(line => clean(line, 120))) return lines;
  for (let split = 1; split < lines.length; split++) {
    const groups = [lines.slice(0, split).join(' '), lines.slice(split).join(' ')];
    if (groups.every(group => clean(group, 120))) return groups;
  }
  return lines;
}

function inspectComic(value, { requireContinuity = false, pages = DEFAULT_COMIC_PAGES, panelsPerPage = DEFAULT_COMIC_PANELS_PER_PAGE } = {}) {
  const pageTotal = Math.max(1, Math.floor(pages));
  const targetPanels = pageTotal * Math.max(1, Math.floor(panelsPerPage));
  const rootObject = value && typeof value === 'object' && !Array.isArray(value);
  const sourcePages = rootObject && Array.isArray(value.pages) ? value.pages : null;
  const sourcePanels = [];
  const validation = {
    rootType:Array.isArray(value) ? 'array' : value === null ? 'null' : typeof value,
    rootKeys:rootObject ? Object.keys(value).slice(0, 20) : [],
    pageCount:sourcePages?.length ?? null,
    totalPanelCount:0,
    pageDetails:[],
    panelIssues:[],
  };
  if (!rootObject) return { comic:null, validation:{ ...validation, reason:'root_not_object' } };
  if (sourcePages) {
    if (sourcePages.length > 20)
      return { comic:null, validation:{ ...validation, reason:'too_many_source_pages' } };
    for (const [pageIndex, page] of sourcePages.entries()) {
      const panels = Array.isArray(page?.panels) ? page.panels : null;
      validation.pageDetails.push({
        index:pageIndex + 1,
        panelCount:panels?.length ?? null,
        ...(!panels ? { reason:'panels_not_array' } : {}),
      });
      if (panels) for (const [panelIndex, panel] of panels.entries())
        sourcePanels.push({ panel, page:pageIndex + 1, index:panelIndex + 1 });
    }
  } else if (Array.isArray(value.panels)) {
    for (const [index, panel] of value.panels.entries())
      sourcePanels.push({ panel, page:null, index:index + 1 });
  } else {
    return { comic:null, validation:{ ...validation, reason:'pages_or_panels_not_array' } };
  }
  validation.totalPanelCount = sourcePanels.length;
  const minimumPanels = targetPanels;
  if (sourcePanels.length < minimumPanels)
    return { comic:null, validation:{ ...validation, reason:'too_few_panels', minimumPanels } };

  if (requireContinuity && !Array.isArray(value.continuity))
    return { comic:null, validation:{ ...validation, reason:'continuity_not_array' } };
  const rawContinuity = Array.isArray(value.continuity) ? value.continuity : [];
  const validateContinuityRefs = requireContinuity || Array.isArray(value.continuity);
  if (rawContinuity.length > 40)
    return { comic:null, validation:{ ...validation, reason:'too_many_continuity_items' } };
  const continuity = [];
  const continuityIds = new Set();
  for (const [index, item] of rawContinuity.entries()) {
    const id = typeof item?.id === 'string' ? item.id.trim() : '';
    const kind = item?.kind;
    const description = typeof item?.description === 'string' ? item.description.trim() : '';
    if (!/^[a-z][a-z0-9_-]{0,39}$/.test(id) || continuityIds.has(id)
        || !['world', 'character', 'location', 'object'].includes(kind)
        || !clean(description, 320)) {
      return { comic:null, validation:{ ...validation, reason:'invalid_continuity_item', continuityIndex:index } };
    }
    continuityIds.add(id);
    continuity.push({ id, kind, description });
  }
  if (requireContinuity && !continuity.some(item => item.kind === 'world'))
    return { comic:null, validation:{ ...validation, reason:'missing_world_continuity' } };

  // The model may divide a story into its own pages. Keep the requested number of moments in
  // story order, then paginate them for the UI: with the validated count, every page receives
  // exactly panelsPerPage panels.
  const selected = sourcePanels.length <= targetPanels
    ? sourcePanels
    : Array.from({ length:targetPanels }, (_, index) =>
      sourcePanels[Math.round(index * (sourcePanels.length - 1) / Math.max(1, targetPanels - 1))]);
  const normalizedPanels = [];
  let failureReason = '';
  for (const item of selected) {
    const { panel } = item;
    let reason = '';
    const continuityRefs = Array.isArray(panel?.continuityRefs) ? panel.continuityRefs : [];
    const dialogue = fitDialogue(panel?.dialogue);
    if (!panel || typeof panel !== 'object' || Array.isArray(panel)) reason = 'panel_not_object';
    else if (!clean(panel.scene, 400)) reason = 'invalid_scene';
    else if (!clean(panel.caption, 240)) reason = 'invalid_caption';
    else if (requireContinuity && !Array.isArray(panel.continuityRefs)) reason = 'continuity_refs_not_array';
    else if (continuityRefs.length > 12
        || continuityRefs.some(id => typeof id !== 'string'
          || (validateContinuityRefs && !continuityIds.has(id)))
        || new Set(continuityRefs).size !== continuityRefs.length) reason = 'invalid_continuity_refs';
    else if (panel.dialogue !== undefined && !Array.isArray(panel.dialogue)) reason = 'dialogue_not_array';
    else if (Array.isArray(dialogue) && dialogue.length > 2) reason = 'too_many_dialogue_lines';
    else if (Array.isArray(dialogue) && !dialogue.every(line => clean(line, 120)))
      reason = 'invalid_dialogue_line';
    if (reason) {
      failureReason ||= reason;
      if (validation.panelIssues.length < 24)
        validation.panelIssues.push({ page:item.page, panel:item.index, reason });
      continue;
    }
    normalizedPanels.push({
      scene:panel.scene.trim(), alt:clean(panel.alt, 240) ? panel.alt.trim() : panel.scene.trim(), caption:panel.caption.trim(),
      dialogue:(dialogue || []).map(line => line.trim())
        .filter((line, index, lines) => {
          const normalize = text => text.toLocaleLowerCase('ro')
            .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
          const normalized = normalize(line);
          const normalizedCaption = normalize(panel.caption);
          return normalized.length < 12
            || (!normalizedCaption.includes(normalized)
              && lines.findIndex(other => normalize(other) === normalized) === index);
        }),
      search:clean(panel.search, 120) ? panel.search.trim() : panel.scene.trim(),
      continuityRefs:validateContinuityRefs ? [...new Set(continuityRefs)] : [],
      ...(clean(panel.visual, 400) ? { visual:panel.visual.trim() } : {}),
      ...(typeof panel.imagePrompt === 'string' && panel.imagePrompt.trim()
        ? { imagePrompt:panel.imagePrompt.trim() } : {}),
    });
  }
  if (failureReason) return { comic:null, validation:{ ...validation, reason:failureReason } };
  const normalizedPages = [];
  let cursor = 0;
  for (let pageIndex = 0; pageIndex < pageTotal; pageIndex++) {
    const pagesLeft = pageTotal - pageIndex;
    const panelsLeft = normalizedPanels.length - cursor;
    const count = Math.ceil(panelsLeft / pagesLeft);
    normalizedPages.push({ panels:normalizedPanels.slice(cursor, cursor + count) });
    cursor += count;
  }
  validation.selectedPanelCount = normalizedPanels.length;
  validation.normalizedPageCount = normalizedPages.length;
  return { comic:{ continuity, pages:normalizedPages }, validation:{ ...validation, reason:'valid' } };
}
export function validateComic(value, options) {
  return inspectComic(value, options).comic;
}

export function comicContinuityPrompt(continuity, panel) {
  const refs = new Set(Array.isArray(panel?.continuityRefs) ? panel.continuityRefs : []);
  return (Array.isArray(continuity) ? continuity : [])
    .filter(item => item?.kind === 'world' || refs.has(item?.id))
    .map(item => `- ${item.kind} (${item.id}): ${item.description}`)
    .join('\n');
}

function responseExcerpt(content, transcript) {
  const redacted = typeof content === 'string'
    ? typeof transcript === 'string' && transcript.length > 0
      ? content.split(transcript).join('[transcript omitted]') : content : '';
  const max = 1800;
  return {
    responseExcerpt:redacted.length <= max ? redacted : `${redacted.slice(0, 900)}\n[…]\n${redacted.slice(-900)}`,
    responseTruncated:redacted.length > max,
  };
}
export async function generateComic({
  story, transcript, provider, apiKey, edenApiKey, minimaxApiKey, pollinationsApiKey, deepseekApiKey, glmApiKey,
  opencodeApiKey, cloudflareAccountId, cloudflareApiToken,
  request = fetch, model = COMIC_MODEL, retries = 3, timeoutSeconds, maxOutputTokens,
  continuityEnabled = true, storyFreedom = DEFAULT_COMIC_STORY_FREEDOM,
  pages = DEFAULT_COMIC_PAGES, panelsPerPage = DEFAULT_COMIC_PANELS_PER_PAGE,
  systemPrompt = DEFAULT_COMIC_PROMPT, rulesPrompt = DEFAULT_COMIC_RULES_PROMPT,
  languagePrompt = DEFAULT_COMIC_LANGUAGE_PROMPT, formatPrompt = DEFAULT_COMIC_FORMAT_PROMPT,
  retryPrompt = DEFAULT_COMIC_RETRY_PROMPT, finalPrompt = DEFAULT_COMIC_FINAL_PROMPT,
  continuityPrompt = DEFAULT_COMIC_CONTINUITY_PROMPT,
  proofreadingPrompt = DEFAULT_COMIC_PROOFREADING_PROMPT,
  mergeProofreading = false, toneRewriteEnabled = true,
  showTextOnVerifyFail = true,
  style, tone, signal, cliRequest,
  onProgress = async () => {},
}) {
  if (!isComicStoryFreedom(storyFreedom)) return { error:'invalid_story_freedom' };
  if (!isComicPages(pages) || !isComicPanelsPerPage(panelsPerPage))
    return { error:'invalid_comic_structure' };
  const targetPanels = pages * panelsPerPage;
  // A longer comic needs a longer answer; a sixteen-panel comic keeps the original budget.
  const outputTokens = base => Math.min(32000, Math.round(base * Math.max(1, targetPanels / 16)));
  const textPhase = targetPanels === 16 ? 'sixteen-panels' : `${targetPanels}-panels`;
  // A comic with more panels takes longer to write, so every request gets time in proportion to the
  // panels it has to return. A sixteen-panel comic keeps the configured budget; a request that still
  // runs out of time is asked again with more of it instead of ending the whole generation.
  const MAX_REQUEST_TIMEOUT_SECONDS = 900;
  const MAX_TIMEOUT_RETRIES = 2;
  const MAX_AUTO_TOKENS = 262144;
  let timeoutScale = 1;
  const requestTimeoutSeconds = (panels = targetPanels) => {
    if (timeoutSeconds === 0) return 0;
    if (targetPanels === 16) return timeoutSeconds;
    const base = Number.isFinite(timeoutSeconds) && timeoutSeconds > 0 ? timeoutSeconds : DEFAULT_TEXT_TIMEOUT_SECONDS;
    return Math.min(MAX_REQUEST_TIMEOUT_SECONDS, Math.round(base * Math.max(1, panels / 16) * timeoutScale));
  };
  const timedOut = result => result?.error === 'timeout'
    || (result?.diagnostic?.reason === 'request_exception' && result?.diagnostic?.exception === 'TimeoutError');
  // `fetch failed` arrives as a TypeError; an answer the model produced is never a TypeError.
  const isNetworkFailure = result => result?.diagnostic?.reason === 'request_exception'
    && result?.diagnostic?.exception === 'TypeError';
  const noteTimeout = () => { timeoutScale = Math.min(4, timeoutScale * 1.5); };
  const structureDiagnostic = targetPanels === 16 ? {} : { structure:{ pages, panelsPerPage, panels:targetPanels } };
  const creative = storyFreedom !== 'faithful';
  const unrelated = storyFreedom === 'unrelated';
  if (!unrelated && (!clean(transcript, 100000) || transcript.trim().length < 40))
    return { error:'insufficient_context' };
  provider ||= model.startsWith('@cf/') ? 'cloudflare'
    : model.startsWith('edenai:') ? 'edenai' : 'nvidia';
  const configured = ['codex-cli', 'antigravity-cli'].includes(provider) ? true
    : provider === 'glm' ? Boolean(glmApiKey)
    : provider === 'opencode-go' ? Boolean(opencodeApiKey)
    : provider === 'cloudflare' ? Boolean(cloudflareAccountId && cloudflareApiToken)
    : provider === 'minimax-coding-plan' ? Boolean(minimaxApiKey)
    : provider === 'pollinations' ? Boolean(pollinationsApiKey)
    : provider === 'deepseek' ? Boolean(deepseekApiKey)
      : provider === 'edenai' ? Boolean(edenApiKey) : Boolean(apiKey);
  if (!configured)
    return { error:'not_configured' };
  const retryCount = Number.isInteger(retries) ? Math.max(0, Math.min(5, retries)) : 3;
  const fullAttempts = retryCount + 1;
  const totalAttempts = fullAttempts + 1;
  const providerName = provider;
  const attemptLogs = [];
  const storyContext = unrelated ? {} : { title:story.title, transcript:transcript.trim() };
  const context = JSON.stringify(storyContext);
  const structure = { pages, panelsPerPage };
  const activeContinuityPrompt = continuityEnabled ? withStructure(continuityPrompt, structure) : '';
  const activeFormatPrompt = !continuityEnabled && (formatPrompt === DEFAULT_COMIC_FORMAT_PROMPT
    || formatPrompt.includes('"continuity"') || formatPrompt.includes('continuityRefs'))
    ? LEGACY_COMIC_FORMAT_PROMPT : formatPrompt;
  const faithfulRetryPrompt = !continuityEnabled && (retryPrompt === DEFAULT_COMIC_RETRY_PROMPT
    || retryPrompt.includes('continuityRefs') || retryPrompt.includes('fișa vizuală'))
    ? LEGACY_COMIC_RETRY_PROMPT : retryPrompt;
  const activeRetryPrompt = creative
    ? withStructure(CREATIVE_RETRY_PROMPT, { ...structure, creative:true }) : withStructure(faithfulRetryPrompt, structure);
  const toneRewriteExample = tone?.id === 'amuzant'
    ? '\nExemplu: „Nu am timbre.” este neutru. „Nu am timbre. Colecția mea e atât de mică, încât încape într-un punct.” păstrează ideea și adaugă o comparație comică firească. Folosește dispozitivul potrivit scenei; nu copia exemplul ca fapt nou.'
    : '';
  const toneWritingPrompt = tone?.textPrompt
    ? `\n\n### CERINȚĂ OBLIGATORIE, NU SUGESTIE: TONUL ${tone.id.toUpperCase()} TREBUIE SĂ SE SIMTĂ ÎN FIECARE PANOU.
Indicația exactă a tonului: ${tone.textPrompt}
Aplică această indicație puternic și vizibil în caption-ul FIECĂRUI panou și în FIECARE replică existentă. Tonul trebuie să se audă în formulare, vocabular și ritm, nu doar în atmosfera scenei. Formulările neutre sau doar descriptive nu sunt acceptate: rescrie-le până când cititorul poate recunoaște imediat tonul ales.
Nu păstra verbatim replici neutre din transcriere: reformulează fiecare replică pentru a exprima tonul, păstrând sensul comunicat și faptele. Reformularea unei replici existente nu este o replică nouă. Păstrează exact numărul și ordinea replicilor; nu adăuga personaje, întâmplări, reacții sau informații ca să forțezi tonul. Nu sacrifica româna firească și corectă pentru efect.
Înainte de răspuns, verifică separat toate cele ${targetPanels} caption-uri și fiecare replică; întărește orice text care nu exprimă limpede tonul.${tone?.id === 'poetic' ? '\nFiecare caption și fiecare replică trebuie să conțină cel puțin două versuri separate prin \\n în JSON; ultimele cuvinte ale versurilor trebuie să rimeze. Nu înlocui delimitarea versurilor cu spații.' : ''}${toneRewriteExample}`
    : '';
  const toneProofreadingPrompt = tone?.textPrompt
    ? `\n\n### TON OBLIGATORIU LA CORECTURĂ: ${tone.id.toUpperCase()}.
Indicația exactă: ${tone.textPrompt}
Aceasta este și o rescriere obligatorie de stil, nu doar o corectură gramaticală. Pentru această sarcină, cerința de mai sus „nu rescrie ce este deja corect” NU se aplică textelor neutre: tonul ales trebuie făcut vizibil chiar dacă formularea este corectă. Verifică separat caption-ul FIECĂRUI panou și FIECARE replică, inclusiv citatele. Dacă textul nu exprimă clar tonul ales, reformulează-l; nu păstra verbatim o replică neutră și nu te limita la schimbarea punctuației. Păstrează sensul comunicat și faptele, dar nu cuvintele exacte. Păstrează numărul și ordinea panourilor și replicilor. Nu adăuga replici, personaje, întâmplări sau informații. Corectează în același timp gramatica și folosește numai română firească, fără cuvinte inventate sau formulări fără sens. Repară acordurile, calcurile și formulările nenaturale fără să elimini poanta ori comparația. Dacă o glumă sună nenatural, înlocuiește-o cu una scurtă și firească, păstrând sensul.${toneRewriteExample}`
    : '';
  const baseSystem = creative
    ? `Scrii un comic original pentru copii, în limba română. Conținutul trebuie să fie sigur și potrivit copiilor, fără violență grafică sau date personale. ${CREATIVE_FREEDOM_PROMPTS[storyFreedom]}\n\nTonul ales (${tone?.id || 'bland'}) este esențial și foarte pronunțat în fiecare panou, în fiecare caption și în fiecare replică: ${CREATIVE_TONE_PROMPTS[tone?.id] || CREATIVE_TONE_PROMPTS.bland}. Tonul influențează activ situațiile și replicile, nu doar atmosfera. Scrie corect și firesc în română.${languagePrompt.trim()}`
    : `${systemPrompt.trim()}\n\n${rulesPrompt.trim()}${activeContinuityPrompt.trim() ? `\n\n${activeContinuityPrompt.trim()}` : ''}${style?.textPrompt ? `\n\nDirecția stilului comic ales (${style.id}): ${style.textPrompt}` : ''}\n\n${languagePrompt.trim()}`;
  const validationRules = `Condiții de validare: returnează exact ${targetPanels} panouri distincte; scene are cel mult 400 de caractere, caption cel mult 240, iar dialogue cel mult 2 replici de maximum 120 de caractere fiecare. Scrie scene, visual și caption concis și verifică numărul de panouri înainte de răspuns.`;
  const continuityRules = continuityEnabled
    ? ' Fișa continuity are maximum 40 de repere, cu description de cel mult 320 de caractere. Fiecare id începe cu o literă mică ASCII și conține numai litere mici ASCII, cifre, cratimă sau underscore; id-urile sunt unice. Fiecare continuityRefs conține cel mult 12 id-uri distincte, care există în fișă.'
    : '';
  const format = creative
    ? (continuityEnabled ? withStructure(CREATIVE_FORMAT_PROMPT, { ...structure, creative:true })
      : withStructure(CREATIVE_NO_CONTINUITY_FORMAT_PROMPT, { ...structure, creative:true }))
    : withStructure(activeFormatPrompt, structure);
  // Saved prompts may still mention the structure they were written for. When the comic asks for another
  // structure, the requested one is stated last, with its own numbers, and overrides every other count.
  const structureRules = targetPanels === 16 ? '' : `\n\n### STRUCTURĂ OBLIGATORIE A COMICULUI (înlocuiește orice alt număr de panouri sau de pagini menționat mai sus).\nReturnează exact ${targetPanels} panouri distincte, în ordinea poveștii; aplicația le va aranja în ${pages} pagini, cu câte ${panelsPerPage} panouri pe pagină. Nu returna alt număr de panouri și nu adăuga un array "pages". ${splitMomentsRule(targetPanels, creative)}`;
  const structureReminder = targetPanels === 16 ? '' : ` Returnează exact ${targetPanels} panouri, aranjate în ${pages} pagini cu câte ${panelsPerPage} panouri pe pagină.`;
  const imageSceneRules = 'In every panel JSON object, include an "imagePrompt" string as the sole exception to the Romanian language rule. Describe only what is seen (characters, action, setting, and camera framing) in 1–4 sentences of plain English. Use the English names or keys from the continuity notes (e.g. Itsi, Bitsi), with no Romanian words or letters. Do not include style, mood, lettering instructions, or meta commentary. Keep reader-facing fields in Romanian.';
  const strictSystem = `${baseSystem}\n\n${format.trim()}\n\n${validationRules}${continuityRules}${toneWritingPrompt}${structureRules}\n\n${imageSceneRules}`;
  let messages = [{ role:'system', content:strictSystem }, { role:'user', content:context }];
  let usage;
  const withUsage = result => usage ? { ...result, usage } : result;
  let requestCount = 0;
  const send = async (attempt, phase, currentMessages, progressTotal = totalAttempts, panels = targetPanels) => {
    // The sent messages travel with the progress event so the server can show what is
    // being awaited; they are kept in memory only, never saved with the comic.
    requestCount++;
    await onProgress({ phase, attempt, totalAttempts:progressTotal, requestCount,
      request:{ messages:currentMessages } });
    const diagnostic = { stage:'text_generation', provider:providerName, model, phase, attempt, totalAttempts:progressTotal };
    const structureTokenBudget = provider === 'minimax-coding-plan' ? outputTokens(12000)
      : provider === 'deepseek' ? 64000 : outputTokens(3500);
    const usesCliProvider = provider === 'codex-cli' || provider === 'antigravity-cli';
    const tokenBudgetBase = Number.isInteger(maxOutputTokens) && maxOutputTokens > 0
      ? maxOutputTokens : structureTokenBudget;
    const effectiveTokenBudget = () => Math.max(tokenBudgetBase,
      Math.min(MAX_AUTO_TOKENS, Math.round(tokenBudgetBase * tokenBudgetScale)));
    const nextTokenBudget = () => Math.max(tokenBudgetBase,
      Math.min(MAX_AUTO_TOKENS, Math.round(effectiveTokenBudget() * 2)));
    try {
      const providerRequest = await requestTextCompletion({
        provider, model, apiKey, edenApiKey, minimaxApiKey, pollinationsApiKey, deepseekApiKey, glmApiKey,
        opencodeApiKey, cloudflareAccountId, cloudflareApiToken, request, timeoutSeconds:requestTimeoutSeconds(panels), signal, cliRequest,
        maxOutputTokens:usesCliProvider ? undefined : effectiveTokenBudget(),
        body:{
          stream:false, temperature:0.2,
          ...(provider === 'minimax-coding-plan' ? { max_completion_tokens:effectiveTokenBudget() }
            : { max_tokens:effectiveTokenBudget() }),
          ...(provider === 'nvidia' ? { chat_template_kwargs:{ enable_thinking:false } } : {}),
          ...(provider === 'minimax-coding-plan' ? {
            reasoning_split:true,
            ...(model === 'MiniMax-M3' ? { thinking:{ type:'disabled' } } : {}),
          } : {}),
          response_format:{ type:'json_object' }, messages:currentMessages,
        },
      });
      if (providerRequest.error) {
        if (providerRequest.error === 'timeout') noteTimeout();
        return { ...providerRequest, diagnostic:{
          ...diagnostic, reason:providerRequest.error,
          ...(providerRequest.diagnostic ? { cli:providerRequest.diagnostic } : {}),
        } };
      }
      timeoutScale = 1;
      const response = providerRequest.response;
      diagnostic.httpStatus = response.status;
      if (!response.ok) {
        const retryAfter = retryAfterSeconds(response);
        return {
          error:'provider_unavailable',
          diagnostic:{
            ...diagnostic, reason:'http_error',
            ...(retryAfter ? { retryAfterSeconds:retryAfter } : {}),
          },
        };
      }
      const data = await response.json();
      const u = data?.usage;
      const reasoningOutput = u?.completion_tokens_details?.reasoning_tokens ?? u?.reasoning_tokens;
      usage = addComicUsage(usage, providerRequest.usage ?? (u && {
        input:u.prompt_tokens, cachedInput:u.prompt_cache_hit_tokens ?? u.prompt_tokens_details?.cached_tokens,
        output:outputWithReasoning(u.completion_tokens, reasoningOutput), reasoningOutput,
      }));
      const choice = data && typeof data === 'object' ? data.choices?.[0] : null;
      const rawContent = typeof choice?.message?.content === 'string' ? choice.message.content : '';
      const { content, removed:thinkBlocksRemoved } = removeThinkBlocks(rawContent);
      diagnostic.finishReason = typeof choice?.finish_reason === 'string' ? choice.finish_reason : 'missing';
      diagnostic.responseCharacters = rawContent.length;
      diagnostic.thinkBlocksRemoved = thinkBlocksRemoved;
      if (typeof choice?.message?.reasoning_content === 'string' && choice.message.reasoning_content.length)
        diagnostic.reasoningCharacters = choice.message.reasoning_content.length;
      let parsed;
      try { parsed = JSON.parse(content); } catch { parsed = null; }
      diagnostic.jsonParsed = parsed !== null;
      if (diagnostic.finishReason === 'length') {
        diagnostic.reason = 'response_truncated';
        // Say whether the administration's per-model limit, rather than the comic's own budget,
        // cut the answer short, and what limit would leave room for this structure.
        diagnostic.configuredMaxOutputTokens = Number.isInteger(maxOutputTokens) ? maxOutputTokens : null;
        diagnostic.attemptedMaxOutputTokens = effectiveTokenBudget();
        diagnostic.recommendedMaxOutputTokens = nextTokenBudget();
        Object.assign(diagnostic, responseExcerpt(content, transcript));
      } else if (!parsed) Object.assign(diagnostic, responseExcerpt(content, transcript));
      return { parsed, content, diagnostic };
    } catch (error) {
      if (signal?.aborted || error.name === 'AbortError')
        return { error:'cancelled', diagnostic:{ ...diagnostic, reason:'cancelled' } };
      if (error.name === 'TimeoutError') noteTimeout();
      return {
        error:'provider_unavailable',
        diagnostic:{
          ...diagnostic, reason:'request_exception', exception:error.name,
          message:String(error.message || '').replace(/Bearer\s+\S+/gi, 'Bearer [redacted]').slice(0, 240),
        },
      };
    }
  };
  const panelTextIssues = (panel, original, number, requireToneEvidence) => {
    const issues = [];
    const add = (field, reason, text, line) => issues.push({
      panel:number, field, ...(line === undefined ? {} : { line }), reason,
      excerpt:typeof text === 'string' ? text.slice(0, 100) : '',
    });
    const check = (field, text, evidence, max, line) => {
      if (typeof text !== 'string' || !text.trim()) add(field, 'invalid_text', text, line);
      else if (text.length > max) add(field, 'length_violation', text, line);
      else if (requireToneEvidence && (typeof evidence !== 'string'
        || evidence.trim().length < 2 || !text.includes(evidence.trim())))
        add(field, 'invalid_tone_evidence', text, line);
    };
    const dialogue = Array.isArray(panel?.dialogue) ? panel.dialogue : [];
    const evidence = panel?.toneEvidence;
    check('caption', panel?.caption, evidence?.caption, 240);
    if (!Array.isArray(panel?.dialogue) && !original.dialogue.length)
      add('dialogue', 'invalid_text', panel?.dialogue);
    for (let index = Math.min(dialogue.length, original.dialogue.length);
      index < Math.max(dialogue.length, original.dialogue.length); index++)
      add('dialogue', 'dialogue_count_mismatch', dialogue[index] ?? original.dialogue[index], index + 1);
    if (requireToneEvidence) {
      if (!Array.isArray(evidence?.dialogue) && !dialogue.length)
        add('dialogue', 'invalid_tone_evidence', '');
      else if (Array.isArray(evidence?.dialogue)) {
        for (let index = dialogue.length; index < evidence.dialogue.length; index++)
          add('dialogue', 'invalid_tone_evidence', '', index + 1);
      }
    }
    dialogue.forEach((text, index) => check('dialogue', text,
      Array.isArray(evidence?.dialogue) ? evidence.dialogue[index] : undefined, 120, index + 1));
    return issues;
  };
  const verificationFailed = toneRewriteDiagnostic => ({ error:'verification_failed', toneRewriteDiagnostic });
  const proofreadComic = async (comic, {
    attemptStart = totalAttempts + 1,
    progressTotal = totalAttempts,
    optional = false,
    requireToneEvidence = false,
    grammarOnly = false,
    toneEvidence = [],
  } = {}) => {
    const originalPanels = comic.pages.flatMap(page => page.panels);
    // Saved proofreading prompts ask for the sixteen panels they were written for; another structure is stated last.
    const proofreadingStructure = targetPanels === 16 ? '' : `\n\nReturnează exact ${originalPanels.length} panouri, în aceeași ordine ca în intrare; nu adăuga și nu elimina panouri.`;
    const evidencePrompt = requireToneEvidence
      ? `\n\n### CONTROL FINAL AL TONUL ${tone.id.toUpperCase()}.\nCorectează gramatica și firescul fără să slăbești tonul. Fiecare caption și replică trebuie să păstreze un semn clar al tonului ales. Pentru fiecare, returnează toneEvidence: o expresie scurtă copiată exact din textul corectat, care arată acel ton. ${tone.id === 'amuzant' ? 'Fiecare expresie trebuie să dovedească umorul, nu doar emoția sau energia.' : ''} Răspunsul final trebuie să aibă forma {"panels":[{"caption":"...","dialogue":["..."],"toneEvidence":{"caption":"expresie exactă","dialogue":["expresie exactă"]}}]}.`
      : '';
    const proofreadMessages = [
      {
        role:'system',
        content:`${creative ? withStructure(CREATIVE_PROOFREADING_PROMPT, { ...structure, creative:true })
          : withStructure(proofreadingPrompt, structure).trim()}${grammarOnly
          ? '\n\nCorectează numai greșelile de limbă. Nu rescrie tonul și nu adăuga toneEvidence.'
          : toneProofreadingPrompt}${evidencePrompt}${proofreadingStructure}`
      },
      {
        role:'user',
        content:JSON.stringify({
          ...(!creative ? { title:story.title, transcript:transcript.trim() } : {}),
          panels:originalPanels.map(({ scene, caption, dialogue }, index) => ({
            scene, caption, dialogue,
            ...(requireToneEvidence ? { toneEvidence:toneEvidence[index] } : {}),
          })),
        }),
      },
    ];
    let correctedPanels;
    const proofreadingAttempts = [];
    for (let correctionAttempt = 0; correctionAttempt < 2; correctionAttempt++) {
      if (signal?.aborted) return { error:'cancelled' };
      const proofread = await send(attemptStart + correctionAttempt, 'proofreading', proofreadMessages, progressTotal, originalPanels.length);
      if (signal?.aborted) return { error:'cancelled' };
      if (proofread.error) {
        attemptLogs.push({ ...proofread.diagnostic, schemaValid:false, reason:'proofreading_failed' });
        if (targetPanels !== 16 && timedOut(proofread) && correctionAttempt === 0) continue;
        if (optional) return { comic:{ ...comic, proofreadingSkipped:true } };
        return {
          error:proofread.error,
          diagnostic:{ stage:'text_generation', provider:providerName, model, attempts:attemptLogs, ...structureDiagnostic },
        };
      }
      correctedPanels = proofread.parsed?.panels;
      const validCorrection = proofread.diagnostic.reason !== 'response_truncated'
        && Array.isArray(correctedPanels) && correctedPanels.length === originalPanels.length
        && !correctedPanels.some((panel, index) =>
          panelTextIssues(panel, originalPanels[index], index + 1, requireToneEvidence).length);
      attemptLogs.push({
        ...proofread.diagnostic, schemaValid:validCorrection,
        ...(!validCorrection ? { reason:proofread.diagnostic.reason || 'invalid_proofreading_response' } : {}),
      });
      if (validCorrection) break;
      proofreadingAttempts.push({
        ...attemptLogs.at(-1),
        ...(Array.isArray(correctedPanels) ? {
          issues:originalPanels.flatMap((panel, index) =>
            panelTextIssues(correctedPanels[index], panel, index + 1, requireToneEvidence)),
        } : {}),
      });
      correctedPanels = null;
      if (correctionAttempt === 0) {
        const content = JSON.parse(proofreadMessages[1].content);
        proofreadMessages[1] = {
          role:'user',
          content:JSON.stringify({ ...content, feedback:`Răspunsul anterior nu a trecut validarea. Returnează JSON valid, cu exact ${originalPanels.length} panouri și același număr de replici în fiecare panou; nu elimina, adăuga sau reordona texte.` }),
        };
      }
    }
    if (signal?.aborted) return { error:'cancelled' };
    if (!correctedPanels) {
      const toneRewriteDiagnostic = { attempts:[], ...comic.toneRewriteDiagnostic,
        proofreadingAttempts:[...(comic.toneRewriteDiagnostic?.proofreadingAttempts || []), ...proofreadingAttempts] };
      if (showTextOnVerifyFail === false) return verificationFailed(toneRewriteDiagnostic);
      return { comic:{ ...comic, proofreadingSkipped:true, toneRewriteDiagnostic } };
    }
    let correctedIndex = 0;
    return {
      comic:{
        ...comic,
        pages:comic.pages.map(page => ({
          ...page,
          panels:page.panels.map(panel => {
            const correction = correctedPanels[correctedIndex++];
            return {
              ...panel,
              caption:correction.caption.trim(),
              dialogue:correction.dialogue.map(line => line.trim()),
            };
          }),
        })),
      },
    };
  };
  const rewriteComicTone = async (comic, { merged = false } = {}) => {
    if (!tone?.textPrompt) return { comic };
    const originalPanels = comic.pages.flatMap(page => page.panels);
    const batchSize = 4;
    const batchCount = Math.ceil(originalPanels.length / batchSize);
    const toneRevisionAttempts = tone.id === 'poetic' ? fullAttempts : 2;
    // Merged mode has no separate proofreading before or after the tone batches, so its progress
    // counts the generation attempts and the tone batches only.
    const progressTotal = totalAttempts + batchCount * (tone.id === 'poetic' ? toneRevisionAttempts : 2)
      + (merged ? 0 : 2);
    let nextAttempt = totalAttempts + (merged ? 1 : 2);
    const rewrittenPanels = originalPanels.slice();
    const keptPanels = [];
    const toneAttempts = [];
    const toneSpecificRule = tone.id === 'poetic'
      ? 'Scrie FIECARE caption și FIECARE replică în cel puțin două versuri scurte, separate prin \\n în JSON. Ultimele cuvinte ale versurilor din fiecare text trebuie să rimeze între ele. Nu scrie proză, nu baza rima pe alte panouri sau pe alte replici. Păstrează sensul și faptele fără completări inventate.'
      : tone.id === 'amuzant'
      ? 'FIECARE text, citit singur, trebuie să conțină o formulare clar amuzantă, nu doar veselă, surprinsă, poetică ori descriptivă. Folosește umor prietenos și potrivit copiilor: o comparație isteață, o exagerare blândă, un contrast sau un joc de cuvinte bazat pe detaliul real din scenă. O întrebare neutră, o exclamație simplă sau „cam neașteptat” nu sunt glume.'
      : `FIECARE text, citit singur, trebuie să exprime limpede tonul ${tone.id} prin formulare și ritm; nu lăsa replici neutre sau doar descriptive. Respectă indicația exactă a tonului și nu exagera dincolo de faptele scenei.`;
    const evidenceRule = tone.id === 'poetic'
      ? 'Pentru fiecare caption și fiecare replică, toneEvidence trebuie să citeze exact din textul respectiv o expresie care cuprinde ambele cuvinte de la sfârșitul versurilor ce rimează.'
      : tone.id === 'amuzant'
      ? 'Pentru FIECARE caption și FIECARE replică, adaugă în toneEvidence o expresie scurtă copiată exact din acel text, care arată de ce este amuzant. Dacă nu poți cita o expresie amuzantă dintr-o linie, rescrie linia.'
      : 'Pentru FIECARE caption și FIECARE replică, adaugă în toneEvidence o expresie scurtă copiată exact din acel text, care arată tonul selectat. Dacă expresia nu arată tonul limpede, rescrie linia.';
    const naturalTextRule = tone.id === 'amuzant'
      ? 'Preferă o glumă scurtă și firească în locul unei metafore complicate.'
      : 'Preferă formulări scurte, firești și potrivite tonului în locul unei metafore complicate.';
    const revisionFeedback = 'Repară numai panourile și câmpurile sau replicile enumerate în validationIssues. Păstrează textele și dovezile valide din previousRevision, dacă există. Returnează aceeași structură JSON, cu toate câmpurile, dar numai pentru panourile primite, în ordinea lor.';
    // Merged mode has not proofread the script yet, so a failed tone rewrite is followed by the
    // separate proofreading the option skipped.
    const skipToneRewrite = async () => {
      const skipped = { comic:{ ...comic, toneRewriteSkipped:true,
        toneRewriteDiagnostic:{ ...comic.toneRewriteDiagnostic, attempts:toneAttempts } } };
      if (!merged) return skipped;
      const proofread = await proofreadComic(skipped.comic, {
        attemptStart:nextAttempt, progressTotal:nextAttempt + 1, optional:true,
      });
      return proofread;
    };
    // Merged mode makes the tone rewrite the proofreading pass as well, so it corrects every mistake
    // in the text it returns.
    const mergedProofreadingRule = merged
      ? `
### CORECTURĂ OBLIGATORIE ÎN ACELAȘI PAS.
Textul pe care îl returnezi este varianta finală, citită de copii: corectează în același timp toate greșelile de gramatică, acord, punctuație și diacritice, elimină calcurile și formulările nenaturale și folosește numai română firească, fără cuvinte inventate. Nu păstra nicio formă greșită doar pentru că apare în intrare. Repară acordurile fără să elimini poanta ori comparația; dacă o glumă sună nenatural, înlocuiește-o cu una scurtă și firească, păstrând sensul.
`
      : '';
    for (let start = 0; start < originalPanels.length; start += batchSize) {
      let pending = originalPanels.slice(start, start + batchSize).map((_, index) => ({ index:start + index }));
      const toneMessages = (feedback, validationIssues) => [
        {
          role:'system',
          content:`Ești autor român de benzi desenate pentru copii și editor de română. Tonul ales este ${tone.id.toUpperCase()}: ${tone.textPrompt}
${feedback || `Rescrie fiecare caption și fiecare replică din aceste ${pending.length} panouri.`} ${toneSpecificRule}
Scrie română idiomatică, simplă și corectă: fără calcuri din engleză, cuvinte inventate, acorduri greșite sau formulări pe care un vorbitor nativ nu le-ar spune. ${naturalTextRule} ${toneRewriteExample}
${mergedProofreadingRule}Păstrează intenția fiecărui vorbitor, sensul, faptele și numărul/ordinea replicilor. Nu adăuga personaje, evenimente, reacții, obiecte concrete sau informații noi. Dacă o replică este neutră, reformuleaz-o în tonul selectat fără să schimbi ce comunică.
${evidenceRule}
Returnează numai JSON valid în forma {"panels":[{"caption":"...","dialogue":["..."],"toneEvidence":{"caption":"expresie exactă","dialogue":["expresie exactă"]}}]}. Returnează exact ${pending.length} panouri și exact același număr și aceeași ordine a replicilor ca în intrare.`,
        },
        {
          role:'user',
          content:JSON.stringify({
            ...(!creative ? { title:story.title, transcript:transcript.trim() } : {}),
            panels:pending.map(({ index, previousRevision }) => {
              const { scene, caption, dialogue } = originalPanels[index];
              return { panel:index + 1, scene, caption, dialogue, previousRevision };
            }),
            ...(feedback ? { feedback, validationIssues } : {}),
          }),
        },
      ];
      let issues = [];
      for (let revisionAttempt = 0; pending.length && revisionAttempt < toneRevisionAttempts; revisionAttempt++) {
        if (signal?.aborted) return { error:'cancelled' };
        const revised = await send(nextAttempt++, 'tone-rewrite',
          toneMessages(revisionAttempt ? revisionFeedback : undefined, issues), progressTotal, pending.length);
        if (signal?.aborted) return { error:'cancelled' };
        const attemptedPanels = pending.map(({ index }) => index + 1);
        const attempt = { attempt:revisionAttempt + 1, firstPanel:attemptedPanels[0],
          lastPanel:attemptedPanels.at(-1), panels:attemptedPanels };
        if (revised.error) {
          attemptLogs.push({ ...revised.diagnostic, schemaValid:false, reason:'tone_revision_failed' });
          toneAttempts.push({ ...attempt,
            reason:'provider_error', providerReason:revised.diagnostic?.reason || revised.error });
          return skipToneRewrite();
        }
        const candidate = revised.parsed?.panels;
        issues = [];
        const batchIssue = revised.diagnostic.reason === 'response_truncated' ? 'response_truncated'
          : (!Array.isArray(candidate) || candidate.length !== pending.length) ? 'invalid_panel_count' : null;
        if (batchIssue) {
          // A malformed envelope cannot reliably map output positions to original panel numbers.
          issues = pending.map(({ index }) => ({
            panel:index + 1, field:'caption', reason:batchIssue, excerpt:originalPanels[index].caption.slice(0, 100),
          }));
        } else {
          pending = pending.flatMap(({ index }, position) => {
            const panel = candidate[position];
            const panelIssues = panelTextIssues(panel, originalPanels[index], index + 1, true);
            if (panelIssues.length) {
              issues.push(...panelIssues);
              return [{ index, previousRevision:panel }];
            }
            rewrittenPanels[index] = panel;
            return [];
          });
        }
        const validRevision = pending.length === 0;
        attemptLogs.push({
          ...revised.diagnostic, schemaValid:validRevision,
          ...(!validRevision ? { reason:revised.diagnostic.reason || 'invalid_tone_revision_or_evidence' } : {}),
        });
        toneAttempts.push({ ...attempt,
          reason:validRevision ? 'accepted' : revised.diagnostic.reason || 'invalid_tone_revision',
          jsonParsed:revised.diagnostic.jsonParsed, finishReason:revised.diagnostic.finishReason,
          ...(issues.length ? { issues } : {}) });
      }
      keptPanels.push(...pending.map(({ index }) => index + 1));
    }
    const toneRewriteDiagnostic = { ...comic.toneRewriteDiagnostic, attempts:toneAttempts,
      ...(keptPanels.length ? { partial:true, keptPanels } : {}) };
    if (keptPanels.length && showTextOnVerifyFail === false) return verificationFailed(toneRewriteDiagnostic);
    let rewrittenIndex = 0;
    const rewrittenComic = {
      ...comic,
      toneRewriteSkipped:false,
      toneRewriteDiagnostic,
      pages:comic.pages.map(page => ({
        ...page,
        panels:page.panels.map(panel => {
          const rewrite = rewrittenPanels[rewrittenIndex++];
          if (rewrite === panel) return panel;
          return {
            ...panel,
            caption:rewrite.caption.trim(),
            dialogue:rewrite.dialogue.map(line => line.trim()),
          };
        }),
      })),
    };
    // The independent reviewer has checked these exact texts, including grammar.
    // A later model rewrite could undo the review, so don't alter poetry afterwards.
    // Merged mode corrected the text inside the tone batches, so that text is final as well.
    if (tone.id === 'poetic' || merged) return { comic:rewrittenComic };
    return proofreadComic(rewrittenComic, {
      attemptStart:nextAttempt,
      progressTotal,
      optional:true,
      requireToneEvidence:keptPanels.length === 0,
      grammarOnly:keptPanels.length > 0,
      toneEvidence:rewrittenPanels.map(panel => panel.toneEvidence),
    });
  };
  const finishComic = async comic => {
    // Disabling the tone rewrite skips only that extra pass; proofreading still runs.
    if (!toneRewriteEnabled) return proofreadComic(comic);
    if (mergeProofreading && tone?.textPrompt) return rewriteComicTone(comic, { merged:true });
    const proofread = await proofreadComic(comic);
    if (!proofread.comic || !tone?.textPrompt) return proofread;
    return rewriteComicTone(proofread.comic);
  };
  let timeoutRetries = 0;
  let networkRetries = 0;
  const MAX_NETWORK_RETRIES = 2;
  let truncatedRetries = 0;
  let tokenBudgetScale = 1;
  for (let attempt = 1; attempt <= fullAttempts; attempt++) {
    const result = await send(attempt, textPhase, messages);
    if (result.error) {
      attemptLogs.push(result.diagnostic);
      // A bigger comic needs more time than the first budget; ask again with more of it.
      if (targetPanels !== 16 && timedOut(result) && timeoutRetries < MAX_TIMEOUT_RETRIES) {
        timeoutRetries++;
        continue;
      }
      // A long request can lose its connection; the network error says nothing about the model.
      if (isNetworkFailure(result) && networkRetries < MAX_NETWORK_RETRIES) {
        networkRetries++;
        await onProgress({ phase:textPhase, attempt, totalAttempts,
          outcome:{ reason:'network_retry', exception:'TypeError' } });
        continue;
      }
      return withUsage({ ...result, diagnostic:{
        stage:'text_generation', provider:providerName, model,
        ...(result.diagnostic?.cli ? { cli:result.diagnostic.cli } : {}),
        attempts:attemptLogs, ...structureDiagnostic,
      } });
    }
    if (result.diagnostic.reason === 'response_truncated') {
      attemptLogs.push({ ...result.diagnostic, schemaValid:false });
      // The configured per-model limit can be lower than the comic needs. Retry with a
      // larger budget instead of asking the owner to change it by hand.
      if (tokenBudgetScale < 16 && truncatedRetries < 4) {
        tokenBudgetScale = Math.min(4, tokenBudgetScale * 2);
        truncatedRetries++;
        continue;
      }
    } else if (result.parsed?.unavailable !== true) {
      const inspected = inspectComic(result.parsed, { requireContinuity:continuityEnabled, pages, panelsPerPage });
      const comic = inspected.comic;
      attemptLogs.push({
        ...result.diagnostic, schemaValid:Boolean(comic),
        ...(!comic ? { validation:inspected.validation, ...responseExcerpt(result.content, transcript) } : {}),
      });
      if (comic) return withUsage(await finishComic(comic));
    } else {
      attemptLogs.push({ ...result.diagnostic, schemaValid:false, reason:'model_declined' });
    }
    const validation = attemptLogs.at(-1)?.validation;
    // Keep the first rejection explainable in the panel logs, without the model's full text.
    await onProgress({
      phase:textPhase, attempt, totalAttempts,
      outcome:{
        schemaValid:false,
        reason:validation?.reason || result.diagnostic.reason
          || (!result.diagnostic.jsonParsed ? 'invalid_json' : 'invalid_comic_schema'),
        ...(validation?.totalPanelCount !== undefined ? { totalPanelCount:validation.totalPanelCount } : {}),
        ...(validation?.minimumPanels !== undefined ? { minimumPanels:validation.minimumPanels } : {}),
        ...(validation?.continuityIndex !== undefined ? { continuityIndex:validation.continuityIndex } : {}),
        ...(Array.isArray(validation?.panelIssues) && validation.panelIssues.length
          ? { panelIssues:validation.panelIssues.slice(0, 3) } : {}),
        ...(result.diagnostic.finishReason ? { finishReason:result.diagnostic.finishReason } : {}),
        ...(result.diagnostic.recommendedMaxOutputTokens ? {
          configuredMaxOutputTokens:result.diagnostic.configuredMaxOutputTokens,
          attemptedMaxOutputTokens:result.diagnostic.attemptedMaxOutputTokens,
          recommendedMaxOutputTokens:result.diagnostic.recommendedMaxOutputTokens,
        } : {}),
        jsonParsed:result.diagnostic.jsonParsed === true,
        ...(Number.isInteger(result.diagnostic.responseCharacters)
          ? { responseCharacters:result.diagnostic.responseCharacters } : {}),
      },
    });
    const reason = validation?.reason === 'too_few_panels'
      ? `Răspunsul avea ${validation.totalPanelCount} panouri; trebuie exact ${validation.minimumPanels}.`
      : result.diagnostic.reason === 'response_truncated'
        ? 'Răspunsul anterior a fost trunchiat înainte de sfârșitul JSON-ului.'
        : validation?.reason === 'invalid_continuity_item'
          ? `Reperul ${validation.continuityIndex + 1} din continuity este invalid. Fiecare id trebuie să fie unic și să înceapă cu literă mică ASCII, description să aibă 1–320 de caractere, iar kind să fie exact world, character, location sau object.`
        : validation?.reason === 'too_many_dialogue_lines'
          ? 'Un panou are prea multe replici pentru cele două baloane; scrie cel mult două replici scurte pe panou fără a pierde informații importante.'
        : !result.diagnostic.jsonParsed
          ? 'Răspunsul anterior nu a fost un JSON valid; returnează numai obiectul JSON complet, fără text suplimentar.'
          : result.parsed?.unavailable === true && structureReminder
            ? `Ai returnat {"unavailable":true}; trebuie exact ${targetPanels} panouri.`
            : `Motivul validării: ${validation?.reason || 'răspuns incomplet'}.`;
    const feedback = `${activeRetryPrompt.trim()} ${reason} Reia de la început și verifică numărul de panouri înainte de a răspunde.${structureReminder}${structureReminder ? ` ${splitMomentsRule(targetPanels, creative)}` : ''}`;
    messages = [
      { role:'system', content:strictSystem },
      { role:'user', content:JSON.stringify({ ...storyContext, feedback }) },
    ];
  }
  const finalPromptText = structureReminder
    ? (finalPrompt === DEFAULT_COMIC_FINAL_PROMPT ? splitMomentsRule(targetPanels, creative)
      : `${finalPrompt.trim()} ${splitMomentsRule(targetPanels, creative)}`)
    : finalPrompt.trim();
  const finalMessages = [
    { role:'system', content:creative ? strictSystem : `${strictSystem} ${finalPromptText}` },
    messages[1],
  ];
  const finalResult = await send(totalAttempts, 'final-attempt', finalMessages);
  if (finalResult.error) {
    attemptLogs.push(finalResult.diagnostic);
    return withUsage({ ...finalResult, diagnostic:{
      stage:'text_generation', provider:providerName, model,
      ...(finalResult.diagnostic?.cli ? { cli:finalResult.diagnostic.cli } : {}),
      attempts:attemptLogs, ...structureDiagnostic,
    } });
  }
  const inspectedFinal = inspectComic(finalResult.parsed, { requireContinuity:continuityEnabled, pages, panelsPerPage });
  const shorterComic = finalResult.diagnostic.reason === 'response_truncated' ? null : inspectedFinal.comic;
  attemptLogs.push({
    ...finalResult.diagnostic, schemaValid:Boolean(shorterComic),
    ...(!shorterComic ? { validation:inspectedFinal.validation, ...responseExcerpt(finalResult.content, transcript) } : {}),
  });
  if (shorterComic) return withUsage(await finishComic(shorterComic));
  const declined = finalResult.diagnostic.reason !== 'response_truncated' && finalResult.parsed?.unavailable === true;
  // Another structure may fail because the story has fewer moments than the requested panels; the reader
  // can then choose fewer pages. A sixteen-panel comic keeps its original outcome.
  const tooShort = targetPanels !== 16 && (declined || attemptLogs.some(attempt =>
    attempt.reason === 'model_declined' || attempt.validation?.reason === 'too_few_panels'));
  const error = tooShort ? 'story_too_short' : declined ? 'insufficient_context' : 'invalid_response';
  return withUsage({
    error,
    diagnostic:{
      stage:'text_generation', provider:providerName, model, error,
      phase:'final-attempt', attempt:totalAttempts, totalAttempts, attempts:attemptLogs,
      reason:tooShort ? 'story_too_short_for_structure' : declined ? 'model_declined' : 'invalid_json_or_comic_schema',
      ...(targetPanels !== 16 ? { structure:{ pages, panelsPerPage, panels:targetPanels } } : {}),
    },
  });
}
const romanianDiacritics = /[ăâîșțşţ]/iu;
const usableImageScene = value => typeof value === 'string' && Boolean(value.trim())
  && !romanianDiacritics.test(value.normalize('NFC'));

async function englishImageScene(panel, continuityPrompt, textOptions, request, signal) {
  if (usableImageScene(panel.imagePrompt)) return panel.imagePrompt.trim();
  const scene = [panel.visual, panel.scene, panel.description]
    .filter(value => typeof value === 'string' && value.trim()).join('\n');
  if (!textOptions || !scene) return '';
  const { timeoutSeconds, provider, model } = textOptions;
  try {
    const result = await requestTextCompletion({
      request, ...textOptions, signal,
      timeoutSeconds:Math.min(30, timeoutSeconds > 0 ? timeoutSeconds : DEFAULT_TEXT_TIMEOUT_SECONDS),
      body:{
        stream:false, temperature:0.2,
        ...(provider === 'minimax-coding-plan' ? {
          max_completion_tokens:1024, reasoning_split:true,
          ...(model === 'MiniMax-M3' ? { thinking:{ type:'disabled' } } : {}),
        } : { max_tokens:1024 }),
        ...(provider === 'nvidia' ? { chat_template_kwargs:{ enable_thinking:false } } : {}),
        messages:[
          { role:'system', content:'Translate the Romanian scene into 1–4 sentences of plain English describing only what is visible: characters, action, setting, and camera framing. Use the English names or keys from the continuity notes. Output only the description, with no Romanian words or letters, style, mood, lettering instructions, or commentary.' },
          { role:'user', content:JSON.stringify({ scene, continuityNotes:continuityPrompt }) },
        ],
      },
    });
    if (result.error || !result.response?.ok) return '';
    const choice = (await result.response.json())?.choices?.[0];
    const raw = choice?.message?.content;
    if (choice?.finish_reason !== 'length' && typeof raw === 'string') {
      const { content } = removeThinkBlocks(raw);
      if (usableImageScene(content)) return (panel.imagePrompt = content.trim());
    }
  } catch {
    // Translation is best-effort; legacy scene fields still work for illustration.
  }
  return '';
}

export async function generateComicImage({
  story, panel, prompt:promptOverride, promptTemplate = DEFAULT_IMAGE_PROMPT, provider, accountId, apiToken,
  edenApiKey, pollinationsApiKey, minimaxApiKey, puterAuthToken, puterClient, style,
  tone, continuityPrompt = '', continuityEnabled = true, resolution = DEFAULT_COMIC_IMAGE_RESOLUTION,
  sampler, scheduler, steps, cfg, timeoutSeconds, refine,
  request = fetch, model = COMIC_IMAGE_MODEL, signal, onProgress, cliRequest = requestCliCompletion, textOptions, reuseImagePrompt = false,
}) {
  if (signal?.aborted) return { error:'cancelled' };
  if (!continuityEnabled && promptTemplate === DEFAULT_IMAGE_PROMPT)
    promptTemplate = LEGACY_CONTINUITY_IMAGE_PROMPT;
  if (!continuityEnabled) continuityPrompt = '';
  const hasPromptOverride = typeof promptOverride === 'string' && Boolean(promptOverride.trim());
  const hasContinuityPlaceholder = !hasPromptOverride && promptTemplate.includes('{{continuity}}');
  const cachedScene = reuseImagePrompt && typeof panel.imagePrompt === 'string' ? panel.imagePrompt.trim() : '';
  const englishScene = hasPromptOverride ? ''
    : reuseImagePrompt ? cachedScene : await englishImageScene(panel, continuityPrompt, textOptions, request, signal);
  if (signal?.aborted) return { error:'cancelled' };
  // Normalization can populate search from the Romanian scene when no anchor was supplied.
  const anchor = hasPromptOverride ? ''
    : englishScene && (!usableImageScene(panel.search) || panel.search === panel.scene)
      ? englishScene : panel.search || panel.visual || panel.scene || '';
  let prompt = hasPromptOverride
    ? promptOverride.trim()
    : promptTemplate.replaceAll('{{story_title}}', String(story.title || ''))
      .replaceAll('{{scene}}', String(englishScene || panel.scene || ''))
      .replaceAll('{{visual}}', String(englishScene || panel.visual || panel.search || panel.scene || ''))
      .replaceAll('{{search}}', String(anchor))
      .replaceAll('{{continuity}}', String(continuityPrompt || ''))
      .replaceAll('{{style}}', String(style?.imagePrompt || ''))
      .replaceAll('{{tone}}', String(tone?.imagePrompt || ''));
  if (continuityPrompt.trim() && !hasContinuityPlaceholder)
    prompt += ` Stable visual details shared across this story: ${continuityPrompt.trim()}`;
  if (tone?.imagePrompt && (hasPromptOverride || !promptTemplate.includes('{{tone}}')))
    prompt += ` Image mood: ${tone.imagePrompt}`;
  if (style?.imagePrompt) {
    const visual = String(englishScene || panel.visual || panel.scene || panel.search || '').trim();
    const sceneFirst = !hasPromptOverride && visual ? ` Scene: ${visual}.` : '';
    prompt = `Visual style: ${style.imagePrompt.trim()}${sceneFirst} ${prompt}`;
  }
  const dimensions = getComicImageResolution(resolution);
  try {
    const imageProvider = provider || (model.startsWith('edenai:') || model.startsWith('edenai-universal:') ? 'edenai'
      : model.startsWith('pollinations:') ? 'pollinations'
        : model.startsWith('minimax:') ? 'minimax'
          : model.startsWith('puter:') ? 'puter'
            : model.startsWith('comfyui:') ? 'comfyui' : 'cloudflare');
    if (imageProvider === 'comfyui') {
      return await generateComfyUIImage({
        prompt, model:model.replace(/^comfyui:/, ''), resolution:dimensions.id,
        sampler, scheduler, steps, cfg, refine, signal,
        onProgress,
        timeoutMs:Number.isFinite(timeoutSeconds) && timeoutSeconds > 0 ? timeoutSeconds * 1000 : undefined,
      });
    }
    if (['codex-cli', 'antigravity-cli'].includes(imageProvider)) {
      return await cliRequest({ provider:imageProvider, kind:'image', prompt,
        timeoutMs:300000, signal });
    }
    if (imageProvider === 'edenai') {
      if (!edenApiKey) return { error:'image_not_configured' };
      if (model.startsWith('edenai-universal:')) {
        const response = await request('https://api.edenai.run/v3/universal-ai', {
          method:'POST',
          headers:{ authorization:`Bearer ${edenApiKey}`, 'content-type':'application/json', accept:'application/json' },
          body:JSON.stringify({
            model:model.slice('edenai-universal:'.length),
            input:{ text:prompt, resolution:dimensions.id, num_images:1 },
          }),
          signal:timeoutSignal(signal, 120000),
        });
        if (!response.ok) return {
          error:response.status === 429 ? 'image_rate_limit' : 'image_provider_unavailable',
          httpStatus:response.status,
          ...(retryAfterSeconds(response) ? { retryAfterSeconds:retryAfterSeconds(response) } : {}),
        };
        const data = await response.json();
        if (data?.status !== 'success') return { error:'image_provider_unavailable' };
        const item = data?.output?.items?.[0];
        const image = item?.image;
        if (typeof image === 'string') {
          const dataUri = image.match(/^data:image\/[a-z0-9.+-]+;base64,([a-z0-9+/=]+)$/i);
          if (dataUri) return artworkFromBase64(dataUri[1]);
          if (!/^https?:\/\//i.test(image)) return artworkFromBase64(image);
        }
        const remote = typeof image === 'string' && /^https?:\/\//i.test(image)
          ? image : item?.image_resource_url;
        if (typeof remote !== 'string') return { error:'invalid_image' };
        const imageUrl = new URL(remote);
        if (imageUrl.protocol !== 'https:' || !(imageUrl.hostname === 'edenai.run'
            || imageUrl.hostname.endsWith('.edenai.run'))) return { error:'invalid_image' };
        const imageResponse = await request(imageUrl.toString(), { signal:timeoutSignal(signal, 30000), redirect:'error' });
        if (!imageResponse.ok) return { error:'image_provider_unavailable', httpStatus:imageResponse.status };
        const bytes = Buffer.from(await imageResponse.arrayBuffer());
        return artworkFromBytes(bytes);
      }
      const response = await request('https://api.edenai.run/v3/images/generations', {
        method:'POST',
        headers:{ authorization:`Bearer ${edenApiKey}`, 'content-type':'application/json', accept:'application/json' },
        body:JSON.stringify({
          model:model.slice('edenai:image/generation/'.length), prompt, size:dimensions.id, n:1,
        }),
        signal:timeoutSignal(signal, 120000),
      });
      if (!response.ok) {
        console.error(`EdenAI image request: HTTP ${response.status}`);
        return {
          error:response.status === 429 ? 'image_rate_limit' : 'image_provider_unavailable',
          httpStatus:response.status,
          ...(retryAfterSeconds(response) ? { retryAfterSeconds:retryAfterSeconds(response) } : {}),
        };
      }
      const data = await response.json();
      const image = data?.data?.[0]?.b64_json;
      if (typeof image === 'string') return artworkFromBase64(image);
      const remote = data?.data?.[0]?.url;
      if (typeof remote !== 'string') return { error:'invalid_image' };
      const imageUrl = new URL(remote);
      if (imageUrl.protocol !== 'https:' || !imageUrl.hostname.endsWith('.edenai.run'))
        return { error:'invalid_image' };
      const imageResponse = await request(imageUrl.toString(), { signal:timeoutSignal(signal, 30000), redirect:'error' });
      if (!imageResponse.ok) return { error:'image_provider_unavailable', httpStatus:imageResponse.status };
      const bytes = Buffer.from(await imageResponse.arrayBuffer());
      return artworkFromBytes(bytes);
    }

    if (imageProvider === 'pollinations') {
      if (!pollinationsApiKey) return { error:'image_not_configured' };
      const url = new URL(`https://gen.pollinations.ai/image/${encodeURIComponent(prompt)}`);
      url.search = new URLSearchParams({
        model:model.slice('pollinations:'.length),
        width:String(dimensions.width), height:String(dimensions.height),
        safe:'true', nologo:'true', private:'true',
      });
      const response = await request(url.toString(), {
        headers:{ authorization:`Bearer ${pollinationsApiKey}`, accept:'image/*' },
        signal:timeoutSignal(signal, 120000),
      });
      if (!response.ok) {
        console.error(`Pollinations image request: HTTP ${response.status}`);
        return {
          error:response.status === 429 ? 'image_rate_limit' : 'image_provider_unavailable',
          httpStatus:response.status,
          ...(retryAfterSeconds(response) ? { retryAfterSeconds:retryAfterSeconds(response) } : {}),
        };
      }
      const bytes = Buffer.from(await response.arrayBuffer());
      return artworkFromBytes(bytes);
    }

    if (imageProvider === 'puter') {
      if (!puterAuthToken && !puterClient) return { error:'image_not_configured' };
      const { init } = puterClient ? {} : await import('@heyputer/puter.js/src/init.cjs');
      const client = puterClient || init(puterAuthToken);
      const result = await waitForSignal(client.ai.txt2img(prompt, {
        model:model.slice('puter:'.length), width:dimensions.width, height:dimensions.height,
      }), signal);
      const source = typeof result === 'string' ? result : result?.src;
      if (typeof source !== 'string') return { error:'invalid_image' };
      const dataUri = source.match(/^data:image\/(?:jpeg|png|webp);base64,([a-z0-9+/=]+)$/i);
      if (dataUri) return artworkFromBase64(dataUri[1]);
      let imageUrl;
      try { imageUrl = new URL(source); } catch { return { error:'invalid_image' }; }
      const trustedHosts = ['puter.com', 'puter.site', 'puterusercontent.com'];
      if (imageUrl.protocol !== 'https:' || !trustedHosts.some(host =>
        imageUrl.hostname === host || imageUrl.hostname.endsWith(`.${host}`)))
        return { error:'invalid_image' };
      const response = await request(imageUrl.toString(), {
        signal:timeoutSignal(signal, 30000), redirect:'error',
      });
      if (!response.ok) return { error:'image_provider_unavailable', httpStatus:response.status };
      return artworkFromBytes(Buffer.from(await response.arrayBuffer()));
    }

    if (imageProvider === 'minimax') {
      if (!minimaxApiKey) return { error:'image_not_configured' };
      const minimaxModel = model.replace(/^minimax:/, '');
      if (minimaxModel.startsWith('MiniMax-H3-Image')) {
        const response = await request('https://api.minimax.io/v1/images/generations', {
          method:'POST',
          headers:{ authorization:`Bearer ${minimaxApiKey}`, 'content-type':'application/json', accept:'application/json' },
          body:JSON.stringify({
            model:minimaxModel, prompt:prompt.slice(0, 4000), size:dimensions.id,
            n:1, response_format:'url',
          }),
          signal:timeoutSignal(signal, 600000),
        });
        if (!response.ok) return {
          error:response.status === 429 ? 'image_rate_limit' : 'image_provider_unavailable',
          httpStatus:response.status,
          ...(retryAfterSeconds(response) ? { retryAfterSeconds:retryAfterSeconds(response) } : {}),
        };
        const data = await response.json();
        const item = data?.data?.[0];
        if (item?.error) return { error:'image_provider_unavailable' };
        if (typeof item?.url !== 'string') return { error:'invalid_image' };
        const imageUrl = new URL(item.url);
        const allowedHost = ['minimax.io', 'minimaxi.com']
          .some(host => imageUrl.hostname === host || imageUrl.hostname.endsWith(`.${host}`));
        if (imageUrl.protocol !== 'https:' || !allowedHost) return { error:'invalid_image' };
        const imageResponse = await request(imageUrl.toString(), {
          signal:timeoutSignal(signal, 30000), redirect:'error',
        });
        if (!imageResponse.ok) return { error:'image_provider_unavailable', httpStatus:imageResponse.status };
        return artworkFromBytes(Buffer.from(await imageResponse.arrayBuffer()));
      }
      const response = await request('https://api.minimax.io/v1/image_generation', {
        method:'POST',
        headers:{ authorization:`Bearer ${minimaxApiKey}`, 'content-type':'application/json', accept:'application/json' },
        body:JSON.stringify({
          model:minimaxModel, prompt:prompt.slice(0, 1500),
          aspect_ratio:'1:1', response_format:'base64', n:1,
        }),
        signal:timeoutSignal(signal, 120000),
      });
      if (!response.ok) return {
        error:response.status === 429 ? 'image_rate_limit' : 'image_provider_unavailable',
        httpStatus:response.status,
        ...(retryAfterSeconds(response) ? { retryAfterSeconds:retryAfterSeconds(response) } : {}),
      };
      const data = await response.json();
      if (data?.base_resp?.status_code && data.base_resp.status_code !== 0)
        return { error:'image_provider_unavailable' };
      const image = data?.data?.image_base64?.[0];
      return typeof image === 'string' ? artworkFromBase64(image) : { error:'invalid_image' };
    }

    if (!apiToken || !/^[a-f0-9]{32}$/i.test(accountId || '')) return { error:'image_not_configured' };
    const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${model}`;
    const multipart = model.startsWith('@cf/black-forest-labs/flux-2-');
    let body;
    const headers = { authorization:`Bearer ${apiToken}`, accept:'application/json' };
    if (multipart) {
      body = new FormData();
      body.set('prompt', prompt);
      body.set('width', String(dimensions.width));
      body.set('height', String(dimensions.height));
    } else {
      body = JSON.stringify({ prompt });
      headers['content-type'] = 'application/json';
    }
    const response = await request(url, {
      method:'POST', headers, body, signal:timeoutSignal(signal, 120000),
    });
    if (!response.ok) {
      console.error(`Cloudflare Workers AI image request: HTTP ${response.status}`);
      return {
        error:response.status === 429 ? 'image_rate_limit' : 'image_provider_unavailable',
        httpStatus:response.status,
        ...(retryAfterSeconds(response) ? { retryAfterSeconds:retryAfterSeconds(response) } : {}),
      };
    }
    const data = await response.json();
    const image = data?.result?.image;
    if (!data.success || typeof image !== 'string' || image.length > 8_000_000
        || !/^[A-Za-z0-9+/]+={0,2}$/.test(image)) return { error:'invalid_image' };
    return artworkFromBytes(Buffer.from(image, 'base64'));
  } catch (e) {
    if (signal?.aborted || e.name === 'AbortError') return { error:'cancelled' };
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
