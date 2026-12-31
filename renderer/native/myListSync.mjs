// My List kept with the member's account (site routes/my-list.js), so every PC they sign in on has the same one. Each change is put in a queue with
// its time and sent; the site answers with the whole list. Without internet, or with an older site, the queue waits and the list works as before.
import { dedupeMyList, myListGameKey } from './format.mjs';

const OWNER = 'native.myListOwner', QUEUE = 'native.myListQueue.';
const MAX = 2000, CHUNK = 200;
const keyOf = (i) => myListGameKey(i.remote, i.path || i.name);
const slim = (i) => { const url = i.coverArt && i.coverArt.cover && i.coverArt.cover.url; return { name: i.name, remote: i.remote, path: i.path || i.name, size: i.size || 0, downloadCount: i.downloadCount || 0, releaseDate: i.releaseDate || null, coverArt: url ? { cover: { url } } : null, dateAdded: i.dateAdded || null }; };

/** What changed between two versions of the list. */
export function changesBetween(before, after, now) {
  const a = new Map(dedupeMyList(before).map((i) => [keyOf(i), i])), b = new Map(dedupeMyList(after).map((i) => [keyOf(i), i])); const out = [];
  for (const [k, i] of a) if (!b.has(k)) out.push({ op: 'remove', item: slim(i), at: now });
  for (const [k, i] of b) if (!a.has(k)) out.push({ op: 'add', item: slim(i), at: now });
  return out;
}
/** The site's list with the changes it has not seen yet put on top. */
export function withChanges(list, changes) {
  let out = dedupeMyList(list);
  for (const c of changes || []) { const k = keyOf(c.item); out = out.filter((i) => keyOf(i) !== k); if (c.op === 'add') out.push(c.item); }
  return out;
}

// send(owner, changes) -> { ok, data: { owner, items } }. show(list) draws it. store = localStorage.
export function createListSync({ send, show, read, store = localStorage, now = Date.now, wait = (f, ms) => setTimeout(f, ms) }) {
  let busy = false, again = false, timer = null;
  const get = (k, d) => { try { const v = JSON.parse(store.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
  const put = (k, v) => { try { store.setItem(k, JSON.stringify(v)); } catch (e) { } };
  const owner = () => String(get(OWNER, '') || '');
  const queue = (o) => { const q = get(QUEUE + o, []); return Array.isArray(q) ? q : []; };
  async function run() {
    if (busy) { again = true; return; }
    busy = true;
    try {
      let o = owner(), sent = o ? queue(o).slice(0, CHUNK) : [];
      let r = await send(o, sent); if (!r || !r.ok || !r.data || !Array.isArray(r.data.items) || !r.data.owner) return;
      const me = String(r.data.owner);
      if (!o) {                                                     // the first time on this PC: what is here joins the account's list
        const had = dedupeMyList(read());
        const seeds = had.map((i) => ({ op: 'add', item: slim(i), at: Date.parse(i.dateAdded) || 1 })).slice(0, MAX);
        for (let n = 0; n < seeds.length; n += CHUNK) { r = await send(me, seeds.slice(n, n + CHUNK)); if (!r || !r.ok || !r.data || !Array.isArray(r.data.items)) return; }
        put(OWNER, me);
        const late = changesBetween(had, read(), now()); if (late.length) put(QUEUE + me, queue(me).concat(late).slice(-MAX));   // pressed meanwhile
      } else if (o !== me) { put(OWNER, me); }   // someone else signed in here: their list, and the other member's changes wait for them
      else if (sent.length) put(QUEUE + o, queue(o).slice(sent.length));
      show(withChanges(r.data.items, queue(me)));
      if (queue(me).length) again = true;
    } catch (e) { } finally { busy = false; if (again) { again = false; run(); } }
  }
  return {
    run,
    active: () => !!owner(),
    changed(before, after) {
      const o = owner(); if (!o) return;
      const c = changesBetween(before, after, now()); if (!c.length) return;
      put(QUEUE + o, queue(o).concat(c).slice(-MAX));
      clearTimeout(timer); timer = wait(run, 1500);
    },
  };
}
