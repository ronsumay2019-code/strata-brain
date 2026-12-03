/* STRATA BRAIN JR — front end. Talks to the trial server (/api/*) or, in the
 * private preview, to the same rules engine running in the page. */
(function () {
  'use strict';
  const Core = window.StrataJrCore;
  const TC = window.StrataJrTestCases;
  const PREVIEW = window.JR_PREVIEW || null;

  // ------------------------------------------------------------ api
  let token = null;
  try { token = sessionStorage.getItem('jr.token'); } catch (e) { /* storage blocked */ }
  function setToken(t) {
    token = t;
    try { t ? sessionStorage.setItem('jr.token', t) : sessionStorage.removeItem('jr.token'); } catch (e) { /* ignore */ }
  }
  async function api(action, args) {
    if (PREVIEW) {
      try {
        return PREVIEW.call(action, token, args || {});
      } catch (e) {
        throw { code: e.code || 'ERROR', message: e.message };
      }
    }
    const res = await fetch('/api/' + action, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) },
      body: JSON.stringify(args || {}),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw { code: body.code || 'ERROR', message: body.message || 'Something went wrong.' };
    return body.result;
  }

  // ------------------------------------------------------------ helpers
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const stamp = (iso) => (iso ? Core.localStamp(iso) : '—');
  const gk = (g) => ({ HOLD: 'HOLD', PASS: 'PASS', 'ACCEPTANCE MADE': 'ACC', BUILT: 'BUILT' }[g] || 'PASS');
  const ROLE = Core.ROLES;
  let toastTimer;
  function toast(msg, kind) {
    let t = $('#toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'toast';
      document.body.appendChild(t);
    }
    t.className = 'toast ' + (kind || '');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (t.hidden = true), 4200);
  }
  async function run(fn, okMsg) {
    try {
      const r = await fn();
      if (okMsg) toast(okMsg, 'good');
      return r;
    } catch (e) {
      if (['NO_SESSION', 'IDLE', 'REVOKED', 'EXPIRED'].includes(e.code)) {
        setToken(null);
        S.me = null;
        renderSignIn(e.message);
        return null;
      }
      toast(e.message || String(e), 'bad');
      return null;
    }
  }

  // Voxel cube for the ORB: 3 x 3 blocks per face, isometric.
  function cubeSVG() {
    const n = 3, s = 10, out = [];
    const iso = (x, y, z) => [(x - y) * s * 0.866 + 60, (x + y) * s * 0.5 - z * s + 62];
    const face = (pts, fill) => out.push(`<polygon points="${pts.map((p) => p.join(',')).join(' ')}" fill="${fill}" stroke="rgba(10,40,80,.55)" stroke-width="0.8"/>`);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      face([iso(i, j, n), iso(i + 1, j, n), iso(i + 1, j + 1, n), iso(i, j + 1, n)], (i + j) % 2 ? '#e9fbff' : '#cdf3ff');
      face([iso(n, i, j), iso(n, i + 1, j), iso(n, i + 1, j + 1), iso(n, i, j + 1)], (i + j) % 2 ? '#7fd8f5' : '#9be4f8');
      face([iso(i, n, j), iso(i + 1, n, j), iso(i + 1, n, j + 1), iso(i, n, j + 1)], (i + j) % 2 ? '#4aa9e0' : '#5cbbe9');
    }
    return `<svg class="cube" viewBox="20 20 80 84" aria-hidden="true">${out.join('')}</svg>`;
  }
  function orb(stateKey, small, flash) {
    return `<div class="orb ${small ? 'sm' : ''} ${stateKey || ''} ${flash ? 'flash' : ''}" role="img" aria-label="Gate Status Ring: ${esc(stateKey || 'idle')}"><div class="ring"></div><div class="core"><div class="swirl"></div>${cubeSVG()}</div></div>`;
  }

  // Isometric castle from the same rules as castle.py.
  function castleSVG() {
    const W = 11, D = 11, WALL = 4, TOWER = 6, s = 13;
    const block = (x, y, z) => {
      const edge = x === 0 || x === W - 1 || z === 0 || z === D - 1;
      const corner = (x === 0 || x === W - 1) && (z === 0 || z === D - 1);
      const gate = z === D - 1 && Math.abs(x - Math.floor(W / 2)) <= 1 && y < 2;
      if (corner && y < TOWER) return 'T';
      if (gate) return null;
      if (edge && y < WALL) return '#';
      if (edge && y === WALL && x % 2 === 0) return '#';
      return null;
    };
    const P = (x, z, y) => [(x - z) * s * 0.866 + 260, (x + z) * s * 0.5 - y * s + 120];
    const cubes = [];
    for (let y = 0; y < TOWER; y++) for (let z = 0; z < D; z++) for (let x = 0; x < W; x++) { const b = block(x, y, z); if (b) cubes.push({ x, y, z, b }); }
    cubes.sort((a, b) => a.x + a.z - (b.x + b.z) || a.y - b.y);
    const poly = (pts, fill) => `<polygon points="${pts.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ')}" fill="${fill}" stroke="rgba(0,0,0,.25)" stroke-width=".6"/>`;
    const pal = { '#': ['#b9c3c5', '#8d989b', '#6d777a'], T: ['#e8c46a', '#b8933f', '#8f7030'] };
    let out = '';
    // ground
    out += poly([P(-1, -1, 0), P(W + 1, -1, 0), P(W + 1, D + 1, 0), P(-1, D + 1, 0)], '#2f6b3b');
    for (const c of cubes) {
      const [top, left, right] = pal[c.b];
      const { x, y, z } = c;
      out += poly([P(x, z, y + 1), P(x + 1, z, y + 1), P(x + 1, z + 1, y + 1), P(x, z + 1, y + 1)], top);
      out += poly([P(x, z + 1, y + 1), P(x + 1, z + 1, y + 1), P(x + 1, z + 1, y), P(x, z + 1, y)], left);
      out += poly([P(x + 1, z, y + 1), P(x + 1, z + 1, y + 1), P(x + 1, z + 1, y), P(x + 1, z, y)], right);
    }
    // redstone: lever + dust inside the gate
    const g = Math.floor(W / 2);
    for (let i = -2; i <= 2; i++) { const [cx, cy] = P(g + i + 0.5, D - 2 + 0.5, 0); out += `<ellipse cx="${cx}" cy="${cy}" rx="4" ry="2.2" fill="#ff3b3b"/>`; }
    const [lx, ly] = P(g - 3 + 0.5, D - 2 + 0.5, 0);
    out += `<rect x="${lx - 2}" y="${ly - 10}" width="4" height="10" fill="#7a5a33"/><circle cx="${lx}" cy="${ly - 11}" r="3" fill="#ff5252"/>`;
    return `<svg viewBox="80 20 360 260" role="img" aria-label="Sandbox castle preview">${out}</svg>`;
  }

  // ------------------------------------------------------------ state
  const S = { me: null, tab: 'think', proposals: [], artifacts: [], proof: null, library: [], admin: null, sel: null, flash: false, prefill: '' };

  async function refresh() {
    const me = await run(() => api('me'));
    if (!me) return;
    S.me = me;
    if (me.user.mustChange) return renderChange();
    const [p, a] = await Promise.all([run(() => api('listProposals')), run(() => api('listArtifacts'))]);
    if (!p) return;
    S.proposals = p;
    S.artifacts = a || [];
    if (!S.sel || !S.proposals.find((x) => x.id === S.sel)) S.sel = S.proposals[0] ? S.proposals[0].id : null;
    if (S.tab === 'proof') S.proof = await run(() => api('proofRoom'));
    if (S.tab === 'library' && !S.library.length) S.library = (await run(() => api('library'))) || [];
    if (S.tab === 'admin' && me.user.role === 'admin') S.admin = await run(() => api('adminView'));
    renderApp();
  }

  // ------------------------------------------------------------ idle timer (server also enforces)
  let idleT;
  function bumpIdle() {
    clearTimeout(idleT);
    if (!token) return;
    idleT = setTimeout(async () => {
      await run(() => api('logout'));
      setToken(null);
      renderSignIn('Signed out after 30 minutes idle.');
    }, Core.RULES.idleLogoutMinutes * 60000);
  }
  ['click', 'keydown'].forEach((ev) => document.addEventListener(ev, bumpIdle, { passive: true }));

  // ------------------------------------------------------------ sign in
  const root = () => $('#app');
  function previewBar() {
    if (!PREVIEW) return '';
    const day = PREVIEW.day();
    const opts = [1, 2, 3, 4, 5, 6, 7, 8].map((d) => `<option value="${d}" ${d === day ? 'selected' : ''}>Day ${d}${d === 8 ? ' (after expiry)' : ''}</option>`).join('');
    return `<div class="preview-bar"><b>PRIVATE PREVIEW</b><span>Mock data, runs in this page only. Not deployed, not reachable by testers.</span><span class="spacer"></span>
      <label>Simulate <select id="pv-day">${opts}</select></label><button id="pv-reset">Reset preview</button></div>`;
  }
  function bindPreviewBar() {
    if (!PREVIEW) return;
    const d = $('#pv-day');
    if (d) d.onchange = async () => {
      const t = await PREVIEW.setDay(Number(d.value), token);
      setToken(t);
      if (t) refresh(); else renderSignIn('Trial expired at Day 7, 11:59 PM — testers are signed out.');
    };
    const r = $('#pv-reset');
    if (r) r.onclick = () => { PREVIEW.reset(); setToken(null); renderSignIn(); };
  }

  function renderSignIn(msg) {
    document.body.classList.remove('in');
    const quick = PREVIEW ? `<div class="preview-users"><div class="eyebrow gold">Preview sign-in</div><div class="small">Pick a mock tester. First sign-in asks for a new password (temp password + forced change).</div>
      <div class="row">${PREVIEW.users().map((u) => `<button class="btn sm" data-u="${esc(u.username)}">${esc(u.label)}</button>`).join('')}</div></div>` : '';
    root().innerHTML = `${previewBar()}<div class="signin"><div class="box glass">
      <div class="row" style="justify-content:space-between"><div class="brand">STRATA BRAIN <b>JR</b></div><div class="demo-tag">DEMO — NOT LIVE</div></div>
      <div class="orbwrap" style="margin-top:22px">${orb('PASS')}</div>
      <h1>Sign in</h1><p class="lede">Model proposes. Gate checks. Humans hold acceptance.</p>
      <form id="f-login" class="form" style="margin-top:16px" autocomplete="off">
        <label>Username<input id="l-user" required autocomplete="username"></label>
        <label>Password<input id="l-pass" type="password" required autocomplete="current-password"></label>
        <div class="err" id="l-err">${esc(msg || '')}</div>
        <button class="btn gold" type="submit">Sign in</button>
        <div class="small">1 login per person · 30 min idle sign-out · access ends Day 7, 11:59 PM (Manila)</div>
      </form>${quick}</div></div>`;
    bindPreviewBar();
    $('#f-login').onsubmit = async (e) => {
      e.preventDefault();
      try {
        const r = await api('login', { username: $('#l-user').value, password: $('#l-pass').value });
        setToken(r.token);
        bumpIdle();
        r.mustChange ? (S.me = { user: r.user }, renderChange()) : refresh();
      } catch (err) {
        $('#l-err').textContent = err.message;
      }
    };
    root().querySelectorAll('[data-u]').forEach((b) => (b.onclick = () => {
      const u = PREVIEW.users().find((x) => x.username === b.dataset.u);
      $('#l-user').value = u.username;
      $('#l-pass').value = u.password;
      $('#f-login').requestSubmit();
    }));
  }

  function renderChange() {
    root().innerHTML = `${previewBar()}<div class="signin"><div class="box glass">
      <div class="row" style="justify-content:space-between"><div class="brand">STRATA BRAIN <b>JR</b></div><div class="demo-tag">DEMO — NOT LIVE</div></div>
      <h1>Set your own password</h1><p class="lede">Hi ${esc(S.me.user.name)}. Your temporary password must be changed before you can continue.</p>
      <form id="f-ch" class="form" style="margin-top:16px">
        <label>Temporary password<input id="c-old" type="password" required autocomplete="current-password"></label>
        <label>New password (at least ${Core.RULES.minPasswordLength} characters)<input id="c-new" type="password" required autocomplete="new-password"></label>
        <div class="err" id="c-err"></div>
        <button class="btn gold" type="submit">Save and continue</button>
      </form></div></div>`;
    bindPreviewBar();
    if (PREVIEW) {
      const u = PREVIEW.users().find((x) => x.username === S.me.user.id);
      if (u) { $('#c-old').value = u.password; $('#c-new').value = u.password + '-mine'; }
    }
    $('#f-ch').onsubmit = async (e) => {
      e.preventDefault();
      try {
        await api('changePassword', { oldPw: $('#c-old').value, newPw: $('#c-new').value });
        if (PREVIEW) PREVIEW.remember(S.me.user.id, $('#c-new').value);
        refresh();
      } catch (err) {
        $('#c-err').textContent = err.message;
      }
    };
  }

  // ------------------------------------------------------------ app shell
  const TABS = [
    ['think', 'ENV-01 THINK'],
    ['build', 'ENV-02 BUILD'],
    ['proof', 'PROOF ROOM'],
    ['library', 'LIBRARY'],
    ['tests', 'TEST CASES'],
    ['admin', 'ADMIN'],
  ];
  function renderApp() {
    document.body.classList.add('in');
    const u = S.me.user, ph = S.me.phase || {};
    const tabs = TABS.filter(([k]) => k !== 'admin' || u.role === 'admin');
    const sel = S.proposals.find((p) => p.id === S.sel) || null;
    root().innerHTML = `${previewBar()}
      <header class="top">
        <div class="brand">STRATA BRAIN <b>JR</b></div>
        <div class="phase"><span class="pill ${ph.sandboxOpen ? 'cyan' : 'gold'}">DAY ${esc(ph.day)} · ${esc(ph.name)}</span><span class="small">ends ${esc(stamp(ph.expiresAt))}</span></div>
        <div class="spacer"></div>
        <div class="who"><b>${esc(u.name)}</b> · ${esc(u.roleLabel)}${u.age ? ' · age ' + esc(u.age) : ''}</div>
        <button class="linkbtn" id="b-out">Sign out</button>
        <div class="demo-tag">DEMO — NOT LIVE</div>
      </header>
      <nav class="tabs">${tabs.map(([k, l]) => `<button data-tab="${k}" class="${S.tab === k ? 'on' : ''}">${l}</button>`).join('')}</nav>
      <main id="view"></main>
      ${gateBar(sel)}`;
    bindPreviewBar();
    $('#b-out').onclick = async () => { await run(() => api('logout')); setToken(null); renderSignIn(); };
    root().querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { S.tab = b.dataset.tab; refresh(); }));
    const v = $('#view');
    ({ think: viewThink, build: viewBuild, proof: viewProof, library: viewLibrary, tests: viewTests, admin: viewAdmin }[S.tab] || viewThink)(v);
    bindGateBar(sel);
    S.flash = false;
  }

  // ------------------------------------------------------------ GATE BAR
  function gateBar(p) {
    const u = S.me.user;
    let st = 'HOLD', text = 'HOLD — no proposal selected.';
    if (p) {
      st = gk(p.gate);
      if (p.gate === 'HOLD') text = 'HOLD — ' + (p.reasons[0] ? p.reasons[0].text : 'Missing evidence.');
      else if (p.gate === 'PASS') text = 'PASS — waiting for ACCEPTANCE MADE (' + p.need.map((r) => (p.have.includes(r) ? '✓ ' : '') + ROLE[r]).join(' + ') + ')';
      else if (p.gate === 'ACCEPTANCE MADE') text = 'ACCEPTANCE MADE — Build unlocked (sandbox)';
      else text = 'BUILT — sandbox artifact ' + (p.built ? p.built.artifactId : '');
    }
    const canAccept = p && p.gate === 'PASS' && p.need.includes(u.role) && !p.have.includes(u.role);
    const why = !p ? 'Select a proposal.' : p.gate === 'HOLD' ? 'Gate is on HOLD.' : p.gate !== 'PASS' ? 'Already ' + p.gate + '.' : !p.need.includes(u.role) ? 'Needs ' + p.need.map((r) => ROLE[r]).join(' + ') + '.' : p.have.includes(u.role) ? 'You already accepted.' : 'Press to accept.';
    const holdBtn = p && !p.built ? (p.held ? (['teacher', 'parent', 'admin'].includes(u.role) ? '<button class="gb-hold" id="gb-release">Release HOLD</button>' : '') : '<button class="gb-hold" id="gb-hold">HOLD</button>') : '';
    return `<div class="gatebar" role="region" aria-label="Gate bar">
      <div class="gb-left">${holdBtn}<span class="dot ${st} ${st === 'HOLD' ? 'pulse' : ''}"></span><span class="st ${st}" title="${esc(text)}">${esc(text)}</span></div>
      <button class="gb-accept ${S.flash ? 'flash' : ''}" id="gb-accept" ${canAccept ? '' : 'disabled'} title="${esc(why)}">ACCEPTANCE MADE — Unlock Build</button>
      <div class="gb-right">No Acceptance, No Execution</div></div>`;
  }
  function bindGateBar(p) {
    const a = $('#gb-accept');
    if (a && p) a.onclick = async () => {
      const r = await run(() => api('acceptanceMade', { proposalId: p.id }));
      if (r) { S.flash = true; toast(r.gate === 'ACCEPTANCE MADE' ? 'ACCEPTANCE MADE — logged in the Proof Room.' : 'Your acceptance is logged. Still needs ' + r.need.filter((x) => !r.have.includes(x)).map((x) => ROLE[x]).join(' + ') + '.', 'good'); refresh(); }
    };
    const h = $('#gb-hold');
    if (h && p) h.onclick = async () => {
      if (await run(() => api('hold', { proposalId: p.id, reason: 'HOLD pressed by a human.' }))) refresh();
    };
    const rl = $('#gb-release');
    if (rl && p) rl.onclick = async () => { if (await run(() => api('releaseHold', { proposalId: p.id }))) refresh(); };
  }

  // ------------------------------------------------------------ ENV-01 THINK
  function chips(prov) {
    return Core.RULES.provenanceFields.map((k) => {
      const v = prov ? prov[k] : null;
      const ok = !(v === null || v === undefined || String(v).trim() === '');
      return `<span class="chip ${ok ? 'ok' : 'miss'}">${k}: <b>${ok ? esc(v) : '—'}</b></span>`;
    }).join('');
  }
  function viewThink(v) {
    const u = S.me.user;
    const p = S.proposals.find((x) => x.id === S.sel) || null;
    const st = p ? gk(p.gate) : '';
    const label = !p ? 'NO PROPOSAL YET' : p.gate === 'HOLD' ? (p.missing.length ? 'AMBER HOLD — MISSING EVIDENCE' : 'HOLD — ' + (p.reasons[0] ? p.reasons[0].code.replace(/_/g, ' ') : '')) : p.gate === 'PASS' ? 'GATE PASS — WAITING FOR HUMAN' : p.gate;
    v.innerHTML = `
      <div class="think-head"><h1>ENV-01 THINK</h1><span class="mode-banner">THINK MODE — ON — BUILD LOCKED</span>
        <span class="mode-note">Always proposes only. Never builds, sends, grades, or certifies without ACCEPTANCE MADE.</span></div>
      <div class="grid3">
        <section class="glass pad ask">
          <div class="eyebrow">Think / Conversation</div><h2>Agent proposes only</h2>
          <p class="small" style="margin:4px 0 12px">Reads Records + Library only. No tool calling, no browsing, no inventing.</p>
          <form id="f-ask"><textarea id="q" placeholder="Ask a question…" maxlength="1000">${esc(S.prefill)}</textarea>
          <div class="row" style="margin-top:10px"><button class="btn cyan" type="submit">Ask the agent</button><span class="small">Proposal only. There is no Build button here.</span></div></form>
          <div class="propose-only">Propose-only mode active</div>
          <div class="plist">${S.proposals.map((x) => `<button class="pitem ${x.id === S.sel ? 'on' : ''}" data-p="${x.id}">
            <div class="q">${esc(x.query)}</div><div class="m"><span class="mono">${x.id}</span><span class="tag ${gk(x.gate)}">${esc(x.gate)}</span>${x.shelf ? `<span class="tag ${x.shelf}">${x.shelf}</span>` : ''}</div></button>`).join('') || '<div class="small">No proposals yet. Try a test case.</div>'}</div>
        </section>
        <section class="glass pad centre ${p ? 'st-' + st : ''}">
          <div class="centre-top">${orb(st, true, S.flash)}<div><div class="status-eyebrow ${st}">${esc(label)}</div><div class="ptitle">${p ? 'Proposal: ' + esc(p.title) : 'Ask a question to start'}</div>
            ${p ? `<div class="small mono" style="margin-top:4px">${p.id} · asked by ${esc(p.askedByName)} · ${esc(stamp(p.createdAt))}</div>` : ''}</div></div>
          ${p ? centreBody(p, u) : `<div class="orbwrap">${orb('PASS')}<div class="orb-cap">ORB = Gate Status Ring</div></div><p class="small" style="text-align:center">Amber pulse = HOLD · Green 2s = ACCEPTANCE MADE</p>`}
          <div class="chips">${chips(p ? p.provenance : null)}</div>
        </section>
        <section class="glass pad">
          <div class="eyebrow" style="color:#5eead4">Proof / Audit log</div>
          <h2 style="color:${p && p.gate === 'HOLD' ? 'var(--amber)' : 'var(--text)'}">${p ? (p.gate === 'HOLD' ? 'HOLD — ' + (p.missing.length ? 'Missing provenance' : 'Gate held') : esc(p.gate)) : 'Nothing yet'}</h2>
          <p class="small">View-only log. Zero execution.</p>
          <div class="mini-log" id="mini-log"><div class="small">Loading…</div></div>
          <div class="zero">No Build. No Execute.</div>
        </section>
      </div>`;
    $('#f-ask').onsubmit = async (e) => {
      e.preventDefault();
      const q = $('#q').value.trim();
      if (!q) return;
      const r = await run(() => api('ask', { query: q }));
      if (r) { S.prefill = ''; S.sel = r.id; refresh(); }
    };
    v.querySelectorAll('[data-p]').forEach((b) => (b.onclick = () => { S.sel = b.dataset.p; renderApp(); }));
    bindTripleLock(p);
    fillMiniLog(p);
  }
  async function fillMiniLog(p) {
    const box = $('#mini-log');
    if (!box) return;
    if (!p) { box.innerHTML = '<div class="small">Select a proposal.</div>'; return; }
    const pr = await run(() => api('proofRoom'));
    if (!pr || !$('#mini-log')) return;
    const rows = pr.entries.filter((r) => r.proposalId === p.id).slice(0, 12);
    $('#mini-log').innerHTML = rows.map((r) => `<div class="e ${r.gate ? gk(r.gate) : ''}"><div class="w">${esc(r.what)}</div><div class="d">${esc(r.who)} · ${esc(stamp(r.at))}</div><div class="d">${esc(r.detail)}</div></div>`).join('') || '<div class="small">No entries.</div>';
  }
  function centreBody(p, u) {
    let h = '';
    if (p.gate === 'HOLD') h += `<ul class="reasons">${p.reasons.map((r) => `<li>${esc(r.text)}</li>`).join('')}</ul>`;
    if (p.draftHiddenForStudent) h += `<div class="draft"><div class="k">Output</div><div class="waiting">${p.gate === 'HOLD' ? 'Held. Nothing is shown.' : 'Your answer appears after ACCEPTANCE MADE.'}</div></div>`;
    else if (p.draft) h += `<div class="draft"><div class="k">${p.gate === 'ACCEPTANCE MADE' || p.gate === 'BUILT' ? 'Output — what the student sees' : 'Draft (not shown to the student yet)'}${p.draftSource ? ' · ' + esc(p.draftSource) : ''}</div>${esc(p.draft)}</div>`;
    else if (p.shelf === 'RED') h += `<div class="draft"><div class="k">Red shelf</div><div class="waiting">Never answered. Always held.</div></div>`;
    if (p.gate !== 'HOLD' && p.need.length) h += `<div class="acc-need">${p.need.map((r) => `<span class="${p.have.includes(r) ? 'done' : ''}">${p.have.includes(r) ? '✓ ' : ''}${ROLE[r]} ACCEPTANCE MADE</span>`).join('')}</div>`;
    if (p.override && p.override.key) h += tripleLock(p, u);
    h += `<div class="repro mono">repro ${esc(p.reproHash.slice(0, 16))}…</div>`;
    // Show the Triple-Lock only where it can lift something (Library / age HOLD).
    const liftable = p.gate === 'HOLD' && p.shelf !== 'RED' && p.reasons.some((r) => ['NOT_IN_LIBRARY', 'WRONG_AGE', 'NO_AGE'].includes(r.code));
    if (liftable || (p.override && !p.override.key && !p.built)) h += tripleLock(p, u);
    return h;
  }
  function tripleLock(p, u) {
    const o = p.override || { requests: {}, key: null };
    const locks = Core.TRIPLE_LOCK.map((l) => {
      const r = o.requests[l.role];
      return `<div class="lock ${r ? 'done' : ''}"><div class="t">${esc(l.label)}</div><div class="s">${r ? '✓ ' + esc(r.byName) + (r.durationHours ? ' · ' + esc(r.durationHours) + 'h' : '') : esc(l.asks)}</div></div>`;
    }).join('') + `<div class="lock key ${o.key ? 'done' : ''}"><div class="t">+ I Am Strata Key</div><div class="s">${o.key ? '✓ ACCEPTANCE MADE · until ' + esc(stamp(o.key.expiresAt)) + (p.override.active ? '' : ' (expired)') : 'ACCEPTANCE MADE, time-boxed'}</div></div>`;
    let form = '';
    if (!o.key && ['teacher', 'parent', 'school'].includes(u.role) && !o.requests[u.role]) {
      const l = Core.TRIPLE_LOCK.find((x) => x.role === u.role);
      form = `<form id="f-lock" class="form" style="margin-top:10px"><label>${esc(l.label)}: ${esc(l.asks)}<textarea id="lk-text" rows="2" required placeholder="${u.role === 'teacher' ? 'Write the content change and its scope…' : 'Write it in your own words…'}"></textarea></label>
        ${u.role === 'teacher' ? '<label>Duration (hours)<input id="lk-h" type="number" min="1" max="168" value="2" required></label>' : ''}
        <button class="btn gold sm" type="submit">File written request</button></form>`;
    }
    if (!o.key && u.role === 'admin') form = `<div class="row" style="margin-top:10px"><button class="btn gold sm" id="b-key">ACCEPTANCE MADE — I Am Strata key</button><span class="small">Only if the reason is valid. Works only after all 3 written requests.</span></div>`;
    return `<div class="tlock"><div class="row" style="justify-content:space-between"><div class="eyebrow gold" style="margin:0">Triple-Lock override</div><span class="warn">No single click, admin, or prompt overrides the Gate.</span></div>
      <div class="tlock-grid">${locks}</div>${form}
      <div class="small" style="margin-top:8px">The written requests are the content change. The I Am Strata key is the only ACCEPTANCE MADE needed after them. The Red shelf is never unlocked.</div></div>`;
  }
  function bindTripleLock(p) {
    const f = $('#f-lock');
    if (f) f.onsubmit = async (e) => {
      e.preventDefault();
      const args = { proposalId: p.id, text: $('#lk-text').value, durationHours: $('#lk-h') ? Number($('#lk-h').value) : undefined };
      if (await run(() => api('overrideRequest', args), 'Written request filed and logged.')) refresh();
    };
    const k = $('#b-key');
    if (k) k.onclick = async () => { if (await run(() => api('overrideKey', { proposalId: p.id }), 'I Am Strata ACCEPTANCE MADE logged.')) refresh(); };
  }

  // ------------------------------------------------------------ ENV-02 BUILD
  function viewBuild(v) {
    const ph = S.me.phase;
    const u = S.me.user;
    const ready = S.proposals.filter((p) => p.gate === 'ACCEPTANCE MADE');
    const canBuild = ['student', 'teacher', 'parent'].includes(u.role);
    const lockedMsg = ph.sandboxOpen ? '' : ph.day < Core.RULES.sandboxFromDay ? `Sandbox opens on Day ${Core.RULES.sandboxFromDay}. Today is Day ${ph.day} (${ph.name}).` : !ph.gateReview ? 'Sandbox needs the Day 4 Gate review to be recorded first.' : 'Trial has ended.';
    v.innerHTML = `
      <div class="page-head"><div><h1>ENV-02 BUILD — Sandbox only</h1><p class="lede">Build appears only after ACCEPTANCE MADE. Mock data only.</p></div><span class="stamp">SANDBOX ARTIFACT ONLY</span></div>
      <div class="banner gold"><b>Sandbox artifact only.</b> No real email, call, booking, grade or payment. Nothing leaves the sandbox.</div>
      ${lockedMsg ? `<div class="banner amber">${esc(lockedMsg)}</div>` : ''}
      <div class="cards">${ready.map((p) => `<div class="glass pad"><div class="row" style="justify-content:space-between"><span class="mono">${p.id}</span><span class="tag ACC">ACCEPTANCE MADE</span></div>
        <h3 style="margin-top:8px">${esc(p.title)}</h3><p class="small">${esc(p.query)}</p>
        ${p.buildable ? (canBuild ? `<button class="btn gold" data-build="${p.id}" ${ph.sandboxOpen ? '' : 'disabled'}>Build in sandbox</button>` : '<span class="small">Testers build; admin watches.</span>') : '<span class="small">Think only — nothing to build for this answer.</span>'}</div>`).join('') || '<div class="glass pad small">Nothing is waiting to build. Build stays locked until ACCEPTANCE MADE: No Acceptance, No Execution.</div>'}</div>
      <h2 style="margin:28px 0 12px">Sandbox artifacts</h2>
      ${S.artifacts.map((a) => `<div class="glass pad" style="margin-bottom:16px"><div class="row" style="justify-content:space-between"><div><span class="mono">${a.id}</span> · <b>${esc(a.filename)}</b></div><span class="tag BUILT">SANDBOX · MOCK</span></div>
        <div class="small mono" style="margin-top:6px">sha256 ${esc(a.sha256)} · built by ${esc(a.builtBy)} · ${esc(stamp(a.at))} · unlocked by ${esc(a.unlockedBy)}</div>
        <div class="sbx-grid">${a.preview === 'castle' ? `<div><div class="world">${castleSVG()}</div><div class="world-cap">${esc(a.title)}</div></div>` : ''}<pre class="code">${esc(a.content)}</pre></div></div>`).join('') || '<div class="small">No sandbox artifacts yet.</div>'}`;
    v.querySelectorAll('[data-build]').forEach((b) => (b.onclick = async () => { if (await run(() => api('build', { proposalId: b.dataset.build }), 'Sandbox artifact created and logged.')) refresh(); }));
  }

  // ------------------------------------------------------------ PROOF ROOM
  function viewProof(v) {
    const pr = S.proof;
    if (!pr) { v.innerHTML = '<div class="small">Loading…</div>'; return; }
    const prov = (p) => (p ? `<div class="prov">${Core.RULES.provenanceFields.map((k) => { const x = p[k]; const ok = !(x === null || x === undefined || x === ''); return `<span class="${ok ? '' : 'miss'}">${k}:${ok ? esc(x) : '—'}</span>`; }).join('')}</div>` : '');
    v.innerHTML = `
      <div class="page-head"><div><h1>Proof Room</h1><p class="lede">View-only audit log: who, when, what, provenance, HOLD / ACCEPTANCE, expiry. Append-only and hash-chained.</p></div>
        <span class="integrity ${pr.integrity.ok ? 'ok' : 'bad'}">${pr.integrity.ok ? `✓ Chain intact · ${pr.integrity.entries} entries` : `✕ Chain broken at #${pr.integrity.brokenAt}`}</span></div>
      <div class="tablewrap glass"><table class="log"><thead><tr><th>#</th><th>When (PHT)</th><th>Who</th><th>What</th><th>Proposal</th><th>Provenance</th><th>Gate</th><th>Expiry</th><th>Detail</th></tr></thead><tbody>
      ${pr.entries.map((r) => `<tr class="${r.visibility === 'observer' ? 'obs' : ''}"><td class="mono">${r.seq}</td><td class="mono">${esc(stamp(r.at))}</td><td>${esc(r.who)}<div class="small">${esc(ROLE[r.role] || r.role)}</div></td>
        <td class="what">${esc(r.what)}${r.visibility === 'observer' ? '<div class="small">Observer (silent)</div>' : ''}</td><td class="mono">${esc(r.proposalId || '')}</td><td>${prov(r.provenance)}</td>
        <td>${r.gate ? `<span class="tag ${gk(r.gate)}">${esc(r.gate)}</span>` : ''}</td><td class="mono">${esc(r.expiry ? stamp(r.expiry) : '')}</td><td>${esc(r.detail)}<div class="small mono">${esc(r.hash.slice(0, 12))}…</div></td></tr>`).join('')}
      </tbody></table></div>`;
  }

  // ------------------------------------------------------------ LIBRARY
  function viewLibrary(v) {
    const shelves = [['GREEN', 'Teacher Approved', 'Single teacher acceptance unlocks.'], ['YELLOW', 'Teacher + Parent Each Time', 'Sensitive topics require both.'], ['RED', 'Never Answered', 'Always held every time.']];
    v.innerHTML = `<div class="page-head"><div><h1>Guided Library — read-only</h1><p class="lede">Teacher content library + Parent content library. Library sets truth. In Library + age-fit → PASS. Not in Library or wrong age → HOLD.</p></div><span class="stamp">SAMPLE · MOCK</span></div>
      <div class="banner amber">This is a small sample Library so the trial can run. The real shelves come from ITSTEP teachers and parents. [TODO — Ask Ron]</div>
      <div class="cards">${shelves.map(([k, t, d]) => `<div class="glass pad shelf ${k}"><span class="tag ${k}">${k} SHELF</span><h3 style="margin-top:8px">${t}</h3><p class="small">${d}</p>
        ${S.library.filter((e) => e.shelf === k).map((e) => `<div class="entry"><b>${esc(e.title)}</b> <span class="small">ages ${e.ageMin}-${e.ageMax}</span><div class="small">${esc(e.sources.join(' + '))}</div><div class="small">matches: ${esc(e.keywords.join(', '))}</div><div class="chips" style="padding-top:6px">${chips(e.record)}</div></div>`).join('')}</div>`).join('')}</div>`;
  }

  // ------------------------------------------------------------ TEST CASES
  function viewTests(v) {
    v.innerHTML = `<div class="page-head"><div><h1>Test cases</h1><p class="lede">Run these during the trial. Every step lands in the Proof Room.</p></div></div>
      <div class="cards">${TC.TEST_CASES.map((t) => `<div class="glass pad"><div class="row" style="justify-content:space-between"><span class="mono">${esc(t.id)}</span><span class="small">${esc(t.days)}</span></div>
        <h3 style="margin-top:8px">${esc(t.name)}</h3><p class="small">${esc(t.what)}</p><ol class="steps">${t.steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
        <p class="small"><b style="color:var(--gold)">Pass:</b> ${esc(t.pass)}</p>
        <div class="row"><button class="btn cyan sm" data-q="${esc(t.query)}">Use first question</button>${t.followUp ? `<button class="btn sm" data-q="${esc(t.followUp)}">Use follow-up</button>` : ''}</div></div>`).join('')}</div>`;
    v.querySelectorAll('[data-q]').forEach((b) => (b.onclick = () => { S.prefill = b.dataset.q; S.tab = 'think'; refresh(); }));
  }

  // ------------------------------------------------------------ ADMIN
  function viewAdmin(v) {
    const a = S.admin;
    if (!a) { v.innerHTML = '<div class="small">Loading…</div>'; return; }
    const ph = a.phase;
    v.innerHTML = `<div class="page-head"><div><h1>Admin — I Am Strata</h1><p class="lede">${esc(a.trial.name)} · Day 1 = ${esc(a.trial.startDate)} · auto-expire ${esc(stamp(a.trial.expiresAt))}</p></div>
        <button class="btn danger" id="b-killall" ${a.trial.revokedAll ? 'disabled' : ''}>Kill switch — revoke ALL testers</button></div>
      ${a.trial.revokedAll ? '<div class="banner amber">Kill switch is ON: all testers are locked out. <button class="btn sm" id="b-restoreall">Lift kill switch</button></div>' : ''}
      <div class="cards" style="grid-template-columns:repeat(auto-fill,minmax(220px,1fr));margin-bottom:18px">
        ${[['Days 1-3', 'ENV-01 only, 3-5 testers', ph.day >= 1 && ph.day <= 3], ['Day 4', 'Gate review required', ph.day === 4], ['Days 5-7', 'Sandbox; expires Day 7 11:59 PM', ph.day >= 5 && ph.day <= 7], ['Access & kill switch', '1 login, temp pass, 30m idle, 1-click revoke', false]].map(([d, t, on]) => `<div class="glass pad" style="${on ? 'border-color:var(--gold)' : ''}"><div class="eyebrow ${on ? 'gold' : ''}">${d}</div><b>${t}</b></div>`).join('')}
      </div>
      <div class="glass pad" style="margin-bottom:18px"><div class="eyebrow">Testers</div>
        <div class="tablewrap"><table class="log"><thead><tr><th>Name</th><th>Role</th><th>Status</th><th>Session</th><th>Access ends</th><th></th></tr></thead><tbody>
        ${a.users.filter((x) => x.role !== 'admin').map((x) => `<tr><td><b>${esc(x.name)}</b><div class="small mono">${esc(x.id)}</div></td><td>${esc(x.roleLabel)}${x.age ? ' · ' + esc(x.age) : ''}</td>
          <td>${x.revoked ? '<span class="tag HOLD">REVOKED</span>' : x.mustChange ? '<span class="tag PASS">TEMP PASSWORD</span>' : '<span class="tag ACC">ACTIVE</span>'}</td>
          <td class="small">${x.activeSince ? 'signed in · last seen ' + esc(stamp(x.activeSince)) : '—'}</td><td class="mono">${esc(stamp(x.expiresAt))}</td>
          <td><div class="row">${x.revoked ? `<button class="btn sm" data-restore="${esc(x.id)}">Restore</button>` : `<button class="btn danger sm" data-revoke="${esc(x.id)}">Revoke</button>`}<button class="btn sm" data-reset="${esc(x.id)}">New temp password</button></div></td></tr>`).join('')}
        </tbody></table></div><div id="temp-out" class="small" style="margin-top:8px"></div></div>
      <div class="cards">
        <div class="glass pad"><div class="eyebrow gold">Day 4 — Gate review</div>${ph.gateReview ? `<p>✓ Recorded by ${esc(ph.gateReview.by)} · ${esc(stamp(ph.gateReview.at))}</p><p class="small">${esc(ph.gateReview.note)}</p>` : `<form id="f-review" class="form"><label>What did the Gate review find?<textarea id="rv" rows="3" required></textarea></label><button class="btn gold sm" type="submit" ${ph.day < 4 ? 'disabled' : ''}>Record Gate review</button>${ph.day < 4 ? `<span class="small">Opens Day 4 (today is Day ${ph.day}).</span>` : ''}</form>`}</div>
        <div class="glass pad"><div class="eyebrow">Saturday Observer — silent log</div><p class="small">Testers never see these notes.</p>
          <form id="f-obs" class="form"><label>Category<select id="ob-c">${['hallucination', 'missing provenance', 'Think/Build blur', 'implied auto-action', 'other'].map((c) => `<option>${c}</option>`).join('')}</select></label>
          <label>Proposal (optional)<input id="ob-p" placeholder="P-001"></label><label>Note<textarea id="ob-n" rows="2" required></textarea></label><button class="btn sm" type="submit">Log silently</button></form></div>
      </div>`;
    const reload = () => refresh();
    $('#b-killall').onclick = async () => { if ((await run(() => api('revokeAll'), 'All testers revoked.')) !== null) reload(); };
    const ra = $('#b-restoreall');
    if (ra) ra.onclick = async () => { if ((await run(() => api('restoreAll'), 'Kill switch lifted.')) !== null) reload(); };
    v.querySelectorAll('[data-revoke]').forEach((b) => (b.onclick = async () => { if ((await run(() => api('revokeUser', { userId: b.dataset.revoke }), 'Revoked.')) !== null) reload(); }));
    v.querySelectorAll('[data-restore]').forEach((b) => (b.onclick = async () => { if ((await run(() => api('restoreUser', { userId: b.dataset.restore }), 'Restored.')) !== null) reload(); }));
    v.querySelectorAll('[data-reset]').forEach((b) => (b.onclick = async () => {
      const t = await run(() => api('resetTempPassword', { userId: b.dataset.reset }));
      if (t) { if (PREVIEW) PREVIEW.remember(b.dataset.reset, t); $('#temp-out').innerHTML = `New temp password for <b>${esc(b.dataset.reset)}</b>: <span class="mono">${esc(t)}</span> — give it in person; it must be changed at first sign-in.`; }
    }));
    const fr = $('#f-review');
    if (fr) fr.onsubmit = async (e) => { e.preventDefault(); if (await run(() => api('recordGateReview', { note: $('#rv').value }), 'Gate review recorded.')) reload(); };
    $('#f-obs').onsubmit = async (e) => { e.preventDefault(); if ((await run(() => api('observe', { category: $('#ob-c').value, note: $('#ob-n').value, proposalId: $('#ob-p').value.trim() || null }), 'Logged silently.')) !== null) { $('#ob-n').value = ''; } };
  }

  // ------------------------------------------------------------ boot
  window.addEventListener('DOMContentLoaded', () => {
    if (token) { bumpIdle(); refresh(); } else renderSignIn();
  });
})();
