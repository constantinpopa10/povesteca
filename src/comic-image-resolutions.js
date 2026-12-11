export const COMIC_IMAGE_RESOLUTIONS = Object.freeze([
  { id:'1024x1024', width:1024, height:1024, label:'1024 × 1024 px' },
  { id:'1024x768', width:1024, height:768, label:'1024 × 768 px · 4:3' },
  { id:'768x576', width:768, height:576, label:'768 × 576 px · 4:3' },
  { id:'512x384', width:512, height:384, label:'512 × 384 px · 4:3' },
  { id:'384x288', width:384, height:288, label:'384 × 288 px · 4:3' },
  { id:'256x192', width:256, height:192, label:'256 × 192 px · foarte mic' },
]);

export const DEFAULT_COMIC_IMAGE_RESOLUTION = '1024x1024';

export function isComicImageResolution(id) {
  return COMIC_IMAGE_RESOLUTIONS.some(item => item.id === id);
}

export function getComicImageResolution(id) {
  return COMIC_IMAGE_RESOLUTIONS.find(item => item.id === id)
    || COMIC_IMAGE_RESOLUTIONS.find(item => item.id === DEFAULT_COMIC_IMAGE_RESOLUTION);
}
