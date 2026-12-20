// แบ่งรายรับอัตโนมัติ: ตั้งกฎครั้งเดียว แล้วแอปเสนอการแบ่งทุกครั้งที่มีรายรับ
// แอปแค่จดว่าแบ่งไปไหน เงินจริงผู้ใช้โอนเองในแอปธนาคาร

import * as store from '../store.js';
import * as F from '../finance.js';
import { esc, uid, today, money, parseAmount } from '../utils.js';
import { icon, openSheet, toast } from '../ui.js';
import { moveGoalMoney, removeGoalTx } from './goals.js';

const round2 = (n) => Math.round(n * 100) / 100;

// ---------- ตั้งกฎ ----------

function targetSelect(selected) {
  const opt = (value, name) => `<option value="${value}" ${value === selected ? 'selected' : ''}>${esc(name)}</option>`;
  const goals = store.all('goals').sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  return `<select name="target" aria-label="แบ่งไปที่">
    ${goals.length ? `<optgroup label="เป้าออม">${goals.map((g) => opt(`g:${g.id}`, g.name)).join('')}</optgroup>` : ''}
    <optgroup label="กระเป๋า">${F.cashWallets().map((w) => opt(`w:${w.id}`, w.name)).join('')}</optgroup>
  </select>`;
}

const ruleRow = (r) => `<div class="rule-row" data-rule="${r.id}">
  ${targetSelect(r.target)}
  <button type="button" class="icon-btn" data-drop aria-label="ลบกฎนี้">${icon('x', 18)}</button>
  <input name="value" inputmode="decimal" value="${r.value || ''}" placeholder="0" aria-label="จำนวน">
  <select name="mode" aria-label="หน่วย"><option value="pct" ${r.mode === 'pct' ? 'selected' : ''}>% ของรายรับ</option><option value="fixed" ${r.mode === 'fixed' ? 'selected' : ''}>บาท</option></select>
</div>`;

export function editSplitRules() {
  const firstGoal = store.all('goals')[0];
  const fresh = () => ({ id: uid(), target: firstGoal ? `g:${firstGoal.id}` : `w:${F.cashWallets().at(-1)?.id}`, mode: 'pct', value: 0 });
  const saved = F.splitRules();
  openSheet({
    title: 'แบ่งรายรับอัตโนมัติ',
    body: `<form class="form" novalidate>
      <p class="muted small">ทุกครั้งที่บันทึกรายรับ แอปจะเสนอให้แบ่งตามนี้ แก้ตัวเลขหรือข้ามได้ ส่วนที่เหลืออยู่กระเป๋าที่รับเงิน</p>
      <div class="rule-list" data-list>${(saved.length ? saved : [fresh()]).map(ruleRow).join('')}</div>
      <button type="button" class="btn" data-add>${icon('plus', 18)} เพิ่มกฎ</button>
      <p class="items-status" data-example></p>
      <p class="hint">แอปแค่จดว่าแบ่งไปไหน เงินจริงต้องโอนเองในแอปธนาคาร</p>
      <div class="sheet-actions"><button class="btn btn-primary grow">บันทึกกฎ</button></div>
    </form>`,
    onMount(sheet, close) {
      const list = sheet.querySelector('[data-list]');
      const example = sheet.querySelector('[data-example]');
      const read = () =>
        [...list.querySelectorAll('[data-rule]')].map((row) => {
          const get = (name) => row.querySelector(`[name=${name}]`).value;
          return { id: row.dataset.rule, target: get('target'), mode: get('mode'), value: Math.max(0, parseAmount(get('value')) || 0) };
        });
      const overPct = (rules) => rules.reduce((n, r) => n + (r.mode === 'pct' ? r.value : 0), 0) > 100;
      const show = () => {
        const rules = read();
        const plan = F.splitPlan(10000, null, rules);
        const left = round2(10000 - plan.reduce((n, p) => n + p.amount, 0));
        example.classList.toggle('over', overPct(rules));
        example.textContent = overPct(rules)
          ? 'รวมเปอร์เซ็นต์เกิน 100%'
          : `ถ้าได้ ${money(10000)}: ${[...plan.map((p) => `${p.target.name} ${money(p.amount)}`), `เหลือ ${money(left)}`].join(' · ')}`;
      };
      list.addEventListener('input', show);
      list.addEventListener('change', show);
      list.onclick = (e) => {
        const drop = e.target.closest('[data-drop]');
        if (!drop) return;
        drop.closest('[data-rule]').remove();
        show();
      };
      sheet.querySelector('[data-add]').onclick = () => {
        list.insertAdjacentHTML('beforeend', ruleRow(fresh()));
        show();
      };
      show();
      sheet.querySelector('form').onsubmit = (e) => {
        e.preventDefault();
        const rules = read();
        if (overPct(rules)) return toast('รวมเปอร์เซ็นต์เกิน 100%');
        if (rules.some((r) => !(r.value > 0))) return toast('ใส่จำนวนให้ครบ หรือลบกฎที่ไม่ใช้');
        F.saveSplitRules(rules);
        close();
        toast(rules.length ? 'บันทึกกฎแล้ว' : 'ปิดการแบ่งรายรับแล้ว');
      };
    },
  });
}

// ---------- แบ่งรายรับหนึ่งก้อน ----------

export function splitIncome(tx) {
  if (!F.canSplit(tx)) return;
  const plan = F.splitPlan(tx.amount, tx.walletId);
  const from = F.wallet(tx.walletId);
  openSheet({
    title: `แบ่งรายรับ ${money(tx.amount)}`,
    body: `<form class="form" novalidate>
      <p class="muted small">${esc(tx.payee || tx.note || 'รายรับ')} เข้า ${esc(from.name)}</p>
      <div class="stack">${plan
        .map(
          (p, n) => `<label class="field inline"><span><i class="dot" style="background:${p.target.color}"></i>${esc(p.target.name)} <small class="muted">${p.target.kind === 'goal' ? 'เป้าออม' : 'กระเป๋า'}${p.rule.mode === 'pct' ? ` · ${p.rule.value}%` : ''}</small></span>
          <input name="a${n}" inputmode="decimal" value="${p.amount}"></label>`
        )
        .join('')}</div>
      <p class="items-status" data-left></p>
      <p class="hint" data-move></p>
      <div class="sheet-actions"><button type="button" class="btn" data-skip>ไม่แบ่งก้อนนี้</button><button class="btn btn-primary grow">แบ่งตามนี้</button></div>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      const amounts = () => plan.map((p, n) => Math.max(0, parseAmount(form.elements[`a${n}`].value) || 0));
      // เก็บเงินเป้าออมไว้กระเป๋าไหน: ถ้าเป้ายังไม่ได้เลือกกระเป๋า ให้อยู่กระเป๋าที่รับเงิน
      const keepOf = (p) => {
        if (p.target.kind === 'wallet') return p.target.wallet.id;
        const w = F.wallet(p.target.goal.walletId);
        return w && !w.archived ? w.id : tx.walletId;
      };
      const show = () => {
        const list = amounts();
        const left = round2(tx.amount - list.reduce((a, b) => a + b, 0));
        const box = sheet.querySelector('[data-left]');
        box.classList.toggle('over', left < 0);
        box.textContent = left < 0 ? `แบ่งเกินยอดที่ได้ ${money(-left)}` : `เหลืออยู่ใน ${from.name} ${money(left)}`;
        const moves = new Map();
        plan.forEach((p, n) => {
          const to = keepOf(p);
          if (to !== tx.walletId && list[n] > 0) moves.set(to, round2((moves.get(to) || 0) + list[n]));
        });
        sheet.querySelector('[data-move]').textContent = moves.size
          ? `อย่าลืมโอนเงินจริง: ${[...moves].map(([id, v]) => `${from.name} → ${F.wallet(id).name} ${money(v)}`).join(' · ')}`
          : 'เงินอยู่กระเป๋าเดิม แค่กันไว้ไม่นับเป็นเงินใช้ได้';
        return left;
      };
      form.addEventListener('input', show);
      show();

      form.onsubmit = (e) => {
        e.preventDefault();
        if (show() < 0) return toast('แบ่งเกินยอดที่ได้');
        const list = amounts();
        if (!list.some((v) => v > 0)) return toast('ใส่ยอดอย่างน้อยหนึ่งช่อง หรือกด "ไม่แบ่งก้อนนี้"');
        // โอนจริงหลังเงินเข้า จึงลงวันนี้ ไม่ใช่วันที่เงินเข้า
        const date = tx.date > today() ? tx.date : today();
        store.batch(() => {
          plan.forEach((p, n) => {
            if (!(list[n] > 0)) return;
            if (p.target.kind === 'goal') {
              moveGoalMoney(p.target.goal.id, { amount: list[n], keep: keepOf(p), other: tx.walletId, date, allocOf: tx.id });
              return;
            }
            store.put('transactions', {
              type: 'transfer',
              amount: list[n],
              categoryId: null,
              payee: '',
              walletId: tx.walletId,
              toWalletId: p.target.wallet.id,
              note: `แบ่งจาก ${tx.payee || tx.note || 'รายรับ'}`,
              date,
              allocOf: tx.id,
              createdAt: Date.now(),
            });
          });
          store.patch('transactions', tx.id, { alloc: 'done' });
        });
        close();
        toast(`แบ่งแล้ว ${money(list.reduce((a, b) => a + b, 0))}`);
      };
      sheet.querySelector('[data-skip]').onclick = () => {
        store.patch('transactions', tx.id, { alloc: 'skip' });
        close();
      };
    },
  });
}

// ---------- ลบรายรับที่แบ่งไปแล้ว ----------

const splitTxs = (tx) => store.all('transactions').filter((t) => t.allocOf === tx.id);
const keptInPlace = (g, tx) => (g.history || []).filter((h) => h.allocOf === tx.id && !h.txId);

export const splitCount = (tx) => (tx?.id ? splitTxs(tx).length + store.all('goals').reduce((n, g) => n + keptInPlace(g, tx).length, 0) : 0);

export function undoSplit(tx) {
  for (const t of splitTxs(tx)) {
    removeGoalTx(t);
    store.remove('transactions', t.id);
  }
  for (const g of store.all('goals')) {
    const kept = keptInPlace(g, tx);
    if (!kept.length) continue;
    store.patch('goals', g.id, {
      saved: Math.max(0, round2((g.saved || 0) - kept.reduce((n, h) => n + h.amount, 0))),
      history: g.history.filter((h) => !kept.includes(h)),
    });
  }
}
