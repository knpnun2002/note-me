// จ่ายแทนคนอื่นไปก่อน แล้วค่อยเก็บเงินทีหลัง ไม่ได้หาร ไม่มีดอกเบี้ย/งวด แต่ละคนยอดไม่เท่ากันได้
// ถ้ามีส่วนของเราปนอยู่ แอปแยกเป็นรายจ่ายของเราให้ เก็บใน splits (kind: 'advance') โครงสร้างดูที่ finance.js

import * as store from '../store.js';
import * as F from '../finance.js';
import * as slips from '../slips.js';
import { esc, uid, today, fmtDate, relDay, money, moneyPlain, parseAmount } from '../utils.js';
import { icon, openSheet, confirmBox, toast, progress, emptyState, shareOrCopy } from '../ui.js';
import { walletSelect, saveTx } from './common.js';
import { categoryChips, bindCategoryAdd } from './categories.js';

const round2 = (n) => Math.round(n * 100) / 100;

export function advanceTab() {
  const items = F.advances();
  if (!items.length) return `<div class="card">${emptyState('ยังไม่มีรายการจ่ายแทน กดปุ่ม + เมื่อจ่ายให้คนอื่นไปก่อนแล้วจะเก็บเงินทีหลัง')}</div>`;

  // รวมตามคน: คนเดียวกันอาจค้างหลายรายการ
  const byPerson = new Map();
  for (const s of items) for (const p of s.people) byPerson.set(p.name, round2((byPerson.get(p.name) || 0) + F.personLeft(p)));
  const waiting = [...byPerson].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const total = round2(waiting.reduce((n, [, v]) => n + v, 0));

  return `${
    total
      ? `<div class="card pad adv-total"><div class="row-between"><span class="muted small">รอเก็บคืนทั้งหมด</span><b>${money(total)}</b></div>
        <div class="small muted">${waiting.map(([name, v]) => `${esc(name)} ${money(v)}`).join(' · ')}</div></div>`
      : ''
  }${items
    .map((s) => {
      const i = F.splitInfo(s);
      const late = !i.done && s.dueDate && s.dueDate < today();
      return `<button class="card pad loan-card ${i.done ? 'is-done' : ''}" data-act="advance" data-id="${s.id}">
        <div class="row-between"><b>${esc(s.title)}</b><span class="small ${late ? 'warn' : 'muted'}">${i.done ? 'เก็บครบแล้ว ✓' : s.dueDate ? dueText(s.dueDate) : `จ่ายไป ${fmtDate(s.date)}`}</span></div>
        <div class="small">จ่ายแทน ${esc(s.people.map((p) => p.name).join(', '))}</div>
        ${progress(i.owed ? i.got / i.owed : 1)}
        <div class="row-between small"><span class="muted">เก็บแล้ว ${money(i.got)} จาก ${money(i.owed)}</span>${i.done ? '' : `<span>เหลือ <b>${money(i.waiting)}</b></span>`}</div>
      </button>`;
    })
    .join('')}`;
}

const dueText = (date) => `${date < today() ? 'เลยนัดเก็บ' : 'นัดเก็บ'} ${relDay(date)}`;

// แถวในหน้าภาพรวมและปฏิทิน
export const advanceRow = (s) => `<button class="row" data-act="advance" data-id="${s.id}">
  <span class="swatch" style="--c:#0ea5e9"></span>
  <span class="row-text"><span class="row-title">เก็บเงิน ${esc(s.people.filter((p) => F.personLeft(p) > 0).map((p) => p.name).join(', '))}</span>
  <span class="row-sub ${s.dueDate < today() ? 'warn' : ''}">${esc(s.title)} · ${dueText(s.dueDate)}</span></span>
  <span class="amount">${money(F.splitInfo(s).waiting)}</span>
</button>`;

// แบ่งยอดที่จ่าย: คนที่เว้นยอดว่างได้ส่วนที่เหลือ (หลายคน = แบ่งเท่ากัน) ถ้าใส่ครบทุกคน ส่วนที่เหลือคือของเรา
// total, mine: null = ไม่ได้ใส่
export function shareOut({ total, mine, rows }) {
  const people = rows.filter((r) => r.name.trim() || String(r.amount).trim() || rows.length === 1);
  const amounts = new Map(people.map((r) => [r, round2(parseAmount(r.amount) || 0)]));
  const known = round2([...amounts.values()].reduce((n, v) => n + v, 0));
  const blanks = people.filter((r) => !String(r.amount).trim());
  if (total == null) return { total: round2(known + (mine || 0)), mine: mine || 0, amounts, blanks: blanks.length };
  const rest = round2(total - known - (mine || 0));
  if (blanks.length) {
    const each = Math.floor((rest / blanks.length) * 100) / 100;
    blanks.forEach((r, i) => amounts.set(r, i ? each : round2(rest - each * (blanks.length - 1))));
    return { total, mine: mine || 0, amounts, over: rest <= 0, blanks: 0 };
  }
  return { total, mine: mine ?? rest, amounts, over: rest < 0, short: mine != null && rest > 0 ? rest : 0, blanks: 0 };
}

// from: รายจ่ายหรือสลิปที่จดไว้แล้ว (หรือกำลังจด) ที่จะเปลี่ยนเป็นจ่ายแทน
export function editAdvance(s, after, { from } = {}) {
  const isNew = !s;
  const rows = (s?.people || [{ name: '', amount: '' }]).map((p) => ({ ...p }));
  const tx = from || (s && store.get('transactions', s.txIds?.[0]));
  const share = s && store.get('transactions', s.txIds?.[1]);
  const total = from ? from.amount : s && (s.myShare || s.origin) ? s.total : '';
  openSheet({
    title: isNew ? 'จ่ายแทนคนอื่น' : 'แก้ไขรายการจ่ายแทน',
    body: `<form class="form" novalidate>
      <label class="field"><span>จ่ายค่าอะไร</span><input name="title" value="${esc(s?.title || from?.payee || store.get('recurring', from?.recurringId)?.name || from?.note || '')}" placeholder="เช่น ตั๋วคอนเสิร์ต, ค่าส่งของ" maxlength="60" ${isNew && !from ? 'autofocus' : ''}></label>
      <label class="field"><span>${from ? 'ยอดที่จ่ายไปทั้งหมด' : 'ยอดที่จ่ายไปทั้งหมด (ไม่ใส่ก็ได้)'}</span><input name="total" value="${total}" placeholder="รวมจากข้างล่าง" inputmode="decimal"></label>
      <div class="field">
        <div class="row-between"><span class="muted small">จ่ายแทนใคร เท่าไหร่</span><button type="button" class="link" data-more>+ เพิ่มคน</button></div>
        <div class="adv-rows" data-rows></div>
        <div class="adv-row adv-mine"><span>ส่วนของเรา</span><input name="mine" inputmode="decimal" placeholder="0" aria-label="ส่วนของเรา"><span></span></div>
      </div>
      <p class="items-status" data-sum></p>
      <p class="hint">ใส่แค่ฝั่งเดียวพอ ยอดของเพื่อนหรือส่วนของเรา อีกฝั่งแอปหักลบจากยอดทั้งหมดให้</p>
      <div class="field" data-cat hidden><span>หมวดของส่วนของเรา</span><div class="chips" data-cats>${categoryChips('expense', share?.categoryId || s?.categoryId || from?.categoryId || '')}</div></div>
      <div class="field-row">
        <label class="field"><span>จ่ายจาก</span>${walletSelect('walletId', tx?.walletId || s?.walletId || F.defaultWalletId())}</label>
        <label class="field"><span>วันที่จ่าย</span><input name="date" type="date" value="${from?.date || s?.date || today()}"></label>
      </div>
      <label class="field"><span>นัดเก็บเงินวันที่ (ถ้ามี)</span><input name="dueDate" type="date" value="${s?.dueDate || ''}"></label>
      <p class="hint">ยอดที่จ่ายแทนไม่นับเป็นรายจ่ายของคุณ แต่เงินในกระเป๋าลดจริง และจะกลับมาตอนกดว่าเก็บเงินแล้ว</p>
      <div class="sheet-actions"><button class="btn btn-primary grow">บันทึก</button></div>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      const f = form.elements;
      const host = sheet.querySelector('[data-rows]');
      const num = (input) => (input.value.trim() ? round2(parseAmount(input.value) || 0) : null);
      const read = () => shareOut({ total: num(f.total), mine: num(f.mine), rows });
      const problem = (v) => {
        if (v.over) return `รวมกันเกินยอดที่จ่าย ${money(v.total)}`;
        if (v.short) return `ยังขาดอีก ${money(v.short)} ถึงจะครบ ${money(v.total)}`;
        return '';
      };
      // ยอดที่แอปคิดให้ขึ้นเป็นตัวจางในช่องที่เว้นว่าง
      const show = () => {
        const v = read();
        const status = sheet.querySelector('[data-sum]');
        const lent = round2(v.total - v.mine);
        status.textContent = problem(v) || (lent > 0 ? `รอเก็บ ${money(lent)}${v.mine > 0 ? ` · ส่วนของเรา ${money(v.mine)} นับเป็นรายจ่าย` : ''}` : 'ใส่ชื่อและยอดของแต่ละคน');
        status.classList.toggle('over', !!problem(v));
        rows.forEach((r, i) => {
          host.children[i].querySelector('[data-k=amount]').placeholder = !v.over && v.amounts.get(r) > 0 ? v.amounts.get(r) : '0';
        });
        f.mine.placeholder = !v.over && v.mine > 0 ? v.mine : '0';
        f.total.placeholder = v.total > 0 ? v.total : 'รวมจากข้างล่าง';
        sheet.querySelector('[data-cat]').hidden = !(v.mine > 0) || v.over;
      };
      const draw = () => {
        host.innerHTML = rows
          .map(
            (r, i) => `<div class="adv-row" data-i="${i}">
              <input data-k="name" value="${esc(r.name)}" placeholder="ชื่อ" maxlength="30" aria-label="ชื่อคนที่ ${i + 1}">
              <input data-k="amount" value="${esc(r.amount)}" placeholder="0" inputmode="decimal" aria-label="ยอดของคนที่ ${i + 1}">
              ${rows.length > 1 && !F.personGot(r) ? `<button type="button" class="icon-btn sm" data-del aria-label="เอาคนที่ ${i + 1} ออก">${icon('x', 18)}</button>` : '<span></span>'}
            </div>`
          )
          .join('');
        show();
      };
      draw();
      bindCategoryAdd(sheet);
      host.addEventListener('input', (e) => {
        rows[e.target.closest('[data-i]').dataset.i][e.target.dataset.k] = e.target.value;
      });
      form.addEventListener('input', show);
      host.onclick = (e) => {
        if (!e.target.closest('[data-del]')) return;
        rows.splice(Number(e.target.closest('[data-i]').dataset.i), 1);
        draw();
      };
      sheet.querySelector('[data-more]').onclick = () => {
        rows.push({ name: '', amount: '' });
        draw();
        host.querySelector('.adv-row:last-child input').focus();
      };
      form.onsubmit = (e) => {
        e.preventDefault();
        const title = f.title.value.trim();
        if (!title) {
          toast('ใส่ว่าจ่ายค่าอะไร');
          return f.title.focus();
        }
        const v = read();
        const people = [];
        for (const [r, amount] of v.amounts) {
          const name = r.name.trim();
          if (!name) return toast('ใส่ชื่อคนที่จ่ายแทน');
          if (v.over) break;
          if (!(amount > 0)) return toast(`ใส่ยอดของ ${name}`);
          const got = F.personGot(r);
          if (amount < got) return toast(`${name} คืนมาแล้ว ${money(got)} ยอดต้องไม่น้อยกว่านี้`);
          people.push({ ...r, id: r.id || uid(), name, amount, paid: got >= amount });
        }
        if (problem(v)) return toast(problem(v));
        if (!people.length) return toast('ใส่ชื่อและยอดอย่างน้อย 1 คน');

        const id = s?.id || uid();
        const lent = round2(people.reduce((n, p) => n + p.amount, 0));
        // เปลี่ยนจากรายการเดิม: จำของเดิมไว้ เผื่อเปลี่ยนกลับ
        const origin = from?.id ? { payee: from.payee || '', note: from.note || '', items: from.items || null, taxTag: from.taxTag || null } : s?.origin || null;
        const categoryId = v.mine > 0 ? form.querySelector('[name=categoryId]:checked')?.value || F.guessCategory(title, 'expense') : s?.categoryId || from?.categoryId || '';
        const common = { type: 'expense', walletId: f.walletId.value, date: f.date.value || today(), splitId: id };
        store.batch(() => {
          const { items, ...base } = tx || {};
          const txIds = [saveTx({ ...base, ...common, amount: lent, payee: title, note: `จ่ายแทน ${people.map((p) => p.name).join(', ')}`, excluded: true, categoryId: '', taxTag: null }).id];
          if (v.mine > 0) {
            const bill = base.recurringId ? { recurringId: base.recurringId, billMonth: base.billMonth } : {};
            txIds.push(saveTx({ taxTag: from?.taxTag || null, note: 'ส่วนของเรา (จ่ายแทน)', ...bill, ...share, ...common, amount: v.mine, payee: title, categoryId }).id);
          } else if (share) store.remove('transactions', share.id);
          store.put('splits', { ...s, id, kind: 'advance', title, date: common.date, dueDate: f.dueDate.value || null, total: round2(lent + v.mine), myShare: v.mine, walletId: common.walletId, categoryId, origin, txIds, people });
        });
        close();
        toast(isNew ? `จดแล้ว รอเก็บ ${money(lent)}` : 'แก้ไขแล้ว');
        after?.();
      };
    },
  });
}

// เปลี่ยนรายการจ่ายแทนกลับเป็นรายจ่ายปกติทั้งยอด (รูปสลิปยังอยู่)
function revertTx(s) {
  const { excluded, splitId, ...tx } = store.get('transactions', s.txIds[0]);
  const { items, ...origin } = s.origin;
  store.put('transactions', { ...tx, ...origin, ...(items && { items }), amount: s.total, categoryId: s.categoryId });
}

export function advanceSheet({ id, txIds }, { qr }) {
  const slip = store.get('transactions', txIds?.[0]);
  openSheet({
    title: store.get('splits', id).title,
    body: `${slip?.slipHash ? '<div class="slip-preview" data-slip><span class="muted small">กำลังโหลดรูปสลิป…</span></div>' : ''}<div data-advance></div>`,
    onMount(sheet, close) {
      if (slip?.slipHash) {
        slips.imageUrl(slip.id, slip.slipFileId).then((url) => {
          sheet.querySelector('[data-slip]').innerHTML = url ? `<img src="${url}" alt="สลิป">` : '<span class="muted small">ไม่มีรูปสลิปในเครื่องนี้</span>';
        });
      }
      const box = sheet.querySelector('[data-advance]');
      let s;
      const draw = () => {
        s = store.get('splits', id);
        if (!s) return close();
        sheet.querySelector('h2').textContent = s.title;
        const i = F.splitInfo(s);
        box.innerHTML = `
          <p class="small">จ่ายไป ${money(s.total)}${s.myShare ? ` · ส่วนของเรา ${money(s.myShare)}` : ''} · ${fmtDate(s.date)} · ${esc(F.wallet(s.walletId)?.name || '')}${s.dueDate && !i.done ? ` · <span class="${s.dueDate < today() ? 'warn' : ''}">${dueText(s.dueDate)}</span>` : ''}</p>
          ${progress(i.owed ? i.got / i.owed : 1)}
          <p class="small muted">${i.done ? 'เก็บครบแล้ว 🎉' : `เก็บแล้ว ${money(i.got)} จาก ${money(i.owed)} · เหลือ ${money(i.waiting)}`}</p>
          <div class="list card">
            ${s.people
              .map((p) => {
                const left = F.personLeft(p);
                const got = F.personGot(p);
                return `<div class="row" data-pid="${p.id}">
                  <span class="avatar" style="--c:${left ? '#9aa1ab' : 'var(--accent)'}">${esc(p.name.slice(0, 1))}</span>
                  <span class="row-text"><span class="row-title">${esc(p.name)}</span><span class="row-sub">${left ? `${got ? 'เหลือ' : 'รอเก็บ'} ${money(left)}${got ? ` จาก ${money(p.amount)}` : ''}` : `คืนครบ ${money(p.amount)} ✓`}</span></span>
                  ${left ? `<button class="icon-btn sm" data-a="qr" aria-label="QR ของ ${esc(p.name)}">${icon('scan', 18)}</button><button class="btn btn-sm btn-primary" data-a="collect">เก็บเงินแล้ว</button>` : ''}
                </div>`;
              })
              .join('')}
          </div>
          ${
            i.got
              ? `<div class="field"><span class="muted small">เงินที่เก็บมาแล้ว (แตะเพื่อยกเลิก)</span><div class="goal-history">${s.people
                  .flatMap((p) => (p.payments || []).map((x) => ({ p, x })))
                  .sort((a, b) => b.x.date.localeCompare(a.x.date))
                  .map(({ p, x }) => `<button type="button" data-a="undo" data-pid="${p.id}" data-pay="${x.id}"><span>${esc(p.name)} <small class="muted">${fmtDate(x.date)}</small></span><b>${money(x.amount)}</b></button>`)
                  .join('')}</div></div>`
              : ''
          }
          <div class="btn-row">
            ${i.done ? '' : '<button class="btn btn-primary" data-a="share">ส่งข้อความทวง</button>'}
            <button class="btn" data-a="edit">แก้ไข</button>
            <button class="btn btn-danger-ghost" data-a="delete">${s.origin ? 'เปลี่ยนกลับเป็นรายจ่าย' : `${icon('trash', 18)} ลบ`}</button>
          </div>`;
      };
      draw();
      box.onclick = async (e) => {
        const btn = e.target.closest('[data-a]');
        if (!btn) return;
        const p = s.people.find((x) => x.id === btn.closest('[data-pid]')?.dataset.pid);
        switch (btn.dataset.a) {
          case 'collect':
            return collectSheet(s, p, draw);
          case 'qr':
            return qr({ amount: F.personLeft(p), title: `${p.name} · ${s.title}`, message: `${p.name} ค่า${s.title} ${moneyPlain(F.personLeft(p))} สแกน QR พร้อมเพย์ได้เลย 🙏` });
          case 'share':
            return shareOrCopy({
              text: `ค่า${s.title}ที่จ่ายให้ไปก่อน\n${s.people.filter((x) => F.personLeft(x) > 0).map((x) => `• ${x.name} ${moneyPlain(F.personLeft(x))}`).join('\n')}\nโอนคืนได้เลยนะ 🙏`,
            });
          case 'edit':
            return editAdvance(s, draw);
          case 'undo': {
            const x = p.payments.find((y) => y.id === btn.dataset.pay);
            if (!(await confirmBox(`ยกเลิกเงินที่เก็บจาก ${p.name} ${money(x.amount)}? ยอดในกระเป๋าจะลดลงตาม`, { ok: 'ยกเลิกรายการ', danger: true }))) return;
            store.batch(() => {
              if (x.txId) store.remove('transactions', x.txId);
              savePayments(s.id, p.id, p.payments.filter((y) => y.id !== x.id));
            });
            return draw();
          }
          case 'delete': {
            const back = !!s.origin && !!store.get('transactions', s.txIds?.[0]);
            const got = F.splitInfo(s).got;
            const ask = back ? `เลิกเป็นจ่ายแทน แล้วนับ "${s.title}" ${money(s.total)} เป็นรายจ่ายของคุณตามเดิม?${got ? ` เงินที่เก็บมาแล้ว ${money(got)} จะถูกลบด้วย` : ''}` : `ลบ "${s.title}" และรายการเงินที่เกี่ยวข้อง?`;
            if (!(await confirmBox(ask, { ok: back ? 'เปลี่ยนกลับ' : 'ลบ', danger: true }))) return;
            store.batch(() => {
              if (back) revertTx(s);
              for (const txId of [...(s.txIds || []).slice(back ? 1 : 0), ...s.people.flatMap((x) => (x.payments || []).map((y) => y.txId))]) if (txId) store.remove('transactions', txId);
              store.remove('splits', s.id);
            });
            return close();
          }
        }
      };
    },
  });
}

// paid/txId ใส่ไว้ให้แอปรุ่นเก่าที่รู้จักแต่รายการหารอ่านได้ด้วย
function savePayments(id, personId, payments) {
  const s = store.get('splits', id);
  store.patch('splits', id, {
    people: s.people.map((p) => {
      if (p.id !== personId) return p;
      const next = { ...p, payments };
      return { ...next, paid: F.personLeft(next) <= 0, txId: payments.at(-1)?.txId || null };
    }),
  });
}

function collectSheet(s, p, after) {
  const left = F.personLeft(p);
  openSheet({
    title: `เก็บเงินจาก ${p.name}`,
    body: `<form class="form" novalidate>
      <label class="field amount-field"><span>ได้คืนเท่าไหร่</span><input name="amount" inputmode="decimal" value="${left}"></label>
      <p class="hint">ค้างอยู่ ${money(left)} ถ้าคืนมาบางส่วนให้แก้ยอด ที่เหลือจะยังรอเก็บ</p>
      <div class="field-row">
        <label class="field"><span>เข้ากระเป๋า</span>${walletSelect('walletId', F.refundWalletId(s), { cash: true })}</label>
        <label class="field"><span>วันที่</span><input name="date" type="date" value="${today()}"></label>
      </div>
      <div class="sheet-actions"><button class="btn btn-primary grow">บันทึก</button></div>
    </form>`,
    onMount(sheet, close) {
      const f = sheet.querySelector('form').elements;
      sheet.querySelector('form').onsubmit = (e) => {
        e.preventDefault();
        const amount = round2(parseAmount(f.amount.value) || 0);
        if (!(amount > 0)) return toast('ใส่ยอดก่อน');
        if (amount > left) return toast(`เกินยอดที่ค้าง ${money(left)}`);
        const date = f.date.value || today();
        store.batch(() => {
          const txId = saveTx({ type: 'income', amount, walletId: f.walletId.value, payee: p.name, note: `${p.name} คืนค่า${s.title}`, date, excluded: true, splitId: s.id, categoryId: '' }).id;
          savePayments(s.id, p.id, [...(p.payments || []), { id: uid(), date, amount, txId }]);
        });
        close();
        after();
        toast(amount < left ? `บันทึกแล้ว เหลือ ${money(round2(left - amount))}` : `เก็บจาก ${p.name} ครบแล้ว`);
      };
    },
  });
}
