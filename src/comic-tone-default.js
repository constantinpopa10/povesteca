import { COMIC_TONES, DEFAULT_COMIC_TONE } from './comic-tones.js';

// The tone used for a new generation: the administration's default, or the app default.
export function pickComicToneId(settings = {}, tones = COMIC_TONES) {
  return tones.some(tone => tone.id === settings.defaultComicTone)
    ? settings.defaultComicTone : DEFAULT_COMIC_TONE;
}
