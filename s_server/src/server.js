/**
 * server.js — SwiggyAssistant Express Backend
 * 
 * Security stack:
 *   - Helmet: HTTP security headers
 *   - Rate limiting: chat (30/min), auth (10/min), global (100/min)
 *   - CORS: locked to FRONTEND_URL only
 *   - httpOnly cookies: tokens never touch browser JS
 *   - No plaintext token logging
 */

import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import cookieParser from 'cookie-parser';

import authRoutes from './routes/authRoutes.js';
import chatRoutes from './routes/chatRoutes.js';
import { loadPersistedTokens } from './tokenStore.js';

const app = express();
const PORT = process.env.PORT || 3000;
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

// ─── Security Middleware ───────────────────────────────────────────────────────

// HTTP security headers
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      connectSrc: ["'self'", 'https://mcp.swiggy.com', 'https://generativelanguage.googleapis.com'],
    },
  },
  crossOriginResourcePolicy: { policy: 'cross-origin' },
}));

// CORS — strictly limited to frontend origin
app.use(cors({
  origin: (origin, callback) => {
    // Allow requests with no origin (server-to-server, curl in dev)
    if (!origin || origin === FRONTEND_URL || !IS_PRODUCTION) {
      return callback(null, true);
    }
    callback(new Error(`CORS: Origin ${origin} not allowed`));
  },
  credentials: true, // Allow cookies
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

// ─── Rate Limiting ─────────────────────────────────────────────────────────────

// Global rate limit
const globalLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 100,
  message: { error: 'Too many requests, please slow down.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// Chat endpoint — more restrictive
const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 30,
  message: { error: 'Chat rate limit exceeded. Wait a moment before sending more messages.' },
  standardHeaders: true,
  legacyHeaders: false,
});

// Auth endpoints — very restrictive (prevent brute force)
const authLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  message: { error: 'Too many auth attempts. Please wait.' },
  standardHeaders: true,
  legacyHeaders: false,
});

app.use(globalLimiter);

// ─── Body Parsing ──────────────────────────────────────────────────────────────

app.use(express.json({ limit: '50kb' })); // Limit payload size
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());

// ─── Request Logging ──────────────────────────────────────────────────────────

app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    // Never log cookie values (contains session IDs)
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.path} ${res.statusCode} ${duration}ms`);
  });
  next();
});

// ─── Routes ────────────────────────────────────────────────────────────────────

app.use('/auth', authLimiter, authRoutes);
app.use('/api/chat', chatLimiter, chatRoutes);

// ─── Health Check ──────────────────────────────────────────────────────────────

app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    mode: process.env.SWIGGY_CLIENT_ID ? 'live' : 'mock',
    model: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
    swiggyServers: ['food', 'instamart', 'dineout'],
    version: '1.0.0',
  });
});

// ─── Error Handler ─────────────────────────────────────────────────────────────

app.use((err, req, res, next) => {
  console.error('[Server Error]', err.message);
  // Never expose stack traces in production
  const message = IS_PRODUCTION ? 'An internal error occurred' : err.message;
  res.status(err.status || 500).json({ error: message });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: `Route ${req.method} ${req.path} not found` });
});

// ─── Startup ───────────────────────────────────────────────────────────────────

async function startServer() {
  // Load any persisted sessions from previous runs
  loadPersistedTokens();

  app.listen(PORT, () => {
    console.log('\n');
    console.log('╔══════════════════════════════════════════════════════╗');
    console.log('║          🍊 SwiggyAssistant Backend Ready            ║');
    console.log('╠══════════════════════════════════════════════════════╣');
    console.log(`║  Server:    http://localhost:${PORT}                  ║`);
    console.log(`║  Frontend:  ${FRONTEND_URL.padEnd(40)} ║`);
    console.log(`║  Mode:      ${(process.env.SWIGGY_CLIENT_ID ? '🟢 LIVE (Swiggy MCP)' : '🟡 MOCK (Demo)').padEnd(40)} ║`);
    console.log(`║  LLM:       ${(process.env.GEMINI_MODEL || 'gemini-2.0-flash').padEnd(40)} ║`);
    console.log(`║  Gemini:    ${(process.env.GOOGLE_GENERATIVE_AI_API_KEY ? '✅ Configured' : '❌ NOT SET — add to .env').padEnd(40)} ║`);
    console.log('╠══════════════════════════════════════════════════════╣');
    console.log('║  Auth Endpoints:                                     ║');
    console.log('║    GET  /auth/login        Start OAuth flow          ║');
    console.log('║    GET  /auth/callback     OAuth redirect handler    ║');
    console.log('║    GET  /auth/status       Check auth state          ║');
    console.log('║    POST /auth/logout       Revoke session            ║');
    console.log('║    GET  /auth/mock-login   Dev mode (no credentials) ║');
    console.log('╚══════════════════════════════════════════════════════╝');
    
    if (!process.env.SWIGGY_CLIENT_ID) {
      console.log('\n⚠️  No SWIGGY_CLIENT_ID found — running in MOCK mode');
      console.log('   Apply at: https://mcp.swiggy.com/builders/access/\n');
    }
    
    if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
      console.log('❌ GOOGLE_GENERATIVE_AI_API_KEY is not set!');
      console.log('   Get your key at: https://aistudio.google.com/app/apikey');
      console.log('   Add it to backend/.env\n');
    }
  });
}

startServer().catch(err => {
  console.error('Fatal: Server failed to start:', err);
  process.exit(1);
});
