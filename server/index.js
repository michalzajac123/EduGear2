import express from "express";
import cors from "cors";
import { PORT, CORS_ORIGINS } from "./config/env.js";
import { securityHeaders, sanitizePrototypeKeys } from "./middleware/security.js";
import { createIpRateLimiter } from "./middleware/rateLimit.js";
import { logError, logSecurityEvent } from "./utils/logger.js";
import authRoutes from "./routes/authRoutes.js";
import equipmentRoutes from "./routes/equipmentRoutes.js";
import reservationRoutes from "./routes/reservationRoutes.js";

const app = express();

// Hide Express fingerprint and apply defensive headers
app.disable("x-powered-by");
app.use(securityHeaders);

// Restrict CORS to explicitly allowed frontend origins
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || CORS_ORIGINS.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error("ORIGIN_NOT_ALLOWED"));
    },
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

app.use(express.json({ limit: "10kb" }));
app.use(sanitizePrototypeKeys);
app.use("/api", createIpRateLimiter({ maxRequests: 150, windowMs: 60 * 1000 }));

// Request logger for development
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// Health check endpoint
app.get("/api/health", (req, res) => {
  res.json({
    status: "OK",
    service: "EduGear API Server",
    timestamp: new Date().toISOString(),
  });
});

// Mount modular API routes
app.use("/api/auth", authRoutes);
app.use("/api/equipment", equipmentRoutes);
app.use("/api/reservations", reservationRoutes);

// 404 handler for unknown API and server routes
app.use("/api/*", (req, res) => {
  res.status(404).json({
    success: false,
    message: "Endpoint API nie został odnaleziony.",
  });
});

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Żądany zasób nie istnieje.",
  });
});

// Global error handler (returns safe messages without leaking stack traces)
app.use((err, req, res, next) => {
  if (err?.message === "ORIGIN_NOT_ALLOWED") {
    logSecurityEvent("Blocked disallowed CORS origin", { origin: req.headers.origin, path: req.originalUrl });
    return res.status(403).json({
      success: false,
      message: "Odmowa dostępu: Niedozwolone źródło żądania (CORS).",
    });
  }

  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({
      success: false,
      message: "Nieprawidłowy format danych JSON w żądaniu.",
    });
  }

  if (err?.type === "entity.too.large") {
    return res.status(413).json({
      success: false,
      message: "Przesłane żądanie przekracza dopuszczalny rozmiar danych.",
    });
  }

  logError("Unhandled server error", err, { method: req.method, path: req.originalUrl });
  res.status(500).json({
    success: false,
    message: "Wystąpił nieoczekiwany błąd serwera.",
  });
});

app.listen(PORT, () => {
  console.log(`EduGear API Server is running on port ${PORT}`);
  console.log(`Health check: http://localhost:${PORT}/api/health`);
});
