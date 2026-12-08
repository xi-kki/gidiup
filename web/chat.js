// "Ask your wallet" panel. Answers go in with textContent, never innerHTML.
// Guarded lookups so app.js can load without a full page (tests).
const $ = id => globalThis.document?.getElementById(id);
let wallet = null, busy = false;

export function setWallet(d) {
  wallet = d;
  suggest();
}

const NS = 'http://www.w3.org/2000/svg';
const money = n => '$' + (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'K' : n.toFixed(n >= 100 ? 0 : 2));
const node = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };

// What you get for selling a share f (0 to 1) of a holding, on the same pool estimate as the result.
// impact is the price drop from selling all of it, so f = 1 gives the cash out figure.
export function exitAt(h, f) {
  if (!h.counted || !(h.impact >= 0) || !(f > 0)) return 0;
  const i = h.impact;
  return (f * h.valueUsd * (1 - i)) / (1 - i + f * i);
}

// Held tokens named in the text, as whole words.
export function mentioned(text, holdings) {
  const words = new Set(String(text).toUpperCase().split(/[^A-Z0-9$]+/));
  return holdings.filter(h => words.has(String(h.symbol).toUpperCase()));
}

const shape = (parent, tag, attrs) => {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  parent.append(e);
  return e;
};

// The exit slider: dashed line is what the screen promises, the filled curve is the cash, the red gap is not there.
function exitCard({ title, image, paper, get }) {
  const W = 200, H = 90, N = 40;
  const x = f => Math.round(f * W * 10) / 10;
  const y = v => Math.round((H - 2 - (paper > 0 ? v / paper : 0) * (H - 6)) * 10) / 10;
  const box = node('div', 'tok'), head = node('div', 'tokhead');
  if (/^https:/.test(image || '')) { const img = node('img'); img.src = image; img.alt = ''; img.width = img.height = 22; head.append(img); }
  head.append(node('b', '', title));
  const svg = document.createElementNS(NS, 'svg');
  for (const [k, v] of [['viewBox', `0 0 ${W} ${H}`], ['class', 'curve'], ['preserveAspectRatio', 'none'], ['aria-hidden', 'true']]) svg.setAttribute(k, v);
  const pts = Array.from({ length: N + 1 }, (_, k) => `${x(k / N)} ${y(get(k / N))}`).join('L');
  shape(svg, 'path', { class: 'gap', d: `M0 ${y(0)}L${W} ${y(paper)}L${pts.split('L').reverse().join('L')}Z` });
  shape(svg, 'path', { class: 'cash', d: `M${pts}L${W} ${H}L0 ${H}Z` });
  shape(svg, 'path', { class: 'real', d: 'M' + pts });
  shape(svg, 'path', { class: 'paper', d: `M0 ${y(0)}L${W} ${y(paper)}` });
  const mark = shape(svg, 'line', { class: 'mark', y1: 0, y2: H });

  const nums = node('div', 'nums');
  const col = (label, cls) => { const c = node('div'), b = node('b', cls); c.append(node('span', '', label), b); nums.append(c); return b; };
  const screen = col('Screen says', ''), real = col('You get', 'Fine'), gone = col('Not there', 'Risky');
  const slide = node('input', 'slide');
  Object.assign(slide, { type: 'range', min: 1, max: 100, value: 100 });
  slide.setAttribute('aria-label', 'How much of ' + title + ' to sell');
  const note = node('div', 'toknote');
  const update = () => {
    const f = slide.value / 100, got = get(f);
    mark.setAttribute('x1', x(f)); mark.setAttribute('x2', x(f));
    screen.textContent = money(paper * f);
    real.textContent = money(got);
    gone.textContent = money(Math.max(paper * f - got, 0));
    note.textContent = 'Drag. Selling ' + slide.value + '% (estimate).';
  };
  slide.addEventListener('input', update);
  update();
  box.append(head, nums, svg, slide, note);
  return box;
}

const biggest = n => [...(wallet?.uncounted || []), ...(wallet?.holdings || [])].sort((a, b) => b.valueUsd - a.valueUsd).slice(0, n);

const tokenCard = h => exitCard({ title: h.symbol || '?', image: h.image, paper: h.valueUsd, get: f => exitAt(h, f) });

const walletCard = () => {
  const all = biggest(60);
  return exitCard({ title: 'Your biggest holdings together', paper: all.reduce((t, h) => t + h.valueUsd, 0), get: f => all.reduce((t, h) => t + exitAt(h, f), 0) });
};

function charts(cards) {
  if (!cards.length) return;
  const box = node('div', 'toks');
  box.append(...cards, node('p', 'toknote', 'Pool data by CoinGecko API.'));
  $('chatLog').append(box);
  box.scrollIntoView({ block: 'nearest' });
}

function say(text, mine) {
  const p = document.createElement('p');
  p.className = mine ? 'msg me' : 'msg';
  p.textContent = text;
  $('chatLog').append(p);
  $('chatLog').scrollTop = $('chatLog').scrollHeight;
  return p;
}

function suggest() {
  const box = $('asks');
  if (!box) return;
  const list = wallet ? ['Why is my cash out so low?', 'Which tokens are risky?', 'What is not counted?'] : ['How does this work?', 'What is paper value?'];
  const chip = (label, run) => { const b = node('button', '', label); b.type = 'button'; b.addEventListener('click', run); return b; };
  box.replaceChildren(...(wallet ? [chip('Try selling it', () => { say('What happens if I sell?', true); charts([walletCard(), ...biggest(2).map(tokenCard)]); })] : []), ...list.map(q => chip(q, () => ask(q))));
}

async function ask(question) {
  if (busy || !question) return;
  busy = true;
  $('chatSend').disabled = true;
  say(question, true);
  const reply = say('Thinking…');
  try {
    const r = await fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ question, wallet }) });
    const d = await r.json().catch(() => ({}));
    reply.textContent = r.ok ? d.answer : d.error || 'Something went wrong. Try again.';
    if (r.ok) charts(mentioned(question, biggest(30)).slice(0, 3).map(tokenCard));
  } catch {
    reply.textContent = 'No connection. Check your network and try again.';
  }
  busy = false;
  $('chatSend').disabled = false;
  $('chatLog').scrollTop = $('chatLog').scrollHeight;
}

// The chat behaves like a window: closed, open, min (title bar only) or max (whole screen).
export function nextState(state, action) {
  if (action === 'close') return 'closed';
  if (action === 'min') return state === 'min' ? 'open' : 'min';
  if (action === 'max') return state === 'max' ? 'open' : 'max';
  if (action === 'knight') return state === 'closed' || state === 'min' ? 'open' : 'min';
  if (action === 'escape') return state === 'max' ? 'open' : 'min';
  return state;
}

let view = 'closed';
function act(action) {
  view = nextState(view, action);
  const box = $('chat'), showing = view === 'open' || view === 'max';
  box.hidden = view === 'closed';
  box.classList.toggle('min', view === 'min');
  box.classList.toggle('max', view === 'max');
  $('shade').hidden = !showing;
  $('chatOpen').hidden = view === 'max';
  $('chatOpen').querySelector('.dot').textContent = view === 'min' ? 'Back' : 'Ask';
  $('chatOpen').setAttribute('aria-expanded', String(showing));
  const label = (id, text, title) => { $(id).setAttribute('aria-label', text); $(id).title = title; };
  label('chatMax', view === 'max' ? 'Make the chat smaller' : 'Fill the screen', view === 'max' ? 'Restore' : 'Maximise');
  label('chatMin', view === 'min' ? 'Open the chat again' : 'Minimise chat', view === 'min' ? 'Restore' : 'Minimise');
  $('chatMax').querySelector('path').setAttribute('d', view === 'max' ? 'M2 5h7v7H2zM5 5V2h7v7H9' : 'M3 3h8v8H3z');
  if (view === 'closed') $('chatLog').replaceChildren(); // close ends the conversation, minimise keeps it
  if (showing && !$('chatLog').childElementCount) say(wallet ? 'Ask me about this wallet.' : 'Check a wallet first, then ask me about it. You can also ask how this works.');
  if (action === 'knight' && showing) $('chatInput').focus();
}

if ($('chatForm')) {
  suggest();
  for (const [id, action] of [['chatOpen', 'knight'], ['chatMin', 'min'], ['chatMax', 'max'], ['chatClose', 'close'], ['shade', 'min']]) $(id).addEventListener('click', () => act(action));
  $('chat').addEventListener('keydown', e => { if (e.key === 'Escape') act('escape'); });
  $('chatForm').addEventListener('submit', e => {
    e.preventDefault();
    const q = $('chatInput').value.trim();
    if (!busy) $('chatInput').value = '';
    ask(q);
  });
}
