// One choice shapes every clip of a story video: its prompt goes in front of each scene.
// The prompts are in English because the video models are prompted in English, like the comic artwork.
export const DEFAULT_VIDEO_STYLE = 'acuarela';

export const VIDEO_STYLES = [
  {
    id:'acuarela', ro:'Acuarelă de poveste', en:'Watercolor storybook',
    descriptionRo:'Blândă, pictată și luminoasă.',
    descriptionEn:'Soft, hand-painted and warm.',
    videoPrompt:'Warm hand-painted watercolor storybook animation, soft paper texture, gentle colors, slow smooth brush-like motion, clear expressive characters.',
  },
  {
    id:'animatie', ro:'Desen animat clasic', en:'Classic cartoon',
    descriptionRo:'Contururi curate și culori vii, ca în desenele animate de demult.',
    descriptionEn:'Clean outlines and bright colors, like the cartoons of old.',
    videoPrompt:'Classic hand-drawn 2D children’s cartoon animation, clean bold outlines, simple cel shading, bright colors, smooth natural motion, stable character designs. No speech bubbles, lettering or sound-effect text.',
  },
  {
    id:'plastilina', ro:'Lut și plastilină', en:'Modelled clay',
    descriptionRo:'Personaje modelate din lut, cu mișcare puțin cadru cu cadru.',
    descriptionEn:'Clay-modelled characters with slightly frame-by-frame movement.',
    videoPrompt:'Stop-motion claymation for children, hand-modelled rounded clay characters and props, visible fingerprints, matte clay texture, slight frame-by-frame movement, soft studio light.',
  },
  {
    id:'colaj', ro:'Colaj din hârtie', en:'Cut-paper collage',
    descriptionRo:'Forme decupate din hârtie, așezate în straturi.',
    descriptionEn:'Layered shapes cut from paper.',
    videoPrompt:'Cut-paper collage stop-motion animation, layered paper shapes, visible paper grain, bold friendly colors, gentle movement of paper pieces.',
  },
  {
    id:'manga', ro:'Manga pentru copii', en:'Children’s manga',
    descriptionRo:'Expresii vii și linii sigure, în ritm de aventură prietenoasă.',
    descriptionEn:'Expressive faces and confident lines in a friendly adventure rhythm.',
    videoPrompt:'Child-friendly anime-style 2D animation, clean confident linework, expressive faces, gentle cel shading, readable poses, smooth motion. No exaggerated danger, lettering or symbols.',
  },
  {
    id:'retro', ro:'Bandă desenată retro', en:'Vintage comic print',
    descriptionRo:'Contururi ferme și culori tipărite, cu aer clasic.',
    descriptionEn:'Bold outlines and classic printed colors.',
    videoPrompt:'Vintage children’s comic-print animation, bold clean outlines, limited cheerful ink palette, subtle halftone texture, steady simple motion. No lettering, labels or sound effects.',
  },
  {
    id:'pixel', ro:'Pixel art', en:'Pixel art',
    descriptionRo:'Pixeli pătrați și culori puține, ca în jocurile vechi.',
    descriptionEn:'Square pixels and few colors, like the old games.',
    videoPrompt:'Pixel-art animation for children, crisp square pixels, limited bright palette, readable silhouettes, simple retro game-like motion. No game interface, text or icons.',
  },
  {
    id:'miniaturi', ro:'Jucării în miniatură', en:'Toy diorama',
    descriptionRo:'O lume mică din jucării, filmată ca în stop-motion.',
    descriptionEn:'A small world of toys, filmed like stop-motion.',
    videoPrompt:'Miniature toy-set diorama filmed like a stop-motion short, small handcrafted figures and scale scenery, soft practical lighting, shallow depth of field, gentle camera move. No packaging, labels or text.',
  },
  {
    id:'real-world', ro:'Lumea reală', en:'Real world',
    descriptionRo:'Imagini filmate, cu lumină și materiale firești.',
    descriptionEn:'Filmed footage with natural light and materials.',
    videoPrompt:'Photorealistic live-action footage of the exact story scene, natural light, realistic materials, lifelike faces, authentic textures, believable surroundings, gentle natural motion, child-friendly. No cartoons, animation, text or watermark.',
  },
  {
    id:'somn', ro:'Poveste de seară', en:'Gentle bedtime',
    descriptionRo:'Culori domoale și mișcare lină, pentru ascultat seara.',
    descriptionEn:'Muted colors and slow motion, for listening at bedtime.',
    videoPrompt:'Calm bedtime picture-book animation, muted twilight colors, soft edges, gentle light, slow unhurried motion, peaceful readable composition.',
  },
];

export const DEFAULT_VIDEO_STYLE_PROMPTS = Object.freeze(Object.fromEntries(
  VIDEO_STYLES.map(style => [style.id, style.videoPrompt])));

export function isVideoStyle(id) {
  return VIDEO_STYLES.some(style => style.id === id);
}

export function getVideoStyle(id) {
  return VIDEO_STYLES.find(style => style.id === id)
    || VIDEO_STYLES.find(style => style.id === DEFAULT_VIDEO_STYLE);
}
