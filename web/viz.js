// Exit map: one bubble per token. Size follows paper value (compressed), the fill is the share you could sell.
export function pack(values, width) {
  const max = Math.max(...values, 1);
  const big = width * 0.2, small = Math.max(18, width * 0.045);
  const nodes = [];
  const radii = values.map(v => small + (big - small) * Math.pow(Math.max(v, 0) / max, 0.25));
  // Many similar tokens would not fit side by side, so shrink them all until the map stays wide.
  const area = radii.reduce((t, r) => t + Math.PI * r * r, 0);
  const fit = Math.min(1, Math.sqrt((width * width * 0.28) / area));
  radii.forEach((full, i) => {
    const r = full * fit;
    // Walk out along a spiral until the bubble touches nothing.
    for (let step = 0; ; step++) {
      const a = step * 0.35, d = step * 0.6;
      const x = width / 2 + Math.cos(a) * d * 1.3, y = Math.sin(a) * d;
      if (x - r < 0 || x + r > width) continue;
      if (nodes.every(n => Math.hypot(n.x - x, n.y - y) >= n.r + r + 3)) { nodes.push({ i, x, y, r }); break; }
    }
  });
  const top = Math.min(...nodes.map(n => n.y - n.r));
  nodes.forEach(n => { n.y -= top; });
  return { nodes, height: Math.max(...nodes.map(n => n.y + n.r), 0) };
}

const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };

export function drawMap(box, holdings, onPick) {
  if (!holdings.length) { box.replaceChildren(); return; }
  const width = Math.max(box.clientWidth, 280);
  const { nodes, height } = pack(holdings.map(h => h.valueUsd), width);
  const root = svg('svg', { viewBox: `-12 -12 ${width + 24} ${height + 24}`, width: '100%' });
  for (const [order, n] of nodes.entries()) {
    const h = holdings[n.i];
    const share = h.counted && h.valueUsd > 0 ? Math.min(h.proceedsUsd / h.valueUsd, 1) : 0;
    const g = svg('g', { class: 'bubble ' + h.verdict, transform: `translate(${n.x} ${n.y})`, tabindex: 0, role: 'button',
      'aria-label': `${h.symbol}: ${h.verdict}. About ${Math.round(share * 100)}% of its value could be sold.` });
    // The outer group holds the position, the inner one pops in. Both animations inherit the delay.
    const pop = svg('g', { class: 'pop' });
    g.style.animationDelay = order * 60 + 'ms';
    pop.append(svg('circle', { r: n.r, class: 'paperc' + (h.verdict === 'Risky' ? ' ring' : '') }));
    // The area of the fill is exact: the share of the circle you could turn into cash.
    if (share > 0) pop.append(svg('circle', { r: n.r * Math.sqrt(share), class: 'cashc' }));
    const s = n.r;
    const size = Math.max(10, Math.min(n.r * 0.26, 24));
    const label = svg('text', { 'text-anchor': 'middle', dy: '.35em', 'font-size': size });
    label.textContent = (h.symbol || '?').slice(0, 6);
    pop.append(label);
    if (h.image) {
      const img = svg('image', { href: h.image, x: -s * 0.4, y: -s * 0.62, width: s * 0.8, height: s * 0.8, style: 'clip-path:circle(50%)', preserveAspectRatio: 'xMidYMid slice' });
      img.addEventListener('load', () => label.setAttribute('y', n.r * 0.5));
      img.addEventListener('error', () => img.remove());
      pop.append(img);
    }
    g.append(pop);
    g.addEventListener('click', () => onPick(h));
    g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(h); } });
    root.append(g);
  }
  box.replaceChildren(root);
}
