'use strict';
/*
 * Create the trial once, from a JSON file:
 *   node jr/setup.js jr/trial.example.json
 * Prints each temp password ONCE. Hand them over in person; each tester must
 * change it at first sign-in. Refuses to overwrite an existing trial.
 */
const fs = require('node:fs');
const { createEngine } = require('./core.js');
const { LIBRARY } = require('./testcases.js');
const lib = require('./server-lib.js');

const file = process.argv[2];
if (!file) {
  console.error('usage: node jr/setup.js <trial.json>');
  process.exit(2);
}
if (lib.load()) {
  console.error('A trial already exists at ' + lib.dataFile() + '. Refusing to overwrite.');
  process.exit(1);
}
const cfg = JSON.parse(fs.readFileSync(file, 'utf8'));
const eng = createEngine({ randomId: lib.randomId, hashPassword: lib.hashPassword, library: LIBRARY, save: lib.save });
const { expiresAt, tempPasswords } = eng.setupTrial(cfg);
console.log('Trial created: ' + cfg.name + ' — auto-expire ' + expiresAt);
console.log('Temp passwords (shown once):');
for (const [u, p] of Object.entries(tempPasswords)) console.log('  ' + u.padEnd(12) + p);
