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

test('04 Plan with empty Wrapper ID = HOLD (No Wrapper, No Output), nothing saved', async () => {
  await page.click('#savePlan');
  assert.match(await page.textContent('#planOut'), /HOLD\s*Not saved\. No Wrapper, No Output/);
  assert.equal((await page.evaluate(() => StrataEnvOne.state())).plans.length, 0);
  // whitespace is not a Wrapper ID either
  await page.fill('#wrapperId', '   ');
  await page.click('#savePlan');
  assert.equal((await page.evaluate(() => StrataEnvOne.state())).plans.length, 0);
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

test('08 Tool Blocker: any caller outside Brain is BLOCKED; Brain in Env One is HOLD, nothing runs', async () => {
  for (const caller of ['Claude', 'ChatGPT', 'Gemini', 'Meta AI', undefined]) {
    const r = await page.evaluate(([c]) => StrataEnvOne.callTool('github', c), [caller]);
    assert.equal(r.verdict, 'BLOCKED'); assert.match(r.reason, /No tool call outside Brain/);
  }
  const b = await page.evaluate(() => StrataEnvOne.callTool('github', 'Brain'));
  assert.equal(b.verdict, 'HOLD');
  const checks = await page.$$eval('#gateList .gate', els => els.map(e => [e.dataset.check, e.querySelector('.chip').textContent]));
  assert.deepEqual(checks, [['wrapper', 'PASS'], ['acceptance', 'HOLD'], ['proof', 'HOLD'], ['tool', 'ON'], ['env', 'BLOCKED']]);
});

test('09 Tools are dark until the spec needs them; never shown as connected', async () => {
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
