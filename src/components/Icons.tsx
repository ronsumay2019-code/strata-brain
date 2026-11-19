// Small inline icons (hand-drawn paths, no icon library). All decorative: aria-hidden.
import type { ReactNode } from "react";

function Svg({ children, size = 14 }: { children: ReactNode; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className="icon"
    >
      {children}
    </svg>
  );
}

export const LockIcon = () => (
  <Svg size={12}>
    <rect x="3" y="7" width="10" height="7" rx="1.5" />
    <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
  </Svg>
);
export const DbIcon = () => (
  <Svg>
    <ellipse cx="8" cy="3.5" rx="5" ry="2" />
    <path d="M3 3.5v9c0 1.1 2.2 2 5 2s5-.9 5-2v-9" />
    <path d="M3 8c0 1.1 2.2 2 5 2s5-.9 5-2" />
  </Svg>
);
export const UsersIcon = () => (
  <Svg>
    <circle cx="6" cy="5.5" r="2.5" />
    <path d="M1.5 14c0-2.5 2-4 4.5-4s4.5 1.5 4.5 4" />
    <path d="M11 3.2a2.4 2.4 0 0 1 0 4.6M12.5 10.3c1.3.5 2 1.8 2 3.7" />
  </Svg>
);
export const RepoIcon = () => (
  <Svg>
    <path d="M4 2h8.5v10H4.5A1.5 1.5 0 0 0 3 13.5V3a1 1 0 0 1 1-1Z" />
    <path d="M3 13.5A1.5 1.5 0 0 0 4.5 15h8v-3" />
  </Svg>
);
export const MailIcon = () => (
  <Svg>
    <rect x="1.5" y="3.5" width="13" height="9" rx="1.5" />
    <path d="m2 4.5 6 4.5 6-4.5" />
  </Svg>
);
export const FileIcon = () => (
  <Svg>
    <path d="M4 1.5h5l3.5 3.5v9.5H4z" />
    <path d="M9 1.5V5h3.5" />
  </Svg>
);
export const SearchIcon = () => (
  <Svg>
    <circle cx="7" cy="7" r="4.5" />
    <path d="m10.5 10.5 4 4" />
  </Svg>
);
export const PlayIcon = () => (
  <Svg>
    <path d="M5 3v10l8-5z" fill="currentColor" />
  </Svg>
);
export const PauseIcon = () => (
  <Svg>
    <path d="M5 3v10M11 3v10" strokeWidth="2.5" />
  </Svg>
);
export const StepBackIcon = () => (
  <Svg>
    <path d="M4 3v10M13 3 6 8l7 5z" />
  </Svg>
);
export const StepFwdIcon = () => (
  <Svg>
    <path d="M12 3v10M3 3l7 5-7 5z" />
  </Svg>
);
export const CopyIcon = () => (
  <Svg>
    <rect x="5" y="5" width="9" height="9" rx="1.5" />
    <path d="M11 5V3a1 1 0 0 0-1-1H3a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h2" />
  </Svg>
);
export const CloseIcon = () => (
  <Svg>
    <path d="m4 4 8 8M12 4l-8 8" />
  </Svg>
);
export const ChevronIcon = ({ open }: { open: boolean }) => (
  <Svg>
    <path d={open ? "m4 10 4-4 4 4" : "m4 6 4 4 4-4"} />
  </Svg>
);
export const PauseBadgeIcon = () => (
  <Svg size={12}>
    <circle cx="8" cy="8" r="6.5" />
    <path d="M6.5 5.5v5M9.5 5.5v5" />
  </Svg>
);

/** Picks an icon for a resource description such as "Database: sales tables (read-only)". */
export function ResourceIcon({ text }: { text: string }) {
  const t = text.toLowerCase();
  if (t.startsWith("database") || t.includes("sales table")) return <DbIcon />;
  if (t.startsWith("crm") || t.includes("manager")) return <UsersIcon />;
  if (t.startsWith("repository") || t.includes("template")) return <RepoIcon />;
  if (t.startsWith("email") || t.includes("mail")) return <MailIcon />;
  if (t.startsWith("query")) return <SearchIcon />;
  return <FileIcon />;
}
