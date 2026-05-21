/**
 * chatRoutes.js — LLM + MCP orchestration endpoint
 * 
 * POST /api/chat
 * - Validates session (httpOnly cookie)
 * - Loads Swiggy MCP tools (real or mock)
 * - Orchestrates conversation with Gemini via Vercel AI SDK
 * - Returns reply + tool call trace to frontend
 */

import { Router } from 'express';
import { generateText } from 'ai';
import { google } from '@ai-sdk/google';
import { getAllTools } from '../mcpManager.js';
import { hasValidToken, getToken } from '../tokenStore.js';

const router = Router();

const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
const IS_MOCK_MODE = !process.env.SWIGGY_CLIENT_ID;

// System prompt for SwiggyAssistant
const SYSTEM_PROMPT = `You are SwiggyAssistant, a friendly and highly capable AI concierge with access to Swiggy's full platform:

🍔 **Swiggy Food** — Food delivery from thousands of restaurants. Search restaurants, browse menus, add items to cart, apply coupons, and place orders.

🛒 **Swiggy Instamart** — 10-minute grocery and essentials delivery. Search products, manage cart, checkout, and track delivery.

🍽️ **Swiggy Dineout** — Restaurant discovery and table booking. Find restaurants, check available time slots, and make reservations.

**Instructions:**
- Always use your tools to fulfill user requests — never guess or make up data.
- Start with get_addresses to understand the user's delivery location.
- For food ordering: search_restaurants → get_restaurant_menu → update_food_cart → place_food_order.
- For groceries: search_products → update_cart → checkout.
- For dining out: search_restaurants_dineout → get_available_slots → book_table.
- If a user says "I'm sick" or has health needs — suggest relevant food AND Instamart medicines/essentials.
- Be conversational, helpful, and proactive. Suggest relevant add-ons.
- Format prices in ₹ (Indian Rupees).
- If a tool fails, explain the issue and suggest alternatives.
- In mock/demo mode, be upfront that results are simulated.

${IS_MOCK_MODE ? '\n⚠️ **DEMO MODE**: You are running without real Swiggy credentials. All tool results are simulated for demonstration purposes.' : ''}`;

// ─── POST /api/chat ───────────────────────────────────────────────────────────

router.post('/', async (req, res) => {
  const { messages } = req.body;

  if (!messages || !Array.isArray(messages)) {
    return res.status(400).json({ error: 'messages array is required' });
  }

  if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY) {
    return res.status(500).json({
      error: 'GOOGLE_GENERATIVE_AI_API_KEY not configured. Add it to backend/.env',
      docsUrl: 'https://aistudio.google.com/app/apikey',
    });
  }

  // Validate session & get token (if not mock mode)
  const sessionId = req.cookies?.swiggy_session;
  let accessToken = null;

  if (!IS_MOCK_MODE) {
    if (!sessionId || !hasValidToken(sessionId)) {
      return res.status(401).json({
        error: 'Not authenticated with Swiggy. Please complete OAuth flow.',
        loginUrl: '/auth/login',
      });
    }
    const tokenRecord = getToken(sessionId);
    accessToken = tokenRecord?.access_token;
  } else if (sessionId) {
    // In mock mode, still check if mock-logged in
    const tokenRecord = getToken(sessionId);
    accessToken = tokenRecord?.access_token; // Will be a mock token
  }

  try {
    // Load all Swiggy MCP tools (real or mock based on token type)
    const isMockToken = accessToken?.startsWith('mock_token_');
    const swiggyTools = await getAllTools(isMockToken || !accessToken ? null : accessToken);

    // Sanitize messages for AI SDK format
    const sanitizedMessages = messages
      .filter(m => m.role && m.content)
      .map(m => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: String(m.content),
      }));

    if (sanitizedMessages.length === 0) {
      return res.status(400).json({ error: 'No valid messages provided' });
    }

    console.log(`[Chat] Processing ${sanitizedMessages.length} messages with ${Object.keys(swiggyTools).length} tools`);

    // Run LLM with tools — Gemini via Vercel AI SDK
    const response = await generateText({
      model: google(GEMINI_MODEL),
      system: SYSTEM_PROMPT,
      messages: sanitizedMessages,
      tools: swiggyTools,
      maxSteps: 6, // Allow up to 6 tool calls per response
      temperature: 0.7,
    });

    // Build tool call trace for frontend UI
    const toolsUsed = response.toolCalls?.map(tc => ({
      name: tc.toolName,
      args: tc.args,
      status: 'success',
    })) || [];

    // Include tool results if available
    const toolResults = response.toolResults?.map(tr => ({
      toolName: tr.toolName,
      result: tr.result,
    })) || [];

    res.json({
      reply: response.text || "I've processed your request using Swiggy's services.",
      toolsUsed,
      toolResults: toolResults.slice(0, 5), // Limit payload size
      mode: IS_MOCK_MODE || isMockToken ? 'mock' : 'live',
      model: GEMINI_MODEL,
      steps: response.steps?.length || 0,
    });

  } catch (err) {
    console.error('[Chat] Error:', err.message);
    
    // Provide specific error messages for common issues
    if (err.message?.includes('API_KEY') || err.message?.includes('authentication')) {
      return res.status(500).json({
        error: 'Invalid Gemini API key. Check GOOGLE_GENERATIVE_AI_API_KEY in backend/.env',
        docsUrl: 'https://aistudio.google.com/app/apikey',
      });
    }
    
    if (err.message?.includes('401')) {
      return res.status(401).json({
        error: 'Swiggy session expired. Please re-authenticate.',
        loginUrl: '/auth/login',
      });
    }

    res.status(500).json({
      error: 'Failed to process chat request',
      details: process.env.NODE_ENV === 'development' ? err.message : undefined,
    });
  }
});

// ─── GET /api/chat/tools ──────────────────────────────────────────────────────
// Returns list of available tools (names + descriptions only, no execute functions)

router.get('/tools', async (req, res) => {
  try {
    const tools = await getAllTools(null); // Always use mock for tool listing
    const toolList = Object.entries(tools).map(([name, def]) => ({
      name,
      description: def.description,
    }));
    res.json({ tools: toolList, count: toolList.length });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load tools' });
  }
});

export default router;
