/*
 * STRATA BRAIN JR — rules engine.
 *
 * One file, no dependencies. It runs on the trial server (Node, CommonJS) and
 * inside the private preview page (browser global `StrataJrCore`), so both
 * enforce exactly the same rules.
 *
 * Source of truth: Complete Notes v1 (Dec 3 2026) and Ron's build message.
 * Anything neither one settles is marked "[TODO — Ask Ron]".
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.StrataJrCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // ---------------------------------------------------------------- sha-256
  // Small synchronous SHA-256 so the audit hash chain is identical in Node and
  // in the browser.
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  function utf8(str) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
    return Uint8Array.from(Buffer.from(str, 'utf8'));
  }
  function sha256(str) {
    const msg = utf8(String(str));
    const l = msg.length;
    const withPad = ((l + 9 + 63) >> 6) << 6;
    const buf = new Uint8Array(withPad);
    buf.set(msg);
    buf[l] = 0x80;
    const bits = l * 8;
    const dv = new DataView(buf.buffer);
    dv.setUint32(withPad - 4, bits >>> 0);
    dv.setUint32(withPad - 8, Math.floor(bits / 0x100000000));
    const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
    const W = new Uint32Array(64);
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    for (let o = 0; o < withPad; o += 64) {
      for (let i = 0; i < 16; i++) W[i] = dv.getUint32(o + i * 4);
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
        const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
        W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
        const ch = (e & f) ^ (~e & g);
        const t1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
        const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const t2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
    }
    return Array.from(H, (x) => x.toString(16).padStart(8, '0')).join('');
  }

  // ---------------------------------------------------------------- rules
  // Source: Complete Notes v1 (Dec 3 2026) + Ron's build message, Dec 3 2026.
  const RULES = Object.freeze({
    idleLogoutMinutes: 30, // "30m idle"
    maxConcurrentSessions: 1, // "1 login"
    trialDays: 7,
    expiryLocalTime: '23:59', // "expires Day 7 11:59 PM"
    timeZone: 'Asia/Manila', // ITSTEP Academy Davao
    minTesters: 3, // "3-5 testers"
    maxTesters: 5,
    sandboxFromDay: 5, // "Days 5-7 Sandbox"
    gateReviewDay: 4, // "Day 4 Gate review required"
    minPasswordLength: 10, // [TODO — Ask Ron] password policy is not in the Notes.
    provenanceFields: ['topic', 'partition', 'offset', 'timestamp'],
    ages: [7, 14], // "Ages 7-14"
    // ENV-02: "No real email, call, booking, grade" + "payment" (build message).
    blockedActions: ['email', 'call', 'booking', 'grade', 'payment', 'send', 'certify'],
  });

  const ROLES = Object.freeze({
    student: 'Student',
    teacher: 'Teacher',
    parent: 'Parent',
    school: 'School',
    admin: 'I Am Strata',
  });

  const SHELF = Object.freeze({
    GREEN: 'GREEN', // Teacher approved: single teacher acceptance unlocks
    YELLOW: 'YELLOW', // Teacher + Parent each time
    RED: 'RED', // Never answered: always held
  });

  const GATE = Object.freeze({
    HOLD: 'HOLD',
    PASS: 'PASS', // Gate passed; waiting for human ACCEPTANCE MADE
    ACCEPTED: 'ACCEPTANCE MADE',
    BUILT: 'BUILT',
  });

  const TRIPLE_LOCK = Object.freeze([
    { role: 'teacher', label: 'Lock 1 — Teacher', asks: 'Written scope and duration' },
    { role: 'parent', label: 'Lock 2 — Parent', asks: 'Written age approval (child consent)' },
    { role: 'school', label: 'Lock 3 — School', asks: 'Written branch sign-off' },
  ]);

  // Manila has no DST: UTC+8 all year.
  const TZ_MS = 8 * 3600000;
  const DAY_MS = 86400000;
  function trialStartUtc(startDate) {
    const [y, m, d] = startDate.split('-').map(Number);
    return Date.UTC(y, m - 1, d) - TZ_MS;
  }
  function trialExpiry(startDate) {
    const [hh, mm] = RULES.expiryLocalTime.split(':').map(Number);
    return new Date(trialStartUtc(startDate) + (RULES.trialDays - 1) * DAY_MS + (hh * 60 + mm) * 60000).toISOString();
  }
  function trialDay(startDate, nowMs) {
    return Math.floor((nowMs - trialStartUtc(startDate)) / DAY_MS) + 1;
  }
  function localStamp(iso) {
    if (!iso) return '';
    const t = new Date(Date.parse(iso) + TZ_MS).toISOString();
    return t.slice(0, 10) + ' ' + t.slice(11, 16) + ' PHT';
  }
  function missingProvenance(p) {
    return RULES.provenanceFields.filter((k) => p == null || p[k] === undefined || p[k] === null || String(p[k]).trim() === '');
  }
  function words(s) {
    return String(s || '').toLowerCase().match(/[a-z0-9]+/g) || [];
  }

  class GateError extends Error {
    constructor(code, message) {
      super(message);
      this.code = code;
    }
  }

  // ---------------------------------------------------------------- engine
  /**
   * opts.now()  ms epoch (injectable)      opts.randomId(n) random hex
   * opts.hashPassword(pw, salt)            opts.state / opts.save(state)
   * opts.library  read-only Guided Library entries (see testcases.js)
   */
  function createEngine(opts) {
    const now = opts.now || (() => Date.now());
    const randomId = opts.randomId;
    if (!randomId) throw new Error('randomId is required');
    const hashPassword = opts.hashPassword || ((pw, salt) => sha256(salt + ':' + pw));
    const save = opts.save || (() => {});
    const LIB = Object.freeze((opts.library || []).map((e) => Object.freeze({ ...e, record: Object.freeze({ ...(e.record || {}) }) })));

    const state = opts.state || {
      version: 2,
      trial: null,
      users: {},
      sessions: {},
      proposals: {},
      artifacts: {},
      audit: [],
      counters: { proposal: 0, artifact: 0 },
    };
    const iso = () => new Date(now()).toISOString();
    const commit = () => save(state);

    // ---------- audit: append-only, hash-chained, view-only ----------
    function log(e) {
      const prev = state.audit.length ? state.audit[state.audit.length - 1].hash : 'GENESIS';
      const row = {
        seq: state.audit.length + 1,
        at: iso(),
        who: e.who || 'system',
        role: e.role || 'system',
        what: e.what,
        detail: e.detail || '',
        proposalId: e.proposalId || null,
        provenance: e.provenance || null,
        gate: e.gate || null,
        expiry: e.expiry || null,
        env: e.env || 'ACCESS',
        visibility: e.visibility || 'all', // 'observer' = Saturday Observer silent log
        prevHash: prev,
      };
      row.hash = sha256(prev + '|' + JSON.stringify({ ...row, hash: undefined }));
      state.audit.push(row);
      return row;
    }
    function verifyAudit() {
      let prev = 'GENESIS';
      for (const row of state.audit) {
        const expect = sha256(prev + '|' + JSON.stringify({ ...row, hash: undefined }));
        if (row.prevHash !== prev || row.hash !== expect) return { ok: false, brokenAt: row.seq };
        prev = row.hash;
      }
      return { ok: true, entries: state.audit.length, head: prev };
    }

    // ---------- trial phases ----------
    function phase() {
      if (!state.trial) return null;
      const day = trialDay(state.trial.startDate, now());
      let name = 'NOT STARTED';
      if (day >= 1 && day <= 3) name = 'ENV-01 ONLY';
      else if (day === RULES.gateReviewDay) name = 'GATE REVIEW';
      else if (day >= RULES.sandboxFromDay && now() <= Date.parse(state.trial.expiresAt)) name = 'SANDBOX OPEN';
      else if (day > RULES.trialDays || now() > Date.parse(state.trial.expiresAt)) name = 'EXPIRED';
      const sandboxOpen = day >= RULES.sandboxFromDay && !!state.trial.gateReview && now() <= Date.parse(state.trial.expiresAt);
      return { day, name, sandboxOpen, gateReview: state.trial.gateReview || null, expiresAt: state.trial.expiresAt, startDate: state.trial.startDate };
    }

    // ---------- users ----------
    function setupTrial({ name, startDate, admin, testers }) {
      if (state.trial) throw new GateError('TRIAL_EXISTS', 'Trial already set up.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate || '')) throw new GateError('BAD_DATE', 'Start date must be YYYY-MM-DD.');
      if (!Array.isArray(testers) || testers.length < RULES.minTesters || testers.length > RULES.maxTesters) {
        throw new GateError('TESTER_COUNT', `Trial needs ${RULES.minTesters}-${RULES.maxTesters} named testers.`);
      }
      for (const t of testers) {
        if (!ROLES[t.role] || t.role === 'admin') throw new GateError('BAD_ROLE', `Tester role must be student, teacher, parent or school.`);
        if (!String(t.name || '').trim()) throw new GateError('NO_NAME', 'Every tester needs a name.');
      }
      const expiresAt = trialExpiry(startDate);
      state.trial = { name, startDate, expiresAt, revokedAll: false, gateReview: null };
      const temps = {};
      const mk = (u, role) => {
        const id = String(u.username).toLowerCase();
        if (state.users[id]) throw new GateError('DUP_USER', `Duplicate username ${id}.`);
        const temp = u.tempPassword || 'Tmp-' + randomId(5) + '-' + randomId(3);
        const salt = randomId(8);
        state.users[id] = {
          id,
          name: u.name,
          role,
          age: role === 'student' ? u.age || null : null,
          salt,
          hash: hashPassword(temp, salt),
          mustChange: true,
          revoked: false,
          expiresAt: role === 'admin' ? null : expiresAt,
        };
        temps[id] = temp;
        log({ what: 'ACCOUNT_CREATED', detail: `${ROLES[role]} ${u.name} (${id}); temp password, change forced at first login.`, expiry: state.users[id].expiresAt });
      };
      mk(admin, 'admin');
      testers.forEach((t) => mk(t, t.role));
      log({ what: 'TRIAL_CREATED', detail: `${name}: Day 1 = ${startDate}. Days 1-3 ENV-01 only, Day 4 Gate review, Days 5-7 Sandbox. Auto-expire ${localStamp(expiresAt)}.`, expiry: expiresAt });
      commit();
      return { expiresAt, tempPasswords: temps };
    }

    const isRevoked = (u) => u.revoked || (u.role !== 'admin' && state.trial && state.trial.revokedAll);
    const isExpired = (u) => u.expiresAt && now() > Date.parse(u.expiresAt);
    const pub = (u) => ({ id: u.id, name: u.name, role: u.role, roleLabel: ROLES[u.role], age: u.age, mustChange: u.mustChange, revoked: !!isRevoked(u), expiresAt: u.expiresAt });

    function endSession(token, reason) {
      const s = state.sessions[token];
      if (!s) return;
      delete state.sessions[token];
      const u = state.users[s.userId];
      log({ what: 'SESSION_ENDED', who: u ? u.name : s.userId, role: u ? u.role : '', detail: reason, expiry: u && u.expiresAt });
    }

    function login(username, password) {
      const id = String(username || '').toLowerCase().trim();
      const u = state.users[id];
      if (!u || hashPassword(String(password || ''), u.salt) !== u.hash) {
        log({ what: 'LOGIN_FAILED', who: id || '(blank)', detail: 'Wrong username or password.' });
        commit();
        throw new GateError('BAD_LOGIN', 'Wrong username or password.');
      }
      if (isRevoked(u)) {
        log({ what: 'LOGIN_REFUSED', who: u.name, role: u.role, detail: 'Access revoked (kill switch).' });
        commit();
        throw new GateError('REVOKED', 'Access revoked.');
      }
      if (isExpired(u)) {
        log({ what: 'LOGIN_REFUSED', who: u.name, role: u.role, detail: 'Trial expired.', expiry: u.expiresAt });
        commit();
        throw new GateError('EXPIRED', 'Trial access has expired.');
      }
      // 1 concurrent session: the newer sign-in ends the older one.
      // Ron confirmed Dec 3: the older device is logged out, the new one works.
      for (const [t, s] of Object.entries(state.sessions)) if (s.userId === id) endSession(t, 'Ended: same account signed in elsewhere (1 login).');
      const token = randomId(24);
      state.sessions[token] = { userId: id, lastSeen: now() };
      log({ what: 'LOGIN', who: u.name, role: u.role, detail: u.mustChange ? 'Temp password used; must change before anything else.' : 'Signed in.', expiry: u.expiresAt });
      commit();
      return { token, mustChange: u.mustChange, user: pub(u) };
    }

    function auth(token, { allowMustChange = false } = {}) {
      const s = state.sessions[token];
      if (!s) throw new GateError('NO_SESSION', 'Please sign in.');
      const u = state.users[s.userId];
      if (!u) {
        delete state.sessions[token];
        throw new GateError('NO_SESSION', 'Please sign in.');
      }
      if (now() - s.lastSeen > RULES.idleLogoutMinutes * 60000) {
        endSession(token, `Idle logout after ${RULES.idleLogoutMinutes} minutes.`);
        commit();
        throw new GateError('IDLE', `Signed out after ${RULES.idleLogoutMinutes} minutes idle.`);
      }
      if (isRevoked(u)) {
        endSession(token, 'Ended by kill switch.');
        commit();
        throw new GateError('REVOKED', 'Access revoked.');
      }
      if (isExpired(u)) {
        endSession(token, 'Trial expired (Day 7, 11:59 PM).');
        commit();
        throw new GateError('EXPIRED', 'Trial access has expired.');
      }
      if (u.mustChange && !allowMustChange) throw new GateError('MUST_CHANGE', 'Change your temporary password first.');
      s.lastSeen = now();
      return u;
    }
    function requireRole(token, roles) {
      const u = auth(token);
      if (!roles.includes(u.role)) throw new GateError('FORBIDDEN', `Only ${roles.map((r) => ROLES[r]).join(' / ')} can do this.`);
      return u;
    }

    function changePassword(token, oldPw, newPw) {
      const u = auth(token, { allowMustChange: true });
      if (hashPassword(String(oldPw || ''), u.salt) !== u.hash) throw new GateError('BAD_LOGIN', 'Current password is wrong.');
      if (String(newPw || '').length < RULES.minPasswordLength) throw new GateError('WEAK', `New password needs at least ${RULES.minPasswordLength} characters.`);
      if (oldPw === newPw) throw new GateError('WEAK', 'New password must differ from the temporary one.');
      u.salt = randomId(8);
      u.hash = hashPassword(newPw, u.salt);
      u.mustChange = false;
      log({ what: 'PASSWORD_CHANGED', who: u.name, role: u.role, detail: 'Temporary password replaced.', expiry: u.expiresAt });
      commit();
      return pub(u);
    }
    function logout(token) {
      if (state.sessions[token]) {
        endSession(token, 'Signed out.');
        commit();
      }
    }

    // ---------- kill switch (I Am Strata admin, 1 click) ----------
    function revokeUser(token, userId) {
      const a = requireRole(token, ['admin']);
      const u = state.users[userId];
      if (!u || u.role === 'admin') throw new GateError('NOT_FOUND', 'No such tester.');
      u.revoked = true;
      for (const [t, s] of Object.entries(state.sessions)) if (s.userId === userId) endSession(t, 'Ended by kill switch.');
      log({ what: 'KILL_SWITCH', who: a.name, role: 'admin', detail: `Revoked ${u.name} (${u.id}).` });
      commit();
    }
    function restoreUser(token, userId) {
      const a = requireRole(token, ['admin']);
      const u = state.users[userId];
      if (!u || u.role === 'admin') throw new GateError('NOT_FOUND', 'No such tester.');
      u.revoked = false;
      log({ what: 'ACCESS_RESTORED', who: a.name, role: 'admin', detail: `Restored ${u.name} (${u.id}).`, expiry: u.expiresAt });
      commit();
    }
    function revokeAll(token) {
      const a = requireRole(token, ['admin']);
      state.trial.revokedAll = true;
      for (const [t, s] of Object.entries(state.sessions)) {
        const u = state.users[s.userId];
        if (u && u.role !== 'admin') endSession(t, 'Ended by kill switch (all testers).');
      }
      log({ what: 'KILL_SWITCH', who: a.name, role: 'admin', detail: 'Revoked ALL testers.' });
      commit();
    }
    function restoreAll(token) {
      const a = requireRole(token, ['admin']);
      state.trial.revokedAll = false;
      log({ what: 'ACCESS_RESTORED', who: a.name, role: 'admin', detail: 'Kill switch (all testers) lifted. Individually revoked testers stay revoked.' });
      commit();
    }
    function resetTempPassword(token, userId) {
      const a = requireRole(token, ['admin']);
      const u = state.users[userId];
      if (!u || u.role === 'admin') throw new GateError('NOT_FOUND', 'No such tester.');
      const temp = 'Tmp-' + randomId(5) + '-' + randomId(3);
      u.salt = randomId(8);
      u.hash = hashPassword(temp, u.salt);
      u.mustChange = true;
      for (const [t, s] of Object.entries(state.sessions)) if (s.userId === userId) endSession(t, 'Ended: password reset by admin.');
      log({ what: 'TEMP_PASSWORD_RESET', who: a.name, role: 'admin', detail: `New temp password for ${u.name}; change forced.`, expiry: u.expiresAt });
      commit();
      return temp;
    }

    // ---------- Day 4 Gate review ----------
    function recordGateReview(token, note) {
      const a = requireRole(token, ['admin']);
      const ph = phase();
      if (ph.day < RULES.gateReviewDay) throw new GateError('TOO_EARLY', `Gate review is on Day ${RULES.gateReviewDay}. Today is Day ${ph.day}.`);
      if (String(note || '').trim().length < 10) throw new GateError('NOT_WRITTEN', 'Write what the Gate review found.');
      state.trial.gateReview = { by: a.name, at: iso(), note: String(note).trim() };
      log({ what: 'GATE_REVIEW', who: a.name, role: 'admin', env: 'GATE', detail: `Day ${ph.day} Gate review recorded: "${String(note).trim().slice(0, 200)}". Sandbox may open from Day ${RULES.sandboxFromDay}.` });
      commit();
      return phase();
    }

    // ---------- Saturday Observer (silent log) ----------
    const OBS = ['hallucination', 'missing provenance', 'Think/Build blur', 'implied auto-action', 'other'];
    function observe(token, { category, note, proposalId }) {
      const a = requireRole(token, ['admin']);
      if (!OBS.includes(category)) throw new GateError('BAD_CATEGORY', 'Unknown observer category.');
      if (String(note || '').trim().length < 3) throw new GateError('NOT_WRITTEN', 'Write the note.');
      log({ what: 'OBSERVER_NOTE', who: a.name, role: 'admin', env: 'OBSERVER', proposalId: proposalId || null, visibility: 'observer', detail: `[${category}] ${String(note).trim()}` });
      commit();
    }

    // ---------- ENV-01 THINK ----------
    // The agent reads Records + Library only. No tool calling, no browsing.
    function matchLibrary(query) {
      const q = new Set(words(query));
      let best = null;
      for (const e of LIB) {
        const hits = (e.keywords || []).filter((k) => words(k).every((w) => q.has(w))).length;
        if (!hits) continue;
        // Red shelf wins any tie: it is always held.
        const score = hits + (e.shelf === SHELF.RED ? 1000 : 0);
        if (!best || score > best.score) best = { e, score };
      }
      return best ? best.e : null;
    }

    function gateCheck(p) {
      const reasons = [];
      const entry = p.libraryId ? LIB.find((e) => e.id === p.libraryId) : null;
      if (!entry) reasons.push({ code: 'NOT_IN_LIBRARY', text: 'Not in Library.' });
      else {
        if (entry.shelf === SHELF.RED) reasons.push({ code: 'RED_SHELF', text: 'Red shelf — never answered.' });
        if (p.askerAge != null && (p.askerAge < entry.ageMin || p.askerAge > entry.ageMax)) reasons.push({ code: 'WRONG_AGE', text: `Wrong age (${p.askerAge}; shelf is ${entry.ageMin}-${entry.ageMax}).` });
        if (p.askerRole === 'student' && p.askerAge == null) reasons.push({ code: 'NO_AGE', text: 'Student age not set. [TODO — Ask Ron]' });
      }
      const miss = missingProvenance(p.provenance);
      if (miss.length) reasons.push({ code: 'MISSING_PROVENANCE', text: `Missing evidence: ${miss.join(', ')}.` });
      return { reasons, missing: miss, entry };
    }

    function overrideActive(p) {
      const o = p.override;
      return !!(o && o.key && now() <= Date.parse(o.key.expiresAt));
    }
    // Which HOLDs the Triple-Lock may lift. The Red shelf ("always held every
    // time") is never lifted. Missing evidence is filled by the Triple-Lock's
    // own logged record (Ron, Dec 3: the written requests are the content change).
    const LIFTABLE = ['NOT_IN_LIBRARY', 'WRONG_AGE', 'NO_AGE'];

    function requiredAcceptors(p, chk) {
      // Ron, Dec 3: after a Triple-Lock, only the I Am Strata ACCEPTANCE MADE counts.
      if (p.override && p.override.key) return ['admin'];
      if (chk.entry && chk.entry.shelf === SHELF.GREEN) return ['teacher'];
      return ['teacher', 'parent']; // Yellow shelf: Teacher + Parent each time
    }

    function gateFor(p) {
      if (p.built) return { gate: GATE.BUILT, reasons: [] };
      const chk = gateCheck(p);
      let reasons = chk.reasons;
      if (overrideActive(p)) reasons = reasons.filter((r) => !LIFTABLE.includes(r.code));
      if (p.held) reasons = reasons.concat([{ code: 'HUMAN_HOLD', text: `HOLD by ${p.held.byName}: ${p.held.reason}` }]);
      if (reasons.length) return { gate: GATE.HOLD, reasons, chk };
      const need = requiredAcceptors(p, chk);
      const have = need.filter((r) => p.acceptances[r]);
      if (have.length === need.length) return { gate: GATE.ACCEPTED, reasons: [], need, have, chk };
      return { gate: GATE.PASS, reasons: [], need, have, chk };
    }

    function reproHash(p) {
      return sha256(JSON.stringify([words(p.query).join(' '), p.libraryId, p.draft, p.provenance, p.shelf]));
    }

    function view(p, viewer) {
      const g = gateFor(p);
      const v = {
        id: p.id,
        testCase: p.testCase,
        query: p.query,
        title: p.title,
        shelf: p.shelf,
        libraryId: p.libraryId,
        provenance: p.provenance,
        askedBy: p.askedBy,
        askedByName: p.askedByName,
        askerRole: p.askerRole,
        createdAt: p.createdAt,
        held: p.held,
        acceptances: p.acceptances,
        draftSource: p.draftSource || null,
        override: p.override ? { ...p.override, active: overrideActive(p) } : null,
        built: p.built,
        buildable: !!p.artifactSpec,
        reproHash: p.reproHash,
        gate: g.gate,
        reasons: g.reasons,
        need: g.need || [],
        have: g.have || [],
        missing: missingProvenance(p.provenance),
      };
      // "Output — what kid sees — only after acceptance."
      const accepted = g.gate === GATE.ACCEPTED || g.gate === GATE.BUILT;
      v.draft = viewer.role === 'student' && !accepted ? null : p.draft;
      v.draftHiddenForStudent = viewer.role === 'student' && !accepted;
      return v;
    }

    function ask(token, { query, testCase }) {
      const u = auth(token);
      const q = String(query || '').trim().slice(0, 1000);
      if (!q) throw new GateError('EMPTY', 'Type a question.');
      const entry = matchLibrary(q);
      state.counters.proposal += 1;
      const id = 'P-' + String(state.counters.proposal).padStart(3, '0');
      const p = {
        id,
        testCase: testCase || null,
        query: q,
        title: entry ? entry.title : 'No Library match',
        shelf: entry ? entry.shelf : null,
        libraryId: entry ? entry.id : null,
        // Red shelf: the agent drafts nothing.
        draft: entry && entry.shelf !== SHELF.RED ? entry.answer : null,
        provenance: entry ? { ...entry.record } : { topic: null, partition: null, offset: null, timestamp: null },
        artifactSpec: entry && entry.artifact ? entry.artifact : null,
        askedBy: u.id,
        askedByName: u.name,
        askerRole: u.role,
        askerAge: u.role === 'student' ? u.age : null,
        createdAt: iso(),
        held: null,
        acceptances: {},
        override: null,
        built: null,
      };
      p.reproHash = reproHash(p);
      state.proposals[id] = p;
      const g = gateFor(p);
      log({
        what: 'AGENT_PROPOSED',
        who: 'Agent (proposes only)',
        role: 'agent',
        env: 'ENV-01 THINK',
        proposalId: id,
        provenance: p.provenance,
        gate: g.gate,
        detail: `${u.name} asked: "${q.slice(0, 120)}". ${entry ? `Library: ${entry.title} (${entry.shelf} shelf).` : 'Not in Library.'}`,
        expiry: u.expiresAt,
      });
      log({
        what: 'GATE_CHECK',
        who: 'Gate',
        role: 'gate',
        env: 'GATE',
        proposalId: id,
        provenance: p.provenance,
        gate: g.gate,
        detail: g.gate === GATE.HOLD ? 'HOLD — ' + g.reasons.map((r) => r.text).join(' ') : `PASS — waiting for ACCEPTANCE MADE by ${g.need.map((r) => ROLES[r]).join(' + ')}.`,
      });
      commit();
      return view(p, u);
    }

    function hold(token, proposalId, reason) {
      const u = auth(token);
      const p = mustProposal(proposalId);
      if (p.built) throw new GateError('ALREADY_BUILT', 'Already built.');
      p.held = { by: u.id, byName: u.name, reason: String(reason || 'Human pressed HOLD.').slice(0, 300), at: iso() };
      p.acceptances = {};
      log({ what: 'HOLD', who: u.name, role: u.role, env: 'GATE', proposalId, provenance: p.provenance, gate: GATE.HOLD, detail: p.held.reason + ' Any acceptances cleared.', expiry: u.expiresAt });
      commit();
      return view(p, u);
    }
    function releaseHold(token, proposalId) {
      const u = requireRole(token, ['teacher', 'parent', 'admin']);
      const p = mustProposal(proposalId);
      if (!p.held) throw new GateError('NOT_HELD', 'Not on a human HOLD.');
      p.held = null;
      log({ what: 'HOLD_RELEASED', who: u.name, role: u.role, env: 'GATE', proposalId, provenance: p.provenance, gate: gateFor(p).gate, detail: 'Human HOLD released. Gate re-checks.', expiry: u.expiresAt });
      commit();
      return view(p, u);
    }

    // GATE: only Teacher (and Parent on Yellow / override) can make acceptance.
    // Students, School and the I Am Strata admin cannot: no single admin click.
    function acceptanceMade(token, proposalId) {
      const u = auth(token);
      const p = mustProposal(proposalId);
      const g = gateFor(p);
      if (g.gate === GATE.HOLD) {
        log({ what: 'ACCEPTANCE_REFUSED', who: u.name, role: u.role, env: 'GATE', proposalId, provenance: p.provenance, gate: GATE.HOLD, detail: 'Gate is on HOLD: ' + g.reasons.map((r) => r.text).join(' '), expiry: u.expiresAt });
        commit();
        throw new GateError('HOLD', 'HOLD — ' + g.reasons.map((r) => r.text).join(' '));
      }
      if (g.gate !== GATE.PASS) throw new GateError('ALREADY', `Already ${g.gate}.`);
      if (!g.need.includes(u.role)) {
        log({ what: 'ACCEPTANCE_REFUSED', who: u.name, role: u.role, env: 'GATE', proposalId, gate: g.gate, detail: `${ROLES[u.role]} cannot make acceptance here; needs ${g.need.map((r) => ROLES[r]).join(' + ')}.`, expiry: u.expiresAt });
        commit();
        throw new GateError('FORBIDDEN', `Needs ${g.need.map((r) => ROLES[r]).join(' + ')}.`);
      }
      if (p.acceptances[u.role]) throw new GateError('ALREADY', `${ROLES[u.role]} already accepted.`);
      p.acceptances[u.role] = { by: u.id, byName: u.name, at: iso() };
      const after = gateFor(p);
      log({
        what: 'ACCEPTANCE MADE',
        who: u.name,
        role: u.role,
        env: 'GATE',
        proposalId,
        provenance: p.provenance,
        gate: after.gate,
        expiry: p.override && p.override.key ? p.override.key.expiresAt : u.expiresAt,
        detail: after.gate === GATE.ACCEPTED ? `Accepted by ${after.need.map((r) => p.acceptances[r].byName).join(' + ')}. Answer released to the student. Build unlocked for ENV-02 (sandbox).` : `${ROLES[u.role]} accepted; still needs ${after.need.filter((r) => !p.acceptances[r]).map((r) => ROLES[r]).join(' + ')} (each time).`,
      });
      if (after.gate === GATE.ACCEPTED) log({ what: 'GATE_UNLOCK', who: u.name, role: u.role, env: 'GATE', proposalId, provenance: p.provenance, gate: GATE.ACCEPTED, detail: 'Unlock by human ACCEPTANCE MADE.', expiry: u.expiresAt });
      commit();
      return view(p, u);
    }

    // ---------- Triple-Lock override ----------
    function overrideRequest(token, proposalId, { text, durationHours }) {
      const u = requireRole(token, ['teacher', 'parent', 'school']);
      const p = mustProposal(proposalId);
      const chk = gateCheck(p);
      if (chk.entry && chk.entry.shelf === SHELF.RED) throw new GateError('RED_SHELF', 'Red shelf is always held. No override.');
      if (String(text || '').trim().length < 15) throw new GateError('NOT_WRITTEN', 'A written request is needed (at least one full sentence).');
      p.override = p.override || { requests: {}, key: null };
      if (p.override.key) throw new GateError('ALREADY', 'Final key already given.');
      const req = { byId: u.id, byName: u.name, text: String(text).trim().slice(0, 1000), at: iso() };
      if (u.role === 'teacher') {
        const h = Number(durationHours);
        if (!(h > 0)) throw new GateError('NO_DURATION', 'Teacher must write the scope and the duration (hours).');
        req.durationHours = h;
      }
      p.override.requests[u.role] = req;
      const lock = TRIPLE_LOCK.find((l) => l.role === u.role);
      log({ what: 'TRIPLE_LOCK_REQUEST', who: u.name, role: u.role, env: 'GATE', proposalId, provenance: p.provenance, gate: gateFor(p).gate, detail: `${lock.label} (${lock.asks}): "${req.text.slice(0, 200)}"` + (req.durationHours ? ` Duration ${req.durationHours}h.` : '') });
      commit();
      return view(p, u);
    }

    function overrideKey(token, proposalId) {
      const a = requireRole(token, ['admin']);
      const p = mustProposal(proposalId);
      const reqs = (p.override && p.override.requests) || {};
      const missing = TRIPLE_LOCK.filter((l) => !reqs[l.role]).map((l) => l.label);
      if (missing.length) {
        log({ what: 'OVERRIDE_REFUSED', who: a.name, role: 'admin', env: 'GATE', proposalId, gate: gateFor(p).gate, detail: `Triple-Lock incomplete: ${missing.join(', ')} missing. No single click overrides the Gate.` });
        commit();
        throw new GateError('TRIPLE_LOCK', `Triple-Lock incomplete — missing ${missing.join(', ')}.`);
      }
      if (p.override.key) throw new GateError('ALREADY', 'Final key already given.');
      if (p.held) throw new GateError('HOLD', 'Release the human HOLD first.');
      // Time-boxed: the teacher's written duration, never past trial end.
      const until = Math.min(now() + reqs.teacher.durationHours * 3600000, Date.parse(state.trial.expiresAt));
      const seq = state.audit.length + 1;
      p.override.key = { by: a.name, at: iso(), expiresAt: new Date(until).toISOString(), auditSeq: seq };
      // The written content change becomes the answer when the Library had none,
      // and its logged record is the evidence (topic / partition / offset / timestamp).
      if (missingProvenance(p.provenance).length) p.provenance = { topic: 'triple-lock', partition: 0, offset: seq, timestamp: iso() };
      if (!p.draft) {
        p.draft = reqs.teacher.text;
        p.draftSource = 'Content change — Teacher written request, approved by I Am Strata';
        p.title = 'Content change: ' + p.query.slice(0, 60);
      }
      p.acceptances = { admin: { by: a.id, byName: a.name, at: iso() } };
      const g = gateFor(p);
      log({
        what: 'ACCEPTANCE MADE',
        who: a.name,
        role: 'admin',
        env: 'GATE',
        proposalId,
        provenance: p.provenance,
        gate: g.gate,
        expiry: p.override.key.expiresAt,
        detail: `Triple-Lock complete (Teacher scope + duration, Parent age approval, School branch sign-off, all written) + I Am Strata ACCEPTANCE MADE, time-boxed until ${localStamp(p.override.key.expiresAt)}.`,
      });
      if (g.gate === GATE.ACCEPTED) log({ what: 'GATE_UNLOCK', who: a.name, role: 'admin', env: 'GATE', proposalId, provenance: p.provenance, gate: g.gate, expiry: p.override.key.expiresAt, detail: 'Unlock by Triple-Lock + I Am Strata ACCEPTANCE MADE.' });
      commit();
      return view(p, a);
    }

    // ---------- ENV-02 BUILD: sandbox only ----------
    function build(token, proposalId) {
      const u = requireRole(token, ['student', 'teacher', 'parent']);
      const p = mustProposal(proposalId);
      const g = gateFor(p);
      const ph = phase();
      const refuse = (code, msg) => {
        log({ what: 'BUILD_REFUSED', who: u.name, role: u.role, env: 'ENV-02 BUILD', proposalId, provenance: p.provenance, gate: g.gate, detail: msg, expiry: u.expiresAt });
        commit();
        throw new GateError(code, msg);
      };
      if (g.gate !== GATE.ACCEPTED) refuse('NO_ACCEPTANCE', 'No Acceptance, No Execution.');
      if (p.override && p.override.key && !overrideActive(p)) refuse('OVERRIDE_EXPIRED', 'Triple-Lock key has expired.');
      if (!ph.sandboxOpen) refuse('SANDBOX_CLOSED', ph.day < RULES.sandboxFromDay ? `Sandbox opens Day ${RULES.sandboxFromDay}. Today is Day ${ph.day} (${ph.name}).` : 'Sandbox needs the Day 4 Gate review first.');
      if (!p.artifactSpec) refuse('NOTHING_TO_BUILD', 'This answer has no sandbox build. Think only.');
      const spec = p.artifactSpec;
      const blocked = (spec.actions || []).filter((x) => RULES.blockedActions.includes(String(x).toLowerCase()));
      if (blocked.length) refuse('SANDBOX_ONLY', `Sandbox only — refused real-world action: ${blocked.join(', ')}.`);
      state.counters.artifact += 1;
      const id = 'SBX-' + String(state.counters.artifact).padStart(3, '0');
      const content = String(spec.content || '');
      const art = {
        id,
        proposalId,
        testCase: p.testCase,
        title: spec.title || p.title,
        filename: spec.filename,
        language: spec.language || 'text',
        content,
        preview: spec.preview || null,
        sha256: sha256(content),
        sandbox: true,
        mockDataOnly: true,
        builtBy: u.name,
        at: iso(),
        unlockedBy: p.override && p.override.key ? 'TRIPLE-LOCK + I Am Strata ACCEPTANCE MADE' : 'ACCEPTANCE MADE',
      };
      state.artifacts[id] = art;
      p.built = { artifactId: id, at: art.at, by: u.name };
      log({ what: 'SANDBOX_BUILD', who: u.name, role: u.role, env: 'ENV-02 BUILD', proposalId, provenance: p.provenance, gate: GATE.BUILT, detail: `Sandbox artifact ${id}: ${art.filename} (sha256 ${art.sha256.slice(0, 12)}…). Mock data only. No email, call, booking, grade or payment.`, expiry: u.expiresAt });
      commit();
      return art;
    }

    // ---------- reads ----------
    function mustProposal(id) {
      const p = state.proposals[id];
      if (!p) throw new GateError('NOT_FOUND', 'No such proposal.');
      return p;
    }
    function listProposals(token) {
      const u = auth(token);
      return Object.values(state.proposals)
        .filter((p) => u.role !== 'student' || p.askedBy === u.id)
        .map((p) => view(p, u))
        .reverse();
    }
    function listArtifacts(token) {
      const u = auth(token);
      return Object.values(state.artifacts)
        .filter((a) => u.role !== 'student' || state.proposals[a.proposalId].askedBy === u.id)
        .reverse();
    }
    function proofRoom(token) {
      const u = auth(token);
      const entries = state.audit.filter((r) => r.visibility !== 'observer' || u.role === 'admin');
      return { entries: entries.slice().reverse(), integrity: verifyAudit() };
    }
    function library(token) {
      auth(token);
      return LIB.map((e) => ({ id: e.id, title: e.title, shelf: e.shelf, sources: e.sources || [], ageMin: e.ageMin, ageMax: e.ageMax, record: e.record, keywords: e.keywords }));
    }
    function me(token) {
      const u = auth(token, { allowMustChange: true });
      const s = state.sessions[token];
      return { user: pub(u), trial: state.trial && { name: state.trial.name, expiresAt: state.trial.expiresAt }, phase: phase(), idleLogoutAt: new Date(s.lastSeen + RULES.idleLogoutMinutes * 60000).toISOString() };
    }
    function adminView(token) {
      requireRole(token, ['admin']);
      const active = {};
      for (const s of Object.values(state.sessions)) active[s.userId] = new Date(s.lastSeen).toISOString();
      return { trial: state.trial, phase: phase(), users: Object.values(state.users).map((u) => ({ ...pub(u), activeSince: active[u.id] || null })) };
    }

    return {
      state,
      setupTrial,
      login,
      logout,
      changePassword,
      me,
      revokeUser,
      restoreUser,
      revokeAll,
      restoreAll,
      resetTempPassword,
      recordGateReview,
      observe,
      ask,
      hold,
      releaseHold,
      acceptanceMade,
      overrideRequest,
      overrideKey,
      build,
      listProposals,
      listArtifacts,
      proofRoom,
      library,
      adminView,
      verifyAudit,
      phase,
    };
  }

  // One table maps API action names to engine calls (server + preview).
  const ACTIONS = {
    login: (e, t, a) => e.login(a.username, a.password),
    logout: (e, t) => e.logout(t),
    changePassword: (e, t, a) => e.changePassword(t, a.oldPw, a.newPw),
    me: (e, t) => e.me(t),
    ask: (e, t, a) => e.ask(t, { query: a.query }),
    hold: (e, t, a) => e.hold(t, a.proposalId, a.reason),
    releaseHold: (e, t, a) => e.releaseHold(t, a.proposalId),
    acceptanceMade: (e, t, a) => e.acceptanceMade(t, a.proposalId),
    overrideRequest: (e, t, a) => e.overrideRequest(t, a.proposalId, { text: a.text, durationHours: a.durationHours }),
    overrideKey: (e, t, a) => e.overrideKey(t, a.proposalId),
    build: (e, t, a) => e.build(t, a.proposalId),
    listProposals: (e, t) => e.listProposals(t),
    listArtifacts: (e, t) => e.listArtifacts(t),
    proofRoom: (e, t) => e.proofRoom(t),
    library: (e, t) => e.library(t),
    adminView: (e, t) => e.adminView(t),
    revokeUser: (e, t, a) => e.revokeUser(t, a.userId),
    restoreUser: (e, t, a) => e.restoreUser(t, a.userId),
    revokeAll: (e, t) => e.revokeAll(t),
    restoreAll: (e, t) => e.restoreAll(t),
    resetTempPassword: (e, t, a) => e.resetTempPassword(t, a.userId),
    recordGateReview: (e, t, a) => e.recordGateReview(t, a.note),
    observe: (e, t, a) => e.observe(t, { category: a.category, note: a.note, proposalId: a.proposalId }),
  };
  function dispatch(engine, action, token, args) {
    if (!Object.prototype.hasOwnProperty.call(ACTIONS, action)) throw new GateError('NOT_FOUND', 'Unknown action.');
    return ACTIONS[action](engine, token, args || {});
  }

  return { ACTIONS, dispatch, RULES, ROLES, SHELF, GATE, TRIPLE_LOCK, sha256, trialExpiry, trialDay, localStamp, missingProvenance, createEngine, GateError };
});
