/// <reference types="@fastly/js-compute" />

import { ConfigStore } from 'fastly:config-store';
import { Backend } from 'fastly:backend';

// Edge MCP Gateway — Fastly Compute (JavaScript / Service Worker)
// Exposes any Shopify store as an MCP server.
// Target store and display name are read from the 'mcp_config' Config Store at runtime.

function shopifyConfig() {
  const store = new ConfigStore('mcp_config');
  const host = store.get('store_host') ?? 'www.allbirds.com';
  const storeName = store.get('store_name') ?? host;
  const backend = new Backend({
    name: `shopify_${host.replace(/[^a-zA-Z0-9]/g, '_')}`,
    target: host,
    useSSL: true,
    hostOverride: host,
    connectTimeout: 5000,
    firstByteTimeout: 15000,
    betweenBytesTimeout: 10000,
  });
  return {
    storeHost: `https://${host}`,
    storeName,
    fetchOpts: {
      backend,
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; MCP-Gateway/1.0)',
        Accept: 'application/json'
      }
    }
  };
}

// Browser UI served at GET /
const UI_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{{STORE_NAME}} MCP Gateway</title>
<style>
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: system-ui, sans-serif; background: #f5f5f5; color: #111; min-height: 100vh; }
  header { background: #111; color: #fff; padding: 1.25rem 2rem; }
  header h1 { font-size: 1.25rem; font-weight: 700; letter-spacing: -0.02em; }
  header p { font-size: 0.8rem; color: #aaa; margin-top: 0.2rem; }
  main { max-width: 960px; margin: 2rem auto; padding: 0 1rem; }
  .tabs { display: flex; gap: 0.5rem; margin-bottom: 1.5rem; }
  .tab-btn { padding: 0.5rem 1.25rem; border: 1.5px solid #ddd; border-radius: 6px;
    background: #fff; cursor: pointer; font-size: 0.9rem; font-weight: 500; color: #555; }
  .tab-btn.active { background: #111; color: #fff; border-color: #111; }
  .panel { display: none; } .panel.active { display: block; }
  .row { display: flex; gap: 0.75rem; margin-bottom: 1.25rem; align-items: flex-end; flex-wrap: wrap; }
  input[type=text], input[type=number] {
    border: 1.5px solid #ddd; border-radius: 6px; padding: 0.55rem 0.85rem;
    font-size: 0.95rem; background: #fff; outline: none; }
  input[type=text] { flex: 1; min-width: 200px; }
  input[type=number] { width: 80px; }
  input:focus { border-color: #111; }
  button.primary { padding: 0.55rem 1.5rem; background: #111; color: #fff;
    border: none; border-radius: 6px; font-size: 0.95rem; cursor: pointer; white-space: nowrap; }
  button.primary:hover { background: #333; }
  button.primary:disabled { background: #999; cursor: default; }
  .error { background: #fee; color: #c00; border: 1px solid #fcc; border-radius: 6px;
    padding: 0.75rem 1rem; margin-bottom: 1rem; font-size: 0.9rem; }
  .spinner { display: none; color: #888; font-size: 0.9rem; margin-bottom: 1rem; }
  .spinner.show { display: block; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 1rem; }
  .card { background: #fff; border: 1.5px solid #eee; border-radius: 10px; overflow: hidden;
    display: flex; flex-direction: column; }
  .card img { width: 100%; height: 180px; object-fit: cover; background: #f0f0f0; }
  .card-body { padding: 0.85rem; flex: 1; display: flex; flex-direction: column; gap: 0.3rem; }
  .card-name { font-weight: 600; font-size: 0.9rem; line-height: 1.3; }
  .card-price { font-size: 0.95rem; }
  .card-price s { color: #999; margin-left: 0.3rem; font-size: 0.85rem; }
  .badge { display: inline-block; font-size: 0.72rem; font-weight: 600; padding: 0.15rem 0.5rem;
    border-radius: 4px; margin-right: 0.3rem; }
  .badge-sale { background: #fff3cd; color: #856404; }
  .badge-in { background: #d1fae5; color: #065f46; }
  .badge-out { background: #fee2e2; color: #991b1b; }
  .handle-btn { margin-top: auto; padding: 0.4rem 0; background: none; border: none;
    color: #888; font-size: 0.78rem; cursor: pointer; text-align: left; }
  .handle-btn:hover { color: #111; text-decoration: underline; }
  .product-detail { background: #fff; border: 1.5px solid #eee; border-radius: 10px;
    padding: 1.5rem; display: flex; gap: 1.5rem; flex-wrap: wrap; }
  .product-img { width: 260px; max-width: 100%; height: 260px; object-fit: cover;
    border-radius: 8px; background: #f0f0f0; flex-shrink: 0; }
  .product-info { flex: 1; min-width: 200px; }
  .product-info h2 { font-size: 1.3rem; font-weight: 700; margin-bottom: 0.4rem; }
  .product-meta { color: #666; font-size: 0.85rem; margin-bottom: 0.75rem; }
  .product-desc { font-size: 0.9rem; line-height: 1.6; color: #333; margin-bottom: 1rem;
    max-height: 120px; overflow-y: auto; }
  .tags { display: flex; flex-wrap: wrap; gap: 0.4rem; margin-bottom: 1rem; }
  .tag { background: #f0f0f0; border-radius: 4px; padding: 0.2rem 0.55rem;
    font-size: 0.75rem; color: #555; }
  table { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
  th { text-align: left; padding: 0.4rem 0.6rem; border-bottom: 2px solid #eee;
    color: #555; font-weight: 600; }
  td { padding: 0.4rem 0.6rem; border-bottom: 1px solid #f0f0f0; }
  .in-stock { color: #065f46; font-weight: 600; }
  .out-stock { color: #991b1b; }
  @media (max-width: 600px) {
    .product-detail { flex-direction: column; }
    .product-img { width: 100%; height: 220px; }
  }
</style>
</head>
<body>
<header>
  <h1>{{STORE_NAME}} MCP Gateway</h1>
  <p>Edge MCP server &middot; Fastly Compute &middot; POST /mcp</p>
</header>
<main>
  <div class="tabs">
    <button class="tab-btn active" onclick="showTab('search')">Search Products</button>
    <button class="tab-btn" onclick="showTab('product')">Get Product</button>
  </div>

  <div id="panel-search" class="panel active">
    <div class="row">
      <input type="text" id="q" placeholder="e.g. grey wool runners"
        onkeydown="if(event.key==='Enter')doSearch()">
      <input type="number" id="limit" value="10" min="1" max="25" title="Max results">
      <button class="primary" id="search-btn" onclick="doSearch()">Search</button>
    </div>
    <div id="search-error" class="error" style="display:none"></div>
    <p class="spinner" id="search-spin">Searching…</p>
    <div id="search-results" class="grid"></div>
  </div>

  <div id="panel-product" class="panel">
    <div class="row">
      <input type="text" id="handle" placeholder="e.g. mens-wool-runners-dapple-grey"
        onkeydown="if(event.key==='Enter')doProduct()">
      <button class="primary" id="product-btn" onclick="doProduct()">Get Product</button>
    </div>
    <div id="product-error" class="error" style="display:none"></div>
    <p class="spinner" id="product-spin">Loading…</p>
    <div id="product-result"></div>
  </div>
</main>
<script>
function showTab(tab) {
  document.querySelectorAll('.tab-btn').forEach((b, i) =>
    b.classList.toggle('active', ['search', 'product'][i] === tab));
  document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
  document.getElementById('panel-' + tab).classList.add('active');
}

async function callMcp(method, params) {
  const resp = await fetch('/mcp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method, params })
  });
  const data = await resp.json();
  if (data.error) throw new Error(data.error.message || JSON.stringify(data.error));
  return data.result;
}

function setLoading(prefix, on) {
  document.getElementById(prefix + '-spin').classList.toggle('show', on);
  document.getElementById(prefix + '-btn').disabled = on;
  document.getElementById(prefix + '-error').style.display = 'none';
}

function showError(prefix, msg) {
  const el = document.getElementById(prefix + '-error');
  el.textContent = msg;
  el.style.display = 'block';
}

function goToProduct(handle) {
  document.getElementById('handle').value = handle;
  showTab('product');
  doProduct();
}

async function doSearch() {
  const q = document.getElementById('q').value.trim();
  if (!q) return;
  const limit = parseInt(document.getElementById('limit').value) || 10;
  setLoading('search', true);
  document.getElementById('search-results').innerHTML = '';
  try {
    const result = await callMcp('tools/call', { name: 'search_products', arguments: { query: q, limit } });
    const { products } = JSON.parse(result.content[0].text);
    document.getElementById('search-results').innerHTML = products.length
      ? products.map(p => \`
          <div class="card">
            \${p.image ? \`<img src="\${p.image}" alt="\${p.name}" loading="lazy">\` : ''}
            <div class="card-body">
              <div class="card-name">\${p.name}</div>
              <div class="card-price">
                $\${p.price}
                \${p.on_sale && p.original_price ? \`<s>$\${p.original_price}</s>\` : ''}
              </div>
              <div>
                \${p.on_sale ? '<span class="badge badge-sale">Sale</span>' : ''}
                \${p.available
                  ? '<span class="badge badge-in">In stock</span>'
                  : '<span class="badge badge-out">Sold out</span>'}
              </div>
              <button class="handle-btn" onclick="goToProduct('\${p.handle}')">\${p.handle} &rarr;</button>
            </div>
          </div>\`).join('')
      : '<p style="color:#888;font-size:.9rem">No products found.</p>';
  } catch (e) {
    showError('search', e.message);
  } finally {
    setLoading('search', false);
  }
}

async function doProduct() {
  const handle = document.getElementById('handle').value.trim();
  if (!handle) return;
  setLoading('product', true);
  document.getElementById('product-result').innerHTML = '';
  try {
    const result = await callMcp('tools/call', { name: 'get_product', arguments: { handle } });
    const p = JSON.parse(result.content[0].text);
    if (p.error) throw new Error(p.error);
    document.getElementById('product-result').innerHTML = \`
      <div class="product-detail">
        \${p.images && p.images[0] ? \`<img class="product-img" src="\${p.images[0]}" alt="\${p.name}">\` : ''}
        <div class="product-info">
          <h2>\${p.name}</h2>
          <p class="product-meta">\${[p.vendor, p.type].filter(Boolean).join(' &middot; ')}</p>
          \${p.description ? \`<p class="product-desc">\${p.description}</p>\` : ''}
          \${p.tags && p.tags.length ? \`<div class="tags">\${p.tags.map(t => '<span class="tag">' + t + '</span>').join('')}</div>\` : ''}
          \${p.variants && p.variants.length ? \`
            <table>
              <thead><tr><th>Size</th><th>Price</th><th>SKU</th><th>Stock</th></tr></thead>
              <tbody>\${p.variants.map(v =>
                '<tr>' +
                '<td>' + v.size + '</td>' +
                '<td>$' + v.price + '</td>' +
                '<td style="color:#888;font-size:.8rem">' + (v.sku || '&mdash;') + '</td>' +
                '<td class="' + (v.in_stock ? 'in-stock' : 'out-stock') + '">' +
                  (v.in_stock ? '&check; ' + v.inventory : 'Out') +
                '</td></tr>'
              ).join('')}</tbody>
            </table>\` : ''}
        </div>
      </div>\`;
  } catch (e) {
    showError('product', e.message);
  } finally {
    setLoading('product', false);
  }
}
</script>
</body>
</html>`;

addEventListener('fetch', event => {
  event.respondWith(handleRequest(event.request));
});

async function handleRequest(req) {
  const url = new URL(req.url);
  const config = shopifyConfig();

  if (url.pathname === '/' && req.method === 'GET') {
    return new Response(UI_HTML.replaceAll('{{STORE_NAME}}', config.storeName), {
      status: 200,
      headers: { 'content-type': 'text/html; charset=utf-8' }
    });
  }

  if (url.pathname === '/.well-known/mcp' && req.method === 'GET') {
    return json({
      name: 'edge-mcp-gateway',
      version: '0.1.0',
      description: `MCP gateway for ${config.storeName}`,
      transport: 'http',
      endpoint: '/mcp'
    });
  }

  if (url.pathname === '/mcp' && req.method === 'POST') {
    const body = await req.json();
    const res = await handleMcp(body, config);
    // MCP notifications (no id) get 204, not a JSON body
    if (res === null) return new Response(null, { status: 204 });
    return json(res);
  }

  return new Response('Not found', { status: 404 });
}

async function handleMcp(msg, config) {
  const { id, method, params } = msg;

  // Notifications carry no id; acknowledge silently
  if (id === undefined) return null;

  switch (method) {
    case 'initialize':
      return rpc(id, {
        protocolVersion: '2024-11-05',
        capabilities: { tools: {} },
        serverInfo: { name: 'edge-mcp-gateway', version: '0.1.0' }
      });
    case 'tools/list':
      return rpc(id, { tools: listTools(config.storeName) });
    case 'tools/call':
      return rpc(id, await callTool(params?.name, params?.arguments || {}, config));
    default:
      return rpcError(id, -32601, `Method not found: ${method}`);
  }
}

function rpc(id, result) {
  return { jsonrpc: '2.0', id, result };
}

function rpcError(id, code, message) {
  return { jsonrpc: '2.0', id, error: { code, message } };
}

function listTools(storeName) {
  return [
    {
      name: 'search_products',
      description: `Search the ${storeName} catalog by keyword`,
      inputSchema: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Search query' },
          limit: { type: 'integer', default: 10, description: 'Max results (capped at 25)' }
        },
        required: ['query']
      }
    },
    {
      name: 'get_product',
      description: 'Get full product details by handle (URL slug)',
      inputSchema: {
        type: 'object',
        properties: {
          handle: { type: 'string', description: 'Product handle, e.g. mens-wool-runners' }
        },
        required: ['handle']
      }
    }
  ];
}

async function callTool(name, args, config) {
  let data;
  if (name === 'search_products') {
    data = await searchProducts(args.query, Math.min(args.limit ?? 10, 25), config);
  } else if (name === 'get_product') {
    data = await getProduct(args.handle, config);
  } else {
    return { isError: true, content: [{ type: 'text', text: `Unknown tool: ${name}` }] };
  }
  return { content: [{ type: 'text', text: JSON.stringify(data, null, 2) }] };
}

async function searchProducts(query, limit = 10, { storeHost, fetchOpts }) {
  const path = `/search/suggest.json?q=${encodeURIComponent(query)}&resources[type]=product&resources[limit]=${limit}`;
  const resp = await fetch(`${storeHost}${path}`, fetchOpts);
  if (!resp.ok) return { error: `Search failed: HTTP ${resp.status}` };
  const data = await resp.json();
  const products = data?.resources?.results?.products ?? [];
  return {
    query,
    count: products.length,
    products: products.map(p => ({
      name: p.title,
      handle: p.handle,
      price: p.price,
      original_price: p.compare_at_price_max,
      on_sale: !!(p.compare_at_price_max && p.compare_at_price_max !== p.price),
      available: p.available,
      type: p.type,
      image: p.image,
      url: `${storeHost}${p.url ?? ''}`
    }))
  };
}

async function getProduct(handle, { storeHost, fetchOpts }) {
  const path = `/products/${encodeURIComponent(handle)}.json`;
  const resp = await fetch(`${storeHost}${path}`, fetchOpts);
  if (!resp.ok) return { error: `Product not found: ${handle}` };
  const data = await resp.json();
  const product = data.product ?? {};
  return {
    name: product.title,
    handle: product.handle,
    description: stripHtml(product.body_html || ''),
    type: product.product_type,
    vendor: product.vendor,
    tags: product.tags ? product.tags.split(', ').filter(Boolean) : [],
    variants: (product.variants || []).map(v => ({
      size: v.title,
      sku: v.sku,
      price: v.price,
      in_stock: (v.inventory_quantity || 0) > 0,
      inventory: v.inventory_quantity
    })),
    images: (product.images || []).map(img => img.src),
    url: `${storeHost}/products/${product.handle}`
  };
}

function stripHtml(html) {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj, null, 2), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' }
  });
}
