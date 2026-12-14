import { useSyncExternalStore } from 'react';
import { can } from '../lib/permissions.js';
import { getState, subscribe } from '../lib/session.js';

export function useSession() {
  const state = useSyncExternalStore(subscribe, getState);
  const session = state.session;
  const activeBranch = session?.branches.find((b) => b.id === session.activeBranchId) ?? null;
  return {
    ...state,
    user: session?.user ?? null,
    company: session?.company ?? null,
    branches: session?.branches ?? [],
    activeBranch,
    permissions: session?.permissions ?? [],
  };
}

export function useCan(...keys) {
  return can(useSession().permissions, ...keys);
}
