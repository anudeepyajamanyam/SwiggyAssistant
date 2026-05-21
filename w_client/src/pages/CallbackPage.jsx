// CallbackPage.jsx — OAuth callback handler
// Mounted at /callback — handles redirect from Swiggy OAuth
import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, XCircle, Loader2, ExternalLink } from 'lucide-react';

const ERROR_MESSAGES = {
  invalid_state:           'Security check failed (CSRF). Please try connecting again.',
  token_exchange_failed:   'Failed to exchange the authorization code. Please retry.',
  missing_params:          'Authorization was cancelled or incomplete.',
  access_denied:           'Access was denied by Swiggy.',
  init_failed:             'Could not start the authorization flow.',
};

export default function CallbackPage({ onAuthComplete }) {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [status, setStatus] = useState('loading'); // 'loading' | 'success' | 'error'
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const success = searchParams.get('success');
    const error = searchParams.get('error');
    const isMock = searchParams.get('mock');

    if (error) {
      setStatus('error');
      setErrorMsg(ERROR_MESSAGES[error] || `An error occurred: ${error}`);
      return;
    }

    if (success === 'true') {
      setStatus('success');
      onAuthComplete?.();
      
      // Redirect to chat after brief success display
      const timer = setTimeout(() => {
        navigate('/chat', { replace: true });
      }, isMock ? 800 : 1500);
      
      return () => clearTimeout(timer);
    }

    // Unexpected state
    setStatus('error');
    setErrorMsg('Unexpected callback state. Please try again.');
  }, [searchParams, navigate, onAuthComplete]);

  return (
    <div style={{
      minHeight: '100dvh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'var(--bg-base)',
      padding: 24,
    }}>
      <div className="card animate-fade-in" style={{
        maxWidth: 400,
        width: '100%',
        padding: 40,
        textAlign: 'center',
        boxShadow: 'var(--shadow-lg)',
      }}>
        {status === 'loading' && (
          <>
            <div style={{
              width: 64, height: 64, borderRadius: '50%',
              background: 'var(--swiggy-dim)',
              border: '1px solid var(--border-accent)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              margin: '0 auto 24px',
            }}>
              <Loader2 size={28} color="var(--swiggy)" style={{ animation: 'spin 1s linear infinite' }} />
            </div>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: 8, letterSpacing: '-0.02em' }}>
              Completing sign-in…
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', lineHeight: 1.6 }}>
              Exchanging authorization code for access token
            </p>
          </>
        )}

        {status === 'success' && (
          <>
            <div style={{
              width: 64, height: 64, borderRadius: '50%',
              background: 'rgba(34,197,94,0.1)',
              border: '1px solid rgba(34,197,94,0.2)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              margin: '0 auto 24px',
            }}>
              <CheckCircle2 size={28} color="var(--success)" />
            </div>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: 8, letterSpacing: '-0.02em' }}>
              Connected! 🎉
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', lineHeight: 1.6 }}>
              SwiggyAssistant is ready. Redirecting to chat…
            </p>

            {/* Progress bar */}
            <div style={{
              height: 3,
              background: 'var(--bg-overlay)',
              borderRadius: 'var(--radius-full)',
              overflow: 'hidden',
              marginTop: 24,
            }}>
              <div style={{
                height: '100%',
                background: 'linear-gradient(90deg, var(--swiggy), var(--swiggy-light))',
                borderRadius: 'var(--radius-full)',
                animation: 'grow-bar 1.5s var(--ease) forwards',
              }} />
            </div>
            <style>{`@keyframes grow-bar { from { width: 0% } to { width: 100% } }`}</style>
          </>
        )}

        {status === 'error' && (
          <>
            <div style={{
              width: 64, height: 64, borderRadius: '50%',
              background: 'rgba(239,68,68,0.1)',
              border: '1px solid rgba(239,68,68,0.2)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              margin: '0 auto 24px',
            }}>
              <XCircle size={28} color="var(--error)" />
            </div>
            <h2 style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: 8, letterSpacing: '-0.02em' }}>
              Authorization failed
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', lineHeight: 1.6, marginBottom: 24 }}>
              {errorMsg}
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                className="btn btn-primary"
                onClick={() => navigate('/', { replace: true })}
                style={{ width: '100%' }}
              >
                Try again
              </button>
              <a
                href="https://mcp.swiggy.com/builders/docs/start/authenticate/"
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-ghost"
                style={{ width: '100%', fontSize: '0.875rem' }}
              >
                <ExternalLink size={14} />
                Auth troubleshooting guide
              </a>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
