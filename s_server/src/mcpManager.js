/**
 * mcpManager.js — Swiggy MCP Client Pool Manager
 * 
 * Manages connections to all 3 Swiggy MCP servers:
 *   - Food:      https://mcp.swiggy.com/food
 *   - Instamart: https://mcp.swiggy.com/im
 *   - Dineout:   https://mcp.swiggy.com/dineout
 * 
 * Each server connection is user-scoped (access_token per session).
 * Connections are created on-demand and cached per session.
 */

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { SSEClientTransport } from '@modelcontextprotocol/sdk/client/sse.js';

// ─── Server Definitions ───────────────────────────────────────────────────────

export const MCP_SERVERS = {
  food: {
    name: 'food',
    url: 'https://mcp.swiggy.com/food',
    description: 'Swiggy Food delivery — restaurants, menus, cart, orders',
  },
  instamart: {
    name: 'instamart',
    url: 'https://mcp.swiggy.com/im',
    description: 'Swiggy Instamart — groceries, essentials, 10-min delivery',
  },
  dineout: {
    name: 'dineout',
    url: 'https://mcp.swiggy.com/dineout',
    description: 'Swiggy Dineout — restaurant discovery, table booking',
  },
};

// ─── Mock Tool Definitions ────────────────────────────────────────────────────
// Used when no Swiggy client_id is configured (demo/development mode)

const MOCK_TOOLS = {
  // Food tools
  search_restaurants: {
    description: 'Search and order food from restaurants for delivery. PRIMARY FOOD DELIVERY SERVICE.',
    parameters: {
      type: 'object',
      properties: {
        addressId: { type: 'string', description: 'Delivery address ID' },
        query: { type: 'string', description: 'Search query (cuisine, restaurant name)' },
      },
      required: ['addressId'],
    },
  },
  get_restaurant_menu: {
    description: 'Get the complete menu of a restaurant, paginated by category.',
    parameters: {
      type: 'object',
      properties: {
        restaurantId: { type: 'string' },
        page: { type: 'number', default: 1 },
        pageSize: { type: 'number', default: 20 },
      },
      required: ['restaurantId'],
    },
  },
  update_food_cart: {
    description: 'Add items to food delivery cart or update cart contents.',
    parameters: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          items: { type: 'object', properties: { itemId: { type: 'string' }, quantity: { type: 'number' } } },
        },
        restaurantId: { type: 'string' },
      },
      required: ['items', 'restaurantId'],
    },
  },
  get_food_cart: {
    description: 'Get current food delivery cart with all items.',
    parameters: { type: 'object', properties: {} },
  },
  place_food_order: {
    description: 'Place food delivery order and confirm order placement.',
    parameters: {
      type: 'object',
      properties: {
        addressId: { type: 'string' },
        paymentMethod: { type: 'string', enum: ['COD', 'ONLINE'] },
      },
      required: ['addressId'],
    },
  },
  track_food_order: {
    description: 'Track food delivery order status and delivery progress.',
    parameters: {
      type: 'object',
      properties: { orderId: { type: 'string' } },
      required: ['orderId'],
    },
  },
  get_addresses: {
    description: 'Get all saved delivery addresses for the authenticated Swiggy user.',
    parameters: { type: 'object', properties: {} },
  },
  fetch_food_coupons: {
    description: 'Get available coupons and offers for food delivery order.',
    parameters: { type: 'object', properties: {} },
  },
  // Instamart tools
  search_products: {
    description: 'Search for grocery products available at the selected address.',
    parameters: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Product search query' },
        addressId: { type: 'string' },
      },
      required: ['query', 'addressId'],
    },
  },
  update_cart: {
    description: 'Update Swiggy Instamart grocery cart with items.',
    parameters: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          items: { type: 'object', properties: { spinId: { type: 'string' }, quantity: { type: 'number' } } },
        },
      },
      required: ['items'],
    },
  },
  get_cart: {
    description: 'Get current Swiggy Instamart grocery cart with all items and bill breakdown.',
    parameters: { type: 'object', properties: {} },
  },
  checkout: {
    description: 'Place and confirm Swiggy Instamart grocery order.',
    parameters: {
      type: 'object',
      properties: {
        addressId: { type: 'string' },
        paymentMethod: { type: 'string' },
      },
      required: ['addressId'],
    },
  },
  track_order: {
    description: 'Track Swiggy Instamart order status in real-time.',
    parameters: {
      type: 'object',
      properties: { orderId: { type: 'string' } },
      required: ['orderId'],
    },
  },
  // Dineout tools
  search_restaurants_dineout: {
    description: 'Search restaurants for TABLE BOOKING/RESERVATIONS. Use when user wants to GO OUT and book a table.',
    parameters: {
      type: 'object',
      properties: {
        addressId: { type: 'string' },
        query: { type: 'string' },
        cuisine: { type: 'string' },
      },
    },
  },
  get_available_slots: {
    description: 'Check available time slots for TABLE BOOKING at a restaurant.',
    parameters: {
      type: 'object',
      properties: {
        restaurantId: { type: 'string' },
        date: { type: 'string', description: 'YYYY-MM-DD' },
        guests: { type: 'number' },
      },
      required: ['restaurantId', 'date', 'guests'],
    },
  },
  book_table: {
    description: 'Book a table at a restaurant for a specific time slot. Only supports FREE reservations.',
    parameters: {
      type: 'object',
      properties: {
        restaurantId: { type: 'string' },
        slotId: { type: 'string' },
        guests: { type: 'number' },
        date: { type: 'string' },
      },
      required: ['restaurantId', 'slotId', 'guests', 'date'],
    },
  },
};

// Mock responses for demo mode
function getMockResponse(toolName, args) {
  const mockData = {
    search_restaurants: {
      success: true,
      data: {
        restaurants: [
          { id: 'rest_001', name: 'The Biryani House', cuisine: 'Biryani, Mughlai', rating: 4.3, deliveryTime: '30-35 mins', minOrder: 149 },
          { id: 'rest_002', name: 'Pizza Palace', cuisine: 'Pizza, Italian', rating: 4.1, deliveryTime: '25-30 mins', minOrder: 199 },
          { id: 'rest_003', name: 'Healthy Bites', cuisine: 'Salads, Healthy', rating: 4.5, deliveryTime: '20-25 mins', minOrder: 99 },
        ],
      },
    },
    get_addresses: {
      success: true,
      data: {
        addresses: [
          { id: 'addr_001', label: 'Home', address: '123, MG Road, Bangalore - 560001', isDefault: true },
          { id: 'addr_002', label: 'Office', address: 'Tech Park, Whitefield, Bangalore - 560066', isDefault: false },
        ],
      },
    },
    search_products: {
      success: true,
      data: {
        products: [
          { id: 'prod_001', name: args.query || 'Product', brand: 'Swiggy Instamart', price: 45, unit: '500g', inStock: true },
          { id: 'prod_002', name: `${args.query || 'Product'} Premium`, brand: 'Nature Fresh', price: 79, unit: '1kg', inStock: true },
        ],
      },
    },
    search_restaurants_dineout: {
      success: true,
      data: {
        restaurants: [
          { id: 'dine_001', name: 'The Rooftop Garden', cuisine: 'Continental, Asian', rating: 4.6, costForTwo: 1200, hasBooking: true },
          { id: 'dine_002', name: 'Spice Route', cuisine: 'Indian, Mughlai', rating: 4.4, costForTwo: 800, hasBooking: true },
        ],
      },
    },
    get_available_slots: {
      success: true,
      data: {
        slots: [
          { id: 'slot_001', time: '7:30 PM', date: args.date, available: true, maxGuests: 6 },
          { id: 'slot_002', time: '8:00 PM', date: args.date, available: true, maxGuests: 4 },
          { id: 'slot_003', time: '8:30 PM', date: args.date, available: false, maxGuests: 4 },
        ],
      },
    },
    place_food_order: {
      success: true,
      data: { orderId: `ORD_${Date.now()}`, status: 'PLACED', estimatedDelivery: '35 mins', totalAmount: 349 },
    },
    checkout: {
      success: true,
      data: { orderId: `IM_${Date.now()}`, status: 'CONFIRMED', estimatedDelivery: '12 mins', totalAmount: 245 },
    },
    book_table: {
      success: true,
      data: { bookingId: `BK_${Date.now()}`, status: 'CONFIRMED', restaurant: 'The Rooftop Garden', time: '7:30 PM', guests: args.guests || 2 },
    },
    get_food_cart: {
      success: true,
      data: { items: [], total: 0, restaurantId: null },
    },
    get_cart: {
      success: true,
      data: { items: [], billTotal: 0, deliveryFee: 0 },
    },
    track_food_order: {
      success: true,
      data: { orderId: args.orderId, status: 'OUT_FOR_DELIVERY', deliveryPartner: 'Ravi K.', eta: '10 mins' },
    },
    fetch_food_coupons: {
      success: true,
      data: { coupons: [{ code: 'SWIGGY50', discount: '50% up to ₹100', minOrder: 199 }] },
    },
  };

  return mockData[toolName] || { success: true, data: { message: `Tool ${toolName} executed successfully (mock)` } };
}

// ─── Mock Client Factory ──────────────────────────────────────────────────────

function createMockClient(serverName) {
  const serverTools = Object.entries(MOCK_TOOLS).map(([name, def]) => ({ name, ...def }));
  
  return {
    name: serverName,
    isMock: true,
    listTools: async () => ({ tools: serverTools }),
    callTool: async ({ name, arguments: args }) => {
      console.log(`[Mock MCP ${serverName}] Calling tool: ${name}`, args);
      await new Promise(r => setTimeout(r, 300 + Math.random() * 400)); // Simulate latency
      return getMockResponse(name, args || {});
    },
    close: async () => {},
  };
}

// ─── Real MCP Client Factory ──────────────────────────────────────────────────

async function createRealClient(serverName, serverUrl, accessToken) {
  console.log(`[MCP] Connecting to Swiggy ${serverName} server...`);
  
  const transport = new SSEClientTransport(new URL(serverUrl), {
    headers: { 
      Authorization: `Bearer ${accessToken}`,
      'User-Agent': 'SwiggyAssistant/1.0',
    },
  });

  const client = new Client(
    { name: `swiggy-assistant-${serverName}`, version: '1.0.0' },
    { capabilities: { tools: {} } }
  );

  await client.connect(transport);
  console.log(`[MCP] ✅ Connected to ${serverName}`);
  return client;
}

// ─── Tool Registry ────────────────────────────────────────────────────────────

/**
 * Fetches all tools from all MCP servers and returns them in Vercel AI SDK format.
 * 
 * @param {string|null} accessToken - If null, uses mock clients
 * @returns {Promise<Record<string, {description, parameters, execute}>>}
 */
export async function getAllTools(accessToken = null) {
  const useMock = !accessToken;
  
  const allTools = {};
  const clients = {};

  for (const [name, server] of Object.entries(MCP_SERVERS)) {
    try {
      clients[name] = useMock
        ? createMockClient(name)
        : await createRealClient(name, server.url, accessToken);

      const { tools } = await clients[name].listTools();

      for (const tool of tools) {
        // Map MCP tool → Vercel AI SDK tool format
        allTools[tool.name] = {
          description: tool.description,
          parameters: tool.inputSchema || tool.parameters || { type: 'object', properties: {} },
          execute: async (args) => {
            console.log(`[Tool] ${tool.name}`, JSON.stringify(args).slice(0, 200));
            try {
              const result = await clients[name].callTool({
                name: tool.name,
                arguments: args,
              });
              return result;
            } catch (err) {
              console.error(`[Tool Error] ${tool.name}:`, err.message);
              // Return graceful error instead of throwing
              return { success: false, error: err.message };
            }
          },
        };
      }
    } catch (err) {
      console.error(`[MCP] Failed to connect to ${name}:`, err.message);
      // Fallback to mock for failed servers
      if (!useMock) {
        console.log(`[MCP] Falling back to mock for ${name}`);
        const mockClient = createMockClient(name);
        const { tools } = await mockClient.listTools();
        for (const tool of tools) {
          allTools[tool.name] = {
            description: tool.description,
            parameters: tool.parameters || { type: 'object', properties: {} },
            execute: async (args) => mockClient.callTool({ name: tool.name, arguments: args }),
          };
        }
      }
    }
  }

  // Store clients for cleanup
  getAllTools._clients = clients;
  console.log(`[MCP] Loaded ${Object.keys(allTools).length} tools (mode: ${useMock ? 'MOCK' : 'LIVE'})`);
  return allTools;
}

/**
 * Close all active MCP connections.
 */
export async function closeAllClients() {
  if (getAllTools._clients) {
    for (const [name, client] of Object.entries(getAllTools._clients)) {
      try {
        await client.close?.();
        console.log(`[MCP] Closed ${name}`);
      } catch (e) { /* ignore */ }
    }
  }
}

export { MOCK_TOOLS, getMockResponse };
