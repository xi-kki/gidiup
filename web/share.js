// A picture of the result to share. Drawn in the browser; it never holds the wallet address.
export const cardLines = (screen, cash) => ['My wallet screen says', screen, 'I could cash out about', cash, 'Estimate, if sold all at once on Solana', 'gidiup.vercel.app  ·  Data by CoinGecko API'];

export async function shareCard(screen, cash) {
  const [a, b, c, d, e, f] = cardLines(screen, cash);
  const canvas = document.createElement('canvas');
  canvas.width = 1200; canvas.height = 675;
  const g = canvas.getContext('2d');
  await document.fonts.ready;
  const text = (s, y, size, weight, colour) => { g.font = `${weight} ${size}px "Inter Tight", Inter, sans-serif`; g.fillStyle = colour; g.fillText(s, 80, y); };
  g.fillStyle = '#0c1d14'; g.fillRect(0, 0, 1200, 675);
  text('Gidiup', 100, 44, 800, '#c8f26a');
  text(a, 200, 34, 500, '#9fb3a3'); text(b, 305, 112, 800, '#eef6ea');
  text(c, 385, 34, 500, '#9fb3a3'); text(d, 500, 128, 800, '#c8f26a');
  text(e, 570, 28, 500, '#9fb3a3'); text(f, 625, 28, 700, '#eef6ea');
  const blob = await new Promise(done => canvas.toBlob(done, 'image/png'));
  const file = new File([blob], 'gidiup.png', { type: 'image/png' });
  // Phones get the share sheet; everything else saves the picture.
  if (navigator.canShare?.({ files: [file] }) && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({ files: [file] }); return; } catch (err) { if (err.name === 'AbortError') return; }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'gidiup.png';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}
