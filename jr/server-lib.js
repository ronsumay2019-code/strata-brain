'use strict';
// Shared server pieces: scrypt password hashing and atomic JSON persistence.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const hashPassword = (pw, salt) => crypto.scryptSync(String(pw), 'strata-jr:' + salt, 32).toString('hex');
const randomId = (n) => crypto.randomBytes(n).toString('hex');

function dataFile() {
  return process.env.STRATA_JR_DATA || path.join(__dirname, 'data', 'state.json');
}
function load() {
  const f = dataFile();
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null;
}
function save(state) {
  const f = dataFile();
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const tmp = f + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(state), { mode: 0o600 });
  fs.renameSync(tmp, f);
}
module.exports = { hashPassword, randomId, dataFile, load, save };
