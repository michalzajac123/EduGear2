import jwt from 'jsonwebtoken';
import { JWT_SECRET } from '../config/env.js';
import { readDb } from '../utils/db.js';

export const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Brak tokenu autoryzacji. Zaloguj się, aby uzyskać dostęp.'
    });
  }

  jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] }, (err, decoded) => {
    if (err || !decoded?.id) {
      return res.status(403).json({
        success: false,
        message: 'Sesja wygasła lub token jest nieprawidłowy. Zaloguj się ponownie.'
      });
    }

    // Verify user still exists in database and use authoritative role from storage
    const db = readDb();
    const user = db.users.find((u) => u.id === decoded.id);
    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Konto powiązane z sesją nie istnieje. Zaloguj się ponownie.'
      });
    }

    req.user = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role
    };
    next();
  });
};

export const requireRole = (role) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Wymagane uwierzytelnienie.'
      });
    }

    if (req.user.role !== role) {
      return res.status(403).json({
        success: false,
        message: `Brak uprawnień. Dostęp tylko dla roli: ${role === 'caretaker' ? 'Opiekun pracowni' : role}.`
      });
    }

    next();
  };
};
