import { esc } from './utils.js';
import { isHidden } from './privacy.js';

const PATHS = {
  home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  habits: '<circle cx="12" cy="12" r="9"/><path d="m8 12.2 2.8 2.8L16 9.5"/>',
  plan: '<rect x="3" y="4.5" width="18" height="16.5" rx="2.5"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
  money: '<rect x="2.5" y="6" width="19" height="13" rx="2.5"/><path d="M2.5 10.5h19M16 15h2.5"/>',
  settings: '<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1"/><circle cx="15" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="18" r="2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  left: '<path d="m15 6-6 6 6 6"/>',
  right: '<path d="m9 6 6 6-6 6"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  later: '<path d="M21 11V7a2.5 2.5 0 0 0-2.5-2.5h-13A2.5 2.5 0 0 0 3 7v11.5A2.5 2.5 0 0 0 5.5 21H11M3 9.5h18M8 2.5v4M16 2.5v4"/><path d="M14 17.5h7M18 14.5l3 3-3 3"/>',
  star: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.9L12 16.9l-5.2 2.8 1-5.9-4.3-4.1 5.9-.8z"/>',
  repeat: '<path d="M17 3l3 3-3 3"/><path d="M4 11V9a3 3 0 0 1 3-3h13"/><path d="M7 21l-3-3 3-3"/><path d="M20 13v2a3 3 0 0 1-3 3H4"/>',
  goal: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  cloud: '<path d="M7 18.5h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.1 9.6 4.5 4.5 0 0 0 7 18.5z"/>',
  more: '<circle cx="12" cy="5.5" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="12" cy="18.5" r="1.3"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  archive: '<rect x="3" y="4" width="18" height="5" rx="1.5"/><path d="M5 9v10h14V9M10 13h4"/>',
  bell: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  chart: '<path d="M4 20h16M7 16v-5M12 16V6M17 16v-8"/>',
  flag: '<path d="M5 21V4h12l-2.5 4 2.5 4H5"/>',
  hash: '<path d="M5 9h15M4 15h15M10 4 8 20M16 4l-2 16"/>',
  tag: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.3"/>',
  inbox: '<path d="M3 13h5l2 3h4l2-3h5"/><path d="M5.5 5h13L21 13v6H3v-6z"/>',
  list: '<path d="M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
  board: '<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="11" rx="1.5"/><rect x="17" y="4" width="4" height="7" rx="1.5"/>',
  grip: '<circle cx="9" cy="6" r="1.2"/><circle cx="15" cy="6" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="18" r="1.2"/><circle cx="15" cy="18" r="1.2"/>',
  subtask: '<path d="M6 4v9a3 3 0 0 0 3 3h9"/><path d="m15 13 3 3-3 3"/>',
  scan: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M4 12h16"/>',
  download: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  upload: '<path d="M12 15V4M7 9l5-5 5 5M5 20h14"/>',
  camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
  book: '<path d="M4 5a2 2 0 0 1 2-2h13v15H6a2 2 0 0 0-2 2z"/><path d="M4 20a2 2 0 0 0 2 1.5h13V18"/>',
  work: '<rect x="3" y="7.5" width="18" height="12.5" rx="2.5"/><path d="M9 7.5V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2.5M3 13h18"/>',
  life: '<path d="M12 20s-7.5-4.6-7.5-10A4.2 4.2 0 0 1 12 7.3 4.2 4.2 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>',
  timer: '<circle cx="12" cy="13.5" r="7.5"/><path d="M12 9.5v4l2.5 2M9.5 2.5h5"/>',
  pause: '<path d="M9 6v12M15 6v12"/>',
  play: '<path d="M8 5.5v13l10-6.5z"/>',
  grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5"/>',
  paste: '<rect x="5" y="4.5" width="14" height="16.5" rx="2"/><path d="M9 4.5V3h6v3H9zM9 12h6M9 16h4"/>',
  copy: '<rect x="8.5" y="8.5" width="12" height="12" rx="2"/><path d="M15.5 8.5V5a1.5 1.5 0 0 0-1.5-1.5H5A1.5 1.5 0 0 0 3.5 5v9A1.5 1.5 0 0 0 5 15.5h3.5"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeoff: '<path d="M10 5.7a9 9 0 0 1 2-.2c6 0 9.5 6.5 9.5 6.5a17 17 0 0 1-2.6 3.4M6.5 7.2A16 16 0 0 0 2.5 12S6 18.5 12 18.5a9 9 0 0 0 4.6-1.3M10 10a3 3 0 0 0 4 4M4 4l16 16"/>',
  heading: '<path d="M6 5v14M18 5v14M6 12h12"/>',
  bold: '<path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z"/>',
  flow: '<rect x="8.5" y="3.5" width="7" height="5" rx="1.5"/><rect x="3" y="15.5" width="7" height="5" rx="1.5"/><rect x="14" y="15.5" width="7" height="5" rx="1.5"/><path d="M12 8.5V12M6.5 15.5V12h11v3.5"/>',
  olist: '<path d="M10 6h11M10 12h11M10 18h11M4 4.5 5.5 4v4M4 11h2.2L4 14h2.4M4 17h2.3L5 18.7a1 1 0 1 1-1 1.6"/>',
  bulb: '<path d="M9 17.5h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5.9 1.1.9 1.9v.3h5.4v-.3c0-.8.3-1.4.9-1.9A6 6 0 0 0 12 3z"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1.9-1.1 1.8M12 16.5h.01"/>',
  smile: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5h.01M15 9.5h.01"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.8-.8 1.8-1.7 0-1.2-1-1.5-1-2.6 0-.9.8-1.7 1.8-1.7H17a4 4 0 0 0 4-4c0-4.4-4-8-9-8z"/><path d="M7.5 11.5h.01M10 7.5h.01M14.5 7.5h.01M17 11h.01"/>',
  text: '<path d="M5 6h14M12 6v13"/>',
  undo: '<path d="M8 5 4 9l4 4"/><path d="M4 9h10a5.5 5.5 0 0 1 0 11h-3"/>',
  redo: '<path d="m16 5 4 4-4 4"/><path d="M20 9H10a5.5 5.5 0 0 0 0 11h3"/>',
  indent: '<path d="M4 5h16M11 10h9M11 14h9M4 19h16M4 9.5l3 2.5-3 2.5"/>',
  outdent: '<path d="M4 5h16M11 10h9M11 14h9M4 19h16M7 9.5 4 12l3 2.5"/>',
  receipt: '<path d="M6 3h12v18l-2-1.5-2 1.5-2-1.5-2 1.5-2-1.5-2 1.5z"/><path d="M9 8h6M9 12h6"/>',
};

export function icon(name, size = 20) {
  return `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name] || ''}</svg>`;
}

// ปุ่มตา: ซ่อน/แสดงยอดเงิน (การกดจัดการใน privacy.js)
export const eyeButton = (cls = 'icon-btn', size = 22) =>
  `<button class="${cls}" data-eye aria-pressed="${isHidden()}" aria-label="${isHidden() ? 'แสดงยอดเงิน' : 'ซ่อนยอดเงิน'}">${icon(isHidden() ? 'eyeoff' : 'eye', size)}</button>`;

// ---------- Sheet (ล่างจอบนมือถือ, กลางจอบนคอม) ----------

// ชั้นที่เปิดซ้อนกันอยู่ (sheet และหน้าเต็มจอ) ตัวท้ายคือชั้นบนสุด: { dismiss, dirty }
const layers = [];
export const topLayer = () => layers[layers.length - 1];
export function pushLayer(layer) {
  layers.push(layer);
  document.body.classList.add('no-scroll');
}
export function dropLayer(layer) {
  const i = layers.indexOf(layer);
  if (i >= 0) layers.splice(i, 1);
  if (!layers.length) document.body.classList.remove('no-scroll');
  dispatchEvent(new Event('layerclose'));
}

// ช่องพิมพ์ที่ผู้ใช้แก้แล้วยังไม่ได้บันทึก (ช่องค้นหาไม่นับ) ค่าเทียบกับตอนที่ช่องถูกวาด
// data-typed: สิ่งที่พิมพ์แล้วกลายเป็นป้าย ไม่ได้อยู่ในช่องพิมพ์แล้ว
const TEXT_FIELDS = 'textarea:not([readonly]), input:not([type]), input[type=text], input[type=number], input[type=url], input[type=tel], input[type=email]';
function hasUnsaved(sheet, guard) {
  if (guard === false) return false;
  return !!sheet.querySelector('[data-typed]') || [...sheet.querySelectorAll(guard || TEXT_FIELDS)].some((el) => el.dataset.edited !== undefined && el.value.trim() !== el.defaultValue.trim());
}

// ปิดเอง (แตะนอกกรอบ ปุ่มปิด Esc ปุ่มย้อนกลับ) ทั้งที่พิมพ์ค้างไว้: ถามก่อน ข้อความจะได้ไม่หาย
// guard: ตัวเลือกช่องที่ต้องเฝ้า สำหรับหน้าต่างที่บันทึกทันทีที่แก้ (false = ไม่ต้องถาม)
// unsaved: เนื้อหาที่เปิดมายังไม่ได้บันทึก แม้ยังไม่ได้พิมพ์อะไรเพิ่ม
export function openSheet({ title, body, onMount, onClose, guard, unsaved = false }) {
  const wrap = document.createElement('div');
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `
    <div class="sheet-backdrop"></div>
    <div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="sheet-head">
        <h2>${esc(title)}</h2>
        <button type="button" class="icon-btn" data-close aria-label="ปิด">${icon('x')}</button>
      </div>
      <div class="sheet-body">${body}</div>
    </div>`;
  document.body.append(wrap);
  requestAnimationFrame(() => wrap.classList.add('open'));
  const sheet = wrap.querySelector('.sheet');

  let closed = false;
  let asking = false;
  const close = () => {
    if (closed) return;
    closed = true;
    dropLayer(layer);
    wrap.classList.remove('open');
    setTimeout(() => wrap.remove(), 220);
    onClose?.();
  };
  const dirty = () => !closed && (unsaved || hasUnsaved(sheet, guard));
  const dismiss = async () => {
    // ช่องที่บันทึกตอนพิมพ์เสร็จ ให้บันทึกก่อนปิด
    if (sheet.contains(document.activeElement)) document.activeElement.blur();
    if (asking) return;
    if (!dirty()) return close();
    asking = true;
    const drop = await confirmBox('มีข้อความที่ยังไม่ได้บันทึก ถ้าปิดตอนนี้จะหายไป', { title: 'ยังไม่ได้บันทึก', ok: 'ทิ้งข้อความ', cancel: 'เขียนต่อ', danger: true });
    asking = false;
    if (drop) close();
  };
  const layer = { dismiss, dirty };
  pushLayer(layer);

  sheet.addEventListener('input', (e) => (e.target.dataset.edited = ''), true);
  wrap.addEventListener('click', (e) => {
    if (e.target.closest('[data-close]') || e.target.classList.contains('sheet-backdrop')) dismiss();
  });
  onMount?.(sheet, close);
  const auto = sheet.querySelector('[autofocus]');
  if (auto && matchMedia('(hover: hover)').matches) auto.focus();
  return close;
}

// ---------- หน้าเต็มจอ (จดโน้ต) บันทึกเองตลอด จึงปิดได้โดยไม่ต้องถาม ----------
// ปุ่มย้อนกลับของเบราว์เซอร์และการปัดขอบจอบน iPhone = ปิดหน้านี้ ไม่ใช่ออกจากหน้าเดิม
// เปิดซ้อนกันได้ (ไล่จากโปรแกรมหนึ่งไปอีกตัว) ย้อนกลับทีละหน้า

let pageSeq = Date.now();
addEventListener('popstate', () => {
  const pages = layers.filter((l) => l.page);
  if (!pages.length) return;
  if (!topLayer().page) {
    // มีหน้าต่างเล็กเปิดทับอยู่ ปิดอันนั้นก่อน
    history.pushState({ page: pages[pages.length - 1].page }, '');
    return topLayer().dismiss();
  }
  // ประวัติชี้มาที่หน้าไหน ปิดทุกหน้าที่อยู่เหนือหน้านั้น (ไม่ใช่หน้าของเรา = ปิดหมด)
  const stay = pages.findIndex((l) => l.page === history.state?.page);
  for (const l of pages.slice(stay + 1).reverse()) l.close();
});

export function openPage({ label, body, onMount, onClose }) {
  const el = document.createElement('div');
  el.className = 'page';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', label);
  el.innerHTML = body;
  document.body.append(el);

  // คีย์บอร์ดมือถือบังครึ่งล่างของจอ: ย่อหน้าให้เหลือเท่าส่วนที่มองเห็น แถบเครื่องมือจะได้ลอยอยู่เหนือคีย์บอร์ด
  const vv = window.visualViewport;
  const fit = () => {
    if (!vv || vv.scale > 1.01) return;
    el.style.height = `${vv.height}px`;
    el.style.top = `${vv.offsetTop}px`;
    el.classList.toggle('kb', innerHeight - vv.height > 120);
    el.dispatchEvent(new Event('fit'));
  };

  let closed = false;
  let after;
  const close = () => {
    if (closed) return;
    closed = true;
    vv?.removeEventListener('resize', fit);
    vv?.removeEventListener('scroll', fit);
    dropLayer(layer);
    onClose?.();
    el.remove();
    after?.();
  };
  const page = ++pageSeq;
  // then: ทำต่อหลังปิดแล้ว (เช่นเปิดหน้าต่างอื่นแทน)
  const dismiss = (then) => {
    after = then;
    if (history.state?.page !== page) return close();
    history.back();
    setTimeout(close, 400);
  };
  const layer = { page, close, dismiss, dirty: () => false };
  pushLayer(layer);
  history.pushState({ page }, '');
  vv?.addEventListener('resize', fit);
  vv?.addEventListener('scroll', fit);
  fit();
  onMount?.(el, dismiss);
  return dismiss;
}

addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !e.defaultPrevented) topLayer()?.dismiss();
});
// ปิดแท็บหรือรีเฟรชบนคอมทั้งที่พิมพ์ค้างไว้
addEventListener('beforeunload', (e) => {
  if (layers.some((l) => l.dirty())) e.preventDefault();
});

export function confirmBox(message, { title = 'ยืนยัน', ok = 'ยืนยัน', cancel = 'ยกเลิก', danger = false } = {}) {
  return new Promise((resolve) => {
    let answered = false;
    openSheet({
      title,
      body: `<p class="confirm-text">${esc(message)}</p>
        <div class="sheet-actions">
          <button type="button" class="btn" data-close>${esc(cancel)}</button>
          <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok>${esc(ok)}</button>
        </div>`,
      onMount(el, close) {
        el.querySelector('[data-ok]').onclick = () => {
          answered = true;
          resolve(true);
          close();
        };
      },
      onClose: () => answered || resolve(false),
    });
  });
}

let toastTimer;
// undo: ถ้าใส่มา จะมีปุ่ม "เลิกทำ" และอยู่นานขึ้น
export function toast(message, undo) {
  let el = document.getElementById('toast');
  if (!el) {
    el = document.createElement('div');
    el.id = 'toast';
    el.setAttribute('role', 'status');
    document.body.append(el);
  }
  el.textContent = message;
  el.classList.toggle('has-undo', !!undo);
  if (undo) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'เลิกทำ';
    btn.onclick = () => {
      el.classList.remove('show');
      undo();
    };
    el.append(btn);
  }
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), undo ? 5000 : 2200);
}

// แถบสีความคืบหน้า
export function progress(ratio, color, cls = '') {
  const pct = Math.max(0, Math.min(1, ratio)) * 100;
  return `<div class="progress ${cls}"><span style="width:${pct.toFixed(1)}%;${color ? `background:${color}` : ''}"></span></div>`;
}

// วงแหวนเปอร์เซ็นต์ (ratio = null แสดงขีด)
export function ring(ratio, color = 'var(--accent)', caption = '') {
  const r = 26;
  const c = 2 * Math.PI * r;
  const pct = ratio == null ? null : Math.round(Math.max(0, Math.min(1, ratio)) * 100);
  return `<svg class="ring" viewBox="0 0 64 64" role="img" aria-label="${pct ?? 0}%">
    <circle cx="32" cy="32" r="${r}" fill="none" stroke="var(--surface-2)" stroke-width="6"/>
    <circle cx="32" cy="32" r="${r}" fill="none" stroke="${color}" stroke-width="6" stroke-linecap="round"
      stroke-dasharray="${(((pct || 0) / 100) * c).toFixed(2)} ${c.toFixed(2)}" transform="rotate(-90 32 32)"/>
    <text x="32" y="${caption ? 31 : 36}" text-anchor="middle" class="ring-value">${pct == null ? '—' : `${pct}%`}</text>
    ${caption ? `<text x="32" y="43" text-anchor="middle" class="ring-caption">${esc(caption)}</text>` : ''}
  </svg>`;
}

// หัวข้อของแต่ละส่วนในหน้า
export function secTitle(title, right = '') {
  return `<div class="sec-title"><span>${esc(title)}</span>${right ? `<span class="sec-right">${right}</span>` : ''}</div>`;
}

// วงแหวนความคืบหน้าที่มีไอคอนตรงกลาง (ใช้กับการ์ดสรุปหน้าหลัก)
export function ringIcon(ratio, color, iconName) {
  const c = 2 * Math.PI * 18;
  const len = Math.max(0, Math.min(1, ratio || 0)) * c;
  return `<span class="ring-ic" style="--c:${color}">
    <svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="18" class="track"/>
      ${len > 0 ? `<circle cx="22" cy="22" r="18" class="arc" stroke-dasharray="${len.toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 22 22)"/>` : ''}</svg>
    ${icon(iconName, 16)}
  </span>`;
}

export function colorPicker(colors, selected, name = 'color') {
  // สีเดิมของรายการอาจไม่อยู่ในชุดสี ต้องใส่ไว้ด้วย ไม่งั้นกดบันทึกแล้วสีหาย
  const list = selected && !colors.includes(selected) ? [selected, ...colors] : colors;
  return `<div class="color-pick">${list
    .map(
      (c) =>
        `<label style="--c:${c}"><input type="radio" name="${name}" value="${c}" ${c === selected ? 'checked' : ''}><span></span></label>`
    )
    .join('')}</div>`;
}

export function emptyState(text) {
  return `<div class="empty">${esc(text)}</div>`;
}

// โหลดไลบรารีจาก CDN ครั้งเดียวเมื่อจำเป็น (QR, อ่านสลิป)
const scripts = new Map();
export function loadScript(src) {
  if (!scripts.has(src)) {
    scripts.set(
      src,
      new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = src;
        s.onload = resolve;
        s.onerror = () => {
          scripts.delete(src);
          reject(new Error(`โหลด ${src} ไม่สำเร็จ`));
        };
        document.head.append(s);
      })
    );
  }
  return scripts.get(src);
}

// ปัดซ้าย/ขวาบนแถว (มือถือ): item ต้องมี .swipe-bg และแถวด้านในที่จะเลื่อน (rowSel)
// ปัดเกิน 80px แล้วปล่อย = เรียก onRight / onLeft และกันไม่ให้นับเป็นการแตะ
export function startSwipe(e, item, { rowSel = '.row', onRight, onLeft }) {
  const row = item.querySelector(rowSel);
  const x0 = e.clientX;
  const y0 = e.clientY;
  let dx = 0;
  let active = false;
  const move = (ev) => {
    const mx = ev.clientX - x0;
    const my = ev.clientY - y0;
    if (!active) {
      if (Math.abs(my) > 10 && Math.abs(my) > Math.abs(mx)) return cleanup();
      if (Math.abs(mx) < 12) return;
      active = true;
      item.classList.add('swiping');
    }
    dx = mx;
    row.style.transform = `translateX(${dx}px)`;
    item.dataset.dir = dx > 0 ? 'right' : 'left';
    item.classList.toggle('armed', Math.abs(dx) > 80);
  };
  const up = () => {
    cleanup();
    if (!active) return;
    const swallow = (ev) => {
      ev.stopPropagation();
      ev.preventDefault();
    };
    addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => removeEventListener('click', swallow, { capture: true }), 400);
    row.style.transition = 'transform .18s';
    row.style.transform = '';
    setTimeout(() => {
      row.style.transition = '';
      item.classList.remove('swiping', 'armed');
    }, 200);
    if (dx > 80) onRight?.(item);
    else if (dx < -80) onLeft?.(item);
  };
  const cleanup = () => {
    removeEventListener('pointermove', move);
    removeEventListener('pointerup', up);
    removeEventListener('pointercancel', up);
  };
  addEventListener('pointermove', move);
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
}

// แชร์ข้อความ (และรูป) ผ่านเมนูแชร์ของเครื่อง เช่น ส่งเข้า LINE ถ้าแชร์ไม่ได้ให้คัดลอกข้อความแทน
export async function shareOrCopy({ text, file }) {
  try {
    if (file && navigator.canShare?.({ files: [file] })) return await navigator.share({ text, files: [file] });
    if (navigator.share) return await navigator.share({ text });
  } catch (e) {
    if (e.name === 'AbortError') return;
  }
  await navigator.clipboard?.writeText(text);
  toast('คัดลอกข้อความแล้ว วางใน LINE ได้เลย');
}
