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
const { default: check } = await import('./web/api/check.mjs');
const root = new URL('./web/', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml' };
const csp = JSON.parse(readFileSync(join(root, 'vercel.json'), 'utf8')).headers[0].headers.find(h => h.key === 'Content-Security-Policy').value;

createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  if (u.pathname === '/api/check') {
    const r = { setHeader: (k, v) => res.setHeader(k, v), status(c) { res.statusCode = c; return this; }, json(b) { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(b)); } };
    return check({ method: req.method, query: Object.fromEntries(u.searchParams), headers: req.headers }, r);
  }
  const p = u.pathname === '/' ? '/index.html' : u.pathname;
  if (!['/index.html', '/app.js', '/hero.js', '/favicon.svg'].includes(p)) { res.statusCode = 404; return res.end('not found'); }
  res.setHeader('content-type', types[extname(p)]); res.setHeader('content-security-policy', csp);
  res.end(readFileSync(join(root, p)));
}).listen(5173, '127.0.0.1', () => console.log('http://127.0.0.1:5173'));
