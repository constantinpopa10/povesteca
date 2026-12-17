import { useEffect, useState } from 'preact/hooks';
import { DICT } from './i18n.js';
import { generatedComicStoryIds, generatedVideoStoryIds } from './activity-availability.js';
import {
  comicStyleLikesFromShared, comicStyleLikesToOps, missingComicStyleLikeOps,
  normalizeComicStyleLikes,
} from './comic-style-likes.js';

// Personal settings remain local; the LAN server may share the library and progress.
const KEY = 'povesteca:v1';
const DEFAULTS = { lang: 'ro', theme: 'clasic', favStories: [], favVersions: [], favPeople: [], favSources: [], favCols: [], history: [], continueHidden: [], pos: {}, votes: {}, lastVoteAt: 0, rate: 1, volume: 100, muted: false, maxAge: 10, ageAsked: false, savedPlayer: null, playerClosed: false, comicStyleLikes:{} };
let saved = {};
try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}

export const state = {
  ...DEFAULTS, ...saved,
  // not persisted
  ratings: {}, ratingsOk: null,
  showActivitiesEarly:false,
  generatedComicStories: [],
  generatedVideoStories: [],
  castAvailable: false,
  castDevices: [],
  news: false, // the "What's new" dialog is open, from the footer or the About page
  details: false, // the catalog's long texts have arrived (loadDetails in data.js)
  searchReady: false, // the search index is built (prepareSearch in data.js)
  filtersReady: false, // the sorted filter lists have arrived (loadBrowse in data.js)
  player: { id: null, status: 'idle', time: 0, duration: 0, sleepAt: 0, sleepEnd: false, night: false, link: 0 },
};
state.comicStyleLikes = normalizeComicStyleLikes(state.comicStyleLikes);
if (!Array.isArray(state.continueHidden)) state.continueHidden = [];
// the oldest age shown, 3 to 10; 10 shows everything (every story is for 10 or younger). 0 was "every age" before 1.32.5
if (!(state.maxAge >= 3 && state.maxAge <= 10)) state.maxAge = 10;
if (!(typeof state.volume === 'number' && Number.isFinite(state.volume) && state.volume >= 0 && state.volume <= 100)) state.volume = 100;
state.volume = Math.round(state.volume);
state.muted = Boolean(state.muted);
// returning visitors who already picked a younger age in Settings don't need to be asked again
if (saved.ageAsked === undefined && saved.maxAge >= 3 && saved.maxAge < 10) state.ageAsked = true;
const subs = new Set();
const PERSIST = Object.keys(DEFAULTS);
let saveTimer;
const SHARED_KEYS = ['favStories', 'favVersions', 'favPeople', 'favSources', 'favCols'];
const QUEUE_KEY = 'povesteca:shared-queue:v1', MIGRATED_KEY = 'povesteca:shared-migrated:v1';
let pending = [], syncing = false, applyingShared = false, sharedDisabled = false, lastOp = 0;
try { pending = JSON.parse(localStorage.getItem(QUEUE_KEY)) || []; } catch {}
const opTime = () => (lastOp = Math.max(Date.now(), lastOp + 1));
function saveQueue() { try { localStorage.setItem(QUEUE_KEY, JSON.stringify(pending)); } catch {} }
function enqueue(op) { pending.push(op); saveQueue(); }
function recordSharedChanges(patch) {
  for (const key of SHARED_KEYS) {
    if (!Array.isArray(patch[key])) continue;
    const old = new Set(state[key]), next = new Set(patch[key]);
    for (const id of next) if (!old.has(id)) enqueue({ type:'favorite', key, id, value:true, at:opTime() });
    for (const id of old) if (!next.has(id)) enqueue({ type:'favorite', key, id, value:false, at:opTime() });
  }
  if (patch.pos) {
    const ids = new Set([...Object.keys(state.pos), ...Object.keys(patch.pos)]);
    for (const id of ids) if (state.pos[id] !== patch.pos[id])
      enqueue({ type:'position', id, value:patch.pos[id] ?? null, at:opTime() });
  }
  if (Array.isArray(patch.history)) {
    if (!patch.history.length && state.history.length) enqueue({ type:'clearHistory', id:'history', at:opTime() });
    else for (const item of patch.history) if (!state.history.some(old => old.id === item.id && old.at === item.at))
      enqueue({ type:'history', id:item.id, at:opTime() });
  }
  if (patch.comicStyleLikes && typeof patch.comicStyleLikes === 'object')
    for (const op of comicStyleLikesToOps(state.comicStyleLikes, patch.comicStyleLikes, opTime))
      enqueue(op);
  if (Array.isArray(patch.continueHidden)) {
    const old = new Set(state.continueHidden || []), next = new Set(patch.continueHidden);
    for (const id of next) if (!old.has(id)) enqueue({ type:'continue', id, value:true, at:opTime() });
    for (const id of old) if (!next.has(id)) enqueue({ type:'continue', id, value:false, at:opTime() });
  }
}
async function syncShared() {
  if (syncing || sharedDisabled) return;
  syncing = true;
  try {
    let response = await fetch('/api/shared', { headers: { accept:'application/json' } });
    if (response.status === 404 || !/json/i.test(response.headers.get('content-type') || '')) { sharedDisabled = true; return; }
    if (!response.ok) throw new Error('shared library unavailable');
    let remote = await response.json();
    for (const op of missingComicStyleLikeOps(state.comicStyleLikes, remote.comicStyleLikes, opTime)) {
      const alreadyQueued = pending.some(item => item.type === op.type
        && item.storyId === op.storyId && item.styleId === op.styleId && item.value === op.value);
      if (!alreadyQueued) enqueue(op);
    }
    if (!localStorage.getItem(MIGRATED_KEY)) {
      for (const key of SHARED_KEYS) for (const id of state[key]) if (!remote.favorites?.[key]?.[id])
        enqueue({ type:'favorite', key, id, value:true, at:opTime() });
      for (const [id, value] of Object.entries(state.pos)) if (Number.isFinite(value) && !remote.positions?.[id])
        enqueue({ type:'position', id, value, at:opTime() });
      for (const item of [...state.history].reverse()) if (item?.id && Number.isFinite(item.at) && item.at > (remote.clearedAt || 0) && !remote.history?.some(h => h.id === item.id))
        enqueue({ type:'history', id:item.id, at:item.at });
      localStorage.setItem(MIGRATED_KEY, '1');
    }
    while (pending.length) {
      const batch = pending.slice(0, 10);
      response = await fetch('/api/shared', { method:'POST', headers:{ 'content-type':'application/json' }, body:JSON.stringify({ ops:batch }) });
      if (!response.ok) throw new Error('shared library save failed');
      remote = await response.json();
      pending.splice(0, batch.length); saveQueue();
    }
    const patch = {};
    for (const key of SHARED_KEYS) patch[key] = Object.entries(remote.favorites?.[key] || {})
      .filter(([, entry]) => entry.value).sort((a, b) => b[1].at - a[1].at).map(([id]) => id);
    patch.pos = Object.fromEntries(Object.entries(remote.positions || {}).filter(([, entry]) => entry.value != null).map(([id, entry]) => [id, entry.value]));
    patch.history = remote.history || [];
    patch.continueHidden = Object.entries(remote.continueHidden || {})
      .filter(([, entry]) => entry.hidden).map(([id]) => id);
    patch.comicStyleLikes = comicStyleLikesFromShared(remote.comicStyleLikes);
    applyingShared = true;
    try { set(patch); } finally { applyingShared = false; }
  } catch { /* keep the local copy and retry later */ }
  finally { syncing = false; }
}
setTimeout(syncShared, 0);
setInterval(syncShared, 10000);
addEventListener('focus', syncShared);

function save() {
  clearTimeout(saveTimer);
  saveTimer = null;
  try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(PERSIST.map((k) => [k, state[k]])))); } catch {}
}
// writes are batched; a change made just before the tab closes or reloads is still saved.
// Only a pending change: an idle tab must not overwrite what another tab saved meanwhile.
addEventListener('pagehide', () => saveTimer && save());

export function set(patch) {
  if (typeof patch === 'function') patch = patch(state);
  if (!applyingShared && Object.keys(patch).some(k =>
    SHARED_KEYS.includes(k) || k === 'pos' || k === 'history' || k === 'comicStyleLikes'))
    recordSharedChanges(patch);
  Object.assign(state, patch);
  subs.forEach((f) => f());
  if (!Object.keys(patch).some((k) => PERSIST.includes(k))) return; // ratings, player: nothing to save
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 300);
  if (!applyingShared && pending.length) void syncShared();
}
export const setPlayer = (patch) => set({ player: { ...state.player, ...patch } });

export function useStore() {
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force((n) => n + 1);
    subs.add(f);
    return () => subs.delete(f);
  }, []);
  return state;
}

export function useT() {
  const s = useStore();
  return [DICT[s.lang] || DICT.ro, s.lang];
}

export const toggleIn = (key, id) =>
  set({ [key]: state[key].includes(id) ? state[key].filter((x) => x !== id) : [id, ...state[key]] });

export function addHistory(id) {
  set({
    history: [{ id, at: Date.now() }, ...state.history.filter((h) => h.id !== id)].slice(0, 40),
    continueHidden:state.continueHidden.filter(hiddenId => hiddenId !== id),
  });
}

export function dismissContinue(id) {
  if (!state.continueHidden.includes(id)) set({ continueHidden:[...state.continueHidden, id] });
}

// --- router: plain history API, internal links are normal <a href="/...">
export function navigate(url, replace = false) {
  if (url === location.pathname + location.search) return;
  history[replace ? 'replaceState' : 'pushState'](null, '', url);
  window.dispatchEvent(new Event('popstate'));
  if (!replace) window.scrollTo(0, 0);
}
export function useRoute() {
  const [url, setUrl] = useState(location.pathname + location.search);
  useEffect(() => {
    const onPop = () => setUrl(location.pathname + location.search);
    const onClick = (e) => {
      const a = e.target.closest?.('a[href]');
      if (!a || a.target || a.hasAttribute('download') || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
      const href = a.getAttribute('href');
      if (!href.startsWith('/') || href.startsWith('//') || href.startsWith('/api/')) return;
      e.preventDefault();
      navigate(href);
    };
    addEventListener('popstate', onPop);
    document.addEventListener('click', onClick);
    return () => { removeEventListener('popstate', onPop); document.removeEventListener('click', onClick); };
  }, []);
  return url;
}

// --- shared ratings (see api/ratings.js). The rest of the app works without them.
export async function loadGeneratedComicStories() {
  try {
    const response = await fetch('/api/comics');
    if (!response.ok || !/json/i.test(response.headers.get('content-type') || '')) return;
    const body = await response.json();
    if (Array.isArray(body?.comics))
      set({ generatedComicStories:generatedComicStoryIds(body.comics) });
  } catch {}
}

export async function loadGeneratedVideoStories() {
  try {
    const response = await fetch('/api/videos');
    if (!response.ok || !/json/i.test(response.headers.get('content-type') || '')) return;
    const body = await response.json();
    if (Array.isArray(body?.videos))
      set({ generatedVideoStories:generatedVideoStoryIds(body.videos) });
  } catch {}
}

export async function loadRatings() {
  try {
    const r = await fetch('/api/ratings');
    if (!r.ok) throw 0;
    set({ ratings: await r.json(), ratingsOk: true });
  } catch { set({ ratingsOk: false }); }
}

const DAY = 864e5, GAP = 20 * 60e3;
export function voteBlock(id) {
  const mine = state.votes[id];
  if (mine && Date.now() - mine.at < DAY) return { reason: 'today' };
  const wait = state.lastVoteAt + GAP - Date.now();
  if (wait > 0) return { reason: 'wait', minutes: Math.ceil(wait / 60e3) };
  return null;
}
export async function vote(id, stars) {
  const r = await fetch('/api/ratings', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, stars }) });
  const body = await r.json().catch(() => ({}));
  if (r.ok) {
    set({ ratings: { ...state.ratings, [id]: body.rating }, votes: { ...state.votes, [id]: { stars, at: Date.now() } }, lastVoteAt: Date.now() });
    return { ok: true };
  }
  if (body.error === 'wait') set({ lastVoteAt: Date.now() - GAP + (body.retryAfter || 60) * 1e3 });
  return { ok: false, error: body.error || 'off', minutes: Math.ceil((body.retryAfter || 60) / 60) };
}
