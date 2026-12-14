import crypto from 'node:crypto';

// Reads and checks environment variables in one place.
const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';

let jwtAccessSecret = process.env.JWT_ACCESS_SECRET;
if (!jwtAccessSecret) {
  if (isProduction) throw new Error('JWT_ACCESS_SECRET must be set in production');
  // Dev convenience: a random secret per process (tokens stop working after a restart)
  jwtAccessSecret = crypto.randomBytes(32).toString('hex');
  console.warn('[env] JWT_ACCESS_SECRET not set; using a random dev secret');
}

export const env = {
  port: Number(process.env.PORT) || 4000,
  nodeEnv,
  isProduction,
  mongoUri: process.env.MONGODB_URI || '',
  jwtAccessSecret,
  accessTokenTtl: process.env.ACCESS_TOKEN_TTL || '15m',
  refreshTokenDays: Number(process.env.REFRESH_TOKEN_DAYS) || 7,
  // Proxies between the browser and this app (Express 'trust proxy'), so req.ip is the
  // browser's IP. Production: Vercel + Cloudflare + Render internal + local proxy = 4.
  trustProxyHops: Number(process.env.TRUST_PROXY_HOPS ?? 1),
};
