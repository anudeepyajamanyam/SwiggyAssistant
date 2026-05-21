/**
 * authRoutes.js — OAuth 2.1 PKCE auth routes
 * 
 * Routes:
 *   GET  /auth/login     — Start OAuth flow (generates PKCE + redirects to Swiggy)
 *   GET  /auth/callback  — Handle Swiggy OAuth redirect (exchange code for token)
 *   GET  /auth/status    — Check auth state for a session (no token in response)
 *   POST /auth/logout    — Revoke token + clear session
 *   GET  /auth/mock-login — Skip OAuth in dev mode (when no client_id configured)
 */

import { Router } from 'express';
import crypto from 'crypto';
import {
  generateCodeVerifier,
  generateCodeChallenge,
  generateState,
  buildAuthorizeUrl,
  exchangeCodeForToken,
  revokeToken,
} from '../auth.js';
import {
  storePkceState,
  consumePkceState,
  storeToken,
  deleteToken,
  hasValidToken,
  getTokenStatus,
} from '../tokenStore.js';

const router = Router();

const SWIGGY_CLIENT_ID = process.env.SWIGGY_CLIENT_ID;
const SWIGGY_REDIRECT_URI = process.env.SWIGGY_REDIRECT_URI || 'http://localhost:3000/auth/callback';
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';
const IS_MOCK_MODE = !SWIGGY_CLIENT_ID;

// ─── GET /auth/login ──────────────────────────────────────────────────────────
// Initiates OAuth 2.1 PKCE flow. Generates verifier + challenge, stores state,
// and redirects user's browser to Swiggy's consent + OTP page.

router.get('/login', (req, res) => {
  if (IS_MOCK_MODE) {
    // No client_id: tell frontend to use mock-login instead
    return res.json({
      mode: 'mock',
      message: 'No SWIGGY_CLIENT_ID configured. Use /auth/mock-login for demo mode.',
      mockLoginUrl: '/auth/mock-login',
    });
  }

  try {
    // 1. Generate PKCE pair
    const codeVerifier = generateCodeVerifier();
    const codeChallenge = generateCodeChallenge(codeVerifier);

    // 2. Generate CSRF state token
    const state = generateState();

    // 3. Store verifier server-side, keyed by state
    storePkceState(state, codeVerifier);

    // 4. Build authorization URL
    const authorizeUrl = buildAuthorizeUrl({
      clientId: SWIGGY_CLIENT_ID,
      redirectUri: SWIGGY_REDIRECT_URI,
      codeChallenge,
      state,
      scope: 'mcp:tools mcp:resources mcp:prompts',
    });

    console.log(`[Auth] Initiating OAuth flow — state: ${state.slice(0, 8)}...`);

    // 5. Redirect user to Swiggy consent UI (phone + OTP)
    res.redirect(authorizeUrl);
  } catch (err) {
    console.error('[Auth] Login initiation failed:', err.message);
    res.redirect(`${FRONTEND_URL}/auth-error?reason=init_failed`);
  }
});

// ─── GET /auth/callback ───────────────────────────────────────────────────────
// Swiggy redirects here after user completes phone + OTP consent.
// Validates state (CSRF), exchanges code for token, stores token, redirects to chat.

router.get('/callback', async (req, res) => {
  const { code, state, error } = req.query;

  // OAuth error response from Swiggy
  if (error) {
    console.error(`[Auth] OAuth error from Swiggy: ${error}`);
    return res.redirect(`${FRONTEND_URL}/callback?error=${encodeURIComponent(error)}`);
  }

  if (!code || !state) {
    console.error('[Auth] Callback missing code or state');
    return res.redirect(`${FRONTEND_URL}/callback?error=missing_params`);
  }

  try {
    // 1. Validate CSRF state and retrieve + consume PKCE verifier (single-use)
    const codeVerifier = consumePkceState(state);
    if (!codeVerifier) {
      console.error(`[Auth] Invalid or expired state: ${state.slice(0, 8)}...`);
      return res.redirect(`${FRONTEND_URL}/callback?error=invalid_state`);
    }

    // 2. Exchange authorization code for access token
    console.log(`[Auth] Exchanging code for token...`);
    const tokenData = await exchangeCodeForToken({
      code,
      codeVerifier,
      clientId: SWIGGY_CLIENT_ID,
      redirectUri: SWIGGY_REDIRECT_URI,
    });

    // 3. Create a session ID for this user
    const sessionId = crypto.randomBytes(16).toString('hex');

    // 4. Securely store token server-side
    storeToken(sessionId, tokenData);

    // 5. Set session ID as an httpOnly cookie (token never touches frontend)
    res.cookie('swiggy_session', sessionId, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: tokenData.expires_in * 1000,
      path: '/',
    });

    console.log(`[Auth] ✅ OAuth complete — session ${sessionId.slice(0, 8)}...`);
    
    // 6. Redirect frontend to chat page
    res.redirect(`${FRONTEND_URL}/callback?success=true`);

  } catch (err) {
    console.error('[Auth] Token exchange failed:', err.message);
    res.redirect(`${FRONTEND_URL}/callback?error=token_exchange_failed`);
  }
});

// ─── GET /auth/status ─────────────────────────────────────────────────────────
// Returns auth status for the current session. No token value ever returned.

router.get('/status', (req, res) => {
  const sessionId = req.cookies?.swiggy_session;
  
  if (!sessionId) {
    return res.json({ authenticated: false, mode: IS_MOCK_MODE ? 'mock' : 'real' });
  }

  const status = getTokenStatus(sessionId);
  return res.json({
    ...status,
    mode: IS_MOCK_MODE ? 'mock' : 'real',
    sessionId: sessionId.slice(0, 8) + '...', // Partial for debugging
  });
});

// ─── POST /auth/logout ────────────────────────────────────────────────────────
// Revokes the Swiggy access token and clears the session.

router.post('/logout', async (req, res) => {
  const sessionId = req.cookies?.swiggy_session;

  if (sessionId) {
    const { getToken } = await import('../tokenStore.js');
    const record = getToken(sessionId);
    
    if (record?.access_token && !IS_MOCK_MODE) {
      try {
        await revokeToken(record.access_token);
      } catch (e) {
        console.warn('[Auth] Logout revocation failed:', e.message);
      }
    }
    
    deleteToken(sessionId);
  }

  res.clearCookie('swiggy_session', { path: '/' });
  res.json({ success: true, message: 'Logged out successfully' });
});

// ─── GET /auth/mock-login ─────────────────────────────────────────────────────
// Development-only: Creates a fake session without real OAuth.
// Only available when SWIGGY_CLIENT_ID is not configured.

router.get('/mock-login', (req, res) => {
  if (!IS_MOCK_MODE && process.env.NODE_ENV === 'production') {
    return res.status(403).json({ error: 'Mock login not available in production' });
  }

  const sessionId = crypto.randomBytes(16).toString('hex');
  
  // Store a mock "token" record
  storeToken(sessionId, {
    access_token: `mock_token_${sessionId}`,
    token_type: 'Bearer',
    expires_in: 432000, // 5 days
    scope: 'mcp:tools mcp:resources mcp:prompts',
  });

  res.cookie('swiggy_session', sessionId, {
    httpOnly: true,
    secure: false,
    sameSite: 'lax',
    maxAge: 432000 * 1000,
    path: '/',
  });

  console.log(`[Auth] Mock login — session ${sessionId.slice(0, 8)}...`);
  res.redirect(`${FRONTEND_URL}/callback?success=true&mock=true`);
});

// ─── GET /auth/config ─────────────────────────────────────────────────────────
// Returns public configuration info for the frontend.

router.get('/config', (req, res) => {
  res.json({
    mode: IS_MOCK_MODE ? 'mock' : 'real',
    hasClientId: !IS_MOCK_MODE,
    loginUrl: IS_MOCK_MODE ? '/auth/mock-login' : '/auth/login',
    swiggyServers: ['food', 'instamart', 'dineout'],
    docsUrl: 'https://mcp.swiggy.com/builders/docs/start/authenticate/',
  });
});

export default router;
