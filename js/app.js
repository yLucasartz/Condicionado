// Ar em Dia — app de manutenção de ar-condicionado (PWA, dados no aparelho).
import * as db from './db.js';
import {
  $, $$, esc, pad, cap, opt, norm, initials, nowISO, todayISO, localDTNow, localDateOf, localDateISO, fmtDate, fmtTS,
  addMonths, daysUntil, daysSince, dueText, parseNum, money, num, fmtBytes, maskPhone, maskDoc, maskCEP, digits,
  whatsappURL, fullAddress, mapsURL, processPhoto, processLogo, downloadBlob, canShareFile, shareFile, errMsg, slug,
} from './util.js';
import { icon } from './icons.js';
import { toast, openSheet, confirmDialog, promptDialog, actionSheet, hasSheets, closeAllSheets, historyIdle } from './ui.js';
import { createSignaturePad } from './sign.js';
import { buildOrderPdf, loadPdfLib } from './pdf.js';
import { makeZip, readZip } from './zip.js';
import { loadDemo, removeDemo, hasDemo } from './demo.js';
import {
  APP_VERSION, SERVICE_TYPES, STATUSES, OPEN_STATUSES, RESETS_SCHEDULE, DEFAULT_TEMPLATES, EQUIP_KINDS, BRANDS, BTUS,
  GASES, TECHS, VOLTAGES, PERIODS, MEASURES, PAYMENTS, PHOTO_TAGS, UFS, REPORT_COLORS, defaultSettings,
  typeLabel, typeShort, typeIcon, statusLabel, periodLabel, tagLabel, equipTitle, equipSub,
} from './catalog.js';

const main = $('#main');

/* ============================ ajustes (settings) ============================ */
let settingsCache = null;
function mergeSettings(stored) {
  const d = defaultSettings();
  if (!stored) return d;
  return { ...d, ...stored, company: { ...d.company, ...stored.company }, tech: { ...d.tech, ...stored.tech }, templates: { ...d.templates, ...stored.templates } };
}
async function getSettings() {
  if (!settingsCache) settingsCache = mergeSettings(await db.kvGet('settings'));
  return settingsCache;
}
async function saveSettings(s) {
  settingsCache = s;
  await db.kvSet('settings', s);
}
const settingsApi = { getSettings, saveSettings };

/* ============================ navegação ============================ */
const ROUTES = [
  [/^\/$/, viewHome, 'home'],
  [/^\/os$/, viewOrders, 'os'],
  [/^\/os\/nova$/, viewNewOrder, 'os'],
  [/^\/os\/(\d+)$/, viewOrder, 'os'],
  [/^\/clientes$/, viewClients, 'clientes'],
  [/^\/clientes\/novo$/, viewClientForm, 'clientes'],
  [/^\/clientes\/(\d+)$/, viewClient, 'clientes'],
  [/^\/clientes\/(\d+)\/editar$/, viewClientForm, 'clientes'],
  [/^\/clientes\/(\d+)\/equipamentos\/novo$/, viewEquipForm, 'clientes'],
  [/^\/equipamentos\/(\d+)$/, viewEquip, 'clientes'],
  [/^\/equipamentos\/(\d+)\/editar$/, viewEquipForm, 'clientes'],
  [/^\/ajustes$/, viewSettings, 'ajustes'],
];
const navStack = [];
const scrollMem = new Map();
let replacing = false;
let renderToken = 0;
let leaveHook = null; // salva pendências antes de sair de uma tela
let lastHash = '';

const currentHash = () => location.hash || '#/';
function parseHash(h) {
  const raw = h.replace(/^#/, '') || '/';
  const i = raw.indexOf('?');
  return {
    path: (i >= 0 ? raw.slice(0, i) : raw) || '/',
    query: Object.fromEntries(new URLSearchParams(i >= 0 ? raw.slice(i + 1) : '')),
  };
}
function go(hash, opts = {}) {
  historyIdle().then(() => navigate(hash, opts));
}
function navigate(hash, { replace = false } = {}) {
  const same = currentHash() === hash;
  if (hasSheets()) {
    closeAllSheets();
    if (same) { route(); return; }
    replacing = replace;
    location.replace(hash);
    return;
  }
  if (same) { route(); return; }
  if (replace) { replacing = true; location.replace(hash); } else location.hash = hash;
}
/** Volta para a tela anterior se ela for `hash`; senão vai para `hash` substituindo a atual. */
function returnTo(hash) {
  historyIdle().then(() => {
    if (navStack.length > 1 && navStack[navStack.length - 2] === hash) history.back();
    else navigate(hash, { replace: true });
  });
}
function goBack(parent) {
  historyIdle().then(() => {
    if (navStack.length > 1) history.back();
    else navigate(parent || '#/', { replace: true });
  });
}

async function route() {
  const h = currentHash();
  let pop = false;
  if (replacing) { navStack.length ? (navStack[navStack.length - 1] = h) : navStack.push(h); replacing = false; }
  else if (navStack.length > 1 && navStack[navStack.length - 2] === h) { navStack.pop(); pop = true; }
  else if (navStack[navStack.length - 1] !== h) navStack.push(h);
  closeAllSheets();
  if (leaveHook) { const f = leaveHook; leaveHook = null; try { await f(); } catch (e) { console.error(e); } }
  if (lastHash) scrollMem.set(lastHash, window.scrollY);
  lastHash = h;
  const { path, query } = parseHash(h);
  const token = ++renderToken;
  const ctx = { path, query, params: [], pop, alive: () => token === renderToken };
  for (const [re, fn, tab] of ROUTES) {
    const m = path.match(re);
    if (!m) continue;
    ctx.params = m.slice(1).map(Number);
    ctx.tab = tab;
    try { await fn(ctx); } catch (err) { console.error(err); if (ctx.alive()) renderError(err); }
    if (ctx.alive()) window.scrollTo(0, pop ? (scrollMem.get(h) || 0) : 0);
    return;
  }
  navigate('#/', { replace: true });
}

function render({ title, back = '', actions = '', body = '', fab = null, tab = '', bar = '' }) {
  document.title = title === 'Ar em Dia' ? 'Ar em Dia' : `${title} · Ar em Dia`;
  $('#title').textContent = title;
  const bb = $('#btn-back');
  bb.hidden = !back;
  bb.dataset.parent = back;
  const ta = $('#top-actions');
  ta.innerHTML = actions;
  ta.onclick = null;
  main.innerHTML = body;
  document.body.classList.toggle('sub', !!back);
  $$('.tabbar a').forEach(a => {
    const on = a.dataset.tab === tab;
    a.classList.toggle('on', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  const ab = $('#actionbar');
  ab.innerHTML = bar ? `<div class="bar-in">${bar}</div>` : '';
  ab.hidden = !bar;
  ab.onclick = null;
  document.body.classList.toggle('has-bar', !!bar);
  const f = $('#fab');
  if (fab) {
    f.hidden = false;
    f.innerHTML = `${icon(fab.icon || 'plus')}<span>${esc(fab.label)}</span>`;
    f.onclick = () => go(fab.href);
  } else f.hidden = true;
  return main.firstElementChild;
}
function renderError(err) {
  render({ title: 'Ops', back: '#/', body: `<div class="view"><div class="empty">${icon('alert', 'big')}<h3>Algo deu errado</h3><p>${esc(errMsg(err))}</p><a class="btn primary" href="#/">Voltar ao início</a></div></div>` });
}
const emptyState = (ic, title, text, extra = '') => `<div class="empty">${icon(ic, 'big')}<h3>${esc(title)}</h3>${text ? `<p>${esc(text)}</p>` : ''}${extra}</div>`;

/* ============================ helpers de domínio ============================ */
const serviceDate = o => (o.scheduledAt || '').slice(0, 10) || localDateOf(o.finishedAt) || localDateOf(o.createdAt);
function whenLabel(o) {
  if (o.status === 'concluida') return fmtDate(serviceDate(o));
  if (!o.scheduledAt) return 'Sem data';
  const d = o.scheduledAt.slice(0, 10), t = o.scheduledAt.slice(11, 16);
  const dd = daysUntil(d);
  const day = dd === 0 ? 'Hoje' : dd === 1 ? 'Amanhã' : dd === -1 ? 'Ontem' : fmtDate(d);
  return t ? `${day}, ${t}` : day;
}
const isLate = o => OPEN_STATUSES.includes(o.status) && o.scheduledAt && daysUntil(o.scheduledAt.slice(0, 10)) < 0;
const byName = (a, b) => (a.name || '').localeCompare(b.name || '', 'pt-BR');

function orderRow(o, c) {
  return `<a class="row" href="#/os/${o.id}">
    <span class="row-ic t-${esc(o.type)}">${icon(typeIcon(o.type))}</span>
    <span class="row-main"><span class="row-t">OS ${pad(o.number)} · ${esc(typeShort(o.type))}</span><span class="row-s">${esc(c ? c.name : 'Cliente removido')}</span></span>
    <span class="row-end"><span class="chip st-${esc(o.status)}">${esc(statusLabel(o.status))}</span><small class="${isLate(o) ? 'late' : ''}">${esc(whenLabel(o))}</small></span>
  </a>`;
}
function dueChip(e, long = false) {
  if (!e.nextMaintenance) return '';
  const d = daysUntil(e.nextMaintenance);
  const cls = d < 0 ? 'due-late' : d <= 15 ? 'due-soon' : 'due-ok';
  const label = d <= 30 ? dueText(e.nextMaintenance) : `${long ? 'Próxima manutenção: ' : 'Próxima: '}${fmtDate(e.nextMaintenance)}`;
  return `<span class="chip ${cls}">${esc(label)}</span>`;
}
function equipRow(e, client, chevron = true) {
  return `<a class="row" href="#/equipamentos/${e.id}">
    <span class="row-ic">${icon('ac')}</span>
    <span class="row-main"><span class="row-t">${esc(equipTitle(e))}</span><span class="row-s">${esc([client && client.name, equipSub(e)].filter(Boolean).join(' · ') || 'Sem detalhes')}</span>${e.nextMaintenance ? `<span class="row-chip">${dueChip(e)}</span>` : ''}</span>
    ${chevron ? icon('chevron', 'dim') : ''}
  </a>`;
}
function clientRow(c, nEquip = 0) {
  const sub = [c.district || c.city, c.phone].filter(Boolean).join(' · ');
  return `<a class="row" href="#/clientes/${c.id}">
    <span class="avatar">${esc(initials(c.name))}</span>
    <span class="row-main"><span class="row-t">${esc(c.name)}</span><span class="row-s">${esc(sub || 'Sem contato cadastrado')}</span></span>
    <span class="row-end"><small>${nEquip} equip.</small>${icon('chevron', 'dim')}</span>
  </a>`;
}
function contactButtons(c, withEdit = '') {
  const btns = [];
  if (c.phone) {
    btns.push(`<a class="qbtn" href="tel:${esc(digits(c.phone))}">${icon('phone')}<span>Ligar</span></a>`);
    btns.push(`<a class="qbtn" href="${esc(whatsappURL(c.phone))}" target="_blank" rel="noopener">${icon('chat')}<span>WhatsApp</span></a>`);
  }
  if (fullAddress(c)) btns.push(`<a class="qbtn" href="${esc(mapsURL(c))}" target="_blank" rel="noopener">${icon('pin')}<span>Mapa</span></a>`);
  if (withEdit) btns.push(`<a class="qbtn" href="${withEdit}">${icon('edit')}<span>Editar</span></a>`);
  return btns.length ? `<div class="quick">${btns.join('')}</div>` : '';
}
function setPath(obj, path, value) {
  const keys = path.split('.');
  let o = obj;
  for (let i = 0; i < keys.length - 1; i++) {
    const k = keys[i];
    if (o[k] === undefined || o[k] === null) o[k] = /^\d+$/.test(keys[i + 1]) ? [] : {};
    o = o[k];
  }
  o[keys[keys.length - 1]] = value;
}
const isTextField = el => el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !['checkbox', 'radio', 'date', 'datetime-local', 'file', 'color'].includes(el.type));
function snapEquip(e) {
  const { id, clientId, createdAt, updatedAt, demo, ...rest } = e;
  return rest;
}
function makeUnit(e, type, s) {
  return { equipmentId: e.id, snap: snapEquip(e), checklist: (s.templates[type] || []).map(text => ({ text, st: '' })), measures: {}, notes: '' };
}

let creatingOrder = false;
async function createOrder(clientId, equipIds = [], type = 'preventiva') {
  if (creatingOrder) return null;
  creatingOrder = true;
  try {
    const s = await getSettings();
    const number = Math.max(1, parseInt(s.nextNumber, 10) || 1);
    s.nextNumber = number + 1;
    await saveSettings(s);
    const t = SERVICE_TYPES.some(x => x.id === type) ? type : 'preventiva';
    const order = {
      number, clientId, type: t, status: 'aberta', createdAt: nowISO(), updatedAt: nowISO(),
      scheduledAt: '', startedAt: '', finishedAt: '', technician: s.tech.name || '',
      request: '', diagnosis: '', recommendations: '', units: [], lines: [], discount: '', showPrices: true,
      payment: '', warrantyDays: String(s.warrantyDays ?? 90), nextDate: '', signClient: null, signTech: null,
    };
    for (const id of equipIds) {
      const e = await db.get('equipments', id);
      if (e && e.clientId === clientId) order.units.push(makeUnit(e, t, s));
    }
    requestPersistence();
    return await db.put('orders', order);
  } finally { creatingOrder = false; }
}

/* ============================ Início ============================ */
let installEvt = null;

async function viewHome(ctx) {
  const [orders, clients, equips, s] = await Promise.all([db.all('orders'), db.all('clients'), db.all('equipments'), getSettings()]);
  if (!ctx.alive()) return;
  const cmap = new Map(clients.map(c => [c.id, c]));
  const count = st => orders.filter(o => o.status === st).length;
  const month = todayISO().slice(0, 7);
  const doneMonth = orders.filter(o => o.status === 'concluida' && serviceDate(o).slice(0, 7) === month).length;
  const due = equips.filter(e => e.nextMaintenance && daysUntil(e.nextMaintenance) <= 30).sort((a, b) => a.nextMaintenance.localeCompare(b.nextMaintenance));
  const overdue = due.filter(e => daysUntil(e.nextMaintenance) < 0).length;
  const agenda = orders.filter(o => OPEN_STATUSES.includes(o.status))
    .sort((a, b) => (a.scheduledAt || '9999').localeCompare(b.scheduledAt || '9999') || b.number - a.number).slice(0, 8);
  const empty = !clients.length && !orders.length;
  const dateStr = cap(new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }));
  const needBackup = orders.length > 0 && (!s.lastBackup || daysSince(s.lastBackup) >= 7);
  const step = (done, ic, title, text, href, label) => `<li class="${done ? 'done' : ''}"><span class="ob-ic">${icon(done ? 'check' : ic)}</span><div><b>${title}</b><p>${text}</p>${!done ? `<a class="btn sm outline" href="${href}">${label}</a>` : ''}</div></li>`;

  const el = render({
    title: 'Ar em Dia', tab: 'home', fab: { label: 'Nova OS', href: '#/os/nova' },
    body: `<div class="view home">
      <section class="hero">
        <p class="hero-date">${esc(dateStr)}</p>
        <h2 class="hero-name">${esc(s.company.name || 'Manutenção de ar-condicionado')}</h2>
        <div class="stats">
          <a class="stat" href="#/os?f=aberta"><b>${count('aberta')}</b><span>OS abertas</span></a>
          <a class="stat" href="#/os?f=andamento"><b>${count('andamento') + count('aguardando')}</b><span>Em andamento</span></a>
          <a class="stat" href="#/os?f=concluida"><b>${doneMonth}</b><span>Concluídas no mês</span></a>
          <button type="button" class="stat${overdue ? ' alert' : ''}" data-act="due"><b>${overdue}</b><span>Manutenções vencidas</span></button>
        </div>
      </section>
      ${empty ? `<section class="card onboard"><h3>Comece por aqui</h3><ol class="ob">
          ${step(!!s.company.name, 'building', 'Dados da empresa', 'Nome, telefone e logo saem no cabeçalho dos relatórios.', '#/ajustes', 'Preencher')}
          ${step(false, 'users', 'Cadastre um cliente', 'Contato, endereço e os aparelhos de ar-condicionado dele.', '#/clientes/novo', 'Novo cliente')}
          ${step(false, 'orders', 'Abra a primeira OS', 'Checklist, medições, fotos, assinatura e PDF para enviar.', '#/os/nova', 'Nova OS')}
        </ol>
        <div class="ob-demo"><p>Quer ver como fica antes? Carregue clientes e OS de exemplo; dá para remover depois em Ajustes.</p>
        <button type="button" class="btn outline" data-act="demo">${icon('sparkle')}<span>Ver com dados de exemplo</span></button></div></section>` : ''}
      ${needBackup ? `<section class="card nudge">${icon('archive')}<div><b>Faça um backup</b><p>${s.lastBackup ? `Último backup há ${daysSince(s.lastBackup)} dias.` : 'Você ainda não fez nenhum backup.'} Os dados ficam só neste aparelho.</p></div><button type="button" class="btn sm primary" data-act="backup">Fazer backup</button></section>` : ''}
      ${installEvt ? `<section class="card nudge">${icon('phoneApp')}<div><b>Instale o app</b><p>Ícone na tela inicial e uso sem internet.</p></div><button type="button" class="btn sm primary" data-act="install">Instalar</button></section>` : ''}
      ${empty ? '' : `
      <section class="block"><div class="block-h"><h3>Próximos atendimentos</h3><a href="#/os">Ver todas</a></div>
        ${agenda.length ? `<div class="list">${agenda.map(o => orderRow(o, cmap.get(o.clientId))).join('')}</div>` : `<p class="muted pad">Nenhuma OS em aberto. Toque em <b>Nova OS</b> para abrir uma.</p>`}
      </section>
      <section class="block" id="due"><div class="block-h"><h3>Manutenções a vencer</h3><span class="muted">próximos 30 dias</span></div>
        ${due.length ? `<div class="list">${due.map(e => `<div class="row-wrap">${equipRow(e, cmap.get(e.clientId), false)}<a class="mini-btn" href="#/os/nova?cliente=${e.clientId}&equip=${e.id}&tipo=preventiva">${icon('plus')}Abrir OS</a></div>`).join('')}</div>`
          : `<p class="muted pad">Nada vencendo. Defina a periodicidade nos equipamentos para receber os lembretes aqui.</p>`}
      </section>`}
    </div>`,
  });
  el.addEventListener('click', async e => {
    const a = e.target.closest('[data-act]');
    if (!a) return;
    if (a.dataset.act === 'due') { $('#due')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); if (!$('#due')) go('#/clientes'); }
    if (a.dataset.act === 'demo') {
      a.disabled = true;
      toast('Carregando exemplo…', { ms: 0 });
      try { await loadDemo(settingsApi); toast('Exemplo carregado. Abra a OS concluída e gere o PDF.'); route(); }
      catch (err) { console.error(err); toast(errMsg(err)); a.disabled = false; }
    }
    if (a.dataset.act === 'backup') exportBackup();
    if (a.dataset.act === 'install') promptInstall();
  });
}

/* ============================ Lista de OS ============================ */
async function viewOrders(ctx) {
  const [orders, clients] = await Promise.all([db.all('orders'), db.all('clients')]);
  if (!ctx.alive()) return;
  const cmap = new Map(clients.map(c => [c.id, c]));
  if (ctx.query.f) sessionStorage.setItem('osFilter', ctx.query.f);
  let filter = sessionStorage.getItem('osFilter') || 'todas';
  let q = sessionStorage.getItem('osQuery') || '';
  const chips = [['todas', 'Todas'], ['aberta', 'Abertas'], ['andamento', 'Em andamento'], ['aguardando', 'Aguardando peças'], ['concluida', 'Concluídas'], ['cancelada', 'Canceladas']];
  const match = f => o => f === 'todas' || o.status === f;
  const el = render({
    title: 'Ordens de serviço', tab: 'os', fab: { label: 'Nova OS', href: '#/os/nova' },
    body: `<div class="view">
      <div class="toolbar">
        <label class="search">${icon('search')}<input type="search" id="q" placeholder="Buscar nº, cliente, tipo ou local" value="${esc(q)}" aria-label="Buscar ordens de serviço"></label>
        <div class="chips" id="chips">${chips.map(([k, l]) => `<button type="button" class="fchip${k === filter ? ' on' : ''}" data-f="${k}">${l}<i>${orders.filter(match(k)).length}</i></button>`).join('')}</div>
      </div>
      <div class="list" id="list"></div>
    </div>`,
  });
  const draw = () => {
    const nq = norm(q);
    const items = orders.filter(match(filter)).filter(o => {
      if (!nq) return true;
      const c = cmap.get(o.clientId);
      const hay = norm([pad(o.number), o.number, c && c.name, typeLabel(o.type), statusLabel(o.status), ...(o.units || []).map(u => u.snap && u.snap.location)].join(' '));
      return nq.split(/\s+/).every(w => hay.includes(w));
    }).sort((a, b) => b.number - a.number);
    $('#list').innerHTML = items.length ? items.map(o => orderRow(o, cmap.get(o.clientId))).join('')
      : orders.length ? emptyState('search', 'Nenhuma OS encontrada', 'Tente outro filtro ou outra busca.')
        : emptyState('orders', 'Nenhuma ordem de serviço ainda', 'Abra a primeira OS para um cliente.', `<a class="btn primary" href="#/os/nova">${icon('plus')}<span>Nova OS</span></a>`);
  };
  draw();
  $('#q').addEventListener('input', e => { q = e.target.value; sessionStorage.setItem('osQuery', q); draw(); });
  $('#chips').addEventListener('click', e => {
    const b = e.target.closest('[data-f]');
    if (!b) return;
    filter = b.dataset.f;
    sessionStorage.setItem('osFilter', filter);
    $$('.fchip', el).forEach(x => x.classList.toggle('on', x === b));
    draw();
  });
  $('#chips .on')?.scrollIntoView({ inline: 'center', block: 'nearest' });
}

/* ============================ Nova OS (escolha do cliente) ============================ */
async function viewNewOrder(ctx) {
  const cid = Number(ctx.query.cliente);
  if (cid) {
    const client = await db.get('clients', cid);
    if (client) {
      const equips = await db.byIndex('equipments', 'clientId', cid);
      const eids = ctx.query.equip ? [Number(ctx.query.equip)] : equips.length === 1 ? [equips[0].id] : [];
      const id = await createOrder(cid, eids, ctx.query.tipo || 'preventiva');
      if (id && ctx.alive()) go(`#/os/${id}`, { replace: true });
      return;
    }
  }
  const clients = (await db.all('clients')).sort(byName);
  if (!ctx.alive()) return;
  const el = render({
    title: 'Nova OS', back: '#/os',
    body: `<div class="view">
      <p class="lead pad">Para qual cliente é a ordem de serviço?</p>
      ${clients.length > 6 ? `<div class="toolbar"><label class="search">${icon('search')}<input type="search" id="q" placeholder="Buscar cliente" aria-label="Buscar cliente"></label></div>` : ''}
      <div class="list" id="list">${clients.map(c => `<button type="button" class="row" data-cid="${c.id}"><span class="avatar">${esc(initials(c.name))}</span><span class="row-main"><span class="row-t">${esc(c.name)}</span><span class="row-s">${esc([c.district || c.city, c.phone].filter(Boolean).join(' · '))}</span></span>${icon('chevron', 'dim')}</button>`).join('')}</div>
      ${clients.length ? '' : `<p class="muted pad">Você ainda não tem clientes cadastrados.</p>`}
      <div class="pad"><a class="btn outline block" href="#/clientes/novo?os=nova">${icon('plus')}<span>Cadastrar novo cliente</span></a></div>
    </div>`,
  });
  el.addEventListener('click', e => {
    const b = e.target.closest('[data-cid]');
    if (b) go(`#/os/nova?cliente=${b.dataset.cid}`, { replace: true });
  });
  $('#q', el)?.addEventListener('input', e => {
    const nq = norm(e.target.value);
    $$('[data-cid]', el).forEach(b => { b.hidden = !!nq && !norm(b.textContent).includes(nq); });
  });
}

/* ============================ Editor da OS ============================ */
async function viewOrder(ctx) {
  const id = ctx.params[0];
  const order = await db.get('orders', id);
  if (!ctx.alive()) return;
  if (!order) {
    render({ title: 'OS não encontrada', back: '#/os', body: `<div class="view">${emptyState('orders', 'Esta OS não existe mais', 'Ela pode ter sido excluída.', '<a class="btn primary" href="#/os">Ver ordens de serviço</a>')}</div>` });
    return;
  }
  const [client, s, clientEquips, photosRaw, allOrders] = await Promise.all([
    db.get('clients', order.clientId), getSettings(), db.byIndex('equipments', 'clientId', order.clientId),
    db.byIndex('photos', 'orderId', id), db.all('orders'),
  ]);
  if (!ctx.alive()) return;
  order.units = order.units || [];
  order.lines = order.lines || [];
  const emap = new Map(clientEquips.map(e => [e.id, e]));
  const photos = photosRaw.sort((a, b) => a.id - b.id);
  const priceHint = new Map();
  for (const o of allOrders) for (const l of o.lines || []) if ((l.desc || '').trim()) priceHint.set(l.desc.trim(), l.price);
  const openUnits = new Set(order.units.length === 1 ? [0] : []);
  let nextTag = photos.length ? photos[photos.length - 1].tag : 'antes';
  let urls = [];
  let saveTimer = null, dirty = false, removed = false;

  const setSaved = t => { const e = $('#save-state'); if (e) e.textContent = t; };
  async function saveNow() {
    clearTimeout(saveTimer);
    saveTimer = null;
    if (!dirty || removed) return;
    dirty = false;
    order.updatedAt = nowISO();
    try { await db.put('orders', order); setSaved('Salvo'); }
    catch (e) { dirty = true; setSaved('Erro ao salvar'); toast(errMsg(e)); }
  }
  function touch() {
    dirty = true;
    setSaved('Salvando…');
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 500);
  }
  leaveHook = saveNow;

  const lineTotal = l => (parseNum(l.qty) ?? 1) * (parseNum(l.price) ?? 0);
  const total = () => Math.max(0, order.lines.reduce((t, l) => t + lineTotal(l), 0) - (parseNum(order.discount) || 0));
  const useDefaultTechSign = () => !!s.tech.sign && (!order.technician || norm(order.technician) === norm(s.tech.name));
  const techSignImg = () => (order.signTech && order.signTech.img) || (useDefaultTechSign() ? s.tech.sign : '');
  const dtText = u => {
    const r = parseNum(u.measures && u.measures.ret), i = parseNum(u.measures && u.measures.ins);
    return r !== null && i !== null ? `Diferencial de temperatura (retorno − insuflamento): <b>${num(r - i, 1)} °C</b>` : 'Preencha retorno e insuflamento para ver o diferencial de temperatura.';
  };
  const metaLine = () => [`Aberta em ${fmtTS(order.createdAt)}`, order.finishedAt && `concluída em ${fmtTS(order.finishedAt)}`].filter(Boolean).join(' · ');

  const headHTML = () => `
    <div class="os-top">
      <div><div class="kicker">Ordem de serviço</div><div class="os-num">Nº ${pad(order.number)}</div></div>
      <span class="chip big st-${esc(order.status)}" id="st-chip">${esc(statusLabel(order.status))}</span>
    </div>
    <div class="grid2">
      <label class="field"><span>Tipo de serviço</span><select data-f="type">${SERVICE_TYPES.map(t => opt(t.id, t.label, order.type)).join('')}</select></label>
      <label class="field"><span>Status</span><select data-f="status">${STATUSES.map(t => opt(t.id, t.label, order.status)).join('')}</select></label>
      <label class="field"><span>Data e hora do atendimento</span><input type="datetime-local" data-f="scheduledAt" value="${esc(order.scheduledAt)}"></label>
      <label class="field"><span>Técnico responsável</span><input data-f="technician" value="${esc(order.technician)}" placeholder="Nome do técnico" autocomplete="off"></label>
    </div>
    <p class="meta" id="os-meta">${esc(metaLine())}</p>`;

  const ckRow = (i, j, c) => `<li data-ck="${i}:${j}"><span class="ck-t">${esc(c.text)}</span><span class="seg" role="group" aria-label="${esc(c.text)}">${[['ok', 'OK'], ['nc', 'NC'], ['na', 'N/A']].map(([v, l]) =>
    `<button type="button" class="s-${v}${c.st === v ? ' on' : ''}" data-v="${v}" aria-pressed="${c.st === v}">${l}</button>`).join('')}</span></li>`;
  const progText = u => `${u.checklist.filter(c => c.st).length}/${u.checklist.length}`;
  const unitHTML = (u, i) => {
    const e = emap.get(u.equipmentId) || u.snap || {};
    return `<details class="unit" data-i="${i}"${openUnits.has(i) ? ' open' : ''}>
      <summary><span class="u-h"><b>${esc(equipTitle(e))}</b><small>${esc(equipSub(e) || 'Sem detalhes')}</small></span>${u.checklist.length ? `<span class="u-prog" id="prog-${i}">${progText(u)}</span>` : ''}${icon('chevron', 'u-chev')}</summary>
      <div class="u-body">
        ${u.checklist.length ? `<div class="u-tools"><span class="label">Checklist</span><button type="button" class="link" data-act="all-ok" data-i="${i}">Marcar pendentes como OK</button></div>
        <p class="legend">OK = conforme · NC = não conforme · N/A = não se aplica</p>
        <ul class="checklist">${u.checklist.map((c, j) => ckRow(i, j, c)).join('')}</ul>` : ''}
        <button type="button" class="link" data-act="add-ck" data-i="${i}">${icon('plus')}Adicionar item ao checklist</button>
        <div class="label">Medições</div>
        <div class="measures">${MEASURES.map(m => `<label class="mfield"><span>${m.label}</span><span class="in-unit"><input inputmode="decimal" data-f="units.${i}.measures.${m.k}" value="${esc((u.measures || {})[m.k] ?? '')}" autocomplete="off"><i>${m.unit}</i></span></label>`).join('')}</div>
        <p class="dt" id="dt-${i}">${dtText(u)}</p>
        <label class="field"><span>Observações deste equipamento</span><textarea rows="2" data-f="units.${i}.notes" placeholder="Ex.: isolamento da tubulação ressecado">${esc(u.notes || '')}</textarea></label>
        <div class="u-foot"><a class="link" href="#/equipamentos/${u.equipmentId}">Ficha do equipamento</a><button type="button" class="link danger" data-act="rm-unit" data-i="${i}">Remover da OS</button></div>
      </div>
    </details>`;
  };
  const unitsHTML = () => `
    <h2 class="sec-h">${icon('ac')}Equipamentos atendidos${order.units.length ? `<span class="count">${order.units.length}</span>` : ''}</h2>
    ${order.units.length ? `<div class="units">${order.units.map(unitHTML).join('')}</div>` : `<p class="muted">Adicione os aparelhos atendidos para preencher checklist e medições de cada um.</p>`}
    <button type="button" class="btn outline block" data-act="add-unit">${icon('plus')}<span>Adicionar equipamento</span></button>`;

  const lineHTML = (l, i) => `<div class="line" data-i="${i}">
    <input class="l-desc" data-f="lines.${i}.desc" value="${esc(l.desc)}" placeholder="Peça ou serviço" list="dl-lines" aria-label="Descrição do item ${i + 1}">
    <div class="l-nums">
      <label><span>Qtd.</span><input inputmode="decimal" data-f="lines.${i}.qty" value="${esc(l.qty)}" placeholder="1"></label>
      <label><span>Valor unit. (R$)</span><input inputmode="decimal" data-f="lines.${i}.price" value="${esc(l.price)}" placeholder="0,00"></label>
      <output id="sub-${i}">${money(lineTotal(l))}</output>
      <button type="button" class="icon-btn sm" data-act="rm-line" data-i="${i}" aria-label="Remover item">${icon('trash')}</button>
    </div>
  </div>`;
  const linesHTML = () => `
    <h2 class="sec-h">${icon('package')}Peças e serviços</h2>
    ${order.lines.length ? `<div class="lines">${order.lines.map(lineHTML).join('')}</div>` : '<p class="muted">Inclua peças, materiais e mão de obra para formar o orçamento ou a cobrança.</p>'}
    <button type="button" class="btn outline block" data-act="add-line">${icon('plus')}<span>Adicionar item</span></button>
    ${order.lines.length ? `<div class="totals">
      <label class="field"><span>Desconto (R$)</span><input inputmode="decimal" data-f="discount" value="${esc(order.discount || '')}" placeholder="0,00"></label>
      <div class="total"><span>Total</span><b id="total">${money(total())}</b></div>
    </div>` : ''}
    <div class="grid2">
      <label class="field"><span>Forma de pagamento</span><select data-f="payment"><option value="">Não informar</option>${PAYMENTS.map(p => opt(p, p, order.payment)).join('')}</select></label>
      <label class="check"><input type="checkbox" data-f="showPrices"${order.showPrices !== false ? ' checked' : ''}><span>Mostrar valores no PDF</span></label>
    </div>
    <datalist id="dl-lines">${[...priceHint.keys()].slice(0, 300).map(d => `<option value="${esc(d)}"></option>`).join('')}</datalist>`;

  const photosHTML = () => {
    urls.forEach(u => URL.revokeObjectURL(u));
    urls = [];
    const src = p => { const u = URL.createObjectURL(p.thumb || p.blob); urls.push(u); return u; };
    return `<h2 class="sec-h">${icon('camera')}Fotos${photos.length ? `<span class="count">${photos.length}</span>` : ''}</h2>
      ${photos.length ? `<div class="photos">${photos.map(p => `<button type="button" class="ph" data-photo="${p.id}"><img alt="${esc(p.caption || tagLabel(p.tag))}" src="${src(p)}"><span class="ptag t-${esc(p.tag)}">${esc(tagLabel(p.tag))}</span>${p.caption ? `<span class="pcap">${esc(p.caption)}</span>` : ''}</button>`).join('')}</div>`
        : '<p class="muted">Registre o antes e o depois. As fotos entram no relatório em PDF, na ordem abaixo.</p>'}
      <div class="tagpick"><span>Próximas fotos como:</span><span class="seg">${PHOTO_TAGS.map(t => `<button type="button" data-tag="${t.id}" class="${nextTag === t.id ? 'on' : ''}" aria-pressed="${nextTag === t.id}">${t.label}</button>`).join('')}</span></div>
      <div class="btn-row">
        <label class="btn primary">${icon('camera')}<span>Tirar foto</span><input type="file" accept="image/*" capture="environment" data-photo-in hidden></label>
        <label class="btn outline">${icon('image')}<span>Da galeria</span><input type="file" accept="image/*" multiple data-photo-in hidden></label>
      </div>`;
  };

  const signHTML = () => {
    const ti = techSignImg();
    return `<h2 class="sec-h">${icon('pen')}Assinaturas</h2>
      <div class="signs">
        <div class="sign">
          <button type="button" class="sign-pad" data-act="sign-client">${order.signClient && order.signClient.img ? `<img src="${order.signClient.img}" alt="Assinatura do cliente">` : `<span>${icon('pen')}Toque para o cliente assinar</span>`}</button>
          <div class="sign-n">${esc((order.signClient && order.signClient.name) || 'Cliente / responsável')}</div>
          ${order.signClient && order.signClient.img ? '<button type="button" class="link danger" data-act="unsign-client">Apagar assinatura</button>' : ''}
        </div>
        <div class="sign">
          <button type="button" class="sign-pad" data-act="sign-tech">${ti ? `<img src="${ti}" alt="Assinatura do técnico">` : `<span>${icon('pen')}Toque para o técnico assinar</span>`}</button>
          <div class="sign-n">${esc(order.technician || s.tech.name || 'Técnico responsável')}</div>
          ${order.signTech && order.signTech.img ? '<button type="button" class="link danger" data-act="unsign-tech">Apagar assinatura</button>' : ti ? '<small class="muted">Assinatura padrão (Ajustes)</small>' : ''}
        </div>
      </div>`;
  };

  const barHTML = () => `<span class="save-state" id="save-state">Salvo</span>
    <button type="button" class="btn ${order.status === 'concluida' ? 'primary' : 'outline'}" data-act="pdf">${icon('file')}<span>Gerar PDF</span></button>
    ${order.status !== 'concluida' && order.status !== 'cancelada' ? `<button type="button" class="btn copper" data-act="conclude">${icon('check')}<span>Concluir</span></button>` : ''}`;

  const el = render({
    title: `OS ${pad(order.number)}`, back: '#/os', tab: 'os',
    actions: `<button type="button" class="icon-btn" data-act="menu" aria-label="Mais opções">${icon('more')}</button>`,
    bar: barHTML(),
    body: `<div class="view os">
      <section class="card os-head" id="sec-head">${headHTML()}</section>
      <section class="card">
        <h2 class="sec-h">${icon('user')}Cliente</h2>
        ${client ? `<a class="client-card" href="#/clientes/${client.id}"><b>${esc(client.name)}</b>${fullAddress(client) ? `<span>${esc(fullAddress(client))}</span>` : ''}${client.notes ? `<span class="note">${esc(client.notes)}</span>` : ''}</a>${contactButtons(client)}` : '<p class="muted">Cliente removido.</p>'}
      </section>
      <section class="card">
        <h2 class="sec-h">${icon('chat')}Solicitação do cliente</h2>
        <textarea rows="3" data-f="request" placeholder="Ex.: aparelho não gela e pinga água na sala" aria-label="Solicitação do cliente">${esc(order.request || '')}</textarea>
      </section>
      <section class="card" id="sec-units">${unitsHTML()}</section>
      <section class="card">
        <h2 class="sec-h">${icon('wrench')}Serviço executado / diagnóstico</h2>
        <textarea rows="4" data-f="diagnosis" placeholder="O que foi encontrado e o que foi feito" aria-label="Serviço executado">${esc(order.diagnosis || '')}</textarea>
      </section>
      <section class="card" id="sec-lines">${linesHTML()}</section>
      <section class="card" id="sec-photos">${photosHTML()}</section>
      <section class="card">
        <h2 class="sec-h">${icon('info')}Observações e recomendações</h2>
        <textarea rows="3" data-f="recommendations" placeholder="Ex.: recomendada a troca do capacitor na próxima visita" aria-label="Observações e recomendações">${esc(order.recommendations || '')}</textarea>
        <div class="grid2">
          <label class="field"><span>Garantia (dias)</span><input inputmode="numeric" data-f="warrantyDays" value="${esc(order.warrantyDays ?? '')}" placeholder="90"></label>
          <label class="field"><span>Próxima manutenção</span><input type="date" data-f="nextDate" value="${esc(order.nextDate || '')}"></label>
        </div>
        <p class="hint">Ao concluir, a próxima manutenção é calculada pela periodicidade de cada equipamento e vira lembrete no Início.</p>
      </section>
      <section class="card" id="sec-sign">${signHTML()}</section>
    </div>`,
  });

  const refreshUnits = () => { $('#sec-units').innerHTML = unitsHTML(); };
  const refreshLines = () => { $('#sec-lines').innerHTML = linesHTML(); };
  const refreshPhotos = () => { $('#sec-photos').innerHTML = photosHTML(); };
  const refreshSign = () => { $('#sec-sign').innerHTML = signHTML(); };
  const refreshBar = () => { $('#actionbar .bar-in').innerHTML = barHTML(); };
  const refreshHead = () => {
    const chip = $('#st-chip');
    chip.className = `chip big st-${order.status}`;
    chip.textContent = statusLabel(order.status);
    $('#os-meta').textContent = metaLine();
    $('[data-f=status]', el).value = order.status;
    $('[data-f=scheduledAt]', el).value = order.scheduledAt || '';
    const nd = $('[data-f=nextDate]', el);
    if (nd) nd.value = order.nextDate || '';
  };
  const refreshTotals = () => {
    order.lines.forEach((l, i) => { const o = $(`#sub-${i}`); if (o) o.textContent = money(lineTotal(l)); });
    const t = $('#total');
    if (t) t.textContent = money(total());
  };

  async function concludeOrder() {
    order.status = 'concluida';
    if (!order.finishedAt) order.finishedAt = nowISO();
    if (!order.scheduledAt) order.scheduledAt = localDTNow();
    if (!(order.signTech && order.signTech.img) && useDefaultTechSign()) order.signTech = { img: s.tech.sign, name: order.technician || s.tech.name, at: nowISO() };
    const sdate = order.scheduledAt.slice(0, 10);
    let minNext = '';
    for (const u of order.units) {
      const e = await db.get('equipments', u.equipmentId);
      if (!e) continue;
      const period = Number(e.periodMonths) || 0;
      if (RESETS_SCHEDULE.includes(order.type)) {
        e.lastMaintenance = sdate;
        e.nextMaintenance = period ? addMonths(sdate, period) : (order.nextDate || e.nextMaintenance || '');
      } else if (order.nextDate && !period) {
        e.nextMaintenance = order.nextDate;
      }
      e.updatedAt = nowISO();
      await db.put('equipments', e);
      emap.set(e.id, e);
      if (e.nextMaintenance && e.nextMaintenance > sdate && (!minNext || e.nextMaintenance < minNext)) minNext = e.nextMaintenance;
    }
    if (!order.nextDate && minNext) order.nextDate = minNext;
  }

  async function conclude() {
    if (!(order.signClient && order.signClient.img)) {
      const r = await actionSheet('Concluir sem a assinatura do cliente?', [
        { id: 'sign', label: 'Coletar a assinatura agora', icon: icon('pen') },
        { id: 'go', label: 'Concluir sem assinatura', icon: icon('check') },
      ]);
      if (r === 'sign') { signClient(() => conclude()); return; }
      if (r !== 'go') return;
    }
    await concludeOrder();
    refreshHead(); refreshBar(); refreshSign();
    touch();
    await saveNow();
    toast('OS concluída.', { action: 'Gerar PDF', onAction: makePdf, ms: 6000 });
  }

  function signatureSheet({ title, name, askName, defaultOption, onSave }) {
    let pad;
    const sh = openSheet(`<div class="sigdlg">
        <div class="sig-top"><h3>${esc(title)}</h3><button type="button" class="icon-btn" data-close aria-label="Fechar">${icon('x')}</button></div>
        ${askName ? `<label class="field"><span>Nome de quem assina</span><input id="sig-name" value="${esc(name)}" autocomplete="off"></label>` : `<p class="muted">${esc(name || '')}</p>`}
        <div class="sig-area"><canvas id="sig-c" aria-label="Área de assinatura"></canvas><span class="sig-line"></span><span class="sig-hint">Assine aqui com o dedo</span></div>
        ${defaultOption ? `<label class="check"><input type="checkbox" id="sig-def"${s.tech.sign ? '' : ' checked'}><span>Guardar como assinatura padrão do técnico</span></label>` : ''}
        <div class="dlg-btns"><button type="button" class="btn ghost" data-a="undo">${icon('undo')}<span>Desfazer</span></button><button type="button" class="btn ghost" data-a="clear">Limpar</button><span class="grow"></span><button type="button" class="btn primary" data-a="ok">Salvar</button></div>
      </div>`, { full: true, label: title, onClose: () => pad && pad.destroy() });
    pad = createSignaturePad($('#sig-c', sh.el), { onChange: isEmpty => $('.sig-area', sh.el).classList.toggle('has', !isEmpty) });
    sh.el.addEventListener('click', e => {
      const a = e.target.closest('[data-a]');
      if (!a) return;
      if (a.dataset.a === 'undo') pad.undo();
      if (a.dataset.a === 'clear') pad.clear();
      if (a.dataset.a === 'ok') {
        if (pad.isEmpty()) { toast('Faça a assinatura antes de salvar.'); return; }
        const img = pad.toPNG();
        const nm = askName ? $('#sig-name', sh.el).value.trim() : name;
        const asDefault = !!(defaultOption && $('#sig-def', sh.el) && $('#sig-def', sh.el).checked);
        sh.close();
        onSave({ img, name: nm, at: nowISO(), asDefault });
      }
    });
  }
  function signClient(after) {
    signatureSheet({
      title: 'Assinatura do cliente', name: (order.signClient && order.signClient.name) || (client && client.name) || '', askName: true,
      onSave: v => { order.signClient = { img: v.img, name: v.name, at: v.at }; refreshSign(); touch(); if (after) historyIdle().then(after); },
    });
  }
  function signTech() {
    const name = order.technician || s.tech.name || '';
    signatureSheet({
      title: 'Assinatura do técnico', name, askName: false, defaultOption: true,
      onSave: async v => {
        order.signTech = { img: v.img, name, at: v.at };
        if (v.asDefault) {
          s.tech.sign = v.img;
          if (!s.tech.name && name) s.tech.name = name;
          s.demoTech = false;
          await saveSettings(s);
        }
        refreshSign(); touch();
      },
    });
  }

  function openAddUnit() {
    const avail = clientEquips.filter(e => !order.units.some(u => u.equipmentId === e.id));
    const sh = openSheet(`<div class="dlg pick"><h3>Adicionar equipamento</h3>
      ${avail.length ? `<div class="list">${avail.map(e => `<button type="button" class="row" data-eid="${e.id}"><span class="row-ic">${icon('ac')}</span><span class="row-main"><span class="row-t">${esc(equipTitle(e))}</span><span class="row-s">${esc(equipSub(e) || 'Sem detalhes')}</span></span>${icon('plus', 'dim')}</button>`).join('')}</div>`
        : `<p class="muted">${clientEquips.length ? 'Todos os equipamentos deste cliente já estão na OS.' : 'Este cliente ainda não tem equipamentos cadastrados.'}</p>`}
      <a class="btn outline block" href="#/clientes/${order.clientId}/equipamentos/novo?os=${order.id}">${icon('plus')}<span>Cadastrar novo equipamento</span></a>
      </div>`, { label: 'Adicionar equipamento' });
    sh.el.addEventListener('click', e => {
      const b = e.target.closest('[data-eid]');
      if (!b) return;
      const eq = emap.get(Number(b.dataset.eid));
      order.units.push(makeUnit(eq, order.type, s));
      openUnits.add(order.units.length - 1);
      refreshUnits(); touch(); sh.close();
    });
  }

  async function addPhotos(files) {
    if (!files.length) return;
    toast(files.length > 1 ? `Processando ${files.length} fotos…` : 'Processando foto…', { ms: 0 });
    let added = 0;
    for (const f of files) {
      try {
        const pr = await processPhoto(f);
        const p = { orderId: order.id, blob: pr.blob, thumb: pr.thumb, w: pr.w, h: pr.h, caption: '', tag: nextTag, createdAt: nowISO() };
        p.id = await db.put('photos', p);
        photos.push(p);
        added++;
      } catch (e) { console.error(e); toast(e && e.name === 'QuotaExceededError' ? errMsg(e) : 'Não foi possível ler uma das imagens.'); }
    }
    refreshPhotos();
    if (added) toast(added > 1 ? `${added} fotos adicionadas.` : 'Foto adicionada. Toque nela para pôr uma legenda.');
    requestPersistence();
  }

  function openPhoto(pid) {
    const p = photos.find(x => x.id === pid);
    if (!p) return;
    const url = URL.createObjectURL(p.blob);
    let deleted = false;
    const sh = openSheet(`<div class="pv">
        <div class="pv-top"><span>Foto ${photos.indexOf(p) + 1} de ${photos.length}</span><button type="button" class="icon-btn" data-close aria-label="Fechar">${icon('x')}</button></div>
        <div class="pv-img"><img src="${url}" alt=""></div>
        <div class="pv-form">
          <div class="seg wide" id="pv-tags">${PHOTO_TAGS.map(t => `<button type="button" data-t="${t.id}" class="${p.tag === t.id ? 'on' : ''}" aria-pressed="${p.tag === t.id}">${t.label}</button>`).join('')}</div>
          <label class="field"><span>Legenda</span><input id="pv-cap" value="${esc(p.caption)}" placeholder="Ex.: filtro com acúmulo de poeira" maxlength="140" autocomplete="off"></label>
          <div class="dlg-btns"><button type="button" class="btn ghost danger-t" data-a="del">${icon('trash')}<span>Excluir</span></button><span class="grow"></span><button type="button" class="btn primary" data-close>Pronto</button></div>
        </div>
      </div>`, {
      full: true, dark: true, label: 'Foto',
      onClose: async () => {
        URL.revokeObjectURL(url);
        if (deleted) return;
        try { await db.put('photos', p); } catch (e) { toast(errMsg(e)); }
        refreshPhotos();
      },
    });
    $('#pv-cap', sh.el).addEventListener('input', e => { p.caption = e.target.value.trim(); });
    sh.el.addEventListener('click', async e => {
      const t = e.target.closest('[data-t]');
      if (t) { p.tag = t.dataset.t; $$('#pv-tags button', sh.el).forEach(b => { b.classList.toggle('on', b === t); b.setAttribute('aria-pressed', b === t); }); return; }
      if (e.target.closest('[data-a=del]')) {
        if (!(await confirmDialog({ title: 'Excluir esta foto?', text: 'Ela sai desta OS e do relatório.', ok: 'Excluir', danger: true }))) return;
        deleted = true;
        await db.del('photos', p.id);
        photos.splice(photos.indexOf(p), 1);
        refreshPhotos();
        sh.close();
      }
    });
  }

  async function makePdf() {
    await saveNow();
    const sh = openSheet('<div class="dlg pdfdlg"><div class="spinner" aria-hidden="true"></div><h3>Gerando PDF…</h3><p class="muted">Montando checklist, fotos e assinaturas.</p></div>', { label: 'Gerar PDF' });
    try {
      const data = await collectReportData(order.id);
      const { bytes, pages } = await buildOrderPdf(data);
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const name = `OS-${pad(order.number)}${client ? '-' + slug(client.name) : ''}.pdf`;
      const canShare = canShareFile(blob, name);
      sh.el.innerHTML = `<div class="dlg pdfdlg">${icon('file', 'big ok')}<h3>PDF pronto</h3>
        <p class="muted">${esc(name)}<br>${pages} página${pages > 1 ? 's' : ''} · ${fmtBytes(blob.size)}</p>
        ${s.company.name ? '' : '<p class="tip">Dica: preencha os dados da empresa em Ajustes para saírem no cabeçalho.</p>'}
        <div class="dlg-btns col">
          ${canShare ? `<button type="button" class="btn primary" data-a="share">${icon('share')}<span>Enviar (WhatsApp, e-mail…)</span></button>` : ''}
          <button type="button" class="btn ${canShare ? 'outline' : 'primary'}" data-a="dl">${icon('download')}<span>Baixar no aparelho</span></button>
          <button type="button" class="btn ghost" data-close>Fechar</button>
        </div></div>`;
      sh.el.onclick = async e => {
        const a = e.target.closest('[data-a]');
        if (!a) return;
        if (a.dataset.a === 'share') {
          const r = await shareFile(blob, name, `OS ${pad(order.number)}`, `Relatório da OS nº ${pad(order.number)}${s.company.name ? ' – ' + s.company.name : ''}`);
          if (r === 'downloaded') toast('PDF salvo na pasta Downloads.');
        }
        if (a.dataset.a === 'dl') { downloadBlob(blob, name); toast('PDF salvo na pasta Downloads.'); }
      };
    } catch (err) {
      console.error(err);
      sh.el.innerHTML = `<div class="dlg pdfdlg">${icon('alert', 'big')}<h3>Não foi possível gerar o PDF</h3><p>${esc(errMsg(err))}</p><div class="dlg-btns"><button type="button" class="btn primary" data-close>Fechar</button></div></div>`;
    }
  }

  async function menu() {
    const r = await actionSheet(`OS ${pad(order.number)}`, [
      { id: 'pdf', label: 'Gerar PDF', icon: icon('file') },
      { id: 'dup', label: 'Duplicar OS (mesmo cliente e equipamentos)', icon: icon('copy') },
      { id: 'del', label: 'Excluir OS', icon: icon('trash'), danger: true },
    ]);
    if (r === 'pdf') makePdf();
    if (r === 'dup') {
      await saveNow();
      const nid = await createOrder(order.clientId, [], order.type);
      if (!nid) return;
      const o = await db.get('orders', nid);
      o.units = order.units.map(u => ({ equipmentId: u.equipmentId, snap: u.snap, checklist: u.checklist.map(c => ({ text: c.text, st: '' })), measures: {}, notes: '' }));
      o.lines = order.lines.map(l => ({ ...l }));
      Object.assign(o, { request: order.request, showPrices: order.showPrices, payment: order.payment, discount: order.discount });
      await db.put('orders', o);
      toast(`OS ${pad(o.number)} criada a partir desta.`);
      go(`#/os/${nid}`);
    }
    if (r === 'del') {
      const ok = await confirmDialog({ title: `Excluir a OS ${pad(order.number)}?`, text: `A OS e ${photos.length} foto(s) serão apagadas deste aparelho. Não dá para desfazer.`, ok: 'Excluir', danger: true });
      if (!ok) return;
      removed = true;
      clearTimeout(saveTimer);
      leaveHook = null;
      await db.deleteOrder(order.id);
      toast('OS excluída.');
      goBack('#/os');
    }
  }

  async function onField(e) {
    const f = e.target;
    if (f.matches('[data-photo-in]')) { if (e.type === 'change') { const files = [...f.files]; f.value = ''; addPhotos(files); } return; }
    const path = f.dataset.f;
    if (!path) return;
    if (e.type === 'input' && !isTextField(f)) return;
    if (e.type === 'change' && isTextField(f)) return;
    const val = f.type === 'checkbox' ? f.checked : f.value;
    const prevStatus = order.status;
    setPath(order, path, val);
    if (path === 'status') {
      if (val === 'andamento' && !order.startedAt) order.startedAt = nowISO();
      if (val === 'concluida' && prevStatus !== 'concluida') await concludeOrder();
      if (val !== 'concluida') order.finishedAt = '';
      refreshHead(); refreshBar(); refreshSign();
    } else if (path === 'type') {
      for (const u of order.units) if (!u.checklist.some(c => c.st)) u.checklist = (s.templates[val] || []).map(text => ({ text, st: '' }));
      refreshUnits();
    } else if (path === 'technician') {
      refreshSign();
    } else if (/^lines\.\d+\.desc$/.test(path)) {
      const i = Number(path.split('.')[1]);
      const hint = priceHint.get(String(val).trim());
      if (hint && !order.lines[i].price) {
        order.lines[i].price = hint;
        const pin = $(`[data-f="lines.${i}.price"]`, el);
        if (pin) pin.value = hint;
      }
      refreshTotals();
    } else if (/^lines\.\d+\.(qty|price)$/.test(path) || path === 'discount') {
      refreshTotals();
    } else if (/^units\.\d+\.measures\.(ret|ins)$/.test(path)) {
      const i = Number(path.split('.')[1]);
      $(`#dt-${i}`).innerHTML = dtText(order.units[i]);
    }
    touch();
  }

  async function onClick(e) {
    const segBtn = e.target.closest('[data-ck] .seg button');
    if (segBtn) {
      const li = segBtn.closest('[data-ck]');
      const [i, j] = li.dataset.ck.split(':').map(Number);
      const c = order.units[i].checklist[j];
      c.st = c.st === segBtn.dataset.v ? '' : segBtn.dataset.v;
      $$('button', li).forEach(b => { const on = b.dataset.v === c.st; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
      const pr = $(`#prog-${i}`);
      if (pr) pr.textContent = progText(order.units[i]);
      touch();
      return;
    }
    const tagBtn = e.target.closest('#sec-photos [data-tag]');
    if (tagBtn) {
      nextTag = tagBtn.dataset.tag;
      $$('#sec-photos [data-tag]').forEach(b => { b.classList.toggle('on', b === tagBtn); b.setAttribute('aria-pressed', b === tagBtn); });
      return;
    }
    const ph = e.target.closest('[data-photo]');
    if (ph) { openPhoto(Number(ph.dataset.photo)); return; }
    const a = e.target.closest('[data-act]');
    if (!a) return;
    const i = Number(a.dataset.i);
    switch (a.dataset.act) {
      case 'all-ok':
        order.units[i].checklist.forEach(c => { if (!c.st) c.st = 'ok'; });
        openUnits.add(i); refreshUnits(); touch();
        break;
      case 'add-ck': {
        const t = await promptDialog({ title: 'Novo item do checklist', label: 'Descrição', placeholder: 'Ex.: Verificação da placa eletrônica', ok: 'Adicionar' });
        if (t) { order.units[i].checklist.push({ text: t, st: '' }); openUnits.add(i); refreshUnits(); touch(); }
        break;
      }
      case 'rm-unit':
        if (await confirmDialog({ title: 'Remover equipamento da OS?', text: 'O checklist e as medições dele nesta OS serão apagados. O cadastro do equipamento continua.', ok: 'Remover', danger: true })) {
          order.units.splice(i, 1);
          const shifted = [...openUnits].filter(k => k !== i).map(k => (k > i ? k - 1 : k));
          openUnits.clear(); shifted.forEach(k => openUnits.add(k));
          refreshUnits(); touch();
        }
        break;
      case 'add-unit': openAddUnit(); break;
      case 'add-line':
        order.lines.push({ desc: '', qty: '1', price: '' });
        refreshLines(); touch();
        $$('.l-desc', el).pop()?.focus();
        break;
      case 'rm-line': order.lines.splice(i, 1); refreshLines(); touch(); break;
      case 'sign-client': signClient(); break;
      case 'sign-tech': signTech(); break;
      case 'unsign-client':
        if (await confirmDialog({ title: 'Apagar a assinatura do cliente?', ok: 'Apagar', danger: true })) { order.signClient = null; refreshSign(); touch(); }
        break;
      case 'unsign-tech':
        if (await confirmDialog({ title: 'Apagar a assinatura do técnico desta OS?', ok: 'Apagar', danger: true })) { order.signTech = null; refreshSign(); touch(); }
        break;
      default:
    }
  }

  el.addEventListener('input', onField);
  el.addEventListener('change', onField);
  el.addEventListener('click', onClick);
  el.addEventListener('toggle', e => {
    const d = e.target;
    if (!d.matches || !d.matches('details.unit')) return;
    const i = Number(d.dataset.i);
    if (d.open) openUnits.add(i); else openUnits.delete(i);
  }, true);
  $('#actionbar').onclick = e => {
    const a = e.target.closest('[data-act]');
    if (!a) return;
    if (a.dataset.act === 'pdf') makePdf();
    if (a.dataset.act === 'conclude') conclude();
  };
  $('#top-actions').onclick = e => { if (e.target.closest('[data-act=menu]')) menu(); };
  if (ctx.query.pdf) setTimeout(makePdf, 300);
}

async function collectReportData(orderId) {
  const order = await db.get('orders', orderId);
  const [client, settings, photos] = await Promise.all([db.get('clients', order.clientId), getSettings(), db.byIndex('photos', 'orderId', orderId)]);
  const units = await Promise.all((order.units || []).map(async u => ({ ...u, equip: (await db.get('equipments', u.equipmentId)) || u.snap || {} })));
  photos.sort((a, b) => a.id - b.id);
  return { order, client: client || {}, settings, units, photos };
}

/* ============================ Clientes ============================ */
async function viewClients(ctx) {
  const [clients, equips] = await Promise.all([db.all('clients'), db.all('equipments')]);
  if (!ctx.alive()) return;
  clients.sort(byName);
  const nEq = new Map();
  for (const e of equips) nEq.set(e.clientId, (nEq.get(e.clientId) || 0) + 1);
  let q = sessionStorage.getItem('clientQuery') || '';
  render({
    title: 'Clientes', tab: 'clientes', fab: { label: 'Cliente', href: '#/clientes/novo' },
    body: `<div class="view">
      ${clients.length ? `<div class="toolbar"><label class="search">${icon('search')}<input type="search" id="q" placeholder="Buscar nome, bairro ou telefone" value="${esc(q)}" aria-label="Buscar clientes"></label></div>` : ''}
      <div class="list" id="list"></div>
    </div>`,
  });
  const draw = () => {
    const nq = norm(q);
    const items = clients.filter(c => !nq || nq.split(/\s+/).every(w => norm([c.name, c.district, c.city, c.phone, digits(c.phone), c.doc].join(' ')).includes(w)));
    $('#list').innerHTML = items.length ? items.map(c => clientRow(c, nEq.get(c.id) || 0)).join('')
      : clients.length ? emptyState('search', 'Nenhum cliente encontrado', 'Confira a grafia ou busque pelo telefone.')
        : emptyState('users', 'Nenhum cliente cadastrado', 'Cadastre clientes com endereço e os aparelhos de cada um.', `<a class="btn primary" href="#/clientes/novo">${icon('plus')}<span>Novo cliente</span></a>`);
  };
  draw();
  $('#q')?.addEventListener('input', e => { q = e.target.value; sessionStorage.setItem('clientQuery', q); draw(); });
}

async function viewClient(ctx) {
  const id = ctx.params[0];
  const c = await db.get('clients', id);
  if (!ctx.alive()) return;
  if (!c) { render({ title: 'Cliente', back: '#/clientes', body: `<div class="view">${emptyState('users', 'Cliente não encontrado', '')}</div>` }); return; }
  const [equips, orders] = await Promise.all([db.byIndex('equipments', 'clientId', id), db.byIndex('orders', 'clientId', id)]);
  if (!ctx.alive()) return;
  orders.sort((a, b) => b.number - a.number);
  const docLbl = digits(c.doc).length === 14 ? 'CNPJ' : 'CPF';
  render({
    title: 'Cliente', back: '#/clientes', tab: 'clientes',
    actions: `<a class="icon-btn" href="#/clientes/${id}/editar" aria-label="Editar cliente">${icon('edit')}</a>`,
    bar: `<a class="btn primary grow" href="#/os/nova?cliente=${id}">${icon('plus')}<span>Nova OS para este cliente</span></a>`,
    body: `<div class="view">
      <section class="card person">
        <span class="avatar lg">${esc(initials(c.name))}</span>
        <div><h2>${esc(c.name)}</h2>${c.doc ? `<p class="muted">${docLbl} ${esc(c.doc)}</p>` : ''}</div>
      </section>
      ${contactButtons(c, `#/clientes/${id}/editar`)}
      <section class="card">
        <dl class="specs">
          ${c.phone ? `<div><dt>Telefone</dt><dd>${esc(c.phone)}</dd></div>` : ''}
          ${c.email ? `<div><dt>E-mail</dt><dd><a href="mailto:${esc(c.email)}">${esc(c.email)}</a></dd></div>` : ''}
          ${fullAddress(c) ? `<div><dt>Endereço</dt><dd>${esc(fullAddress(c))}</dd></div>` : ''}
          ${c.notes ? `<div><dt>Observações</dt><dd>${esc(c.notes)}</dd></div>` : ''}
          ${!c.phone && !c.email && !fullAddress(c) && !c.notes ? '<div><dd class="muted">Sem contato ou endereço cadastrado.</dd></div>' : ''}
        </dl>
      </section>
      <section class="block"><div class="block-h"><h3>Equipamentos <span class="count">${equips.length}</span></h3><a href="#/clientes/${id}/equipamentos/novo">${icon('plus')}Adicionar</a></div>
        ${equips.length ? `<div class="list">${equips.map(e => equipRow(e)).join('')}</div>` : `<p class="muted pad">Nenhum equipamento. Cadastre os aparelhos para usar checklist, histórico e lembretes.</p>`}
      </section>
      <section class="block"><div class="block-h"><h3>Ordens de serviço <span class="count">${orders.length}</span></h3></div>
        ${orders.length ? `<div class="list">${orders.map(o => orderRow(o, c)).join('')}</div>` : '<p class="muted pad">Nenhuma OS para este cliente ainda.</p>'}
      </section>
    </div>`,
  });
}

async function lookupCEP(cep) {
  const d = digits(cep);
  if (d.length !== 8 || navigator.onLine === false) return null;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 6000);
    const r = await fetch(`https://viacep.com.br/ws/${d}/json/`, { signal: ctrl.signal });
    clearTimeout(t);
    if (!r.ok) return null;
    const j = await r.json();
    return j && !j.erro ? j : null;
  } catch { return null; }
}

async function viewClientForm(ctx) {
  const isNew = ctx.path === '/clientes/novo';
  const id = isNew ? null : ctx.params[0];
  const c = isNew ? { name: '', doc: '', phone: '', email: '', cep: '', street: '', number: '', complement: '', district: '', city: '', uf: '', notes: '' } : await db.get('clients', id);
  if (!ctx.alive()) return;
  if (!c) { renderError(new Error('Cliente não encontrado.')); return; }
  const f = (k, label, attrs = '', full = false) => `<label class="field${full ? ' full' : ''}"><span>${label}</span><input name="${k}" value="${esc(c[k] || '')}" ${attrs}></label>`;
  const el = render({
    title: isNew ? 'Novo cliente' : 'Editar cliente', back: isNew ? '#/clientes' : `#/clientes/${id}`, tab: 'clientes',
    bar: `<button type="button" class="btn ghost" data-act="cancel">Cancelar</button><button type="button" class="btn primary grow" data-act="save">${icon('check')}<span>Salvar cliente</span></button>`,
    body: `<div class="view"><form class="card form" id="frm" novalidate>
      <div class="grid2">
        ${f('name', 'Nome ou razão social *', 'required autocomplete="off" autocapitalize="words"', true)}
        ${f('doc', 'CPF ou CNPJ', 'inputmode="numeric" autocomplete="off"')}
        ${f('phone', 'Telefone / WhatsApp', 'inputmode="tel" autocomplete="off"')}
        ${f('email', 'E-mail', 'type="email" inputmode="email" autocomplete="off"', true)}
      </div>
      <h3 class="form-h">Endereço</h3>
      <div class="grid2">
        <label class="field"><span>CEP</span><input name="cep" value="${esc(c.cep || '')}" inputmode="numeric" autocomplete="off" placeholder="00000-000"><small class="hint" id="cep-hint">Com internet, o endereço é preenchido pelo CEP.</small></label>
        ${f('number', 'Número', 'inputmode="text" autocomplete="off"')}
        ${f('street', 'Rua / avenida', 'autocomplete="off"', true)}
        ${f('complement', 'Complemento', 'autocomplete="off" placeholder="Apto, bloco, sala…"')}
        ${f('district', 'Bairro', 'autocomplete="off"')}
        ${f('city', 'Cidade', 'autocomplete="off"')}
        <label class="field"><span>UF</span><select name="uf"><option value=""></option>${UFS.map(u => opt(u, u, c.uf)).join('')}</select></label>
      </div>
      <label class="field"><span>Observações</span><textarea name="notes" rows="3" placeholder="Ex.: falar com o zelador; condensadora na laje">${esc(c.notes || '')}</textarea></label>
      ${isNew ? '' : `<button type="button" class="btn ghost danger-t block" data-act="delete">${icon('trash')}<span>Excluir cliente</span></button>`}
    </form></div>`,
  });
  const frm = $('#frm');
  frm.addEventListener('input', async e => {
    const t = e.target;
    if (t.name === 'phone') t.value = maskPhone(t.value);
    if (t.name === 'doc') t.value = maskDoc(t.value);
    if (t.name === 'cep') {
      t.value = maskCEP(t.value);
      if (digits(t.value).length === 8) {
        $('#cep-hint').textContent = 'Buscando endereço…';
        const r = await lookupCEP(t.value);
        if (r) {
          const set = (k, v) => { const inp = frm.elements.namedItem(k); if (v && inp && !inp.value) inp.value = v; };
          set('street', r.logradouro); set('district', r.bairro); set('city', r.localidade); set('uf', r.uf);
          $('#cep-hint').textContent = 'Endereço preenchido pelo CEP. Confira o número.';
          frm.elements.namedItem('number').focus();
        } else $('#cep-hint').textContent = navigator.onLine === false ? 'Sem internet: preencha o endereço manualmente.' : 'CEP não encontrado. Preencha manualmente.';
      }
    }
  });
  frm.addEventListener('submit', e => { e.preventDefault(); save(); });
  async function save() {
    const data = Object.fromEntries(new FormData(frm).entries());
    for (const k in data) data[k] = String(data[k]).trim();
    if (!data.name) { toast('Informe o nome do cliente.'); frm.elements.namedItem('name').focus(); return; }
    const rec = { ...c, ...data, updatedAt: nowISO() };
    if (isNew) rec.createdAt = nowISO();
    try {
      const newId = await db.put('clients', rec);
      requestPersistence();
      toast(isNew ? 'Cliente cadastrado.' : 'Cliente atualizado.');
      if (isNew && ctx.query.os === 'nova') go(`#/os/nova?cliente=${newId}`, { replace: true });
      else if (isNew) go(`#/clientes/${newId}`, { replace: true });
      else returnTo(`#/clientes/${id}`);
    } catch (err) { toast(errMsg(err)); }
  }
  async function remove() {
    const [orders, equips] = await Promise.all([db.byIndex('orders', 'clientId', id), db.byIndex('equipments', 'clientId', id)]);
    if (orders.length) { toast(`Este cliente tem ${orders.length} OS. Exclua as OS antes de excluir o cliente.`, { ms: 5000 }); return; }
    const ok = await confirmDialog({ title: `Excluir ${c.name}?`, text: equips.length ? `Os ${equips.length} equipamento(s) dele também serão excluídos.` : 'Não dá para desfazer.', ok: 'Excluir', danger: true });
    if (!ok) return;
    await db.delMany('equipments', equips.map(e => e.id));
    await db.del('clients', id);
    toast('Cliente excluído.');
    go('#/clientes', { replace: true });
  }
  $('#actionbar').onclick = e => {
    const a = e.target.closest('[data-act]');
    if (!a) return;
    if (a.dataset.act === 'save') save();
    if (a.dataset.act === 'cancel') goBack(isNew ? '#/clientes' : `#/clientes/${id}`);
  };
  el.addEventListener('click', e => { if (e.target.closest('[data-act=delete]')) remove(); });
  if (isNew) setTimeout(() => frm.elements.namedItem('name').focus(), 50);
}

/* ============================ Equipamentos ============================ */
async function viewEquip(ctx) {
  const id = ctx.params[0];
  const e = await db.get('equipments', id);
  if (!ctx.alive()) return;
  if (!e) { render({ title: 'Equipamento', back: '#/clientes', body: `<div class="view">${emptyState('ac', 'Equipamento não encontrado', '')}</div>` }); return; }
  const [client, orders] = await Promise.all([db.get('clients', e.clientId), db.byIndex('orders', 'clientId', e.clientId)]);
  if (!ctx.alive()) return;
  const hist = orders.filter(o => (o.units || []).some(u => u.equipmentId === id)).sort((a, b) => b.number - a.number);
  const row = (k, v) => v ? `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>` : '';
  render({
    title: 'Equipamento', back: `#/clientes/${e.clientId}`, tab: 'clientes',
    actions: `<a class="icon-btn" href="#/equipamentos/${id}/editar" aria-label="Editar equipamento">${icon('edit')}</a>`,
    bar: `<a class="btn primary grow" href="#/os/nova?cliente=${e.clientId}&equip=${id}&tipo=preventiva">${icon('plus')}<span>Nova OS para este equipamento</span></a>`,
    body: `<div class="view">
      <section class="card equip-hero">
        <span class="eq-ic">${icon('ac')}</span>
        <div><h2>${esc(equipTitle(e))}</h2><p class="muted">${esc(equipSub(e) || 'Sem detalhes')}</p>
        ${client ? `<a class="link" href="#/clientes/${client.id}">${icon('user')}${esc(client.name)}</a>` : ''}
        <div class="chips-row">${dueChip(e, true)}</div></div>
      </section>
      <section class="card"><dl class="specs two">
        ${row('Tipo', e.kind)}${row('Marca', e.brand)}${row('Modelo', e.model)}${row('Capacidade', e.btu && `${e.btu} BTU/h`)}
        ${row('Tecnologia', e.tech)}${row('Fluido refrigerante', e.gas)}${row('Tensão', e.voltage)}${row('Local / ambiente', e.location)}
        ${row('TAG / patrimônio', e.tag)}${row('Nº série evaporadora', e.serialIn)}${row('Nº série condensadora', e.serialOut)}
        ${row('Instalado em', fmtDate(e.installDate))}${row('Periodicidade', Number(e.periodMonths) ? periodLabel(e.periodMonths) : '')}
        ${row('Última manutenção', fmtDate(e.lastMaintenance))}${row('Próxima manutenção', fmtDate(e.nextMaintenance))}
      </dl>${e.notes ? `<p class="note">${esc(e.notes)}</p>` : ''}</section>
      <section class="block"><div class="block-h"><h3>Histórico de atendimentos <span class="count">${hist.length}</span></h3></div>
        ${hist.length ? `<div class="list">${hist.map(o => orderRow(o, client)).join('')}</div>` : '<p class="muted pad">Nenhum atendimento registrado para este equipamento.</p>'}
      </section>
    </div>`,
  });
}

async function viewEquipForm(ctx) {
  const isNew = ctx.path.endsWith('/novo');
  let e;
  if (isNew) {
    e = { clientId: ctx.params[0], kind: 'Split hi-wall', brand: '', model: '', btu: '', tech: 'Inverter', gas: '', voltage: '220 V', location: '', tag: '', serialIn: '', serialOut: '', installDate: '', periodMonths: 6, lastMaintenance: '', nextMaintenance: '', notes: '' };
  } else e = await db.get('equipments', ctx.params[0]);
  if (!ctx.alive()) return;
  if (!e) { renderError(new Error('Equipamento não encontrado.')); return; }
  const client = await db.get('clients', e.clientId);
  if (!ctx.alive()) return;
  if (!client) { renderError(new Error('Cliente não encontrado.')); return; }
  const back = isNew ? (ctx.query.os ? `#/os/${ctx.query.os}` : `#/clientes/${e.clientId}`) : `#/equipamentos/${e.id}`;
  const inp = (k, label, attrs = '', full = false) => `<label class="field${full ? ' full' : ''}"><span>${label}</span><input name="${k}" value="${esc(e[k] ?? '')}" ${attrs}></label>`;
  const sel = (k, label, list, empty = true) => `<label class="field"><span>${label}</span><select name="${k}">${empty ? '<option value=""></option>' : ''}${list.map(v => opt(v, v, e[k])).join('')}${e[k] && !list.includes(e[k]) ? opt(e[k], e[k], e[k]) : ''}</select></label>`;
  const el = render({
    title: isNew ? 'Novo equipamento' : 'Editar equipamento', back, tab: 'clientes',
    bar: `<button type="button" class="btn ghost" data-act="cancel">Cancelar</button><button type="button" class="btn primary grow" data-act="save">${icon('check')}<span>Salvar equipamento</span></button>`,
    body: `<div class="view"><form class="card form" id="frm" novalidate>
      <p class="muted">Cliente: <b>${esc(client.name)}</b></p>
      <div class="grid2">
        ${sel('kind', 'Tipo de equipamento', EQUIP_KINDS, false)}
        ${inp('btu', 'Capacidade (BTU/h)', 'list="dl-btu" inputmode="numeric" placeholder="12.000" autocomplete="off"')}
        ${inp('brand', 'Marca', 'list="dl-brand" autocomplete="off"')}
        ${inp('model', 'Modelo', 'autocomplete="off"')}
        ${sel('tech', 'Tecnologia', TECHS)}
        ${sel('gas', 'Fluido refrigerante', GASES)}
        ${sel('voltage', 'Tensão', VOLTAGES)}
        ${inp('location', 'Local / ambiente', 'placeholder="Ex.: Sala de reunião" autocomplete="off"')}
        ${inp('tag', 'TAG / patrimônio', 'placeholder="Ex.: SALA-01" autocomplete="off"')}
        ${inp('installDate', 'Data de instalação', 'type="date"')}
        ${inp('serialIn', 'Nº de série da evaporadora', 'autocomplete="off"')}
        ${inp('serialOut', 'Nº de série da condensadora', 'autocomplete="off"')}
      </div>
      <h3 class="form-h">Manutenção periódica</h3>
      <div class="grid2">
        <label class="field"><span>Periodicidade</span><select name="periodMonths">${PERIODS.map(p => opt(p.m, p.label, Number(e.periodMonths) || 0)).join('')}</select></label>
        ${inp('nextMaintenance', 'Próxima manutenção', 'type="date"')}
      </div>
      <p class="hint">Ao concluir uma OS preventiva, de higienização ou de instalação, a próxima data é recalculada sozinha.</p>
      <label class="field"><span>Observações</span><textarea name="notes" rows="3">${esc(e.notes || '')}</textarea></label>
      <datalist id="dl-btu">${BTUS.map(b => `<option value="${b}"></option>`).join('')}</datalist>
      <datalist id="dl-brand">${BRANDS.map(b => `<option value="${esc(b)}"></option>`).join('')}</datalist>
      ${isNew ? '' : `<button type="button" class="btn ghost danger-t block" data-act="delete">${icon('trash')}<span>Excluir equipamento</span></button>`}
    </form></div>`,
  });
  const frm = $('#frm');
  frm.addEventListener('submit', ev => { ev.preventDefault(); save(); });
  async function save() {
    const data = Object.fromEntries(new FormData(frm).entries());
    for (const k in data) data[k] = String(data[k]).trim();
    data.periodMonths = Number(data.periodMonths) || 0;
    if (data.periodMonths && !data.nextMaintenance) {
      const baseDate = e.lastMaintenance || data.installDate;
      if (baseDate) data.nextMaintenance = addMonths(baseDate, data.periodMonths);
    }
    const rec = { ...e, ...data, updatedAt: nowISO() };
    if (isNew) rec.createdAt = nowISO();
    try {
      const newId = await db.put('equipments', rec);
      if (isNew && ctx.query.os) {
        const oid = Number(ctx.query.os);
        const order = await db.get('orders', oid);
        if (order) {
          const s = await getSettings();
          order.units = order.units || [];
          order.units.push(makeUnit({ ...rec, id: newId }, order.type, s));
          order.updatedAt = nowISO();
          await db.put('orders', order);
        }
        toast('Equipamento cadastrado e incluído na OS.');
        returnTo(`#/os/${oid}`);
      } else if (isNew) { toast('Equipamento cadastrado.'); returnTo(`#/clientes/${e.clientId}`); }
      else { toast('Equipamento atualizado.'); returnTo(`#/equipamentos/${e.id}`); }
    } catch (err) { toast(errMsg(err)); }
  }
  async function remove() {
    const ok = await confirmDialog({ title: 'Excluir este equipamento?', text: 'As OS antigas continuam com os dados dele, mas ele sai do cadastro e dos lembretes.', ok: 'Excluir', danger: true });
    if (!ok) return;
    await db.del('equipments', e.id);
    toast('Equipamento excluído.');
    go(`#/clientes/${e.clientId}`, { replace: true });
  }
  $('#actionbar').onclick = ev => {
    const a = ev.target.closest('[data-act]');
    if (!a) return;
    if (a.dataset.act === 'save') save();
    if (a.dataset.act === 'cancel') goBack(back);
  };
  el.addEventListener('click', ev => { if (ev.target.closest('[data-act=delete]')) remove(); });
}

/* ============================ Ajustes ============================ */
async function viewSettings(ctx) {
  const [s, orders, demo] = await Promise.all([getSettings(), db.all('orders'), hasDemo()]);
  if (!ctx.alive()) return;
  const maxNum = orders.reduce((m, o) => Math.max(m, o.number || 0), 0);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const inp = (path, label, value, attrs = '', full = false) => `<label class="field${full ? ' full' : ''}"><span>${label}</span><input data-s="${path}" value="${esc(value ?? '')}" ${attrs}></label>`;
  const tplHTML = () => SERVICE_TYPES.map(t => `<details class="tpl"><summary>${esc(t.label)}<small>${(s.templates[t.id] || []).length} itens</small></summary>
      <textarea data-tpl="${t.id}" rows="8" aria-label="Itens do checklist de ${esc(t.label)}">${esc((s.templates[t.id] || []).join('\n'))}</textarea>
      <div class="tpl-foot"><span class="hint">Um item por linha.</span><button type="button" class="link" data-reset="${t.id}">Restaurar padrão</button></div></details>`).join('');
  const el = render({
    title: 'Ajustes', tab: 'ajustes',
    body: `<div class="view settings">
      <section class="card">
        <h2 class="sec-h">${icon('building')}Empresa</h2>
        <div class="logo-row">
          <div class="logo-box" id="logo-box">${s.company.logo ? `<img src="${s.company.logo}" alt="Logo da empresa">` : '<span>Sem logo</span>'}</div>
          <div class="logo-btns"><label class="btn outline sm">${icon('image')}<span>${s.company.logo ? 'Trocar logo' : 'Escolher logo'}</span><input type="file" accept="image/*" id="logo-in" hidden></label>
          ${s.company.logo ? '<button type="button" class="link danger" data-act="rm-logo">Remover logo</button>' : ''}</div>
        </div>
        <div class="grid2">
          ${inp('company.name', 'Nome da empresa', s.company.name, 'autocomplete="organization"', true)}
          ${inp('company.doc', 'CNPJ ou CPF', s.company.doc, 'inputmode="numeric" data-mask="doc"')}
          ${inp('company.phone', 'Telefone / WhatsApp', s.company.phone, 'inputmode="tel" data-mask="phone"')}
          ${inp('company.email', 'E-mail', s.company.email, 'type="email" inputmode="email"', true)}
          ${inp('company.address', 'Endereço (uma linha)', s.company.address, '', true)}
        </div>
      </section>
      <section class="card">
        <h2 class="sec-h">${icon('user')}Técnico responsável</h2>
        <div class="grid2">
          ${inp('tech.name', 'Nome do técnico', s.tech.name, 'autocomplete="name"')}
          ${inp('tech.reg', 'Registro profissional (opcional)', s.tech.reg, 'placeholder="Ex.: CFT 000000"')}
        </div>
        <div class="sign-set"><div class="sign-pad static" id="tech-sign">${s.tech.sign ? `<img src="${s.tech.sign}" alt="Assinatura do técnico">` : '<span>Sem assinatura salva</span>'}</div>
          <div class="logo-btns"><button type="button" class="btn outline sm" data-act="tech-sign">${icon('pen')}<span>${s.tech.sign ? 'Refazer assinatura' : 'Desenhar assinatura'}</span></button>
          ${s.tech.sign ? '<button type="button" class="link danger" data-act="rm-sign">Remover</button>' : ''}</div></div>
        <p class="hint">A assinatura salva entra automaticamente nas OS deste técnico.</p>
      </section>
      <section class="card">
        <h2 class="sec-h">${icon('file')}Ordem de serviço e relatório</h2>
        <div class="grid2">
          <label class="field"><span>Próximo nº de OS</span><input data-s="nextNumber" inputmode="numeric" value="${esc(s.nextNumber)}"><small class="hint">${maxNum ? `Maior nº usado: ${pad(maxNum)}` : 'Use para continuar a numeração do talão de papel.'}</small></label>
          <label class="field"><span>Garantia padrão (dias)</span><input data-s="warrantyDays" inputmode="numeric" value="${esc(s.warrantyDays)}"></label>
        </div>
        <div class="field"><span>Cor do relatório</span><div class="swatches" id="swatches">${REPORT_COLORS.map(c => `<button type="button" class="sw${c.toLowerCase() === String(s.color).toLowerCase() ? ' on' : ''}" data-color="${c}" style="--c:${c}" aria-label="Cor ${c}"></button>`).join('')}<label class="sw custom" style="--c:${esc(s.color)}" aria-label="Outra cor"><input type="color" id="color-in" value="${esc(s.color)}"></label></div></div>
        <label class="field"><span>Termos e condições (rodapé do PDF)</span><textarea data-s="terms" rows="4">${esc(s.terms)}</textarea></label>
      </section>
      <section class="card">
        <h2 class="sec-h">${icon('list')}Modelos de checklist</h2>
        <p class="hint">Cada tipo de serviço usa a sua lista. Mudanças valem para as próximas OS.</p>
        <div id="tpls">${tplHTML()}</div>
      </section>
      <section class="card">
        <h2 class="sec-h">${icon('archive')}Backup dos dados</h2>
        <p>Tudo fica guardado só neste aparelho. Exporte um backup com frequência e guarde no Google Drive, no e-mail ou no computador.</p>
        <p class="muted" id="bk-info">${s.lastBackup ? `Último backup: ${fmtTS(s.lastBackup)}` : 'Nenhum backup feito ainda.'}<span id="usage"></span></p>
        <div class="btn-row">
          <button type="button" class="btn primary" data-act="backup">${icon('download')}<span>Exportar backup (.zip)</span></button>
          <label class="btn outline">${icon('upload')}<span>Restaurar backup</span><input type="file" accept=".zip,application/zip,application/x-zip-compressed" id="restore-in" hidden></label>
        </div>
      </section>
      <section class="card">
        <h2 class="sec-h">${icon('phoneApp')}Aplicativo</h2>
        <div class="btn-row">
          ${installEvt ? `<button type="button" class="btn primary" data-act="install">${icon('download')}<span>Instalar na tela inicial</span></button>` : ''}
          <button type="button" class="btn outline" data-act="update">${icon('refresh')}<span>Procurar atualização</span></button>
          ${demo ? `<button type="button" class="btn ghost danger-t" data-act="rm-demo">${icon('trash')}<span>Remover dados de exemplo</span></button>` : ''}
        </div>
        <p class="muted small">Ar em Dia ${APP_VERSION} · ${standalone ? 'instalado como app' : 'aberto no navegador'} · funciona sem internet</p>
      </section>
    </div>`,
  });

  let t = null, told = false;
  const save = () => {
    clearTimeout(t);
    t = setTimeout(async () => {
      try { await saveSettings(s); if (!told) { told = true; toast('Ajustes salvos automaticamente.', { ms: 1800 }); } } catch (e) { toast(errMsg(e)); }
    }, 450);
  };
  el.addEventListener('input', e => {
    const f = e.target;
    if (f.dataset.s) {
      if (f.dataset.mask === 'phone') f.value = maskPhone(f.value);
      if (f.dataset.mask === 'doc') f.value = maskDoc(f.value);
      let v = f.value;
      if (f.dataset.s === 'nextNumber' || f.dataset.s === 'warrantyDays') {
        const n = parseInt(digits(v), 10);
        if (!n && f.dataset.s === 'nextNumber') return;
        v = n || 0;
      }
      setPath(s, f.dataset.s, v);
      if (f.dataset.s.startsWith('company.')) s.demoCompany = false;
      if (f.dataset.s.startsWith('tech.')) s.demoTech = false;
      save();
    }
    if (f.dataset.tpl) {
      s.templates[f.dataset.tpl] = f.value.split('\n').map(x => x.trim()).filter(Boolean);
      const small = f.closest('details').querySelector('summary small');
      small.textContent = `${s.templates[f.dataset.tpl].length} itens`;
      save();
    }
    if (f.id === 'color-in') { setColor(f.value); }
  });
  function setColor(c) {
    s.color = c;
    $$('#swatches .sw', el).forEach(b => b.classList.toggle('on', b.dataset.color && b.dataset.color.toLowerCase() === c.toLowerCase()));
    $('#swatches .custom', el).style.setProperty('--c', c);
    save();
  }
  el.addEventListener('change', async e => {
    const f = e.target;
    if (f.id === 'logo-in' && f.files[0]) {
      try { s.company.logo = await processLogo(f.files[0]); s.demoCompany = false; await saveSettings(s); toast('Logo atualizada.'); route(); }
      catch { toast('Não foi possível ler essa imagem.'); }
    }
    if (f.id === 'restore-in' && f.files[0]) { const file = f.files[0]; f.value = ''; importBackup(file); }
  });
  el.addEventListener('click', async e => {
    const sw = e.target.closest('[data-color]');
    if (sw) { setColor(sw.dataset.color); return; }
    const rs = e.target.closest('[data-reset]');
    if (rs) {
      const k = rs.dataset.reset;
      s.templates[k] = [...DEFAULT_TEMPLATES[k]];
      const ta = $(`[data-tpl="${k}"]`, el);
      ta.value = s.templates[k].join('\n');
      ta.closest('details').querySelector('summary small').textContent = `${s.templates[k].length} itens`;
      save();
      return;
    }
    const a = e.target.closest('[data-act]');
    if (!a) return;
    switch (a.dataset.act) {
      case 'rm-logo': s.company.logo = ''; await saveSettings(s); route(); break;
      case 'tech-sign': {
        let pad;
        const sh = openSheet(`<div class="sigdlg"><div class="sig-top"><h3>Assinatura do técnico</h3><button type="button" class="icon-btn" data-close aria-label="Fechar">${icon('x')}</button></div>
          <p class="muted">${esc(s.tech.name || '')}</p>
          <div class="sig-area"><canvas id="sig-c"></canvas><span class="sig-line"></span><span class="sig-hint">Assine aqui com o dedo</span></div>
          <div class="dlg-btns"><button type="button" class="btn ghost" data-a="undo">${icon('undo')}<span>Desfazer</span></button><button type="button" class="btn ghost" data-a="clear">Limpar</button><span class="grow"></span><button type="button" class="btn primary" data-a="ok">Salvar</button></div></div>`,
        { full: true, label: 'Assinatura do técnico', onClose: () => pad && pad.destroy() });
        pad = createSignaturePad($('#sig-c', sh.el), { onChange: empty => $('.sig-area', sh.el).classList.toggle('has', !empty) });
        sh.el.addEventListener('click', async ev => {
          const b = ev.target.closest('[data-a]');
          if (!b) return;
          if (b.dataset.a === 'undo') pad.undo();
          if (b.dataset.a === 'clear') pad.clear();
          if (b.dataset.a === 'ok') {
            if (pad.isEmpty()) { toast('Faça a assinatura antes de salvar.'); return; }
            s.tech.sign = pad.toPNG(); s.demoTech = false;
            await saveSettings(s);
            sh.close();
            toast('Assinatura salva.');
            historyIdle().then(route);
          }
        });
        break;
      }
      case 'rm-sign': s.tech.sign = ''; await saveSettings(s); route(); break;
      case 'backup': exportBackup(); break;
      case 'install': promptInstall(); break;
      case 'update': checkUpdate(); break;
      case 'rm-demo':
        if (await confirmDialog({ title: 'Remover os dados de exemplo?', text: 'Saem os clientes de exemplo e tudo ligado a eles (equipamentos, OS e fotos). O que você cadastrou para outros clientes continua.', ok: 'Remover', danger: true })) {
          await removeDemo(settingsApi);
          toast('Dados de exemplo removidos.');
          route();
        }
        break;
      default:
    }
  });
  if (navigator.storage && navigator.storage.estimate) {
    navigator.storage.estimate().then(est => {
      const u = $('#usage');
      if (u && est.usage) u.textContent = ` · Espaço usado: ${fmtBytes(est.usage)}`;
    }).catch(() => {});
  }
}

/* ============================ Backup ============================ */
async function exportBackup() {
  toast('Preparando backup…', { ms: 0 });
  try {
    const [clients, equipments, orders, photos, s] = await Promise.all([db.all('clients'), db.all('equipments'), db.all('orders'), db.all('photos'), getSettings()]);
    const numOf = new Map(orders.map(o => [o.id, o.number]));
    const stamp = new Date();
    const meta = photos.map(p => {
      const folder = `fotos/OS-${pad(numOf.get(p.orderId) ?? p.orderId)}`;
      return { id: p.id, orderId: p.orderId, caption: p.caption || '', tag: p.tag || 'geral', createdAt: p.createdAt, w: p.w, h: p.h, demo: !!p.demo, file: `${folder}/foto-${p.id}.jpg`, thumb: `${folder}/mini-${p.id}.jpg` };
    });
    const snapshot = { ...s, lastBackup: stamp.toISOString() };
    const data = { app: 'ar-em-dia', format: 1, version: APP_VERSION, exportedAt: stamp.toISOString(), settings: snapshot, clients, equipments, orders, photos: meta };
    const files = [
      { name: 'dados.json', data: JSON.stringify(data) },
      { name: 'LEIA-ME.txt', data: `Backup do app Ar em Dia (${fmtTS(stamp.toISOString())}).\r\n\r\nPara restaurar: abra o app > Ajustes > Restaurar backup e escolha este arquivo .zip.\r\nAs fotos de cada OS estão na pasta "fotos".\r\n` },
    ];
    photos.forEach((p, i) => {
      files.push({ name: meta[i].file, data: p.blob });
      if (p.thumb) files.push({ name: meta[i].thumb, data: p.thumb });
    });
    const zip = await makeZip(files, stamp);
    const name = `backup-ar-em-dia-${localDateISO(stamp)}.zip`;
    downloadBlob(zip, name);
    s.lastBackup = stamp.toISOString();
    await saveSettings(s);
    toast(`Backup salvo em Downloads (${fmtBytes(zip.size)}). Guarde uma cópia fora do celular.`, { ms: 6000 });
    const info = $('#bk-info');
    if (info) info.firstChild.textContent = `Último backup: ${fmtTS(s.lastBackup)}`;
  } catch (e) { console.error(e); toast(`Falha no backup: ${errMsg(e)}`); }
}

async function importBackup(file) {
  let zip, data;
  try {
    zip = await readZip(file);
    const j = await zip.file('dados.json');
    if (!j) throw new Error('Este .zip não é um backup do Ar em Dia.');
    data = JSON.parse(await j.text());
    if (data.app !== 'ar-em-dia') throw new Error('Este .zip não é um backup do Ar em Dia.');
  } catch (e) { toast(e instanceof SyntaxError ? 'O backup está corrompido.' : errMsg(e), { ms: 5000 }); return; }
  const n = k => (data[k] || []).length;
  const ok = await confirmDialog({
    title: 'Restaurar este backup?',
    text: `Backup de ${fmtTS(data.exportedAt)}: ${n('clients')} cliente(s), ${n('orders')} OS e ${n('photos')} foto(s). Tudo o que está neste aparelho agora será substituído.`,
    ok: 'Restaurar', danger: true,
  });
  if (!ok) return;
  toast('Restaurando…', { ms: 0 });
  try {
    const photos = [];
    for (const m of data.photos || []) {
      const b = await zip.file(m.file);
      if (!b) continue;
      const th = m.thumb ? await zip.file(m.thumb) : null;
      const { file: _f, thumb: _t, ...rest } = m;
      photos.push({ ...rest, blob: new Blob([b], { type: 'image/jpeg' }), thumb: new Blob([th || b], { type: 'image/jpeg' }) });
    }
    await db.replaceAll({ clients: data.clients || [], equipments: data.equipments || [], orders: data.orders || [], photos, kv: { settings: mergeSettings(data.settings) } });
    settingsCache = null;
    sessionStorage.clear();
    toast('Backup restaurado.');
    go('#/', { replace: true });
  } catch (e) { console.error(e); toast(`Falha ao restaurar: ${errMsg(e)}`, { ms: 6000 }); }
}

/* ============================ PWA: instalação e atualização ============================ */
let swReg = null;
function requestPersistence() {
  try { if (navigator.storage && navigator.storage.persist) navigator.storage.persisted().then(p => { if (!p) navigator.storage.persist(); }); } catch { /* ignora */ }
}
async function promptInstall() {
  if (!installEvt) { toast('Use o menu do Chrome (⋮) > "Instalar app" ou "Adicionar à tela inicial".', { ms: 6000 }); return; }
  installEvt.prompt();
  try { await installEvt.userChoice; } catch { /* ignora */ }
  installEvt = null;
  route();
}
async function checkUpdate() {
  if (!swReg) { toast('Atualizações automáticas ficam ativas quando o app está publicado (HTTPS).'); return; }
  toast('Procurando atualização…', { ms: 0 });
  try {
    await swReg.update();
    if (swReg.waiting || swReg.installing) showUpdate();
    else toast('Você já está na versão mais recente.');
  } catch { toast('Sem internet para procurar atualização.'); }
}
function showUpdate() {
  toast('Nova versão disponível.', {
    ms: 0, action: 'Atualizar', onAction: async () => {
      if (leaveHook) await leaveHook();
      const w = swReg && (swReg.waiting || swReg.installing);
      if (w) w.postMessage('skipWaiting'); else location.reload();
    },
  });
}
function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').then(reg => {
    swReg = reg;
    if (reg.waiting && hadController) showUpdate();
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      if (!w) return;
      w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) showUpdate(); });
    });
  }).catch(e => console.warn('Service worker não registrado', e));
  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || refreshing) return;
    refreshing = true;
    location.reload();
  });
}
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  installEvt = e;
  if (['#/', '', '#/ajustes'].includes(location.hash || '')) route();
});
window.addEventListener('appinstalled', () => { installEvt = null; toast('App instalado na tela inicial.'); });

/* ============================ início ============================ */
async function start() {
  try { await db.openDB(); } catch (e) {
    main.innerHTML = `<div class="view">${emptyState('alert', 'Não foi possível abrir os dados', errMsg(e))}</div>`;
    return;
  }
  $('#btn-back').onclick = () => goBack($('#btn-back').dataset.parent);
  window.addEventListener('hashchange', route);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && leaveHook) leaveHook(); });
  $('#layer').addEventListener('click', e => {
    const a = e.target.closest('a[href^="#/"]');
    if (a) { e.preventDefault(); go(a.getAttribute('href')); }
  });
  window.addEventListener('online', () => document.body.classList.remove('offline'));
  window.addEventListener('offline', () => document.body.classList.add('offline'));
  route();
  registerSW();
  // Carrega o gerador de PDF em segundo plano para já ficar no cache (uso offline).
  setTimeout(() => loadPdfLib().catch(() => {}), 4000);
}
start();
