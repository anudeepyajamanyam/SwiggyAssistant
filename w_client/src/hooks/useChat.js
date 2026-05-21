// useChat.js — Chat state and messaging hook
import { useState, useRef, useCallback } from 'react';

const INITIAL_MESSAGES = [
  {
    id: 'welcome',
    role: 'assistant',
    text: "Hi! I'm **SwiggyAssistant** 🍊, powered by Google Gemini and Swiggy's MCP platform.\n\nI can help you:\n• 🍔 **Order food** from restaurants\n• 🛒 **Shop groceries** on Instamart\n• 🍽️ **Book a table** via Dineout\n\nWhat would you like today?",
    tools: [],
    timestamp: Date.now(),
  },
];

// Simulate backend being unavailable — graceful mock
const SIMULATED_RESPONSES = {
  sick: {
    tools: [
      { name: 'get_addresses', status: 'success', server: 'food' },
      { name: 'search_products', status: 'success', server: 'instamart' },
      { name: 'search_restaurants', status: 'success', server: 'food' },
    ],
    text: "Oh no, feel better soon! 🤧 I've found some options for you:\n\n**Instamart** (arrives in 12 min):\n• Vicks VapoRub - ₹89\n• Strepsils Throat Lozenges - ₹65\n• Nimbu Mirchi Kadha - ₹49\n\n**Food delivery** (30 min):\n• Hot Chicken Soup from Healthy Kitchen - ₹149\n• Masala Khichdi from Mom's Kitchen - ₹129\n\nTotal estimated: ₹352. Shall I add these to cart?",
  },
  food: {
    tools: [
      { name: 'get_addresses', status: 'success', server: 'food' },
      { name: 'search_restaurants', status: 'success', server: 'food' },
    ],
    text: "Found 12 restaurants near you! 🍔 Top picks:\n\n1. **The Biryani House** — Chicken Biryani ₹199 (30 min) ⭐ 4.3\n2. **Pizza Palace** — Margherita ₹249 (25 min) ⭐ 4.1\n3. **Wok Express** — Noodles ₹169 (20 min) ⭐ 4.4\n\nWhich one catches your eye?",
  },
  grocery: {
    tools: [
      { name: 'get_addresses', status: 'success', server: 'instamart' },
      { name: 'search_products', status: 'success', server: 'instamart' },
    ],
    text: "Found it on Instamart! 🛒\n\n• Amul Gold Milk (1L) - ₹62\n• Amul Taaza (500ml) - ₹28\n• Mother Dairy Milk (1L) - ₹57\n\nAll in stock, delivery in **12 minutes**. Which would you like?",
  },
  table: {
    tools: [
      { name: 'search_restaurants_dineout', status: 'success', server: 'dineout' },
      { name: 'get_available_slots', status: 'success', server: 'dineout' },
    ],
    text: "Found great options for dining out! 🍽️\n\n1. **The Rooftop Garden** — Continental ₹1,200/2 ⭐ 4.6 — Slots: 7:30PM, 8:00PM ✅\n2. **Spice Route** — Indian ₹800/2 ⭐ 4.4 — Slots: 7:00PM, 8:30PM ✅\n\nFor how many guests and what time?",
  },
  default: {
    tools: [
      { name: 'Swiggy_Router', status: 'success', server: 'food' },
    ],
    text: "I'm running in **demo mode** right now (no backend connection). To use real Swiggy features:\n\n1. Start the backend: `npm run dev` in the `backend/` folder\n2. Add your `GOOGLE_GENERATIVE_AI_API_KEY` to `backend/.env`\n3. Reconnect using the settings panel ⚙️\n\nFor now, try asking me about:\n• \"I'm sick, need medicine and soup\"\n• \"Order biryani for dinner\"\n• \"I need milk and eggs\"\n• \"Book a table for 2 tonight\"",
  },
};

function getSimulatedResponse(text) {
  const lower = text.toLowerCase();
  if (lower.includes('sick') || lower.includes('cold') || lower.includes('fever') || lower.includes('medicine')) return SIMULATED_RESPONSES.sick;
  if (lower.includes('food') || lower.includes('biryani') || lower.includes('pizza') || lower.includes('hungry') || lower.includes('order')) return SIMULATED_RESPONSES.food;
  if (lower.includes('grocery') || lower.includes('milk') || lower.includes('egg') || lower.includes('vegetables') || lower.includes('instamart')) return SIMULATED_RESPONSES.grocery;
  if (lower.includes('table') || lower.includes('dine') || lower.includes('restaurant') || lower.includes('dinner out') || lower.includes('book')) return SIMULATED_RESPONSES.table;
  return SIMULATED_RESPONSES.default;
}

export function useChat(isAuthenticated) {
  const [messages, setMessages] = useState(INITIAL_MESSAGES);
  const [isProcessing, setIsProcessing] = useState(false);
  const [connectionMode, setConnectionMode] = useState('unknown'); // 'live' | 'mock' | 'offline'
  const abortRef = useRef(null);

  const addMessage = useCallback((msg) => {
    setMessages(prev => [...prev, { id: Date.now() + Math.random(), timestamp: Date.now(), ...msg }]);
  }, []);

  const updateLastAssistantMessage = useCallback((updates) => {
    setMessages(prev => {
      const copy = [...prev];
      for (let i = copy.length - 1; i >= 0; i--) {
        if (copy[i].role === 'assistant') {
          copy[i] = { ...copy[i], ...updates };
          break;
        }
      }
      return copy;
    });
  }, []);

  const addToolToLastMessage = useCallback((tool) => {
    setMessages(prev => {
      const copy = [...prev];
      for (let i = copy.length - 1; i >= 0; i--) {
        if (copy[i].role === 'assistant') {
          copy[i] = { ...copy[i], tools: [...(copy[i].tools || []), tool] };
          break;
        }
      }
      return copy;
    });
  }, []);

  const updateToolInLastMessage = useCallback((toolName, updates) => {
    setMessages(prev => {
      const copy = [...prev];
      for (let i = copy.length - 1; i >= 0; i--) {
        if (copy[i].role === 'assistant') {
          const tools = copy[i].tools?.map(t =>
            t.name === toolName ? { ...t, ...updates } : t
          ) || [];
          copy[i] = { ...copy[i], tools };
          break;
        }
      }
      return copy;
    });
  }, []);

  const sendMessage = useCallback(async (userText) => {
    if (!userText.trim() || isProcessing) return;

    // Add user message
    addMessage({ role: 'user', text: userText, tools: [] });
    setIsProcessing(true);

    // Add placeholder assistant message
    addMessage({ role: 'assistant', text: '', tools: [], isLoading: true });

    try {
      // Build history from current messages
      const history = messages
        .filter(m => m.text)
        .map(m => ({ role: m.role, content: m.text }));
      history.push({ role: 'user', content: userText });

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ messages: history }),
        signal: abortRef.current?.signal,
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `Server error ${res.status}`);
      }

      const data = await res.json();
      setConnectionMode(data.mode || 'live');

      // Show tool calls with a small cascade delay
      const toolsToShow = data.toolsUsed || [];
      for (let i = 0; i < toolsToShow.length; i++) {
        const tool = toolsToShow[i];
        addToolToLastMessage({ name: tool.name, status: 'loading', server: detectServer(tool.name) });
        await delay(200 + i * 100);
        updateToolInLastMessage(tool.name, { status: 'success' });
      }

      updateLastAssistantMessage({ text: data.reply || 'Done!', isLoading: false });

    } catch (err) {
      if (err.name === 'AbortError') return;

      console.warn('[Chat] Backend unavailable, using simulation:', err.message);
      setConnectionMode('offline');

      // Graceful simulation
      await delay(400);
      const sim = getSimulatedResponse(userText);
      
      for (const tool of sim.tools) {
        addToolToLastMessage({ ...tool, status: 'loading' });
        await delay(600);
        updateToolInLastMessage(tool.name, { status: 'success' });
      }

      await delay(300);
      updateLastAssistantMessage({ text: sim.text, isLoading: false });
    } finally {
      setIsProcessing(false);
    }
  }, [messages, isProcessing, addMessage, addToolToLastMessage, updateToolInLastMessage, updateLastAssistantMessage]);

  const clearMessages = useCallback(() => {
    setMessages(INITIAL_MESSAGES);
  }, []);

  return {
    messages,
    isProcessing,
    connectionMode,
    sendMessage,
    clearMessages,
  };
}

function detectServer(toolName) {
  if (['search_products', 'update_cart', 'get_cart', 'clear_cart', 'checkout', 'get_orders', 'track_order', 'your_go_to_items'].includes(toolName)) return 'instamart';
  if (['search_restaurants_dineout', 'get_available_slots', 'book_table', 'get_booking_status', 'get_restaurant_details', 'create_cart'].includes(toolName)) return 'dineout';
  return 'food';
}

const delay = ms => new Promise(r => setTimeout(r, ms));
