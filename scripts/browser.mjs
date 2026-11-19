// Helpers for the screenshot and UI-check scripts: an in-process Vite server and Playwright.
// Playwright is not a project dependency; these scripts use a Playwright install already on the
// machine (resolved through NODE_PATH), or one you add yourself with `npm i -D playwright`.
import { createRequire } from "node:module";
import { createServer } from "vite";

const require = createRequire(import.meta.url);

export function loadPlaywright() {
  try {
    return require("playwright");
  } catch {
    console.error("Playwright not found. Install it (npm i -D playwright && npx playwright install chromium) or set NODE_PATH.");
    process.exit(2);
  }
}

export async function startServer() {
  const server = await createServer({ server: { port: 5199, strictPort: false }, logLevel: "error" });
  await server.listen();
  const url = server.resolvedUrls?.local?.[0] ?? "http://localhost:5199/";
  return { server, url };
}

/**
 * Opens the app at an event. `view` is "portal" (Mission Board), "builder" (Dev Console) or
 * "storybook" (static intro frame). `dir` is kept for readability of call sites only.
 * An explicit view in the URL skips the first-load intro.
 */
export async function openAt(page, base, dir, at, view = { 1: "builder", 2: "portal", 3: "storybook" }[dir] ?? "portal", scenario = "main") {
  await page.goto(`${base}?view=${view}&scenario=${scenario}&at=${at}`);
  await page.waitForSelector(".vm-window");
  await page.waitForFunction((id) => document.querySelector(".timeline-pos")?.textContent?.startsWith(id), at);
  await page.waitForTimeout(1400); // let entry animations settle
}
