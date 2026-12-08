// Local dev only: serves web/ and mounts /api/check. Not deployed. Run: node dev-server.mjs
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, extname } from 'node:path';

if (!process.env.COINGECKO_API_KEY && existsSync(join(homedir(), '.env'))) {
  for (const l of readFileSync(join(homedir(), '.env'), 'utf8').split(/\r?\n/)) {
    const m = l.match(/^COINGECKO_API_KEY=(.*)$/);
    if (m) process.env.COINGECKO_API_KEY = m[1].trim().replace(/^["']|["']$/g, '');
  }
}
// 'GROQ_API_KEY' powers the chat; read the same way as the CoinGecko key.
if (!process.env.GROQ_API_KEY && existsSync(join(homedir(), '.env'))) {
  const m = readFileSync(join(homedir(), '.env'), 'utf8').match(/^GROQ_API_KEY=(.*)$/m);
  if (m) process.env.GROQ_API_KEY = m[1].trim().replace(/^["']|["']$/g, '');
}
const { default: check } = await import('./web/api/check.mjs');
const { default: token } = await import('./web/api/token.mjs');
const { default: chat } = await import('./web/api/chat.mjs');
const root = new URL('./web/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg' };
const csp = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8')).headers[0].headers.find(h => h.key === 'Content-Security-Policy').value;

createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  const api = { '/api/check': check, '/api/token': token, '/api/chat': chat }[u.pathname];
  if (api) {
    const r = { setHeader: (k, v) => res.setHeader(k, v), status(c) { res.statusCode = c; return this; }, json(b) { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(b)); } };
    let raw = '';
    for await (const c of req) { raw += c; if (raw.length > 20000) break; }
    let body; try { body = JSON.parse(raw); } catch {}
    return api({ body, method: req.method, query: Object.fromEntries(u.searchParams), headers: req.headers }, r);
  }
  const p = u.pathname === '/' ? '/index.html' : u.pathname;
  if (!['/index.html', '/app.js', '/hero.js', '/viz.js', '/chat.js', '/quote.js', '/share.js', '/favicon.svg', '/logo.png', '/icon.png', '/og.jpg'].includes(p)) { res.statusCode = 404; return res.end('not found'); }
  res.setHeader('content-type', types[extname(p)]); res.setHeader('content-security-policy', csp);
  res.end(readFileSync(join(root, p)));
}).listen(5173, '127.0.0.1', () => console.log('http://127.0.0.1:5173'));
