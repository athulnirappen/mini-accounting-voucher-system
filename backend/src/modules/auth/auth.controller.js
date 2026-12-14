import { asyncHandler } from '../../utils/asyncHandler.js';
import * as authService from './auth.service.js';
import { REFRESH_COOKIE, clearRefreshCookie, setRefreshCookie } from './cookies.js';

// TEMP DIAGNOSTIC: capture the proxy chain to choose the right trust proxy setting
const requestContext = (req) => ({
  ip: req.ip,
  userAgent: JSON.stringify({
    xff: req.get('x-forwarded-for'),
    real: req.get('x-real-ip'),
    vercel: req.get('x-vercel-forwarded-for'),
    cf: req.get('cf-connecting-ip'),
    socket: req.socket.remoteAddress,
  }),
});

export const login = asyncHandler(async (req, res) => {
  const { session, refreshToken } = await authService.login(req.body, requestContext(req));
  setRefreshCookie(res, refreshToken);
  res.json(session);
});

export const refresh = asyncHandler(async (req, res) => {
  try {
    const { session, refreshToken } = await authService.refresh(
      req.cookies[REFRESH_COOKIE],
      requestContext(req),
    );
    setRefreshCookie(res, refreshToken);
    res.json(session);
  } catch (err) {
    clearRefreshCookie(res);
    throw err;
  }
});

export const logout = asyncHandler(async (req, res) => {
  await authService.logout(req.cookies[REFRESH_COOKIE]);
  clearRefreshCookie(res);
  res.status(204).end();
});

export const me = asyncHandler(async (req, res) => {
  res.json(await authService.me(req.user));
});

export const switchBranch = asyncHandler(async (req, res) => {
  res.json(
    await authService.switchBranch(req.user, req.body.branchId, req.cookies[REFRESH_COOKIE]),
  );
});
