const DEFAULT_WINDOW_MS = 15 * 60 * 1000;

/**
 * Tracks failed login attempts per (IP, email) and blocks brute-force attempts with HTTP 429.
 * Clears the counter automatically after a successful login (HTTP 200).
 */
export const createLoginRateLimiter = ({
  maxAttempts = 5,
  windowMs = DEFAULT_WINDOW_MS,
  onLimitReached = null
} = {}) => {
  const attempts = new Map();

  const cleanup = (now) => {
    for (const [key, entry] of attempts.entries()) {
      if (now >= entry.expiresAt) {
        attempts.delete(key);
      }
    }
  };

  return (req, res, next) => {
    const now = Date.now();
    cleanup(now);

    const emailKey = typeof req.body?.email === 'string'
      ? req.body.email.trim().toLowerCase()
      : 'unknown';
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const key = `${ip}:${emailKey}`;

    const entry = attempts.get(key);
    if (entry && now < entry.expiresAt && entry.count >= maxAttempts) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.expiresAt - now) / 1000));
      const retryMinutes = Math.max(1, Math.ceil(retryAfterSec / 60));
      res.setHeader('Retry-After', String(retryAfterSec));

      if (onLimitReached) {
        onLimitReached({ ip, email: emailKey, retryAfterSec });
      }

      return res.status(429).json({
        success: false,
        message: `Zbyt wiele nieudanych prób logowania. Konto zostało tymczasowo zablokowane – spróbuj ponownie za ${retryMinutes} min.`
      });
    }

    res.on('finish', () => {
      if (res.statusCode === 200) {
        attempts.delete(key);
      } else if (res.statusCode === 401) {
        const current = attempts.get(key);
        if (!current || Date.now() >= current.expiresAt) {
          attempts.set(key, { count: 1, expiresAt: Date.now() + windowMs });
        } else {
          current.count += 1;
        }
      }
    });

    next();
  };
};

/**
 * General per-IP fixed-window rate limiter to protect endpoints from request flooding.
 */
export const createIpRateLimiter = ({
  maxRequests = 120,
  windowMs = 60 * 1000,
  message = 'Zbyt wiele żądań z tego adresu IP. Odczekaj chwilę przed kolejną próbą.'
} = {}) => {
  const buckets = new Map();

  return (req, res, next) => {
    const now = Date.now();
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    let entry = buckets.get(ip);

    if (!entry || now >= entry.expiresAt) {
      entry = { count: 1, expiresAt: now + windowMs };
      buckets.set(ip, entry);
      return next();
    }

    entry.count += 1;
    if (entry.count > maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((entry.expiresAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        success: false,
        message
      });
    }

    next();
  };
};
