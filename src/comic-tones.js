export const DEFAULT_COMIC_TONE = 'bland';

export const COMIC_TONES = [
  {
    id:'bland', ro:'Blând', en:'Gentle',
    descriptionRo:'Calm, cald și încurajator, fără să schimbe faptele.',
    descriptionEn:'Calm, warm and reassuring without changing the facts.',
    textPrompt:'TON BLÂND: în fiecare panou, caption-ul și orice replică trebuie să sune calm, cald și încurajator. Folosește cuvinte liniștite și formulări delicate; nu exagera emoțiile, nu inventa consolare și nu schimba faptele.',
    imagePrompt:'Use calm, warm light and reassuring colors. Keep expressions natural and depict only the action and objects actually present in the scene.',
  },
  {
    id:'amuzant', ro:'Amuzant', en:'Funny',
    descriptionRo:'Umor prietenos în textul fiecărui panou, fără întâmplări inventate.',
    descriptionEn:'Friendly humor in every panel’s text, without inventing events.',
    textPrompt:'TON AMUZANT: fiecare caption și fiecare replică existentă trebuie să aibă umor prietenos, recognoscibil în formulare și ritm. Reformulează replicile neutre, inclusiv citatele, păstrând sensul și faptele; nu le copia verbatim. Umorul vine din alegerea cuvintelor și din detaliile reale ale scenei, nu din glume, acțiuni, reacții, fapte sau replici noi.',
    imagePrompt:'Use friendly, bright colors and lightly playful framing. Do not invent jokes, funny expressions, poses, props, or actions.',
  },
  {
    id:'aventuros', ro:'Aventuros', en:'Adventurous',
    descriptionRo:'Ritm alert și curiozitate în fiecare panou, păstrând acțiunea reală.',
    descriptionEn:'A lively pace and curiosity in every panel, preserving the real action.',
    textPrompt:'TON AVENTUROS: caption-ul fiecărui panou trebuie să aibă ritm vioi și să scoată în evidență pasul următor, descoperirea sau obstacolul care există cu adevărat în transcriere. Replicile sunt scurte și energice. Nu inventa pericole, mize ori acțiuni.',
    imagePrompt:'Use energetic but readable framing and lively colors. Show only the real action; do not add danger, obstacles, or dramatic events.',
  },
  {
    id:'misterios', ro:'Misterios', en:'Mysterious',
    descriptionRo:'Curiozitate și suspans ușor, fără secrete sau răsturnări inventate.',
    descriptionEn:'Curiosity and gentle suspense, without invented secrets or twists.',
    textPrompt:'TON MISTERIOS: fiecare caption trebuie să creeze curiozitate blândă despre următorul detaliu deja prezent în poveste; folosește pauze sau întrebări numai când sunt firești. Replicile păstrează aceeași curiozitate. Nu inventa secrete, indicii, pericole sau răsturnări de situație.',
    imagePrompt:'Use gentle shadows, quiet lighting, and a curious atmosphere without hiding the main action. Add no clues, secrets, or objects not named in the scene.',
  },
  {
    id:'poetic', ro:'Poetic', en:'Poetic',
    descriptionRo:'Narațiunea și replicile sunt scrise în versuri cu rimă.',
    descriptionEn:'Narration and dialogue are written as rhyming verse.',
    textPrompt:'TON POETIC: scrie fiecare caption și fiecare replică existentă în cel puțin două versuri scurte, separate prin \\n în JSON, cu rimă firească între ultimele cuvinte ale versurilor. Fiecare caption și fiecare replică trebuie să rimeze de sine stătător. Păstrează înțelesul, faptele și vocea personajelor, cu română corectă și firească; nu inventa fapte doar pentru rimă.',
    imagePrompt:'Use a lyrical, gentle mood with expressive but natural light and color. Convey only emotions and details supported by the scene; add no symbolic objects.',
  },
  {
    id:'jucaus', ro:'Jucăuș', en:'Playful',
    descriptionRo:'Energie și expresii vesele, fără gaguri sau obiecte inventate.',
    descriptionEn:'Cheerful energy and expressions, without invented gags or props.',
    textPrompt:'TON JUCĂUȘ: folosește formulări vioaie și un ritm vesel în fiecare caption și replică, bazate pe ce se întâmplă efectiv. Păstrează firescul și nu inventa glume, gesturi sau replici.',
    imagePrompt:'Use lively, cheerful colors, friendly expressions, and light energetic framing. Do not invent props, gestures, events, or characters.',
  },
  {
    id:'duios', ro:'Duios', en:'Tender',
    descriptionRo:'Căldură și apropiere, susținute de relațiile din poveste.',
    descriptionEn:'Warmth and closeness grounded in the relationships in the story.',
    textPrompt:'TON DUIOS: scrie fiecare caption și replică cu căldură și apropiere, numai dacă scena susține aceste emoții. Nu exagera sentimentele și nu inventa afecțiune sau relații.',
    imagePrompt:'Use warm soft light and gentle colors to convey tenderness only where supported by the scene. Keep expressions natural and add no new interaction.',
  },
  {
    id:'curajos', ro:'Curajos', en:'Courageous',
    descriptionRo:'Hotărâre și încredere în acțiunile deja prezente.',
    descriptionEn:'Resolve and confidence in actions already present.',
    textPrompt:'TON CURAJOS: subliniază hotărârea, inițiativa sau încrederea numai când sunt arătate în transcriere. Nu inventa pericole, victorii, obstacole sau fapte eroice.',
    imagePrompt:'Emphasize confident posture and clear purposeful composition only when the scene supports them. Do not invent danger, heroic action, or dramatic props.',
  },
  {
    id:'fermecat', ro:'Fermecat', en:'Enchanted',
    descriptionRo:'O atmosferă de basm, fără magie adăugată poveștii.',
    descriptionEn:'A fairytale atmosphere without adding magic to the story.',
    textPrompt:'TON FERMECAT: folosește un ritm și cuvinte care dau poveștii o atmosferă de basm, dar nu transforma obiectele sau întâmplările în magie dacă transcrierea nu spune asta.',
    imagePrompt:'Use a softly enchanting color palette and gentle light while depicting only the literal people, objects, and actions in the scene. No added magic, sparkles, or fantasy objects unless explicitly present.',
  },
  {
    id:'intelept', ro:'Înțelept', en:'Thoughtful',
    descriptionRo:'Un ton așezat, atent la alegerile și învățămintele explicite.',
    descriptionEn:'A reflective tone attentive to choices and lessons explicitly present.',
    textPrompt:'TON REFLEXIV: folosește un ton așezat și observații scurte despre alegerile personajelor, doar când transcrierea le arată limpede. Nu inventa concluzii, lecții sau morală.',
    imagePrompt:'Use a calm, thoughtful composition and restrained colors. Do not add symbols, visual metaphors, or moralizing imagery absent from the described scene.',
  },
];

const toneById = new Map(COMIC_TONES.map(tone => [tone.id, tone]));

export function getComicTone(id) {
  return toneById.get(id) || toneById.get(DEFAULT_COMIC_TONE);
}

export function isComicTone(id) {
  return toneById.has(id);
}
