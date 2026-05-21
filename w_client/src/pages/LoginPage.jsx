// LoginPage.jsx — OAuth Connect Landing Page
import React, { useState, useEffect } from 'react';
import { ShoppingBag, Utensils, CalendarCheck, Shield, Zap, ExternalLink, ChevronRight, Lock, Sparkles } from 'lucide-react';

const FEATURES = [
  {
    icon: <Utensils size={22} />,
    color: '#FF5200',
    title: 'Food Delivery',
    desc: 'Order from 500k+ restaurants with AI picking the best options for you.',
  },
  {
    icon: <ShoppingBag size={22} />,
    color: '#FF8C00',
    title: 'Instamart Groceries',
    desc: '10-minute grocery delivery. Never run out of essentials again.',
  },
  {
    icon: <CalendarCheck size={22} />,
    color: '#8B5CF6',
    title: 'Dineout Reservations',
    desc: 'Discover restaurants and book tables — no phone calls needed.',
  },
];

const SCOPES = [
  { icon: <Utensils size={14} />, label: 'Food delivery tools' },
  { icon: <ShoppingBag size={14} />, label: 'Instamart grocery tools' },
  { icon: <CalendarCheck size={14} />, label: 'Dineout table booking' },
];

export default function LoginPage() {
  const [config, setConfig] = useState(null);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    fetch('/auth/config')
      .then(r => r.json())
      .then(setConfig)
      .catch(() => setConfig({ mode: 'mock', loginUrl: '/auth/mock-login' }));
  }, []);

  const handleConnect = () => {
    setIsLoading(true);
    window.location.href = config?.loginUrl || '/auth/mock-login';
  };

  const isMock = config?.mode === 'mock';

  return (
    <div style={{
      minHeight: '100dvh',
      display: 'flex',
      flexDirection: 'column',
      background: 'var(--bg-base)',
      position: 'relative',
      overflow: 'hidden',
    }}>
      {/* Background gradient orbs */}
      <div style={{
        position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 0,
      }}>
        <div style={{
          position: 'absolute', top: '-15%', left: '50%', transform: 'translateX(-50%)',
          width: 700, height: 700,
          background: 'radial-gradient(circle, rgba(255,82,0,0.06) 0%, transparent 70%)',
          borderRadius: '50%',
        }} />
        <div style={{
          position: 'absolute', bottom: '-10%', right: '-10%',
          width: 500, height: 500,
          background: 'radial-gradient(circle, rgba(139,92,246,0.05) 0%, transparent 70%)',
          borderRadius: '50%',
        }} />
      </div>

      {/* Main content */}
      <div style={{
        flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center',
        justifyContent: 'center', padding: '40px 24px', position: 'relative', zIndex: 1,
      }}>

        {/* Logo */}
        <div className="animate-fade-in animate-float" style={{ marginBottom: 32, textAlign: 'center' }}>
          <div style={{
            width: 80, height: 80, borderRadius: 24,
            background: 'linear-gradient(135deg, #FF5200 0%, #FF8C00 100%)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            margin: '0 auto 20px',
            boxShadow: '0 0 0 1px rgba(255,82,0,0.3), 0 20px 40px rgba(255,82,0,0.25)',
          }}>
            <Sparkles size={36} color="white" />
          </div>
          <h1 style={{ fontSize: '2.5rem', fontWeight: 900, letterSpacing: '-0.03em', marginBottom: 8 }}>
            <span className="gradient-text">SwiggyAssistant</span>
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '1.0625rem', maxWidth: 380, margin: '0 auto', lineHeight: 1.6 }}>
            Your AI concierge for food, groceries, and dining — powered by Google Gemini + Swiggy MCP
          </p>
        </div>

        {/* Feature cards */}
        <div className="animate-fade-in" style={{
          display: 'flex', flexWrap: 'wrap', gap: 12, justifyContent: 'center',
          maxWidth: 720, marginBottom: 40,
          animationDelay: '0.1s',
        }}>
          {FEATURES.map((f, i) => (
            <div key={i} className="card-glass" style={{
              padding: '16px 20px',
              display: 'flex', gap: 14, alignItems: 'flex-start',
              width: 220, flexShrink: 0,
              transition: 'all 0.2s var(--ease)',
              cursor: 'default',
            }}
              onMouseEnter={e => e.currentTarget.style.borderColor = `${f.color}44`}
              onMouseLeave={e => e.currentTarget.style.borderColor = 'var(--border)'}
            >
              <div style={{
                width: 40, height: 40, borderRadius: 10,
                background: `${f.color}15`,
                border: `1px solid ${f.color}25`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                flexShrink: 0, color: f.color,
              }}>
                {f.icon}
              </div>
              <div>
                <p style={{ fontWeight: 700, fontSize: '0.875rem', marginBottom: 4 }}>{f.title}</p>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.8125rem', lineHeight: 1.5 }}>{f.desc}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Auth card */}
        <div className="animate-fade-in card" style={{
          maxWidth: 420, width: '100%',
          padding: '28px',
          animationDelay: '0.2s',
          boxShadow: 'var(--shadow-lg), 0 0 0 1px var(--border)',
        }}>
          {/* Mode badge */}
          {isMock && (
            <div className="badge badge-orange" style={{ marginBottom: 16, fontSize: '0.75rem' }}>
              <Zap size={11} /> Demo Mode — No API keys needed
            </div>
          )}

          <h2 style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: 6, letterSpacing: '-0.02em' }}>
            {isMock ? 'Try the demo' : 'Connect with Swiggy'}
          </h2>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.875rem', marginBottom: 24, lineHeight: 1.6 }}>
            {isMock
              ? 'Explore SwiggyAssistant with simulated data. No signup required.'
              : 'Authorize via Swiggy OAuth 2.1 (phone + OTP). Secure, no password stored.'}
          </p>

          {/* Scopes */}
          {!isMock && (
            <div style={{
              background: 'var(--bg-overlay)',
              borderRadius: 'var(--radius-md)',
              padding: '14px 16px',
              marginBottom: 20,
              border: '1px solid var(--border)',
            }}>
              <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>
                Permissions requested
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {SCOPES.map((s, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, color: 'var(--text-secondary)', fontSize: '0.8125rem' }}>
                    <span style={{ color: 'var(--swiggy)' }}>{s.icon}</span>
                    {s.label}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* CTA */}
          <button
            className="btn btn-primary"
            onClick={handleConnect}
            disabled={isLoading || !config}
            style={{ width: '100%', height: 48, fontSize: '1rem' }}
            id="connect-button"
          >
            {isLoading ? (
              <>
                <div style={{ width: 18, height: 18, border: '2px solid rgba(255,255,255,0.3)', borderTopColor: 'white', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
                Connecting...
              </>
            ) : (
              <>
                {isMock ? <Zap size={18} /> : <Lock size={18} />}
                {isMock ? 'Start Demo' : 'Connect with Swiggy'}
                <ChevronRight size={16} style={{ marginLeft: 'auto' }} />
              </>
            )}
          </button>

          {!isMock && (
            <p style={{ textAlign: 'center', marginTop: 14, fontSize: '0.8125rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
              <Shield size={12} />
              OAuth 2.1 + PKCE — your credentials stay with Swiggy
            </p>
          )}

          {isMock && (
            <p style={{ textAlign: 'center', marginTop: 14, fontSize: '0.8125rem', color: 'var(--text-muted)' }}>
              Have credentials?{' '}
              <a href="https://mcp.swiggy.com/builders/access/" target="_blank" rel="noopener noreferrer">
                Apply for access →
              </a>
            </p>
          )}
        </div>

        {/* Footer note */}
        <p className="animate-fade-in" style={{
          marginTop: 24, fontSize: '0.8125rem', color: 'var(--text-muted)',
          display: 'flex', alignItems: 'center', gap: 6,
          animationDelay: '0.3s',
        }}>
          <ExternalLink size={12} />
          Powered by{' '}
          <a href="https://mcp.swiggy.com/builders/" target="_blank" rel="noopener noreferrer">
            Swiggy Builders Club MCP
          </a>
          {' '}&amp;{' '}
          <a href="https://aistudio.google.com/" target="_blank" rel="noopener noreferrer">
            Google Gemini
          </a>
        </p>
      </div>
    </div>
  );
}
