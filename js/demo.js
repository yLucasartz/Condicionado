// Dados de exemplo: permitem conhecer o app sem cadastrar nada. Removíveis em Ajustes.
import * as db from './db.js';
import { nowISO, todayISO, addDays, addMonths, processPhoto } from './util.js';
import { renderStrokes } from './sign.js';

function rng(seed) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
function rr(x, X, Y, w, h, r) {
  x.beginPath();
  x.moveTo(X + r, Y);
  x.arcTo(X + w, Y, X + w, Y + h, r);
  x.arcTo(X + w, Y + h, X, Y + h, r);
  x.arcTo(X, Y + h, X, Y, r);
  x.arcTo(X, Y, X + w, Y, r);
  x.closePath();
}

/** Desenha uma foto ilustrativa (filtro sujo, filtro limpo ou condensadora). */
async function demoPhoto(kind) {
  const W = 1200, H = 900;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const x = c.getContext('2d');
  const r = rng(kind === 'antes' ? 7 : kind === 'depois' ? 11 : 13);
  if (kind === 'geral') {
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#cfd8de'); g.addColorStop(1, '#b8c3ca');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.fillStyle = '#8f999f'; x.fillRect(0, H * 0.8, W, H * 0.2);
    rr(x, 190, 150, 820, 600, 28); x.fillStyle = '#f3f5f6'; x.fill();
    x.lineWidth = 4; x.strokeStyle = '#c3cbd0'; x.stroke();
    x.beginPath(); x.arc(520, 450, 220, 0, Math.PI * 2); x.fillStyle = '#2a3136'; x.fill();
    x.strokeStyle = 'rgba(210,218,222,.6)'; x.lineWidth = 3;
    for (let i = 1; i < 15; i++) { x.beginPath(); x.arc(520, 450, i * 15, 0, Math.PI * 2); x.stroke(); }
    for (let i = 0; i < 5; i++) {
      x.save(); x.translate(520, 450); x.rotate(i * Math.PI * 2 / 5 + 0.3);
      x.fillStyle = 'rgba(160,170,176,.55)'; x.beginPath(); x.ellipse(0, -110, 38, 105, 0.35, 0, Math.PI * 2); x.fill(); x.restore();
    }
    x.fillStyle = '#d9dfe2';
    for (let i = 0; i < 12; i++) x.fillRect(800, 230 + i * 38, 160, 14);
    x.fillStyle = '#4a555c'; x.font = '600 28px system-ui, sans-serif'; x.fillText('Condensadora', 790, 710);
  } else {
    const dirty = kind === 'antes';
    x.fillStyle = dirty ? '#8a8071' : '#e8eef1'; x.fillRect(0, 0, W, H);
    x.strokeStyle = dirty ? 'rgba(58,48,38,.55)' : 'rgba(118,138,152,.5)'; x.lineWidth = 3;
    for (let i = 0; i <= W; i += 18) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, H); x.stroke(); }
    for (let j = 0; j <= H; j += 18) { x.beginPath(); x.moveTo(0, j); x.lineTo(W, j); x.stroke(); }
    if (dirty) {
      for (let k = 0; k < 1100; k++) {
        const px = r() * W, py = r() * H, rad = 3 + r() * 26;
        x.fillStyle = `rgba(${95 + r() * 40 | 0},${78 + r() * 30 | 0},${56 + r() * 22 | 0},${0.22 + r() * 0.38})`;
        x.beginPath(); x.arc(px, py, rad, 0, Math.PI * 2); x.fill();
      }
    }
    x.lineWidth = 44; x.strokeStyle = dirty ? '#d5cfc4' : '#f8fafb'; x.strokeRect(22, 22, W - 44, H - 44);
  }
  x.fillStyle = 'rgba(0,0,0,.5)'; rr(x, W - 330, H - 82, 300, 52, 10); x.fill();
  x.fillStyle = '#fff'; x.font = '600 26px system-ui, sans-serif'; x.fillText('Imagem ilustrativa', W - 310, H - 47);
  const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', 0.86));
  return processPhoto(blob);
}

function demoSignature(seed) {
  const s1 = [];
  for (let t = 0; t <= 1.0001; t += 0.008) {
    s1.push({ x: 0.05 + t * 0.6, y: 0.52 + Math.sin(t * Math.PI * 7 + seed) * (0.16 + 0.07 * Math.sin(t * 11 + seed)) - t * 0.08 });
  }
  const s2 = [];
  for (let t = 0; t <= 1.0001; t += 0.02) s2.push({ x: 0.08 + t * 0.84, y: 0.84 - Math.sin(t * Math.PI) * 0.07 });
  const s3 = [];
  for (let t = 0; t <= 1.0001; t += 0.02) { const a = t * Math.PI * 2.2; s3.push({ x: 0.76 + Math.cos(a) * 0.06, y: 0.45 + Math.sin(a) * 0.2 }); }
  return renderStrokes([s1, s2, s3], 1000, 300);
}

function demoLogo() {
  const c = document.createElement('canvas');
  c.width = 400; c.height = 400;
  const x = c.getContext('2d');
  rr(x, 0, 0, 400, 400, 90); x.fillStyle = '#0A5E8C'; x.fill();
  x.strokeStyle = '#ffffff'; x.lineWidth = 26; x.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const a = i * Math.PI / 3;
    const dx = Math.cos(a) * 120, dy = Math.sin(a) * 120;
    x.beginPath(); x.moveTo(200 - dx, 200 - dy); x.lineTo(200 + dx, 200 + dy); x.stroke();
  }
  x.lineWidth = 18;
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    const ex = 200 + Math.cos(a) * 82, ey = 200 + Math.sin(a) * 82;
    for (const s of [-1, 1]) {
      const b = a + s * 0.75;
      x.beginPath(); x.moveTo(ex, ey); x.lineTo(ex + Math.cos(b) * 38, ey + Math.sin(b) * 38); x.stroke();
    }
  }
  x.beginPath(); x.arc(200, 200, 26, 0, Math.PI * 2); x.fillStyle = '#E08A55'; x.fill();
  return c.toDataURL('image/png');
}

const fill = (tpl, marks) => tpl.map((text, i) => ({ text, st: marks[i] || 'ok' }));

export async function hasDemo() {
  const clients = await db.all('clients');
  return clients.some(c => c.demo);
}

export async function loadDemo({ getSettings, saveSettings }) {
  const s = await getSettings();
  const today = todayISO();
  const ts = nowISO();
  if (!s.company.name) {
    s.company = { name: 'Climatize Exemplo Refrigeração', doc: '', phone: '(11) 0000-0000', email: 'contato@example.com', address: 'Rua Exemplo, 120 – Centro – São Paulo / SP', logo: demoLogo() };
    s.demoCompany = true;
  }
  if (!s.tech.name) {
    s.tech = { name: 'Carlos Andrade', reg: '', sign: demoSignature(1) };
    s.demoTech = true;
  }
  let number = Math.max(1, parseInt(s.nextNumber, 10) || 1);

  const base = { demo: true, createdAt: ts, updatedAt: ts };
  const c1 = await db.put('clients', { ...base, name: 'Condomínio Edifício Aurora', doc: '', phone: '(11) 0000-0101', email: 'sindico@example.com', cep: '', street: 'Rua Exemplo', number: '100', complement: '', district: 'Centro', city: 'São Paulo', uf: 'SP', notes: 'Falar com o zelador na portaria. Condensadoras na cobertura (acesso pela escada do bloco B).' });
  const c2 = await db.put('clients', { ...base, name: 'Clínica Vida Plena', doc: '', phone: '(11) 0000-0202', email: 'recepcao@example.com', cep: '', street: 'Avenida Exemplo', number: '2000', complement: 'Sala 12', district: 'Jardins', city: 'São Paulo', uf: 'SP', notes: 'Atendimento só antes das 8h ou depois das 18h.' });
  const c3 = await db.put('clients', { ...base, name: 'Mariana Souza', doc: '', phone: '(11) 0000-0303', email: '', cep: '', street: 'Rua das Flores (exemplo)', number: '45', complement: 'Apto 31', district: 'Vila Nova', city: 'São Paulo', uf: 'SP', notes: '' });

  const serviceDay = addDays(today, -2);
  const e1 = await db.put('equipments', { ...base, clientId: c1, kind: 'Split hi-wall', brand: 'Midea', model: 'Exemplo 12i', btu: '12.000', tech: 'Inverter', gas: 'R-410A', voltage: '220 V', location: 'Salão de festas', tag: 'AUR-01', serialIn: 'EVP-000123', serialOut: 'CND-000123', installDate: '2025-03-10', periodMonths: 3, lastMaintenance: serviceDay, nextMaintenance: addMonths(serviceDay, 3), notes: '' });
  const e2 = await db.put('equipments', { ...base, clientId: c1, kind: 'Split hi-wall', brand: 'LG', model: 'Exemplo 9', btu: '9.000', tech: 'Inverter', gas: 'R-32', voltage: '220 V', location: 'Portaria', tag: 'AUR-02', serialIn: '', serialOut: '', installDate: '', periodMonths: 3, lastMaintenance: serviceDay, nextMaintenance: addMonths(serviceDay, 3), notes: 'Funciona 24 horas por dia.' });
  const e3 = await db.put('equipments', { ...base, clientId: c2, kind: 'Split cassete', brand: 'Daikin', model: 'Exemplo 36', btu: '36.000', tech: 'Inverter', gas: 'R-410A', voltage: '220 V', location: 'Recepção', tag: 'CVP-01', serialIn: '', serialOut: '', installDate: '', periodMonths: 1, lastMaintenance: addDays(today, -34), nextMaintenance: addDays(today, -4), notes: '' });
  await db.put('equipments', { ...base, clientId: c2, kind: 'Split hi-wall', brand: 'Samsung', model: 'Exemplo 12', btu: '12.000', tech: 'Inverter', gas: 'R-410A', voltage: '220 V', location: 'Consultório 2', tag: 'CVP-02', serialIn: '', serialOut: '', installDate: '', periodMonths: 1, lastMaintenance: addDays(today, -18), nextMaintenance: addDays(today, 12), notes: '' });
  const e5 = await db.put('equipments', { ...base, clientId: c3, kind: 'Split hi-wall', brand: 'Gree', model: 'Exemplo 9', btu: '9.000', tech: 'Inverter', gas: 'R-32', voltage: '220 V', location: 'Quarto do casal', tag: '', serialIn: '', serialOut: '', installDate: '', periodMonths: 6, lastMaintenance: '', nextMaintenance: '', notes: '' });

  const eq = async id => { const e = await db.get('equipments', id); const { id: _i, clientId: _c, createdAt: _a, updatedAt: _u, demo: _d, ...snap } = e; return snap; };
  const tpl = s.templates;

  // OS concluída com fotos e assinatura
  const o1 = await db.put('orders', {
    ...base, number: number++, clientId: c1, type: 'preventiva', status: 'concluida',
    scheduledAt: `${serviceDay}T09:00`, startedAt: ts, finishedAt: ts, technician: s.tech.name,
    request: 'Manutenção preventiva trimestral prevista no contrato (PMOC).',
    diagnosis: 'Limpeza completa de filtros, serpentinas e bandejas, aplicação de bactericida e medições elétricas. Os dois aparelhos ficaram operando normalmente após o serviço.',
    recommendations: 'Trocar o isolamento térmico da tubulação do aparelho da portaria (AUR-02), ressecado na saída da condensadora.',
    units: [
      { equipmentId: e1, snap: await eq(e1), checklist: fill(tpl.preventiva, { 12: 'na' }), measures: { ret: '24,5', ins: '12,8', ext: '31', suc: '118', cur: '4,6', vol: '221' }, notes: '' },
      { equipmentId: e2, snap: await eq(e2), checklist: fill(tpl.preventiva, { 10: 'nc', 12: 'na' }), measures: { ret: '25', ins: '14,2', cur: '3,2', vol: '219' }, notes: 'Isolamento da linha de sucção ressecado em cerca de 1 m.' },
    ],
    lines: [
      { desc: 'Manutenção preventiva de split até 12.000 BTU/h', qty: '2', price: '180,00' },
      { desc: 'Bactericida para ar-condicionado (500 ml)', qty: '1', price: '35,00' },
    ],
    discount: '', showPrices: true, payment: 'Contrato / mensalidade', warrantyDays: '90',
    nextDate: addMonths(serviceDay, 3),
    signClient: { img: demoSignature(2.4), name: 'Roberto Lima (zelador)', at: ts },
    signTech: { img: s.tech.sign || demoSignature(1), name: s.tech.name, at: ts },
  });
  for (const [kind, caption] of [['antes', 'Filtro da evaporadora com acúmulo de poeira'], ['depois', 'Filtro após a limpeza'], ['geral', 'Condensadora na cobertura após a limpeza']]) {
    const p = await demoPhoto(kind);
    await db.put('photos', { demo: true, orderId: o1, blob: p.blob, thumb: p.thumb, w: p.w, h: p.h, tag: kind, caption, createdAt: ts });
  }

  // OS em andamento (corretiva)
  await db.put('orders', {
    ...base, number: number++, clientId: c2, type: 'corretiva', status: 'andamento',
    scheduledAt: `${today}T14:00`, startedAt: ts, finishedAt: '', technician: s.tech.name,
    request: 'Aparelho da recepção não está gelando e pinga água no forro.',
    diagnosis: 'Dreno obstruído e filtro saturado. Falta medir as pressões após a limpeza.',
    recommendations: '',
    units: [{ equipmentId: e3, snap: await eq(e3), checklist: fill(tpl.corretiva, {}).map((c, i) => ({ ...c, st: i < 2 ? 'ok' : '' })), measures: { ret: '27', ins: '20,5' }, notes: '' }],
    lines: [{ desc: 'Desobstrução de dreno', qty: '1', price: '120,00' }],
    discount: '', showPrices: true, payment: 'Pix', warrantyDays: '90', nextDate: '', signClient: null, signTech: null,
  });

  // OS aberta para amanhã (instalação)
  await db.put('orders', {
    ...base, number: number++, clientId: c3, type: 'instalacao', status: 'aberta',
    scheduledAt: `${addDays(today, 1)}T10:00`, startedAt: '', finishedAt: '', technician: s.tech.name,
    request: 'Instalação de split 9.000 BTU/h no quarto do casal. A cliente já tem o aparelho.',
    diagnosis: '', recommendations: '',
    units: [{ equipmentId: e5, snap: await eq(e5), checklist: tpl.instalacao.map(text => ({ text, st: '' })), measures: {}, notes: '' }],
    lines: [
      { desc: 'Instalação de split até 12.000 BTU/h (até 3 m de tubulação)', qty: '1', price: '450,00' },
      { desc: 'Metro adicional de tubulação', qty: '2', price: '90,00' },
    ],
    discount: '40,00', showPrices: true, payment: 'Pix', warrantyDays: '90', nextDate: '', signClient: null, signTech: null,
  });

  s.demoNumbers = { from: Math.max(1, parseInt(s.nextNumber, 10) || 1), to: number };
  s.nextNumber = number;
  await saveSettings(s);
}

export async function removeDemo({ getSettings, saveSettings }) {
  const [clients, equips, orders, photos] = await Promise.all([db.all('clients'), db.all('equipments'), db.all('orders'), db.all('photos')]);
  // Sai tudo o que está ligado aos clientes de exemplo, inclusive OS abertas para eles depois.
  const demoClients = new Set(clients.filter(c => c.demo).map(c => c.id));
  const demoOrders = new Set(orders.filter(o => o.demo || demoClients.has(o.clientId)).map(o => o.id));
  await db.delMany('photos', photos.filter(p => p.demo || demoOrders.has(p.orderId)).map(p => p.id));
  await db.delMany('orders', [...demoOrders]);
  await db.delMany('equipments', equips.filter(e => e.demo || demoClients.has(e.clientId)).map(e => e.id));
  await db.delMany('clients', [...demoClients]);
  const s = await getSettings();
  if (s.demoCompany) { s.company = { name: '', doc: '', phone: '', email: '', address: '', logo: '' }; s.demoCompany = false; }
  if (s.demoTech) { s.tech = { name: '', reg: '', sign: '' }; s.demoTech = false; }
  // Se não sobrou nenhuma OS numerada a partir do exemplo, a numeração volta a ser a de antes.
  const kept = orders.filter(o => !demoOrders.has(o.id));
  if (s.demoNumbers && !kept.some(o => o.number >= s.demoNumbers.from)) s.nextNumber = s.demoNumbers.from;
  delete s.demoNumbers;
  await saveSettings(s);
}
