// SettingsPanel.jsx — Backend config + auth status panel
import React, { useState } from 'react';
import { X, Settings, Wifi, WifiOff, LogOut, ExternalLink, Key, Copy, CheckCheck } from 'lucide-react';

export default function SettingsPanel({ onClose, authState, onLogout, connectionMode }) {
  const [copied, setCopied] = useState(false);

  const copyEnvSnippet = () => {
    navigator.clipboard.writeText(
      'GOOGLE_GENERATIVE_AI_API_KEY=your_key_here\nSWIGGY_CLIENT_ID=your_client_id\nSWIGGY_REDIRECT_URI=http://localhost:3000/auth/callback'
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      className="animate-slide-down"
      style={{
        background: 'var(--bg-overlay)',
        borderBottom: '1px solid var(--border)',
        padding: '20px 24px',
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <h3 style={{ fontSize: '0.9375rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Settings size={16} color="var(--swiggy)" />
          Settings & Configuration
        </h3>
        <button
          onClick={onClose}
          className="btn btn-icon btn-ghost"
          style={{ width: 32, height: 32 }}
        >
          <X size={16} />
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>

        {/* Connection status */}
        <div className="card" style={{ padding: 16 }}>
          <p style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)', marginBottom: 12 }}>
            Connection Status
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <StatusRow
              label="Backend"
              value={connectionMode === 'offline' ? 'Offline (Demo)' : connectionMode === 'mock' ? 'Connected (Mock)' : 'Connected (Live)'}
              ok={connectionMode !== 'offline'}
            />
            <StatusRow
              label="Swiggy MCP"
              value={authState.mode === 'real' && authState.authenticated ? 'Live' : 'Mock Mode'}
              ok={authState.mode === 'real' && authState.authenticated}
            />
            <StatusRow
              label="Auth"
              value={authState.authenticated ? `Active` : 'Not authenticated'}
              ok={authState.authenticated}
            />
          </div>
        </div>

        {/* Setup guide */}
        <div className="card" style={{ padding: 16 }}>
          <p style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)', marginBottom: 12 }}>
            Quick Setup
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <SetupStep
              number="1"
              text="Get Gemini API key"
              link="https://aistudio.google.com/app/apikey"
              done={connectionMode !== 'offline'}
            />
            <SetupStep
              number="2"
              text="Apply for Swiggy client_id"
              link="https://mcp.swiggy.com/builders/access/"
              done={authState.mode === 'real'}
            />
            <SetupStep
              number="3"
              text="Add keys to backend/.env"
              done={connectionMode === 'live'}
            />
          </div>

          <button
            onClick={copyEnvSnippet}
            className="btn btn-ghost"
            style={{ marginTop: 12, width: '100%', fontSize: '0.8125rem', gap: 6, height: 34, borderRadius: 'var(--radius-sm)' }}
          >
            {copied ? <CheckCheck size={14} /> : <Copy size={14} />}
            {copied ? 'Copied!' : 'Copy .env template'}
          </button>
        </div>

        {/* Auth actions */}
        <div className="card" style={{ padding: 16 }}>
          <p style={{ fontSize: '0.75rem', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: 'var(--text-muted)', marginBottom: 12 }}>
            Authentication
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <a
              href="https://mcp.swiggy.com/builders/docs/start/authenticate/"
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-ghost"
              style={{ fontSize: '0.8125rem', height: 36, borderRadius: 'var(--radius-sm)' }}
            >
              <ExternalLink size={13} />
              OAuth 2.1 PKCE Docs
            </a>
            {authState.authenticated && (
              <button
                onClick={onLogout}
                className="btn btn-ghost"
                style={{ fontSize: '0.8125rem', height: 36, borderRadius: 'var(--radius-sm)', color: 'var(--error)', borderColor: 'rgba(239,68,68,0.2)' }}
              >
                <LogOut size={13} />
                Logout
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function StatusRow({ label, value, ok }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <span style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>{label}</span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <div className={`status-dot ${ok ? 'online' : 'offline'}`} />
        <span style={{ fontSize: '0.8125rem', color: ok ? 'var(--success)' : 'var(--swiggy)', fontWeight: 500 }}>
          {value}
        </span>
      </div>
    </div>
  );
}

function SetupStep({ number, text, link, done }) {
  const content = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
      <span style={{
        width: 20, height: 20, borderRadius: '50%',
        background: done ? 'var(--success)' : 'var(--bg-input)',
        border: done ? 'none' : '1px solid var(--border)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: '0.6875rem', fontWeight: 700, flexShrink: 0,
        color: done ? 'white' : 'var(--text-muted)',
      }}>
        {done ? '✓' : number}
      </span>
      <span style={{ fontSize: '0.8125rem', color: done ? 'var(--text-secondary)' : 'var(--text-primary)', textDecoration: done ? 'line-through' : 'none' }}>
        {text}
      </span>
      {link && <ExternalLink size={11} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />}
    </div>
  );

  if (link) {
    return <a href={link} target="_blank" rel="noopener noreferrer" style={{ color: 'inherit' }}>{content}</a>;
  }
  return content;
}
