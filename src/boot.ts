/**
 * One page, two views:
 * - The Control Room (default): the public dashboard.
 * - The Q-1042 portal underneath (?view=..., ?scenario=..., ?at=... or ?portal): the Gate replay,
 *   only on private Dev/Test builds. A production build always shows the Control Room.
 */
const params = new URLSearchParams(window.location.search);
const wantsPortal = ["view", "scenario", "at", "portal"].some((k) => params.has(k));
const portalAllowed = import.meta.env.VITE_STRATA_ENV !== "production";
const root = document.getElementById("root")!;

if (wantsPortal && portalAllowed) {
  void import("./main");
} else {
  void import("./controlroom/render").then((m) => m.renderControlRoom(root));
}
