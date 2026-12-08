const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const stripDangerousKeys = (value) => {
  if (Array.isArray(value)) {
    return value.map(stripDangerousKeys);
  }
  if (value && typeof value === 'object') {
    const clean = {};
    for (const [key, val] of Object.entries(value)) {
      if (!DANGEROUS_KEYS.has(key)) {
        clean[key] = stripDangerousKeys(val);
      }
    }
    return clean;
  }
  return value;
};

/**
 * Sets defensive HTTP response headers against MIME sniffing, clickjacking, and referrer leaks.
 */
export const securityHeaders = (req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  next();
};

/**
 * Recursively strips prototype-pollution keys from parsed request body and query objects.
 */
export const sanitizePrototypeKeys = (req, res, next) => {
  if (req.body && typeof req.body === 'object') {
    req.body = stripDangerousKeys(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    for (const key of Object.keys(req.query)) {
      if (DANGEROUS_KEYS.has(key)) {
        delete req.query[key];
      }
    }
  }
  next();
};
