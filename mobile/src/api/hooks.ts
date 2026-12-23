import type { components } from '@schema';
import { focusManager, QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { File } from 'expo-file-system';
import { AppState } from 'react-native';

import { ApiError, call } from './client';

type Schemas = components['schemas'];
export type PortfolioSummary = Schemas['PortfolioSummaryOut'];
export type Position = PortfolioSummary['positions'][number];
export type Instrument = Schemas['InstrumentOut'];
export type InstrumentPosition = Schemas['InstrumentPositionOut'];
export type Transaction = Schemas['TransactionOut'];
export type History = Schemas['PortfolioHistoryOut'];
export type Calibration = Schemas['CalibrationOut'];
export type MonteCarloRequest = Schemas['MonteCarloRequest'];
export type MonteCarloResponse = Schemas['MonteCarloResponse'];
export type ImportResult = Schemas['ImportResultOut'];

/** Nothing polls: a request that isn't asked for would keep the server on
 *  Railway awake, and that is what costs money. */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60_000,
      gcTime: Infinity,
      retry: (count, error) => count < 1 && !(error instanceof ApiError && error.status),
    },
  },
});

// React Query can't tell by itself when a phone app is opened again: without
// this, days later it would still show the figures of the last visit.
AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));

const POSITIONS = ['positions'];
const INSTRUMENTS = ['instruments'];
const SUMMARY = ['portfolio', 'summary'];
const HISTORY = ['portfolio', 'history'];
const TRANSACTIONS = ['transactions'];
const COMPOSITION = ['composition'];

export const useSummary = () =>
  useQuery({ queryKey: SUMMARY, queryFn: () => call<PortfolioSummary>('/api/portfolio/summary') });

export const useInstruments = () =>
  useQuery({ queryKey: INSTRUMENTS, queryFn: () => call<Instrument[]>('/api/instruments') });

export const usePositions = () =>
  useQuery({ queryKey: POSITIONS, queryFn: () => call<InstrumentPosition[]>('/api/positions') });

export const useTransactions = () =>
  useQuery({ queryKey: TRANSACTIONS, queryFn: () => call<Transaction[]>('/api/transactions') });

export const useComposition = () =>
  useQuery({ queryKey: COMPOSITION, queryFn: () => call<Schemas['CompositionOut']>('/api/composition') });

export const useHistory = () =>
  useQuery({
    queryKey: HISTORY,
    queryFn: () => call<History>('/api/portfolio/history'),
    // Slow for the server to put together, and it moves once a day.
    staleTime: 30 * 60_000,
  });

function useAction<In, Out>(action: (input: In) => Promise<Out>, stale: string[][]) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: action,
    onSuccess: () => {
      for (const queryKey of stale) void client.invalidateQueries({ queryKey });
    },
  });
}

export const useRefreshPrices = () =>
  useAction(
    () => call<Schemas['PriceStatusOut'][]>('/api/prices/refresh', { method: 'POST' }),
    [SUMMARY, POSITIONS],
  );

export const useSetManualPrice = () =>
  useAction(
    ({ instrumentId, ...json }: { instrumentId: number; price: number; currency: string }) =>
      call(`/api/prices/${instrumentId}`, { method: 'PUT', json }),
    [SUMMARY, POSITIONS],
  );

export const useUpdateInstrument = () =>
  useAction(
    ({ id, ...json }: { id: number; name?: string; ticker?: string; included?: boolean }) =>
      call<Instrument>(`/api/instruments/${id}`, { method: 'PUT', json }),
    [POSITIONS, INSTRUMENTS, SUMMARY, HISTORY, COMPOSITION],
  );

/** Replaces the whole allocation (instrument id -> share 0..1). */
export function useSetTargets() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (targets: Record<string, number>) =>
      call<Instrument[]>('/api/target-allocation', { method: 'PUT', json: { targets } }),
    // The answer is the new list: no second request that could fail.
    onSuccess: (instruments) => client.setQueryData(INSTRUMENTS, instruments),
  });
}

export const useResolveTickers = () =>
  useAction(
    () => call<Schemas['TickerResolveOut']>('/api/instruments/resolve-tickers', { method: 'POST' }),
    [INSTRUMENTS, POSITIONS, HISTORY],
  );

export const useRefreshComposition = () =>
  useAction(
    () => call<Schemas['CompositionRefreshOut']>('/api/composition/refresh', { method: 'POST' }),
    [COMPOSITION],
  );

export const useImport = () =>
  useAction(
    async (file: File) => {
      try {
        const form = new FormData();
        form.append('file', file as unknown as Blob, 'movimenti.xlsx');
        return await call<ImportResult>('/api/transactions/import', { method: 'POST', form });
      } finally {
        // The app's own copy: the statement must not stay in its cache, even
        // if the sheet has been closed in the meantime.
        file.delete();
      }
    },
    [TRANSACTIONS, INSTRUMENTS, POSITIONS, SUMMARY, HISTORY, COMPOSITION],
  );

export const useMonteCarlo = () =>
  useMutation({
    mutationFn: (json: MonteCarloRequest) =>
      call<MonteCarloResponse>('/api/simulation/montecarlo', { method: 'POST', json }),
  });
