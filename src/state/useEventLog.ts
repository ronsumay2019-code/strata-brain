import { useEffect, useRef, useState } from "react";
import type { Node, ReplayEvent } from "../types/events";
import type { EventSource } from "../source";

/** Append-only event log fed by any EventSource. */
export function useEventLog(source: EventSource) {
  const [nodes, setNodes] = useState<Node[]>([]);
  const [events, setEvents] = useState<ReplayEvent[]>([]);
  const [ended, setEnded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const buffer = useRef<ReplayEvent[]>([]);
  const scheduled = useRef(false);

  useEffect(() => {
    let alive = true;
    setEvents([]);
    setEnded(false);
    source.loadNodes().then((n) => alive && setNodes(n), (err: Error) => alive && setError(err.message));
    const flush = () => {
      scheduled.current = false;
      if (!alive || buffer.current.length === 0) return;
      const batch = buffer.current;
      buffer.current = [];
      setEvents((prev) => [...prev, ...batch]);
    };
    const disconnect = source.connect({
      onEvent(e) {
        buffer.current.push(e);
        if (!scheduled.current) {
          scheduled.current = true;
          queueMicrotask(flush);
        }
      },
      onEnd() {
        queueMicrotask(() => alive && setEnded(true));
      },
      onError(err) {
        if (alive) setError(err.message);
      },
    });
    return () => {
      alive = false;
      disconnect();
    };
  }, [source]);

  return { nodes, events, ended, error };
}
