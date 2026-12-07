// "Ask your wallet" panel. Answers go in with textContent, never innerHTML.
// Guarded lookups so app.js can load without a full page (tests).
const $ = id => globalThis.document?.getElementById(id);
let wallet = null, busy = false;

export function setWallet(d) {
  wallet = d;
  suggest();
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
  box.replaceChildren(...list.map(q => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = q;
    b.addEventListener('click', () => ask(q));
    return b;
  }));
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
  } catch {
    reply.textContent = 'No connection. Check your network and try again.';
  }
  busy = false;
  $('chatSend').disabled = false;
  $('chatLog').scrollTop = $('chatLog').scrollHeight;
}

function toggle(open) {
  $('chat').hidden = !open;
  $('chatOpen').setAttribute('aria-expanded', String(open));
  if (open && !$('chatLog').childElementCount) say(wallet ? 'Ask me about this wallet.' : 'Check a wallet first, then ask me about it. You can also ask how this works.');
  (open ? $('chatInput') : $('chatOpen')).focus();
}

if ($('chatForm')) {
  suggest();
  $('chatOpen').addEventListener('click', () => toggle($('chat').hidden));
  $('chatClose').addEventListener('click', () => toggle(false));
  $('chat').addEventListener('keydown', e => { if (e.key === 'Escape') toggle(false); });
  $('chatForm').addEventListener('submit', e => {
    e.preventDefault();
    const q = $('chatInput').value.trim();
    if (!busy) $('chatInput').value = '';
    ask(q);
  });
}
