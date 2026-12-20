'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, ReactNode } from 'react';
import NetworkStatusBanner from '@/components/layout/NetworkStatusBanner';

function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (failureCount >= 1) return false;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return false;
  if (error && typeof error === 'object' && 'response' in error) {
    const status = (error as { response?: { status?: number } }).response?.status;
    if (status && status >= 400 && status < 500) {
      return false;
    }
  }
  return true;
}

export default function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60 * 1000,
            retry: shouldRetryQuery,
          },
        },
      })
  );

  return (
    <QueryClientProvider client={queryClient}>
      <NetworkStatusBanner />
      {children}
    </QueryClientProvider>
  );
}
