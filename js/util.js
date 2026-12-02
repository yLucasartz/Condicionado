// Utilitários gerais: DOM, datas, números, imagens e arquivos.
export const $ = (sel, el = document) => el.querySelector(sel);
export const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ESC[c]);
export const pad = (n, w = 4) => String(n ?? '').padStart(w, '0');
export const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
export const opt = (value, label, current) => `<option value="${esc(value)}"${String(value) === String(current ?? '') ? ' selected' : ''}>${esc(label)}</option>`;

/** Texto sem acentos e em minúsculas, para buscas. */
export const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
export const slug = s => norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
export const initials = s => String(s || '?').trim().split(/\s+/).filter(w => w.length > 2 || /^[A-ZÀ-Ú]/.test(w)).slice(0, 2).map(w => w[0].toUpperCase()).join('') || '?';

/* ---------- datas ---------- */
const z = n => String(n).padStart(2, '0');
export const nowISO = () => new Date().toISOString();
export const localDateISO = (d = new Date()) => `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
export const todayISO = () => localDateISO();
export const localDTNow = () => { const d = new Date(); return `${localDateISO(d)}T${z(d.getHours())}:${z(d.getMinutes())}`; };
/** Data de um timestamp ISO (UTC) no fuso local. */
export const localDateOf = iso => iso ? localDateISO(new Date(iso)) : '';
export function fmtDate(iso) {
  if (!iso) return '';
  const [y, m, d] = String(iso).slice(0, 10).split('-');
  return d && m && y ? `${d}/${m}/${y}` : '';
}
/** Formata 'AAAA-MM-DDTHH:mm' (data local, sem fuso). */
export function fmtLocalDT(v) {
  if (!v) return '';
  const [d, t] = String(v).split('T');
  return t ? `${fmtDate(d)} ${t.slice(0, 5)}` : fmtDate(d);
}
/** Formata um timestamp ISO (UTC) em data e hora locais. */
export function fmtTS(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return '';
  return `${z(d.getDate())}/${z(d.getMonth() + 1)}/${d.getFullYear()} ${z(d.getHours())}:${z(d.getMinutes())}`;
}
export function addMonths(iso, n) {
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  const first = new Date(y, m - 1 + Number(n), 1);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  first.setDate(Math.min(d, last));
  return localDateISO(first);
}
export const addDays = (iso, n) => { const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number); return localDateISO(new Date(y, m - 1, d + n)); };
export function daysUntil(iso) {
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
  const t = new Date(); t.setHours(0, 0, 0, 0);
  return Math.round((new Date(y, m - 1, d) - t) / 86400000);
}
export const daysSince = isoTs => Math.floor((Date.now() - new Date(isoTs).getTime()) / 86400000);
export function dueText(iso) {
  const d = daysUntil(iso);
  if (d < 0) return `Vencida há ${-d} dia${d === -1 ? '' : 's'}`;
  if (d === 0) return 'Vence hoje';
  return `Vence em ${d} dia${d === 1 ? '' : 's'}`;
}

/* ---------- números ---------- */
export function parseNum(v) {
  if (v === null || v === undefined) return null;
  let s = String(v).trim().replace(/[R$\s ]/g, '');
  if (!s) return null;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
const moneyFmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const money = n => moneyFmt.format(Number(n) || 0);
export const num = (n, dec = 1) => n === null || n === undefined || !Number.isFinite(n) ? '' : new Intl.NumberFormat('pt-BR', { maximumFractionDigits: dec }).format(n);
export function fmtBytes(b) {
  if (!b) return '0 KB';
  if (b < 1024 * 1024) return `${Math.max(1, Math.round(b / 1024))} KB`;
  return `${num(b / 1024 / 1024, 1)} MB`;
}

/* ---------- máscaras de digitação ---------- */
export const digits = s => String(s || '').replace(/\D/g, '');
export function maskPhone(v) {
  const d = digits(v).slice(0, 11);
  if (d.length <= 2) return d ? `(${d}` : '';
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}
export function maskDoc(v) {
  const d = digits(v).slice(0, 14);
  if (d.length <= 11) return d.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2');
  return d.replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d{1,2})$/, '$1-$2');
}
export const maskCEP = v => { const d = digits(v).slice(0, 8); return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d; };
export function whatsappURL(phone) {
  let d = digits(phone);
  if (!d) return '';
  if (d.length <= 11) d = '55' + d.replace(/^0+/, '');
  return `https://wa.me/${d}`;
}

/* ---------- endereço ---------- */
export function fullAddress(c) {
  if (!c) return '';
  const l1 = [c.street, c.number].filter(Boolean).join(', ');
  const l2 = [c.complement, c.district].filter(Boolean).join(' · ');
  const l3 = [c.city, c.uf].filter(Boolean).join(' / ');
  return [l1, l2, l3, c.cep && `CEP ${c.cep}`].filter(Boolean).join(' – ');
}
export const mapsURL = c => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(fullAddress(c).replace(/ – CEP.*/, ''))}`;

/* ---------- imagens ---------- */
async function decode(blob) {
  try {
    return await createImageBitmap(blob, { imageOrientation: 'from-image' });
  } catch {
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally { URL.revokeObjectURL(url); }
  }
}
function toBlob(canvas, type, quality) {
  return new Promise((res, rej) => canvas.toBlob(b => b ? res(b) : rej(new Error('Falha ao processar a imagem.')), type, quality));
}
function drawScaled(src, max, background) {
  const w0 = src.width, h0 = src.height;
  const s = Math.min(1, max / Math.max(w0, h0));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w0 * s));
  c.height = Math.max(1, Math.round(h0 * s));
  const x = c.getContext('2d');
  if (background) { x.fillStyle = background; x.fillRect(0, 0, c.width, c.height); }
  x.imageSmoothingQuality = 'high';
  x.drawImage(src, 0, 0, c.width, c.height);
  return c;
}
/** Converte uma foto em JPEG reduzido + miniatura, respeitando a orientação. */
export async function processPhoto(file, max = 1600, thumbMax = 360) {
  const bmp = await decode(file);
  const big = drawScaled(bmp, max, '#ffffff');
  const small = drawScaled(big, thumbMax, '#ffffff');
  bmp.close?.();
  const [blob, thumb] = await Promise.all([toBlob(big, 'image/jpeg', 0.82), toBlob(small, 'image/jpeg', 0.72)]);
  return { blob, thumb, w: big.width, h: big.height };
}
/** Logo da empresa: PNG com transparência, até 600 px. */
export async function processLogo(file) {
  const bmp = await decode(file);
  const c = drawScaled(bmp, 600, null);
  bmp.close?.();
  return c.toDataURL('image/png');
}
export function dataURLToBytes(url) {
  const b64 = String(url).split(',')[1] || '';
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/* ---------- arquivos ---------- */
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
export function canShareFile(blob, filename) {
  try {
    const f = new File([blob], filename, { type: blob.type });
    return !!(navigator.canShare && navigator.canShare({ files: [f] }));
  } catch { return false; }
}
/** Abre o compartilhamento do Android (WhatsApp, e-mail…). Se não der, baixa o arquivo. */
export async function shareFile(blob, filename, title, text) {
  const file = new File([blob], filename, { type: blob.type });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title, text });
      return 'shared';
    } catch (e) {
      if (e && e.name === 'AbortError') return 'cancel';
    }
  }
  downloadBlob(blob, filename);
  return 'downloaded';
}
export function errMsg(e) {
  if (e && e.name === 'QuotaExceededError') return 'Sem espaço no aparelho para salvar. Libere espaço ou exporte e apague fotos antigas.';
  return (e && e.message) || 'Algo deu errado.';
}
