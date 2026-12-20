import { COMIC_STYLES } from './comic-styles.js';

// One choice shapes every clip of a story video: its prompt goes in front of each scene.
// The video styles are the same list as the comic artwork styles, so a story looks the
// same in both activities; the image direction doubles as the look of the animated clip.
// The prompts are in English because the video models are prompted in English.
export const DEFAULT_VIDEO_STYLE = 'acuarela';

export const VIDEO_STYLES = COMIC_STYLES.map(style => Object.freeze({
  id:style.id, ro:style.ro, en:style.en,
  descriptionRo:style.descriptionRo, descriptionEn:style.descriptionEn,
  videoPrompt:style.imagePrompt,
}));

export const DEFAULT_VIDEO_STYLE_PROMPTS = Object.freeze(Object.fromEntries(
  VIDEO_STYLES.map(style => [style.id, style.videoPrompt])));

export function isVideoStyle(id) {
  return VIDEO_STYLES.some(style => style.id === id);
}

export function getVideoStyle(id) {
  return VIDEO_STYLES.find(style => style.id === id)
    || VIDEO_STYLES.find(style => style.id === DEFAULT_VIDEO_STYLE);
}
