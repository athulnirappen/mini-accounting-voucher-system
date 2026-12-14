import { Link } from 'react-router';
import { PageHeader } from '../components/ui.jsx';

// Screens that are routed and permission-checked but not built yet (blocks 12-15)
export function Placeholder({ title }) {
  return (
    <>
      <PageHeader title={title} />
      <div className="card p-6 text-sm text-slate-500">
        This screen is coming in the next update.
      </div>
    </>
  );
}

export function NotFound() {
  return (
    <div className="card mx-auto mt-10 max-w-md p-6 text-center">
      <h1 className="text-lg font-semibold text-slate-900">Page not found</h1>
      <Link to="/" className="mt-3 inline-block text-sm text-teal-700 hover:underline">
        Go to the dashboard
      </Link>
    </div>
  );
}
