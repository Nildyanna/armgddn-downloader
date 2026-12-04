// Friends (George, Dec 2 2026, phase 1): add someone by @name or Telegram ID, answer requests with an editable reply that starts pre-filled,
// see your friends and the requests waiting, unfriend, block and report. The site (routes/friends.js) does every check: members can add
// members only, staff and owners can add anyone, 20 requests a day, 30 days before asking again after a no. Requests and answers arrive
// through the Inbox; an Inbox item about a friend request opens this tab on that request.
// Messages (Dec 3 2026): friends only, text only (the site takes links and @names out), kept 90 days, private unless one is reported. The open
// conversation checks for new messages every 5 seconds; the tab's unread number is checked every minute by app.mjs.
import { html, useState, useEffect, useRef } from '../../native/vendor/ui.mjs';
import { gameShareText, parseGameShare } from './qol.mjs';
import { t as tr } from './i18n.mjs';

const api = window.nativeAPI;

export const ACCEPT_REPLY = 'Hey! Accepted. Happy downloading.';
export const DECLINE_REPLY = "Thanks, but I'm keeping my friends list small.";
export const TEXT_MAX = 200;
export const MESSAGE_MAX = 1000;
export const CHAT_POLL_MS = 5000;
export const PRIVACY_NOTE = 'Text only: links and @names are taken out. Messages are kept for 90 days and stay between you two, unless one is reported: then the owners see that message and the 20 before it.';

/** Messages merged by id, oldest first, without repeats. */
export function mergeMessages(have, more) {
  const m = new Map(); for (const x of [...(have || []), ...(more || [])]) if (x && x.id != null) m.set(x.id, x);
  return [...m.values()].sort((a, b) => a.id - b.id);
}
/** '3:04 PM' today, 'Dec 2, 3:04 PM' before that. */
export function msgTime(at, now = Date.now()) {
  const d = new Date(Number(at || 0)), n = new Date(now);
  const t = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return d.toDateString() === n.toDateString() ? t : d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ', ' + t;
}

/** "3 min ago", "2 h ago", "5 d ago", or the date. */
export function ago(ts, now = Date.now()) {
  const s = Math.max(0, Math.round((now - Number(ts || 0)) / 1000));
  if (s < 60) return tr('just now');
  if (s < 3600) return tr('{n} min ago', { n: Math.floor(s / 60) });
  if (s < 86400) return tr('{n} h ago', { n: Math.floor(s / 3600) });
  if (s < 30 * 86400) return tr('{n} d ago', { n: Math.floor(s / 86400) });
  return new Date(Number(ts)).toLocaleDateString();
}
/** The add box takes '@name', 'name' or a Telegram ID. */
export function looksLikeTarget(q) {
  const t = String(q || '').trim();
  return /^\d{3,20}$/.test(t) || /^@?[A-Za-z0-9_]{3,64}$/.test(t);
}

function Answer({ req, onDone, say }) {
  const [choice, setChoice] = useState('');
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const pick = (c) => { setChoice(c); setReply(c === 'accept' ? ACCEPT_REPLY : DECLINE_REPLY); };
  const send = async () => {
    setBusy(true);
    const r = await api.friendAct('answer', { id: req.id, accept: choice === 'accept', reply });
    setBusy(false);
    if (r.ok) { say(choice === 'accept' ? tr('You and {name} are friends now.', { name: req.from.name }) : 'Declined.'); onDone(); }
    else say(r.error ? r.error.message : 'Could not send your answer.');
  };
  const report = async () => {
    setBusy(true);
    const r = await api.friendAct('report', { id: req.id });
    setBusy(false);
    if (r.ok) { say('Reported to the owners, and blocked.'); onDone(); } else say(r.error ? r.error.message : 'Could not report it.');
  };
  return html`<li class="frow freq" data-req=${req.id}>
    <div class="fwho"><b>${req.from.name}</b><span class="fwhen">${ago(req.createdAt)}</span></div>
    ${req.note ? html`<p class="fnote">${req.note}</p>` : ''}
    ${!choice ? html`<div class="dbtns">
        <button class="primary" disabled=${busy} onClick=${() => pick('accept')}>Accept</button>
        <button class="dbtn" disabled=${busy} onClick=${() => pick('decline')}>Decline</button>
        <button class="dbtn fquiet" disabled=${busy} onClick=${report} title="Send this request to the owners and block the sender">Report</button></div>`
      : html`<div class="reqform freply">
        <label for=${'rep' + req.id}>${choice === 'accept' ? 'Your reply (you can change it)' : 'Your reply (you can change it, or clear it to say nothing)'}</label>
        <textarea id=${'rep' + req.id} rows="2" maxlength=${TEXT_MAX} value=${reply} onInput=${(e) => setReply(e.target.value)}></textarea>
        <div class="dbtns"><button class="primary" disabled=${busy} onClick=${send}>${choice === 'accept' ? 'Accept and send' : 'Decline and send'}</button>
          <button class="dbtn" disabled=${busy} onClick=${() => setChoice('')}>Back</button><span class="fcount">${reply.length}/${TEXT_MAX}</span></div></div>`}
  </li>`;
}

function Chat({ friend, say, onBack, onOpenGame }) {
  const [msgs, setMsgs] = useState([]);
  const [more, setMore] = useState(false);
  const [err, setErr] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [reporting, setReporting] = useState(0);
  const box = useRef(null);
  const last = useRef(0);
  const ready = useRef(false);   // the first load is in (the interval below would otherwise see a stale `loaded`)
  const toEnd = () => requestAnimationFrame(() => { const b = box.current; if (b) b.scrollTop = b.scrollHeight; });
  const take = (list) => setMsgs((m) => { const n = mergeMessages(m, list); last.current = n.length ? n[n.length - 1].id : 0; return n; });
  useEffect(() => {
    let live = true;
    api.friendMessages(friend.id).then((r) => {
      if (!live) return;
      setLoaded(true); ready.current = true;
      if (r.ok && r.data) { take(r.data.messages || []); setMore(!!r.data.more); toEnd(); } else setErr((r.error && r.error.message) || 'Could not load the messages');
    });
    const t = setInterval(() => {
      if (document.hidden || !ready.current) return;
      api.friendMessages(friend.id, { after: last.current }).then((r) => {
        if (!live || !r.ok || !r.data || !(r.data.messages || []).length) return;
        const b = box.current, atEnd = !b || b.scrollHeight - b.scrollTop - b.clientHeight < 80;
        take(r.data.messages); if (atEnd) toEnd();
      });
    }, CHAT_POLL_MS);
    return () => { live = false; clearInterval(t); };
  }, [friend.id]);
  const older = async () => {
    if (!msgs.length) return;
    const b = box.current, h = b ? b.scrollHeight : 0;
    const r = await api.friendMessages(friend.id, { before: msgs[0].id });
    if (r.ok && r.data) { take(r.data.messages || []); setMore(!!r.data.more); requestAnimationFrame(() => { if (b) b.scrollTop = b.scrollHeight - h; }); }
  };
  const send = async () => {
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true); setNote('');
    const r = await api.friendAct('message', { to: friend.id, text: t });
    setBusy(false);
    if (r.ok && r.data && r.data.message) { take([r.data.message]); setText(''); if (r.data.cleaned) setNote('Links and @names were taken out of that message.'); toEnd(); }
    else setNote((r.error && r.error.message) || 'Could not send it.');
  };
  const report = async (m) => {
    if (reporting !== m.id) { setReporting(m.id); return; }
    const r = await api.friendAct('report-message', { id: m.id });
    if (r.ok) { say(tr('Reported to the owners, and {name} is blocked.', { name: friend.name })); onBack(true); } else { setReporting(0); say((r.error && r.error.message) || 'Could not report it.'); }
  };
  return html`<div class="reqpane friends fchatpane">
    <div class="inboxhead"><button class="dbtn" onClick=${() => onBack(false)}>‹ Friends</button><h2>${friend.name}</h2></div>
    <div class="fchat" ref=${box} role="log" aria-live="polite" aria-label=${tr('Messages with {name}', { name: friend.name })}>
      ${more ? html`<button class="dbtn fmore" onClick=${older}>Show older messages</button>` : ''}
      ${err ? html`<div class="notice">${err}</div>` : !loaded ? html`<div class="loading">Loading…</div>` : !msgs.length ? html`<div class="empty">${tr('No messages yet. Say hi to {name}.', { name: friend.name })}</div>` : ''}
      ${msgs.map((m) => html`<div key=${m.id} class=${'fb ' + (m.mine ? 'mine' : 'theirs')}>
        ${(() => { const g = parseGameShare(m.text); return g ? html`<div class="fgame"><span class="fgamek">${m.mine ? 'You sent a game' : tr('{name} sent you a game', { name: friend.name })}</span><b>${g.title}</b><span class="fgamer">${g.remote}</span>${g.note ? html`<p>${g.note}</p>` : ''}${onOpenGame ? html`<button class="dbtn" onClick=${() => onOpenGame(g.remote, g.title)}>${tr('Open in {remote}', { remote: g.remote })}</button>` : ''}</div>` : html`<p>${m.text}</p>`; })()}
        <span class="fbmeta">${msgTime(m.at)}${!m.mine ? html` · <button class=${'flink' + (reporting === m.id ? ' warn' : '')} onClick=${() => report(m)} onBlur=${() => setReporting(0)}>${reporting === m.id ? 'Report and block?' : 'Report'}</button>` : ''}</span>
      </div>`)}
    </div>
    <div class="reqform fcompose">
      <textarea aria-label=${'Message to ' + friend.name} rows="2" maxlength=${MESSAGE_MAX} placeholder=${'Message ' + friend.name} value=${text}
        onInput=${(e) => setText(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}></textarea>
      <div class="dbtns"><button class="primary" disabled=${busy || !text.trim()} onClick=${send}>Send</button>
        <span class="fcount">${text.length}/${MESSAGE_MAX} · Enter sends, Shift+Enter for a new line</span>
        ${note ? html`<span class="fmsg" role="status">${note}</span>` : ''}</div>
      <p class="sub fprivacy">${PRIVACY_NOTE}</p>
    </div>
  </div>`;
}

export function FriendsView({ say, focusRequest, openChat, onUnread, onOpenGame }) {
  const [st, setSt] = useState({ loading: true, data: null, error: '' });
  const [to, setTo] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [opened, setOpened] = useState(null);
  const [chat, setChat] = useState(null);
  const root = useRef(null);
  const load = async () => {
    const r = await api.friends();
    if (r.ok && r.data) { setSt({ loading: false, data: r.data, error: '' }); if (onUnread) onUnread(Number(r.data.unread) || 0); }
    else setSt({ loading: false, data: null, error: (r.error && r.error.message) || 'Could not load your friends' });
  };
  useEffect(() => { load(); }, []);
  // From an Inbox message item: open that friend's conversation once the list is in.
  useEffect(() => { if (!openChat || !st.data || !st.data.friends) return; const f = st.data.friends.find((x) => x.id === String(openChat)); if (f) setChat(f); }, [openChat, st.data]);
  // From the Inbox: the request it is about. Waiting for you: scrolled to and highlighted. Already answered (or one you sent): shown on its own.
  useEffect(() => {
    if (!focusRequest) return;
    api.friendRequest(focusRequest).then((r) => { if (r.ok && r.data && r.data.request) setOpened(r.data.request); });
  }, [focusRequest]);
  useEffect(() => {
    if (!opened || !root.current) return;
    const el = root.current.querySelector('[data-req="' + opened.id + '"]');
    if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('flash'); }
  }, [opened, st.data]);

  const send = async () => {
    if (!looksLikeTarget(to)) { setMsg({ bad: true, text: 'Type an @name or a Telegram ID.' }); return; }
    setBusy(true); setMsg(null);
    const r = await api.friendAct('request', { to: to.trim(), note });
    setBusy(false);
    if (r.ok) { setMsg({ text: tr('Request sent to {name}.', { name: (r.data.to && r.data.to.name) || to }) }); setTo(''); setNote(''); load(); }
    else setMsg({ bad: true, text: (r.error && r.error.message) || 'Could not send it.' });
  };
  const act = async (action, payload, done) => {
    const r = await api.friendAct(action, payload);
    if (r.ok) { say(done); load(); } else say((r.error && r.error.message) || 'Could not do that.');
  };

  if (st.loading) return html`<div class="reqpane"><div class="loading">Loading…</div></div>`;
  if (!st.data) return html`<div class="reqpane"><div class="notice">${st.error}</div></div>`;
  const d = st.data;
  if (!d.enabled) return html`<div class="reqpane"><h2>Friends</h2><div class="empty">Friends is not open yet. It will show up here when it is.</div></div>`;
  if (chat) return html`<${Chat} friend=${chat} say=${say} onOpenGame=${onOpenGame} onBack=${() => { setChat(null); load(); }} />`;
  const shown = opened && !d.incoming.some((x) => x.id === opened.id) ? opened : null;

  return html`<div class="reqpane friends" ref=${root}>
    <div class="inboxhead"><h2>Friends</h2><span class="sval">${tr(d.friends.length === 1 ? '{n} friend' : '{n} friends', { n: d.friends.length })}</span><button class="dbtn" onClick=${load}>Refresh</button></div>

    ${shown ? html`<div class="reqform fopened">
      <b>${shown.mine ? tr('Your request to {name}', { name: shown.to.name }) : tr('Request from {name}', { name: shown.from.name })}</b>
      <span class="sub">${shown.status === 'accepted' ? 'Accepted' : shown.status === 'declined' ? 'Declined' : shown.status === 'cancelled' ? 'Cancelled' : 'Waiting for an answer'}${shown.answeredAt ? ' · ' + ago(shown.answeredAt) : ''}</span>
      ${shown.reply ? html`<p class="fnote">“${shown.reply}”</p>` : ''}</div>` : ''}

    <div class="reqform fadd">
      <label for="fto"><b>Add a friend</b> <span class="sub">${tr(d.staff ? 'by @name or Telegram ID' : 'by @name or Telegram ID. Members can add other members')}</span></label>
      <input id="fto" placeholder="@name or Telegram ID" value=${to} onInput=${(e) => setTo(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter') send(); }} />
      <label for="fnote" class="sub">A short note (optional)</label>
      <textarea id="fnote" rows="2" maxlength=${TEXT_MAX} placeholder="Hey, it's me from the chat" value=${note} onInput=${(e) => setNote(e.target.value)}></textarea>
      <div class="dbtns"><button class="primary" disabled=${busy || !to.trim()} onClick=${send}>Send request</button>
        ${msg ? html`<span class=${'fmsg' + (msg.bad ? ' bad' : '')} role="status">${msg.text}</span>` : ''}</div>
    </div>

    ${d.incoming.length ? html`<h3 class="fh">Waiting for you <span class="chip">${d.incoming.length}</span></h3>
      <ul class="flist">${d.incoming.map((r) => html`<${Answer} key=${r.id} req=${r} say=${say} onDone=${load} />`)}</ul>` : ''}

    <h3 class="fh">Your friends</h3>
    ${d.friends.length ? html`<ul class="flist">${d.friends.map((f) => html`<li class="frow" key=${f.id}>
        <div class="fwho"><b>${f.name}${f.unread ? html` <span class="chip fchip">${tr('{n} new', { n: f.unread })}</span>` : ''}</b>
          <span class="fwhen">${f.last ? (f.last.mine ? tr('You:') + ' ' : '') + f.last.text + ' · ' + ago(f.last.at) : tr('friends since {date}', { date: new Date(f.since).toLocaleDateString() })}</span></div>
        <div class="dbtns"><button class="primary" onClick=${() => setChat(f)}>Message</button>
          <button class="dbtn" onClick=${() => act('remove', { userId: f.id }, tr('Removed {name}.', { name: f.name }))}>Unfriend</button>
          <button class="dbtn fquiet" onClick=${() => act('block', { userId: f.id }, tr('Blocked {name}.', { name: f.name }))}>Block</button></div></li>`)}</ul>`
      : html`<div class="empty">No friends yet. Add someone above by their @name or Telegram ID.</div>`}

    ${d.outgoing.length ? html`<h3 class="fh">Requests you sent</h3>
      <ul class="flist">${d.outgoing.map((r) => html`<li class="frow" key=${r.id} data-req=${r.id}>
        <div class="fwho"><b>${r.to.name}</b><span class="fwhen">${tr('sent {when}', { when: ago(r.createdAt) })}</span></div>
        <div class="dbtns"><button class="dbtn" onClick=${() => act('cancel', { id: r.id }, 'Request cancelled.')}>Cancel</button></div></li>`)}</ul>` : ''}

    ${d.blocked.length ? html`<h3 class="fh">Blocked</h3>
      <ul class="flist">${d.blocked.map((b) => html`<li class="frow" key=${b.id}>
        <div class="fwho"><b>${b.name}</b><span class="fwhen">they can't send you requests</span></div>
        <div class="dbtns"><button class="dbtn" onClick=${() => act('unblock', { userId: b.id }, tr('Unblocked {name}.', { name: b.name }))}>Unblock</button></div></li>`)}</ul>` : ''}
  </div>`;
}

// Send to a friend (George, Dec 4 2026): from a game's Details, pick a friend, add a note if you like, and the game arrives in your chat with them as a
// card with an Open button. It is an ordinary message, so the site's rules for messages (friends only, no links) apply.
export function SendToFriend({ item, remote, say, onClose, onOpenChat }) {
  const [list, setList] = useState(null);
  const [err, setErr] = useState('');
  const [to, setTo] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => { let live = true; api.friends().then((r) => { if (!live) return; if (r.ok && r.data) { const f = r.data.friends || []; setList(f); if (f.length === 1) setTo(f[0].id); } else setErr((r.error && r.error.message) || 'Could not load your friends'); }); return () => { live = false; }; }, []);
  const text = gameShareText(item, remote, note);
  const send = async () => {
    if (!to || !text || busy) return;
    setBusy(true); setErr('');
    const r = await api.friendAct('message', { to, text });
    setBusy(false);
    if (r.ok && r.data && r.data.message) { const f = (list || []).find((x) => x.id === to); say('Sent to ' + (f ? f.name : 'your friend')); onClose(); }
    else setErr((r.error && r.error.message) || 'Could not send it.');
  };
  if (err && list === null) return html`<div class="notice">${err}</div>`;
  if (list === null) return html`<div class="loading">Loading your friends…</div>`;
  if (!list.length) return html`<div class="fshare"><p>You have no friends in the App yet. Add someone on the Friends page, then send them games from here.</p>${onOpenChat ? html`<div class="dbtns"><button class="dbtn primary" onClick=${() => { onClose(); onOpenChat(); }}>Open Friends</button></div>` : ''}</div>`;
  return html`<div class="fshare">
    <ul class="fsharelist" role="radiogroup" aria-label="Send it to">${list.map((f) => html`<li key=${f.id}><label><input type="radio" name="fshare-to" checked=${to === f.id} onChange=${() => setTo(f.id)} /> ${f.name}</label></li>`)}</ul>
    <label class="dplabel" for="fshare-note">A note (optional)</label>
    <textarea id="fshare-note" rows="3" maxlength="700" placeholder="For example: you said you wanted a co-op game" value=${note} onInput=${(e) => setNote(e.target.value)}></textarea>
    ${err ? html`<div class="derr">${err}</div>` : ''}
    <div class="dbtns"><button class="dbtn primary" disabled=${busy || !to || !text} onClick=${send}>${busy ? 'Sending...' : 'Send'}</button><button class="dbtn" disabled=${busy} onClick=${onClose}>Cancel</button></div>
    <p class="sub fprivacy">${PRIVACY_NOTE}</p>
  </div>`;
}
