// พิมพ์หลายรายการทีเดียว แล้วตรวจเป็นการ์ดก่อนบันทึก

import * as store from '../store.js';
import * as L from '../logic.js';
import * as F from '../finance.js';
import { esc, today, money, parseAmount } from '../utils.js';
import { icon, openSheet, toast } from '../ui.js';
import { saveTx, walletSelect } from './common.js';
import { splitIncome } from './alloc.js';

// เติมค่าที่ไม่ได้พิมพ์: กระเป๋าที่ใช้ล่าสุด (รายรับใช้เฉพาะกระเป๋าเงินจริง) และวันนี้
export function fillDefaults(p) {
  return {
    type: p.type,
    amount: p.amount,
    payee: p.type === 'transfer' ? '' : p.payee,
    categoryId: p.categoryId,
    walletId: p.walletId || F.defaultWalletId({ cash: p.type !== 'expense' }),
    toWalletId: p.toWalletId,
    date: p.date || today(),
  };
}

export function totalsText(items) {
  const add = (type) => items.filter((i) => i.type === type).reduce((n, i) => n + (i.amount || 0), 0);
  return [
    `${items.length} รายการ`,
    add('expense') && `จ่าย ${money(add('expense'))}`,
    add('income') && `รับ ${money(add('income'))}`,
    add('transfer') && `โอน ${money(add('transfer'))}`,
  ].filter(Boolean).join(' · ');
}

// ช่องพิมพ์ใหญ่ ขึ้นบรรทัดใหม่ได้ (บนมือถือปุ่ม Enter ในช่องเล็กคือบันทึก)
export function openMultiEntry(text = '') {
  openSheet({
    title: 'พิมพ์หลายรายการ',
    body: `<form class="form" novalidate>
      <textarea name="text" rows="6" class="note-input" autofocus aria-label="รายการ"
        placeholder="${esc('กาแฟ 65\nข้าว 50 make\nเมื่อวาน แท็กซี่ 120')}">${esc(text)}</textarea>
      <p class="hint">บรรทัดละรายการ หรือคั่นด้วยจุลภาค ไม่พิมพ์กระเป๋าหรือวันที่ = ใช้กระเป๋าล่าสุดและวันนี้</p>
      <div class="sheet-actions"><button class="btn btn-primary grow">ตรวจรายการ</button></div>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      form.onsubmit = (e) => {
        e.preventDefault();
        const list = F.parseMoneyList(form.elements.text.value);
        if (!list.length) return form.elements.text.focus();
        close();
        reviewEntries(list);
      };
    },
  });
}

function categorySelect(item) {
  const group = (type, label) =>
    `<optgroup label="${label}">${L.categories(type)
      .map((c) => `<option value="${type}:${c.id}" ${item.type === type && item.categoryId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`)
      .join('')}</optgroup>`;
  return `<select name="category" aria-label="หมวด">${group('expense', 'รายจ่าย')}${group('income', 'รายรับ')}</select>`;
}

function card(item, n) {
  const transfer = item.type === 'transfer';
  return `<div class="entry-card ${item.type}" data-n="${n}">
    ${transfer ? '<b class="entry-transfer">โอนระหว่างกระเป๋า</b>' : `<input name="payee" value="${esc(item.payee)}" placeholder="ชื่อรายการ" maxlength="60" aria-label="ชื่อรายการ">`}
    <input name="amount" inputmode="decimal" value="${item.amount ?? ''}" placeholder="ยอด" aria-label="จำนวนเงิน" class="${item.amount > 0 ? '' : 'bad'}">
    <button type="button" class="icon-btn" data-drop aria-label="ลบรายการนี้">${icon('x', 18)}</button>
    <div class="entry-more">
      ${transfer ? '' : categorySelect(item)}
      ${walletSelect('walletId', item.walletId)}
      ${transfer ? walletSelect('toWalletId', item.toWalletId) : ''}
      <input name="date" type="date" value="${item.date}" aria-label="วันที่">
    </div>
  </div>`;
}

export function reviewEntries(parsed) {
  const items = parsed.map(fillDefaults);
  openSheet({
    title: 'ตรวจก่อนบันทึก',
    unsaved: true,
    body: `<form class="form" novalidate>
      <p class="muted small entry-total" data-total></p>
      <div class="entry-list" data-list></div>
      <div class="sheet-actions"><button class="btn btn-primary grow">บันทึกทั้งหมด</button></div>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      const list = sheet.querySelector('[data-list]');
      const total = () => (sheet.querySelector('[data-total]').textContent = totalsText(items));
      const draw = () => {
        list.innerHTML = items.map(card).join('');
        total();
      };
      draw();

      const edit = (e) => {
        const box = e.target.closest('[data-n]');
        if (!box) return;
        const item = items[box.dataset.n];
        const { name, value } = e.target;
        if (name === 'amount') {
          const v = parseAmount(value);
          item.amount = v > 0 ? v : null;
          e.target.classList.toggle('bad', !item.amount);
        } else if (name === 'category') {
          [item.type, item.categoryId] = value.split(':');
          box.className = `entry-card ${item.type}`;
        } else if (name === 'date') item.date = value || today();
        else if (name) item[name] = value;
        total();
      };
      list.addEventListener('input', edit);
      list.addEventListener('change', edit);
      list.onclick = (e) => {
        const drop = e.target.closest('[data-drop]');
        if (!drop) return;
        items.splice(Number(drop.closest('[data-n]').dataset.n), 1);
        if (!items.length) return close();
        draw();
      };

      form.onsubmit = (e) => {
        e.preventDefault();
        const bad = items.findIndex((i) => !(i.amount > 0));
        if (bad >= 0) {
          toast('ใส่ยอดให้ครบก่อน หรือกดกากบาทลบรายการนั้น');
          return list.querySelector(`[data-n="${bad}"] [name=amount]`).focus();
        }
        if (items.some((i) => i.type === 'transfer' && i.walletId === i.toWalletId)) return toast('รายการโอนต้องเลือกกระเป๋าปลายทางที่ต่างกัน');
        const now = Date.now();
        let saved = [];
        store.batch(() => {
          saved = items.map((i, n) => saveTx({ ...i, payee: (i.payee || '').trim(), createdAt: now + n }));
        });
        close();
        toast(`บันทึกแล้ว ${totalsText(items)}`);
        // มีรายรับก้อนเดียวถามแบ่งเลย ถ้าหลายก้อนจะขึ้นเตือนในหน้าภาพรวมแทน
        const incomes = saved.filter(F.canSplit);
        if (incomes.length === 1) splitIncome(incomes[0]);
      };
    },
  });
}
