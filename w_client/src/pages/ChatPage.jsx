// ChatPage.jsx — Main chat interface
import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Send, Bot, Settings, Mic, MicOff, Trash2, Wifi, WifiOff, Zap, LogOut, Sparkles
} from 'lucide-react';
import ChatMessage from '../components/ChatMessage.jsx';
import SettingsPanel from '../components/SettingsPanel.jsx';
import { useChat } from '../hooks/useChat.js';
import { useAuth } from '../hooks/useAuth.js';

const QUICK_PROMPTS = [
  { emoji: '🤧', label: 'Feeling sick', text: "I'm feeling sick and need some medicine and hot soup" },
  { emoji: '🍔', label: 'Order food', text: 'Search for restaurants near me for dinner' },
  { emoji: '🛒', label: 'Groceries', text: 'I need milk, eggs, and bread from Instamart' },
  { emoji: '🍽️', label: 'Book table', text: 'Book a table for 2 tonight at a nice restaurant' },
];

export default function ChatPage() {
  const navigate = useNavigate();
  const authState = useAuth();
  const { messages, isProcessing, connectionMode, sendMessage, clearMessages } = useChat(authState.authenticated);

  const [inputText, setInputText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showQuickPrompts, setShowQuickPrompts] = useState(true);

  const chatEndRef = useRef(null);
  const inputRef = useRef(null);
  const recognitionRef = useRef(null);

  // Auto scroll to latest message
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isProcessing]);

  // Hide quick prompts after first user message
  useEffect(() => {
    if (messages.filter(m => m.role === 'user').length > 0) {
      setShowQuickPrompts(false);
    }
  }, [messages]);

  // Voice recognition
  const startListening = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert('Voice input is not supported in this browser. Try Chrome.');
      return;
    }

    const recognition = new SpeechRecognition();
    recognitionRef.current = recognition;
    recognition.lang = 'en-IN';
    recognition.continuous = false;
    recognition.interimResults = false;

    recognition.onstart = () => setIsListening(true);
    recognition.onresult = (e) => {
      const transcript = e.results[0][0].transcript;
      setInputText(transcript);
      setIsListening(false);
    };
    recognition.onerror = () => setIsListening(false);
    recognition.onend = () => setIsListening(false);
    recognition.start();
  };

  const stopListening = () => {
    recognitionRef.current?.stop();
    setIsListening(false);
  };

  const handleSend = async (e) => {
    e?.preventDefault();
    const text = inputText.trim();
    if (!text || isProcessing) return;
    setInputText('');
    inputRef.current?.focus();
    await sendMessage(text);
  };

  const handleQuickPrompt = (prompt) => {
    setInputText(prompt.text);
    inputRef.current?.focus();
  };

  const handleLogout = async () => {
    await authState.logout();
    navigate('/', { replace: true });
  };

  const statusColor = {
    live: 'var(--success)',
    mock: 'var(--swiggy)',
    offline: 'var(--text-muted)',
  }[connectionMode] || 'var(--text-muted)';

  const statusLabel = {
    live: 'Live',
    mock: 'Mock',
    offline: 'Offline',
  }[connectionMode] || '…';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100dvh', background: 'var(--bg-base)' }}>

      {/* ── Header ──────────────────────────────────────────────────── */}
      <header style={{
        background: 'rgba(17,17,19,0.85)',
        backdropFilter: 'blur(20px)',
        borderBottom: '1px solid var(--border)',
        padding: '0 16px',
        height: 60,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexShrink: 0,
        position: 'sticky',
        top: 0,
        zIndex: 10,
      }}>
        {/* Left: logo */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            width: 34, height: 34, borderRadius: 10,
            background: 'linear-gradient(135deg, #FF5200, #FF8C00)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            boxShadow: '0 0 0 1px rgba(255,82,0,0.3)',
          }}>
            <Sparkles size={17} color="white" />
          </div>
          <div>
            <p style={{ fontWeight: 800, fontSize: '0.9375rem', lineHeight: 1.2, letterSpacing: '-0.02em' }}>
              SwiggyAssistant
            </p>
            <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 1 }}>
              <div style={{ width: 6, height: 6, borderRadius: '50%', background: statusColor, boxShadow: `0 0 4px ${statusColor}` }} />
              <span style={{ fontSize: '0.6875rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                Gemini · Swiggy MCP · {statusLabel}
              </span>
            </div>
          </div>
        </div>

        {/* Right: actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            className="btn btn-icon btn-ghost"
            onClick={clearMessages}
            title="Clear chat"
            style={{ width: 36, height: 36 }}
          >
            <Trash2 size={16} />
          </button>
          <button
            className="btn btn-icon btn-ghost"
            onClick={() => setShowSettings(s => !s)}
            title="Settings"
            style={{ width: 36, height: 36, color: showSettings ? 'var(--swiggy)' : undefined }}
          >
            <Settings size={16} />
          </button>
        </div>
      </header>

      {/* ── Settings Panel ────────────────────────────────────────── */}
      {showSettings && (
        <SettingsPanel
          onClose={() => setShowSettings(false)}
          authState={authState}
          onLogout={handleLogout}
          connectionMode={connectionMode}
        />
      )}

      {/* ── Chat Area ─────────────────────────────────────────────── */}
      <div className="scroll-area" style={{ flex: 1, padding: '24px 16px', display: 'flex', flexDirection: 'column' }}>
        <div style={{ maxWidth: 720, width: '100%', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 20, flex: 1 }}>

          {messages.map(msg => (
            <ChatMessage key={msg.id} message={msg} />
          ))}

          {/* Quick prompt chips — shown on first load */}
          {showQuickPrompts && (
            <div className="animate-fade-in" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: 'center', paddingTop: 8 }}>
              {QUICK_PROMPTS.map((p) => (
                <button
                  key={p.label}
                  className="btn btn-ghost"
                  onClick={() => handleQuickPrompt(p)}
                  style={{ fontSize: '0.8125rem', height: 36, borderRadius: 'var(--radius-full)', gap: 6, padding: '0 14px' }}
                >
                  <span>{p.emoji}</span> {p.label}
                </button>
              ))}
            </div>
          )}

          <div ref={chatEndRef} style={{ height: 4 }} />
        </div>
      </div>

      {/* ── Input Area ────────────────────────────────────────────── */}
      <div style={{
        background: 'rgba(17,17,19,0.9)',
        backdropFilter: 'blur(20px)',
        borderTop: '1px solid var(--border)',
        padding: '12px 16px 16px',
        flexShrink: 0,
      }}>
        <form
          onSubmit={handleSend}
          style={{ maxWidth: 720, margin: '0 auto', display: 'flex', gap: 8, alignItems: 'flex-end' }}
        >
          {/* Voice button */}
          <button
            type="button"
            onClick={isListening ? stopListening : startListening}
            className="btn btn-icon btn-ghost"
            style={{
              width: 44, height: 44, flexShrink: 0,
              background: isListening ? 'rgba(239,68,68,0.1)' : undefined,
              border: isListening ? '1px solid rgba(239,68,68,0.3)' : undefined,
              color: isListening ? 'var(--error)' : undefined,
              animation: isListening ? 'pulse-ring 1.5s infinite' : undefined,
            }}
            title={isListening ? 'Stop listening' : 'Voice input'}
          >
            {isListening ? <MicOff size={18} /> : <Mic size={18} />}
          </button>

          {/* Text input */}
          <div style={{
            flex: 1,
            background: 'var(--bg-input)',
            borderRadius: 22,
            border: '1px solid var(--border)',
            display: 'flex',
            alignItems: 'center',
            padding: '0 16px',
            transition: 'border-color 0.2s var(--ease), box-shadow 0.2s var(--ease)',
            outline: 'none',
          }}
            onFocusCapture={e => {
              e.currentTarget.style.borderColor = 'var(--swiggy)';
              e.currentTarget.style.boxShadow = '0 0 0 3px var(--swiggy-dim)';
            }}
            onBlurCapture={e => {
              e.currentTarget.style.borderColor = 'var(--border)';
              e.currentTarget.style.boxShadow = 'none';
            }}
          >
            <input
              ref={inputRef}
              type="text"
              value={isListening ? '🎤 Listening…' : inputText}
              onChange={e => setInputText(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && !e.shiftKey && handleSend(e)}
              placeholder="Order food, groceries, book a table…"
              disabled={isProcessing || isListening}
              readOnly={isListening}
              style={{
                flex: 1, background: 'none', border: 'none', outline: 'none',
                color: isListening ? 'var(--text-secondary)' : 'var(--text-primary)',
                fontSize: '0.9375rem', fontFamily: 'inherit',
                padding: '13px 0',
              }}
              id="chat-input"
              autoComplete="off"
            />
          </div>

          {/* Send button */}
          <button
            type="submit"
            disabled={(!inputText.trim() && !isListening) || isProcessing}
            className="btn btn-primary btn-icon"
            style={{ width: 44, height: 44, flexShrink: 0, borderRadius: '50%', padding: 0 }}
            id="send-button"
          >
            {isProcessing
              ? <div style={{ width: 18, height: 18, border: '2px solid rgba(255,255,255,0.3)', borderTopColor: 'white', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
              : <Send size={18} />
            }
          </button>
        </form>

        {/* Footer */}
        <p style={{
          textAlign: 'center', marginTop: 8,
          fontSize: '0.6875rem', color: 'var(--text-muted)',
          letterSpacing: '0.01em',
        }}>
          Powered by Swiggy Builders Club MCP · Google Gemini
        </p>
      </div>
    </div>
  );
}
