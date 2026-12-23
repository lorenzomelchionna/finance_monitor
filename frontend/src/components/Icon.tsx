import type { ReactNode } from "react";

const PATHS = {
  dashboard: <path d="M4 13h6V4H4zM14 20h6V4h-6zM4 20h6v-3H4z" />,
  storico: <path d="M4 17l5-6 4 3 7-9M4 21h16" />,
  composizione: <path d="M12 3a9 9 0 1 0 9 9h-9zM16 3.9A9 9 0 0 1 20.1 8H16z" />,
  simulazione: <path d="M4 12c6 0 9-3 16-8M4 12c6 0 9 3 16 8M4 12h16" />,
  transazioni: <path d="M7 4v16m0 0l-3-3m3 3l3-3M17 20V4m0 0l-3 3m3-3l3 3" />,
  strumenti: <path d="M4 7h9m5 0h2M4 17h2m5 0h9M15.5 9.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM8.500 19.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z" />,
  altro: <path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth={3} />,
  import: <path d="M12 3v12m0 0l-4-4m4 4l4-4M4 17v3h16v-3" />,
  refresh: <path d="M20 11a8 8 0 0 0-14-4.500L4 9m0-5v5h5M4 13a8 8 0 0 0 14 4.500L20 15m0 5v-5h-5" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  chevron: <path d="M9 5l7 7-7 7" />,
  warning: <path d="M12 9v4m0 3.500h.01M10.300 4.300L2.700 17.500A2 2 0 0 0 4.400 20.500h15.200a2 2 0 0 0 1.700-3L13.700 4.300a2 2 0 0 0-3.400 0z" />,
  check: <path d="M5 12.500l4.500 4.500L19 7.500" />,
  info: <path d="M12 11v5m0-8h.01M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z" />,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 22 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="icon"
    >
      {PATHS[name]}
    </svg>
  );
}
