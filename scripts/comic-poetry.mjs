export const POETRY_WRITER_PROMPT = `Ești poet român de literatură pentru copii. Reformulează numai textul din câmpul meaning ca un distih: două versuri scurte, cu rimă clară, română firească și ritm plăcut. Alege întâi o pereche de cuvinte care rimează și se potrivesc ideii, apoi construiește versurile. Păstrează sensul, intenția și vorbitorul; nu inventa fapte.
Exemplu de procedeu pentru sensul „Copilul își caută mingea”: „Unde-i mingea? Am pierdut-o!\\nSpune-mi, oare ai văzut-o?” Folosește cuvinte și rimă potrivite textului primit, nu copia exemplul.
Alte modele de construcție, nu texte de copiat:
- răspunsul „N-am mere.” → „N-am mere de arătat,\\nNici un măr de păstrat.”
- narațiunea „Copila tace la geam și privește un joc pe care nu-l știe.” → „La geam, copila stă tăcută,\\nPrivind o joacă neștiută.” Nu schimba faptele pentru a copia un exemplu.
Pentru field=caption păstrează NARAȚIUNEA la persoana a treia; nu o transforma in replica altcuiva. Pentru dialogue păstrează numai intenția acelui vorbitor.
Contextul este doar ca să înțelegi scena; nu adăuga replicile altor vorbitori. Nu lua cuvintele din sursă drept finaluri obligatorii. Poți folosi adresări firești și poți relua aceeași idee, fără fapte noi.
Nu explica. Returnează numai JSON {"text":"primul vers\\nal doilea vers"}. Respectă maxCharacters, inclusiv newline. Dacă primești previousDraft și issues, corectează concret problemele, nu repeta varianta respinsă.`;

const isDistich = text => typeof text === 'string'
  && text.trim().split(/\r?\n/).filter(line => line.trim()).length === 2;
const validVerse = (text, field) => typeof text === 'string'
  && isDistich(text) && text.length <= (field === 'caption' ? 240 : 120);

// The writer attempts verse per field; there is no separate poetry reviewer.
// Fields that never produce a structurally valid distich keep their original text.
export async function rewritePoetry({ panels, send, signal, maxAttempts = 3 }) {
  const attempts = [];
  const rewritten = [];
  for (let index = 0; index < panels.length; index++) {
    const source = panels[index];
    const fields = [{ field:'caption', meaning:source.caption, maxCharacters:240 },
      ...source.dialogue.map((meaning, line) => ({ field:`dialogue[${line + 1}]`, meaning, maxCharacters:120 }))];
    const results = new Map(fields.map(field => [field.field, {
      text:field.field === 'caption' ? source.caption
        : source.dialogue[Number(field.field.replace(/^dialogue\[|\]$/g, '')) - 1],
      kept:true,
    }]));
    for (const field of fields) {
      let previousDraft, issues = [];
      for (let revision = 1; revision <= maxAttempts; revision++) {
        if (signal?.aborted) return { error:'cancelled' };
        const response = await send('tone-rewrite', [
          { role:'system', content:POETRY_WRITER_PROMPT },
          { role:'user', content:JSON.stringify({ panel:index + 1, ...field, context:source.scene,
            ...(previousDraft ? { previousDraft, issues } : {}) }) },
        ]);
        if (signal?.aborted || response.error === 'cancelled') return { error:'cancelled' };
        const text = response.parsed?.text;
        if (response.error || response.diagnostic?.reason === 'response_truncated' || !validVerse(text, field.field)) {
          issues.push({
            reason:response.error || response.diagnostic?.reason === 'response_truncated'
              ? 'poetry_writer_unavailable' : 'invalid_verse_structure',
            detail:response.diagnostic?.reason || response.error || undefined,
          });
          if (typeof text === 'string') previousDraft = text;
        } else {
          results.set(field.field, { text, kept:false });
          attempts.push({ attempt:revision, firstPanel:index + 1, lastPanel:index + 1, field:field.field,
            reason:'accepted' });
          break;
        }
        if (revision === maxAttempts) attempts.push({ attempt:revision, firstPanel:index + 1,
          lastPanel:index + 1, field:field.field, reason:'kept_original',
          ...(issues.at(-1) ? { issues:[issues.at(-1)] } : {}) });
      }
    }
    const caption = results.get('caption');
    rewritten.push({ ...source, caption:caption.text.trim(),
      dialogue:source.dialogue.map((_, line) => results.get(`dialogue[${line + 1}]`).text.trim()) });
  }
  return { panels:rewritten, diagnostic:{ attempts } };
}
