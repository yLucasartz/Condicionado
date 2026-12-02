// Componentes de interface: aviso (toast), painéis inferiores (sheets) e diálogos.
import { esc } from './util.js';

let toastTimer = null;
export function toast(msg, { action = '', onAction = null, ms = 3200 } = {}) {
  const t = document.getElementById('toast');
  t.innerHTML = `<span>${esc(msg)}</span>${action ? `<button type="button">${esc(action)}</button>` : ''}`;
  if (action) t.querySelector('button').onclick = () => { t.classList.remove('show'); onAction && onAction(); };
  t.classList.add('show');
  clearTimeout(toastTimer);
  if (ms) toastTimer = setTimeout(() => t.classList.remove('show'), ms);
}
export const hideToast = () => document.getElementById('toast').classList.remove('show');

/* ---------- sheets com suporte ao botão "voltar" do Android ---------- */
const stack = [];
let ignorePops = 0;
const backWaiters = [];

window.addEventListener('popstate', () => {
  if (ignorePops > 0) {
    ignorePops--;
    const w = backWaiters.shift();
    if (w) w();
    return;
  }
  const top = stack[stack.length - 1];
  if (top) top.close(undefined, { fromPop: true });
});

/** Volta uma entrada do histórico (a do painel) e espera o navegador concluir. */
function ownBack() {
  return new Promise(resolve => {
    let done = false;
    const finish = () => { if (!done) { done = true; resolve(); } };
    backWaiters.push(finish);
    ignorePops++;
    history.back();
    setTimeout(() => { const i = backWaiters.indexOf(finish); if (i >= 0) backWaiters.splice(i, 1); finish(); }, 1500);
  });
}

/** Resolve quando não há nenhum "voltar" de painel pendente. Use antes de navegar. */
export function historyIdle() {
  if (!backWaiters.length) return Promise.resolve();
  return new Promise(resolve => {
    const t = setInterval(() => { if (!backWaiters.length) { clearInterval(t); resolve(); } }, 20);
    setTimeout(() => { clearInterval(t); resolve(); }, 1600);
  });
}

export const hasSheets = () => stack.length > 0;

/** Fecha todos os painéis sem mexer no histórico (usado antes de navegar). */
export function closeAllSheets() {
  while (stack.length) stack[stack.length - 1].close(undefined, { silent: true });
}

export function openSheet(html, { label = '', full = false, dark = false, onClose = null } = {}) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="scrim"></div><div class="sheet${full ? ' full' : ''}${dark ? ' dark' : ''}" role="dialog" aria-modal="true" aria-label="${esc(label)}" tabindex="-1">${html}</div>`;
  document.getElementById('layer').appendChild(wrap);
  const el = wrap.querySelector('.sheet');
  const prevFocus = document.activeElement;
  let closed = false;
  const entry = {
    el,
    close(value, { fromPop = false, silent = false } = {}) {
      if (closed) return Promise.resolve();
      closed = true;
      const i = stack.indexOf(entry);
      if (i >= 0) stack.splice(i, 1);
      wrap.classList.remove('open');
      setTimeout(() => wrap.remove(), 220);
      // Só segue (e resolve diálogos) depois que o histórico voltou: evita
      // que uma navegação logo em seguida se misture com esse "voltar".
      const settled = !fromPop && !silent ? ownBack() : Promise.resolve();
      return settled.then(() => {
        if (prevFocus && prevFocus.focus && !silent && document.contains(prevFocus)) { try { prevFocus.focus({ preventScroll: true }); } catch { /* ignora */ } }
        if (onClose) onClose(value);
      });
    },
  };
  stack.push(entry);
  history.pushState({ sheet: stack.length }, '');
  wrap.querySelector('.scrim').addEventListener('click', () => entry.close());
  el.addEventListener('click', e => { if (e.target.closest('[data-close]')) entry.close(); });
  el.addEventListener('keydown', e => { if (e.key === 'Escape') entry.close(); });
  requestAnimationFrame(() => { wrap.classList.add('open'); el.focus({ preventScroll: true }); });
  return entry;
}

export function confirmDialog({ title, text = '', ok = 'Confirmar', cancel = 'Cancelar', danger = false }) {
  return new Promise(resolve => {
    const s = openSheet(`<div class="dlg"><h3>${esc(title)}</h3>${text ? `<p>${esc(text)}</p>` : ''}
      <div class="dlg-btns"><button type="button" class="btn ghost" data-r="0">${esc(cancel)}</button>
      <button type="button" class="btn ${danger ? 'danger' : 'primary'}" data-r="1">${esc(ok)}</button></div></div>`,
    { label: title, onClose: v => resolve(v === true) });
    s.el.addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (b) s.close(b.dataset.r === '1'); });
  });
}

export function promptDialog({ title, label = '', value = '', ok = 'Salvar', placeholder = '' }) {
  return new Promise(resolve => {
    const s = openSheet(`<form class="dlg"><h3>${esc(title)}</h3>
      <label class="field"><span>${esc(label)}</span><input id="pr-in" value="${esc(value)}" placeholder="${esc(placeholder)}" autocomplete="off"></label>
      <div class="dlg-btns"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">${esc(ok)}</button></div></form>`,
    { label: title, onClose: v => resolve(typeof v === 'string' ? v : null) });
    const input = s.el.querySelector('#pr-in');
    setTimeout(() => input.focus(), 250);
    s.el.querySelector('form').addEventListener('submit', e => { e.preventDefault(); const v = input.value.trim(); if (v) s.close(v); });
  });
}

/** Lista de ações (menu). Resolve com o id escolhido ou null. */
export function actionSheet(title, actions) {
  return new Promise(resolve => {
    const s = openSheet(`<div class="dlg menu"><h3>${esc(title)}</h3>${actions.map(a =>
      `<button type="button" class="menu-item${a.danger ? ' danger' : ''}" data-id="${esc(a.id)}">${a.icon || ''}<span>${esc(a.label)}</span></button>`).join('')}
      <button type="button" class="btn ghost block" data-close>Cancelar</button></div>`,
    { label: title, onClose: v => resolve(v || null) });
    s.el.addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) s.close(b.dataset.id); });
  });
}
