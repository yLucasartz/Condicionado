// Campo de assinatura com o dedo. Guarda os traços normalizados (0–1) para
// redesenhar se a tela girar e exporta um PNG recortado e transparente.
const INK = '#10233a';

function drawStroke(c, pts, w, h, lw) {
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.strokeStyle = INK;
  c.fillStyle = INK;
  c.lineWidth = lw;
  const p = pts.map(q => ({ x: q.x * w, y: q.y * h }));
  if (p.length === 1) { c.beginPath(); c.arc(p[0].x, p[0].y, lw / 2, 0, Math.PI * 2); c.fill(); return; }
  c.beginPath();
  c.moveTo(p[0].x, p[0].y);
  for (let i = 1; i < p.length - 1; i++) {
    c.quadraticCurveTo(p[i].x, p[i].y, (p[i].x + p[i + 1].x) / 2, (p[i].y + p[i + 1].y) / 2);
  }
  c.lineTo(p[p.length - 1].x, p[p.length - 1].y);
  c.stroke();
}

export function trimCanvas(c, pad = 10) {
  const w = c.width, h = c.height;
  const d = c.getContext('2d').getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0, i = y * w * 4 + 3; x < w; x++, i += 4) {
      if (d[i] > 10) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
  }
  if (x1 < 0) return c;
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad);
  x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
  const o = document.createElement('canvas');
  o.width = x1 - x0 + 1;
  o.height = y1 - y0 + 1;
  o.getContext('2d').drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
  return o;
}

export function createSignaturePad(canvas, { onChange = null } = {}) {
  const ctx = canvas.getContext('2d');
  let strokes = [];
  let cur = null;
  let cssW = 1, cssH = 1;
  const lineW = () => Math.max(1.8, Math.min(3.4, cssW / 150));

  function redraw() {
    ctx.clearRect(0, 0, cssW, cssH);
    for (const s of strokes) drawStroke(ctx, s, cssW, cssH, lineW());
  }
  function resize() {
    const r = canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    cssW = r.width; cssH = r.height;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    redraw();
  }
  const pos = e => {
    const r = canvas.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  };
  const changed = () => onChange && onChange(strokes.length === 0);

  canvas.style.touchAction = 'none';
  canvas.addEventListener('pointerdown', e => {
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch { /* ignora */ }
    cur = [pos(e)];
    strokes.push(cur);
    redraw();
    changed();
  });
  canvas.addEventListener('pointermove', e => {
    if (!cur) return;
    e.preventDefault();
    const evs = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : [];
    for (const ev of (evs.length ? evs : [e])) cur.push(pos(ev));
    redraw();
  });
  const end = () => { cur = null; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);
  canvas.addEventListener('lostpointercapture', end);
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  return {
    isEmpty: () => strokes.length === 0,
    clear() { strokes = []; redraw(); changed(); },
    undo() { strokes.pop(); redraw(); changed(); },
    toPNG() {
      const W = 1200;
      const H = Math.max(200, Math.round(W * cssH / cssW));
      const c = document.createElement('canvas');
      c.width = W; c.height = H;
      const x = c.getContext('2d');
      for (const s of strokes) drawStroke(x, s, W, H, lineW() * W / cssW);
      return trimCanvas(c, 14).toDataURL('image/png');
    },
    destroy() { ro.disconnect(); },
  };
}

/** Desenha uma "assinatura" a partir de pontos (usada nos dados de exemplo). */
export function renderStrokes(strokes, W = 1000, H = 300) {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  for (const s of strokes) drawStroke(x, s, W, H, 5);
  return trimCanvas(c, 14).toDataURL('image/png');
}
