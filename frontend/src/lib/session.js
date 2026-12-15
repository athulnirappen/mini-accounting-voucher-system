import { api, onSession, refreshSession, setAccessToken, setOnSessionExpired } from './api.js';
import { welcomeText } from './feedback.js';
import { queryClient } from './queryClient.js';
import { toast } from './toast.js';

// The logged-in session as a tiny store (read in React with useSession()).
// status: 'loading' (restoring on page load) | 'auth' | 'anon'
// session: { user, company, branches, activeBranchId, permissions } (no token: that
// stays inside api.js)

let state = { status: 'loading', session: null, expired: false };
const subscribers = new Set();

function set(patch) {
  state = { ...state, ...patch };
  for (const fn of subscribers) fn();
}
export const subscribe = (fn) => {
  subscribers.add(fn);
  return () => subscribers.delete(fn);
};
export const getState = () => state;

const withoutToken = ({ accessToken, ...session }) => session;

function signedIn(session) {
  setAccessToken(session.accessToken);
  set({ status: 'auth', session: withoutToken(session), expired: false });
}

// Every refresh brings the current permissions, so a role change shows up without re-login.
onSession((session) => set({ status: 'auth', session: withoutToken(session), expired: false }));

// The refresh cookie is gone or revoked: back to login, keeping the page to return to.
setOnSessionExpired(() => {
  queryClient.clear();
  set({ status: 'anon', session: null, expired: true });
});

// On page load the access token is gone (memory only); the httpOnly cookie restores it.
export async function restore() {
  try {
    await refreshSession();
  } catch {
    set({ status: 'anon', session: null });
  }
}

export async function login({ email, password }) {
  const session = await api('/auth/login', { method: 'POST', body: { email, password } });
  queryClient.clear();
  signedIn(session);
  toast.success(welcomeText(session)); // login only: restore() on a reload stays quiet
}

export async function logout() {
  try {
    await api('/auth/logout', { method: 'POST' });
  } finally {
    setAccessToken(null);
    queryClient.clear();
    set({ status: 'anon', session: null, expired: false });
  }
}

// Data is per branch: drop everything cached for the old branch.
export async function switchBranch(branchId) {
  const session = await api('/auth/switch-branch', { method: 'POST', body: { branchId } });
  signedIn(session);
  queryClient.removeQueries();
}
