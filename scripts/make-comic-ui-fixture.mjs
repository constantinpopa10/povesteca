import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const dir = path.join(process.env.LOCALAPPDATA, 'Temp', 'opencode', 'povesteca-comic-ui-test');
await mkdir(dir, { recursive:true });
const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 480"><rect width="640" height="480" fill="#e5af67"/><circle cx="320" cy="230" r="100" fill="#fff4d0"/></svg>';
const panel = {
  scene:'Copilul privește florile.', alt:'Copil într-o grădină cu flori.',
  caption:'O rază de soare luminează grădina.', dialogue:['Ce frumos!'],
  artwork:'data:image/svg+xml,' + encodeURIComponent(svg),
};
const comic = {
  storyId:'trandafirii', storyTitle:'Trandafirii', status:'complete',
  pages:Array.from({ length:4 }, () => ({ panels:Array.from({ length:4 }, () => ({ ...panel })) })),
  createdAt:Date.now(), updatedAt:Date.now(),
};
await writeFile(path.join(dir, 'comics.json'), JSON.stringify({ trandafirii:comic }));
console.log(dir);
