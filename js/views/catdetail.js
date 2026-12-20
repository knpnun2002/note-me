// แตะหมวดในภาพรวม: ดูว่าหมวดนั้นจ่ายไปกับอะไรบ้าง จัดกลุ่มตามร้านหรือชื่อ

import * as store from '../store.js';
import * as L from '../logic.js';
import * as F from '../finance.js';
import { esc, money, fmtMonth, fmtDate, monthOf, addMonths, today } from '../utils.js';
import { icon, openSheet, emptyState } from '../ui.js';
import { catOf } from './common.js';

const round2 = (n) => Math.round(n * 100) / 100;

// ส่วนของแต่ละรายการที่อยู่ในหมวดนี้ (บิลที่แยกของ นับเฉพาะชิ้นในหมวด)
function entries(catId, mk) {
  const out = [];
  for (const t of L.monthTransactions(mk)) {
    if (!L.isSpendingTx(t) || t.type !== 'expense') continue;
    const parts = L.txParts(t).filter((p) => L.catKey(p.categoryId) === catId);
    if (parts.length) out.push({ t, parts, amount: round2(parts.reduce((s, p) => s + p.amount, 0)) });
  }
  return out;
}
const totalOf = (list) => round2(list.reduce((s, e) => s + e.amount, 0));

function view(catId, mk, open) {
  const c = catOf(catId);
  const list = entries(catId, mk);
  const total = totalOf(list);
  const prev = totalOf(entries(catId, addMonths(mk, -1)));
  const diff = round2(total - prev);

  const groups = new Map();
  for (const e of list) {
    const label = e.t.payee || e.t.note || '';
    const key = F.payeeKey(label);
    if (!groups.has(key)) groups.set(key, { key, label: label || 'ไม่ได้ใส่ชื่อ', list: [] });
    groups.get(key).list.push(e);
  }
  const sorted = [...groups.values()].sort((a, b) => totalOf(b.list) - totalOf(a.list));

  return `
    <div class="nav-row">
      <button type="button" class="icon-btn" data-m="-1" aria-label="เดือนก่อน">${icon('left')}</button>
      <span>${fmtMonth(mk)}</span>
      <button type="button" class="icon-btn" data-m="1" aria-label="เดือนถัดไป" ${mk >= monthOf(today()) ? 'disabled' : ''}>${icon('right')}</button>
    </div>
    <div class="card pad cat-total" style="background:linear-gradient(160deg, color-mix(in srgb, ${c.color} 20%, #fff), #fff 75%)">
      <span class="muted small">จ่ายหมวดนี้</span>
      <b>${money(total)}</b>
      <span class="muted small">${
        !prev ? 'เดือนก่อนไม่มีรายจ่ายหมวดนี้' : `เดือนก่อน ${money(prev)} · ${diff > 0 ? `มากกว่า ${money(diff)}` : diff < 0 ? `น้อยกว่า ${money(-diff)}` : 'เท่ากัน'}`
      }</span>
    </div>
    <div class="card">
      ${
        sorted.length
          ? sorted
              .map(
                (g) => `<details class="group" data-key="${esc(g.key)}" ${open.has(g.key) ? 'open' : ''}>
                  <summary><span>${esc(g.label)}<small>${g.list.length} ครั้ง · แตะดูรายการ</small></span><b>${money(totalOf(g.list))}</b></summary>
                  <div class="group-entries">${g.list
                    .map((e) => {
                      const names = e.parts.map((p) => p.name || (p.rest ? 'ส่วนที่เหลือของบิล' : '')).filter(Boolean).join(', ');
                      return `<button type="button" class="group-entry" data-tx="${e.t.id}">
                        <span>${fmtDate(e.t.date)}${names ? ` · ${esc(names)}` : ''}</span><span>${money(e.amount)}</span>
                      </button>`;
                    })
                    .join('')}</div>
                </details>`
              )
              .join('')
          : emptyState('เดือนนี้ไม่มีรายจ่ายในหมวดนี้')
      }
    </div>`;
}

export function openCategory(catId, startMonth, { onTx }) {
  let mk = startMonth;
  let unsubscribe;
  const open = new Set();
  openSheet({
    title: catOf(catId).name,
    body: '<div class="form" data-body></div>',
    onMount(sheet) {
      const box = sheet.querySelector('[data-body]');
      const draw = () => (box.innerHTML = view(catId, mk, open));
      draw();
      unsubscribe = store.subscribe(draw);
      box.addEventListener(
        'toggle',
        (e) => {
          const key = e.target.dataset?.key;
          if (key == null) return;
          if (e.target.open) open.add(key);
          else open.delete(key);
        },
        true
      );
      box.onclick = (e) => {
        const m = e.target.closest('[data-m]');
        if (m) {
          mk = addMonths(mk, Number(m.dataset.m));
          open.clear();
          return draw();
        }
        const tx = e.target.closest('[data-tx]');
        if (tx) onTx(tx.dataset.tx);
      };
    },
    onClose: () => unsubscribe?.(),
  });
}
