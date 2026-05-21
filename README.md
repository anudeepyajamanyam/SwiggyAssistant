# SwiggyAssistant 🍊

AI-powered food ordering, grocery shopping, and table booking — built on **Swiggy MCP** + **Google Gemini**.

## Architecture

```
w_client/  (Vite + React, port 5173)
    ↕  /auth/* and /api/*  (proxied via Vite devServer)
s_server/  (Express, port 3000)
    ↕  OAuth 2.1 PKCE + SSE MCP transport
mcp.swiggy.com  (/food, /im, /dineout)
```

```
┌──────────────────────────────────────────────────────────┐
│  w_client/  — Vite + React 18                            │
│  ┌───────────┐  ┌─────────────┐  ┌──────────────────┐   │
│  │ LoginPage │  │ ChatPage    │  │ CallbackPage     │   │
│  │ (OAuth)   │  │ (AI Chat)   │  │ (/callback)      │   │
│  └─────┬─────┘  └──────┬──────┘  └────────┬─────────┘   │
└────────│───────────────│───────────────────│─────────────┘
         │               │ POST /api/chat    │ ?code=...
         ▼               ▼                  ▼
┌──────────────────────────────────────────────────────────┐
│  s_server/  — Express + Helmet + Rate Limiting           │
│  ┌──────────────┐ ┌──────────────┐ ┌─────────────────┐  │
│  │ authRoutes   │ │ chatRoutes   │ │ tokenStore      │  │
│  │ PKCE flow    │ │ Gemini + MCP │ │ httpOnly cookie  │  │
│  └──────────────┘ └──────────────┘ └─────────────────┘  │
│  mcpManager: Food | Instamart | Dineout (SSE clients)    │
└──────────────────────────────────────────────────────────┘
         │
         ▼  OAuth 2.1 PKCE (S256)
┌─────────────────────────┐
│  mcp.swiggy.com          │
│  /auth/authorize  (PKCE) │
│  /auth/token      (code) │
│  /food  /im  /dineout    │
└─────────────────────────┘
```

---

## Quick Start

### 1. Setup Server (`s_server/`)

```bash
cd s_server
npm install
cp .env.example .env
# Edit .env — add your GOOGLE_GENERATIVE_AI_API_KEY
npm run dev
```

### 2. Setup Client (`w_client/`)

```bash
cd w_client
npm install
npm run dev
```

Open **http://localhost:5173** — click **Start Demo** (mock mode, no API keys needed).

---

## Environment Variables (`s_server/.env`)

| Variable | Description | Required |
|---|---|---|
| `GOOGLE_GENERATIVE_AI_API_KEY` | Gemini API key from [AI Studio](https://aistudio.google.com/app/apikey) | **Yes** |
| `SWIGGY_CLIENT_ID` | From [Swiggy Builders Club](https://mcp.swiggy.com/builders/access/) | Optional (mock mode if absent) |
| `SWIGGY_REDIRECT_URI` | Must be `http://localhost:3000/auth/callback` for local dev | Required for live |
| `GEMINI_MODEL` | Default: `gemini-2.0-flash` | Optional |
| `PORT` | Backend port (default: 3000) | Optional |
| `FRONTEND_URL` | Default: `http://localhost:5173` | Optional |

---

## Authentication Flow (OAuth 2.1 PKCE)

Full implementation of the [Swiggy Authenticate docs](https://mcp.swiggy.com/builders/docs/start/authenticate/).

When `SWIGGY_CLIENT_ID` is set:

```
1. Browser → GET /auth/login
2. Server generates PKCE verifier + challenge (S256) + CSRF state
3. Server stores verifier keyed by state (ephemeral, 5-min TTL, single-use)
4. 302 → https://mcp.swiggy.com/auth/authorize?response_type=code&client_id=...&code_challenge=...&state=...
5. User completes phone + OTP on Swiggy's consent page
6. Swiggy 302 → GET /auth/callback?code=XXX&state=YYY
7. Server validates state (CSRF), consumes verifier
8. POST mcp.swiggy.com/auth/token { code, code_verifier, client_id, redirect_uri }
9. Receives { access_token, expires_in: 432000 } (5-day JWT)
10. Token stored server-side in tokenStore (NEVER in browser)
11. httpOnly session cookie set → frontend redirected to /callback?success=true → /chat
```

### Auth Endpoints (`s_server/`)

| Endpoint | Description |
|---|---|
| `GET /auth/login` | Start OAuth PKCE flow — generates verifier, redirects to Swiggy |
| `GET /auth/callback` | Handles Swiggy redirect — validates CSRF, exchanges code for token |
| `GET /auth/status` | Returns auth state for session (no token value exposed) |
| `POST /auth/logout` | Revokes Swiggy token via `POST /auth/logout` + clears session |
| `GET /auth/mock-login` | Dev mode — creates mock session without real OAuth |
| `GET /auth/config` | Public config for frontend (mode, login URL, available servers) |

### Token Security

- Access tokens stored **server-side only** in `tokenStore.js`
- Frontend gets an httpOnly session cookie — **never** the actual token
- PKCE verifiers are **single-use** (consumed on callback) with 5-minute TTL
- Tokens **never** logged to console or disk in plaintext
- On 401 from Swiggy → prompt full re-authentication (no refresh tokens in v1.0)

---

## Swiggy MCP Servers (35+ Tools)

| Server | URL | Key Tools |
|---|---|---|
| **Food** | `mcp.swiggy.com/food` | `search_restaurants`, `get_restaurant_menu`, `search_menu`, `update_food_cart`, `get_food_cart`, `flush_food_cart`, `fetch_food_coupons`, `apply_food_coupon`, `place_food_order`, `get_food_orders`, `get_food_order_details`, `track_food_order`, `get_addresses` |
| **Instamart** | `mcp.swiggy.com/im` | `search_products`, `update_cart`, `get_cart`, `clear_cart`, `checkout`, `get_orders`, `get_order_details`, `track_order`, `get_addresses`, `create_address`, `delete_address`, `your_go_to_items` |
| **Dineout** | `mcp.swiggy.com/dineout` | `search_restaurants_dineout`, `get_restaurant_details`, `get_available_slots`, `create_cart`, `book_table`, `get_booking_status`, `get_saved_locations` |

Tools are loaded **dynamically** from each server's catalogue via `client.listTools()` and mapped to Vercel AI SDK's tool format. The LLM autonomously selects and chains tools based on user intent (up to 6 steps per response).

In mock mode, all tools return realistic simulated responses for development and demo purposes.

---

## Security Stack

| Measure | Implementation |
|---|---|
| HTTP headers | **Helmet.js** — CSP, HSTS, X-Frame-Options, etc. |
| CORS | Locked to `FRONTEND_URL` origin only (credentials allowed) |
| Rate limiting | 30/min on `/api/chat`, 10/min on `/auth/*`, 100/min global |
| CSRF protection | OAuth `state` param — random 16-byte hex, validated on callback |
| Token storage | httpOnly cookie for session ID — tokens never in browser JS |
| PKCE (S256) | RFC 7636 compliant — SHA256 code challenge |
| Single-use PKCE | Verifier consumed + deleted on first retrieval |
| PKCE TTL | 5-minute expiry on state/verifier pairs |
| No token logging | Token values never passed to `console.log` |
| Payload limit | 50KB max request body |
| Secure persistence | `.tokens.json` file mode `0o600`, gitignored |

---

## Project Structure

```
SwiggyAssistant/
├── s_server/                        # Backend (Express)
│   ├── src/
│   │   ├── server.js                # Main app: Helmet, CORS, rate limiting, routes
│   │   ├── auth.js                  # OAuth 2.1 PKCE: verifier, challenge, token exchange
│   │   ├── tokenStore.js            # Secure in-memory + file-backed token storage
│   │   ├── mcpManager.js            # MCP client pool (3 servers) + mock fallback
│   │   └── routes/
│   │       ├── authRoutes.js        # /auth/* — full OAuth flow + mock login
│   │       └── chatRoutes.js        # /api/chat — Gemini + MCP tool orchestration
│   ├── .env.example                 # Template with all required variables
│   └── package.json
├── w_client/                        # Frontend (Vite + React)
│   ├── src/
│   │   ├── main.jsx                 # React entry point
│   │   ├── App.jsx                  # Router with auth guard
│   │   ├── index.css                # Premium dark design system
│   │   ├── pages/
│   │   │   ├── LoginPage.jsx        # "Connect with Swiggy" OAuth landing
│   │   │   ├── ChatPage.jsx         # Main chat interface
│   │   │   └── CallbackPage.jsx     # OAuth redirect handler
│   │   ├── components/
│   │   │   ├── ChatMessage.jsx      # Message bubbles + markdown rendering
│   │   │   ├── ToolCallBadge.jsx    # Animated MCP tool call indicators
│   │   │   └── SettingsPanel.jsx    # Config panel + setup checklist
│   │   └── hooks/
│   │       ├── useAuth.js           # Auth state management
│   │       └── useChat.js           # Messages, tool orchestration, offline simulation
│   ├── vite.config.js               # Dev proxy → s_server
│   ├── index.html                   # SEO meta, Inter font, theme color
│   └── package.json
├── .gitignore
└── README.md
```

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Vite 5 + React 18 + React Router 6 |
| Styling | Vanilla CSS (custom dark design system) |
| Icons | Lucide React |
| Backend | Node.js + Express 4 |
| LLM | Google Gemini (`gemini-2.0-flash`) via `@ai-sdk/google` |
| Orchestration | Vercel AI SDK `generateText` with `maxSteps: 6` |
| MCP client | `@modelcontextprotocol/sdk` — `SSEClientTransport` |
| Auth | OAuth 2.1 PKCE (S256) — full flow |
| Security | Helmet, express-rate-limit, httpOnly cookies, CORS |

---

## Apply for Swiggy Access

Production access is whitelist-only. Apply at: **https://mcp.swiggy.com/builders/access/**

You'll receive a `client_id` and staging credentials. See the [authenticate docs](https://mcp.swiggy.com/builders/docs/start/authenticate/) for the full OAuth endpoint reference.

---

## References

- [Swiggy Builders Club — Start](https://mcp.swiggy.com/builders/docs/start/)
- [Swiggy MCP Authentication (OAuth 2.1 PKCE)](https://mcp.swiggy.com/builders/docs/start/authenticate/)
- [Developer Quickstart](https://mcp.swiggy.com/builders/docs/start/developer/)
- [MCP Tool Reference](https://mcp.swiggy.com/builders/docs/reference/)
- [Vercel AI SDK](https://sdk.vercel.ai/docs)
- [Google AI Studio](https://aistudio.google.com/)

---

*Built with ❤️ for the Swiggy Builders Club*
