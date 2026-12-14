// What the audit log records about where a request came from.
// req.ip is the browser's IP thanks to 'trust proxy' (see app.js / TRUST_PROXY_HOPS).
export const requestContext = (req) => ({ ip: req.ip, userAgent: req.get('user-agent') });
