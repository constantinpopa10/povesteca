export const DEFAULT_COMIC_TONE = 'bland';

export const COMIC_TONES = [
  {
    id:'bland', ro:'Blând', en:'Gentle',
    descriptionRo:'Calm, cald și încurajator, fără să schimbe faptele.',
    descriptionEn:'Calm, warm and reassuring without changing the facts.',
    textPrompt:'TON BLÂND: în fiecare panou, caption-ul și orice replică trebuie să sune calm, cald și încurajator. Folosește cuvinte liniștite și formulări delicate; nu exagera emoțiile, nu inventa consolare și nu schimba faptele.',
  },
  {
    id:'amuzant', ro:'Amuzant', en:'Funny',
    descriptionRo:'Umor prietenos în textul fiecărui panou, fără întâmplări inventate.',
    descriptionEn:'Friendly humor in every panel’s text, without inventing events.',
    textPrompt:'TON AMUZANT: scrie caption-ul fiecărui panou și replicile cu umor prietenos, prin observații jucăușe sau formulări neașteptate susținute de scena reală. Nu inventa glume, acțiuni, reacții sau replici atribuite personajelor.',
  },
  {
    id:'aventuros', ro:'Aventuros', en:'Adventurous',
    descriptionRo:'Ritm alert și curiozitate în fiecare panou, păstrând acțiunea reală.',
    descriptionEn:'A lively pace and curiosity in every panel, preserving the real action.',
    textPrompt:'TON AVENTUROS: caption-ul fiecărui panou trebuie să aibă ritm vioi și să scoată în evidență pasul următor, descoperirea sau obstacolul care există cu adevărat în transcriere. Replicile sunt scurte și energice. Nu inventa pericole, mize ori acțiuni.',
  },
  {
    id:'misterios', ro:'Misterios', en:'Mysterious',
    descriptionRo:'Curiozitate și suspans ușor, fără secrete sau răsturnări inventate.',
    descriptionEn:'Curiosity and gentle suspense, without invented secrets or twists.',
    textPrompt:'TON MISTERIOS: fiecare caption trebuie să creeze curiozitate blândă despre următorul detaliu deja prezent în poveste; folosește pauze sau întrebări numai când sunt firești. Replicile păstrează aceeași curiozitate. Nu inventa secrete, indicii, pericole sau răsturnări de situație.',
  },
  {
    id:'poetic', ro:'Poetic', en:'Poetic',
    descriptionRo:'Ritm și imagini expresive, legate numai de detaliile din transcriere.',
    descriptionEn:'Expressive rhythm and imagery grounded only in the transcript.',
    textPrompt:'TON POETIC: caption-ul fiecărui panou folosește ritm atent și formulări expresive, ancorate în obiecte, sunete, culori sau gesturi menționate efectiv în transcriere. Replicile rămân firești. Nu inventa comparații bazate pe fapte inexistente, simboluri sau morală.',
  },
];

const toneById = new Map(COMIC_TONES.map(tone => [tone.id, tone]));

export function getComicTone(id) {
  return toneById.get(id) || toneById.get(DEFAULT_COMIC_TONE);
}

export function isComicTone(id) {
  return toneById.has(id);
}
