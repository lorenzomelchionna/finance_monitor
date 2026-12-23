# Finance Monitor

Cruscotto personale per monitorare e analizzare un portafoglio di investimenti (ETF e altro, oggi su Fineco). Applicazione **locale, single-user**, nessuna autenticazione, nessun deploy — gira sulla propria macchina.

> I dati personali (holding, transazioni) vivono in un DB SQLite locale **non versionato** (`backend/data/*.db` è in `.gitignore`). Il repository contiene solo codice.

## Funzionalità

- **Strumenti** — quote e costo medio derivano dai movimenti importati; nome, ticker e inclusione nel portafoglio si modificano in pagina.
- **Prezzi** — fetch semi-automatico da yfinance con **fallback manuale** per gli strumenti non coperti (tipico per ETF UCITS europei).
- **Dashboard** — valore totale, capitale investito, P/L, **rendimento semplice** e **rendimento annualizzato (XIRR)** money-weighted; esposizione per valuta; costo di carico e XIRR per singola posizione; **contributo di ogni posizione al rendimento** totale; **allocazione obiettivo** con quanto manca per raggiungerla solo comprando. Le voci non ovvie hanno una spiegazione che si apre anche al tocco.
- **Storico** — serie storiche di mercato (yfinance, orizzonte fino al massimo disponibile) per l'intero portafoglio e per singolo ETF; selettore orizzonte (1M…MAX), smoothing a media mobile, **marker sui punti di acquisto** e overlay **capitale investito vs valore**. Pannello **rischio e rendimento** sul periodo visibile, al netto dei versamenti: rendimento time-weighted, volatilità, Sharpe e drawdown massimo (evidenziato nel grafico).
- **Transazioni** — import dell'export Fineco "Movimenti Dossier Titoli" (`.xlsx`); ledger filtrabile con controvalori e **commissioni totali**. Le transazioni alimentano il costo di carico reale, l'XIRR e la ricostruzione del valore storico effettivo.
- **Simulazione** — Monte Carlo di un PAC (capitale iniziale + contributo mensile, μ/σ configurabili) con fan chart a bande percentili. μ/σ si possono **calibrare sullo storico** del mix attuale, con l'incertezza della stima. Risultati in **euro di oggi** (al netto di un'inflazione costante, configurabile) o nominali.

## Stack

- **Backend**: FastAPI + SQLModel (SQLite) + Alembic, Python 3.12 gestito con [`uv`](https://docs.astral.sh/uv/). Calcoli quantitativi con numpy/scipy. Prezzi/FX/storico via [`yfinance`](https://github.com/ranaroussi/yfinance). Import xlsx con openpyxl.
- **Frontend**: interfaccia responsive (barra laterale su desktop, barra in basso su telefono), tema chiaro e scuro; React + TypeScript + Vite, TanStack Query, Recharts, client API tipizzato generato da OpenAPI con `openapi-typescript` + `openapi-fetch`.
- **App Android** (`mobile/`): nativa, Expo + React Native. Usa la stessa API e riusa i calcoli di `frontend/src/lib` e i tipi generati, così le cifre sono le stesse del sito.

## Architettura

Stratificazione netta, così il progetto cresce senza refactor dolorosi:

```
backend/
  app/
    models/       # tabelle SQLModel (persistenza): instrument, holding, price, transaction, breakdown
    domain/       # calcoli PURI (no FastAPI/DB) — unit-testabili in isolamento
                  #   portfolio.py    (valorizzazione, P/L, esposizione)
                  #   performance.py  (costo di carico, XIRR, investito cumulato)
                  #   history.py      (aggregazione valore storico)
                  #   simulation.py   (Monte Carlo)
    providers/    # astrazione data provider (prezzi/FX/storico): yfinance + fallback manuale, dietro Protocol
    services/     # orchestrazione: DB + provider + domain (pricing, portfolio, history, transactions, fineco_import)
    api/          # router FastAPI (sottili)
  alembic/        # migrazioni schema
  tests/          # domini testati senza rete; provider esterni sempre mockati
frontend/
  src/
    api/          # client tipizzato (schema.d.ts generato) + hooks TanStack Query
    components/   # UI riutilizzabile (tabelle, grafici, InfoTip, import)
    views/        # Dashboard / Storico / Composizione / Simulazione / Transazioni / Strumenti
    lib/          # trasformazioni client-side (timeseries, parsing numeri, errori API)
```

I calcoli finanziari in `domain/` non importano mai il web/DB layer: si testano in isolamento e le chiamate a yfinance sono sempre mockate in `pytest`.

Il piano di implementazione (fasi, modello dati, trade-off, roadmap) è in `.claude/plans/plan-mode-portfolio-stateless-bubble.md`.

## Setup

### Backend

```bash
cd backend
uv sync                        # installa le dipendenze
uv run alembic upgrade head    # crea lo schema DB (SQLite locale, backend/data/finance_monitor.db)
uv run uvicorn app.main:app --reload --port 8000
```

API su `http://127.0.0.1:8000`, docs interattive su `http://127.0.0.1:8000/docs`.

### Frontend

```bash
cd frontend
npm install
npm run dev -- --host 127.0.0.1   # http://127.0.0.1:5173
```

> Nota CORS: il backend accetta sia `localhost:5173` che `127.0.0.1:5173` (origin diverse per il browser) — usane una in modo consistente.

### Primo utilizzo

1. **Importa movimenti** con l'export Fineco, poi controlla i ticker in **Strumenti** (per gli ETF UCITS serve il suffisso di borsa, es. `VWCE.MI`).
2. **Dashboard → Aggiorna prezzi** per il fetch da yfinance; inserisci a mano i prezzi non coperti.
3. **Transazioni → Importa movimenti Fineco** per abilitare costo di carico reale, XIRR e valore storico effettivo.

### Rigenerare il client tipizzato

Dopo ogni modifica a rotte/schemi FastAPI, con il backend in esecuzione:

```bash
cd frontend
npm run gen:api   # http://127.0.0.1:8000/openapi.json -> src/api/schema.d.ts
```

### App Android

```bash
cd mobile && npm install
EXPO_PUBLIC_API_URL=http://localhost:8000 npx expo run:android   # sviluppo, con `adb reverse tcp:8000 tcp:8000`
scripts/apk.sh                                                    # APK firmato in mobile/dist/
```

`scripts/apk.sh` legge l'indirizzo del server da `~/.config/finance-monitor-app/server` e tiene lì accanto la chiave di firma. Vanno conservati fuori dalla repo: senza quella chiave il telefono rifiuta gli aggiornamenti dell'app. A ogni nuova versione aumentare `version` e `versionCode` in `app.config.ts`.

## Test

```bash
cd backend && uv run pytest -q
cd frontend && npm test
cd mobile && npm test
```

## Limiti noti

- **Posizioni chiuse**: gli strumenti venduti del tutto non entrano nello storico né nelle metriche di rischio (compare un avviso).
- **Calibrazione**: applica i pesi di oggi ai prezzi passati. La finestra parte quando gli strumenti con prezzi coprono almeno l'80% del valore attuale (strumenti in valuta diversa o senza storico sono esclusi, con avviso); il rendimento stimato resta molto incerto anche con diversi anni di dati.
- **Effetto cambio cross-valuta**: senza FX storico, gli strumenti quotati in valuta diversa dall'EUR sono esclusi dall'aggregato storico (mostrati comunque singolarmente). Con sole holding in EUR non è un problema. La scomposizione rendimento asset vs cambio è in roadmap.
- **yfinance**: API non ufficiale, copertura debole su ETF UCITS europei senza suffisso di borsa → il fallback manuale è essenziale.
- **XIRR su finestre brevi** (<1 anno) tende a sovrastimare, perché annualizza un periodo corto.
- **Composizione geo/settoriale**: modello dati pronto (`CompositionBreakdown`), UI/aggregazione ancora da fare.

Roadmap completa (analisi DCA vs lump-sum, realized/unrealized, FX storico, composizioni automatiche, ecc.) nel file di piano citato sopra.
