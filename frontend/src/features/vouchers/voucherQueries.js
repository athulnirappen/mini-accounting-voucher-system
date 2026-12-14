import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api.js';

// Masters for the pickers (active only; the seeded company has a handful of each)
const list = (path, query) => () => api(path, { query: { limit: 200, isActive: true, ...query } });

export const useParties = (type) =>
  useQuery({
    queryKey: ['parties', 'picker', type],
    queryFn: list('/parties', { type }),
    enabled: Boolean(type),
    staleTime: 5 * 60_000,
    select: (r) => r.data,
  });

export const useItems = () =>
  useQuery({
    queryKey: ['items', 'picker'],
    queryFn: list('/items'),
    staleTime: 5 * 60_000,
    select: (r) => r.data,
  });

export const useAccounts = () =>
  useQuery({
    queryKey: ['accounts', 'picker'],
    queryFn: list('/accounts'),
    staleTime: 5 * 60_000,
    select: (r) => r.data,
  });

export const useCashBankAccounts = () =>
  useQuery({
    queryKey: ['accounts', 'picker', 'cashBank'],
    queryFn: list('/accounts', { isCashBank: true }),
    staleTime: 5 * 60_000,
    select: (r) => r.data,
  });

// The number the next posted voucher of this type would get. A peek: nothing is
// reserved, so it can change if someone else posts first.
export const useNextNumber = (type, date) =>
  useQuery({
    queryKey: ['vouchers', 'next-number', type, date],
    queryFn: () => api('/vouchers/next-number', { query: { type, date } }),
    enabled: Boolean(type && /^\d{4}-\d{2}-\d{2}$/.test(date ?? '')),
    staleTime: 0,
    retry: false,
  });

// What the server would post for this body (amounts and Dr/Cr rows). Writes nothing.
export const usePostingPreview = (body, enabled) =>
  useQuery({
    queryKey: ['vouchers', 'preview', JSON.stringify(body)],
    queryFn: ({ signal }) => api('/vouchers/preview', { method: 'POST', body, signal }),
    enabled,
    placeholderData: keepPreviousData,
    retry: false,
    staleTime: 60_000,
  });

export function useSaveVoucher() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ body, idempotencyKey }) =>
      api('/vouchers', { method: 'POST', body, headers: { 'Idempotency-Key': idempotencyKey } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['vouchers'] }),
  });
}
