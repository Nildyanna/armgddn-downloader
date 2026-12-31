// The Admin pages of the built-in window (phase 1: read only). Shown only to owners and admins; the site decides what each role may see.
import { html, useState, useEffect, useMemo, useRef } from '../../native/vendor/ui.mjs';
import './ownerRouting.js';
import { runCommand, HELP } from './ownerConsole.mjs';
import { MonthReview, Clock } from './monthReview.mjs';
import { useScrolledPast, useRevealOnScroll, scrollPane } from './adminMotion.mjs';
import { toneOf, hueOf, columnModes, TAB_HUE, NATIVE_CONFIRMED, usageCards, formatCellFor, weekRows, labelOf, formatCell, tableColumns, adminTabs, userRows, statCards, remoteRows, requestRows, requestMatches, findRequestRow, requestInfoLines, requestCard, missingCards, missingRows, confirmText, tgRef, requestStatusChoices, requestStatusLabel, firstRequestStatus, splitByStatus, analyticsCards, dailySeries, weeklySeries, newUsersSeries, hourSeries, dowSeries, heatmapGrid, loyaltyRows, topRows, moverRows, collectionCards, collectionDaily, arraySeries, requestsSummary, uptimeRows, outageRows, dailyUptime, DOW_LABELS } from './adminFormat.mjs';

const api = window.nativeAPI;

// Loads one admin page and refreshes it every `every` seconds (0 = once).
export function useAdminData(kind, params, every) {
  const [state, setState] = useState({ loading: true, data: null, error: '' });
  const key = kind + JSON.stringify(params || {});
  // Only the newest load may fill the page: switching the Requests filter (or leaving the page) while a slower answer was still on its way used
  // to put the old filter's rows back over the new ones (Nov 25 2026 review). An answer is used only while the page still shows what it asked for.
  const current = useRef(key);
  current.current = key;
  useEffect(() => () => { current.current = null; }, []);
  const load = async () => {
    const asked = key;
    // the page keeps its rows while a refresh is on its way; refreshing/refreshedAt let a Refresh button show it did something even
    // when the answer is the same (Missing art, George 2026-12-13: "refresh doesn't do anything")
    setState((s) => (s.data ? { ...s, refreshing: true } : s));
    const r = await api.adminGet(kind, params || {});
    if (current.current !== asked) return;
    if (r && r.ok && r.data && r.data.success !== false) setState({ loading: false, data: r.data, error: '', refreshedAt: Date.now() });
    else setState({ loading: false, data: null, error: (r && r.error && r.error.message) || (r && r.data && r.data.error) || 'Could not load this page' });
  };
  useEffect(() => {
    let live = true;
    setState({ loading: true, data: null, error: '' });
    load();
    const id = every ? setInterval(() => { if (live) load(); }, every * 1000) : null;
    return () => { live = false; if (id) clearInterval(id); };
  }, [key]);
  return [state, load];
}

// Every admin action asks first, says what it will do, and reports what the site answered.
function useAdminAction(after) {
  const [pending, setPending] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [reason, setReason] = useState('');
  const [warnKind, setWarnKind] = useState('');
  const exec = async (action, args) => {
    setBusy(true);
    const r = await api.adminDo(action, args);
    setBusy(false); setPending(null);
    if (r && r.ok && r.data && r.data.cancelled) { setMsg('Cancelled.'); return; }
    if (r && r.ok && r.data && r.data.success !== false) {
      const failed = r.data.failed && r.data.failed.length ? ' (not reset: ' + r.data.failed.join(', ') + ')' : '';
      setMsg((r.data.message || 'Done.') + failed);
      if (after) after();
    } else setMsg('Did not work: ' + ((r && r.error && r.error.message) || (r && r.data && r.data.error) || 'no answer'));
  };
  // The sensitive actions are confirmed by the app itself in a system dialog it builds from the request (the page cannot confirm for the member);
  // the rest ask in the page.
  const run = (action, args) => { setMsg(''); setReason(''); setWarnKind(''); if (NATIVE_CONFIRMED.includes(action)) exec(action, args); else setPending({ action, args, c: confirmText(action, args) }); };
  const go = () => { const p = pending; if (!p) return; const why = reason.trim(); let args = p.action === 'requestStatus' && why ? { ...p.args, decisionReason: why } : p.args; if (p.action === 'requestStatus' && warnKind && canWarn(p.args)) args = { ...args, warnKind }; exec(p.action, args); };
  const ui = html`<div>
    ${msg ? html`<div class="notice soft">${msg}</div>` : ''}
    ${pending ? html`<div class="overlay" onClick=${() => !busy && setPending(null)}><div class="modal" onClick=${(e) => e.stopPropagation()}>
      <h3>${pending.c.title}</h3><p>${pending.c.text}</p>
      ${pending.action === 'requestStatus' && canWarn(pending.args) ? html`<div class="compose"><label>Warn them in Main <select aria-label="Warn the member in Main" value=${warnKind} onChange=${(e) => setWarnKind(e.target.value)}>${WARN_KINDS.map(([k, l]) => html`<option value=${k}>${l}</option>`)}</select></label></div>` : ''}
      ${pending.action === 'requestStatus' ? html`<div class="compose"><input class="wide" type="text" maxlength="500" placeholder="Reason for the member (optional)" aria-label="Reason for the member (optional)" value=${reason} onInput=${(e) => setReason(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter' && !busy) go(); }} /></div>` : ''}
      <div class="dbtns"><button class="primary danger" disabled=${busy} onClick=${go}>${busy ? 'Working...' : pending.c.ok}</button><button class="dbtn" disabled=${busy} onClick=${() => setPending(null)}>Cancel</button></div>
    </div></div>` : ''}
  </div>`;
  return [ui, run];
}

// A value drawn with the colour its meaning calls for (green fine, amber watch, red wrong); plain when it carries no meaning.
function Toned({ k, v, hint, column }) {
  const t = toneOf(k, v), text = formatCellFor(k, v, hint);
  if (column === 'plain') return text;   // most of this column carries no colour, so none of it gets one (no half-coloured columns)
  if (t) return html`<span class=${'tone t-' + t}>${text}</span>`;
  const h = hueOf(k, v, hint);
  if (h >= 0) return html`<span class=${'gchip h-' + h}>${text}</span>`;
  return column === 'chip' && text !== '' ? html`<span class="gchip h-n">${text}</span>` : text;   // an odd one out in a coloured column keeps the same shape, in grey
}

function Cards({ items }) {
  return html`<div class="acards">${items.map((c) => html`<div class=${'acard' + (c.tone ? ' t-' + c.tone : '')} key=${c.label}><div class="alabel">${c.label}</div><div class="avalue">${c.value}</div>${c.hint ? html`<div class="ahint">${c.hint}</div>` : ''}</div>`)}</div>`;
}

const MAX_ROWS = 200;
export function DataTable({ rows, columns, empty, extra, extraLabel, hint }) {
  const all = Array.isArray(rows) ? rows : [];
  const list = all.slice(0, MAX_ROWS);
  if (!list.length) return html`<div class="empty">${empty || 'Nothing to show.'}</div>`;
  const cols = columns || tableColumns(list);
  const modes = columnModes(list, cols, hint);
  return html`<div><div class="atable"><table><thead><tr>${cols.map((c) => html`<th key=${c}>${labelOf(c)}</th>`)}${extra ? html`<th>${extraLabel || 'Action'}</th>` : ''}</tr></thead><tbody>${list.map((r, i) => html`<tr key=${i}>${cols.map((c) => html`<td key=${c}><${Toned} k=${c} v=${r[c]} hint=${hint} column=${modes[c]} /></td>`)}${extra ? html`<td>${extra(r)}</td>` : ''}</tr>`)}</tbody></table></div>${all.length > MAX_ROWS ? html`<div class="sval">Showing the first ${MAX_ROWS} of ${all.length}. Filter by status to narrow it.</div>` : ''}</div>`;
}

// Any answer the site gives, drawn as it comes: plain values as rows, lists of records as tables, nested objects as their own groups.
function Tree({ value, depth = 0, hint }) {
  if (value === null || typeof value !== 'object') return html`<span>${formatCell(value)}</span>`;
  if (Array.isArray(value)) {
    if (value.length && value.every((x) => x && typeof x === 'object' && !Array.isArray(x))) return html`<${DataTable} rows=${hint === 'weeks' ? weekRows(value) : value} hint=${hint} />`;
    return html`<span>${formatCell(value) || 'None'}</span>`;
  }
  const entries = Object.entries(value).filter(([k]) => k !== 'success');
  const plain = entries.filter(([, v]) => v === null || typeof v !== 'object');
  const nested = entries.filter(([, v]) => v !== null && typeof v === 'object');
  return html`<div class=${'atree d' + Math.min(depth, 2)}>
    ${plain.length ? html`<div class="akv">${plain.map(([k, v]) => html`<div class="arow" key=${k}><span class="ak">${labelOf(k)}</span><span class="av"><${Toned} k=${k} v=${v} hint=${hint} /></span></div>`)}</div>` : ''}
    ${nested.map(([k, v]) => (Array.isArray(v) && !v.length) || (!Array.isArray(v) && !Object.keys(v).length) ? '' : html`<section class="agroup" key=${k}><h4>${labelOf(k)}</h4><${Tree} value=${v} depth=${depth + 1} hint=${k} /></section>`)}
  </div>`;
}

function Status({ state, onRetry }) {
  if (state.loading) return html`<div class="loading">Loading...</div>`;
  if (state.error) return html`<div class="notice">${state.error} <button class="dbtn" onClick=${onRetry}>Try again</button></div>`;
  return null;
}


// The website's live maps (routing, services, request flow), drawn by the same code and patched on every refresh.
function LiveMap({ kind, data, onOpen }) {
  const ref = useRef(null);
  useEffect(() => {
    const R = self.OwnerRouting;
    if (!R || !ref.current || !data) return;
    R.onOpen = (k, key, act) => (onOpen ? onOpen(k, key, act) : false);
    try {
      if (kind === 'routing') R.update(ref.current, R.buildModel(data));
      else if (kind === 'services') R.updateServices(ref.current, data, (t) => new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }));
      else R.updateRequests(ref.current, data);
    } catch (e) { console.warn('live map failed:', e && e.message); }
  }, [kind, data]);
  return html`<div class="livemap" ref=${ref}></div>`;
}

function Overview() {
  const [st, reload] = useAdminData('stats', {}, 15);
  if (!st.data) return html`<${Status} state=${st} onRetry=${reload} />`;
  const s = st.data;
  const [site] = useAdminData('siteStatus', {}, 30);
  const [actionUi, act] = useAdminAction(() => reload());
  const owner = s.role === 'owner';
  const cache = s.downloadCache;
  return html`<div>
    ${actionUi}
    <${LiveMap} kind="routing" data=${s} />
    ${site.data ? html`<${LiveMap} kind="services" data=${site.data} />` : ''}
    <${Cards} items=${statCards(s)} />
    <${Cards} items=${usageCards(s)} />
    ${owner ? html`<div class="dbtns"><button class="dbtn" onClick=${() => act('resetApiStats', {})}>Reset usage numbers</button>${cache && cache.enabled ? html`<button class="dbtn" disabled=${!!(cache.pendingReset && cache.activeEntries > 0)} onClick=${() => act('resetDownloadCache', {})}>${cache.pendingReset && cache.activeEntries > 0 ? 'Cache cooling down...' : 'Reset download cache'}</button>` : ''}</div>` : ''}
    <h4 class="asub">Sections</h4>
    <${DataTable} rows=${remoteRows(s)} columns=${['name', 'status', 'lastChecked', 'failures', 'lastError']} hint="sections" />
    ${s.appDownloadsByRemote && Object.keys(s.appDownloadsByRemote).length ? html`<h4 class="asub">App downloads by section</h4><${Tree} value=${s.appDownloadsByRemote} />` : ''}
    <h4 class="asub">Requests to the site</h4>
    <${Tree} value=${(s.api && { browse: s.api.browseRequests, downloadManifests: s.api.downloadManifestRequests, downloadFiles: s.api.downloadFileRequests, uniqueDownloads: s.api.uniqueDownloads }) || {}} />
    ${s.ownerExtra ? html`<h4 class="asub">Owner details</h4><${Tree} value=${s.ownerExtra} />` : ''}
  </div>`;
}

function SystemPage() {
  const [st, reload] = useAdminData('system', {}, 30);
  return st.data ? html`<${Tree} value=${st.data} />` : html`<${Status} state=${st} onRetry=${reload} />`;
}

function ActivityPage() {
  const [st, reload] = useAdminData('activity', {}, 15);
  if (!st.data) return html`<${Status} state=${st} onRetry=${reload} />`;
  const d = st.data;
  return html`<div>
    <${Cards} items=${Object.entries(d.stats || {}).map(([k, v]) => ({ label: labelOf(k), value: formatCell(v), hint: '' }))} />
    <h4 class="asub">Active sessions (last 5 minutes)</h4><${DataTable} rows=${d.activeSessions} empty="Nobody is active right now." />
    <h4 class="asub">Recent activity</h4><${DataTable} rows=${d.recentActivity} empty="No recent activity." />
  </div>`;
}

function QueuePage() {
  const [st, reload] = useAdminData('queue', {}, 60);
  return st.data ? html`<${Tree} value=${st.data} />` : html`<${Status} state=${st} onRetry=${reload} />`;
}

const REQUEST_STATUSES = ['', 'pending', 'approved', 'testing', 'completed', 'rejected'];
// "Reject with a warning" (George, Dec 5 2026): a Music or Comics request that is really a game, mod, app, film or book can be rejected
// with Tulip warning the member in Main (site: warnKind on /api/admin/requests/:id/status). Not for game requests or a Music/Comics mix-up.
const WARN_KINDS = [['', 'No warning'], ['game', 'Yes: it was a game'], ['mod', 'Yes: it was a mod'], ['app', 'Yes: it was an app'], ['video', 'Yes: it was a film or TV show'], ['book', 'Yes: it was a book or course']];
const canWarn = (a) => !!a && a.status === 'rejected' && (a.category === 'Music' || a.category === 'Comics');
// The status box: the same one on a request's card and in its opened panel (a change asks for confirmation and an optional reason first).
function StatusSelect({ id, title, status, act, category }) {
  return html`<select aria-label="Request status" class=${'rqstatus st-' + status} value=${status} onChange=${(e) => { const v = e.target.value; if (v && v !== status) act('requestStatus', { id, title, status: v, category }); }}>${requestStatusChoices(status).map(([v, t]) => html`<option value=${v}>${t}</option>`)}</select>`;
}
// The comments on one request: read the thread and add to it (staff can do both on any request, the same thread the member sees on their Requests page).
function RequestThread({ req, onClose, act }) {
  const [thread, setThread] = useState(null);
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const load = async () => {
    const r = await api.thread(req.id);
    if (r.ok) { setThread((r.data && r.data.comments) || []); setNote(''); } else { setThread([]); setNote((r.error && r.error.message) || 'Could not load the comments'); }
  };
  useEffect(() => { setThread(null); load(); }, [req.id]);
  // The thread opens above the list, under the flow map and the cards: bring it into view, from a request link or a card far down
  // the list (George, Dec 4 2026: "it doesn't open on the request and I have to scroll down to it").
  const box = useRef(null);
  useEffect(() => { try { if (box.current) box.current.scrollIntoView({ block: 'start', behavior: 'smooth' }); } catch (e) { /* older engines */ } }, [req.id]);
  const send = async () => {
    const m = text.trim();
    if (!m) return;
    const r = await api.comment(req.id, m);
    if (r.ok) { setText(''); setNote(''); load(); } else setNote((r.error && r.error.message) || 'Could not send');
  };
  const when = (iso) => { try { return new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); } catch (e) { return ''; } };
  return html`<div class="apanel reqthread" ref=${box}>
    <div class="dtools"><strong>#${req.id} ${req.title}</strong> <span class="sval rqmeta">${req.category} · ${req.status} · by ${req.by ? '@' + req.by : 'unknown'}</span>${act ? html`<${StatusSelect} id=${req.id} title=${req.title} status=${req.status || 'pending'} act=${act} category=${req.category} />` : ''}<button class="dbtn" onClick=${onClose}>Close</button></div>
    <div class="thread"><div class="msg reqinfo"><div class="who">The request</div>${requestInfoLines(req.raw || { id: req.id, gameTitle: req.title, category: req.category, status: req.status, username: req.by, createdAt: req.requested }).map(([k, v]) => html`<div class="ri"><span class="rk">${k}</span> ${k === 'Link' && /^https:\/\//i.test(v) ? html`<a href="#" onClick=${(e) => { e.preventDefault(); api.openLink(v); }}>${v}</a>` : v}</div>`)}</div>${thread === null ? html`<div class="loading">Loading…</div>` : thread.length ? thread.map((c) => html`<div class=${'msg' + (c.system ? ' sys' : '')} key=${c.id}><div class="who">${c.authorName || c.username || (c.role === 'staff' ? 'Staff' : 'Member')} · ${when(c.createdAt)}</div><div>${c.message || c.text}</div></div>`) : html`<div class="empty">No comments yet.</div>`}</div>
    ${note ? html`<div class="notice soft">${note}</div>` : ''}
    <div class="compose"><input type="text" maxlength="500" placeholder="Write a comment…" aria-label="Write a comment…" value=${text} onInput=${(e) => setText(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter') send(); }} /><button class="primary" onClick=${send}>Send</button></div>
  </div>`;
}
// One request, laid out like the website's request list: the same details, the status box, Comments, Send requester link, Copy /warn and (owner) Delete.
function RequestCard({ r, owner, onComments, act }) {
  const c = requestCard(r.raw || {});
  const [copied, setCopied] = useState('');
  const date = (() => { try { return c.date ? new Date(c.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : ''; } catch (e) { return ''; } })();
  const copyWarn = async () => { const x = await api.copy(c.warn); setCopied(x && x.ok ? 'Copied. Paste it in the group.' : 'Could not copy'); setTimeout(() => setCopied(''), 2500); };
  return html`<div class=${'rqcard st-' + c.status + (c.pop > 1 ? ' hot' : '')}>
    <div class="rqmain">
      <div class="rqtitle">${c.pop > 1 ? html`<span class="rqpop" title=${c.pop + ' members asked for this'}>\u{1F525} ${c.pop}</span>` : ''}<strong>#${c.id} - ${c.title}</strong><span class=${'rqtype ' + (c.isUpdate ? 'upd' : 'new')}>${c.isUpdate ? '\u{1F504} UPDATE' : '\u{1F195} NEW'}</span>${c.possible ? html`<span class="rqwarn" title=${'Game requests are paused. ' + c.possible + '.'}>\u26A0\uFE0F Possible game request</span>` : ''}</div>
      <div class="rqmeta" title=${c.others.length ? 'Requested by: ' + c.others.join(', ') : ''}>${c.category} \u00B7 Requested by ${c.handle}${c.extra ? ' \u00B7 +' + c.extra : ''} \u00B7 ${date}</div>
      ${c.existing ? html`<div class="rqexist">\u{1F4C1} Existing: ${c.existing}</div>` : ''}
      ${c.url ? html`<a href="#" class="rqlink" onClick=${(e) => { e.preventDefault(); api.openLink(c.url); }}>View on Steam \u2192</a>` : ''}
      ${c.notes ? html`<div class="rqnotes">\u201C${c.notes}\u201D</div>` : ''}
      ${c.reason ? html`<div class="rqreason"><strong>Decision reason:</strong> ${c.reason}</div>` : ''}
      <div class="rqbtns">
        <button class="dbtn" onClick=${() => onComments(r)}>\u{1F4AC} Comments${c.unread ? html`<span class="rqunread">${c.unread}</span>` : ''}</button>
        ${c.who ? html`<button class="dbtn" title="Sends you a Telegram message with a clickable requester link" onClick=${() => act('requesterLink', { id: r.id })}>\u{1F517} Send requester link</button>` : ''}
        ${c.possible && c.warn ? html`<button class="dbtn" title="Copies a /warn line with the member's Telegram id to paste in the group. Nothing is sent." onClick=${copyWarn}>\u26A0\uFE0F Copy /warn</button>` : ''}
        ${copied ? html`<span class="sval">${copied}</span>` : ''}
      </div>
    </div>
    <div class="rqside">
      <${StatusSelect} id=${r.id} title=${r.title} status=${c.status} act=${act} category=${r.category} />
      ${owner ? html`<button class="rqdel" onClick=${() => act('requestDelete', { id: r.id, title: r.title })}>Delete</button>` : ''}
    </div>
  </div>`;
}
function RequestsPage({ audit, owner, openId }) {
  const [status, setStatus] = useState(firstRequestStatus(audit));
  const [by, setBy] = useState('');
  const [category, setCategory] = useState('');
  const [openReq, setOpenReq] = useState(null);
  const [unseenOnly, setUnseenOnly] = useState(false);
  const [query, setQuery] = useState('');
  const [st, reload] = useAdminData('requests', {}, 60);   // all of them: the status filter works on the screen, so the unseen count and links cover every status
  const [actionUi, act] = useAdminAction(() => reload());
  // Opened from a request link: open that request's thread once the list is here (a merged duplicate opens the request it was merged into).
  const opened = useRef(null);
  const refetched = useRef(null);
  useEffect(() => {
    if (!openId || audit || !st.data || opened.current === openId) return;
    const hit = findRequestRow(st.data.requests, openId);
    if (hit) { opened.current = openId; setOpenReq(hit); }
    // A request newer than the list on screen (Admin was already open): fetch the list again once instead of waiting a minute.
    else if (refetched.current !== openId) { refetched.current = openId; reload(); }
  }, [openId, st.data]);
  if (!st.data) return html`<${Status} state=${st} onRetry=${reload} />`;
  const all = requestRows(st.data.requests, { audit });
  const people = [...new Set(all.map((r) => r.handledBy).filter(Boolean))];
  const byWho = audit && by ? all.filter((r) => r.handledBy === by) : all;
  const byCat = !audit && category ? byWho.filter((r) => r.category === category) : byWho;
  const unseenOf = (r) => requestCard(r.raw || {}).unread;
  const byQuery = query.trim() ? byCat.filter((r) => requestMatches(r, query)) : byCat;
  const bySeen = !audit && unseenOnly ? byQuery.filter((r) => unseenOf(r) > 0) : byQuery;
  const { shown: rows, elsewhere } = splitByStatus(bySeen, status);
  const unseenTotal = byCat.reduce((n, r) => n + unseenOf(r), 0);
  const stats = st.data.stats || {};
  const categories = [...new Set([...Object.keys(stats.byCategory || {}), ...all.map((r) => r.category).filter(Boolean)])].sort();
  // A click on a box of the request flow filters the list below, like it does on the website: a category sets the category, a status sets the status.
  const flowClick = (kind, key) => {
    // An open request from the old filter would otherwise stay pinned above the new list (George, 2026-11-28), so close it.
    if (kind === 'reqCat') { setCategory(key); setStatus(''); setOpenReq(null); return true; }
    if (kind === 'reqStatus') { setStatus(key); setCategory(''); setOpenReq(null); return true; }
    if (kind === 'reqAll') { setCategory(''); setStatus(''); setOpenReq(null); return true; }
    return false;
  };
  return html`<div>
    ${!audit ? html`<${LiveMap} kind="requests" data=${stats} onOpen=${flowClick} />` : ''}
    ${!audit ? html`<${Cards} items=${['pending', 'approved', 'testing', 'completed', 'rejected'].map((k) => ({ label: requestStatusLabel(k), value: String(stats[k] || 0), hint: '' })).concat([{ label: 'New in 7 days', value: String(stats.arrivals7 || 0), hint: '' }])} />` : ''}
    <div class="afilters">
      <label>Status <select value=${status} onChange=${(e) => { setStatus(e.target.value); setOpenReq(null); }}>${REQUEST_STATUSES.map((s) => html`<option value=${s}>${s ? requestStatusLabel(s) : 'All'}</option>`)}</select></label>
      ${audit ? '' : html`<label>Category <select value=${category} onChange=${(e) => { setCategory(e.target.value); setOpenReq(null); }}><option value="">All</option>${categories.map((c) => html`<option value=${c}>${c}</option>`)}</select></label>`}
      ${audit ? html`<label>Handled by <select value=${by} onChange=${(e) => setBy(e.target.value)}><option value="">All</option>${people.map((p) => html`<option value=${p}>@${p}</option>`)}</select></label>` : ''}
      ${audit ? '' : html`<button class=${'dbtn' + (unseenOnly ? ' on' : '')} title="Show only requests with comments you have not seen yet" onClick=${() => { setUnseenOnly(!unseenOnly); setStatus(unseenOnly ? firstRequestStatus(audit) : ''); }}>${unseenOnly ? 'Showing unseen comments only' : 'Unseen comments'}${unseenTotal ? html`<span class="rqunread">${unseenTotal}</span>` : ''}</button>`}
      <input class="search" type="search" placeholder="Search requests" aria-label="Search requests" title="Title, requester, request number, folder or notes. Spelling can be a little off." value=${query} onInput=${(e) => setQuery(e.target.value)} />
      <span class="sval">${rows.length} shown</span>
      ${query.trim() && elsewhere ? html`<button class="dbtn" title="Show the matches with any status" onClick=${() => setStatus('')}>${elsewhere} more with another status</button>` : ''}
    </div>
    ${actionUi}
    ${openReq ? html`<${RequestThread} key=${openReq.id} req=${all.find((x) => x.id === openReq.id) || openReq} act=${act} onClose=${() => setOpenReq(null)} />` : ''}
    ${audit ? html`<${DataTable} rows=${rows} columns=${['id', 'title', 'status', 'handledBy', 'handledAt', 'by', 'category']} empty="No handled requests." />` : rows.length ? html`<div class="rqlist">${rows.map((r) => html`<${RequestCard} key=${r.id} r=${r} owner=${owner} onComments=${setOpenReq} act=${act} />`)}</div>` : html`<div class="empty">No requests.</div>`}
  </div>`;
}

function MissingPage() {
  const [st, reload] = useAdminData('missing', {}, 0);
  const [actionUi, act] = useAdminAction(() => reload());
  const [fix, setFix] = useState(null);
  const [coverUrl, setCoverUrl] = useState('');
  const [trailerUrl, setTrailerUrl] = useState('');
  const [what, setWhat] = useState('all');
  const [query, setQuery] = useState('');
  const [found, setFound] = useState(null);
  const search = async (title) => { setFound({ loading: true }); const r = await api.adminGet('youtube', { q: title + ' game trailer' }); setFound(r && r.ok && r.data && Array.isArray(r.data.results) ? { list: r.data.results } : { error: (r && r.error && r.error.message) || 'No results' }); };
  if (!st.data) return html`<${Status} state=${st} onRetry=${reload} />`;
  const rows = missingRows(st.data, { what, query });
  return html`<div>
    <${Cards} items=${missingCards(st.data)} />
    <div class="afilters">
      <label>Show <select value=${what} onChange=${(e) => setWhat(e.target.value)}><option value="all">Everything missing</option><option value="cover">Missing a cover</option><option value="trailer">Missing a trailer</option></select></label>
      <input class="search" type="search" placeholder="Search titles" aria-label="Search titles" value=${query} onInput=${(e) => setQuery(e.target.value)} />
      <span class="sval">${rows.length} shown</span><button class="dbtn" disabled=${!!st.refreshing} onClick=${reload}>${st.refreshing ? 'Refreshing…' : 'Refresh'}</button>${st.refreshedAt && !st.refreshing ? html`<span class="sval">Updated ${new Date(st.refreshedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })}</span>` : ''}<button class="dbtn" onClick=${() => act('autofixArt', {})}>Auto-fix covers and trailers</button>
    </div>
    ${actionUi}
    ${fix ? html`<div class="apanel"><h4>Fix: ${fix.title}</h4>
      <div class="afilters"><input class="search wide" type="url" placeholder="Picture address (https://...)" aria-label="Picture address (https://...)" value=${coverUrl} onInput=${(e) => setCoverUrl(e.target.value)} /><button class="dbtn" disabled=${!/^https:\/\//i.test(coverUrl.trim())} onClick=${() => act('addCover', { gameKey: fix.folder, title: fix.title, coverUrl: coverUrl.trim() })}>Set cover</button></div>
      <div class="afilters"><input class="search wide" type="url" placeholder="YouTube address (https://www.youtube.com/...)" aria-label="YouTube address (https://www.youtube.com/...)" value=${trailerUrl} onInput=${(e) => setTrailerUrl(e.target.value)} /><button class="dbtn" disabled=${!/^https:\/\/(www\.)?(youtube\.com|youtu\.be)\//i.test(trailerUrl.trim())} onClick=${() => act('addTrailer', { gameKey: fix.folder, title: fix.title, trailerYoutube: trailerUrl.trim() })}>Set trailer</button><button class="dbtn" onClick=${() => search(fix.title)}>Search YouTube</button><button class="dbtn" onClick=${() => setFix(null)}>Close</button></div>
      ${found ? (found.loading ? html`<div class="sval">Searching YouTube...</div>` : found.error ? html`<div class="sval">${found.error}</div>` : !found.list.length ? html`<div class="sval">No videos found.</div>` : html`<div class="ytlist">${found.list.map((v) => html`<div class="ytrow" key=${v.videoId}><span class="yttitle">${v.title}</span><span class="sval">${[v.channel, v.duration, v.views].filter(Boolean).join(' - ')}</span><button class="dbtn" onClick=${() => act('addTrailer', { gameKey: fix.folder, title: fix.title, trailerYoutube: 'https://www.youtube.com/watch?v=' + v.videoId })}>Use this trailer</button></div>`)}</div>`) : ''}</div>` : ''}
    <${DataTable} rows=${rows} columns=${['title', 'cover', 'trailer', 'folder']} empty="Nothing is missing." extra=${(r) => html`<span><button class="dbtn" onClick=${() => { setFix(r); setFound(null); setCoverUrl(''); setTrailerUrl(''); }}>Fix</button> <button class="dbtn" onClick=${() => act('clearMissing', { gameKey: r.folder, title: r.title })}>Stop listing</button></span>`} extraLabel="Action" />
  </div>`;
}

// Charts are drawn here as plain SVG (no chart library): bars with a hover note, a heat grid, and ranked lists with inline bars.
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const prettyLabel = (l) => {
  const t = String(l == null ? '' : l);
  let m;
  if ((m = /^(\d{4})-W(\d{1,2})$/.exec(t))) return 'W' + Number(m[2]);
  if ((m = /^(\d{4})-(\d{2})$/.exec(t))) return MONTHS[Number(m[2]) - 1] + " '" + m[1].slice(2);
  if ((m = /^(\d{2})-(\d{2})$/.exec(t))) return Number(m[1]) + '/' + Number(m[2]);
  return t;
};
const hourLabel = (h) => { h = Number(h); return h === 0 ? '12a' : h < 12 ? h + 'a' : h === 12 ? '12p' : (h - 12) + 'p'; };

// A bar chart drawn as plain boxes, so the text stays sharp. Says what each bar is (`what`), the unit, the peak and where it was,
// puts the number on every bar when there are few of them, and gives each bar a hover note with its full label and value.
function BarChart({ labels, values, every, colors, unit = '', what = '', fmt, hours }) {
  const f = fmt || ((v) => Number(v).toLocaleString('en-US'));
  const n = values.length;
  if (!n) return html`<div class="empty">Nothing to show.</div>`;
  const small = (v) => (!fmt && n > 8 && v >= 1000 ? (v >= 1e6 ? (v / 1e6).toFixed(1) + 'M' : (v / 1000).toFixed(v >= 1e4 ? 0 : 1) + 'k') : f(v));
  const max = Math.max(1, ...values);
  const peakAt = values.indexOf(Math.max(...values));
  const step = every || Math.max(1, Math.ceil(n / 10));
  const nice = (l) => (hours ? hourLabel(l) : prettyLabel(l));
  const full = (l) => (hours ? hourLabel(l) + ' (hour ' + l + ')' : String(l));
  return html`<div class="bchart">
    <div class="bmeta"><span>${what}</span><span class="bpeak">Peak ${f(values[peakAt] || 0)}${unit ? ' ' + unit : ''}${labels[peakAt] != null ? ' - ' + nice(labels[peakAt]) : ''}</span></div>
    <div class=${'bplot' + (n <= 12 ? ' all' : '')}>
      ${n > 12 ? html`<span class="byt">${small(max)}</span><span class="bym">${small(Math.round(max / 2))}</span><span class="byb">0</span>` : ''}
      <div class="bbars">${values.map((v, i) => html`<div class="bcol" key=${i} title=${full(labels[i]) + ': ' + f(v) + (unit ? ' ' + unit : '')}><span class=${'bval' + (n > 20 ? ' dense' : '')}>${(n <= 12 || i % step === 0 || i === peakAt) ? small(v) : ''}</span><span class="btrack"><i class="bbar" style=${'height:' + (v ? Math.max(1.5, 100 * v / max) : 0) + '%;' + (colors && colors[i] ? 'background:' + colors[i] : '')}></i></span></div>`)}</div>
    </div>
    <div class=${'blabels' + (n <= 12 ? ' all' : '')}>${labels.map((l, i) => html`<span key=${i}>${i % step === 0 ? nice(l) : ''}</span>`)}</div>
  </div>`;
}
function Heatmap({ rows }) {
  const { grid, max } = heatmapGrid(rows);
  const cell = 24, W = 30 + 24 * cell, H = 8 * cell + 14;
  return html`<svg class="achart" viewBox=${'0 0 ' + W + ' ' + H} role="img">
    ${grid.map((r, d) => html`<g key=${d}><text x="0" y=${14 + d * cell + 14} class="atick">${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]}</text>${r.map((n, h) => html`<rect key=${h} x=${30 + h * cell} y=${14 + d * cell} width=${cell - 2} height=${cell - 2} rx="3" class="aheat" style=${'opacity:' + (n ? 0.12 + 0.88 * n / max : 0.05)}><title>${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]} ${h}:00: ${n.toLocaleString('en-US')}</title></rect>`)}</g>`)}
    ${[0, 3, 6, 9, 12, 15, 18, 21].map((h) => html`<text key=${'h' + h} x=${30 + h * cell + cell / 2} y="10" text-anchor="middle" class="atick">${h}</text>`)}
  </svg>`;
}
function RankList({ rows, unit }) {
  const [copied, setCopied] = useState('');
  if (!rows.length) return html`<div class="empty">Nothing to show.</div>`;
  const copy = async (text) => { try { const r = await api.copy(text); if (r && r.ok) { setCopied(text); setTimeout(() => setCopied(''), 1200); } } catch (e) { } };
  return html`<div class="arank">${rows.map((r, i) => html`<div class="arankrow" key=${i}><span class="arankn">${i + 1}</span>${r.copy ? html`<span class="aranklabel copyable" role="button" tabindex="0" title="Click to copy" onClick=${() => copy(r.copy)} onKeyDown=${(e) => { if (e.key === 'Enter') copy(r.copy); }}>${copied === r.copy ? 'Copied' : r.label}</span>` : html`<span class="aranklabel" title=${r.label}>${r.label}</span>`}<span class="arankbar"><i style=${'width:' + r.pct + '%'}></i></span><span class="arankval">${r.value.toLocaleString('en-US')}${unit ? ' ' + unit : ''}</span></div>`)}</div>`;
}
function Panel({ title, children, wide }) { return html`<section class=${'apanel' + (wide ? ' wide' : '')}><h4>${title}</h4>${children}</section>`; }

function AnalyticsPage() {
  const [st, reload] = useAdminData('report', {}, 120);
  if (!st.data) return html`<${Status} state=${st} onRetry=${reload} />`;
  const d = st.data;
  const daily = dailySeries(d.daily), weekly = weeklySeries(d.weekly), hours = hourSeries(d.peakHour), dows = dowSeries(d.peakDow);
  const nuw = newUsersSeries(d.newUsersWeekly, 'week'), num = newUsersSeries(d.newUsersMonthly, 'month');
  const beh = d.behavior || {};
  return html`<div>
    <${Cards} items=${analyticsCards(d)} />
    <div class="agrid">
      <${Panel} title="Daily downloads, last 60 days" wide=${true}><${BarChart} labels=${daily.labels} values=${daily.values} every=${5} unit="downloads" what="Each bar is one day." /><//>
      <${Panel} title="Weekly downloads, last 12 weeks"><${BarChart} labels=${weekly.labels} values=${weekly.values} unit="downloads" what="Each bar is one week (W45 = week 45 of the year). Height is downloads." /><//>
      <${Panel} title="New members per week (first download)"><${BarChart} labels=${nuw.labels} values=${nuw.values} every=${3} unit="new members" what="Each bar is one week. Height is members who made their first download that week." /><//>
      <${Panel} title="New members per month"><${BarChart} labels=${num.labels} values=${num.values} unit="new members" what="Each bar is one month. Height is members who made their first download that month." /><//>
      <${Panel} title="Downloads by hour of day (Eastern)"><p class="sub">A 24-hour clock: each spoke is one hour, midnight at the top; a longer, brighter spoke means more downloads. All time. Hover a spoke for the count.</p><${Clock} hours=${hours.values} /><//>
      <${Panel} title="Downloads by day of week"><${BarChart} labels=${dows.labels} values=${dows.values} every=${1} unit="downloads" what="Each bar is one day of the week. All time." /><//>
      <${Panel} title="Hour of day by day of week (Eastern, all time)" wide=${true}><div class="bmeta"><span>Each square is one hour of one weekday. A brighter square means more downloads. Hover a square for the count.</span></div><${Heatmap} rows=${d.heatmapRaw} /><//>
      <${Panel} title="Top genres"><${RankList} rows=${topRows(d.genres, 'name', 'count', 8)} /><//>
      <${Panel} title="Top 10 games, last 30 days"><${RankList} rows=${topRows(d.topGames30d, 'title', 'total', 10)} /><//>
      <${Panel} title="Member loyalty (downloads per member, all time)"><${RankList} rows=${(() => { const l = loyaltyRows(d.loyaltyTiers); const m = Math.max(1, ...l.map((x) => x.n)); return l.map((x) => ({ label: x.label, value: x.n, pct: Math.round(100 * x.n / m) })); })()} unit="members" /><//>
      <${Panel} title="Returning and power members">
        <div class="akv"><div class="arow"><span class="ak">Came back at least once</span><span class="av">${Number(beh.returningUsers || 0).toLocaleString('en-US')}</span></div><div class="arow"><span class="ak">Power members (10+ downloads)</span><span class="av">${Number(beh.powerUsers || 0).toLocaleString('en-US')}</span></div></div>
      <//>
    </div>
    <h4 class="asub">Biggest movers: last 30 days against the 30 before</h4>
    <${DataTable} rows=${moverRows(d.biggestMovers)} columns=${['title', 'now', 'before', 'change']} empty="No movers yet." />
    <div class="agrid">
      <${Panel} title="Top 25 games, all time" wide=${true}><${RankList} rows=${topRows(d.topGames, 'title', 'total', 25)} /><//>
      <${Panel} title="Top 25 members, all time" wide=${true}><${RankList} rows=${userRows(d.topUsers, 'downloads', 25)} /><//>
    </div>
  </div>`;
}

function CollectionKind({ kind, o }) {
  const daily = collectionDaily(o);
  const hours = arraySeries(o.hours, Array.from({ length: 24 }, (_, i) => String(i)));
  const dows = arraySeries(o.dows, DOW_LABELS);
  const names = (list, n) => topRows(list, 'name', 'value', n);
  return html`<div>
    <h4 class="asub">${kind}</h4>
    <${Cards} items=${collectionCards(o, kind)} />
    <div class="agrid">
      <${Panel} title=${'Downloaded per day, last 30 days (' + (kind === 'Music' ? 'albums' : 'issues') + ')'} wide=${true}><${BarChart} labels=${daily.labels} values=${daily.values} every=${5} unit=${kind === 'Music' ? 'albums' : 'issues'} what="Each bar is one day." /><//>
      <${Panel} title="By hour of day (Eastern)"><p class="sub">A 24-hour clock: each spoke is one hour, midnight at the top. Hover a spoke for the count.</p><${Clock} hours=${hours.values} unit=${kind === 'Music' ? 'albums' : 'issues'} /><//>
      <${Panel} title="By day of week"><${BarChart} labels=${dows.labels} values=${dows.values} every=${1} unit=${kind === 'Music' ? 'albums' : 'issues'} what="Each bar is one day of the week." /><//>
      <${Panel} title=${kind === 'Music' ? 'Most downloaded artists, 30 days' : 'Most downloaded series, 30 days'}><${RankList} rows=${names(kind === 'Music' ? o.topArtists : o.topSeries, 10)} /><//>
      <${Panel} title=${kind === 'Music' ? 'Most downloaded albums, 30 days' : 'Most downloaded volumes, 30 days'}><${RankList} rows=${names(o.topUnits, 10)} /><//>
      <${Panel} title=${'Top ' + kind + ' collectors, 30 days'}><${RankList} rows=${userRows(o.topUsers, 'items', 10)} /><//>
    </div>
  </div>`;
}

function CollectionsPage() {
  const [st, reload] = useAdminData('collections', {}, 300);
  if (!st.data) return html`<${Status} state=${st} onRetry=${reload} />`;
  const d = st.data, dl = d.downloads || {};
  return html`<div>
    <p class="sval">Download numbers are counted from 2026-10-20, so they start small and grow.</p>
    ${dl.Music ? html`<${CollectionKind} kind="Music" o=${dl.Music} />` : ''}
    ${dl.Comics ? html`<${CollectionKind} kind="Comics" o=${dl.Comics} />` : ''}
    <h4 class="asub">Music and Comics requests</h4>
    <${DataTable} rows=${requestsSummary(d.requests)} columns=${['category', 'status', 'requests']} empty="No requests." />
    <h4 class="asub">What is in the library</h4>
    <${Tree} value=${d.catalog || {}} />
  </div>`;
}

function ReliabilityPage() {
  const [st, reload] = useAdminData('reliability', {}, 120);
  if (!st.data) return html`<${Status} state=${st} onRetry=${reload} />`;
  const d = st.data, daily = dailyUptime(d.daily);
  return html`<div>
    <p class="sval">Monitoring since ${d.monitoringSince ? new Date(d.monitoringSince).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'short' }) : 'unknown'}. Each service is checked every minute.</p>
    <h4 class="asub">Uptime by service</h4>
    <${DataTable} rows=${uptimeRows(d.uptime)} columns=${['service', 'last24h', 'last7days', 'last30days']} empty="No data yet." />
    <div class="agrid"><${Panel} title="Percent of each day with every service up" wide=${true}><${BarChart} labels=${daily.labels} values=${daily.values} colors=${daily.colors} every=${3} fmt=${(v) => v + '%'} what="Each bar is one day. Height is the share of that day with every service up. Green is 99.9% or better, orange 90% or better, red below." /><//></div>
    <h4 class="asub">Outages</h4>
    <${DataTable} rows=${outageRows(d.outages)} columns=${['service', 'type', 'started', 'length']} empty="No outages recorded since monitoring began." />
  </div>`;
}

function IpBansPage() {
  const [st, reload] = useAdminData('ipbans', {}, 0);
  const [actionUi, act] = useAdminAction(() => reload());
  const [ip, setIp] = useState('');
  const [reason, setReason] = useState('');
  const [uid, setUid] = useState('');
  const [who, setWho] = useState('');
  const [found, setFound] = useState(null);
  const lookup = async () => {
    const w = who.trim(); const r = await api.adminGet('lookup', /^\d+$/.test(w) ? { telegramId: w } : { username: w });
    setFound(r && r.ok && r.data ? r.data : { error: (r && r.error && r.error.message) || 'Not found' });
  };
  if (!st.data) return html`<${Status} state=${st} onRetry=${reload} />`;
  const rows = Object.entries(st.data.bannedIps || {}).map(([addr, v]) => ({ ip: addr, reason: (v && v.reason) || '', bannedAt: (v && v.bannedAt) || '', bannedBy: (v && v.bannedBy) || '' }));
  return html`<div>
    <${Cards} items=${[{ label: 'Banned addresses', value: String(st.data.totalBanned || 0), hint: '' }, { label: 'Members tracked', value: String(st.data.totalUsersTracked || 0), hint: '' }]} />
    ${actionUi}
    <div class="afilters"><input class="search" type="text" placeholder="IP address" aria-label="IP address" value=${ip} onInput=${(e) => setIp(e.target.value)} /><input class="search" type="text" placeholder="Reason" aria-label="Reason" value=${reason} onInput=${(e) => setReason(e.target.value)} /><button class="dbtn" disabled=${!ip.trim()} onClick=${() => { act('banIp', { ip: ip.trim(), reason }); setIp(''); setReason(''); }}>Ban this address</button></div>
    <div class="afilters"><input class="search" type="text" placeholder="Telegram id to ban (digits)" aria-label="Telegram id to ban (digits)" value=${uid} onInput=${(e) => setUid(e.target.value)} /><button class="dbtn" disabled=${!/^\d{3,20}$/.test(uid.trim())} onClick=${() => { act('banUser', { telegramId: uid.trim(), reason }); setUid(''); }}>Ban this member's addresses</button>
      <input class="search" type="text" placeholder="Look up: @username or Telegram id" aria-label="Look up: @username or Telegram id" value=${who} onInput=${(e) => setWho(e.target.value)} /><button class="dbtn" disabled=${!who.trim()} onClick=${lookup}>Look up</button></div>
    ${found ? html`<div class="apanel"><h4>Member lookup</h4>${found.error ? html`<div class="notice">${found.error}</div>` : html`<${Tree} value=${found} />`}</div>` : ''}
    <${DataTable} rows=${rows} columns=${['ip', 'reason', 'bannedAt', 'bannedBy']} empty="No banned addresses." extra=${(r) => html`<button class="dbtn" onClick=${() => act('unbanIp', { ip: r.ip })}>Unban</button>`} />
  </div>`;
}

function ConsolePage() {
  const [text, setText] = useState('');
  const [log, setLog] = useState([{ cmd: 'help', out: HELP }]);
  const [busy, setBusy] = useState(false);
  const hist = useRef({ list: [], at: -1 });
  const box = useRef(null);
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [log]);
  const run = async () => {
    const cmd = text.trim();
    if (!cmd || busy) return;
    hist.current.list.push(cmd); hist.current.at = -1;
    setText(''); setBusy(true);
    let out;
    try { out = await runCommand(api, cmd); } catch (e) { out = 'Did not work: ' + (e && e.message ? e.message : e); }
    setBusy(false);
    setLog((l) => (cmd.toLowerCase() === 'clear' ? [] : l.concat([{ cmd, out }]).slice(-60)));
  };
  const key = (e) => {
    if (e.key === 'Enter') run();
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      const h = hist.current; if (!h.list.length) return;
      e.preventDefault();
      h.at = e.key === 'ArrowUp' ? (h.at < 0 ? h.list.length - 1 : Math.max(0, h.at - 1)) : (h.at < 0 ? -1 : h.at + 1);
      if (h.at >= h.list.length) h.at = -1;
      setText(h.at < 0 ? '' : h.list[h.at]);
    }
  };
  return html`<div>
    <${Panel} title="Owner console" wide=${true}>
      <p class="sub">The same commands as the website's owner console. Bans and admin changes ask you to confirm first. Type help for the list.</p>
      <div class="arow"><input class="search wide" type="text" style="flex:1 1 auto;width:auto;max-width:none;min-width:0" placeholder="Type a command (try: lookup @name)" aria-label="Type a command (try: lookup @name)" value=${text} onInput=${(e) => setText(e.target.value)} onKeyDown=${key} disabled=${busy} /><button class="primary" disabled=${busy || !text.trim()} onClick=${run}>${busy ? 'Working...' : 'Run'}</button></div>
      <pre class="aconsole" ref=${box}>${log.map((x) => '> ' + x.cmd + '\n' + x.out).join('\n\n') || 'Cleared.'}</pre>
    <//>
  </div>`;
}
function AccessPage() {
  const [st, reload] = useAdminData('access', {}, 0);
  const [actionUi, act] = useAdminAction(() => reload());
  const [list, setList] = useState('request');
  const [id, setId] = useState('');
  if (!st.data) return html`<${Status} state=${st} onRetry=${reload} />`;
  const eff = st.data.effective || {};
  const handles = st.data.handles || {};   // id -> @name, sent by the site
  const rows = [].concat((eff.channelAdminIds || []).map((x) => ({ id: String(x), list: 'channel', role: 'Full admin' })), (eff.requestAdminIds || []).map((x) => ({ id: String(x), list: 'request', role: 'Request admin' }))).map((r) => ({ ...r, name: tgRef(r.id, handles[r.id]) }));
  return html`<div>
    <p class="sval">Who counts as an admin. The list below shows the list chosen in the box, and Add puts a new id on that same list. Owners are set in the site's own settings and are not changed here.</p>
    ${actionUi}
    <div class="afilters"><label>List <select aria-label="Which list" value=${list} onChange=${(e) => setList(e.target.value)}><option value="request">Request admin (requests only) - ${(eff.requestAdminIds || []).length}</option><option value="channel">Full admin - ${(eff.channelAdminIds || []).length}</option></select></label><input class="search" type="text" placeholder="Telegram id (digits)" aria-label="Telegram id (digits)" value=${id} onInput=${(e) => setId(e.target.value)} /><button class="dbtn" disabled=${!/^\d{3,20}$/.test(id.trim())} onClick=${() => { act('accessAdd', { list, id: id.trim() }); setId(''); }}>Add</button></div>
    <${DataTable} rows=${rows.filter((r) => r.list === list)} columns=${['name', 'role']} empty=${'Nobody is on the ' + (list === 'channel' ? 'Full admin' : 'Request admin') + ' list.'} extra=${(r) => html`<button class="dbtn" onClick=${() => act('accessRemove', { list: r.list, id: r.id })}>Remove</button>`} />
  </div>`;
}

function ControlsPage() {
  const [actionUi, act] = useAdminAction(null);
  const [job, reloadJob] = useAdminData('refetchStatus', {}, 4);
  const j = job.data && job.data.status ? job.data.status : null;
  return html`<div>
    ${actionUi}
    <div class="acontrols">
      <div class="acard"><div class="alabel">Mirror quota</div><div class="ahint">Mark every PC and PCVR mirror as available again after the storage provider's limit resets.</div><button class="dbtn" onClick=${() => act('resetQuota', {})}>Reset mirror quota</button></div>
      <div class="acard"><div class="alabel">Game art</div><div class="ahint">Look every game up again on Steam and SteamGridDB. A long job on the server: one run at a time.</div>
        ${j && j.running ? html`<div class="ahint">Running: ${Number(j.processed || 0).toLocaleString('en-US')} of ${Number(j.total || 0).toLocaleString('en-US')} done, ${Number(j.updated || 0).toLocaleString('en-US')} updated, ${Number(j.failures || 0).toLocaleString('en-US')} failed.</div>` : j && j.finishedAt ? html`<div class="ahint">Last run finished: ${Number(j.processed || 0).toLocaleString('en-US')} checked, ${Number(j.updated || 0).toLocaleString('en-US')} updated, ${Number(j.failures || 0).toLocaleString('en-US')} failed${j.error ? '. Error: ' + j.error : ''}.</div>` : ''}
        <div class="dbtns"><button class="dbtn" disabled=${!!(j && j.running)} onClick=${() => { act('refetchArt', { force: false }); setTimeout(reloadJob, 1500); }}>Re-fetch all art</button><button class="dbtn" disabled=${!!(j && j.running)} onClick=${() => { act('refetchArt', { force: true }); setTimeout(reloadJob, 1500); }}>Force re-fetch everything</button></div></div>
      <div class="acard"><div class="alabel">Art overrides</div><div class="ahint">Re-read the override list and clear the browse cache, so art changes show up without a restart.</div><button class="dbtn" onClick=${() => act('reloadOverrides', {})}>Reload overrides</button></div>
      <div class="acard"><div class="alabel">Server</div><div class="ahint">Restart the website. Everyone is disconnected for about a minute.</div><button class="primary danger" onClick=${() => act('restartServer', {})}>Restart the server</button></div>
    </div>
  </div>`;
}

export function AdminView({ admin, initialTab, openId }) {
  const tabs = useMemo(() => adminTabs(admin && admin.role, admin && admin.canManage), [admin]);
  const [tab, setTab] = useState(() => (initialTab && tabs.some((t) => t[0] === initialTab) ? initialTab : (tabs[0] ? tabs[0][0] : '')));
  // Month in review look on every tab (Dec 2 2026): the header shrinks into a slim tab bar on scroll, blocks grow in as they arrive.
  const pageRef = useRef(null);
  const small = useScrolledPast(pageRef, 120, [tab]);
  const lifted = useScrolledPast(pageRef, 4, [tab]);
  useRevealOnScroll(pageRef, [tab]);
  if (!tabs.length) return html`<div class="empty">The admin pages are for owners and admins.</div>`;
  const cur = tabs.some((t) => t[0] === tab) ? tab : tabs[0][0];
  const [pdfMsg, setPdfMsg] = useState('');
  const savePdf = async () => { setPdfMsg(''); const r = await api.savePdf('ARMGDDN ' + ((tabs.find((t) => t[0] === cur) || [])[1] || 'Admin')); setPdfMsg(r && r.ok && r.data && r.data.saved ? 'Saved ' + r.data.name : r && r.ok ? '' : 'Could not save: ' + ((r && r.error && r.error.message) || 'no answer')); };
  const curLabel = (tabs.find((t) => t[0] === cur) || [])[1] || 'Admin';
  const pick = (id) => { setTab(id); const pane = pageRef.current && scrollPane(pageRef.current); try { (pane && pane.scrollTo ? pane : window).scrollTo({ top: 0 }); } catch (e) { /* no scroll */ } };
  return html`<main class=${'adminpage mv h-' + (TAB_HUE[cur] ?? 0)} ref=${pageRef}>
    <div class=${'adminhead mvhead' + (small ? ' small' : '') + (lifted ? ' lifted' : '') + (cur === 'review' ? ' still' : '')}>
      <div class="mvtitle"><span class="mvkicker">${admin && admin.role === 'owner' ? 'Owner' : 'Admin'} · ${tabs.length} pages</span><h2 key=${cur}>${[...curLabel].map((c, i) => html`<span key=${i} style=${'--i:' + i}>${c}</span>`)}</h2></div>
      <nav class="atabs">${tabs.map(([id, label]) => html`<button key=${id} class=${(id === cur ? 'tab on' : 'tab') + ' h-' + (TAB_HUE[id] ?? 0)} onClick=${() => pick(id)}>${label}</button>`)}</nav>
      <div class="mvtools"><button class="dbtn" onClick=${savePdf}>Save this page as PDF</button>${pdfMsg ? html`<span class="sval">${pdfMsg}</span>` : ''}</div>
    </div>
    ${cur === 'overview' ? html`<${Overview} />` : cur === 'review' ? html`<${MonthReview} useAdminData=${useAdminData} Status=${Status} />` : cur === 'analytics' ? html`<${AnalyticsPage} />` : cur === 'collections' ? html`<${CollectionsPage} />` : cur === 'reliability' ? html`<${ReliabilityPage} />` : cur === 'system' ? html`<${SystemPage} />` : cur === 'activity' ? html`<${ActivityPage} />` : cur === 'missing' ? html`<${MissingPage} />` : cur === 'ipbans' ? html`<${IpBansPage} />` : cur === 'access' ? html`<${AccessPage} />` : cur === 'console' ? html`<${ConsolePage} />` : cur === 'controls' ? html`<${ControlsPage} />` : cur === 'queue' ? html`<${QueuePage} />` : cur === 'requests' ? html`<${RequestsPage} key="requests" owner=${!!(admin && admin.role === 'owner')} openId=${openId} />` : html`<${RequestsPage} key="audit" audit=${true} />`}
  </main>`;
}
