// เป้าออมที่ผูกกับกระเป๋า
// goal: { name, target, saved, deadline, color, walletId (เก็บเงินไว้ที่ไหน),
//         history: [{ id, date, amount (+ออม / −ถอน), fromWalletId, txId, adjust? }] }
// เอาเงินจากกระเป๋าอื่น = บันทึกเป็นการโอนให้ (tx.goalId) · กระเป๋าเดียวกัน = แค่กันไว้

import * as store from '../store.js';
import * as L from '../logic.js';
import * as F from '../finance.js';
import { esc, uid, today, money, parseAmount, fmtDate, COLORS } from '../utils.js';
import { icon, openSheet, confirmBox, toast, progress, colorPicker, emptyState } from '../ui.js';
import { walletSelect } from './common.js';

const round2 = (n) => Math.round(n * 100) / 100;
const walletName = (id) => F.wallet(id)?.name || 'ไม่ระบุกระเป๋า';

export function goalsTab() {
  const items = store.all('goals').sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  if (!items.length) return `<div class="card">${emptyState('ยังไม่มีเป้าหมาย ลองตั้งเป้าแรก เช่น เงินสำรองฉุกเฉิน')}</div>`;
  return items.map(goalCard).join('');
}

function whereLine(g) {
  const w = F.wallet(g.walletId);
  if (!w) return `<div class="goal-where warn">ยังไม่ได้เลือกว่าเก็บไว้กระเป๋าไหน <button class="link" data-act="goal">เลือก</button></div>`;
  if (w.archived) return `<div class="goal-where warn">กระเป๋า ${esc(w.name)} ถูกเก็บแล้ว <button class="link" data-act="goal">เลือกใหม่</button></div>`;
  return `<div class="goal-where"><i class="dot" style="background:${w.color}"></i>เก็บไว้ที่ ${esc(w.name)}</div>`;
}

export function goalCard(g) {
  const info = L.goalInfo(g);
  return `<div class="card pad goal" data-id="${g.id}" style="--c:${g.color || 'var(--accent)'}">
    <div class="row-between">
      <button class="link-plain" data-act="goal"><b>${esc(g.name)}</b></button>
      <span class="muted small">${Math.round(info.pct * 100)}%</span>
    </div>
    <div class="row-between small"><span>${money(g.saved || 0)}</span><span class="muted">เป้า ${money(g.target)}</span></div>
    ${progress(info.pct, g.color)}
    ${whereLine(g)}
    <div class="row-between small goal-foot">
      <span class="muted">${
        info.remaining <= 0
          ? 'ถึงเป้าแล้ว 🎉'
          : info.perMonth != null
            ? `อีก ${money(info.remaining)} · ควรออมเดือนละ ${money(Math.ceil(info.perMonth))}`
            : `อีก ${money(info.remaining)}`
      }</span>
      <button class="btn btn-sm" data-act="goal-add">${icon('plus', 16)} ออมเพิ่ม</button>
    </div>
  </div>`;
}

function transferTx(fields) {
  return store.put('transactions', { type: 'transfer', categoryId: null, payee: '', createdAt: Date.now(), ...fields });
}

function historyHtml(g) {
  const list = [...(g.history || [])].reverse().slice(0, 10);
  if (!list.length) return '';
  const label = (h) => (h.adjust ? 'ปรับยอด' : h.amount >= 0 ? `จาก ${walletName(h.fromWalletId)}` : `ถอนเข้า ${walletName(h.fromWalletId)}`);
  return `<div class="field"><span>ประวัติล่าสุด</span><div class="goal-history">${list
    .map((h) => `<div><span>${fmtDate(h.date)} · ${esc(label(h))}</span><b class="${h.amount >= 0 ? 'income' : ''}">${h.amount >= 0 ? '+' : '−'}${money(Math.abs(h.amount))}</b></div>`)
    .join('')}</div></div>`;
}

export function editGoal(g) {
  const isNew = !g;
  g ??= { name: '', target: '', saved: 0, deadline: '', walletId: '', color: COLORS[store.all('goals').length % COLORS.length] };
  openSheet({
    title: isNew ? 'ตั้งเป้าออม' : 'แก้ไขเป้าออม',
    body: `<form class="form" novalidate>
      <label class="field"><span>ชื่อเป้าหมาย</span><input name="name" value="${esc(g.name)}" placeholder="เช่น เงินสำรองฉุกเฉิน, เที่ยวญี่ปุ่น" maxlength="60" autofocus></label>
      <div class="field-row">
        <label class="field"><span>เป้าหมาย (บาท)</span><input name="target" inputmode="decimal" value="${g.target}" placeholder="0"></label>
        <label class="field"><span>ออมแล้ว (บาท)</span><input name="saved" inputmode="decimal" value="${g.saved || ''}" placeholder="0"></label>
      </div>
      <label class="field"><span>เก็บเงินไว้ที่กระเป๋า</span>${walletSelect('walletId', g.walletId, { allowNone: true, noneLabel: 'ยังไม่ระบุ', cash: true })}</label>
      <label class="check-line" data-move hidden><input type="checkbox" name="move" checked><span data-move-label></span></label>
      <p class="hint">เงินที่ออมไว้จะไม่ถูกนับใน "เหลือใช้จริง"</p>
      <label class="field"><span>อยากถึงเป้าภายในเดือน (ถ้ามี)</span><input name="deadline" type="month" value="${g.deadline || ''}"></label>
      <div class="field"><span>สี</span>${colorPicker(COLORS, g.color)}</div>
      ${historyHtml(g)}
      <div class="sheet-actions">
        ${isNew ? '' : `<button type="button" class="btn btn-danger-ghost" data-delete>${icon('trash', 18)} ลบ</button>`}
        <button class="btn btn-primary grow">บันทึก</button>
      </div>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      const f = form.elements;
      const oldWallet = F.wallet(g.walletId) ? g.walletId : '';
      // เปลี่ยนกระเป๋าที่เก็บ: ถามว่าจะโอนเงินที่ออมไว้ตามไปด้วยไหม
      const moveLine = () => {
        const amount = parseAmount(f.saved.value) || 0;
        const to = f.walletId.value;
        const show = !isNew && oldWallet && to && to !== oldWallet && amount > 0;
        sheet.querySelector('[data-move]').hidden = !show;
        if (show) sheet.querySelector('[data-move-label]').textContent = `บันทึกการโอน ${money(amount)} จาก ${walletName(oldWallet)} ไป ${walletName(to)} ด้วย`;
      };
      f.walletId.onchange = moveLine;
      f.saved.oninput = moveLine;

      form.onsubmit = (e) => {
        e.preventDefault();
        const name = f.name.value.trim();
        const target = parseAmount(f.target.value);
        if (!name) return f.name.focus();
        if (!(target > 0)) return toast('ใส่จำนวนเงินเป้าหมายก่อน');
        const cur = (!isNew && store.get('goals', g.id)) || g;
        const saved = Math.max(0, parseAmount(f.saved.value) || 0);
        const walletId = f.walletId.value;
        const delta = round2(saved - (isNew ? 0 : cur.saved || 0));
        const history = [...(cur.history || [])];
        if (delta) history.push({ id: uid(), date: today(), amount: delta, fromWalletId: null, txId: null, adjust: true });
        const move = !sheet.querySelector('[data-move]').hidden && f.move.checked;
        store.batch(() => {
          if (move) transferTx({ amount: saved, walletId: oldWallet, toWalletId: walletId, date: today(), note: `ย้ายเงินออม ${name}` });
          store.put('goals', {
            ...cur,
            name,
            target,
            saved,
            walletId,
            history,
            deadline: f.deadline.value,
            color: f.color.value || g.color,
            createdAt: cur.createdAt || Date.now(),
          });
        });
        close();
      };
      sheet.querySelector('[data-delete]')?.addEventListener('click', async () => {
        if (!(await confirmBox(`ลบเป้าหมาย "${g.name}"? เงินยังอยู่ในกระเป๋าเดิม แค่ไม่ถูกกันไว้แล้ว`, { ok: 'ลบ', danger: true }))) return;
        store.remove('goals', g.id);
        close();
      });
    },
  });
}

// ออมเข้า/ถอนออก: keep = กระเป๋าที่เก็บเงินของเป้า, other = อีกฝั่ง ถ้าคนละกระเป๋าจะบันทึกการโอนให้
// allocOf = id ของรายรับ (เมื่อมาจากการแบ่งรายรับ)
export function moveGoalMoney(goalId, { amount, keep, other, date, out = false, allocOf }) {
  const cur = store.get('goals', goalId);
  if (!cur) return;
  const signed = out ? -amount : amount;
  const link = allocOf ? { allocOf } : {};
  store.batch(() => {
    let txId = null;
    if (keep && other && keep !== other) {
      txId = uid();
      transferTx({
        id: txId,
        amount,
        walletId: out ? keep : other,
        toWalletId: out ? other : keep,
        date,
        note: out ? `ถอนจากเป้า ${cur.name}` : `ออมเข้า ${cur.name}`,
        goalId,
        ...link,
      });
    }
    store.patch('goals', goalId, {
      walletId: keep,
      saved: Math.max(0, round2((cur.saved || 0) + signed)),
      history: [...(cur.history || []), { id: uid(), date, amount: signed, fromWalletId: other, txId, ...link }],
    });
  });
}

export function addToGoal(g) {
  if (!g) return;
  const hold = F.wallet(g.walletId) && !F.wallet(g.walletId).archived ? g.walletId : '';
  const first = hold || F.defaultWalletId({ cash: true });
  openSheet({
    title: `ออม: ${g.name}`,
    body: `<form class="form" novalidate>
      <div class="seg">
        <label><input type="radio" name="mode" value="in" checked><span>ออมเพิ่ม</span></label>
        <label><input type="radio" name="mode" value="out"><span>ถอนออก</span></label>
      </div>
      <label class="field amount-field"><span>จำนวนเงิน (บาท)</span><input name="amount" inputmode="decimal" placeholder="0" autofocus autocomplete="off"></label>
      ${hold ? '' : `<label class="field"><span>เก็บเงินออมไว้ที่กระเป๋า</span>${walletSelect('holdId', first, { cash: true })}</label>`}
      <div class="field-row">
        <label class="field"><span data-other-label>เอาเงินจาก</span>${walletSelect('otherId', first, { cash: true })}</label>
        <label class="field"><span>วันที่</span><input name="date" type="date" value="${today()}"></label>
      </div>
      <p class="hint" data-hint></p>
      <div class="sheet-actions"><button class="btn btn-primary grow">บันทึก</button></div>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      const f = form.elements;
      const holdId = () => hold || f.holdId.value;
      const hint = () => {
        const out = f.mode.value === 'out';
        sheet.querySelector('[data-other-label]').textContent = out ? 'ถอนเข้ากระเป๋า' : 'เอาเงินจาก';
        const amount = Math.abs(parseAmount(f.amount.value) || 0);
        const from = out ? holdId() : f.otherId.value;
        const to = out ? f.otherId.value : holdId();
        const el = sheet.querySelector('[data-hint]');
        el.className = 'hint';
        const parts = [`เก็บไว้ที่ ${walletName(holdId())}`];
        if (from !== to) parts.push(`จะบันทึกการโอน ${walletName(from)} → ${walletName(to)}${amount ? ` ${money(amount)}` : ''} ให้ด้วย`);
        else parts.push(out ? 'เงินอยู่กระเป๋าเดิม แค่กลับมานับเป็นเงินใช้ได้' : 'เงินอยู่กระเป๋าเดิม แค่กันไว้ไม่นับเป็นเงินใช้ได้');
        const bal = !out && F.wallet(from) ? F.walletBalance(F.wallet(from)) : null;
        if (bal != null) {
          const usable = round2(bal - (F.reservedByWallet().get(from) || 0));
          if (amount > usable) {
            parts.push(`เกินเงินที่ใช้ได้ใน ${walletName(from)} (${money(usable)})`);
            el.className = 'hint warn';
          }
        }
        el.textContent = parts.join(' · ');
      };
      form.addEventListener('input', hint);
      form.addEventListener('change', (e) => {
        // ยังไม่เคยเลือกที่เก็บ: ให้ต้นทางตามที่เก็บไปก่อน
        if (e.target.name === 'holdId') f.otherId.value = e.target.value;
        hint();
      });
      hint();

      form.onsubmit = (e) => {
        e.preventDefault();
        const raw = parseAmount(f.amount.value);
        if (!raw) return f.amount.focus();
        const cur = store.get('goals', g.id);
        if (!cur) return close();
        const out = f.mode.value === 'out' || raw < 0;
        const amount = round2(Math.abs(raw));
        if (out && amount > (cur.saved || 0)) return toast(`ถอนได้ไม่เกิน ${money(cur.saved || 0)}`);
        const keep = holdId();
        const other = f.otherId.value;
        const date = f.date.value || today();
        moveGoalMoney(cur.id, { amount, keep, other, date, out });
        close();
        toast(out ? `ถอน ${money(amount)} แล้ว` : `ออมเพิ่ม ${money(amount)} แล้ว`);
      };
    },
  });
}

// ---------- รายการโอนของเป้าออมที่ถูกแก้หรือลบจากหน้ารายการ ----------

export const goalOfTx = (tx) => (tx?.goalId ? store.get('goals', tx.goalId) : null);

export function syncGoalTx(tx) {
  const g = goalOfTx(tx);
  const old = g?.history?.find((h) => h.txId === tx.id);
  if (!old) return;
  const amount = old.amount < 0 ? -tx.amount : tx.amount;
  if (amount === old.amount && tx.date === old.date) return;
  store.patch('goals', g.id, {
    saved: Math.max(0, round2((g.saved || 0) + amount - old.amount)),
    history: g.history.map((h) => (h === old ? { ...h, amount, date: tx.date } : h)),
  });
}

export function removeGoalTx(tx) {
  const g = goalOfTx(tx);
  const old = g?.history?.find((h) => h.txId === tx.id);
  if (!old) return;
  store.patch('goals', g.id, {
    saved: Math.max(0, round2((g.saved || 0) - old.amount)),
    history: g.history.filter((h) => h !== old),
  });
}
