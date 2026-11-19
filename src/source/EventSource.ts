import type { Node, ReplayEvent } from "../types/events";

/** Callbacks a source uses to deliver events to the app. */
export interface EventSourceHandlers {
  /** Called once per event, in order. Events must arrive with increasing `t`. */
  onEvent(event: ReplayEvent): void;
  /** Called when the source has no more events (a mock replay ends; a live stream closes). */
  onEnd?(): void;
  onError?(error: Error): void;
}

/**
 * The one adapter interface between the UI and wherever events come from.
 * The UI keeps an append-only event log fed by `connect`, and derives all
 * state from that log, so a mock replay and a live stream look the same.
 */
export interface EventSource {
  /** Short label shown in the UI, e.g. "mock replay" or "live stream". */
  readonly label: string;
  /** True for a live stream (the player follows new events as they arrive). */
  readonly live: boolean;
  /** The node registry (every node that can appear). */
  loadNodes(): Promise<Node[]>;
  /** Start delivering events. Returns a function that disconnects. */
  connect(handlers: EventSourceHandlers): () => void;
}
