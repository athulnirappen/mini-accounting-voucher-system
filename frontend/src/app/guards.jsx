import { Navigate, Outlet, useLocation } from 'react-router';
import { FullPageSpinner } from '../components/ui.jsx';
import { loginPathFor } from '../lib/redirect.js';
import { useCan, useSession } from './useSession.js';

// Logged-out users go to /login?next=<this page> and come back after signing in.
export function RequireAuth() {
  const { status } = useSession();
  const location = useLocation();
  if (status === 'loading') return <FullPageSpinner label="Restoring your session" />;
  if (status === 'anon') return <Navigate to={loginPathFor(location)} replace />;
  return <Outlet />;
}

// A page the role in this branch cannot open (e.g. typed URL)
export function RequirePermission({ perm }) {
  return useCan(perm) ? <Outlet /> : <NoAccess />;
}

function NoAccess() {
  return (
    <div className="card mx-auto mt-10 max-w-md p-6 text-center">
      <h1 className="text-lg font-semibold text-slate-900">No access</h1>
      <p className="mt-2 text-sm text-slate-500">
        Your role in this branch cannot open this page. Switch branch or ask an admin.
      </p>
    </div>
  );
}
