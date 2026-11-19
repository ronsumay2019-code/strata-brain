import type { Mode, Status } from "../types/events";
import type { BrainChip, VerifierStatus } from "../state/derive";
import { LockIcon } from "./Icons";

const STATUS_LABEL: Record<string, string> = {
  info: "info",
  running: "running",
  waiting: "waiting",
  ok: "ok",
  fail: "fail",
  declined: "declined",
  "n/a": "n/a",
  idle: "idle",
  checking: "checking",
  pass: "pass",
};

/** Status chip. Color is never the only signal: the text label is always shown. */
export function StatusChip({ status }: { status: Status | VerifierStatus }) {
  const tone =
    status === "ok" || status === "pass"
      ? "ok"
      : status === "fail"
        ? "fail"
        : status === "waiting" || status === "declined"
          ? "wait"
          : status === "running" || status === "checking"
            ? "run"
            : "muted";
  return <span className={`chip chip-status tone-${tone}`}>{STATUS_LABEL[status] ?? status}</span>;
}

export function ModeChip({ mode, small }: { mode: Mode; small?: boolean }) {
  return <span className={`chip chip-mode mode-${mode.toLowerCase()} ${small ? "chip-sm" : ""}`}>{mode}</span>;
}

export function BrainModeChip({ chip }: { chip: BrainChip }) {
  return <span className={`chip chip-brain brain-${chip}`}>{chip}</span>;
}

export function VaultChip() {
  return (
    <span className="chip chip-vault" title="Credential is held in the vault. No value is ever shown.">
      <LockIcon /> vault credential
    </span>
  );
}
