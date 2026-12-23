import { useCallback, useEffect, useRef, useState } from "react";
import "./App.css";
import { usePortfolioSummary } from "./api/hooks";
import { Icon } from "./components/Icon";
import { ImportContext } from "./components/ImportContext";
import { ImportDialog } from "./components/ImportDialog";
import { Dialog, Segmented } from "./components/ui";
import { money } from "./lib/format";
import { href, ROUTES, useRoute, type RouteKey } from "./lib/router";
import { useTheme, type Theme } from "./lib/theme";
import { CompositionView } from "./views/CompositionView";
import { DashboardView } from "./views/DashboardView";
import { HistoryView } from "./views/HistoryView";
import { HoldingsView } from "./views/HoldingsView";
import { SimulationView } from "./views/SimulationView";
import { TransactionsView } from "./views/TransactionsView";

const THEMES: { value: Theme; label: string }[] = [
  { value: "auto", label: "Auto" },
  { value: "light", label: "Chiaro" },
  { value: "dark", label: "Scuro" },
];

// Analysis on one side, record-keeping on the other. On phones the first
// four fit under the thumb and the rest goes behind "Altro".
const ANALYSIS = ROUTES.slice(0, 4);
const RECORDS = ROUTES.slice(4);

function App() {
  const route = useRoute();
  const { data: summary } = usePortfolioSummary();
  const [theme, setTheme] = useTheme();
  const [importOpen, setImportOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const openImport = useCallback(() => setImportOpen(true), []);

  // A new page starts at the top, under its own title.
  const firstRender = useRef(true);
  useEffect(() => {
    const label = ROUTES.find((r) => r.key === route.key)?.label;
    document.title = `${label}, Finance Monitor`;
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo(0, 0);
    document.getElementById("main")?.focus({ preventScroll: true });
  }, [route.key]);

  const navLink = (r: { key: RouteKey; label: string }, onClick?: () => void) => (
    <a key={r.key} href={href(r.key)} aria-current={route.key === r.key ? "page" : undefined} onClick={onClick}>
      <Icon name={r.key} />
      <span>{r.label}</span>
    </a>
  );

  const themeControl = <Segmented label="Tema" options={THEMES} value={theme} onChange={setTheme} />;

  return (
    <ImportContext value={openImport}>
      <a className="skip-link" href="#main" onClick={(e) => {
        // A plain "#main" would be taken for a route.
        e.preventDefault();
        document.getElementById("main")?.focus();
      }}>
        Vai al contenuto
      </a>

      <div className="app">
        <aside className="sidebar">
          <div className="brand">
            <img src="/finance_monitor-icon.svg?v=3" alt="" width={36} height={36} />
            <div>
              <strong>Finance Monitor</strong>
              {summary && (
                <span className="muted">{money(summary.total_value_base, summary.base_currency)}</span>
              )}
            </div>
          </div>
          <nav className="side-nav" aria-label="Principale">
            {ANALYSIS.map((r) => navLink(r))}
            <hr />
            {RECORDS.map((r) => navLink(r))}
          </nav>
          <div className="sidebar-foot">
            <button type="button" className="btn" onClick={openImport}>
              <Icon name="import" size={18} /> Importa movimenti
            </button>
            {themeControl}
          </div>
        </aside>

        <main id="main" className="main" tabIndex={-1}>
          {route.key === "dashboard" && <DashboardView />}
          {route.key === "storico" && <HistoryView etf={route.etf} />}
          {route.key === "composizione" && <CompositionView etf={route.etf} />}
          {route.key === "simulazione" && <SimulationView />}
          {route.key === "transazioni" && <TransactionsView etf={route.etf} />}
          {route.key === "strumenti" && <HoldingsView />}
        </main>

        <nav className="tab-bar" aria-label="Principale">
          {ANALYSIS.map((r) => navLink(r))}
          <button
            type="button"
            aria-haspopup="dialog"
            aria-current={RECORDS.some((r) => r.key === route.key) ? "page" : undefined}
            onClick={() => setMoreOpen(true)}
          >
            <Icon name="altro" />
            <span>Altro</span>
          </button>
        </nav>
      </div>

      <Dialog open={moreOpen} onClose={() => setMoreOpen(false)} title="Altro">
        <div className="more-menu">
          {RECORDS.map((r) => navLink(r, () => setMoreOpen(false)))}
          <button
            type="button"
            onClick={() => {
              setMoreOpen(false);
              setImportOpen(true);
            }}
          >
            <Icon name="import" />
            <span>Importa movimenti</span>
          </button>
          <div className="more-theme">
            <span>Tema</span>
            {themeControl}
          </div>
        </div>
      </Dialog>
      <ImportDialog open={importOpen} onClose={() => setImportOpen(false)} />
    </ImportContext>
  );
}

export default App;
