// Automated UI checks (extra evidence; the separate verifier runs its own checks):
//  - direction roles: Mission Board default, intro once / skip / replay / 60 s cap / storage fallback /
//    reduced motion, Builder view hidden by default with its banner
//  - one small "Mock Replay" label, on the demo scenario only; no dashed mock boxes
//  - Gate bar between Layer 1 and Layer 2, full definition, per-category status, HOLD
//  - "Record unreadable": only "Memory fails.", mode stays THINKING, HOLD, nothing crosses
//  - no horizontal page scroll at 1440, 1024 and 768 px
//  - WCAG AA color contrast (axe-core color-contrast rule + token check)
//  - keyboard shortcuts, detail drawer, talk-track sync and copy, reduced motion
// Run with: npm run check:ui   (exits non-zero on failure)
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { loadPlaywright, openAt, startServer } from "./browser.mjs";

const require = createRequire(import.meta.url);
const axeSource = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const { chromium } = loadPlaywright();
const { server, url } = await startServer();
const browser = await chromium.launch();
const failures = [];
const log = (ok, msg) => {
  console.log(`  [${ok ? "ok  " : "FAIL"}] ${msg}`);
  if (!ok) failures.push(msg);
};
const VIEWS = [
  { view: "portal", dir: 2, name: "Mission Board (portal)" },
  { view: "builder", dir: 1, name: "Dev Console (builder view)" },
  { view: "storybook", dir: 3, name: "Storybook (intro frame)" },
];
const dirOf = (page) => page.getAttribute(".app", "data-direction");
// The CV is a private file for email only: no public page or Control Room may mention, link or show it.
// No phone number or email address either; the owner's name appears only in the website Bio.
// Employer and job details stay in the private CV only (Ron, Dec 1). Checked on visible text and page source.
const employerLeaks = async (page) => {
  const src = await page.evaluate(() => document.body.innerText + "\n" + document.documentElement.outerHTML);
  const bad = [/victory\s*rock/i, /my\s*joy\s*ai/i, /real estate/i, /launched in june/i, /core engineers?/i, /ceo and owner/i, /cto in america/i, /lead engineer/i, /senior software engineer/i, /\b3 years\b/i, /gohighlevel/i];
  return bad.filter((r) => r.test(src)).map((r) => r.source);
};
const privacyLeaks = async (page) => {
  const text = await page.evaluate(() => document.body.innerText);
  const hrefs = await page.$$eval("a[href]", (as) => as.map((a) => a.getAttribute("href")));
  const leaks = [];
  if (/\bC\.?V\b|curriculum vitae|\br[eé]sum[eé]\b/i.test(text)) leaks.push("CV text");
  if (hrefs.some((h) => /cv|resume|\.pdf$|\.docx?$/i.test(h))) leaks.push("CV link");
  if (/mailto:|tel:/i.test(hrefs.join(" ")) || /[\w.+-]+@[\w-]+\.[\w.]+/.test(text)) leaks.push("email");
  if (/(\+63|\b09\d{2})[\s-]?\d{3}[\s-]?\d{4}/.test(text)) leaks.push("phone");
  if (/website realignment/i.test(text)) leaks.push('"website realignment"');
  return leaks;
};
const pos = (page) => page.textContent(".timeline-pos");

try {
  // ---------------------------------------------------------------- control room (public dashboard at /)
  console.log("Control Room at /");
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(url);
    await page.waitForSelector(".cr");
    const t = await page.textContent("body");
    log(t.includes("STRATA BRAIN") && t.includes("CONTROL ROOM") && t.includes("CONTROL / LIVE STATE") && t.includes("One Query, One Acceptance, One Full Run, One Finished Product, Tested."), "title and motto");
    log(["I AM STRATA", "LIVE DEV / TEST", "PRODUCTION EMPTY", "CONTROL MODE · EVIDENCE FIRST"].every((x) => t.includes(x)), "top bar");
    log((await page.$$(".cr-scard")).length === 3 && t.includes("HOLD — GOOGLE AGENTS ONLY"), "3 status cards");
    log((await page.$$(".cr-folder")).length === 5, "5 folder cards");
    log((await page.textContent(".cr-count")).replace(/\s+/g, " ").trim() === "7 /8 gates" && t.includes("GATE 08 · HOLD"), "run completion 7/8, Gate 08 HOLD");
    log((await page.$$(".cr-gates li.empty")).length === 1, "Gate 08 is the one empty gate");
    log(!/bmad/i.test(t), 'no "BMAD" word');
    log((await page.$(".app")) === null, "portal not rendered at /");
    const crLeaks = await privacyLeaks(page);
    log(crLeaks.length === 0, `no CV, phone or email on the Control Room${crLeaks.length ? " (" + crLeaks.join(", ") + ")" : ""}`);
    log(!/ron sumay/i.test(t), "owner name not on the Control Room (Bio only)");
    const crEmp = await employerLeaks(page);
    log(crEmp.length === 0, `no Victory Rock Capital, no MyJoyAI, no job details on the Control Room${crEmp.length ? " (" + crEmp.join(", ") + ")" : ""}`);
    log((await page.$$("img:not(.brand-logo)")).length === 0, "no photo on the Control Room");
    log(await page.$eval(".cr-id img.brand-logo", (i) => i.complete && i.naturalWidth > 0 && i.getAttribute("src") === "/brand/strata-mark-dark.svg"), "I Am Strata logo mark in the top bar, and it loads");
    await ctx.close();
  }

  // ---------------------------------------------------------------- public website (preview at /website/)
  console.log("Website Aligned at /website/");
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(new URL("website/", url).href);
    await page.waitForSelector(".ws");
    const t = await page.textContent("body");
    log((await page.$$(".ws-folder")).length === 5 && (await page.$$(".pf-test")).length === 2, "5 folders and Folder 2 Proof with 2 tests");
    const folder3 = await page.textContent('.ws-folder[data-folder="3"] h3');
    const folder4 = await page.textContent('.ws-folder[data-folder="4"] h3');
    log(folder3 === "Acceptance" && folder4 === "Evidence", "Folder 3 = Acceptance, Folder 4 = Evidence");
    const bio = (await page.textContent("#bio")).replace(/\s+/g, " ");
    log(bio.includes("Ron Sumay") && bio.includes("Founder, I Am Strata") && bio.includes("Davao City, Philippines"), "Bio: Ron Sumay, Founder, I Am Strata, Davao City, Philippines");
    const outsideBio = await page.evaluate(() => { const c = document.body.cloneNode(true); c.querySelector("#bio")?.remove(); return c.innerText; });
    log(!/ron sumay/i.test(outsideBio), "name only in Bio");
    const photo = await page.evaluate(() => {
      const imgs = [...document.querySelectorAll("img:not(.brand-logo)")];
      const bioImg = document.querySelector("#bio img.ws-bio-photo");
      return { total: imgs.length, inBio: !!bioImg, loaded: !!bioImg && bioImg.complete && bioImg.naturalWidth > 0, alt: bioImg?.alt };
    });
    log(photo.inBio && photo.loaded && photo.total === 1 && photo.alt === "Ron Sumay", "headshot shown in Bio only, and it loads");
    const logos = await page.evaluate(() => [...document.querySelectorAll("img.brand-logo")].map((i) => ({ src: i.getAttribute("src"), ok: i.complete && i.naturalWidth > 0 })));
    log(logos.length === 2 && logos.every((l) => l.ok) && logos.some((l) => l.src === "/brand/i-am-strata-stacked-dark.svg"), "I Am Strata stacked logo (dark) in the hero and mark in the header, both load");
    const icons = await page.$$eval("link[rel~=icon]", (ls) => ls.map((l) => l.getAttribute("href")));
    log(icons.includes("/favicon.ico") && icons.includes("/brand/favicon.svg"), "favicon set");
    const wib = await page.evaluate(() => {
      const bio = document.querySelector("#bio").cloneNode(true); bio.querySelector(".ws-head")?.remove(); // section number "06 /" is not content
      return { h: document.querySelector("#bio-h")?.textContent, text: bio.innerText.replace(/\s+/g, " "), digits: bio.innerText.match(/\d+/g) || [] };
    });
    const ronWords = ["I build AI-enabled systems that work by themselves, with One Query, One Acceptance principle.", "One Query. One Acceptance. One Full Run. One Finished Product, Tested.", "You ask once. You approve once. I build once, fully, tested. No fragments. No guessing.", "Websites that show work.", "Portals where people log in.", "Outreach that reaches people automatically.", "Command centers — one screen where owner sees everything.", "Follow-up and sales that happen by themselves.", "All automated. All AI-enabled.", "AI helps draft, sort, and check. A human still approves. Nothing posts, sends, or builds without acceptance.", "Pause, Read, Restate, Hold until Acceptance Made.", "Agent does work. Person holds acceptance. Gate decides if job is done.", "Run it again, get same proof.", "Evidence exists now, with source and link, or it says Memory fails and holds."];
    const missing = ronWords.filter((w) => !wib.text.includes(w));
    log(wib.h === "What I Build" && missing.length === 0, `"What I Build" section in Ron's exact words${missing.length ? " (missing: " + missing.join(" | ") + ")" : ""}`);
    log(wib.digits.length === 0, `no numbers in What I Build${wib.digits.length ? " [" + wib.digits.join(",") + "]" : ""}`);
    log(!/\$|salary|revenue|\busers\b|certif|20\d\d/i.test(wib.text), "no dates, salary, revenue, user numbers or certificates in What I Build");
    const wsEmp = await employerLeaks(page);
    log(wsEmp.length === 0, `no Victory Rock Capital, no MyJoyAI, no job details on the website${wsEmp.length ? " (" + wsEmp.join(", ") + ")" : ""}`);
    const wsLeaks = await privacyLeaks(page);
    log(wsLeaks.length === 0, `no CV, phone or email on the website${wsLeaks.length ? " (" + wsLeaks.join(", ") + ")" : ""}`);
    log(!/bmad/i.test(t), 'no "BMAD" word');
    await ctx.close();
  }

  // ---------------------------------------------------------------- roles
  console.log("Direction roles");
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await page.goto(url + "?portal");
    await page.waitForSelector(".intro-banner");
    log((await dirOf(page)) === "3", "first load: intro (Storybook) plays");
    log((await page.textContent(".intro-banner")).includes("Intro — not proof."), 'intro carries "Intro — not proof."');
    await page.waitForTimeout(1500);
    log((await page.textContent(".play-btn")).includes("Pause"), "intro auto-plays the main replay");
    log((await page.textContent(".speed-btn.is-on")).trim() === "2x", "intro plays at 2x");
    await page.click(".intro-skip");
    await page.waitForTimeout(300);
    log((await dirOf(page)) === "2", "Skip ends the intro and opens Mission Board");
    log((await pos(page)).startsWith("e001"), "Mission Board opens at e001");
    log((await page.textContent(".play-btn")).includes("Play"), "Mission Board opens paused");
    await page.reload();
    await page.waitForSelector(".vm-window");
    await page.waitForTimeout(500);
    log((await dirOf(page)) === "2" && (await page.$(".intro-banner")) === null, "reload: intro does not play again; Mission Board is the default");
    log((await page.$(".builder-banner")) === null, "Builder view hidden by default");
    log((await page.getAttribute(".builder-switch", "aria-checked")) === "false", 'the "Builder view" switch starts off');
    await page.click(".builder-switch");
    log((await dirOf(page)) === "1", "Builder view switch shows the Dev Console");
    log((await page.textContent(".builder-banner")).includes("Builder view — not for demo."), "Builder view banner text");
    await page.reload();
    await page.waitForSelector(".vm-window");
    log((await page.$(".builder-banner")) === null && (await dirOf(page)) === "2", "Builder view is not remembered (hidden again after reload)");
    await page.click(".intro-btn");
    await page.waitForSelector(".intro-banner");
    log((await dirOf(page)) === "3", "Intro button replays the intro");
    await page.click(".intro-skip");
    const opts = await page.$$eval(".direction-switch button, .dir-btn", (b) => b.length);
    log(opts === 0, "Storybook is not offered as a normal direction (no direction picker)");
    await ctx.close();
  }
  {
    // 60-second cap (fake clock)
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
    const page = await ctx.newPage();
    await page.clock.install();
    await page.goto(url + "?portal");
    await page.waitForSelector(".intro-banner");
    log((await dirOf(page)) === "3", "reduced motion: intro shown");
    await page.waitForTimeout(300);
    log((await page.textContent(".play-btn")).includes("Play") && (await pos(page)).startsWith("e018"), "reduced motion: static intro (one fixed frame e018, no autoplay)");
    log((await page.$$eval("animateMotion", (a) => a.length)) === 0, "reduced motion: no moving edge dots in the intro");
    await page.clock.runFor(59_000);
    log((await dirOf(page)) === "3", "static intro still showing at 59 s");
    await page.clock.runFor(2_000);
    await page.waitForTimeout(200);
    log((await dirOf(page)) === "2" && (await pos(page)).startsWith("e001"), "intro capped at 60 s: switches to Mission Board at e001");
    await ctx.close();
  }
  {
    // animated intro ends by 60 s (or earlier when the replay ends)
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    await page.clock.install();
    await page.goto(url + "?portal");
    await page.waitForSelector(".intro-banner");
    await page.clock.runFor(61_000);
    await page.waitForTimeout(200);
    log((await dirOf(page)) === "2" && (await page.textContent(".play-btn")).includes("Play"), "animated intro has ended by 61 s; Mission Board paused");
    await ctx.close();
  }
  {
    // storage unavailable: the intro shows again
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ctx.addInitScript(() => {
      Storage.prototype.getItem = () => {
        throw new Error("storage blocked");
      };
      Storage.prototype.setItem = () => {
        throw new Error("storage blocked");
      };
    });
    const page = await ctx.newPage();
    await page.goto(url + "?portal");
    await page.waitForSelector(".intro-banner");
    await page.click(".intro-skip");
    await page.reload();
    await page.waitForSelector(".vm-window");
    log((await page.$(".intro-banner")) !== null, "storage unavailable: intro shows again after reload (no crash)");
    await ctx.close();
  }

  // ---------------------------------------------------------------- labels + gate bar
  console.log('One "Mock Replay" label, on the demo scenario only');
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  for (const v of VIEWS) {
    await openAt(page, url, `${v.dir}`, "e010", v.view);
    const labels = await page.$$eval(".demo-label", (els) => els.filter((e) => e.offsetParent !== null).map((e) => e.textContent.trim()));
    log(labels.length === 1 && labels[0] === "Mock Replay", `${v.name}: exactly one visible "Mock Replay" label, by the scenario`);
    const visibleMock = await page.$$eval(".mock-badge, .mock-tag", (els) => els.filter((e) => e.offsetParent !== null).length);
    log(visibleMock === 0, `${v.name}: no dashed mock boxes`);
    log(!(await page.textContent(".gatebar")).toLowerCase().includes("mock replay"), `${v.name}: Gate bar has no per-item mock label`);
  }
  const scen = await page.$$eval(".scenario-pick option", (o) => o.map((x) => x.textContent));
  log(scen.length === 2 && scen.every((s) => s.startsWith("Demo:")), `both scenarios are named as demos: ${scen.join(" | ")}`);
  const bodyText = (await page.textContent("body")) ?? "";
  log(!/bmad/i.test(bodyText), 'no "BMAD" word on the page');
  log(bodyText.includes("One Query, One Acceptance, One Full Run, One Finished Product, Tested."), "top bar motto");
  log((await page.textContent("[data-testid=proof-devtest]")).includes("PASS") && (await page.textContent("[data-testid=proof-production]")).includes("HOLD"), "proof cards: Dev/Test PASS, Production HOLD");

  console.log("Gate bar");
  await openAt(page, url, "2", "e001", "portal");
  const order = await page.evaluate(() => {
    const g = document.querySelector(".gate");
    const b = document.querySelector(".gatebar");
    const r = document.querySelector(".vm-window");
    return !!g && !!b && !!r && g.compareDocumentPosition(b) & 4 && b.compareDocumentPosition(r) & 4 ? "ok" : "bad";
  });
  log(order === "ok", "Gate bar sits between Layer 1 and Layer 2");
  log(
    (await page.textContent(".gatebar-formula")).trim() === "Gate = Restate + Human Approved + Command Ran + Test 10/10 + Document Exists NOW + PR/Commit",
    "full Gate definition present (screen readers; the 6 items are listed below it)",
  );
  log((await page.$$(".gate-cat")).length === 6, "6 categories with per-category status");
  log((await page.textContent(".hold-badge")).includes("HOLD · No build crosses"), 'HOLD = "No build crosses" at e001');
  const sides = await page.textContent(".gatebar-sides");
  log(sides.includes("To enter Building = Restate + Human Approved") && sides.includes("To release = all 6"), "two-sided: enter Building and release");
  log((await page.textContent(".gatebar-count")).trim() === "Gate 0/6", 'clean Gate bar head: "Gate 0/6"');
  log((await page.$$eval(".gate-main > .gate-cell", (c) => c.map((x) => x.dataset.step))).join(",") === "Request,Query,Decision", "3 sections: Request / Query / Decision");
  await openAt(page, url, "2", "e048", "portal");
  const tests48 = await page.textContent(".gate-cat[data-cat='tests']");
  log(tests48.includes("18/18 builder-reported, awaiting verifier"), "Test 10/10 before the verifier: 18/18 builder-reported, awaiting verifier");
  log((await page.textContent(".gate-cat[data-cat='document']")).includes("awaiting verifier"), "Document Exists NOW not met from the builder's own event");
  await openAt(page, url, "2", "e057", "portal");
  log((await page.textContent(".gatebar-count")).trim() === "Gate 6/6", "Gate is 6/6 at the RELEASED mode_change (e057)");
  log(
    (await page.textContent(".gate-cat[data-cat='tests']")).includes("Test 10/10 (all passed): 18/18, verifier-confirmed (verifier-1)."),
    "Test 10/10 text after the verifier",
  );

  console.log('"Record unreadable"');
  for (const v of VIEWS) {
    for (const at of ["e001", "e002", "e003", "e004"]) {
      await page.goto(`${url}?view=${v.view}&scenario=record-unreadable&at=${at}`);
      await page.waitForFunction((id) => document.querySelector(".timeline-pos")?.textContent?.startsWith(id), at);
      await page.waitForTimeout(250);
      const mode = (await page.textContent(".mode-badge-value")).trim();
      const hold = await page.$(".hold-badge");
      const crossing = await page.textContent(".gate-crossing");
      if (mode !== "THINKING" || !hold || !crossing.includes("Nothing is crossing")) log(false, `${v.name} ${at}: mode ${mode}, hold ${!!hold}, ${crossing}`);
    }
    const out = await page.$$eval(".brain-output-text", (q) => q.map((x) => x.textContent));
    log(out.length === 1 && out[0] === "Memory fails.", `${v.name}: Thinking panel brain output is only "Memory fails."`);
    const roomSay = v.dir === 2 ? await page.$$eval(".flow-say", (t) => t.map((x) => x.textContent)) : await page.$$eval(".node-say", (t) => t.map((x) => x.textContent));
    log(roomSay.length === 1 && roomSay[0].includes("Memory fails."), `${v.name}: Control Room shows "Memory fails." (${roomSay.join(" | ")})`);
    const crossDots = await page.$$eval(".gate-cross-dot, .graph .crossing-thinking, .graph .crossing-build, .graph .crossing-release", (x) => x.length);
    log(crossDots === 0, `${v.name}: nothing crosses the Gate (mode THINKING and HOLD at e001-e004)`);
  }

  // ---------------------------------------------------------------- layout
  console.log("Layout: no horizontal page scroll");
  for (const width of [1440, 1024, 768]) {
    const p = await browser.newPage({ viewport: { width, height: 900 } });
    for (const v of VIEWS) {
      let bad = 0;
      for (const at of ["e010", "e018", "e036", "e059"]) {
        await openAt(p, url, `${v.dir}`, at, v.view);
        const [sw, iw] = await p.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
        if (sw > iw) {
          bad++;
          log(false, `${v.name} @${width}px ${at}: scrollWidth ${sw} > ${iw}`);
        }
      }
      if (!bad) log(true, `${v.name} @${width}px: no horizontal scroll at e010/e018/e036/e059`);
    }
    await p.close();
  }

  // ---------------------------------------------------------------- contrast
  console.log("Contrast: axe-core color-contrast (WCAG 2 AA)");
  const targets = [
    ...VIEWS.flatMap((v) => ["e010", "e018", "e048", "e059"].map((at) => ({ ...v, at, scenario: "main" }))),
    { ...VIEWS[0], at: "e004", scenario: "record-unreadable" },
  ];
  for (const t of targets) {
    await page.goto(`${url}?view=${t.view}&scenario=${t.scenario}&at=${t.at}`);
    await page.waitForFunction((id) => document.querySelector(".timeline-pos")?.textContent?.startsWith(id), t.at);
    await page.waitForTimeout(1300);
    // While measuring only: un-stick the header (it overlaps content and blocks axe from reading
    // backgrounds) and drop Direction 1's 2.5%-white grid lines (axe cannot read gradients).
    await page.addStyleTag({ content: ".top-sticky{position:static!important}.dir-1{background-image:none!important}" });
    await page.addScriptTag({ content: axeSource });
    const run = (selector) =>
      page.evaluate(async (sel) => {
        // eslint-disable-next-line no-undef
        const r = await axe.run(sel ? { include: [[sel]] } : document, { runOnly: { type: "rule", values: ["color-contrast"] } });
        return {
          violations: r.violations.flatMap((v) => v.nodes.map((n) => `${n.target.join(" ")} :: ${n.any[0]?.message ?? ""}`)),
          incomplete: r.incomplete.reduce((a, v) => a + v.nodes.length, 0),
          passes: r.passes.reduce((a, v) => a + v.nodes.length, 0),
        };
      }, selector);
    const pageRes = await run(null);
    await page.click(".node-card[data-node='brain-governing']");
    await page.waitForSelector(".drawer");
    const drawerRes = await run(".drawer");
    for (const [what, res] of [["page", pageRes], ["detail drawer", drawerRes]]) {
      log(res.violations.length === 0, `${t.name} ${t.scenario} ${t.at} ${what}: ${res.passes} text nodes pass, ${res.violations.length} violations, ${res.incomplete} need manual review`);
      for (const v of res.violations.slice(0, 12)) console.log("         - " + v);
    }
  }

  console.log("Contrast: every text color token on every surface token (covers text axe could not measure)");
  for (const v of VIEWS) {
    await openAt(page, url, `${v.dir}`, "e001", v.view);
    const rows = await page.evaluate(() => {
      const cs = getComputedStyle(document.querySelector(".app"));
      const get = (n) => cs.getPropertyValue(n).trim();
      const rgb = (hex) => {
        const h = hex.replace("#", "");
        return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
      };
      const lum = ([r, g, b]) => {
        const f = (c) => {
          c /= 255;
          return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        };
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
      };
      const mix = (a, b, p) => a.map((x, i) => Math.round(x * p + b[i] * (1 - p)));
      const ratio = (a, b) => {
        const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
        return (x + 0.05) / (y + 0.05);
      };
      const fg = ["--text", "--muted", "--ok", "--fail", "--wait", "--run", "--m-thinking", "--m-accepted", "--m-released"];
      const surfaces = { bg: rgb(get("--bg")), panel: rgb(get("--panel")), "panel-2": rgb(get("--panel-2")) };
      return fg.map((f) => {
        const c = rgb(get(f));
        let worst = Infinity;
        let where = "";
        for (const [name, sv] of Object.entries(surfaces))
          for (const tint of [0, 0.12, 0.16]) {
            const surf = tint ? mix(c, sv, tint) : sv;
            const r = ratio(c, surf);
            if (r < worst) {
              worst = r;
              where = `${name}${tint ? ` + ${tint * 100}% tint` : ""}`;
            }
          }
        return { token: f, value: get(f), worst: Math.round(worst * 100) / 100, where };
      });
    });
    for (const r of rows) log(r.worst >= 4.5, `${v.name} ${r.token} ${r.value}: worst ${r.worst}:1 on ${r.where}`);
  }

  // ---------------------------------------------------------------- interaction
  console.log("Interaction (Mission Board)");
  await openAt(page, url, "2", "e005", "portal");
  await page.keyboard.press("ArrowRight");
  log((await pos(page)).startsWith("e006"), "→ steps forward");
  await page.keyboard.press("ArrowLeft");
  log((await pos(page)).startsWith("e005"), "← steps back");
  await page.locator("body").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press(" ");
  log((await page.textContent(".play-btn")).includes("Pause"), "space starts playback");
  await page.keyboard.press(" ");
  log((await page.textContent(".play-btn")).includes("Play"), "space pauses playback");
  await page.click(".talk-line >> nth=20");
  log((await pos(page)).startsWith("e021"), "clicking a talk-track card jumps the replay");
  log((await page.getAttribute(".talk-line >> nth=20", "aria-current")) === "true", "current talk-track card is highlighted");
  log((await page.$$(".gate-step")).length === 6, "Mission Board talk-track cards grouped as 6 Gate steps");
  await page.click(".node-card[data-node='conn-database']");
  const drawer = await page.textContent(".drawer");
  log(drawer.includes("vault credential") && drawer.includes("Database"), "node opens the detail drawer (connector shows vault chip only)");
  await page.keyboard.press("Escape");
  log((await page.$(".drawer")) === null, "Escape closes the drawer");

  const cctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
  const cp = await cctx.newPage();
  await openAt(cp, url, "2", "e001", "portal");
  await cp.click("text=Copy as text");
  await cp.waitForTimeout(300);
  const text = await cp.evaluate(() => navigator.clipboard.readText());
  const lines = text.split("\n").filter((l) => /^\s+\[\d\d:\d\d\]/.test(l)).length;
  log(lines === 63 && text.startsWith("Talk track (mock replay"), `copy talk track: ${lines} narration lines copied as plain text, labelled mock replay`);
  await cctx.close();

  console.log("Reduced motion");
  const rctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  const rp = await rctx.newPage();
  await openAt(rp, url, "1", "e018", "builder");
  const rm = await rp.evaluate(() => ({
    badge: getComputedStyle(document.querySelector(".mode-badge")).animationDuration,
    beam: document.querySelector(".handoff-beam") ? getComputedStyle(document.querySelector(".handoff-beam")).display : "none",
    motionDots: document.querySelectorAll("animateMotion").length,
  }));
  log(parseFloat(rm.badge) < 0.01, `mode badge animation-duration under reduced motion: ${rm.badge}`);
  log(rm.beam === "none", `handoff beam hidden under reduced motion (${rm.beam})`);
  log(rm.motionDots === 0, `no moving edge dots under reduced motion (${rm.motionDots})`);
  await rctx.close();
} finally {
  await browser.close();
  await server.close();
}
console.log(failures.length ? `\n${failures.length} check(s) failed` : "\nAll UI checks passed");
process.exit(failures.length ? 1 : 0);
