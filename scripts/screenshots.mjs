// Captures the 9 deliverable screenshots: each direction during THINKING, at the ACCEPTANCE
// handoff and at RELEASED. Output: docs/screenshots/d{1,2,3}-{thinking,handoff,released}.png
// Run with: npm run screenshots
import { mkdirSync } from "node:fs";
import { loadPlaywright, openAt, startServer } from "./browser.mjs";

const STATES = [
  { name: "thinking", at: "e010", note: "THINKING: options presented, only the Governing brain active" },
  { name: "handoff", at: "e018", note: "ACCEPTED: handoff into the Control Room, Builder wakes, Stage A lights" },
  { name: "released", at: "e059", note: "RELEASED: stage B release" },
];

const { chromium } = loadPlaywright();
const { server, url } = await startServer();
mkdirSync("docs/screenshots", { recursive: true });
const browser = await chromium.launch();
const files = [];
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  for (const dir of [1, 2, 3]) {
    for (const s of STATES) {
      await openAt(page, url, dir, s.at);
      const file = `docs/screenshots/d${dir}-${s.name}.png`;
      await page.screenshot({ path: file, fullPage: true });
      files.push(file);
      console.log(`${file}  (${s.note})`);
    }
  }
} finally {
  await browser.close();
  await server.close();
}
console.log(`${files.length} screenshots written`);
