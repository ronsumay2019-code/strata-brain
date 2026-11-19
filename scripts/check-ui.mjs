// Automated UI checks across all three directions:
//  - no horizontal page scroll at 1440, 1024 and 768 px
//  - WCAG AA color contrast (axe-core color-contrast rule) at key states
//  - prefers-reduced-motion disables animation
//  - keyboard shortcuts, detail drawer, talk-track sync and copy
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

try {
  console.log("Layout: no horizontal page scroll");
  for (const width of [1440, 1024, 768]) {
    const page = await browser.newPage({ viewport: { width, height: 900 } });
    for (const dir of [1, 2, 3]) {
      for (const at of ["e010", "e018", "e036", "e059"]) {
        await openAt(page, url, dir, at);
        const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
        if (sw > iw) log(false, `dir ${dir} @${width}px ${at}: scrollWidth ${sw} > ${iw}`);
      }
      log(true, `dir ${dir} @${width}px: no horizontal scroll at e010/e018/e036/e059`);
    }
    await page.close();
  }

  console.log("Contrast: axe-core color-contrast (WCAG 2 AA)");
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  for (const dir of [1, 2, 3]) {
    for (const at of ["e010", "e018", "e036", "e059"]) {
      await openAt(page, url, dir, at);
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
      await page.click(".node-card[data-node='brain-builder']");
      await page.waitForSelector(".drawer");
      const drawerRes = await run(".drawer");
      for (const [what, res] of [["page", pageRes], ["detail drawer", drawerRes]]) {
        log(res.violations.length === 0, `dir ${dir} ${at} ${what}: ${res.passes} text nodes pass, ${res.violations.length} violations, ${res.incomplete} need manual review`);
        for (const v of res.violations.slice(0, 12)) console.log("         - " + v);
      }
      await page.keyboard.press("Escape");
    }
  }

  console.log("Contrast: every text color token on every surface token (covers text axe could not measure)");
  for (const dir of [1, 2, 3]) {
    await openAt(page, url, dir, "e001");
    const rows = await page.evaluate(() => {
      const el = document.querySelector(".app");
      const cs = getComputedStyle(el);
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
      const mix = (a, b, p) => a.map((v, i) => Math.round(v * p + b[i] * (1 - p)));
      const ratio = (a, b) => {
        const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
        return (x + 0.05) / (y + 0.05);
      };
      const fg = ["--text", "--muted", "--ok", "--fail", "--wait", "--run", "--m-thinking", "--m-accepted", "--m-released"];
      const surfaces = { bg: rgb(get("--bg")), panel: rgb(get("--panel")), "panel-2": rgb(get("--panel-2")) };
      const out = [];
      for (const f of fg) {
        const c = rgb(get(f));
        let worst = Infinity;
        let where = "";
        for (const [name, sv] of Object.entries(surfaces)) {
          for (const tint of [0, 0.12, 0.16]) {
            // chips/highlights tint a surface with the same accent (color-mix up to 16%)
            const surf = tint ? mix(c, sv, tint) : sv;
            const r = ratio(c, surf);
            if (r < worst) {
              worst = r;
              where = `${name}${tint ? ` + ${tint * 100}% tint` : ""}`;
            }
          }
        }
        out.push({ token: f, value: get(f), worst: Math.round(worst * 100) / 100, where });
      }
      return out;
    });
    for (const r of rows) log(r.worst >= 4.5, `dir ${dir} ${r.token} ${r.value}: worst ${r.worst}:1 on ${r.where}`);
  }

  console.log("Interaction (dir 1)");
  await openAt(page, url, 1, "e005");
  await page.keyboard.press("ArrowRight");
  log((await page.textContent(".timeline-pos")).startsWith("e006"), "→ steps forward");
  await page.keyboard.press("ArrowLeft");
  log((await page.textContent(".timeline-pos")).startsWith("e005"), "← steps back");
  await page.locator("body").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press(" ");
  log((await page.textContent(".play-btn")).includes("Pause"), "space starts playback");
  await page.keyboard.press(" ");
  log((await page.textContent(".play-btn")).includes("Play"), "space pauses playback");
  await page.click(".talk-line >> nth=20");
  log((await page.textContent(".timeline-pos")).startsWith("e021"), "clicking a talk-track line jumps the replay");
  log((await page.getAttribute(".talk-line >> nth=20", "aria-current")) === "true", "current talk-track line is highlighted");
  await page.click(".node-card[data-node='conn-database']");
  const drawer = await page.textContent(".drawer");
  log(drawer.includes("vault credential") && drawer.includes("Database"), "node opens the detail drawer (connector shows vault chip only)");
  await page.keyboard.press("Escape");
  log((await page.$(".drawer")) === null, "Escape closes the drawer");

  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, permissions: ["clipboard-read", "clipboard-write"] });
  const cp = await ctx.newPage();
  await openAt(cp, url, 1, "e001");
  await cp.click("text=Copy as text");
  await cp.waitForTimeout(300);
  const text = await cp.evaluate(() => navigator.clipboard.readText());
  const lines = text.split("\n").filter((l) => /^\s+\[\d\d:\d\d\]/.test(l)).length;
  log(lines === 60, `copy talk track: ${lines} narration lines copied as plain text`);
  await ctx.close();

  console.log("Reduced motion");
  const rctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  const rp = await rctx.newPage();
  await openAt(rp, url, 1, "e018");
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
