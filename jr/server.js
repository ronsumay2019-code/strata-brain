'use strict';
/*
 * STRATA BRAIN JR — trial server. No dependencies.
 *   node jr/setup.js jr/trial.example.json   (once)
 *   node jr/server.js                        (PORT, default 8787)
 * Serves the app and a small JSON API. Every rule runs here, in core.js.
 * Nothing here sends email, calls, books, grades or pays.
 */
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { createEngine, dispatch } = require('./core.js');
const { LIBRARY } = require('./testcases.js');
const lib = require('./server-lib.js');

const state = lib.load();
if (!state || !state.trial) {
  console.error('No trial found. Run: node jr/setup.js jr/trial.example.json');
  process.exit(1);
}
const engine = createEngine({ state, randomId: lib.randomId, hashPassword: lib.hashPassword, library: LIBRARY, save: lib.save });

const STATIC = {
  '/': ['public/index.html', 'text/html; charset=utf-8'],
  '/index.html': ['public/index.html', 'text/html; charset=utf-8'],
  '/app.js': ['public/app.js', 'text/javascript; charset=utf-8'],
  '/app.css': ['public/app.css', 'text/css; charset=utf-8'],
  '/core.js': ['core.js', 'text/javascript; charset=utf-8'],
  '/testcases.js': ['testcases.js', 'text/javascript; charset=utf-8'],
};
const HEADERS = {
  'content-security-policy': "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-robots-tag': 'noindex, nofollow',
  'cache-control': 'no-store',
};

// Simple login throttle: 10 failures per IP per 15 minutes.
const fails = new Map();
const throttled = (ip) => (fails.get(ip) || []).filter((t) => Date.now() - t < 15 * 60000).length >= 10;

function send(res, status, body, type) {
  res.writeHead(status, { ...HEADERS, 'content-type': type || 'application/json; charset=utf-8' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
const STATUS = { NO_SESSION: 401, IDLE: 401, MUST_CHANGE: 403, FORBIDDEN: 403, REVOKED: 403, EXPIRED: 403, BAD_LOGIN: 401, NOT_FOUND: 404 };

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'GET' && STATIC[url.pathname]) {
    const [file, type] = STATIC[url.pathname];
    return send(res, 200, fs.readFileSync(path.join(__dirname, file)), type);
  }
  if (req.method !== 'POST' || !url.pathname.startsWith('/api/')) return send(res, 404, { code: 'NOT_FOUND', message: 'Not found.' });
  const action = url.pathname.slice(5);
  const ip = req.socket.remoteAddress || '?';
  let raw = '';
  req.on('data', (c) => {
    raw += c;
    if (raw.length > 16384) req.destroy();
  });
  req.on('end', () => {
    let args = {};
    try { args = raw ? JSON.parse(raw) : {}; } catch { return send(res, 400, { code: 'BAD_JSON', message: 'Bad request.' }); }
    if (action === 'login' && throttled(ip)) return send(res, 429, { code: 'THROTTLED', message: 'Too many tries. Wait 15 minutes.' });
    const auth = req.headers.authorization || '';
    const token = auth.startsWith('Bearer ') ? auth.slice(7) : null;
    try {
      const result = dispatch(engine, action, token, args);
      send(res, 200, { result: result === undefined ? null : result });
    } catch (e) {
      if (action === 'login' && e.code === 'BAD_LOGIN') fails.set(ip, [...(fails.get(ip) || []), Date.now()]);
      if (!e.code) console.error(e);
      send(res, e.code ? STATUS[e.code] || 409 : 500, { code: e.code || 'ERROR', message: e.code ? e.message : 'Server error.' });
    }
  });
});
const port = Number(process.env.PORT || 8787);
server.listen(port, process.env.HOST || '127.0.0.1', () => console.log('Strata Brain Jr trial server on http://' + (process.env.HOST || '127.0.0.1') + ':' + port + ' (DEMO — NOT LIVE)'));
