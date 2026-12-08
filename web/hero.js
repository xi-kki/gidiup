// Magnifying glass: clear lens. Where it passes over the paper number, the cash-out number shows through.
// Follows a mouse, can be dragged by touch. Decoration over a sample result.
(() => {
  const field = document.getElementById('field'), lens = document.getElementById('lens');
  if (!field || !lens) return;
  const num = field.querySelector('.paper-num b');
  const paper = field.querySelector('.paper-num');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  // Centre of the big number, in field pixels.
  const centre = () => {
    const f = field.getBoundingClientRect(), n = num.getBoundingClientRect();
    return { x: n.left + n.width / 2 - f.left, y: n.top + n.height / 2 - f.top };
  };
  // x, y are fractions of the field. REST is clear of the number, so the paper value reads first.
  const REST = { x: 0.82, y: 0.82 };
  let x = REST.x, y = REST.y, tx = x, ty = y, raf = 0, timers = [];
  const place = () => {
    const w = field.clientWidth, h = field.clientHeight;
    if (!w) return;
    const half = lens.offsetWidth / 2, R = half - lens.clientLeft, c = centre();
    const px = clamp(x * w, half, w - half), py = clamp(y * h, half, h - half);
    lens.style.transform = `translate(${px}px, ${py}px)`;
    field.style.setProperty('--x', px + 'px');
    field.style.setProperty('--y', py + 'px');
    field.style.setProperty('--r', R + 'px');
    field.style.setProperty('--ny', c.y + 'px');
    // Fade the paper number while the glass touches it, so mixed digits never read as a third number.
    const f = field.getBoundingClientRect(), n = num.getBoundingClientRect();
    const dx = px - clamp(px, n.left - f.left, n.right - f.left);
    const dy = py - clamp(py, n.top - f.top + n.height * 0.2, n.bottom - f.top - n.height * 0.2);
    paper.style.opacity = Math.hypot(dx, dy) < R ? 0.4 : 1;
  };
  const tick = () => {
    x += (tx - x) * 0.09; y += (ty - y) * 0.09;
    place();
    raf = Math.abs(tx - x) + Math.abs(ty - y) > 0.002 ? requestAnimationFrame(tick) : 0;
  };
  const go = () => { if (calm) { x = tx; y = ty; place(); } else if (!raf) raf = requestAnimationFrame(tick); };
  const home = () => { tx = REST.x; ty = REST.y; go(); };
  const onNumber = () => { const c = centre(); tx = c.x / field.clientWidth; ty = c.y / field.clientHeight; go(); };
  const aim = e => {
    timers.forEach(clearTimeout);
    const r = field.getBoundingClientRect();
    tx = clamp((e.clientX - r.left) / r.width, 0, 1);
    ty = clamp((e.clientY - r.top) / r.height, 0, 1);
    go();
  };
  field.addEventListener('pointermove', aim);
  field.addEventListener('pointerdown', aim);
  field.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') home(); });
  addEventListener('resize', place);
  place();
  // One demo pass on load: onto the number, hold, back to rest.
  if (!calm) timers = [setTimeout(onNumber, 900), setTimeout(home, 3600)];
})();

// Fonts are added after load so a slow font server never leaves the page blank.
document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=Inter+Tight:wght@400;500;800&family=JetBrains+Mono:wght@400;500&display=swap' }));
