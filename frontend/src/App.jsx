import { useEffect, useState } from 'react';

// Block 0 smoke test: shows what GET /api/health returns, to prove UI → API → DB are connected.
export default function App() {
  const [state, setState] = useState({ status: 'loading' });

  useEffect(() => {
    fetch('/api/health')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((data) => setState({ status: 'ok', data }))
      .catch((err) => setState({ status: 'error', message: err.message }));
  }, []);

  return (
    <main style={{ fontFamily: 'system-ui', padding: 24 }}>
      <h1>Mini Accounting — health check</h1>
      {state.status === 'loading' && (
        <p>Calling /api/health… (the free backend may take ~30 s to wake up)</p>
      )}
      {state.status === 'error' && <p style={{ color: 'crimson' }}>API error: {state.message}</p>}
      {state.status === 'ok' && <pre>{JSON.stringify(state.data, null, 2)}</pre>}
    </main>
  );
}
