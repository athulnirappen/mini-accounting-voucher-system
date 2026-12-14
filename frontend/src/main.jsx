import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { router } from './app/router.jsx';
import { queryClient } from './lib/queryClient.js';
import { restore } from './lib/session.js';
import './index.css';

// Once, before the first render (not in an effect, which StrictMode runs twice)
restore();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
