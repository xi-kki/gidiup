// All text from the API goes in with textContent, never innerHTML.
import { findAddress, check } from './lib.js';

const $ = id => document.getElementById(id);
const el = (tag, text, cls) => { const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; };

async function run(text) {
  const out = $('out'), address = findAddress(text);
  if (!address) return out.replaceChildren(el('p', 'We found no Solana address there. Paste one above.', 'Check'));
  $('address').value = address;
  out.replaceChildren(el('p', 'Checking…'));
  const r = await check(fetch, address);
  if (r.error) return out.replaceChildren(el('p', r.error, 'Risky'));
  const list = el('ul', '');
  list.append(...r.lines.map(line => el('li', line)));
  out.replaceChildren(el('h2', r.title), ...(r.badge ? [el('span', r.badge, 'badge ' + r.level)] : []), list);
}

$('form').addEventListener('submit', e => { e.preventDefault(); run($('address').value); });
const asked = new URLSearchParams(location.search);
if (asked.get('asked')) run(asked.get('address'));
