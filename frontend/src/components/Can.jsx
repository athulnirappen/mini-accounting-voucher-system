import { useCan } from '../app/useSession.js';

// <Can perm="voucher.create">...</Can> shows children only with that permission
// in the current branch. A UI convenience: the server checks again on every request.
export function Can({ perm, children, fallback = null }) {
  const keys = Array.isArray(perm) ? perm : [perm];
  return useCan(...keys) ? children : fallback;
}
