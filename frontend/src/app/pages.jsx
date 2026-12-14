import { Link } from 'react-router';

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
