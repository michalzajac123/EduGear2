import express from "express";
import cors from "cors";
import { PORT, CORS_ORIGINS } from "./config/env.js";
import { securityHeaders, sanitizePrototypeKeys } from "./middleware/security.js";
import { createIpRateLimiter } from "./middleware/rateLimit.js";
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

// 404 handler for unknown API routes
app.use("/api/*", (req, res) => {
  res.status(404).json({
    success: false,
    message: "Endpoint API nie został odnaleziony.",
  });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error("Unhandled server error:", err);
  res.status(500).json({
    success: false,
    message: "Wystąpił nieoczekiwany błąd serwera.",
  });
});

app.listen(PORT, () => {
  console.log(`EduGear API Server is running on port ${PORT}`);
  console.log(`Health check: http://localhost:${PORT}/api/health`);
});
