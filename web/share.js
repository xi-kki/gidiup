// The exit receipt: a picture of the result, drawn in the browser. It never holds the wallet address.
export function receiptLines({ paper, cash, per100, tokens, date }) {
  return {
    title: 'EXIT RECEIPT', date, tokens: `${tokens} tokens checked`,
    paper, cash, per100: `Of every $100 on screen, about $${per100} is cash.`,
    note: 'Estimate, if sold all at once on Solana', footer: 'Data by CoinGecko API  ·  gidiup.vercel.app',
  };
}

const W = 900, H = 1300, ACID = '#c8f26a', INK = '#eef6ea', MUTE = '#8ea595', CYAN = '#5ce1e6', VIOLET = '#a78bfa';

export async function makeReceipt(data) {
  const r = receiptLines(data);
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const g = canvas.getContext('2d');
  await document.fonts.ready;
  const mono = (size, weight = 500) => `${weight} ${size}px ui-monospace, "Cascadia Mono", Consolas, monospace`;
  const sans = (size, weight = 800) => `${weight} ${size}px "Inter Tight", Inter, system-ui, sans-serif`;
  const write = (s, x, y, font, colour, align = 'left') => { g.font = font; g.fillStyle = colour; g.textAlign = align; g.fillText(s, x, y, W - 140); };
  const holo = (x0, x1) => { const h = g.createLinearGradient(x0, 0, x1, H); h.addColorStop(0, ACID); h.addColorStop(.5, CYAN); h.addColorStop(1, VIOLET); return h; };

  // Night sky, a glow and a faint grid.
  g.fillStyle = '#06100b'; g.fillRect(0, 0, W, H);
  const glow = g.createRadialGradient(W * .8, 130, 10, W * .8, 130, 620);
  glow.addColorStop(0, 'rgba(92,225,230,.22)'); glow.addColorStop(1, 'rgba(92,225,230,0)');
  g.fillStyle = glow; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(200,242,106,.07)'; g.lineWidth = 1;
  for (let x = 0; x <= W; x += 45) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  for (let y = 0; y <= H; y += 45) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }

  // The paper strip, with a torn zigzag top and bottom and a holographic edge.
  const left = 50, right = W - 50, top = 50, bottom = H - 50, teeth = 25, step = (right - left) / teeth;
  g.beginPath(); g.moveTo(left, top);
  for (let i = 0; i < teeth; i++) { g.lineTo(left + step * (i + .5), top + 16); g.lineTo(left + step * (i + 1), top); }
  g.lineTo(right, bottom);
  for (let i = teeth; i > 0; i--) { g.lineTo(left + step * (i - .5), bottom - 16); g.lineTo(left + step * (i - 1), bottom); }
  g.closePath();
  g.fillStyle = 'rgba(14,32,23,.94)'; g.fill();
  g.shadowColor = CYAN; g.shadowBlur = 26; g.strokeStyle = holo(left, right); g.lineWidth = 3; g.stroke(); g.shadowBlur = 0;

  const dash = y => { g.setLineDash([10, 10]); g.strokeStyle = 'rgba(238,246,234,.25)'; g.lineWidth = 2; g.beginPath(); g.moveTo(100, y); g.lineTo(W - 100, y); g.stroke(); g.setLineDash([]); };

  write('Gidiup', 100, 160, sans(60), INK);
  write('◆ SOLANA', W - 100, 152, mono(26, 700), CYAN, 'right');
  write(r.title, 100, 215, mono(32, 700), ACID);
  write(r.date, W - 100, 215, mono(26), MUTE, 'right');
  write(r.tokens, 100, 258, mono(26), MUTE);
  dash(300);

  write('ON PAPER', 100, 370, mono(28), MUTE);
  write(r.paper, 100, 475, sans(116), INK);
  write('YOU COULD CASH OUT ABOUT', 100, 565, mono(28), ACID);
  g.shadowColor = ACID; g.shadowBlur = 34;
  write(r.cash, 100, 690, sans(138), ACID);
  g.shadowBlur = 0;

  // How much of every $100 is cash, as a bar of 20 cells.
  const cells = 20, filled = Math.round(Math.min(Math.max(data.per100, 0), 100) / 5), cw = (W - 200) / cells;
  for (let i = 0; i < cells; i++) { g.fillStyle = i < filled ? holo(100, W - 100) : '#1d3526'; g.fillRect(100 + i * cw, 740, cw - 8, 46); }
  write(r.per100, 100, 840, sans(34, 600), INK);
  dash(890);

  write(r.note, W / 2, 955, mono(26), MUTE, 'center');
  write('NO WALLET ADDRESS ON THIS RECEIPT', W / 2, 1000, mono(26, 700), CYAN, 'center');
  // Decoration only: bars, not a code anyone can scan.
  let x = 150;
  for (let i = 0; x < W - 150; i++) { const w = 3 + ((i * 7) % 11); g.fillStyle = holo(150, W - 150); g.fillRect(x, 1040, w, 90); x += w + 4 + (i % 3) * 2; }
  write(r.footer, W / 2, 1190, mono(26, 700), INK, 'center');

  return new Promise(done => canvas.toBlob(done, 'image/png'));
}
