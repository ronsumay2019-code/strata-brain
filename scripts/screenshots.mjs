// Captures the 11 deliverable screenshots (all of a MOCK REPLAY, not a real run):
//   docs/screenshots/d{1,2,3}-{thinking,handoff,released}.png
//     d1 = Dev Console (builder view, not for demo), d2 = Mission Board (main portal),
//     d3 = Storybook (intro frame, not proof)
//   docs/screenshots/gate-bar.png           the Gate bar between Layer 1 and Layer 2
//   docs/screenshots/record-unreadable.png  the "Record unreadable" scenario
// Run with: npm run screenshots
import { mkdirSync } from "node:fs";
import { loadPlaywright, openAt, startServer } from "./browser.mjs";

const STATES = [
  { name: "thinking", at: "e010", note: "THINKING: options presented, only the Governing brain active, HOLD" },
  { name: "handoff", at: "e018", note: "ACCEPTED: handoff through the Gate bar, Builder wakes, Stage A lights" },
  { name: "released", at: "e059", note: "RELEASED: Gate 6/6, stage B release" },
];
const VIEW = { 1: "builder", 2: "portal", 3: "storybook" };

const { chromium } = loadPlaywright();
const { server, url } = await startServer();
mkdirSync("docs/screenshots", { recursive: true });
const browser = await chromium.launch();
const files = [];
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  for (const dir of [1, 2, 3]) {
    for (const s of STATES) {
      await openAt(page, url, dir, s.at, VIEW[dir]);
      const file = `docs/screenshots/d${dir}-${s.name}.png`;
      await page.screenshot({ path: file, fullPage: true });
      files.push(file);
      console.log(`${file}  (mock replay, ${VIEW[dir]} view; ${s.note})`);
    }
  }
  // Gate bar: Mission Board at e048 (4/6: Test 10/10 and Document Exists NOW awaiting verifier).
  await openAt(page, url, 2, "e048", "portal");
  const box = await page.locator(".gatebar").boundingBox();
  const gateFile = "docs/screenshots/gate-bar.png";
  await page.screenshot({ path: gateFile, clip: { x: 0, y: 0, width: 1440, height: Math.ceil(box.y + box.height + 140) } });
  files.push(gateFile);
  console.log(`${gateFile}  (mock replay, Mission Board e048: Layer 1, the Gate bar at 4/6, top of Layer 2)`);
  // Record unreadable: Mission Board at its last event.
  await openAt(page, url, 2, "e004", "portal", "record-unreadable");
  const unrFile = "docs/screenshots/record-unreadable.png";
  await page.screenshot({ path: unrFile, fullPage: true });
  files.push(unrFile);
  console.log(`${unrFile}  (mock replay, "Record unreadable" e004: only "Memory fails.", THINKING, HOLD)`);
} finally {
  await browser.close();
  await server.close();
}
console.log(`${files.length} screenshots written`);
