import express from 'express';
import { register, login, getCurrentUser } from '../controllers/authController.js';
import { validateRegister, validateLogin } from '../middleware/validate.js';
import { authenticateToken } from '../middleware/auth.js';
import { createLoginRateLimiter, createIpRateLimiter } from '../middleware/rateLimit.js';

const router = express.Router();

const authIpLimiter = createIpRateLimiter({
  maxRequests: 30,
  windowMs: 60 * 1000,
  message: 'Zbyt wiele prób uwierzytelniania z tego adresu IP. Spróbuj ponownie za minutę.'
});

const loginLimiter = createLoginRateLimiter({
  maxAttempts: 5,
  windowMs: 15 * 60 * 1000,
  onLimitReached: ({ ip, email }) => {
    console.warn(`[SECURITY] Login rate limit triggered for ip=${ip} email=${email}`);
  }
});

// POST /api/auth/register
router.post('/register', authIpLimiter, validateRegister, register);

// POST /api/auth/login (protected by brute-force rate limiter)
router.post('/login', authIpLimiter, validateLogin, loginLimiter, login);

// GET /api/auth/me (Protected)
router.get('/me', authenticateToken, getCurrentUser);

export default router;
