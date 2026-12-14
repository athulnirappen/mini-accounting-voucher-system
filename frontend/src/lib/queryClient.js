import { QueryClient } from '@tanstack/react-query';

// Retry only what may succeed on a second try: network errors and server errors.
// A 4xx (bad input, no permission, not found) will fail the same way again.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: (count, err) => (err?.status === 0 || err?.status >= 500) && count < 2,
    },
    mutations: { retry: false },
  },
});
