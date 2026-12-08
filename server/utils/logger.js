const SENSITIVE_FIELDS = new Set(['password', 'token', 'authorization', 'jwt_secret', 'jwt']);

const redactValue = (val) => {
  if (Array.isArray(val)) return val.map(redactValue);
  if (val && typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = SENSITIVE_FIELDS.has(k.toLowerCase()) ? '[REDACTED]' : redactValue(v);
    }
    return out;
  }
  return val;
};

export const logSecurityEvent = (event, meta = {}) => {
  const safeMeta = redactValue(meta);
  console.warn(`[${new Date().toISOString()}] [SECURITY] ${event}`, JSON.stringify(safeMeta));
};

export const logError = (context, err, meta = {}) => {
  const safeMeta = redactValue(meta);
  const message = err instanceof Error ? err.message : String(err);
  console.error(`[${new Date().toISOString()}] [ERROR] ${context}: ${message}`, JSON.stringify(safeMeta));
};
