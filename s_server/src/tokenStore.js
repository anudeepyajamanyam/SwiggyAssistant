/**
 * tokenStore.js — In-memory token storage with file-based persistence
 * 
 * Security principles:
 * - Tokens NEVER logged to disk in plaintext
 * - Tokens NEVER exposed in API responses beyond auth endpoints
 * - expires_at stored alongside token for proactive expiry detection
 * - State/verifier map is ephemeral (per-process memory only)
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TOKEN_FILE = path.join(__dirname, '..', '.tokens.json'); // gitignored

// ─── In-Memory Stores ─────────────────────────────────────────────────────────

// Stores: sessionId → { access_token, expires_at, scope, connected_at }
const tokenMap = new Map();

// PKCE in-flight store: state → { codeVerifier, createdAt }
// These are ephemeral and never persisted to disk
const pkceStateMap = new Map();

const PKCE_TTL_MS = 5 * 60 * 1000; // 5 minutes — OAuth code lifetime

// ─── Token Operations ─────────────────────────────────────────────────────────

/**
 * Store an access token for a session.
 * @param {string} sessionId
 * @param {object} tokenData - { access_token, token_type, expires_in, scope }
 */
export function storeToken(sessionId, tokenData) {
  const record = {
    access_token: tokenData.access_token,
    token_type: tokenData.token_type || 'Bearer',
    scope: tokenData.scope || 'mcp:tools',
    expires_at: Date.now() + (tokenData.expires_in * 1000),
    connected_at: Date.now(),
  };
  tokenMap.set(sessionId, record);
  persistTokens(); // async persist
  console.log(`[TokenStore] Stored token for session ${sessionId.slice(0, 8)}... (expires in ${Math.round(tokenData.expires_in / 3600)}h)`);
}

/**
 * Retrieve the token record for a session.
 * @param {string} sessionId
 * @returns {{ access_token, expires_at, scope } | undefined}
 */
export function getToken(sessionId) {
  return tokenMap.get(sessionId);
}

/**
 * Delete the token record for a session (logout).
 * @param {string} sessionId
 */
export function deleteToken(sessionId) {
  const had = tokenMap.delete(sessionId);
  if (had) persistTokens();
  return had;
}

/**
 * Check if a session has a valid (non-expired) token.
 * @param {string} sessionId
 */
export function hasValidToken(sessionId) {
  const record = tokenMap.get(sessionId);
  if (!record) return false;
  const BUFFER_MS = 60 * 1000;
  return Date.now() < (record.expires_at - BUFFER_MS);
}

/**
 * Returns a safe status object (no actual token value).
 * @param {string} sessionId
 */
export function getTokenStatus(sessionId) {
  const record = tokenMap.get(sessionId);
  if (!record) return { authenticated: false };
  const isValid = Date.now() < (record.expires_at - 60000);
  return {
    authenticated: isValid,
    scope: record.scope,
    expires_in_seconds: Math.max(0, Math.round((record.expires_at - Date.now()) / 1000)),
    connected_at: record.connected_at,
  };
}

// ─── PKCE State Operations ────────────────────────────────────────────────────

/**
 * Store a PKCE verifier keyed by state.
 * State is the CSRF protection token sent in /authorize.
 * @param {string} state
 * @param {string} codeVerifier
 */
export function storePkceState(state, codeVerifier) {
  pkceStateMap.set(state, { codeVerifier, createdAt: Date.now() });
  // Clean up old states
  cleanExpiredPkceStates();
}

/**
 * Retrieve and CONSUME a PKCE verifier by state.
 * Single-use: deletes after retrieval.
 * @param {string} state
 * @returns {string | null} codeVerifier
 */
export function consumePkceState(state) {
  const entry = pkceStateMap.get(state);
  if (!entry) return null;
  
  // Check TTL
  if (Date.now() - entry.createdAt > PKCE_TTL_MS) {
    pkceStateMap.delete(state);
    console.warn(`[TokenStore] PKCE state ${state.slice(0, 8)}... expired`);
    return null;
  }
  
  pkceStateMap.delete(state); // Single-use consumption
  return entry.codeVerifier;
}

function cleanExpiredPkceStates() {
  const now = Date.now();
  for (const [state, entry] of pkceStateMap.entries()) {
    if (now - entry.createdAt > PKCE_TTL_MS) {
      pkceStateMap.delete(state);
    }
  }
}

// ─── Persistence ─────────────────────────────────────────────────────────────

/**
 * Persist tokens to disk (encrypted-adjacent: file is gitignored, not logged).
 * NEVER log the actual token values.
 */
async function persistTokens() {
  try {
    // Only persist non-expired tokens
    const toSave = {};
    for (const [id, record] of tokenMap.entries()) {
      if (Date.now() < record.expires_at) {
        toSave[id] = record;
      }
    }
    fs.writeFileSync(TOKEN_FILE, JSON.stringify(toSave, null, 2), { mode: 0o600 });
  } catch (err) {
    // Non-fatal: tokens still work from memory
    console.warn('[TokenStore] Could not persist tokens:', err.message);
  }
}

/**
 * Load persisted tokens from disk on startup.
 */
export function loadPersistedTokens() {
  try {
    if (!fs.existsSync(TOKEN_FILE)) return;
    const data = JSON.parse(fs.readFileSync(TOKEN_FILE, 'utf8'));
    let loaded = 0;
    for (const [id, record] of Object.entries(data)) {
      // Only load non-expired tokens
      if (Date.now() < record.expires_at) {
        tokenMap.set(id, record);
        loaded++;
      }
    }
    if (loaded > 0) {
      console.log(`[TokenStore] Restored ${loaded} valid session(s) from disk`);
    }
  } catch (err) {
    console.warn('[TokenStore] Could not load persisted tokens:', err.message);
  }
}

export function getAllSessionIds() {
  return Array.from(tokenMap.keys());
}
