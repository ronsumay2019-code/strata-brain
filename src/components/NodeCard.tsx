import type { Node } from "../types/events";
import type { ViewState } from "../state/derive";
import { BrainModeChip, VaultChip } from "./Chips";
import { LockIcon, PauseBadgeIcon } from "./Icons";
import { flagClasses, type NodeFlags } from "./roomModel";

interface Props {
  node: Node;
  state: ViewState;
  flags: NodeFlags;
  compact?: boolean;
  style?: React.CSSProperties;
  onSelect: (s: { type: "node"; id: string }) => void;
  selected?: boolean;
  /** A message the node sent to itself (shown as its output, e.g. "Memory fails."). */
  say?: string;
}

/** One node in the Control Room. A button, so it is keyboard reachable. */
export function NodeCard({ node, state, flags, compact, style, onSelect, selected, say }: Props) {
  const chip = state.chips[node.id];
  const stateWords = [
    flags.paused && "paused, waiting for approval",
    flags.failed && "last call failed",
    flags.locked && "locked until Stage B",
    flags.dim && !flags.locked && "dimmed",
    chip && `mode ${chip}`,
  ]
    .filter(Boolean)
    .join(", ");
  return (
    <button
      type="button"
      className={`node-card kind-${node.kind} ${compact ? "is-compact" : ""} ${flagClasses(flags)} ${selected ? "is-selected" : ""}`}
      style={style}
      onClick={() => onSelect({ type: "node", id: node.id })}
      aria-label={`${node.label} (${node.kind})${stateWords ? `: ${stateWords}` : ""}`}
      data-node={node.id}
    >
      <span className="node-top">
        <span className="node-kind">{node.kind}</span>
        {node.stage === "B" && (
          <span className="node-stage" title="Stage B (live)">
            {flags.locked ? <LockIcon /> : null}B
          </span>
        )}
      </span>
      <span className="node-label">{node.label}</span>
      {!compact && node.model && <span className="node-model mono">{node.model}</span>}
      {say && <q className="node-say">{say}</q>}
      <span className="node-chips">
        {chip && <BrainModeChip chip={chip} />}
        {node.credential === "vault" && <VaultChip />}
        {flags.paused && (
          <span className="chip chip-paused">
            <PauseBadgeIcon /> paused
          </span>
        )}
        {flags.failed && <span className="chip chip-failed">failed</span>}
      </span>
    </button>
  );
}
