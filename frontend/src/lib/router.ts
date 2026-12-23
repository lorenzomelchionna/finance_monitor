import { useSyncExternalStore } from "react";

/** Minimal hash routing: "#/storico?etf=3". Hash rather than path
 * because the backend serves the build as plain static files. It gives
 * the app a working back button, reload and bookmarks. */
export const ROUTES = [
  { key: "dashboard", label: "Dashboard" },
  { key: "storico", label: "Storico" },
  { key: "composizione", label: "Composizione" },
  { key: "simulazione", label: "Simulazione" },
  { key: "transazioni", label: "Transazioni" },
  { key: "strumenti", label: "Strumenti" },
] as const;

export type RouteKey = (typeof ROUTES)[number]["key"];

export interface Route {
  key: RouteKey;
  /** Instrument in focus, on the views that can show a single one. */
  etf: number | null;
}

export function parseHash(hash: string): Route {
  const [path, query = ""] = hash.replace(/^#\/?/, "").split("?");
  const key = ROUTES.find((r) => r.key === path)?.key ?? "dashboard";
  const etf = Number(new URLSearchParams(query).get("etf"));
  return { key, etf: Number.isInteger(etf) && etf > 0 ? etf : null };
}

export function href(key: RouteKey, etf?: number | null): string {
  return `#/${key}${etf ? `?etf=${etf}` : ""}`;
}

/** Change the instrument in focus without piling up history entries. */
export function replaceEtf(key: RouteKey, etf: number | null) {
  history.replaceState(null, "", href(key, etf));
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

export function useRoute(): Route {
  return parseHash(useSyncExternalStore(subscribe, () => window.location.hash));
}
