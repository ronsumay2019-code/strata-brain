import { useCallback, useEffect, useState } from "react";
import type { ReplayEvent } from "../types/events";

export const SPEEDS = [0.5, 1, 2, 4] as const;
export type Speed = (typeof SPEEDS)[number];

/** Replay controller over the event log: cursor, play/pause, step, speed, seek. */
export function usePlayer(events: ReplayEvent[], live: boolean, initialCursor = 0) {
  const [cursor, setCursor] = useState(initialCursor);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<Speed>(1);
  const last = events.length - 1;

  // keep the cursor inside the log as it grows
  useEffect(() => {
    if (last >= 0 && cursor > last) setCursor(last);
  }, [cursor, last]);

  useEffect(() => {
    if (!playing || last < 0) return;
    if (cursor >= last) {
      if (!live) setPlaying(false); // a live stream keeps waiting for new events
      return;
    }
    const gap = events[cursor + 1].t - events[cursor].t;
    const delay = Math.min(Math.max(gap, 450), 3000) / speed;
    const id = window.setTimeout(() => setCursor((c) => Math.min(c + 1, last)), delay);
    return () => window.clearTimeout(id);
  }, [playing, cursor, last, speed, events, live]);

  const seek = useCallback((i: number) => setCursor(Math.max(0, Math.min(i, Math.max(last, 0)))), [last]);
  const step = useCallback(
    (delta: number) => {
      setPlaying(false);
      setCursor((c) => Math.max(0, Math.min(c + delta, Math.max(last, 0))));
    },
    [last],
  );
  const toggle = useCallback(() => {
    setPlaying((p) => {
      if (!p && cursor >= last) setCursor(0); // replay from the start
      return !p;
    });
  }, [cursor, last]);

  return { cursor, playing, speed, setSpeed, seek, step, toggle, setPlaying };
}
