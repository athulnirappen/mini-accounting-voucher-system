import request from 'supertest';
import { SEED_USERS } from '../../src/seed/data.js';

export const password = (email) => SEED_USERS.find((u) => u.email === email).password;

// The refresh cookie from a response, as "refreshToken=<value>" (ready for a Cookie header)
export function refreshCookie(res) {
  const raw = (res.headers['set-cookie'] ?? []).find((c) => c.startsWith('refreshToken='));
  return raw ? raw.split(';')[0] : null;
}

export async function login(app, email) {
  const res = await request(app)
    .post('/api/v1/auth/login')
    .send({ email, password: password(email) });
  if (res.status !== 200) throw new Error(`login ${email} failed: ${JSON.stringify(res.body)}`);
  return { res, token: res.body.accessToken, cookie: refreshCookie(res), body: res.body };
}

export const bearer = (token) => ({ Authorization: `Bearer ${token}` });
