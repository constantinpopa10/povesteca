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
  {
    id:'gouasa', ro:'Guașă de poveste', en:'Gouache storybook',
    descriptionRo:'Culori opace, tușe vizibile și forme pictate.',
    descriptionEn:'Opaque colors, visible brushstrokes and painted shapes.',
    textPrompt:'Folosește imagini concrete și calde, în fraze line. Nu adăuga comparații sau fapte care nu apar în transcriere.',
    imagePrompt:'Children’s storybook illustration painted in opaque gouache, rich matte color, visible confident brushstrokes and clear shapes. Preserve the exact scene, characters and action; no text.',
  },
  {
    id:'plastilina', ro:'Lut și plastilină', en:'Modelled clay',
    descriptionRo:'Personaje rotunjite, ca modelate cu mâna.',
    descriptionEn:'Rounded characters with a hand-modelled look.',
    textPrompt:'Alege verbe vii și replici scurte, firești. Păstrează întâmplările în ordinea lor și nu inventa acțiuni.',
    imagePrompt:'Child-friendly hand-modelled clay illustration, rounded sculpted forms, gentle fingerprints and tactile matte clay. Keep the exact characters, setting and action; no added props, text or lettering.',
  },
  {
    id:'miniaturi', ro:'Jucării în miniatură', en:'Toy diorama',
    descriptionRo:'Scene ca niște machete cu figurine și decoruri mici.',
    descriptionEn:'Story scenes staged as small toy-set miniatures.',
    textPrompt:'Povestește clar, ca o succesiune de momente scurte. Nu transforma personajele în jucării și nu inventa întâmplări.',
    imagePrompt:'A carefully lit miniature toy-set diorama illustrating the exact children’s story scene, with small handcrafted figures and scale scenery. Preserve the original characters and action; no packaging, labels, text or unrelated toys.',
  },
  {
    id:'pixel', ro:'Pixel art', en:'Pixel art',
    descriptionRo:'Desen din pătrățele, cu paletă simplă.',
    descriptionEn:'Blocky pixel shapes with a compact color palette.',
    textPrompt:'Folosește propoziții scurte și clare, cu ritm vioi. Nu adăuga termeni de joc sau detalii care lipsesc din poveste.',
    imagePrompt:'Friendly children’s pixel-art illustration with crisp square pixels, a limited bright palette and readable silhouettes. Show only the exact story scene and action; no game interface, text, icons or extra objects.',
  },
  {
    id:'cerate', ro:'Creioane cerate', en:'Wax crayons',
    descriptionRo:'Linii groase, culori cerate și hârtie cu textură.',
    descriptionEn:'Broad waxy strokes on lightly textured paper.',
    textPrompt:'Scrie simplu și expresiv, atent la gesturile descrise. Nu inventa comparații, emoții sau detalii.',
    imagePrompt:'Warm children’s illustration drawn with broad wax-crayon strokes, layered color and lightly textured paper. Keep characters, setting and action faithful to the story; no text or unrelated details.',
  },
  {
    id:'vitraliu', ro:'Vitraliu colorat', en:'Stained glass',
    descriptionRo:'Forme luminoase, despărțite de contururi ferme.',
    descriptionEn:'Bright glass-like shapes divided by bold outlines.',
    textPrompt:'Păstrează un ton luminos și limpede. Nu adăuga simboluri, morală sau fapte care nu sunt în transcriere.',
    imagePrompt:'Child-friendly stained-glass-inspired illustration, luminous colored panes separated by bold dark leading, with a clear readable composition. Depict only the story’s exact characters and action; no religious symbols, lettering or extra objects.',
  },
  {
    id:'pasla', ro:'Poveste cusută', en:'Felt and stitching',
    descriptionRo:'Personaje din pâslă, cu cusături vizibile.',
    descriptionEn:'Soft felt characters with visible stitched details.',
    textPrompt:'Folosește o voce apropiată și blândă, cu propoziții scurte. Rămâi la gesturile și emoțiile susținute de poveste.',
    imagePrompt:'A handmade children’s story illustration made from soft felt appliqué, visible neat stitches and layered fabric shapes. Preserve the exact story scene, characters and action; no extra decorations or text.',
  },
  {
    id:'popup', ro:'Carte pop-up', en:'Pop-up book',
    descriptionRo:'Straturi de hârtie care se ridică în relief.',
    descriptionEn:'Layered paper scenes that rise in relief.',
    textPrompt:'Descrie câte un moment clar în fiecare caption, cu limbaj simplu. Nu adăuga decoruri sau întâmplări.',
    imagePrompt:'A children’s pop-up picture-book scene built from layered folded paper, with gentle depth and clean cut edges. Show the exact story moment and characters; no visible writing, labels or extra elements.',
  },
  {
    id:'animatie', ro:'Desen animat clasic', en:'Classic cartoon',
    descriptionRo:'Contururi ferme, expresii clare și umbre simple.',
    descriptionEn:'Bold outlines, clear expressions and simple shading.',
    textPrompt:'Păstrează dialogul natural și scurt, iar narațiunea limpede. Nu inventa replici sau efecte sonore.',
    imagePrompt:'Classic hand-drawn children’s cartoon frame, clean bold outlines, expressive but natural faces, simple cel shading and bright colors. Keep the exact characters and action; no speech bubbles, lettering or sound effects.',
  },
  {
    id:'art-nouveau', ro:'Art Nouveau', en:'Art Nouveau',
    descriptionRo:'Linii curbe elegante și ornamente discrete.',
    descriptionEn:'Elegant flowing lines and restrained decorative details.',
    textPrompt:'Alege fraze line și imagini concrete, cu o muzicalitate discretă. Nu adăuga simboluri sau detalii care lipsesc din poveste.',
    imagePrompt:'Children’s storybook illustration with Art Nouveau flowing outlines, graceful curves and restrained decorative framing. Keep the story’s exact characters, setting and action central; avoid added motifs, text or unrelated plants and objects.',
  },
  {
    id:'minecraft', ro:'Stil Minecraft', en:'Minecraft style',
    descriptionRo:'Personaje și decoruri din cuburi, cu texturi pixelate.',
    descriptionEn:'Blocky characters and scenery with pixelated textures.',
    textPrompt:'Povestește clar, cu propoziții scurte și acțiuni din transcriere. Nu adăuga personaje, obiecte sau întâmplări din joc.',
    imagePrompt:'Minecraft video game screenshot aesthetic: the WHOLE image is a 3D world built from hard-edged cubes and rectangular blocks with low-resolution square pixel textures. Every character has a cubic head, flat pixel face, rectangular torso, straight cuboid arms and legs; animals, clothing, objects, plants, buildings and ground are also visibly block-shaped and pixel-textured. Orthogonal edges, simple block geometry, no smooth curved 3D cartoon characters, no rounded faces or limbs, no realistic textures. Convert the scene and continuity descriptions into these block shapes while preserving the original identities, colors, clothing, objects and action. No game characters, interface, lettering or unrelated props.',
  },
  {
    id:'super-mario', ro:'Stil Super Mario', en:'Super Mario style',
    descriptionRo:'Forme rotunjite, culori vesele și aspect de joc 3D.',
    descriptionEn:'Rounded shapes, cheerful colors and a 3D game look.',
    textPrompt:'Folosește propoziții scurte și vesele, urmărind întâmplările din transcriere. Nu adăuga personaje, obiecte sau aventuri din joc.',
    imagePrompt:'Super Mario 3D platform video game screenshot aesthetic: the entire scene uses polished Nintendo-style 3D game graphics, bright saturated primary colors, soft rounded sculpted forms, simple smooth materials, big expressive eyes, playful proportions, crisp silhouettes, cheerful daylight and clear colorful game-world scenery. Characters, objects and environment all share this cohesive stylized 3D game look; no pixels, voxel blocks, realistic photography, painterly brushwork or generic storybook illustration. Adapt the story’s own characters, clothing, objects, setting and action to this visual style without adding Mario, game characters, game interface, lettering or unrelated props.',
  },
  {
    id:'real-world', ro:'Lumea reală', en:'Real world',
    descriptionRo:'Imagini generate cu aspect de fotografie, cu oameni și decoruri realiste.',
    descriptionEn:'AI-generated images with a photographic look and realistic people and settings.',
    textPrompt:'Povestește clar și natural, păstrând personajele și întâmplările. Nu transforma personajele fantastice în oameni și nu adăuga fapte.',
    imagePrompt:'Photorealistic live-action photograph of the exact story scene, with natural light, realistic materials, lifelike faces, authentic textures and believable physical surroundings. Render every character, animal, object and setting as if photographed in the real world, with appropriate realistic practical effects for fantastical elements. Preserve each character’s identity, species, clothing, colors and action, including imaginary creatures; do not replace them with humans or invent unrelated objects or events. Child-friendly, no graphic violence. No cartoons, animation, illustration, painting, anime, doll-like characters, 3D render, text or watermark.',
  },
];

export const comicStyleById = new Map(COMIC_STYLES.map(style => [style.id, style]));
export const isComicStyle = value => comicStyleById.has(value);
export const getComicStyle = value => comicStyleById.get(value) || comicStyleById.get(DEFAULT_COMIC_STYLE);
export const DEFAULT_COMIC_STYLE_PROMPTS = Object.freeze(Object.fromEntries(COMIC_STYLES.map(style => [
  style.id, { text:style.textPrompt, image:style.imagePrompt },
])));
