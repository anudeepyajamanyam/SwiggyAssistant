// ToolCallBadge.jsx — Animated tool call indicator
import React from 'react';
import { Utensils, CalendarCheck, MapPin, ShoppingCart, Package, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';

const SERVER_CONFIG = {
  food:      { label: 'Food',      color: '#FF5200', bg: 'rgba(255,82,0,0.1)' },
  instamart: { label: 'Instamart', color: '#FF8C00', bg: 'rgba(255,140,0,0.1)' },
  dineout:   { label: 'Dineout',   color: '#8B5CF6', bg: 'rgba(139,92,246,0.1)' },
};

function getToolIcon(toolName, server) {
  const size = 14;
  if (server === 'instamart' || toolName.includes('product') || toolName.includes('cart') || toolName.includes('checkout')) {
    return <ShoppingCart size={size} />;
  }
  if (server === 'dineout' || toolName.includes('dineout') || toolName.includes('book') || toolName.includes('slot')) {
    return <CalendarCheck size={size} />;
  }
  if (toolName.includes('address') || toolName.includes('location')) {
    return <MapPin size={size} />;
  }
  if (toolName.includes('order') || toolName.includes('track')) {
    return <Package size={size} />;
  }
  return <Utensils size={size} />;
}

function formatToolName(name) {
  return name.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

export default function ToolCallBadge({ tool }) {
  const { name, status, server = 'food' } = tool;
  const config = SERVER_CONFIG[server] || SERVER_CONFIG.food;
  const isLoading = status === 'loading';
  const isError = status === 'error';

  return (
    <div
      className="animate-fade-in"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 8,
        padding: '6px 12px',
        background: isError ? 'rgba(239,68,68,0.08)' : config.bg,
        border: `1px solid ${isError ? 'rgba(239,68,68,0.2)' : config.color}22`,
        borderRadius: 'var(--radius-full)',
        fontSize: '0.8125rem',
        fontWeight: 500,
        color: isError ? 'var(--error)' : config.color,
        width: 'fit-content',
        maxWidth: 260,
        transition: 'all 0.3s var(--ease)',
      }}
    >
      {/* Server icon */}
      {getToolIcon(name, server)}

      {/* Tool name */}
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {formatToolName(name)}
      </span>

      {/* Status indicator */}
      <span style={{ marginLeft: 'auto', flexShrink: 0 }}>
        {isLoading && <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} />}
        {status === 'success' && <CheckCircle2 size={13} style={{ color: 'var(--success)' }} />}
        {isError && <AlertCircle size={13} />}
      </span>
    </div>
  );
}
