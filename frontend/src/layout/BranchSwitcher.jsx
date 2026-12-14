import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { useSession } from '../app/useSession.js';
import { switchBranch } from '../lib/session.js';

// Each branch shows the user's role there: the menu and data change with the branch.
export function BranchSwitcher() {
  const { branches, activeBranch } = useSession();
  const navigate = useNavigate();
  const mutation = useMutation({
    mutationFn: switchBranch,
    onSuccess: () => navigate('/'), // the page may not be allowed in the new branch
  });

  if (branches.length <= 1) {
    return (
      <span className="rounded-md bg-slate-100 px-2 py-1 text-sm text-slate-700">
        {activeBranch?.code} · {activeBranch?.role}
      </span>
    );
  }
  return (
    <div className="flex items-center gap-2">
      <label htmlFor="branch" className="sr-only">
        Branch
      </label>
      <select
        id="branch"
        className="input w-auto py-1.5"
        value={activeBranch?.id ?? ''}
        disabled={mutation.isPending}
        onChange={(e) => mutation.mutate(e.target.value)}
      >
        {branches.map((b) => (
          <option key={b.id} value={b.id}>
            {b.code} · {b.name} ({b.role})
          </option>
        ))}
      </select>
      {mutation.isError && (
        <span role="alert" className="text-xs text-red-600">
          {mutation.error.message}
        </span>
      )}
    </div>
  );
}
