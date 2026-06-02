# Edge MCP Gateway — Any Shopify Store as an MCP Server

> **What this is:** A serverless edge function (Fastly Compute / WebAssembly application) that turns any Shopify store into an [MCP (Model Context Protocol)](https://modelcontextprotocol.io/) server — without touching the origin, writing any backend code, or scraping HTML.

> **Why it's fast:** Fastly's global edge network caches Shopify's JSON API responses at the edge after the first call. Subsequent tool calls resolve in ~10ms instead of ~150ms from origin.

---

## The Problem

AI coding assistants (VS Code Copilot, Claude Desktop) can call tools to fetch live data, but every e-commerce site requires a custom integration. Browser automation and HTML scraping are slow, fragile, and expensive.

**Shopify gives us JSON for free.** Every public Shopify store exposes:

- `GET /search/suggest.json?q=...` — full-text product search
- `GET /products/{handle}.json` — structured product detail

No API keys. No scraping. No DOM parser.

## The Fastly Solution

A single **Fastly Compute** function (edge function / serverless WebAssembly application) sits in front of the Shopify store and speaks MCP. It maps JSON-RPC tool calls to Shopify endpoints, reshapes the response, and caches at the edge.

```
┌──────────────────┐  POST /mcp  ┌──────────────────────────┐   GET   ┌───────────────┐
│  MCP Client      │────────────▶│  Fastly Compute          │────────▶│  Shopify      │
│  (VS Code,       │◀────────────│  (edge function / WASM)  │◀────────│  allbirds.com │
│   Claude Desktop)│  JSON-RPC   │  MCP over HTTP transport │  JSON   │               │
└──────────────────┘             └──────────────────────────┘         └───────────────┘
                                           │
                                    Cached at edge after
                                    first request (~10ms)
```

**Tools exposed:**

| MCP Tool | Maps to | Returns |
|---|---|---|
| `search_products(query, limit?)` | `/search/suggest.json` | Name, handle, price, sale status, availability |
| `get_product(handle)` | `/products/{handle}.json` | All variants with inventory, images, description |

---

## Prerequisites

- [Fastly CLI](https://www.fastly.com/documentation/reference/tools/cli/) v15+ (`brew install fastly/tap/fastly`)
- Node.js 18+ and npm
- A Fastly account (free trial works)

---

## Local Dev

```bash
npm install
npm run build          # compiles src/index.js → bin/main.wasm
fastly compute serve   # starts local server at http://localhost:7676
```

The local server (Viceroy / edge runtime emulator) proxies the `shopify_origin` backend to `https://www.allbirds.com` as configured in `fastly.toml`.

### Web UI

Open **http://localhost:7676** in a browser. The service serves a built-in UI at `GET /`:

- **Search Products** — keyword search with a results grid (image, name, price, sale badge, availability). Click any product handle to jump to the detail view.
- **Get Product** — enter a handle (e.g. `mens-wool-runners-dapple-grey`) to see description, tags, and a full variants table with live inventory counts.

No separate server needed — the UI fetches `POST /mcp` on the same origin.

### Interactive UI test suite

`test-ui.mjs` is a Playwright-based interactive test runner. It opens a real Chromium window, walks through 14 tests covering the browser UI and every MCP API endpoint, and collects a pass/fail result after each one.

```bash
# Against local dev server
node test-ui.mjs --url http://localhost:7676

# Against the deployed service (default if --url is omitted)
node test-ui.mjs
```

At startup you can choose to run all 14 tests or a subset by number (e.g. `1,3,9`). For each test the script prints what you should see, opens the browser, waits for you to observe, then asks for pass/fail and an optional note. A formatted summary is printed at the end.

**Tests covered:**

| # | Test | Area |
|---|------|------|
| 1 | Homepage loads | UI — header, tabs, inputs |
| 2 | Search — basic query | UI — product grid, images, badges |
| 3 | Search — limit respected | UI — `limit` field caps result count |
| 4 | Search — no results | UI — "No products found" message |
| 5 | Get Product — valid handle | UI — detail card, variants table, tags |
| 6 | Get Product — bad handle | UI — red error box |
| 7 | Search → Product link | UI — one-click handle navigation |
| 8 | `/.well-known/mcp` | API — discovery endpoint |
| 9 | `initialize` | API — MCP handshake |
| 10 | `tools/list` | API — both tools with schemas |
| 11 | `tools/call` search_products | API — structured product list |
| 12 | `tools/call` get_product | API — full product JSON |
| 13 | Notification (no `id`) | API — HTTP 204, empty body |
| 14 | Unknown method | API — JSON-RPC `-32601` error |

Playwright and Chromium are installed as dev dependencies (`npm install` handles this). The browser binary is cached by Playwright automatically after the first `npx playwright install chromium`.

### Smoke tests (curl)

```bash
# Handshake
curl -s -X POST http://localhost:7676/mcp \
  -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{}}}' | jq .

# List available tools
curl -s -X POST http://localhost:7676/mcp \
  -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}' | jq .

# Search products
curl -s -X POST http://localhost:7676/mcp \
  -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":3,"method":"tools/call","params":{"name":"search_products","arguments":{"query":"grey wool runners"}}}' | jq .

# Get product detail
curl -s -X POST http://localhost:7676/mcp \
  -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":4,"method":"tools/call","params":{"name":"get_product","arguments":{"handle":"mens-wool-runners"}}}' | jq .
```

Expected: each response includes `"jsonrpc":"2.0"` and `"id"` matching the request.

---

## Deploy

```bash
fastly compute publish
```

Takes ~30 seconds. The CLI will prompt you to create a new service if `service_id` in `fastly.toml` is empty. After deploy, the service is live at `*.edgecompute.app` globally.

- **Web UI:** visit `https://<your-service>.edgecompute.app/` in a browser
- **MCP clients:** update `.vscode/mcp.json` with `https://<your-service>.edgecompute.app/mcp` and drop the file in your project to connect VS Code Copilot Chat

---

## Point at a Different Shopify Store

### Local dev

Update `fastly.toml`:

```toml
[local_server.config_stores.mcp_config.contents]
  store_host = "yourstore.myshopify.com"
  store_name = "Your Store Name"
```

### Deployed service

The deployed service reads `store_host` and `store_name` from a Fastly **Config Store** named `mcp_config`. Update it via the CLI:

```bash
# Get your config store ID
fastly config-store list --json

# Update the entries
fastly config-store-entry update --store-id <ID> --key store_host --value yourstore.myshopify.com
fastly config-store-entry update --store-id <ID> --key store_name --value "Your Store Name"
```

No redeploy needed — the Config Store is read at request time. Any public Shopify store works without code changes.

---

## Production Considerations

- **No secrets needed** — Shopify's product JSON endpoints are publicly accessible.
- **Cache TTL** — Fastly caches backend responses using default HTTP cache headers. To control TTL, add `Cache-Control` header overrides in the fetch call or use `fastly:cache-override`.
- **Rate limits** — Shopify's suggest endpoint is not rate-limited for read traffic on public stores. Monitor via Fastly real-time log tailing (`fastly log-tail`).
- **Origin protection** — for private/password-protected stores, a Shopify Storefront API token would be needed (out of scope for v0).

---

## Teardown / Cleanup

```bash
# Deactivate the service (stops billing for requests)
fastly service deactivate --service-id <your-service-id>

# Or delete it entirely
fastly service delete --service-id <your-service-id>
```
