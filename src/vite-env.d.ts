/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Optional: URL of a Server-Sent Events stream of ReplayEvent JSON. When unset, the mock replay is used. */
  readonly VITE_EVENT_STREAM_URL?: string;
}
