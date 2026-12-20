// หมวดรายรับรายจ่าย: ชิปในฟอร์ม, เพิ่มด่วน, และหน้าจัดการ (เพิ่ม แก้ชื่อ ลบ)

import * as store from '../store.js';
import * as L from '../logic.js';
import { esc, COLORS } from '../utils.js';
import { icon, openSheet, confirmBox, toast, colorPicker, emptyState } from '../ui.js';

const typeName = (type) => (type === 'income' ? 'รายรับ' : 'รายจ่าย');

export function categoryChips(type, selected) {
  return (
    L.categories(type)
      .map(
        (c) =>
          `<label class="chip cat-chip"><input type="radio" name="categoryId" value="${c.id}" ${c.id === selected ? 'checked' : ''}><span><i class="dot" style="background:${c.color}"></i>${esc(c.name)}</span></label>`
      )
      .join('') + `<button type="button" class="cat-add" data-cat-add="${type}">+ เพิ่มหมวด</button>`
  );
}

// สร้างหมวดใหม่ (ถ้ามีชื่อซ้ำในประเภทเดียวกันอยู่แล้ว ใช้อันเดิม)
export function addCategory(type, name) {
  const existing = L.categories(type).find((c) => c.name.trim().toLowerCase() === name.toLowerCase());
  if (existing) return existing;
  const n = L.categories().length;
  return store.put('categories', { name, type, color: COLORS[n % COLORS.length], budget: 0, order: n });
}

// ชิป "+ เพิ่มหมวด" ในฟอร์ม: แตะแล้วพิมพ์ชื่อ กด Enter ได้หมวดใหม่ที่เลือกไว้ทันที
export function bindCategoryAdd(sheet) {
  sheet.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cat-add]');
    if (!btn) return;
    const type = btn.dataset.catAdd;
    const box = btn.closest('[data-cats]');
    const input = document.createElement('input');
    input.className = 'cat-add-input';
    input.maxLength = 40;
    input.placeholder = 'ชื่อหมวดใหม่';
    input.setAttribute('aria-label', 'ชื่อหมวดใหม่');
    btn.replaceWith(input);
    input.focus();
    let done = false;
    const finish = (save) => {
      if (done) return;
      done = true;
      const name = input.value.trim();
      if (save && name) {
        const c = addCategory(type, name);
        box.innerHTML = categoryChips(type, c.id);
        box.querySelector(`[name=categoryId][value="${c.id}"]`)?.dispatchEvent(new Event('change', { bubbles: true }));
        toast(`เพิ่มหมวด "${c.name}" แล้ว`);
      } else {
        const checked = box.querySelector('[name=categoryId]:checked')?.value;
        box.innerHTML = categoryChips(type, checked);
      }
    };
    input.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        finish(true);
      } else if (ev.key === 'Escape') {
        ev.stopPropagation();
        finish(false);
      }
    });
    input.addEventListener('blur', () => finish(true));
  });
}

// ---------- ลบ / ย้าย ----------

function usage(id) {
  return {
    txs: store.all('transactions').filter((t) => t.categoryId === id || t.items?.some((i) => i.categoryId === id)).length,
    bills: store.all('recurring').filter((r) => r.categoryId === id).length,
    splits: store.all('splits').filter((s) => s.categoryId === id).length,
  };
}

// ย้ายทุกอย่างที่ใช้หมวด from ไปหมวด to แล้วลบหมวด from
function moveAndRemove(from, to) {
  store.batch(() => {
    for (const t of store.all('transactions')) {
      const main = t.categoryId === from;
      if (!main && !t.items?.some((i) => i.categoryId === from)) continue;
      store.put('transactions', {
        ...t,
        categoryId: main ? to : t.categoryId,
        ...(t.items && { items: t.items.map((i) => (i.categoryId === from ? { ...i, categoryId: to } : i)) }),
      });
    }
    for (const col of ['recurring', 'splits', 'payees']) {
      for (const r of store.all(col)) if (r.categoryId === from) store.patch(col, r.id, { categoryId: to });
    }
    store.remove('categories', from);
  });
}

// after(to): to = หมวดปลายทาง หรือ '' ถ้าไม่ได้ย้าย
export async function deleteCategory(c, after) {
  const u = usage(c.id);
  if (!u.txs && !u.bills && !u.splits) {
    if (!(await confirmBox(`ลบหมวด "${c.name}"? ยังไม่มีรายการใช้หมวดนี้`, { ok: 'ลบ', danger: true }))) return;
    store.remove('categories', c.id);
    return after?.('');
  }
  const others = L.categories(c.type).filter((x) => x.id !== c.id);
  const def = others.find((x) => x.name === 'อื่นๆ') || others.at(-1);
  const used = [u.txs && `รายการ ${u.txs}`, u.bills && `บิลประจำ ${u.bills}`, u.splits && `รายการหาร ${u.splits}`].filter(Boolean).join(' · ');
  openSheet({
    title: `ลบหมวด "${c.name}"`,
    body: `<form class="form" novalidate>
      <p class="small">มีของใช้หมวดนี้อยู่: ${used}</p>
      <label class="field"><span>ย้ายไปหมวด</span><select name="to">
        ${others.map((x) => `<option value="${x.id}" ${x.id === def?.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}
        <option value="">ไม่ย้าย (แสดงเป็น "ไม่มีหมวด")</option>
      </select></label>
      <div class="sheet-actions">
        <button type="button" class="btn" data-close>ยกเลิก</button>
        <button class="btn btn-danger grow">ลบหมวด</button>
      </div>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      form.onsubmit = (e) => {
        e.preventDefault();
        const to = form.elements.to.value;
        if (to) moveAndRemove(c.id, to);
        else store.remove('categories', c.id);
        close();
        toast(`ลบหมวด "${c.name}" แล้ว`);
        after?.(to);
      };
    },
  });
}

// แก้หรือเพิ่มหมวด (c ไม่มี id = หมวดใหม่ของประเภท c.type)
export function editCategory(c, after, onDeleted) {
  const isNew = !c.id;
  const color = c.color || COLORS[L.categories().length % COLORS.length];
  openSheet({
    title: isNew ? `เพิ่มหมวด${typeName(c.type)}` : 'แก้ไขหมวด',
    body: `<form class="form" novalidate>
      <label class="field"><span>ชื่อหมวด</span><input name="name" value="${esc(c.name || '')}" maxlength="40" autofocus></label>
      <div class="field"><span>สี</span>${colorPicker(COLORS, color)}</div>
      <div class="sheet-actions">
        ${isNew ? '' : `<button type="button" class="btn btn-danger-ghost" data-delete>${icon('trash', 18)} ลบ</button>`}
        <button class="btn btn-primary grow">บันทึก</button>
      </div>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      form.onsubmit = (e) => {
        e.preventDefault();
        const name = form.elements.name.value.trim();
        if (!name) return form.elements.name.focus();
        if (L.categories(c.type).some((x) => x.id !== c.id && x.name.trim().toLowerCase() === name.toLowerCase())) return toast('มีหมวดชื่อนี้อยู่แล้ว');
        store.put('categories', {
          budget: 0,
          ...c,
          name,
          color: form.elements.color.value || color,
          order: c.order ?? L.categories().length,
        });
        close();
        after?.();
      };
      sheet.querySelector('[data-delete]')?.addEventListener('click', () =>
        deleteCategory(c, (to) => {
          close();
          onDeleted?.(to);
          after?.();
        })
      );
    },
  });
}

// หน้าจัดการหมวดของประเภทเดียว เปิดซ้อนบนฟอร์มบันทึก
// onDone(moved) ถูกเรียกตอนปิด โดย moved = Map หมวดที่ถูกลบ -> หมวดปลายทาง
export function manageCategories(type, onDone) {
  const moved = new Map();
  openSheet({
    title: `จัดการหมวด${typeName(type)}`,
    body: `<div class="form">
      <div class="card" data-list></div>
      <button type="button" class="btn" data-new>${icon('plus', 18)} เพิ่มหมวด</button>
    </div>`,
    onMount(sheet) {
      const list = sheet.querySelector('[data-list]');
      const draw = () => {
        list.innerHTML =
          L.categories(type)
            .map(
              (c) => `<div class="cat-row" data-id="${c.id}">
                <i class="dot" style="background:${c.color}"></i><span>${esc(c.name)}</span>
                <button type="button" class="icon-btn sm" data-edit aria-label="แก้หมวด ${esc(c.name)}">${icon('edit', 18)}</button>
                <button type="button" class="icon-btn sm danger" data-del aria-label="ลบหมวด ${esc(c.name)}">${icon('trash', 18)}</button>
              </div>`
            )
            .join('') || emptyState('ยังไม่มีหมวด');
      };
      draw();
      sheet.querySelector('[data-new]').onclick = () => editCategory({ type }, draw);
      list.onclick = (e) => {
        const row = e.target.closest('[data-id]');
        const c = row && store.get('categories', row.dataset.id);
        if (!c) return;
        if (e.target.closest('[data-del]')) {
          deleteCategory(c, (to) => {
            moved.set(c.id, to);
            draw();
          });
        } else if (e.target.closest('[data-edit]')) editCategory(c, draw, (to) => moved.set(c.id, to));
      };
    },
    onClose: () => onDone?.(moved),
  });
}
