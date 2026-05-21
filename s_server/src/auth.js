/**
 * auth.js — OAuth 2.1 PKCE helpers for Swiggy MCP
 * 
 * Swiggy uses OAuth 2.1 with PKCE (S256 method).
 * Docs: https://mcp.swiggy.com/builders/docs/start/authenticate/
 * 
 * Endpoints (base: https://mcp.swiggy.com):
 *   GET  /auth/authorize   — Start the flow (user consent + OTP)
 *   POST /auth/token       — Exchange code for access token
 *   POST /auth/logout      — Revoke current session
 *   GET  /.well-known/oauth-authorization-server — RFC 8414 metadata
 */

import crypto from 'crypto';

const SWIGGY_BASE_URL = 'https://mcp.swiggy.com';

// ─── PKCE Helpers ─────────────────────────────────────────────────────────────

/**
 * Generates a cryptographically secure PKCE code verifier.
 * Length: 43-128 chars (base64url), we use 32 random bytes = 43 chars
 */
export function generateCodeVerifier() {
  return crypto.randomBytes(32).toString('base64url');
}

/**
 * Derives the PKCE code challenge from the verifier using S256 method.
 * S256: BASE64URL(SHA256(ASCII(code_verifier)))
 */
export function generateCodeChallenge(codeVerifier) {
  return crypto
    .createHash('sha256')
    .update(codeVerifier)
    .digest('base64url');
}

/**
 * Generates a random CSRF state token.
 */
export function generateState() {
  return crypto.randomBytes(16).toString('hex');
}

// ─── OAuth URL Builder ────────────────────────────────────────────────────────

/**
 * Builds the full Swiggy /auth/authorize URL with PKCE params.
 * 
 * @param {object} params
 * @param {string} params.clientId       - Your Swiggy client_id
 * @param {string} params.redirectUri    - Must exactly match allowlisted URI
 * @param {string} params.codeChallenge  - S256 challenge derived from verifier
 * @param {string} params.state          - CSRF token
 * @param {string} [params.scope]        - Space-separated scopes (default: all)
 */
export function buildAuthorizeUrl({ clientId, redirectUri, codeChallenge, state, scope = 'mcp:tools mcp:resources mcp:prompts' }) {
  const url = new URL(`${SWIGGY_BASE_URL}/auth/authorize`);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('code_challenge', codeChallenge);
  url.searchParams.set('code_challenge_method', 'S256');
  url.searchParams.set('state', state);
  url.searchParams.set('scope', scope);
  return url.toString();
}

// ─── Token Exchange ───────────────────────────────────────────────────────────

/**
 * Exchanges an authorization code for an access token.
 * POST /auth/token
 * 
 * @param {object} params
 * @param {string} params.code         - Authorization code from callback
 * @param {string} params.codeVerifier - Original PKCE verifier (not the challenge)
 * @param {string} params.clientId
 * @param {string} params.redirectUri
 * @returns {Promise<{access_token, token_type, expires_in, scope}>}
 */
export async function exchangeCodeForToken({ code, codeVerifier, clientId, redirectUri }) {
  const response = await fetch(`${SWIGGY_BASE_URL}/auth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      grant_type: 'authorization_code',
      code,
      code_verifier: codeVerifier,
      client_id: clientId,
      redirect_uri: redirectUri,
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Token exchange failed (${response.status}): ${err}`);
  }

  return response.json();
}

// ─── Token Revocation ─────────────────────────────────────────────────────────

/**
 * Revokes the current session (logout).
 * POST /auth/logout
 * 
 * @param {string} accessToken
 */
export async function revokeToken(accessToken) {
  const response = await fetch(`${SWIGGY_BASE_URL}/auth/logout`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
  });

  // 200 or 204 = success; other statuses are logged but not thrown
  if (!response.ok) {
    console.warn(`[Auth] Logout returned ${response.status} — token may already be expired.`);
  }
  return response.ok;
}

// ─── Token Validation ─────────────────────────────────────────────────────────

/**
 * Returns whether a stored token record is still valid.
 * Considers token expired if within 60 seconds of expiry (proactive refresh buffer).
 * 
 * @param {{access_token, expires_at}} tokenRecord
 */
export function isTokenValid(tokenRecord) {
  if (!tokenRecord?.access_token) return false;
  const BUFFER_MS = 60 * 1000; // 60 second buffer
  return Date.now() < (tokenRecord.expires_at - BUFFER_MS);
}

// ─── OAuth Server Metadata ────────────────────────────────────────────────────

/**
 * Fetches the OAuth server metadata (RFC 8414).
 * Useful for discovering endpoints dynamically.
 */
export async function getOAuthMetadata() {
  const response = await fetch(`${SWIGGY_BASE_URL}/.well-known/oauth-authorization-server`);
  if (!response.ok) throw new Error('Failed to fetch OAuth metadata');
  return response.json();
}

export const SWIGGY_MCP_SERVERS = {
  food:      `${SWIGGY_BASE_URL}/food`,
  instamart: `${SWIGGY_BASE_URL}/im`,
  dineout:   `${SWIGGY_BASE_URL}/dineout`,
};
