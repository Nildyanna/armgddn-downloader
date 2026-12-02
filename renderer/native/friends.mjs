// Friends (George, Dec 2 2026, phase 1): add someone by @name or Telegram ID, answer requests with an editable reply that starts pre-filled,
// see your friends and the requests waiting, unfriend, block and report. The site (routes/friends.js) does every check: members can add
// members only, staff and owners can add anyone, 20 requests a day, 30 days before asking again after a no. Requests and answers arrive
// through the Inbox; an Inbox item about a friend request opens this tab on that request.
import { html, useState, useEffect, useRef } from '../../native/vendor/ui.mjs';

const api = window.nativeAPI;

export const ACCEPT_REPLY = 'Hey! Accepted. Happy downloading.';
export const DECLINE_REPLY = "Thanks, but I'm keeping my friends list small.";
export const TEXT_MAX = 200;

/** "3 min ago", "2 h ago", "5 d ago", or the date. */
export function ago(ts, now = Date.now()) {
  const s = Math.max(0, Math.round((now - Number(ts || 0)) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return Math.floor(s / 60) + ' min ago';
  if (s < 86400) return Math.floor(s / 3600) + ' h ago';
  if (s < 30 * 86400) return Math.floor(s / 86400) + ' d ago';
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
    if (r.ok) { say(choice === 'accept' ? `You and ${req.from.name} are friends now.` : 'Declined.'); onDone(); }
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

export function FriendsView({ say, focusRequest }) {
  const [st, setSt] = useState({ loading: true, data: null, error: '' });
  const [to, setTo] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [opened, setOpened] = useState(null);
  const root = useRef(null);
  const load = async () => {
    const r = await api.friends();
    if (r.ok && r.data) setSt({ loading: false, data: r.data, error: '' });
    else setSt({ loading: false, data: null, error: (r.error && r.error.message) || 'Could not load your friends' });
  };
  useEffect(() => { load(); }, []);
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
    if (r.ok) { setMsg({ text: `Request sent to ${(r.data.to && r.data.to.name) || to}.` }); setTo(''); setNote(''); load(); }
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
  const shown = opened && !d.incoming.some((x) => x.id === opened.id) ? opened : null;

  return html`<div class="reqpane friends" ref=${root}>
    <div class="inboxhead"><h2>Friends</h2><span class="sval">${d.friends.length} friend${d.friends.length === 1 ? '' : 's'}</span><button class="dbtn" onClick=${load}>Refresh</button></div>

    ${shown ? html`<div class="reqform fopened">
      <b>${shown.mine ? 'Your request to ' + shown.to.name : 'Request from ' + shown.from.name}</b>
      <span class="sub">${shown.status === 'accepted' ? 'Accepted' : shown.status === 'declined' ? 'Declined' : shown.status === 'cancelled' ? 'Cancelled' : 'Waiting for an answer'}${shown.answeredAt ? ' · ' + ago(shown.answeredAt) : ''}</span>
      ${shown.reply ? html`<p class="fnote">“${shown.reply}”</p>` : ''}</div>` : ''}

    <div class="reqform fadd">
      <label for="fto"><b>Add a friend</b> <span class="sub">by @name or Telegram ID${d.staff ? '' : '. Members can add other members'}</span></label>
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
        <div class="fwho"><b>${f.name}</b><span class="fwhen">friends since ${new Date(f.since).toLocaleDateString()}</span></div>
        <div class="dbtns"><button class="dbtn" onClick=${() => act('remove', { userId: f.id }, `Removed ${f.name}.`)}>Unfriend</button>
          <button class="dbtn fquiet" onClick=${() => act('block', { userId: f.id }, `Blocked ${f.name}.`)}>Block</button></div></li>`)}</ul>`
      : html`<div class="empty">No friends yet. Add someone above by their @name or Telegram ID.</div>`}

    ${d.outgoing.length ? html`<h3 class="fh">Requests you sent</h3>
      <ul class="flist">${d.outgoing.map((r) => html`<li class="frow" key=${r.id} data-req=${r.id}>
        <div class="fwho"><b>${r.to.name}</b><span class="fwhen">sent ${ago(r.createdAt)}</span></div>
        <div class="dbtns"><button class="dbtn" onClick=${() => act('cancel', { id: r.id }, 'Request cancelled.')}>Cancel</button></div></li>`)}</ul>` : ''}

    ${d.blocked.length ? html`<h3 class="fh">Blocked</h3>
      <ul class="flist">${d.blocked.map((b) => html`<li class="frow" key=${b.id}>
        <div class="fwho"><b>${b.name}</b><span class="fwhen">they can't send you requests</span></div>
        <div class="dbtns"><button class="dbtn" onClick=${() => act('unblock', { userId: b.id }, `Unblocked ${b.name}.`)}>Unblock</button></div></li>`)}</ul>` : ''}
  </div>`;
}
