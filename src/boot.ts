/**
 * What / shows depends on the build:
 * - Production (strata-brain.vercel.app, public, no login): the public website only.
 * - Dev/Test preview (strata-ledger-dev.vercel.app, private, Vercel login): the Control Room,
 *   with the Q-1042 portal underneath (?view=..., ?scenario=..., ?at=... or ?portal).
 *   The website preview is at /website/.
 */
const isProduction = import.meta.env.VITE_STRATA_ENV === "production";
const params = new URLSearchParams(window.location.search);
const wantsPortal = ["view", "scenario", "at", "portal"].some((k) => params.has(k));
const root = document.getElementById("root")!;

if (isProduction) {
  void import("./website/render").then((m) => m.renderWebsite(root));
} else if (wantsPortal) {
  void import("./main");
} else {
  void import("./controlroom/render").then((m) => m.renderControlRoom(root));
}
