// ChatMessage.jsx — Message bubble with markdown-lite rendering
import React from 'react';
import { Bot, User } from 'lucide-react';
import ToolCallBadge from './ToolCallBadge.jsx';

// Simple markdown-lite: bold, line breaks, bullets
function renderText(text) {
  if (!text) return null;
  return text.split('\n').map((line, i) => {
    // Parse **bold** and render
    const parts = line.split(/(\*\*[^*]+\*\*)/g).map((part, j) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={j}>{part.slice(2, -2)}</strong>;
      }
      return part;
    });

    // Bullet points
    if (line.startsWith('•') || line.startsWith('-')) {
      return (
        <div key={i} style={{ display: 'flex', gap: 8, marginTop: i > 0 ? 4 : 0 }}>
          <span style={{ color: 'var(--swiggy)', flexShrink: 0 }}>•</span>
          <span>{parts.slice(1)}</span>
        </div>
      );
    }

    return (
      <span key={i} style={{ display: 'block', marginTop: i > 0 && line.trim() ? 6 : i > 0 ? 2 : 0 }}>
        {parts}
      </span>
    );
  });
}

// Typing bounce indicator
function TypingIndicator() {
  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: 5,
      padding: '12px 16px',
      background: 'var(--bg-card)',
      border: '1px solid var(--border)',
      borderRadius: 'var(--radius-lg)',
      borderTopLeftRadius: 4,
      width: 60,
    }}>
      {[0, 1, 2].map(i => (
        <div key={i} style={{
          width: 7,
          height: 7,
          borderRadius: '50%',
          background: 'var(--text-muted)',
          animation: 'bounce-dots 1.2s ease-in-out infinite',
          animationDelay: `${i * 150}ms`,
        }} />
      ))}
    </div>
  );
}

export default function ChatMessage({ message }) {
  const { role, text, tools = [], isLoading } = message;
  const isAssistant = role === 'assistant';

  return (
    <div
      className="animate-fade-in"
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: isAssistant ? 'flex-start' : 'flex-end',
        gap: 8,
        maxWidth: '100%',
      }}
    >
      {/* Row: avatar + bubble */}
      <div style={{
        display: 'flex',
        gap: 12,
        alignItems: 'flex-end',
        flexDirection: isAssistant ? 'row' : 'row-reverse',
        maxWidth: '88%',
      }}>
        {/* Avatar */}
        <div style={{
          width: 32,
          height: 32,
          borderRadius: '50%',
          background: isAssistant ? 'var(--swiggy-dim)' : 'var(--bg-overlay)',
          border: `1px solid ${isAssistant ? 'var(--border-accent)' : 'var(--border)'}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}>
          {isAssistant
            ? <Bot size={16} color="var(--swiggy)" />
            : <User size={16} color="var(--text-secondary)" />
          }
        </div>

        {/* Content column */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
          {/* Tool calls */}
          {tools.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, marginBottom: 2 }}>
              {tools.map((tool, i) => (
                <ToolCallBadge key={`${tool.name}-${i}`} tool={tool} />
              ))}
            </div>
          )}

          {/* Message bubble or loading */}
          {isLoading && tools.length === 0 ? (
            <TypingIndicator />
          ) : text ? (
            <div style={{
              padding: '12px 16px',
              borderRadius: 'var(--radius-lg)',
              borderTopLeftRadius: isAssistant ? 4 : 'var(--radius-lg)',
              borderTopRightRadius: isAssistant ? 'var(--radius-lg)' : 4,
              background: isAssistant ? 'var(--bg-card)' : 'var(--swiggy)',
              border: isAssistant ? '1px solid var(--border)' : 'none',
              color: isAssistant ? 'var(--text-primary)' : 'white',
              fontSize: '0.9375rem',
              lineHeight: 1.65,
              boxShadow: isAssistant ? 'var(--shadow-sm)' : 'var(--shadow-orange)',
              wordBreak: 'break-word',
            }}>
              {renderText(text)}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
