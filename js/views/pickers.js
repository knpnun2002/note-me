// หน้าต่างเลือกของที่จะเชื่อมกัน: การ์ดโปรแกรม / แผนก สินค้า และคำที่เคยใช้ (กลุ่ม ชุด)
// พิมพ์ชื่อที่ยังไม่มีแล้วสร้างใหม่ได้จากตรงนี้เลย

import * as W from '../work.js';
import { esc } from '../utils.js';
import { icon, openSheet } from '../ui.js';
import { photo, fillPhotos } from './photos.js';

const finder = (placeholder, value = '') =>
  `<label class="search-box">${icon('search', 18)}<input type="search" data-find placeholder="${placeholder}" value="${esc(value)}" maxlength="60" autocomplete="off" enterkeyhint="done" aria-label="${placeholder}" autofocus></label>`;

const has = (text, words) => words.every((w) => text.toLowerCase().includes(w));
const split = (s) => s.toLowerCase().split(/\s+/).filter(Boolean);

// เลือกการ์ดโปรแกรม skip: id ที่ไม่ให้เลือก  only: เฉพาะชนิดนี้ (การ์ดใหม่ก็เป็นชนิดนี้)  none: ข้อความปุ่มเอาออก (ส่งค่าว่างกลับไป)
// pool: เลือกจากการ์ดชุดนี้เท่านั้น สร้างใหม่ไม่ได้  later: { title, ids } ตัวที่แยกไปอยู่ท้ายรายการใต้หัวข้อนี้
export function pickCard({ title, skip = [], only = '', pool = null, later = null, none = '', onPick }) {
  const all = pool || W.programs().filter((o) => !skip.includes(o.id) && (!only || W.kindOf(o) === only || W.usedBy(o.id).length));
  openSheet({
    title,
    guard: false,
    body: `<div class="pick">${finder(pool ? 'ค้นหา' : only === 'person' ? 'ค้นหา หรือพิมพ์ชื่อแผนกใหม่' : 'ค้นหา หรือพิมพ์ชื่อใหม่')}
      <div data-new></div><div class="list card" data-list></div><div data-later></div>
      ${none ? `<button type="button" class="btn emo-remove" data-none>${esc(none)}</button>` : ''}</div>`,
    onMount(sheet, close) {
      const find = sheet.querySelector('[data-find]');
      const fresh = sheet.querySelector('[data-new]');
      const list = sheet.querySelector('[data-list]');
      let kind = '';
      let found = all;
      const pick = (id) => {
        close();
        onPick(id);
      };
      const make = () => pick(W.addStub(find.value, only || kind || W.guessKind(find.value), { silent: true }).id);
      const draw = () => {
        const name = find.value.trim();
        const twin = W.findProgram(name);
        const sel = kind || W.guessKind(name);
        const row = (o) => `<button type="button" class="row" data-id="${o.id}"><span class="emoji-tile">${esc(W.nodeIcon(o))}</span><span class="row-text"><span class="row-title">${esc(o.name)}</span><span class="row-sub">${esc(o.does || W.KINDS[W.kindOf(o)].name)}</span></span></button>`;
        const match = all.filter((o) => has(o.name, split(name)));
        const last = match.filter((o) => later?.ids.has(o.id));
        const first = match.filter((o) => !last.includes(o));
        found = [...first, ...last];
        list.hidden = !first.length;
        list.innerHTML = first.map(row).join('');
        sheet.querySelector('[data-later]').innerHTML = last.length ? `<h3 class="section-label">${esc(later.title)} <span class="muted">${last.length}</span></h3><div class="list card">${last.map(row).join('')}</div>` : '';
        if (pool) fresh.innerHTML = found.length ? '' : '<p class="hint top">ไม่พบชื่อนี้</p>';
        else if (!name) fresh.innerHTML = all.length ? '' : '<p class="hint top">ยังไม่มีการ์ดให้เลือก พิมพ์ชื่อด้านบนเพื่อสร้างใหม่</p>';
        else if (twin) fresh.innerHTML = skip.includes(twin.id) ? `<p class="hint top">"${esc(twin.name)}" เลือกไม่ได้ เพราะเป็นการ์ดใบนี้เองหรืออยู่ในรายการแล้ว</p>` : '';
        else
          fresh.innerHTML = `<div class="pick-new"><button type="button" class="row" data-make><span class="emoji-tile">${icon('plus', 20)}</span><span class="row-text"><span class="row-title">สร้าง "${esc(name)}"</span><span class="row-sub">ได้การ์ดเปล่าไว้ก่อน ค่อยไปเติมทีหลัง</span></span></button>
            ${only ? '' : `<div class="pick-kinds">${Object.entries(W.KINDS).map(([k, v]) => `<button type="button" class="fchip ${k === sel ? 'sel' : ''}" data-kind="${k}">${v.icon} ${v.name}</button>`).join('')}</div>`}</div>`;
      };
      draw();
      find.oninput = draw;
      find.onkeydown = (e) => {
        if (e.key !== 'Enter' || e.isComposing) return;
        e.preventDefault();
        if (found.length) pick(found[0].id);
        else if (!pool && find.value.trim() && !W.findProgram(find.value)) make();
      };
      sheet.querySelector('.pick').onclick = (e) => {
        const id = e.target.closest('[data-id]')?.dataset.id;
        const k = e.target.closest('[data-kind]')?.dataset.kind;
        if (id) pick(id);
        else if (k) {
          kind = k;
          draw();
        } else if (e.target.closest('[data-make]')) make();
        else if (e.target.closest('[data-none]')) pick('');
      };
    },
  });
}

// เลือกคำที่เคยใช้ หรือพิมพ์คำใหม่ options: [{ name, sub }]
export function pickWord({ title, placeholder, options, value = '', none = '', onPick }) {
  openSheet({
    title,
    guard: false,
    body: `<div class="pick">${finder(placeholder)}<div data-new></div><div class="list card" data-list></div>
      ${none && value ? `<button type="button" class="btn emo-remove" data-none>${esc(none)}</button>` : ''}</div>`,
    onMount(sheet, close) {
      const find = sheet.querySelector('[data-find]');
      const pick = (v) => {
        close();
        onPick(v);
      };
      let found = options;
      const draw = () => {
        const name = find.value.trim();
        found = options.filter((o) => has(o.name, split(name)));
        const twin = options.some((o) => o.name.toLowerCase() === name.toLowerCase());
        sheet.querySelector('[data-new]').innerHTML = name && !twin ? `<div class="pick-new"><button type="button" class="row" data-make><span class="emoji-tile">${icon('plus', 20)}</span><span class="row-text"><span class="row-title">ใช้ "${esc(name)}"</span></span></button></div>` : '';
        const list = sheet.querySelector('[data-list]');
        list.hidden = !found.length;
        list.innerHTML = found
          .map((o, k) => `<button type="button" class="row" data-k="${k}"><span class="row-text"><span class="row-title">${esc(o.name)}</span>${o.sub ? `<span class="row-sub">${esc(o.sub)}</span>` : ''}</span>${o.name === value ? icon('check', 18) : ''}</button>`)
          .join('');
      };
      draw();
      find.oninput = draw;
      find.onkeydown = (e) => {
        if (e.key !== 'Enter' || e.isComposing) return;
        e.preventDefault();
        if (find.value.trim()) pick(options.find((o) => o.name.toLowerCase() === find.value.trim().toLowerCase())?.name || find.value.trim());
      };
      sheet.querySelector('.pick').onclick = (e) => {
        const row = e.target.closest('[data-k]');
        if (row) pick(found[Number(row.dataset.k)].name);
        else if (e.target.closest('[data-make]')) pick(find.value.trim());
        else if (e.target.closest('[data-none]')) pick('');
      };
    },
  });
}

// ติ๊กเลือกสินค้าหลายตัว onChange ได้รายการ id ทุกครั้งที่ติ๊ก  onDone ได้รายการเมื่อกดปุ่มล่าง (กดปิด = ยกเลิก)
export function pickProducts({ title, skip = [], selected = [], done = 'เสร็จ', onChange, onDone }) {
  const on = new Set(selected);
  const all = W.products().filter((o) => !skip.includes(o.id));
  // ตัวที่เลือกไว้แล้วอยู่บนสุด
  all.sort((a, b) => on.has(b.id) - on.has(a.id));
  openSheet({
    title,
    guard: false,
    body: `<div class="pick">${finder('ค้นหาชื่อหรือรหัส')}<div class="list card" data-list></div>
      <div class="sheet-actions"><button type="button" class="btn btn-primary grow" data-done>${esc(done)}</button></div></div>`,
    onMount(sheet, close) {
      sheet.querySelector('[data-done]').onclick = () => {
        close();
        onDone?.([...on]);
      };
      const find = sheet.querySelector('[data-find]');
      const list = sheet.querySelector('[data-list]');
      const draw = () => {
        const words = split(find.value);
        list.innerHTML =
          all
            .filter((o) => has(`${o.name} ${o.code || ''}`, words))
            .map((o) => `<button type="button" class="row" data-id="${o.id}" aria-pressed="${on.has(o.id)}">${photo(o)}<span class="row-text"><span class="row-title">${esc(o.name)}</span><span class="row-sub">${esc([W.setOf(o) && `อยู่${W.setOf(o).name}`, o.look, o.code].filter(Boolean).join(' · '))}</span></span><span class="tick ${on.has(o.id) ? 'on' : ''}">${icon('check', 16)}</span></button>`)
            .join('') || '<p class="empty">ไม่พบสินค้า</p>';
        fillPhotos(list);
      };
      draw();
      find.oninput = draw;
      list.onclick = (e) => {
        const row = e.target.closest('[data-id]');
        if (!row) return;
        const { id } = row.dataset;
        if (on.has(id)) on.delete(id);
        else on.add(id);
        row.setAttribute('aria-pressed', on.has(id));
        row.querySelector('.tick').classList.toggle('on', on.has(id));
        onChange?.([...on]);
      };
    },
  });
}
