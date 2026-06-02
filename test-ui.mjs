#!/usr/bin/env node
// Interactive Playwright test runner for the Edge MCP Gateway UI and API.
// Run: node test-ui.mjs [--url https://evidently-firm-molly.edgecompute.app]

import { chromium } from 'playwright';
import * as readline from 'readline';

const BASE_URL = process.argv.includes('--url')
  ? process.argv[process.argv.indexOf('--url') + 1]
  : 'https://evidently-firm-molly.edgecompute.app';

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const ask = q => new Promise(r => rl.question(q, r));
const enter = () => ask('\n  ► Press Enter to run this test... ');
const hr = (char = '─', len = 64) => console.log(char.repeat(len));

const results = [];

function banner(label) {
  hr('═');
  console.log(`  ${label}`);
  hr('═');
}

async function runTest(page, name, what, fn) {
  console.log();
  banner(`TEST: ${name}`);
  console.log('\nWhat you should see:\n');
  what.split('\n').forEach(l => console.log(`  ${l}`));
  await enter();

  let error = null;
  try {
    await fn(page);
  } catch (e) {
    error = e;
    console.log(`\n  ⚠ Error during test: ${e.message}`);
  }

  console.log();
  const raw = await ask('  Result — pass (p) or fail (f)? ');
  const pass = raw.trim().toLowerCase().startsWith('p');
  const note = await ask('  Optional note (Enter to skip): ');
  results.push({ name, pass, note: note.trim(), error: error?.message });

  console.log(`\n  Recorded: ${pass ? '✅ PASS' : '❌ FAIL'}${note ? ` — ${note}` : ''}`);
}

// ─── Tests ────────────────────────────────────────────────────────────────────

async function t1_homepage(page) {
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
}

async function t2_search(page) {
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await page.fill('#q', 'wool runners');
  await page.click('#search-btn');
  await page.waitForSelector('.card', { timeout: 15000 });
}

async function t3_search_limit(page) {
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await page.fill('#q', 'shoe');
  await page.fill('#limit', '3');
  await page.click('#search-btn');
  await page.waitForSelector('.card', { timeout: 15000 });
}

async function t4_search_no_results(page) {
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await page.fill('#q', 'zzznomatchzzz99999');
  await page.click('#search-btn');
  await page.waitForFunction(
    () => document.getElementById('search-results').textContent.includes('No products found'),
    { timeout: 15000 }
  );
}

async function t5_get_product(page) {
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await page.click('.tab-btn:nth-child(2)');
  await page.fill('#handle', 'mens-wool-runners');
  await page.click('#product-btn');
  await page.waitForSelector('.product-detail', { timeout: 15000 });
}

async function t6_get_product_bad_handle(page) {
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await page.click('.tab-btn:nth-child(2)');
  await page.fill('#handle', 'this-product-does-not-exist-xyz');
  await page.click('#product-btn');
  await page.waitForSelector('#product-error', { timeout: 15000 });
}

async function t7_search_to_product_link(page) {
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  await page.fill('#q', 'wool');
  await page.click('#search-btn');
  await page.waitForSelector('.handle-btn', { timeout: 15000 });
  await page.click('.handle-btn');
  await page.waitForSelector('.product-detail', { timeout: 15000 });
}

async function t8_mcp_discovery(page) {
  await page.goto(`${BASE_URL}/.well-known/mcp`, { waitUntil: 'networkidle' });
}

async function t9_mcp_initialize(page) {
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  const result = await page.evaluate(async (url) => {
    const resp = await fetch(`${url}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0', id: 1, method: 'initialize',
        params: { protocolVersion: '2024-11-05', capabilities: {}, clientInfo: { name: 'test', version: '1.0' } }
      })
    });
    return { status: resp.status, body: await resp.json() };
  }, BASE_URL);
  console.log(`\n  Response ${result.status}:`);
  console.log('  ' + JSON.stringify(result.body, null, 2).split('\n').join('\n  '));
}

async function t10_mcp_tools_list(page) {
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  const result = await page.evaluate(async (url) => {
    const resp = await fetch(`${url}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} })
    });
    return { status: resp.status, body: await resp.json() };
  }, BASE_URL);
  console.log(`\n  Response ${result.status}:`);
  console.log('  ' + JSON.stringify(result.body, null, 2).split('\n').join('\n  '));
}

async function t11_mcp_search_products(page) {
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  const result = await page.evaluate(async (url) => {
    const resp = await fetch(`${url}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0', id: 3, method: 'tools/call',
        params: { name: 'search_products', arguments: { query: 'wool', limit: 3 } }
      })
    });
    return { status: resp.status, body: await resp.json() };
  }, BASE_URL);
  console.log(`\n  Response ${result.status}:`);
  const text = result.body?.result?.content?.[0]?.text;
  if (text) {
    try {
      const parsed = JSON.parse(text);
      console.log(`  count: ${parsed.count}, first: ${parsed.products?.[0]?.name ?? 'n/a'}`);
    } catch {
      console.log('  ' + text.slice(0, 200));
    }
  } else {
    console.log('  ' + JSON.stringify(result.body, null, 2).slice(0, 400));
  }
}

async function t12_mcp_get_product(page) {
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  const result = await page.evaluate(async (url) => {
    const resp = await fetch(`${url}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0', id: 4, method: 'tools/call',
        params: { name: 'get_product', arguments: { handle: 'mens-wool-runners' } }
      })
    });
    return { status: resp.status, body: await resp.json() };
  }, BASE_URL);
  console.log(`\n  Response ${result.status}:`);
  const text = result.body?.result?.content?.[0]?.text;
  if (text) {
    try {
      const p = JSON.parse(text);
      console.log(`  name: ${p.name}, vendor: ${p.vendor}, variants: ${p.variants?.length}`);
    } catch {
      console.log('  ' + text.slice(0, 200));
    }
  } else {
    console.log('  ' + JSON.stringify(result.body, null, 2).slice(0, 400));
  }
}

async function t13_mcp_notification(page) {
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  const result = await page.evaluate(async (url) => {
    const resp = await fetch(`${url}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) // no id
    });
    return { status: resp.status, bodyLength: (await resp.text()).length };
  }, BASE_URL);
  console.log(`\n  Response: HTTP ${result.status}, body length: ${result.bodyLength}`);
}

async function t14_mcp_unknown_method(page) {
  await page.goto(BASE_URL, { waitUntil: 'networkidle' });
  const result = await page.evaluate(async (url) => {
    const resp = await fetch(`${url}/mcp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 5, method: 'nonexistent/method', params: {} })
    });
    return { status: resp.status, body: await resp.json() };
  }, BASE_URL);
  console.log(`\n  Response ${result.status}: ${JSON.stringify(result.body)}`);
}

// ─── Main ─────────────────────────────────────────────────────────────────────

const TESTS = [
  {
    name: 'Homepage loads',
    fn: t1_homepage,
    what: `The page loads at ${BASE_URL} showing:
- A dark header: "[Store Name] MCP Gateway"
- Subtitle: "Edge MCP server · Fastly Compute · POST /mcp"
- Two tab buttons: "Search Products" and "Get Product"
- A search input + limit number field + Search button
No errors, no blank page.`
  },
  {
    name: 'Search Products — basic query',
    fn: t2_search,
    what: `After typing "wool runners" and clicking Search:
- A loading spinner appears briefly
- A grid of product cards appears (expect 1–10 cards)
- Each card shows: product image, name, price, stock badge
- Some cards have a "Sale" badge and crossed-out original price
- Each card has a small "handle → " link at the bottom`
  },
  {
    name: 'Search Products — limit respected',
    fn: t3_search_limit,
    what: `After searching "shoe" with limit = 3:
- Exactly 3 product cards appear (or fewer if fewer exist)
- Same card layout as above`
  },
  {
    name: 'Search Products — no results',
    fn: t4_search_no_results,
    what: `After searching "zzznomatchzzz99999":
- No product cards appear
- A message "No products found." is shown in grey text`
  },
  {
    name: 'Get Product — valid handle',
    fn: t5_get_product,
    what: `After switching to "Get Product" tab, entering "mens-wool-runners", clicking Get Product:
- A product detail card appears with:
  - A large product image on the left
  - Product name (h2), vendor, product type
  - A description paragraph (truncated with scroll)
  - Tags displayed as pills
  - A table of variants: Size | Price | SKU | Stock columns
  - In-stock rows show green checkmark + inventory count
  - Out-of-stock rows show red "Out"`
  },
  {
    name: 'Get Product — invalid handle',
    fn: t6_get_product_bad_handle,
    what: `After entering a handle that doesn't exist:
- A red error box appears below the input
- Error text: "Product not found: this-product-does-not-exist-xyz"
- No product detail card is shown`
  },
  {
    name: 'Search → Product link navigation',
    fn: t7_search_to_product_link,
    what: `After searching "wool" and clicking a "handle →" link on any card:
- The "Get Product" tab becomes active
- The handle field is auto-populated with that product's handle
- The product detail view loads immediately
- This is a one-click flow from search to detail`
  },
  {
    name: 'MCP Discovery endpoint (/.well-known/mcp)',
    fn: t8_mcp_discovery,
    what: `Navigating to ${BASE_URL}/.well-known/mcp shows raw JSON:
{
  "name": "edge-mcp-gateway",
  "version": "0.1.0",
  "description": "MCP gateway for ...",
  "transport": "http",
  "endpoint": "/mcp"
}`
  },
  {
    name: 'MCP API — initialize handshake',
    fn: t9_mcp_initialize,
    what: `POST /mcp with method "initialize" returns HTTP 200 JSON:
- jsonrpc: "2.0"
- id: 1
- result.protocolVersion: "2024-11-05"
- result.capabilities.tools: {} (present)
- result.serverInfo.name: "edge-mcp-gateway"
The response will be printed in the terminal below.`
  },
  {
    name: 'MCP API — tools/list',
    fn: t10_mcp_tools_list,
    what: `POST /mcp with method "tools/list" returns HTTP 200 JSON:
- result.tools is an array of exactly 2 tools
- Tool 1: name "search_products", has inputSchema with "query" (required) and "limit"
- Tool 2: name "get_product", has inputSchema with "handle" (required)
Response printed in terminal.`
  },
  {
    name: 'MCP API — tools/call search_products',
    fn: t11_mcp_search_products,
    what: `POST /mcp calling "search_products" with query "wool", limit 3:
- HTTP 200
- result.content is an array with one text item
- Parsed text has: query, count (≤3), and a products array
- Each product has name, handle, price, available flag
Terminal will show a summary of the first product.`
  },
  {
    name: 'MCP API — tools/call get_product',
    fn: t12_mcp_get_product,
    what: `POST /mcp calling "get_product" with handle "mens-wool-runners":
- HTTP 200
- result.content[0].text is parseable JSON with:
  name, handle, vendor, type, description, tags[], variants[], images[], url
Terminal will show the product name, vendor, and variant count.`
  },
  {
    name: 'MCP API — notification (no id → 204)',
    fn: t13_mcp_notification,
    what: `POST /mcp with no "id" field (a JSON-RPC notification):
- HTTP 204 No Content
- Empty body (length 0)
This is the MCP protocol contract: notifications are fire-and-forget.`
  },
  {
    name: 'MCP API — unknown method → error',
    fn: t14_mcp_unknown_method,
    what: `POST /mcp with an unknown method name:
- HTTP 200 (JSON-RPC errors still use 200)
- Response has an "error" field (not "result")
- error.code: -32601
- error.message contains "Method not found"`
  },
];

async function main() {
  banner(`Edge MCP Gateway — Interactive UI Test Suite`);
  console.log(`\n  Target: ${BASE_URL}`);
  console.log(`  Tests:  ${TESTS.length}`);
  console.log('\n  A Chromium window will open for each test.');
  console.log('  Read the description, observe the browser, then record pass/fail.\n');

  const all = await ask('  Run all tests, or enter comma-separated numbers (e.g. 1,3,5): ');
  const toRun = all.trim() === '' || all.trim().toLowerCase() === 'all'
    ? TESTS.map((_, i) => i)
    : all.split(',').map(n => parseInt(n.trim(), 10) - 1).filter(i => i >= 0 && i < TESTS.length);

  const browser = await chromium.launch({ headless: false, slowMo: 200 });
  const context = await browser.newContext();
  const page = await context.newPage();

  for (const idx of toRun) {
    const t = TESTS[idx];
    await runTest(page, `${idx + 1}. ${t.name}`, t.what, t.fn);
  }

  await browser.close();

  // Summary
  console.log();
  banner('TEST SUMMARY');
  console.log();

  const longest = Math.max(...results.map(r => r.name.length));
  for (const r of results) {
    const icon = r.pass ? '✅' : '❌';
    const label = r.pass ? 'PASS' : 'FAIL';
    const pad = ' '.repeat(longest - r.name.length + 2);
    const note = r.note ? `  ← ${r.note}` : '';
    const err  = r.error ? `  [error: ${r.error}]` : '';
    console.log(`  ${icon}  ${r.name}${pad}${label}${note}${err}`);
  }

  console.log();
  const passed = results.filter(r => r.pass).length;
  const failed = results.length - passed;
  console.log(`  Total: ${results.length}   Passed: ${passed}   Failed: ${failed}`);
  hr();
  console.log();

  rl.close();
}

main().catch(e => { console.error(e); rl.close(); process.exit(1); });
