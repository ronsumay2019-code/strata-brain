/* Private preview only: runs the real rules engine inside the page with mock
 * testers, so Ron can click through every rule. Not used by the trial server. */
(function () {
  'use strict';
  const Core = window.StrataJrCore;
  const { LIBRARY } = window.StrataJrTestCases;
  const KEY = 'strata-jr-preview-v2';
  const DAY = 86400000;
  const USERS = [
    { username: 'ron', label: 'I Am Strata (admin)', name: 'I Am Strata (Ron)', role: 'admin', password: 'preview-admin-1' },
    { username: 'student1', label: 'Student, age 10', name: 'Student A (mock)', role: 'student', age: 10, password: 'preview-kid-01' },
    { username: 'student2', label: 'Student, age 13', name: 'Student B (mock)', role: 'student', age: 13, password: 'preview-kid-02' },
    { username: 'teacher1', label: 'Teacher', name: 'Teacher (mock)', role: 'teacher', password: 'preview-teach-1' },
    { username: 'parent1', label: 'Parent', name: 'Parent (mock)', role: 'parent', password: 'preview-parent' },
    { username: 'school1', label: 'School', name: 'ITSTEP Davao (mock)', role: 'school', password: 'preview-school' },
  ];
  const rnd = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('');
  const store = {
    get() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } },
    set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* preview works without storage */ } },
  };
  let saved = store.get();
  let mem = saved || null;
  function manilaToday() { return new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10); }
  function fresh() {
    mem = { offsetMs: 0, passwords: Object.fromEntries(USERS.map((u) => [u.username, u.password])), state: null };
    const e = Core.createEngine({ randomId: rnd, library: LIBRARY, save: (s) => { mem.state = s; } });
    // 5 testers (the maximum) + the I Am Strata admin.
    e.setupTrial({
      name: 'ITSTEP Academy Davao — 1-week trial (PREVIEW)',
      startDate: manilaToday(),
      admin: { username: 'ron', name: USERS[0].name, tempPassword: USERS[0].password },
      testers: USERS.slice(1).map((u) => ({ username: u.username, name: u.name, role: u.role, age: u.age, tempPassword: u.password })),
    });
    store.set(mem);
  }
  if (!mem || !mem.state) fresh();
  const now = () => Date.now() + mem.offsetMs;
  let engine = Core.createEngine({ state: mem.state, now, randomId: rnd, library: LIBRARY, save: (s) => { mem.state = s; store.set(mem); } });

  window.JR_PREVIEW = {
    call(action, token, args) {
      const r = Core.dispatch(engine, action, token, args);
      return JSON.parse(JSON.stringify(r === undefined ? null : r));
    },
    users() { return USERS.map((u) => ({ ...u, password: mem.passwords[u.username] })); },
    remember(username, pw) { mem.passwords[username] = pw; store.set(mem); },
    day() { return engine.phase().day; },
    // Jump the preview clock to Day N, 10:00 AM Manila, and sign the same person back in.
    async setDay(n, token) {
      let who = null;
      try { who = engine.me(token).user.id; } catch (e) { who = null; }
      const start = Date.parse(mem.state.trial.startDate + 'T00:00:00+08:00');
      const target = start + (n - 1) * DAY + 10 * 3600000;
      mem.offsetMs = target - Date.now();
      store.set(mem);
      if (!who) return null;
      try { return engine.login(who, mem.passwords[who]).token; } catch (e) { return null; }
    },
    reset() { try { localStorage.removeItem(KEY); } catch (e) { /* ignore */ } fresh(); engine = Core.createEngine({ state: mem.state, now, randomId: rnd, library: LIBRARY, save: (s) => { mem.state = s; store.set(mem); } }); },
  };
})();
