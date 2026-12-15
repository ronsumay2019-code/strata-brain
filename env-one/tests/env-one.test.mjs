// Env One coded tests. Run: node --test env-one/tests/env-one.test.mjs
// Opens env-one/index.html straight from disk (file://), the same way a double-click does.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const here = dirname(fileURLToPath(import.meta.url));
const FILE = join(here, '..', 'index.html');
const URL_ = pathToFileURL(FILE).href;
const SRC = readFileSync(FILE, 'utf8');
const WRAPPER = 'Strata Gate - 01';
const SHOTS = join(here, '..', 'evidence');

let browser, page;
const errors = [];
const requests = [];

async function fresh() {
  if (page) await page.context().close();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('request', r => requests.push(r.url()));
  await page.goto(URL_);
}

before(async () => { browser = await chromium.launch(); mkdirSync(SHOTS, { recursive: true }); await fresh(); });
after(async () => { await browser.close(); });

test('01 single self-contained index.html opens from disk with Left / Planner / Right and no errors', async () => {
  assert.doesNotMatch(SRC, /<script[^>]+src=/i, 'no external scripts');
  assert.doesNotMatch(SRC, /<link[^>]+rel=["']?stylesheet/i, 'no external stylesheets');
  assert.doesNotMatch(SRC, /\bfetch\(|XMLHttpRequest|import\(/, 'no network calls');
  for (const id of ['left', 'center', 'right', 'planner', 'calendar', 'folders', 'outreach', 'tools', 'gateCard', 'status'])
    assert.ok(await page.isVisible('#' + id), id + ' visible');
  const boxes = await Promise.all(['#left', '#center', '#right'].map(s => page.locator(s).boundingBox()));
  assert.ok(boxes[0].x < boxes[1].x && boxes[1].x < boxes[2].x, 'left < center < right');
  assert.deepEqual(requests.filter(u => !u.startsWith('file:')), [], 'no outside requests');
  assert.deepEqual(errors, [], 'no console errors');
  await page.screenshot({ path: join(SHOTS, '01-layout.png'), fullPage: true });
});

test('02 status indicator: PLANNING — No Acceptance Yet + the four steps, all HOLD', async () => {
  assert.equal((await page.textContent('#phase')).trim(), 'PLANNING — No Acceptance Yet');
  const steps = await page.$$eval('.step', els => els.map(e => e.innerText.replace(/\s+/g, ' ').trim()));
  assert.deepEqual(steps, ['One Query HOLD', 'One Acceptance HOLD', 'One Full Run HOLD', 'One Finish and Tested Product HOLD']);
});

test('03 Wrapper ID input is empty by default, and no generator code exists', async () => {
  await page.click('#planBtn');
  assert.equal(await page.inputValue('#wrapperId'), '');
  assert.equal(await page.getAttribute('#wrapperId', 'placeholder'), null, 'no format hint');
  assert.doesNotMatch(SRC, /Math\.random|crypto\.|randomUUID|getRandomValues|padStart/, 'no ID generation');
  assert.doesNotMatch(SRC, /generat(e|or)Wrapper|newWrapper|nextSeq/i);
});

test('04 Save without a Wrapper ID saves a DRAFT: Wrapper stays blank, nothing generated; Wrapper required only from Acceptance on', async () => {
  await page.fill('#wrapperId', '');
  await page.fill('#spec', 'Draft scope, no ID yet.');
  await page.click('#savePlan');
  assert.match(await page.textContent('#planOut'), /SAVED\s*Plan #1 saved in Unfiled as a draft\. No Wrapper ID yet; it is required only for Acceptance\./);
  let st = await page.evaluate(() => StrataEnvOne.state());
  assert.equal(st.plans.length, 1);
  assert.equal(st.plans[0].wrapperId, '', 'no Wrapper ID invented');
  assert.equal(await page.textContent('[data-plan="1"] [data-wrapper]'), '');
  assert.match(await page.textContent('[data-plan="1"] [data-nowrapper]'), /DRAFT · no Wrapper ID/);
  assert.match(await page.textContent('#gateList [data-check="wrapper"]'), /Required for Acceptance, Run, Output\.[\s\S]*HOLD/);
  // whitespace is not a Wrapper ID: saved as draft with blank ID
  await page.click('#planBtn');
  await page.fill('#wrapperId', '   ');
  await page.click('#savePlan');
  st = await page.evaluate(() => StrataEnvOne.state());
  assert.equal(st.plans.length, 2); assert.equal(st.plans[1].wrapperId, '');
  // build still impossible
  assert.equal((await page.evaluate(() => StrataEnvOne.requestBuild({ wrapperId: '' }))).verdict, 'HOLD');
  await fresh(); // clean browser storage for the next tests
});

test('05 Save plan works: Keeper types "Strata Gate - 01", plan saves under its project folder, byte-exact, survives reload; Env Two carry = same value (HOLD)', async () => {
  // project folder (planning structure only)
  await page.fill('#newFolder', 'Strata OS');
  await page.click('#addFolder');
  assert.equal(await page.textContent('[data-folder="Strata OS"] span'), 'Strata OS');
  await page.click('#planBtn');
  assert.equal(await page.inputValue('#wrapperId'), '');
  await page.fill('#wrapperId', WRAPPER);
  await page.selectOption('#planFolder', 'Strata OS');
  await page.selectOption('#buildType', 'website');
  await page.selectOption('#jobType', 'build');
  await page.selectOption('#agentSelect', 'Claude');
  await page.fill('#spec', 'Landing page website for I Am Strata.');
  await page.click('#savePlan');
  assert.match(await page.textContent('#planOut'), /SAVED\s*Plan #1 saved in Strata OS\./);
  const st = await page.evaluate(() => StrataEnvOne.state());
  assert.equal(st.plans.length, 1);
  assert.equal(st.plans[0].wrapperId, WRAPPER);
  assert.equal(st.plans[0].folder, 'Strata OS');
  assert.equal(await page.textContent('#wrapDispVal'), WRAPPER);
  // shows under its project folder: in the plan list group and in the sidebar folder tree
  assert.equal(await page.textContent('[data-folder-group="Strata OS"] b'), 'Strata OS');
  assert.equal(await page.locator('[data-folder-group="Strata OS"] + [data-plan="1"] [data-wrapper]').textContent(), WRAPPER);
  assert.equal(await page.textContent('[data-folder-plan="1"] .mono'), WRAPPER);
  // survives a reload (this browser)
  await page.reload();
  assert.equal(await page.textContent('[data-plan="1"] [data-wrapper]'), WRAPPER);
  assert.equal(await page.textContent('[data-folder-plan="1"] .mono'), WRAPPER);
  // same value in Env One and Env Two; never normalized
  const c = await page.evaluate(v => StrataEnvOne.carry(v), WRAPPER);
  for (const v of [c.envOne.wrapperId, c.envOne.planningId, c.envTwo.runId, c.envTwo.jobId, c.envTwo.acceptanceContract]) assert.equal(v, WRAPPER);
  assert.equal(c.envTwo.status, 'HOLD');
  assert.match(c.receiptId, /HOLD/);
  const odd = '  strata gate -01 ';
  assert.equal((await page.evaluate(v => StrataEnvOne.carry(v), odd)).envTwo.runId, odd);
  // Plan reopens with an EMPTY Wrapper ID field again
  await page.click('#planBtn');
  assert.equal(await page.inputValue('#wrapperId'), '');
  await page.screenshot({ path: join(SHOTS, '05-plan-saved.png'), fullPage: true });
});

test('06 Query box and Plan never build in Env One; Gate canBuild=false even with acceptance/proof flags', async () => {
  await page.fill('#query', 'What should the portal do first?');
  await page.click('#queryBtn');
  assert.match(await page.textContent('#queryOut'), /No answer is shown|not connected/i);
  assert.match(await page.textContent('#queryOut'), /Build: HOLD/);
  const st = await page.evaluate(() => StrataEnvOne.state());
  assert.equal(st.queries.at(-1).build, false);
  assert.equal(st.queries.at(-1).managedBy, 'Meta AI');
  const r = await page.evaluate(v => StrataEnvOne.requestBuild({ wrapperId: v, acceptance: true, proof: true }), WRAPPER);
  assert.equal(r.verdict, 'HOLD'); assert.equal(r.built, false); assert.equal(r.gate.canBuild, false);
  assert.equal((await page.textContent('#phase')).trim(), 'PLANNING — No Acceptance Yet');
  assert.equal(await page.textContent('[data-step="acceptance"] .st'), 'HOLD');
});

test('07 strength routing: weak-side jobs HOLD and reroute; strong-side jobs PASS', async () => {
  const R = (a, j, s = '') => page.evaluate(([a, j, s]) => StrataEnvOne.route(a, j, s), [a, j, s]);
  let r = await R('ChatGPT', 'build'); assert.equal(r.verdict, 'HOLD'); assert.equal(r.reroute, 'Claude');
  r = await R('Meta AI', 'build');     assert.equal(r.verdict, 'HOLD'); assert.equal(r.reroute, 'Claude');
  r = await R('Claude', 'build', 'Deploy on Google Cloud Run with Firebase'); assert.equal(r.verdict, 'HOLD'); assert.equal(r.reroute, 'Gemini');
  r = await R('Gemini', 'build', 'Deploy on Google Cloud Run'); assert.equal(r.verdict, 'PASS');
  r = await R('Gemini', 'build', 'Plain static website');       assert.equal(r.verdict, 'HOLD'); assert.equal(r.reroute, 'Claude');
  r = await R('Claude', 'docs');   assert.equal(r.verdict, 'HOLD'); assert.equal(r.reroute, 'Meta AI'); // builder never documents own build
  r = await R('Claude', 'social'); assert.equal(r.verdict, 'HOLD'); assert.equal(r.reroute, 'ChatGPT');
  for (const [a, j] of [['Claude', 'build'], ['Claude', 'pr'], ['ChatGPT', 'social'], ['Meta AI', 'draft'], ['Meta AI', 'audit'], ['Meta AI', 'docs']])
    assert.equal((await R(a, j)).verdict, 'PASS', a + ' ' + j);
});

test('08 Tool Blocker: non-Brain callers BLOCKED, Brain in Env One HOLD; Tools dark until the spec needs them, never connected', async () => {
  for (const caller of ['Claude', 'ChatGPT', 'Gemini', 'Meta AI', undefined]) {
    const r = await page.evaluate(([c]) => StrataEnvOne.callTool('github', c), [caller]);
    assert.equal(r.verdict, 'BLOCKED'); assert.match(r.reason, /No tool call outside Brain/);
  }
  const b = await page.evaluate(() => StrataEnvOne.callTool('github', 'Brain'));
  assert.equal(b.verdict, 'HOLD');
  const checks = await page.$$eval('#gateList .gate', els => els.map(e => [e.dataset.check, e.querySelector('.chip').textContent]));
  assert.deepEqual(checks, [['wrapper', 'PASS'], ['acceptance', 'HOLD'], ['proof', 'HOLD'], ['tool', 'ON'], ['env', 'BLOCKED']]);
  // fresh browser storage: all dark
  await fresh();
  let lit = await page.$$eval('[data-tool]', els => els.map(e => [e.dataset.tool, e.dataset.lit]));
  assert.deepEqual(lit, [['github', 'false'], ['netlify', 'false'], ['backend', 'false']]);
  // website build: GitHub + Netlify light, backend stays dark
  await page.click('#planBtn');
  await page.fill('#wrapperId', WRAPPER);
  await page.selectOption('#buildType', 'website');
  await page.selectOption('#jobType', 'build');
  await page.selectOption('#agentSelect', 'Claude');
  await page.click('#savePlan');
  lit = await page.$$eval('[data-tool]', els => els.map(e => [e.dataset.tool, e.dataset.lit]));
  assert.deepEqual(lit, [['github', 'true'], ['netlify', 'true'], ['backend', 'false']]);
  // a social job needs no tools
  const none = await page.evaluate(() => StrataEnvOne.toolsNeeded({ job: 'social', buildType: 'website', spec: 'Campaign posts' }));
  assert.deepEqual(none, { github: false, netlify: false, backend: false });
  const txt = await page.textContent('#tools');
  assert.doesNotMatch(txt.replace(/not connected/gi, ''), /connected/i, 'no tool claims to be connected');
});

test('09 LOCKED Project Ideas under Features: read-only; Make a Copy makes a NEW draft in the picked folder, "Copied from" shown, original unchanged; draft exports as a file', async () => {
  await fresh();
  // placed in the left panel directly under Features
  const order = await page.$$eval('#left > .sec', els => els.map(e => e.id || e.querySelector('.label').textContent));
  assert.equal(order[order.indexOf('Features') + 1], 'locked');
  assert.match(await page.textContent('#lockedList'), /No LOCKED ideas yet/);
  // Keeper locks two ideas: one with a source Wrapper ID, one without (blank, never invented)
  await page.fill('#lockTitle', 'Strata OS planner');
  await page.fill('#lockDirection', 'Plan the build scope before any portal is generated.');
  await page.fill('#lockWrapper', WRAPPER);
  await page.click('#lockAdd');
  await page.fill('#lockTitle', 'Outreach calendar idea');
  await page.fill('#lockDirection', 'Show social tasks as visibility only.');
  await page.click('#lockAdd');
  assert.equal(await page.textContent('[data-locked="1"] [data-locked-wrapper]'), WRAPPER);
  assert.equal(await page.textContent('[data-locked="2"] [data-locked-wrapper]'), '');
  assert.equal(await page.locator('#lockedList input, #lockedList textarea, #lockedList [contenteditable]').count(), 0, 'no edit-in-place');
  const before = JSON.stringify((await page.evaluate(() => StrataEnvOne.state())).locked);
  // Make a Copy into a project folder the Keeper picks
  await page.fill('#newFolder', 'Strata OS');
  await page.click('#addFolder');
  await page.selectOption('[data-copy-folder="1"]', 'Strata OS');
  await page.click('[data-copy="1"]');
  await page.click('[data-copy="2"]'); // default folder: Unfiled
  const st = await page.evaluate(() => StrataEnvOne.state());
  assert.equal(st.plans.length, 2);
  const [c1, c2] = st.plans;
  assert.equal(c1.folder, 'Strata OS'); assert.equal(c2.folder, 'Unfiled');
  assert.equal(c1.wrapperId, '', 'copy gets no Wrapper ID'); assert.equal(c2.wrapperId, '');
  assert.deepEqual(c1.copiedFrom, { lockedSeq: 1, title: 'Strata OS planner', sourceWrapperId: WRAPPER });
  assert.deepEqual(c2.copiedFrom, { lockedSeq: 2, title: 'Outreach calendar idea', sourceWrapperId: '' });
  assert.match(await page.textContent('[data-plan="1"] [data-copied-from]'), /Copied from: Strata OS planner · Source Wrapper ID: Strata Gate - 01/);
  assert.equal(await page.textContent('[data-plan="2"] [data-copied-wrapper]'), '');
  assert.equal(await page.textContent('[data-folder-group="Strata OS"] b'), 'Strata OS');
  // original LOCKED ideas unchanged, and still unchanged after a reload
  assert.equal(JSON.stringify(st.locked), before);
  assert.equal(await page.evaluate(() => { const i = StrataEnvOne.state().locked[0]; return i.title + '|' + i.sourceWrapperId; }), 'Strata OS planner|' + WRAPPER);
  await page.reload();
  assert.equal(JSON.stringify((await page.evaluate(() => StrataEnvOne.state())).locked), before);
  assert.equal(await page.textContent('[data-locked="1"] [data-locked-title]'), 'Strata OS planner');
  // draft exports as a real file
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-export="1"]')]);
  assert.equal(dl.suggestedFilename(), 'env-one-draft-1.json');
  const file = join(SHOTS, 'export-draft-sample.json');
  await dl.saveAs(file);
  const data = JSON.parse(readFileSync(file, 'utf8'));
  assert.equal(data.kind, 'draft'); assert.equal(data.env, 'ONE');
  assert.equal(data.plan.wrapperId, ''); assert.equal(data.plan.copiedFrom.title, 'Strata OS planner');
  assert.equal(data.locked_source.sourceWrapperId, WRAPPER);
  const [dl2] = await Promise.all([page.waitForEvent('download'), page.click('#exportAll')]);
  assert.equal(dl2.suggestedFilename(), 'env-one-export.json');
  await page.screenshot({ path: join(SHOTS, '09-locked-copy.png'), fullPage: true });
});

test('10 nothing invented; out-of-scope items stay HOLD (calendar, outreach, Env Two, Receipt ID, Jira, PocketBase)', async () => {
  // calendar: every tab empty, HOLD, no links anywhere in the page
  for (const tab of ['upcoming', 'done', 'next']) {
    await page.click(`[data-cal="${tab}"]`);
    assert.match(await page.textContent('#calList'), /not connected\s*·\s*HOLD/);
  }
  assert.equal(await page.locator('a[href]').count(), 0, 'no links, no meeting links');
  assert.match(await page.textContent('#outreach'), /HOLD/);
  assert.match(await page.textContent('#outreach'), /No social tasks or projects connected/);
  const body = await page.textContent('body');
  assert.doesNotMatch(body, /BMAD/i);
  assert.doesNotMatch(SRC, /BMAD|pocketbase|jira\.|atlassian|receiptId\s*=|https?:\/\//i);
  assert.match(body, /Receipt ID\s*HOLD/);
  assert.match(body, /Jira\s*HOLD/);
  assert.match(body, /Brain calling, not tool calling\./);
  assert.match(body, /Don't Chat\. Don't Call\. Check The Nodes\./);
  assert.deepEqual(errors, [], 'no console errors across the run');
  await page.screenshot({ path: join(SHOTS, '10-final.png'), fullPage: true });
});
