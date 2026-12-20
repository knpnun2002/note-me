// แยกของในบิลเดียว: แต่ละชิ้นมีชื่อ ราคา หมวด ยอดที่หักจากกระเป๋ายังเป็นยอดบิลยอดเดียว

import * as L from '../logic.js';
import * as F from '../finance.js';
import { esc, uid, money, parseAmount } from '../utils.js';
import { icon } from '../ui.js';
import { catOf } from './common.js';

// host = กล่องว่างในฟอร์ม, getTotal() = ยอดบิลที่พิมพ์ไว้, getMain() = หมวดหลักที่เลือกไว้
export function billItems(host, { items, getTotal, getMain, onChange }) {
  // touched = ผู้ใช้เลือกหมวดของชิ้นนั้นเองแล้ว ไม่เดาทับ
  let rows = (items || []).map((i) => ({ id: i.id || uid(), name: i.name || '', price: String(i.amount ?? ''), categoryId: i.categoryId, touched: true }));

  const autoCategory = (row) => F.itemCategory(row.name) || getMain() || L.categories('expense').at(-1)?.id || '';
  const priceOf = (row) => {
    const v = parseAmount(row.price);
    return v > 0 ? Math.round(v * 100) / 100 : 0;
  };
  const read = () => rows.filter((r) => priceOf(r) > 0).map((r) => ({ id: r.id, name: r.name.trim(), amount: priceOf(r), categoryId: r.categoryId }));
  const sum = () => Math.round(read().reduce((s, i) => s + i.amount, 0) * 100) / 100;

  const options = (selected) =>
    L.categories('expense')
      .map((c) => `<option value="${c.id}" ${c.id === selected ? 'selected' : ''}>${esc(c.name)}</option>`)
      .join('') + (L.categories('expense').some((c) => c.id === selected) ? '' : `<option value="${esc(selected || '')}" selected>ไม่มีหมวด</option>`);

  const rowHtml = (r) => `<div class="item-row" data-item="${r.id}">
    <input data-name placeholder="ชื่อของ เช่น ข้าวกล่อง" maxlength="60" aria-label="ชื่อของ" autocomplete="off" value="${esc(r.name)}">
    <input data-amount inputmode="decimal" placeholder="ราคา" aria-label="ราคา" autocomplete="off" value="${esc(r.price)}">
    <button type="button" class="icon-btn sm" data-item-del aria-label="เอาของชิ้นนี้ออก">${icon('x', 16)}</button>
    <select data-cat aria-label="หมวดของชิ้นนี้">${options(r.categoryId)}</select>
  </div>`;

  function status() {
    const el = host.querySelector('[data-status]');
    if (!el) return;
    const list = read();
    el.hidden = !list.length;
    el.className = 'items-status';
    if (!list.length) return;
    const total = getTotal();
    const s = sum();
    if (!(total > 0)) el.textContent = `รวมของ ${money(s)} · ใช้เป็นยอดบิลได้เลย`;
    else if (s < total) el.textContent = `เหลืออีก ${money(total - s)} จะนับเป็น "${catOf(getMain()).name}"`;
    else if (s > total) {
      el.textContent = `ของรวมเกินยอดบิล ${money(s - total)} · คิดเป็นส่วนลด เฉลี่ยให้ทุกชิ้นตามราคา`;
      el.classList.add('over');
    } else {
      const byName = new Map();
      for (const p of L.txParts({ type: 'expense', amount: total, items: list, categoryId: getMain() })) {
        const name = catOf(p.categoryId).name;
        byName.set(name, (byName.get(name) || 0) + p.amount);
      }
      el.textContent = `ครบยอดแล้ว · ${[...byName].map(([n, v]) => `${n} ${money(v)}`).join(' · ')}`;
      el.classList.add('ok');
    }
  }

  function changed() {
    status();
    onChange?.(rows.length, sum());
  }

  function draw() {
    host.innerHTML = rows.length
      ? `<div class="items">
          <div class="items-head"><span>ของในบิลนี้</span></div>
          ${rows.map(rowHtml).join('')}
          <button type="button" class="cat-add" data-item-add>+ เพิ่มของ</button>
          <p class="items-status" data-status></p>
        </div>`
      : `<button type="button" class="btn" data-item-add>${icon('receipt', 18)} แยกของในบิล</button>`;
    changed();
  }

  function add() {
    const row = { id: uid(), name: '', price: '', categoryId: '', touched: false };
    row.categoryId = autoCategory(row);
    rows.push(row);
    draw();
    host.querySelector(`[data-item="${row.id}"] [data-name]`)?.focus();
  }

  const rowOf = (el) => rows.find((r) => r.id === el.closest('[data-item]')?.dataset.item);

  host.addEventListener('click', (e) => {
    if (e.target.closest('[data-item-add]')) return add();
    if (e.target.closest('[data-item-del]')) {
      const row = rowOf(e.target);
      rows = rows.filter((r) => r !== row);
      draw();
    }
  });
  host.addEventListener('input', (e) => {
    const row = rowOf(e.target);
    if (!row) return;
    if (e.target.matches('[data-name]')) {
      row.name = e.target.value;
      if (!row.touched) {
        row.categoryId = autoCategory(row);
        e.target.closest('[data-item]').querySelector('[data-cat]').value = row.categoryId;
      }
    } else if (e.target.matches('[data-amount]')) row.price = e.target.value;
    changed();
  });
  host.addEventListener('change', (e) => {
    const row = rowOf(e.target);
    if (!row || !e.target.matches('[data-cat]')) return;
    row.categoryId = e.target.value;
    row.touched = true;
    changed();
  });
  // Enter ในช่องชื่อ = ไปช่องราคา, Enter ในช่องราคา = เพิ่มชิ้นต่อไป (ไม่ให้ฟอร์มถูกบันทึกก่อน)
  host.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !e.target.matches('input')) return;
    e.preventDefault();
    if (e.target.matches('[data-name]')) e.target.closest('[data-item]').querySelector('[data-amount]').focus();
    else add();
  });

  draw();

  return {
    read,
    sum,
    count: () => rows.length,
    // มีชื่อแต่ยังไม่ใส่ราคา: บันทึกไปจะหาย จึงต้องเตือนก่อน
    incomplete: () => rows.find((r) => r.name.trim() && !priceOf(r)),
    status,
    // หมวดหลัก รายการหมวด หรือยอดบิลเปลี่ยน
    refresh(moved) {
      for (const r of rows) {
        if (moved?.get(r.categoryId)) r.categoryId = moved.get(r.categoryId);
        if (!r.touched) r.categoryId = autoCategory(r);
      }
      draw();
    },
  };
}
