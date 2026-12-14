// After the session expires the user logs in again and comes back to the same page.
// ?next= is only ever an in-app path, so the login page cannot be used to send
// someone to another site (open redirect).

export function safeNext(next) {
  if (typeof next !== 'string') return '/';
  // '//host' and '/\host' are read by browsers as another site
  if (!next.startsWith('/') || next.startsWith('//') || next.startsWith('/\\')) return '/';
  if (next === '/login' || next.startsWith('/login?') || next.startsWith('/login/')) return '/';
  return next;
}

export function loginPathFor(location) {
  const here = `${location.pathname}${location.search ?? ''}`;
  if (safeNext(here) === '/' && here !== '/') return '/login';
  return here === '/' ? '/login' : `/login?next=${encodeURIComponent(here)}`;
}
