/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Optional: URL of a Server-Sent Events stream of ReplayEvent JSON. When unset, the mock replay is used. */
  readonly VITE_EVENT_STREAM_URL?: string;
  /** Set by the Vercel build: "production" hides the Q-1042 portal on the public site. */
  readonly VITE_STRATA_ENV?: string;
}
