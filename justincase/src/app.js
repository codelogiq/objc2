/* Just In Case — application. Vanilla JS, no network access (enforced by CSP). */
(() => {
'use strict';
const X = JICrypto, M = JICModel;
// Captured before anything renders: this is the pristine source we re-embed into a "sealed copy".
const PRISTINE = '<!doctype html>\n' + document.documentElement.outerHTML;
const SEAL_OPEN = '<script id="sealed' + '-data" type="application/json">';
const SEAL_CLOSE = '</scr' + 'ipt>';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtDate = (t) => new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
const LS = 'justincase.vault.v1';
const store = {
  get() { try { return JSON.parse(localStorage.getItem(LS)); } catch { return null; } },
  set(env) { try { localStorage.setItem(LS, JSON.stringify(env)); return true; } catch { return false; } },
  del() { try { localStorage.removeItem(LS); } catch { /* ignore */ } },
};

const sealedEnv = (() => { try { return JSON.parse($('#sealed-data').textContent); } catch { return null; } })();
const S = { mode: sealedEnv ? 'sealed' : 'local', vault: null, session: null, env: null, lastShares: null, includeSecrets: false, focusNew: false };
let saveTimer = null, idleTimer = null;

// ---------------------------------------------------------------- utilities
function toast(msg) {
  $('.toast')?.remove();
  const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; t.setAttribute('role', 'status');
  document.body.append(t); setTimeout(() => t.remove(), 2600);
}
function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
}
const setSave = (t) => { const el = $('#savestate'); if (el) el.textContent = t; };
async function copy(text, ok = 'Copied') { try { await navigator.clipboard.writeText(text); toast(ok); } catch { toast('Select the text and copy it manually'); } }

// ---------------------------------------------------------------- persistence
function queueSave() {
  if (S.mode === 'sealed' || !S.vault) return;
  setSave('Saving…'); clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 500);
}
async function saveNow() {
  clearTimeout(saveTimer);
  if (S.mode === 'sealed' || !S.vault || !S.session) return;
  S.vault.updated = Date.now();
  S.env = await X.seal(S.session, S.vault, S.vault.label || '');
  setSave(store.set(S.env) ? 'Saved · encrypted' : 'Could not save!');
}
function touchIdle() {
  clearTimeout(idleTimer);
  if (!S.vault) return;
  const mins = S.vault.prefs?.autolock ?? 10;
  if (mins > 0) idleTimer = setTimeout(lock, mins * 60000);
}
['pointerdown', 'keydown'].forEach((e) => addEventListener(e, touchIdle, { passive: true }));

async function lock() {
  await saveNow();
  S.vault = null; S.session = null; S.lastShares = null; S.includeSecrets = false; S.env = null;
  clearTimeout(idleTimer); location.hash = '';
  boot();
}

// ---------------------------------------------------------------- boot / auth screens
function boot() {
  const env = S.mode === 'sealed' ? sealedEnv : store.get();
  if (env) return renderUnlock(env);
  renderWelcome();
}

function shell(inner) { $('#app').innerHTML = inner; }

function renderWelcome() {
  let words = 5, pass = X.generatePassphrase(words), own = false;
  shell(`<div class="wrap"><section class="hero">
    <div>
      <p class="pill">Private · offline · free</p>
      <h1>Make it easy for the people who love you.</h1>
      <p class="lede">One encrypted binder with everything your family would scramble to find: accounts, contacts, documents, wishes. It never leaves this device.</p>
      <ul class="pts">
        <li>Guided sections, so you know what to write down</li>
        <li>Split the key among trusted people. No single one can open it alone</li>
        <li>Print it, or seal it into one file that opens in any browser, in 20 years, offline</li>
      </ul>
    </div>
    <form class="card" id="create" autocomplete="off">
      <h2>Create your binder</h2>
      <label class="f"><span>Your name</span><input type="text" id="c-name" required placeholder="e.g. Ada Rivera"></label>
      <div id="passbox"></div>
      <label class="chk" style="margin:14px 0"><input type="checkbox" id="c-ack"> <span>I have written this passphrase down. I understand it cannot be recovered, by anyone, if lost.</span></label>
      <button class="btn primary" id="c-go" disabled style="width:100%;justify-content:center">Create binder</button>
      <p class="small muted" style="margin:12px 0 0"><a href="#" id="c-open">Have a backup or sealed file? Open it</a> · Your data stays in this browser, encrypted.</p>
    </form></section></div>`);
  const paint = () => {
    const bits = own ? X.estimateBits(pass) : X.generatedBits(words);
    $('#passbox').innerHTML = own
      ? `<label class="f"><span>Your passphrase (use a long one)</span><input type="password" id="c-pass" value="${esc(pass)}"></label>
         <div class="meter"><i style="width:${Math.min(100, bits)}%"></i></div><p class="small muted">≈ ${bits} bits (rough). 60+ recommended. <a href="#" id="c-gen">Use a generated one instead</a></p>`
      : `<label class="f"><span>Your passphrase, generated here, on your device</span></label>
         <div class="pass" id="c-pass-show">${esc(pass).replace(/-/g, "-<wbr>")}</div>
         <div class="meter"><i style="width:${Math.min(100, bits)}%"></i></div>
         <p class="small muted">${bits} bits of entropy, strong enough for decades. <a href="#" id="c-regen">Another</a> · <a href="#" id="c-copy">Copy</a> · <a href="#" id="c-own">Use my own</a></p>`;
    $('#c-pass')?.addEventListener('input', (e) => { pass = e.target.value; paint2(); });
    $('#c-regen')?.addEventListener('click', (e) => { e.preventDefault(); pass = X.generatePassphrase(words); paint(); });
    $('#c-copy')?.addEventListener('click', (e) => { e.preventDefault(); copy(pass, 'Passphrase copied. Store it safely'); });
    $('#c-own')?.addEventListener('click', (e) => { e.preventDefault(); own = true; pass = ''; paint(); $('#c-pass').focus(); });
    $('#c-gen')?.addEventListener('click', (e) => { e.preventDefault(); own = false; pass = X.generatePassphrase(words); paint(); });
    paint2();
  };
  const paint2 = () => {
    const ok = $('#c-ack').checked && (!own || X.estimateBits(pass) >= 40);
    $('#c-go').disabled = !ok;
    if (own) { const bits = X.estimateBits(pass); const m = $('.meter i'); if (m) m.style.width = Math.min(100, bits) + '%'; }
  };
  paint();
  $('#c-ack').addEventListener('change', paint2);
  $('#c-open').addEventListener('click', (e) => { e.preventDefault(); openImportDialog(); });
  $('#create').addEventListener('submit', async (e) => {
    e.preventDefault(); const btn = $('#c-go'); btn.disabled = true; btn.textContent = 'Deriving key…';
    S.vault = M.emptyVault($('#c-name').value.trim());
    S.session = await X.newSession(pass);
    await saveNow(); touchIdle(); location.hash = '#/'; renderApp();
    toast('Your binder is created and encrypted');
  });
}

function renderUnlock(env, err = '') {
  const sealed = S.mode === 'sealed';
  shell(`<div class="wrap" style="max-width:520px"><section style="padding:70px 0">
    <form class="card stack" id="unlock" autocomplete="off">
      <div><p class="pill">${sealed ? 'Sealed copy · read-only' : 'Locked'}</p>
      <h1 style="font-size:1.8rem;margin-top:10px">${env.label ? esc(env.label) : 'A Just In Case binder'}</h1>
      <p class="muted">${sealed ? 'Someone left this for you. Everything inside is encrypted; it opens with their passphrase, or with key shares from their trusted people.' : 'Enter your passphrase to open your binder.'}</p></div>
      <div id="u-pass-wrap"><label class="f"><span>Passphrase</span><input type="password" id="u-pass" autofocus autocomplete="current-password"></label></div>
      <div id="u-shares-wrap" hidden><label class="f"><span>Key shares, one per line (starts with JIC1-)</span><textarea id="u-shares" class="mono" placeholder="JIC1-2-…"></textarea></label></div>
      <p class="alert" id="u-err" role="alert" ${err ? '' : 'hidden'}>${esc(err)}</p>
      <button class="btn primary" id="u-go" style="width:100%;justify-content:center">Unlock</button>
      <p class="small muted" style="margin:0"><a href="#" id="u-toggle">Use key shares instead</a>${sealed ? ' · <a href="#" id="u-help">What is this?</a>' : ' · <a href="#" id="u-import">Import a backup</a>'}</p>
      <p class="small muted" id="u-help-text" hidden>Just In Case is a private, offline app. This file contains an encrypted binder and the software to read it. Nothing is sent anywhere. If you have several shares from the owner's trusted people, choose “Use key shares instead”.</p>
    </form></section></div>`);
  let useShares = false;
  $('#u-toggle').addEventListener('click', (e) => {
    e.preventDefault(); useShares = !useShares;
    $('#u-pass-wrap').hidden = useShares; $('#u-shares-wrap').hidden = !useShares;
    e.target.textContent = useShares ? 'Use passphrase instead' : 'Use key shares instead';
    (useShares ? $('#u-shares') : $('#u-pass')).focus();
  });
  $('#u-help')?.addEventListener('click', (e) => { e.preventDefault(); $('#u-help-text').hidden = false; });
  $('#u-import')?.addEventListener('click', (e) => { e.preventDefault(); openImportDialog(); });
  $('#unlock').addEventListener('submit', async (e) => {
    e.preventDefault(); const btn = $('#u-go'); btn.disabled = true; btn.textContent = 'Unlocking…';
    try {
      const pass = useShares ? X.combineShares($('#u-shares').value.split(/\n+/).map((s) => s.trim()).filter(Boolean)) : $('#u-pass').value;
      const { session, data } = await X.open(env, pass);
      S.vault = data; S.session = session; S.env = env;
      S.vault.prefs ||= {}; touchIdle();
      if (S.pendingImport) { store.set(env); S.pendingImport = null; }
      location.hash = sealed ? '#/binder' : '#/'; renderApp();
    } catch (ex) {
      const m = { BAD_PASSPHRASE: useShares ? 'Those shares do not open this binder. Check that you have enough of them, from the same set.' : 'That passphrase does not open this binder.',
        NEED_MORE: `You need ${ex.need || 'more'} shares; you entered ${ex.have ?? 0}.`, BAD_SHARE: 'One of the shares has a typo. Check it character by character.',
        DUPLICATE: 'The same share was entered twice.', MISMATCH: 'These shares are from different sets.' }[ex.message] || 'Could not unlock.';
      renderUnlock(env, m); $('#u-pass')?.focus();
    }
  });
}

function openImportDialog() {
  const inp = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,.html,application/json,text/html' });
  inp.onchange = async () => {
    const f = inp.files[0]; if (!f) return;
    const text = await f.text();
    let env;
    try {
      if (/^\s*</.test(text)) { const i = text.indexOf(SEAL_OPEN); env = JSON.parse(text.slice(i + SEAL_OPEN.length, text.indexOf(SEAL_CLOSE, i))); }
      else env = JSON.parse(text);
      if (env?.app !== 'justincase') throw 0;
    } catch { return toast('That is not a Just In Case file'); }
    S.mode = 'local'; S.pendingImport = env; renderUnlock(env);
  };
  inp.click();
}

// ---------------------------------------------------------------- app shell & routing
const NAV = [['#/', 'Dashboard'], ['#/binder', 'Binder'], ['#/share', 'Share the key'], ['#/settings', 'Settings']];
function renderApp() {
  if (!S.vault) return boot();
  const sealed = S.mode === 'sealed';
  const route = location.hash || '#/';
  const cur = route.startsWith('#/s/') ? '#/' : route;
  shell(`<header class="top"><div class="wrap">
    <a class="brand" href="${sealed ? '#/binder' : '#/'}"><i>⛨</i>Just In Case</a>
    <nav aria-label="Main">${sealed ? '<a href="#/binder" aria-current="page">Binder</a>' : NAV.map(([h, t]) => `<a href="${h}" ${cur === h ? 'aria-current="page"' : ''}>${t}</a>`).join('')}</nav>
    <span id="savestate" aria-live="polite">${sealed ? 'Read-only' : 'Saved · encrypted'}</span>
    <button class="btn sm" id="lock">Lock</button></div></header>
    <main class="wrap" id="view"></main>`);
  $('#lock').addEventListener('click', lock);
  const v = $('#view');
  if (sealed && route !== '#/binder') { location.hash = '#/binder'; return; }
  if (route.startsWith('#/s/')) viewSection(v, route.slice(4));
  else if (route === '#/binder') viewBinder(v);
  else if (route === '#/share') viewShare(v);
  else if (route === '#/settings') viewSettings(v);
  else viewDashboard(v);
  scrollTo(0, 0);
}
addEventListener('hashchange', () => { if (S.vault) renderApp(); });

// ---------------------------------------------------------------- dashboard
function viewDashboard(v) {
  const vault = S.vault, score = M.readiness(vault), C = 2 * Math.PI * 52;
  const status = score < 25 ? 'Just getting started' : score < 60 ? 'Taking shape' : score < 90 ? 'Nearly there' : 'Ready';
  const nx = M.nextStep(vault);
  const stale = M.daysSince(vault.reviewed);
  v.innerHTML = `<div class="pagehead"><h1>${vault.owner ? esc(vault.owner.split(' ')[0]) + ', here is' : 'Here is'} where things stand.</h1></div>
    <div class="card dash">
      <div class="ring" role="img" aria-label="Readiness ${score} percent"><svg width="132" height="132" viewBox="0 0 132 132"><circle class="bg" cx="66" cy="66" r="52"/><circle class="fg" cx="66" cy="66" r="52" stroke-dasharray="${C}" stroke-dashoffset="${C}" data-target="${C * (1 - score / 100)}"/></svg><div class="n"><div>${score}<small>ready</small></div></div></div>
      <div><h2 style="margin-bottom:.2em">${status}</h2>
        ${nx ? `<p class="muted" style="margin:0">Best next step: <b>${nx.kind === 'section' ? esc(nx.section.title) : esc(nx.action.title)}</b>. ${nx.kind === 'section' ? esc(nx.section.blurb) : esc(nx.action.why)}</p>
        <a class="btn primary next" href="${nx.kind === 'section' ? '#/s/' + nx.section.id : nx.action.go}">${nx.kind === 'section' ? 'Fill this in' : esc(nx.action.title)} →</a>`
        : `<p class="muted" style="margin:0">Everything is covered. Review it once or twice a year, and tell your people it exists.</p>`}
      </div></div>
    ${stale > 180 ? `<p class="alert" style="margin-top:14px">Last reviewed ${stale} days ago. Things change: accounts open, people move. <button class="btn sm" id="reviewed">Mark as reviewed</button></p>` : ''}
    <div class="sechead"><h2 style="margin:0">Sections</h2><span class="muted small">Last reviewed ${fmtDate(vault.reviewed)}</span></div>
    <div class="grid">${M.SECTIONS.map((s) => {
      const n = vault.sections[s.id].filter(M.filled).length, na = vault.na[s.id], done = M.sectionDone(vault, s);
      return `<a class="tile ${done ? 'done' : ''}" href="#/s/${s.id}"><div class="ic" aria-hidden="true">${done ? '✓' : s.icon}</div><div><b>${esc(s.title)}</b><span>${na ? 'Not applicable' : n ? n + ' ' + s.noun + (n > 1 ? 's' : '') : 'Not started'}</span></div></a>`;
    }).join('')}</div>
    <div class="sechead"><h2 style="margin:0">Close the loop</h2></div>
    <div class="grid">${M.ACTIONS.map((a) => `<a class="tile ${vault.flags[a.id] ? 'done' : ''}" href="${a.go}"><div class="ic" aria-hidden="true">${vault.flags[a.id] ? '✓' : a.id === 'sealed' ? '▣' : '⚿'}</div><div><b>${esc(a.title)}</b><span>${esc(a.why)}</span></div></a>`).join('')}</div>`;
  requestAnimationFrame(() => requestAnimationFrame(() => { const c = $('.ring .fg'); if (c) c.style.strokeDashoffset = c.dataset.target; }));
  $('#reviewed')?.addEventListener('click', () => { vault.reviewed = Date.now(); queueSave(); renderApp(); });
}

// ---------------------------------------------------------------- sections
function fieldHTML(f, val, idp) {
  const id = `${idp}-${f.k}`, cls = f.type === 'area' ? 'wide' : '';
  if (f.type === 'area') return `<label class="f ${cls}"><span>${esc(f.label)}</span><textarea data-k="${f.k}" placeholder="${esc(f.ph)}">${esc(val)}</textarea></label>`;
  if (f.type === 'secret') return `<label class="f"><span>${esc(f.label)}</span><div class="secret"><input type="password" data-k="${f.k}" value="${esc(val)}" autocomplete="off" spellcheck="false"><button type="button" class="btn sm" data-reveal aria-label="Show or hide">Show</button></div></label>`;
  return `<label class="f"><span>${esc(f.label)}</span><input type="${f.type === 'tel' ? 'tel' : 'text'}" data-k="${f.k}" value="${esc(val)}" placeholder="${esc(f.ph)}"></label>`;
}
function entryHTML(sec, e) {
  return `<article class="card entry" data-id="${e.id}"><div class="eh"><input type="text" class="title" data-k="__title" value="${esc(e.title)}" placeholder="Name this ${esc(sec.noun)}" aria-label="Title"><button class="btn sm danger" data-del>Delete</button></div>
    <div class="fields">${sec.fields.map((f) => fieldHTML(f, e.f[f.k] ?? '', e.id)).join('')}</div></article>`;
}
function viewSection(v, id) {
  const sec = M.SECTIONS.find((s) => s.id === id); if (!sec) { location.hash = '#/'; return; }
  const vault = S.vault, list = vault.sections[id];
  const used = new Set(list.map((e) => e.title.toLowerCase()));
  const idx = M.SECTIONS.indexOf(sec), nextSec = M.SECTIONS[idx + 1];
  v.innerHTML = `<p class="small"><a href="#/">← Dashboard</a></p>
    <div class="pagehead"><h1><span aria-hidden="true">${sec.icon}</span> ${esc(sec.title)}</h1><p>${esc(sec.blurb)}</p></div>
    <label class="chk" style="margin-bottom:16px"><input type="checkbox" id="na" ${vault.na[id] ? 'checked' : ''}> <span>This does not apply to me</span></label>
    <div id="secbody" ${vault.na[id] ? 'hidden' : ''}>
      <div class="chips" aria-label="Quick add">${sec.quick.filter((q) => !used.has(q.toLowerCase())).map((q) => `<button class="chip" data-quick="${esc(q)}">${esc(q)}</button>`).join('')}</div>
      <div id="entries">${list.length ? list.map((e) => entryHTML(sec, e)).join('') : `<div class="empty">Nothing here yet. Tap a suggestion above, or add your own.</div>`}</div>
      <div class="row"><button class="btn primary" id="add">+ Add ${esc(sec.noun)}</button>${nextSec ? `<a class="btn ghost" href="#/s/${nextSec.id}">Next: ${esc(nextSec.title)} →</a>` : '<a class="btn ghost" href="#/">Done →</a>'}</div>
    </div>`;
  const addEntry = (title = '') => { list.push(M.newEntry(title)); queueSave(); S.focusNew = true; renderApp(); };
  $('#na').addEventListener('change', (e) => { vault.na[id] = e.target.checked; queueSave(); renderApp(); });
  $('#add')?.addEventListener('click', () => addEntry());
  $$('[data-quick]').forEach((b) => b.addEventListener('click', () => addEntry(b.dataset.quick)));
  if (S.focusNew) { S.focusNew = false; const last = $$('.entry').pop(); const f = last && (last.querySelector('.title').value ? last.querySelector('[data-k]:not(.title)') : last.querySelector('.title')); if (f) { f.focus({ preventScroll: true }); last.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }
  v.oninput = (ev) => {
    const el = ev.target, art = el.closest('.entry'); if (!art || !el.dataset.k) return;
    const e = list.find((x) => x.id === art.dataset.id); if (!e) return;
    if (el.dataset.k === '__title') e.title = el.value; else e.f[el.dataset.k] = el.value;
    queueSave();
  };
  v.onclick = (ev) => {
    const rev = ev.target.closest('[data-reveal]');
    if (rev) { const inp = rev.previousElementSibling; const show = inp.type === 'password'; inp.type = show ? 'text' : 'password'; rev.textContent = show ? 'Hide' : 'Show'; return; }
    const del = ev.target.closest('[data-del]');
    if (del) {
      if (!del.classList.contains('armed')) { del.classList.add('armed'); del.textContent = 'Really delete?'; setTimeout(() => { del.classList.remove('armed'); del.textContent = 'Delete'; }, 3000); return; }
      const i = list.findIndex((x) => x.id === del.closest('.entry').dataset.id); if (i > -1) list.splice(i, 1);
      queueSave(); renderApp();
    }
  };
}

// ---------------------------------------------------------------- binder (print view)
function binderHTML({ secrets }) {
  const vault = S.vault, owner = vault.owner || 'me';
  const people = vault.sections.people.filter(M.filled);
  const health = vault.sections.health.filter(M.filled);
  const dl = (sec, e) => {
    const rows = sec.fields.map((f) => {
      const val = (e.f[f.k] || '').trim(); if (!val) return '';
      const shown = f.type === 'secret' && !secrets ? '<span class="hid">hidden in this printout</span>' : esc(val);
      return `<dt>${esc(f.label)}</dt><dd>${shown}</dd>`;
    }).join('');
    return rows ? `<dl>${rows}</dl>` : '';
  };
  const sections = M.SECTIONS.map((sec) => {
    const es = vault.sections[sec.id].filter(M.filled);
    if (!es.length && !vault.na[sec.id]) return '';
    return `<section class="pg" id="b-${sec.id}"><h2>${esc(sec.title)}</h2>${vault.na[sec.id] && !es.length ? '<p><i>Marked not applicable.</i></p>' : es.map((e) => `<div class="ent"><h3>${esc(e.title || 'Untitled')}</h3>${dl(sec, e)}</div>`).join('')}</section>`;
  }).join('');
  const contact = (e) => `<tr><td><b>${esc(e.title)}</b>${e.f.relation ? ` <span style="color:#666">(${esc(e.f.relation)})</span>` : ''}</td><td style="text-align:right">${esc(e.f.phone || '')}</td></tr>`;
  return `<div class="paper">
    <section class="pg cover"><p style="letter-spacing:.2em;text-transform:uppercase;font-size:.8rem;color:#666">Read this first</p>
      <h1>If you are reading this,<br>I want to make things easier.</h1>
      <p style="font-size:1.15rem;max-width:34em;margin:20px auto">This binder belongs to <b>${esc(owner)}</b>. It was last updated on ${fmtDate(vault.updated)}. It lists who to call, where things are, and what I would want. Take a breath. Go through it one page at a time. You do not have to do everything today.</p>
      <div class="box" style="text-align:left">
        <h3>Who to call first</h3>
        ${people.length ? `<table>${people.slice(0, 4).map(contact).join('')}</table>` : '<p><i>No contacts added.</i></p>'}
      </div>
      ${health.length ? `<div class="box" style="text-align:left"><h3>Medical snapshot</h3>${health.slice(0, 4).map((e) => `<p style="margin:0 0 6px"><b>${esc(e.title)}</b>${e.f.notes ? ': ' + esc(e.f.notes.slice(0, 160)) : ''}</p>`).join('')}</div>` : ''}
    </section>
    <section class="pg"><h2>Contents</h2><ol class="toc">${M.SECTIONS.filter((s) => vault.sections[s.id].some(M.filled) || vault.na[s.id]).map((s) => `<li><a href="#b-${s.id}">${esc(s.title)}</a></li>`).join('')}</ol>
      ${vault.binderAt ? `<div class="box"><h3>Where the digital copy lives</h3><p style="margin:0">${esc(vault.binderAt)}</p></div>` : ''}
      <p><i>The digital copy is encrypted. If you were given key shares, gather the required number of trusted people and enter their shares together.</i></p></section>
    ${sections}
    <p class="foot">Made with Just In Case · ${fmtDate(Date.now())}. Keep this document somewhere safe.</p></div>`;
}
function walletHTML() {
  const vault = S.vault, p = vault.sections.people.filter(M.filled).slice(0, 2), h = vault.sections.health.filter(M.filled);
  return `<div class="paper"><section class="pg"><h2>Wallet card</h2><p class="small">Cut along the border and fold or laminate.</p>
    <div class="wallet"><b>IN CASE OF EMERGENCY</b><br>${esc(vault.owner || '')}<br>${p.map((e) => `${esc(e.title)} ${esc(e.f.phone || '')}`).join('<br>')}<br>${vault.binderAt ? `<b>Binder:</b> ${esc(vault.binderAt)}<br>` : ''}${h[0] ? `<b>Medical:</b> ${esc(h[0].title)}` : ''}</div></section></div>`;
}
function printHTML(html) {
  const root = $('#print-root'); root.innerHTML = html;
  const done = () => { root.innerHTML = ''; removeEventListener('afterprint', done); };
  addEventListener('afterprint', done); setTimeout(() => print(), 50);
}
function viewBinder(v) {
  const sealed = S.mode === 'sealed', vault = S.vault;
  v.innerHTML = `<div class="pagehead"><h1>${sealed ? 'Their binder' : 'Your binder'}</h1><p>${sealed ? 'Read-only. Print it, or copy it into this browser to keep working with it.' : 'This is what your people will read. Print it, save it as a PDF, or seal it into a single file.'}</p></div>
    <div class="card row" style="margin-bottom:22px;justify-content:space-between">
      <div class="row"><button class="btn primary" id="print">Print / Save as PDF</button>${sealed ? '' : '<button class="btn" id="wallet">Wallet card</button>'}<button class="btn" id="import-copy" ${sealed ? '' : 'hidden'}>Copy into this browser</button></div>
      <label class="chk small"><input type="checkbox" id="sec" ${S.includeSecrets ? 'checked' : ''}> <span>Include secret fields (passwords, IDs)</span></label></div>
    ${sealed ? '' : `<label class="f" style="max-width:520px"><span>Where does the digital copy live? (printed in the binder and on the wallet card)</span><input type="text" id="at" value="${esc(vault.binderAt || '')}" placeholder="e.g. Sealed file on the blue USB stick in the fireproof box"></label>`}
    ${binderHTML({ secrets: S.includeSecrets })}`;
  $('#print').onclick = () => { printHTML(binderHTML({ secrets: S.includeSecrets })); if (!sealed) { vault.flags.printed = Date.now(); queueSave(); } };
  $('#wallet')?.addEventListener('click', () => printHTML(walletHTML()));
  $('#sec').onchange = (e) => { S.includeSecrets = e.target.checked; viewBinder(v); };
  $('#at')?.addEventListener('input', (e) => { vault.binderAt = e.target.value; queueSave(); });
  $('#at')?.addEventListener('change', () => viewBinder(v));
  $('#import-copy')?.addEventListener('click', async () => {
    if (store.get() && !confirm('This replaces the binder already saved in this browser. Continue?')) return;
    store.set(S.env); S.mode = 'local'; toast('Copied into this browser'); renderApp();
  });
}

// ---------------------------------------------------------------- share the key
function viewShare(v) {
  const vault = S.vault; let n = 3, k = 2;
  v.innerHTML = `<div class="pagehead"><h1>Share the key</h1><p>If the passphrase lives only in your head, the binder dies with you. If one person holds it, you have to trust them completely. Instead, split it: any <b>k</b> of <b>n</b> trusted people together can open the binder. Fewer than k learn nothing at all.</p></div>
    <div class="split"><div class="card stack">
      <h3>1. Choose the split</h3>
      <div class="row"><label class="f" style="margin:0"><span>People (n)</span><input type="number" id="n" min="2" max="9" value="${n}" style="width:90px"></label>
      <label class="f" style="margin:0"><span>Needed to open (k)</span><input type="number" id="k" min="2" max="9" value="${k}" style="width:90px"></label></div>
      <p class="small muted" id="explain"></p>
      <h3>2. Confirm your passphrase</h3>
      <label class="f" style="margin:0"><span>Passphrase (also proves you still remember it)</span><input type="password" id="pp" autocomplete="off"></label>
      <p class="alert" id="err" hidden></p>
      <button class="btn primary" id="make">Create key shares</button>
    </div>
    <div class="card stack"><h3>How this works</h3>
      <p class="small">Your passphrase is turned into ${'<b>n</b>'} short codes using Shamir's Secret Sharing over GF(256), the same math used to guard cryptographic root keys. Each code alone is statistically indistinguishable from random noise.</p>
      <p class="small">Nothing is stored. The codes exist only on this screen. Print them, hand each to a different person, and test recovery below.</p>
      <p class="small muted">Good holders: a spouse, a sibling, your attorney, a friend in another city. Avoid keeping k shares in one house.</p></div></div>
    <div id="shares"></div>
    <div class="card stack" style="margin-top:22px"><h3>Test recovery</h3>
      <p class="small muted">Paste shares (one per line) to prove they open your binder. Do this once after handing them out.</p>
      <textarea id="test" class="mono" placeholder="JIC1-2-…"></textarea>
      <div class="row"><button class="btn" id="dotest">Test these shares</button><span id="testres" role="status"></span></div></div>`;
  const upd = () => {
    n = Math.max(2, Math.min(9, +$('#n').value || 2)); k = Math.max(2, Math.min(n, +$('#k').value || 2));
    $('#explain').textContent = `Any ${k} of your ${n} people together can open the binder. Up to ${n - k} can lose their share and it still works. ${k - 1} or fewer cannot open it.`;
  };
  $('#n').oninput = $('#k').oninput = upd; upd();
  $('#make').onclick = async () => {
    const err = $('#err'); err.hidden = true; upd();
    const btn = $('#make'); btn.disabled = true; btn.textContent = 'Checking…';
    try {
      const env = await X.seal(S.session, vault, vault.label || '');
      await X.open(env, $('#pp').value); // verifies the passphrase is really the vault's
      S.lastShares = { list: X.splitSecret($('#pp').value, n, k), n, k };
      $('#pp').value = ''; vault.flags.split = Date.now(); queueSave(); paintShares();
    } catch { err.textContent = 'That is not the passphrase for this binder.'; err.hidden = false; }
    btn.disabled = false; btn.textContent = 'Create key shares';
  };
  const paintShares = () => {
    const { list, n, k } = S.lastShares || {}; const box = $('#shares'); if (!list) { box.innerHTML = ''; return; }
    box.innerHTML = `<div class="sechead"><h2 style="margin:0">Your ${n} shares (any ${k} open it)</h2><div class="row"><button class="btn primary" id="pr">Print cards</button><button class="btn" id="cp">Copy all</button></div></div>
      <p class="note small"><b>Shown once.</b> They are not stored anywhere. Print or copy them now. Write each holder's name on their card.</p>
      <div class="share">${list.map((s, i) => shareCard(s, i, n, k)).join('')}</div>`;
    $('#pr').onclick = () => printHTML(`<div class="paper">${list.map((s, i) => `<section class="pg">${shareCard(s, i, n, k, true)}</section>`).join('')}</div>`);
    $('#cp').onclick = () => copy(list.join('\n'), 'All shares copied');
  };
  const shareCard = (s, i, n, k, print) => `<div class="sc"><h4>Key share ${i + 1} of ${n}</h4>
    <div class="small" style="margin-top:2px">Holder: ${print ? '______________________' : '<input type="text" placeholder="Name" style="width:60%;padding:4px 8px;font-size:.85rem" aria-label="Holder name">'}</div>
    <div class="code">${esc(s)}</div>
    <p class="small" style="margin:0">Keep this private. It is one piece of the key to ${esc(S.vault.owner || 'a')} Just In Case binder. On its own it opens nothing; together with ${k - 1} other share${k > 2 ? 's' : ''} it does. If you are contacted about it, keep it safe until you are told to bring it.</p></div>`;
  paintShares();
  $('#dotest').onclick = async () => {
    const res = $('#testres'); res.textContent = 'Testing…';
    try {
      const pass = X.combineShares($('#test').value.split(/\n+/).map((s) => s.trim()).filter(Boolean));
      await X.open(await X.seal(S.session, S.vault), pass);
      res.innerHTML = '<span class="pill">✓ These shares open your binder</span>';
    } catch (ex) {
      res.innerHTML = `<span class="pill warm">${{ NEED_MORE: `Need ${ex.need} shares, got ${ex.have}`, BAD_SHARE: 'A share has a typo', DUPLICATE: 'Duplicate share', MISMATCH: 'Shares from different sets', BAD_PASSPHRASE: 'These do not open the binder' }[ex.message] || 'Failed'}</span>`;
    }
  };
}

// ---------------------------------------------------------------- settings
function viewSettings(v) {
  const vault = S.vault; vault.prefs ||= {};
  v.innerHTML = `<div class="pagehead"><h1>Settings</h1></div><div class="stack">
    <div class="card stack"><h3>Identity</h3>
      <label class="f"><span>Your name</span><input type="text" id="owner" value="${esc(vault.owner)}"></label>
      <label class="f"><span>Label shown on the lock screen (public, optional)</span><input type="text" id="label" value="${esc(vault.label || '')}" placeholder="e.g. The Rivera family binder"></label></div>
    <div class="card stack"><h3>Back up &amp; seal</h3>
      <p class="small muted">Both files stay encrypted with your passphrase. The <b>sealed copy</b> is a complete app plus your data in one .html file: put it on a USB stick, in a safe deposit box, or email it to your lawyer. It opens offline, in any modern browser, without an account.</p>
      <div class="row"><button class="btn primary" id="seal">Download sealed copy (.html)</button><button class="btn" id="backup">Download encrypted backup (.json)</button><button class="btn" id="imp">Import a file…</button></div></div>
    <div class="card stack"><h3>Security</h3>
      <div class="split"><label class="f"><span>Auto-lock after</span><select id="auto">${[[2, '2 minutes'], [10, '10 minutes'], [30, '30 minutes'], [0, 'Never']].map(([m, t]) => `<option value="${m}" ${(vault.prefs.autolock ?? 10) === m ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
      <details><summary><b>Change passphrase</b></summary><div class="stack" style="margin-top:12px">
        <label class="f"><span>Current passphrase</span><input type="password" id="cp-old" autocomplete="off"></label>
        <label class="f"><span>New passphrase</span><input type="password" id="cp-new" autocomplete="off"></label>
        <p class="small muted" id="cp-help">Existing key shares stop working after a change, and you must make new ones.</p>
        <p class="alert" id="cp-err" hidden></p><button class="btn" id="cp-go">Change passphrase</button>
        <button class="btn sm" id="cp-gen">Suggest a strong one</button></div></details></div>
    <div class="card stack"><h3>How it is protected</h3><ul class="small muted" style="margin:0;padding-left:1.2em">
      <li>AES-256-GCM encryption; the key comes from your passphrase via PBKDF2-SHA-256, ${X.ITER_DEFAULT.toLocaleString()} iterations. Every save uses a fresh random IV.</li>
      <li>The page has a Content-Security-Policy that forbids all network requests. It cannot phone home, even if it wanted to.</li>
      <li>No accounts, no analytics, no servers. Clearing this browser's site data deletes the local copy, so keep a sealed copy or backup elsewhere.</li>
      <li>A passphrase cannot be reset. That is the point, and why the key-sharing feature exists.</li>
      <li>Field-level “secret” inputs are masked on screen but are not treated differently in storage: the whole binder is encrypted.</li></ul></div>
    <div class="card stack"><h3 style="color:var(--warm)">Erase everything</h3><p class="small muted">Deletes the binder from this browser. Sealed copies and backups you saved are unaffected.</p>
      <div class="row"><input type="text" id="erase-in" placeholder="Type ERASE" style="max-width:180px"><button class="btn danger" id="erase" disabled>Erase</button></div></div></div>`;
  $('#owner').oninput = (e) => { vault.owner = e.target.value; queueSave(); };
  $('#label').oninput = (e) => { vault.label = e.target.value; queueSave(); };
  $('#auto').onchange = (e) => { vault.prefs.autolock = +e.target.value; queueSave(); touchIdle(); };
  $('#seal').onclick = async () => {
    await saveNow();
    const env = await X.seal(S.session, vault, vault.label || '');
    const i = PRISTINE.indexOf(SEAL_OPEN), j = PRISTINE.indexOf(SEAL_CLOSE, i);
    const html = PRISTINE.slice(0, i + SEAL_OPEN.length) + JSON.stringify(env) + PRISTINE.slice(j);
    download(`justincase-sealed-${new Date().toISOString().slice(0, 10)}.html`, html, 'text/html');
    vault.flags.sealed = Date.now(); queueSave(); toast('Sealed copy downloaded');
  };
  $('#backup').onclick = async () => { await saveNow(); download(`justincase-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(S.env, null, 1), 'application/json'); toast('Encrypted backup downloaded'); };
  $('#imp').onclick = () => { if (confirm('Importing replaces the binder in this browser (after you unlock the file). Continue?')) { lock().then(openImportDialog); } };
  $('#cp-gen').onclick = () => { $('#cp-new').type = 'text'; $('#cp-new').value = X.generatePassphrase(5); };
  $('#cp-go').onclick = async () => {
    const err = $('#cp-err'); err.hidden = true;
    try {
      await X.open(await X.seal(S.session, vault), $('#cp-old').value);
      const np = $('#cp-new').value; if (X.estimateBits(np) < 40) throw new Error('WEAK');
      S.session = await X.newSession(np); vault.flags.split = 0; await saveNow(); toast('Passphrase changed');
      $('#cp-old').value = $('#cp-new').value = '';
    } catch (ex) { err.textContent = ex.message === 'WEAK' ? 'The new passphrase is too weak. Try the suggestion.' : 'Current passphrase is wrong.'; err.hidden = false; }
  };
  $('#erase-in').oninput = (e) => { $('#erase').disabled = e.target.value !== 'ERASE'; };
  $('#erase').onclick = () => { store.del(); S.vault = null; S.session = null; clearTimeout(saveTimer); location.hash = ''; boot(); toast('Erased'); };
}

// ---------------------------------------------------------------- go
window.__JIC = { S, X, M }; // handy for debugging in devtools; holds nothing beyond what the page already has
boot();
})();
