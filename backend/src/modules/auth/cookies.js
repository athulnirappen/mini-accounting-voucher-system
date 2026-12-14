import { env } from '../../config/env.js';

export const REFRESH_COOKIE = 'refreshToken';

// httpOnly: JS cannot read it. SameSite=Lax: not sent on cross-site POSTs (CSRF).
// Path: only sent to /api/v1/auth/*. Secure in production (HTTPS via Vercel / Render).
const baseOptions = () => ({
  httpOnly: true,
  secure: env.isProduction,
  sameSite: 'lax',
  path: '/api/v1/auth',
});

export function setRefreshCookie(res, token) {
  res.cookie(REFRESH_COOKIE, token, {
    ...baseOptions(),
    maxAge: env.refreshTokenDays * 24 * 60 * 60 * 1000,
  });
}

export function clearRefreshCookie(res) {
  res.clearCookie(REFRESH_COOKIE, baseOptions());
}
