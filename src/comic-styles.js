// One choice guides the script, artwork prompt and presentation of every panel.
export const DEFAULT_COMIC_STYLE = 'acuarela';

export const COMIC_STYLES = [
  {
    id:'acuarela', ro:'Acuarelă de poveste', en:'Watercolor storybook',
    descriptionRo:'Blândă, pictată și luminoasă.',
    descriptionEn:'Soft, hand-painted and warm.',
    textPrompt:'Păstrează o voce de poveste ilustrată, caldă și limpede. Alege formulări blânde, imagini concrete și replici scurte. Lasă evenimentele să curgă firesc.',
    imagePrompt:'Warm hand-painted watercolor storybook art, soft paper texture, gentle colors and clear expressive characters.',
  },
  {
    id:'balon', ro:'Gânduri în baloane', en:'Thought-bubble classic',
    descriptionRo:'Narațiune scurtă și gânduri personale în baloane.',
    descriptionEn:'Brief narration with personal thoughts in bubbles.',
    textPrompt:'Folosește structura clasică de bandă desenată: caption-ul povestește pe scurt, iar dialogue conține numai replici rostite ori gânduri interioare scurte, firești, la persoana întâi. Nu transforma narațiunea în dialog și nu repeta caption-ul.',
    imagePrompt:'Classic children’s comic-book illustration, clean ink outlines, bright printed colors, simple panel composition. Leave clear open space near the characters for thought bubbles added by the app; do not draw any text or bubbles.',
  },
  {
    id:'dinamic', ro:'Aventură dinamică', en:'Dynamic adventure',
    descriptionRo:'Acțiune clară, unghiuri energice și verbe vii.',
    descriptionEn:'Clear action, energetic framing and vivid verbs.',
    textPrompt:'Pune în prim-plan mișcarea și schimbările de ritm susținute de poveste. Folosește verbe active și replici scurte, expresive; nu inventa acțiune sau pericol.',
    imagePrompt:'Dynamic children’s graphic-novel illustration, lively but readable camera angles, expressive poses, crisp shapes and energetic composition. Keep the exact action gentle and age-appropriate.',
  },
  {
    id:'manga', ro:'Manga pentru copii', en:'Children’s manga',
    descriptionRo:'Expresii vii și ritm de aventură prietenoasă.',
    descriptionEn:'Expressive faces and a friendly adventure rhythm.',
    textPrompt:'Folosește ritm de manga pentru copii: reacții vizibile, surpriză și emoții exprimate simplu. Păstrează replicile scurte și naturale, fără clișee sau efecte inventate.',
    imagePrompt:'Child-friendly manga illustration, expressive faces, clean confident linework, gentle cel shading and readable poses. No exaggerated danger, violence, lettering or symbols.',
  },
  {
    id:'colaj', ro:'Colaj din hârtie', en:'Cut-paper collage',
    descriptionRo:'Forme decupate, culori și texturi de hârtie.',
    descriptionEn:'Cut shapes, layered colors and paper texture.',
    textPrompt:'Povestește simplu și senzorial, cu atenție la forme, culori și obiectele vizibile în transcriere. Nu adăuga comparații sau detalii care nu sunt susținute.',
    imagePrompt:'Whimsical children’s picture-book art made from layered cut-paper shapes, tactile paper grain, bold friendly colors and clear silhouettes.',
  },
  {
    id:'creion', ro:'Creion și culoare', en:'Pencil and color',
    descriptionRo:'Desen expresiv, intim și apropiat de schiță.',
    descriptionEn:'Expressive, intimate, sketch-like drawings.',
    textPrompt:'Alege o voce apropiată și observatoare. Surprinde gesturile mici și emoțiile pe care textul le arată, prin propoziții scurte și delicate.',
    imagePrompt:'Tender children’s book illustration with visible colored-pencil strokes, lightly sketched outlines, warm paper and restrained soft colors.',
  },
  {
    id:'retro', ro:'Bandă desenată retro', en:'Vintage comic print',
    descriptionRo:'Contururi ferme și culori tipărite, cu aer clasic.',
    descriptionEn:'Bold outlines and classic printed colors.',
    textPrompt:'Folosește povestire directă, ritmată și ușor jucăușă, ca într-o bandă desenată clasică. Replicile sunt scurte; nu inventa expresii de epocă sau efecte sonore.',
    imagePrompt:'Vintage children’s comic print, bold clean outlines, limited cheerful ink palette, subtle halftone texture and balanced panels. No lettering, labels or sound effects.',
  },
  {
    id:'plat', ro:'Forme simple', en:'Flat shapes',
    descriptionRo:'Ilustrații clare, grafice, ușor de urmărit.',
    descriptionEn:'Clear graphic illustrations that are easy to follow.',
    textPrompt:'Folosește fraze limpezi și concise. Fiecare caption descrie un singur moment, iar fiecare replică aduce o informație sau o emoție nouă.',
    imagePrompt:'Modern flat-color children’s illustration, simple geometric shapes, a small harmonious palette, strong readable silhouettes and uncluttered backgrounds.',
  },
  {
    id:'gravura', ro:'Gravură de basm', en:'Fairy-tale woodcut',
    descriptionRo:'Textură de gravură și atmosferă de carte veche.',
    descriptionEn:'Storybook engraving texture and an old-book mood.',
    textPrompt:'Păstrează tonul de basm rostit, cu imagini concrete și o muzicalitate discretă. Nu adăuga formule magice, personaje sau morală care lipsesc din poveste.',
    imagePrompt:'Whimsical children’s fairy-tale engraving, fine hand-cut line texture, warm cream paper and restrained storybook colors; gentle rather than dark.',
  },
  {
    id:'somn', ro:'Poveste de seară', en:'Gentle bedtime',
    descriptionRo:'Ritm liniștit, culori domoale și imagini calme.',
    descriptionEn:'Unhurried narration, muted colors and calm scenes.',
    textPrompt:'Păstrează un ritm liniștit și reconfortant, cu propoziții line și replici blânde. Nu schimba ordinea sau rezultatul întâmplărilor și nu adormi artificial povestea.',
    imagePrompt:'Calm bedtime picture-book illustration, muted twilight colors, soft edges, gentle light and peaceful readable composition.',
  },
];

export const comicStyleById = new Map(COMIC_STYLES.map(style => [style.id, style]));
export const isComicStyle = value => comicStyleById.has(value);
export const getComicStyle = value => comicStyleById.get(value) || comicStyleById.get(DEFAULT_COMIC_STYLE);
export const DEFAULT_COMIC_STYLE_PROMPTS = Object.freeze(Object.fromEntries(COMIC_STYLES.map(style => [
  style.id, { text:style.textPrompt, image:style.imagePrompt },
])));
