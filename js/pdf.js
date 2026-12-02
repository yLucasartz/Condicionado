// Relatório da ordem de serviço em PDF (A4), gerado no próprio aparelho com pdf-lib.
import { MEASURES, typeLabel, statusLabel, tagLabel, equipTitle } from './catalog.js';
import { pad, fmtDate, fmtLocalDT, fmtTS, money, num, parseNum, dataURLToBytes, localDateISO, fullAddress, norm, digits } from './util.js';

let libPromise = null;
export function loadPdfLib() {
  if (window.PDFLib) return Promise.resolve(window.PDFLib);
  if (!libPromise) {
    libPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'vendor/pdf-lib.min.js';
      s.onload = () => resolve(window.PDFLib);
      s.onerror = () => { libPromise = null; s.remove(); reject(new Error('Não foi possível carregar o gerador de PDF. Abra o app com internet uma vez para concluir a instalação.')); };
      document.head.appendChild(s);
    });
  }
  return libPromise;
}

// A fonte padrão do PDF (Helvetica, WinAnsi) não tem todos os caracteres:
// troca o que der e descarta o resto (ex.: emojis) para o PDF nunca falhar.
const WIN_EXTRA = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');
export function pdfSafe(s) {
  const str = String(s ?? '').normalize('NFC').replace(/\r\n?/g, '\n').replace(/\t/g, '    ');
  let out = '';
  for (const ch of str) {
    const c = ch.codePointAt(0);
    if (ch === '\n' || (c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff) || WIN_EXTRA.has(ch)) out += ch;
    else if (c === 0x2212 || (c >= 0x2010 && c <= 0x2012)) out += '-';
    else if (c === 0x202f || c === 0x2009 || c === 0x2007 || c === 0x2002 || c === 0x2003) out += ' ';
    else if (c === 0x394 || c === 0x2206) out += 'Dif.';
    else if (c === 0x2713 || c === 0x2714 || c === 0x2705) out += 'OK';
    else if (c === 0x2022 || c === 0x25cf) out += '•';
  }
  return out;
}

const docLabel = d => { const n = digits(d).length; return n === 14 ? 'CNPJ' : n === 11 ? 'CPF' : 'Documento'; };

export async function buildOrderPdf({ order, client = {}, units = [], photos = [], settings }) {
  const { PDFDocument, StandardFonts, rgb } = await loadPdfLib();
  const doc = await PDFDocument.create();
  const F = await doc.embedFont(StandardFonts.Helvetica);
  const B = await doc.embedFont(StandardFonts.HelveticaBold);

  const PW = 595.28, PH = 841.89, M = 40, W = PW - 2 * M, BOTTOM = M + 24;
  const hex = /^#?([0-9a-f]{6})$/i.exec(settings.color || '');
  const n = parseInt(hex ? hex[1] : '0A5E8C', 16);
  const acc = [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  const tint = t => rgb(acc[0] + (1 - acc[0]) * t, acc[1] + (1 - acc[1]) * t, acc[2] + (1 - acc[2]) * t);
  const C = {
    ink: rgb(0.09, 0.13, 0.17), muted: rgb(0.40, 0.44, 0.48), faint: rgb(0.62, 0.65, 0.68),
    line: rgb(0.85, 0.86, 0.88), soft: rgb(0.958, 0.962, 0.966), white: rgb(1, 1, 1),
    accent: rgb(...acc), accentSoft: tint(0.9),
    ok: rgb(0.18, 0.48, 0.30), nc: rgb(0.72, 0.23, 0.18), na: rgb(0.47, 0.50, 0.53),
  };
  const co = settings.company || {};
  const num4 = pad(order.number);
  const isDefaultTech = !order.technician || norm(order.technician) === norm(settings.tech?.name);
  const techName = order.technician || settings.tech?.name || '';
  const techSign = order.signTech?.img || (isDefaultTech ? settings.tech?.sign : '') || '';

  /* ---------- primitivas ---------- */
  const T = pdfSafe;
  const wid = (s, size, font = F) => font.widthOfTextAtSize(s, size);
  function wrap(str, size, maxW, font = F) {
    const out = [];
    for (const para of T(str).split('\n')) {
      let line = '';
      for (let w of para.split(/ +/)) {
        const cand = line ? `${line} ${w}` : w;
        if (wid(cand, size, font) <= maxW) { line = cand; continue; }
        if (line) out.push(line);
        line = '';
        while (w && wid(w, size, font) > maxW) {
          let k = w.length - 1;
          while (k > 1 && wid(w.slice(0, k), size, font) > maxW) k--;
          out.push(w.slice(0, k));
          w = w.slice(k);
        }
        line = w;
      }
      out.push(line);
    }
    while (out.length > 1 && out[out.length - 1] === '') out.pop();
    return out;
  }
  const fit = (str, size, maxW, font = F) => {
    let s = T(str);
    if (wid(s, size, font) <= maxW) return s;
    while (s.length > 1 && wid(s + '…', size, font) > maxW) s = s.slice(0, -1);
    return s.trimEnd() + '…';
  };

  const pages = [];
  let page = null;
  let y = 0;
  function addPage() {
    page = doc.addPage([PW, PH]);
    pages.push(page);
    y = PH - M;
    if (pages.length > 1) {
      text(fit(co.name || 'Ordem de serviço', 8.5, W - 170, B), M, y - 8, 8.5, B, C.muted);
      textR(`OS nº ${num4} · continuação`, PW - M, y - 8, 8.5, F, C.muted);
      hline(y - 15, C.line, 0.6);
      y -= 28;
    }
  }
  const ensure = h => { if (y - h < BOTTOM) addPage(); };
  function text(s, x, yy, size, font = F, color = C.ink) {
    const t = T(s);
    if (t) page.drawText(t, { x, y: yy, size, font, color });
  }
  function textR(s, xr, yy, size, font = F, color = C.ink) {
    const t = T(s);
    if (t) page.drawText(t, { x: xr - wid(t, size, font), y: yy, size, font, color });
  }
  function hline(yy, color = C.line, th = 0.7, x0 = M, x1 = PW - M) {
    page.drawLine({ start: { x: x0, y: yy }, end: { x: x1, y: yy }, thickness: th, color });
  }
  function rrect(x, yTop, w, h, r, color, border) {
    r = Math.min(r, w / 2, h / 2);
    const d = `M ${r} 0 H ${w - r} A ${r} ${r} 0 0 1 ${w} ${r} V ${h - r} A ${r} ${r} 0 0 1 ${w - r} ${h} H ${r} A ${r} ${r} 0 0 1 0 ${h - r} V ${r} A ${r} ${r} 0 0 1 ${r} 0 Z`;
    const o = { x, y: yTop, color };
    if (border) { o.borderColor = border; o.borderWidth = 0.7; }
    page.drawSvgPath(d, o);
  }
  function section(title, minBody = 40) {
    ensure(30 + minBody);
    y -= 10;
    text(title, M, y - 10, 10.5, B, C.accent);
    y -= 16;
    hline(y, C.line, 0.7);
    y -= 10;
  }
  function paragraph(str, { size = 9.5, font = F, color = C.ink, gap = 4 } = {}) {
    const lh = size * 1.4;
    for (const ln of wrap(str, size, W, font)) {
      ensure(lh);
      text(ln, M, y - size, size, font, color);
      y -= lh;
    }
    y -= gap;
  }
  function kvGrid(pairs, cols = 2) {
    pairs = pairs.filter(([, v]) => v !== undefined && v !== null && String(v).trim() !== '');
    const gap = 16, cw = (W - gap * (cols - 1)) / cols;
    for (let i = 0; i < pairs.length; i += cols) {
      const blocks = pairs.slice(i, i + cols).map(([k, v]) => ({ k, lines: wrap(v, 9.5, cw) }));
      const h = 13 + Math.max(...blocks.map(b => b.lines.length)) * 12.5 + 5;
      ensure(h);
      blocks.forEach((b, j) => {
        const x = M + j * (cw + gap);
        text(b.k, x, y - 7.5, 7.5, B, C.muted);
        b.lines.forEach((ln, li) => text(ln, x, y - 20 - li * 12.5, 9.5));
      });
      y -= h;
    }
  }
  function pill(st, x, yTop) {
    const map = { ok: ['OK', C.ok], nc: ['NC', C.nc], na: ['N/A', C.na] };
    const [label, col] = map[st] || ['-', null];
    const w = 26, h = 11;
    if (col) rrect(x, yTop, w, h, 3, col);
    else rrect(x, yTop, w, h, 3, C.white, C.line);
    text(label, x + (w - wid(label, 6.5, B)) / 2, yTop - 8, 6.5, B, col ? C.white : C.faint);
  }
  async function embedDataURL(url) {
    const bytes = dataURLToBytes(url);
    return bytes[0] === 0x89 ? doc.embedPng(bytes) : doc.embedJpg(bytes);
  }

  /* ---------- cabeçalho ---------- */
  addPage();
  const top = y;
  let logoW = 0, logoH = 0;
  if (co.logo) {
    try {
      const img = await embedDataURL(co.logo);
      const s = Math.min(112 / img.width, 54 / img.height);
      logoW = img.width * s; logoH = img.height * s;
      page.drawImage(img, { x: M, y: top - logoH, width: logoW, height: logoH });
      logoW += 14;
    } catch (e) { console.warn('Logo não incluída no PDF', e); logoW = 0; logoH = 0; }
  }
  const rightW = 150;
  const cx = M + logoW, cw = W - logoW - rightW - 12;
  let cy = top;
  if (co.name) for (const ln of wrap(co.name, 13, cw, B).slice(0, 2)) { text(ln, cx, cy - 12, 13, B); cy -= 16; }
  const info = [
    co.doc && `${docLabel(co.doc)} ${co.doc}`,
    [co.phone, co.email].filter(Boolean).join('   ·   '),
    co.address,
  ].filter(Boolean);
  for (const s of info) for (const ln of wrap(s, 8.5, cw)) { text(ln, cx, cy - 9, 8.5, F, C.muted); cy -= 11.5; }
  textR('ORDEM DE SERVIÇO', PW - M, top - 8, 7.5, B, C.accent);
  textR(`Nº ${num4}`, PW - M, top - 31, 21, B);
  textR(`Emitida em ${fmtDate(localDateISO())}`, PW - M, top - 45, 8, F, C.muted);
  y = Math.min(cy - 4, top - logoH - 6, top - 52);
  page.drawRectangle({ x: M, y: y - 2.2, width: W, height: 2.2, color: C.accent });
  y -= 14;

  // faixa de informações
  const when = order.scheduledAt ? fmtLocalDT(order.scheduledAt) : order.finishedAt ? fmtTS(order.finishedAt) : '-';
  const cells = [
    ['Tipo de serviço', typeLabel(order.type)],
    ['Status', statusLabel(order.status)],
    ['Data do atendimento', when],
    ['Técnico responsável', techName || '-'],
  ];
  const stripH = 40;
  rrect(M, y, W, stripH, 6, C.soft);
  const cellW = W / 4;
  cells.forEach(([k, v], i) => {
    const x = M + 12 + i * cellW;
    text(k, x, y - 14, 7.5, B, C.muted);
    text(fit(v, 9.5, cellW - 18, B), x, y - 28.5, 9.5, B);
  });
  y -= stripH + 4;

  /* ---------- cliente ---------- */
  section('Cliente');
  kvGrid([
    ['Nome / razão social', client.name || '-'],
    [client.doc ? docLabel(client.doc) : '', client.doc],
    ['Telefone', client.phone],
    ['E-mail', client.email],
  ]);
  const addr = fullAddress(client);
  if (addr) kvGrid([['Endereço', addr]], 1);

  if ((order.request || '').trim()) { section('Solicitação do cliente', 24); paragraph(order.request); }

  /* ---------- equipamentos ---------- */
  if (units.length) {
    section(units.length > 1 ? `Equipamentos atendidos (${units.length})` : 'Equipamento atendido', 80);
    if (units.some(u => u.checklist?.length)) {
      text('Legenda do checklist:  OK = conforme   ·   NC = não conforme   ·   N/A = não se aplica', M, y - 7.5, 7.5, F, C.muted);
      y -= 16;
    }
    units.forEach((u, idx) => unitBlock(u, idx));
  }

  function unitBlock(u, idx) {
    const e = u.equip || {};
    const title = `${units.length > 1 ? `${idx + 1}. ` : ''}${equipTitle(e)}`;
    const sub1 = [[e.brand, e.model].filter(Boolean).join(' '), e.tech, e.gas && `Fluido ${e.gas}`, e.voltage].filter(Boolean).join('   ·   ');
    const sub2 = [e.location && `Local: ${e.location}`, e.tag && `TAG: ${e.tag}`, e.serialIn && `Série evap.: ${e.serialIn}`, e.serialOut && `Série cond.: ${e.serialOut}`].filter(Boolean).join('   ·   ');
    const subs = [sub1, sub2].filter(Boolean).flatMap(s => wrap(s, 8.5, W - 20));
    const h = 22 + subs.length * 11.5 + (subs.length ? 3 : 0);
    ensure(h + 50);
    rrect(M, y, W, h, 5, C.accentSoft);
    text(fit(title, 10.5, W - 20, B), M + 10, y - 15, 10.5, B);
    subs.forEach((ln, i) => text(ln, M + 10, y - 28.5 - i * 11.5, 8.5, F, C.muted));
    y -= h + 9;

    const list = u.checklist || [];
    if (list.length && !list.some(c => c.st)) {
      ensure(16);
      text('Checklist não preenchido para este equipamento.', M, y - 8, 8.5, F, C.muted);
      y -= 18;
    } else if (list.length) {
      const gap = 16, colW = (W - gap) / 2, pillW = 26, tw = colW - pillW - 8;
      for (let i = 0; i < list.length; i += 2) {
        const row = list.slice(i, i + 2).map(c => ({ c, lines: wrap(c.text, 8.5, tw) }));
        const rh = Math.max(...row.map(r => r.lines.length)) * 10.5 + 5.5;
        ensure(rh);
        row.forEach((r, j) => {
          const x = M + j * (colW + gap);
          pill(r.c.st, x, y - 0.5);
          r.lines.forEach((ln, li) => text(ln, x + pillW + 8, y - 8.5 - li * 10.5, 8.5));
        });
        y -= rh;
      }
      y -= 3;
    }

    const ms = MEASURES.map(m => ({ label: m.label, val: parseNum(u.measures?.[m.k]), unit: m.unit })).filter(m => m.val !== null);
    const ret = parseNum(u.measures?.ret), ins = parseNum(u.measures?.ins);
    if (ret !== null && ins !== null) ms.splice(2, 0, { label: 'Diferencial (retorno - insufl.)', val: Math.round((ret - ins) * 10) / 10, unit: '°C', strong: true });
    if (ms.length) {
      const per = 4, gap = 8, bw = (W - gap * (per - 1)) / per, bh = 31;
      ensure(14 + bh);
      text('Medições', M, y - 8, 8, B, C.muted);
      y -= 13;
      for (let i = 0; i < ms.length; i += per) {
        ensure(bh + gap);
        ms.slice(i, i + per).forEach((m, j) => {
          const x = M + j * (bw + gap);
          rrect(x, y, bw, bh, 4, C.soft);
          text(fit(m.label, 7, bw - 14), x + 8, y - 11, 7, F, C.muted);
          text(`${num(m.val, 2)} ${m.unit}`, x + 8, y - 24.5, 10, B, m.strong ? C.accent : C.ink);
        });
        y -= bh + gap;
      }
    }
    if ((u.notes || '').trim()) paragraph(`Observações: ${u.notes}`, { size: 8.5 });
    y -= 8;
  }

  if ((order.diagnosis || '').trim()) { section('Serviço executado / diagnóstico', 24); paragraph(order.diagnosis); }

  /* ---------- peças, serviços e valores ---------- */
  const lines = (order.lines || []).filter(l => (l.desc || '').trim() || parseNum(l.price));
  if (lines.length) {
    const show = order.showPrices !== false;
    section(show ? 'Peças, serviços e valores' : 'Peças e serviços', 46);
    const cols = show
      ? [{ k: 'desc', label: 'Descrição', w: W - 46 - 84 - 88 }, { k: 'qty', label: 'Qtd.', w: 46, r: 1 }, { k: 'unit', label: 'Valor unit.', w: 84, r: 1 }, { k: 'sub', label: 'Subtotal', w: 88, r: 1 }]
      : [{ k: 'desc', label: 'Descrição', w: W - 60 }, { k: 'qty', label: 'Qtd.', w: 60, r: 1 }];
    const head = () => {
      page.drawRectangle({ x: M, y: y - 18, width: W, height: 18, color: C.soft });
      let x = M;
      for (const c of cols) { if (c.r) textR(c.label, x + c.w - 8, y - 12, 8, B, C.muted); else text(c.label, x + 8, y - 12, 8, B, C.muted); x += c.w; }
      y -= 18;
    };
    ensure(18 + 22);
    head();
    let total = 0;
    for (const l of lines) {
      const q = parseNum(l.qty) ?? 1, pr = parseNum(l.price) ?? 0, sub = q * pr;
      total += sub;
      const vals = { qty: num(q, 2), unit: money(pr), sub: money(sub) };
      const dl = wrap(l.desc || '-', 9, cols[0].w - 16);
      const rh = dl.length * 11.5 + 9;
      if (y - rh < BOTTOM) { addPage(); head(); }
      let x = M;
      for (const c of cols) {
        if (c.k === 'desc') dl.forEach((ln, i) => text(ln, x + 8, y - 13 - i * 11.5, 9));
        else textR(vals[c.k], x + c.w - 8, y - 13, 9);
        x += c.w;
      }
      y -= rh;
      hline(y, C.line, 0.5);
    }
    if (show) {
      const disc = parseNum(order.discount) || 0;
      const rows = disc ? [['Subtotal', money(total), 0], ['Desconto', `- ${money(disc)}`, 0]] : [];
      rows.push(['Total', money(Math.max(0, total - disc)), 1]);
      ensure(rows.length * 16 + 26);
      y -= 6;
      for (const [k, v, last] of rows) {
        textR(k, PW - M - 104, y - 12, last ? 10 : 9, last ? B : F, last ? C.ink : C.muted);
        textR(v, PW - M - 8, y - 12, last ? 11.5 : 9, last ? B : F, last ? C.accent : C.ink);
        y -= last ? 19 : 14;
      }
      if (order.payment) { textR(`Forma de pagamento: ${order.payment}`, PW - M - 8, y - 9, 8.5, F, C.muted); y -= 15; }
    }
    y -= 4;
  }

  /* ---------- observações, garantia e próxima manutenção ---------- */
  const wd = parseInt(order.warrantyDays, 10);
  const extra = [
    ['Garantia do serviço', wd > 0 ? `${wd} dias a partir do atendimento` : ''],
    ['Próxima manutenção recomendada', order.nextDate ? fmtDate(order.nextDate) : ''],
  ].filter(([, v]) => v);
  if ((order.recommendations || '').trim()) {
    section('Observações e recomendações', 24);
    paragraph(order.recommendations);
    if (extra.length) { y -= 2; kvGrid(extra, 2); }
  } else if (extra.length) {
    section('Garantia e próxima manutenção', 26);
    kvGrid(extra, 2);
  }

  /* ---------- fotos ---------- */
  if (photos.length) {
    section('Registro fotográfico', 200);
    const gap = 14, cw2 = (W - gap) / 2, ih = 180;
    for (let i = 0; i < photos.length; i += 2) {
      const pair = photos.slice(i, i + 2);
      const caps = pair.map((p, j) => wrap(`Foto ${i + j + 1}${p.caption ? ': ' + p.caption : ''}`, 8.5, cw2).slice(0, 3));
      const rh = ih + 10 + Math.max(...caps.map(c => c.length)) * 10.5 + 10;
      ensure(rh);
      for (let j = 0; j < pair.length; j++) {
        const p = pair[j];
        const x = M + j * (cw2 + gap);
        page.drawRectangle({ x, y: y - ih, width: cw2, height: ih, color: C.soft });
        try {
          const img = await doc.embedJpg(new Uint8Array(await p.blob.arrayBuffer()));
          const s = Math.min(cw2 / img.width, ih / img.height);
          const w = img.width * s, h = img.height * s;
          page.drawImage(img, { x: x + (cw2 - w) / 2, y: y - ih + (ih - h) / 2, width: w, height: h });
        } catch (e) {
          console.warn('Foto não incluída', e);
          text('Foto indisponível', x + 10, y - ih / 2, 9, F, C.muted);
        }
        const tag = tagLabel(p.tag).toUpperCase();
        const tw = wid(tag, 7, B) + 12;
        rrect(x + 6, y - 6, tw, 13, 3, C.accent);
        text(tag, x + 12, y - 15.5, 7, B, C.white);
        caps[j].forEach((ln, li) => text(ln, x, y - ih - 12 - li * 10.5, 8.5, F, C.ink));
      }
      y -= rh;
    }
  }

  /* ---------- termos e assinaturas ---------- */
  const terms = (settings.terms || '').trim();
  const termLines = terms ? wrap(terms, 7.5, W) : [];
  const sh = 60;
  ensure(termLines.length * 9.5 + 16 + sh + 44);
  y -= 8;
  if (termLines.length) {
    for (const ln of termLines) { text(ln, M, y - 7.5, 7.5, F, C.muted); y -= 9.5; }
    y -= 12;
  }
  const signs = [
    { img: order.signClient?.img, name: order.signClient?.name || client.name || '', role: 'Cliente / responsável' },
    { img: techSign, name: techName, role: isDefaultTech && settings.tech?.reg ? `Técnico responsável · ${settings.tech.reg}` : 'Técnico responsável' },
  ];
  const sgap = 32, sw = (W - sgap) / 2;
  for (let j = 0; j < 2; j++) {
    const s = signs[j];
    const x = M + j * (sw + sgap);
    if (s.img) {
      try {
        const img = await embedDataURL(s.img);
        const sc = Math.min((sw - 20) / img.width, (sh - 4) / img.height);
        const w = img.width * sc, h = img.height * sc;
        page.drawImage(img, { x: x + (sw - w) / 2, y: y - sh + 2, width: w, height: h });
      } catch (e) { console.warn('Assinatura não incluída', e); }
    }
    hline(y - sh - 3, C.ink, 0.6, x, x + sw);
    const nm = fit(s.name || ' ', 9, sw, B);
    text(nm, x + (sw - wid(nm, 9, B)) / 2, y - sh - 15, 9, B);
    const rl = fit(s.role, 7.5, sw);
    text(rl, x + (sw - wid(rl, 7.5)) / 2, y - sh - 26, 7.5, F, C.muted);
  }
  y -= sh + 34;

  /* ---------- rodapé ---------- */
  const total = pages.length;
  const left = fit(`OS nº ${num4}${co.name ? ' · ' + co.name : ''}${client.name ? ' · ' + client.name : ''}`, 7.5, W - 90);
  pages.forEach((p, i) => {
    p.drawLine({ start: { x: M, y: M + 9 }, end: { x: PW - M, y: M + 9 }, thickness: 0.5, color: C.line });
    p.drawText(left, { x: M, y: M - 3, size: 7.5, font: F, color: C.muted });
    const r = `Página ${i + 1} de ${total}`;
    p.drawText(r, { x: PW - M - wid(r, 7.5), y: M - 3, size: 7.5, font: F, color: C.muted });
  });

  doc.setTitle(T(`OS ${num4}${client.name ? ' - ' + client.name : ''}`));
  doc.setSubject('Relatório de ordem de serviço - manutenção de ar-condicionado');
  if (co.name) doc.setAuthor(T(co.name));
  doc.setCreator('Ar em Dia');
  doc.setProducer('Ar em Dia (pdf-lib)');
  doc.setLanguage('pt-BR');
  doc.setCreationDate(new Date());
  const bytes = await doc.save();
  return { bytes, pages: total };
}
