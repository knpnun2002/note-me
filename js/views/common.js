// ของที่หลายหน้าในส่วนการเงินใช้ร่วมกัน

import * as store from '../store.js';
import * as F from '../finance.js';
import { esc } from '../utils.js';

export const catOf = (id) => (id && store.get('categories', id)) || { name: 'ไม่มีหมวด', color: '#9ca3af' };

export function walletSelect(name, selected, { allowNone = false, noneLabel = 'ไม่บันทึกในกระเป๋า', cash = false } = {}) {
  // cash: เฉพาะกระเป๋าเงินจริง ไม่รวมบัตรเครดิต
  const list = cash ? F.cashWallets() : F.wallets();
  // กระเป๋าที่เก็บไปแล้วแต่รายการเดิมยังใช้อยู่ ต้องมีให้เลือก ไม่งั้นกดบันทึกแล้วกระเป๋าเปลี่ยนเอง
  const chosen = F.wallet(selected);
  if (chosen && !list.some((w) => w.id === chosen.id)) list.push(chosen);
  return `<select name="${name}">
    ${allowNone ? `<option value="">${esc(noneLabel)}</option>` : ''}
    ${list.map((w) => `<option value="${w.id}" ${w.id === selected ? 'selected' : ''}>${esc(w.name)}</option>`).join('')}
  </select>`;
}

// บันทึกรายการเงิน พร้อมจำผู้รับและกระเป๋าที่ใช้ล่าสุด
export function saveTx(fields, { confirm = true } = {}) {
  const tx = { ...fields, createdAt: fields.createdAt || Date.now() };
  if (confirm) delete tx.status;
  if (tx.type !== 'transfer') delete tx.toWalletId;
  const saved = store.put('transactions', tx);
  F.rememberPayee(saved);
  if (saved.walletId && saved.walletId !== store.settings().lastWalletId) store.setSettings({ lastWalletId: saved.walletId }, { silent: true });
  return saved;
}
