// useAuth.js — Auth state hook (singleton via module-level cache)
import { useState, useEffect, useCallback, useRef } from 'react';

// Module-level cache to prevent duplicate requests when multiple
// components mount useAuth simultaneously (App + ProtectedRoute + ChatPage)
let _cachedPromise = null;
let _lastFetchTime = 0;
const DEBOUNCE_MS = 2000;

export function useAuth() {
  const [authState, setAuthState] = useState({
    loading: true,
    authenticated: false,
    mode: 'unknown', // 'mock' | 'real'
    expiresInSeconds: null,
  });
  const mountedRef = useRef(true);

  const checkStatus = useCallback(async () => {
    const now = Date.now();

    // Debounce: reuse in-flight or recent request
    if (_cachedPromise && (now - _lastFetchTime) < DEBOUNCE_MS) {
      try {
        const data = await _cachedPromise;
        if (mountedRef.current) {
          setAuthState({
            loading: false,
            authenticated: data.authenticated || false,
            mode: data.mode || 'mock',
            expiresInSeconds: data.expires_in_seconds || null,
            connectedAt: data.connected_at || null,
          });
        }
      } catch {
        if (mountedRef.current) {
          setAuthState({ loading: false, authenticated: false, mode: 'unknown', expiresInSeconds: null });
        }
      }
      return;
    }

    // New request
    _lastFetchTime = now;
    _cachedPromise = fetch('/auth/status', { credentials: 'include' })
      .then(res => {
        if (!res.ok) throw new Error('Status check failed');
        return res.json();
      });

    try {
      const data = await _cachedPromise;
      if (mountedRef.current) {
        setAuthState({
          loading: false,
          authenticated: data.authenticated || false,
          mode: data.mode || 'mock',
          expiresInSeconds: data.expires_in_seconds || null,
          connectedAt: data.connected_at || null,
        });
      }
    } catch {
      if (mountedRef.current) {
        setAuthState({ loading: false, authenticated: false, mode: 'unknown', expiresInSeconds: null });
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    checkStatus();
    return () => { mountedRef.current = false; };
  }, [checkStatus]);

  const logout = useCallback(async () => {
    try {
      await fetch('/auth/logout', { method: 'POST', credentials: 'include' });
    } catch { /* ignore */ }
    _cachedPromise = null; // Clear cache on logout
    setAuthState(prev => ({ loading: false, authenticated: false, mode: prev.mode, expiresInSeconds: null }));
  }, []);

  const startMockLogin = useCallback(() => {
    window.location.href = '/auth/mock-login';
  }, []);

  const startRealLogin = useCallback(() => {
    window.location.href = '/auth/login';
  }, []);

  return { ...authState, checkStatus, logout, startMockLogin, startRealLogin };
}
