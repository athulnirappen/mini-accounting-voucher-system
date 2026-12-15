import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { useSession } from '../app/useSession.js';
import { Icon } from '../components/icons.jsx';
import { switchBranch } from '../lib/session.js';
import { toast } from '../lib/toast.js';

// Each branch shows the user's role there: the menu and data change with the branch.
export function BranchSwitcher() {
  const { branches, activeBranch } = useSession();
  const navigate = useNavigate();
  const mutation = useMutation({
    mutationFn: switchBranch,
    onSuccess: (_data, branchId) => {
      const b = branches.find((x) => x.id === branchId);
      if (b) toast.success(`Switched to ${b.code} · ${b.name}. Your role here: ${b.role}`);
      navigate('/'); // the page may not be allowed in the new branch
    },
    onError: (err) => toast.error(err),
  });

  const pill =
    'flex min-w-0 items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pl-3 pr-1 text-sm shadow-sm';
  if (branches.length <= 1) {
    return (
      <span className={`${pill} pr-3`}>
        <Icon name="building" className="h-4 w-4 text-teal-700" />
        <span className="font-medium text-slate-800">{activeBranch?.code}</span>
        <span className="text-slate-500">{activeBranch?.role}</span>
      </span>
    );
  }
  return (
    <div className={pill}>
      <Icon name="building" className="h-4 w-4 shrink-0 text-teal-700" />
      <label htmlFor="branch" className="sr-only">
        Branch
      </label>
      <select
        id="branch"
        className="min-w-0 max-w-[11rem] cursor-pointer truncate rounded-full border-0 bg-transparent py-1 pl-0 pr-8 text-sm font-medium text-slate-800 focus:ring-2 focus:ring-teal-600/30 sm:max-w-none"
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
    </div>
  );
}
