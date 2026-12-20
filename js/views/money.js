// หน้าการเงินแบบ Ebbly: เหลือใช้จริง, พิมพ์/สแกนสลิป, รอยืนยัน, บิลที่ใกล้ถึง, กระเป๋า, ยืม/หาร, ลดหย่อนภาษี

import * as store from '../store.js';
import * as L from '../logic.js';
import * as F from '../finance.js';
import * as slips from '../slips.js';
import * as pp from '../promptpay.js';
import { esc, uid, today, monthOf, addMonths, fmtMonth, fmtDate, relDay, money, moneyPlain, parseAmount, dayDiff, COLORS } from '../utils.js';
import { icon, openSheet, confirmBox, toast, progress, colorPicker, emptyState, startSwipe, shareOrCopy, secTitle, eyeButton } from '../ui.js';
import { catOf, walletSelect, saveTx } from './common.js';
import { categoryChips, bindCategoryAdd, editCategory, manageCategories } from './categories.js';
import { billItems } from './billitems.js';
import { openCategory } from './catdetail.js';
import { goalsTab, goalCard, editGoal, addToGoal, goalOfTx, syncGoalTx, removeGoalTx } from './goals.js';
import { openMultiEntry, reviewEntries, fillDefaults, totalsText } from './multientry.js';
import { editSplitRules, splitIncome, splitCount, undoSplit } from './alloc.js';
import { moneyCal, cardRow } from './moneycal.js';
import { advanceTab, advanceRow, advanceSheet, editAdvance } from './advance.js';

let tab = 'overview';
let month = monthOf(today());
let loanMode = 'loans'; // loans | splits | advance
let listMode = 'list'; // list | cal
let calDay = today();

const firstCalDay = (mk) => (mk === monthOf(today()) ? today() : `${mk}-01`);

const TABS = { overview: 'ภาพรวม', list: 'รายการ', bills: 'บิล', loans: 'ยืม/หาร', goals: 'เป้าออม' };

const pending = () => store.all('transactions').filter((t) => t.status === 'pending').sort((a, b) => b.createdAt - a.createdAt);

// ให้หน้าอื่นพาไปเปิดแท็บที่ต้องการได้
export function openTab(name) {
  tab = name;
}

export function render(root) {
  root.innerHTML = `
    <header class="page-head">
      <h1>การเงิน</h1>
      <div class="head-actions">
        ${eyeButton()}
        <button class="icon-btn" data-act="scan" aria-label="สแกนสลิป">${icon('scan', 22)}</button>
        <button class="icon-btn" data-act="menu" aria-label="เมนูการเงิน">${icon('more', 22)}</button>
      </div>
    </header>
    <nav class="tabs" role="tablist">
      ${Object.entries(TABS).map(([k, v]) => `<button role="tab" class="${k === tab ? 'sel' : ''}" aria-selected="${k === tab}" data-tab="${k}">${v}</button>`).join('')}
    </nav>
    ${{ overview, list, bills: billsTab, loans: loansTab, goals: goalsTab }[tab]()}
    <div class="fab-space"></div>
    <button class="fab" data-act="add" aria-label="เพิ่ม">${icon('plus', 26)}</button>
    <input type="file" accept="image/*" multiple hidden data-slips>
  `;

  const fileInput = root.querySelector('[data-slips]');
  fileInput.onchange = () => {
    const files = [...fileInput.files];
    fileInput.value = '';
    if (files.length) runImport(files, root);
  };

  root.onclick = async (e) => {
    const tabBtn = e.target.closest('[data-tab]');
    if (tabBtn) {
      tab = tabBtn.dataset.tab;
      return render(root);
    }
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const id = el.closest('[data-id]')?.dataset.id;
    switch (el.dataset.act) {
      case 'add':
        if (tab === 'bills') return editBill();
        if (tab === 'goals') return editGoal();
        if (tab === 'loans') return { loans: editLoan, splits: editSplit, advance: editAdvance }[loanMode]();
        return editTransaction(null, 'expense', tab === 'list' && listMode === 'cal' && calDay <= today() ? { date: calDay } : {});
      case 'scan':
        return fileInput.click();
      case 'menu':
        return moneyMenu(root);
      case 'month':
        month = el.dataset.d === '0' ? monthOf(today()) : addMonths(month, Number(el.dataset.d));
        calDay = firstCalDay(month);
        return render(root);
      case 'list-mode':
        listMode = el.value;
        // ปฏิทินดูเดือนข้างหน้าได้ แต่รายการมีถึงแค่เดือนนี้
        if (listMode === 'list' && month > monthOf(today())) month = monthOf(today());
        if (monthOf(calDay) !== month) calDay = firstCalDay(month);
        return render(root);
      case 'cal-day':
        calDay = el.dataset.date;
        return render(root);
      case 'multi':
        return openMultiEntry(root.querySelector('[data-quick]').elements.text.value.trim());
      case 'split-income':
        return splitIncome(store.get('transactions', id));
      case 'pay-card':
        return payCard(store.get('wallets', id));
      case 'top-up':
        return topUp(store.get('wallets', id));
      case 'tx':
        return editTransaction(store.get('transactions', id));
      case 'confirm':
        return confirmTx(store.get('transactions', id));
      case 'confirm-all':
        return confirmAll();
      case 'wallet':
        return walletSheet(store.get('wallets', id));
      case 'add-wallet':
        return editWallet();
      case 'set-balances':
        return walletsSheet();
      case 'budget':
        return editBudgets();
      case 'cat':
        return openCategory(el.dataset.cat, monthOf(today()), { onTx: (txId) => editTransaction(store.get('transactions', txId)) });
      case 'pay-bill': {
        const r = store.get('recurring', id);
        return payBillSheet(r, el.dataset.mk);
      }
      case 'bill':
        return editBill(store.get('recurring', id));
      case 'bill-months':
        return billMonthsSheet(store.get('recurring', id));
      case 'bill-suggest-add': {
        const s = F.billSuggestions().find((x) => x.key === el.dataset.key);
        return s && editBill(null, s);
      }
      case 'bill-suggest-no':
        F.dismissBillSuggestion(el.dataset.key);
        return toast('จะไม่แนะนำอีก');
      case 'rec-toggle': {
        const r = store.get('recurring', id);
        store.patch('recurring', id, { active: !r.active });
        if (!r.active) L.generateRecurring();
        return;
      }
      case 'loan-mode':
        loanMode = el.value;
        return render(root);
      case 'loan':
        return loanSheet(store.get('loans', id));
      case 'split':
        return splitSheet(store.get('splits', id));
      case 'advance':
        return advanceSheet(store.get('splits', id), { qr: qrSheet });
      case 'goal':
        return editGoal(store.get('goals', id));
      case 'goal-add':
        return addToGoal(store.get('goals', id));
    }
  };

  // พิมพ์ด่วน: แสดงว่าแอปเข้าใจอะไรระหว่างพิมพ์
  const quick = root.querySelector('[data-quick]');
  if (quick) {
    const preview = root.querySelector('[data-preview]');
    const input = quick.elements.text;
    input.oninput = () => {
      input.style.height = 'auto';
      input.style.height = `${input.scrollHeight}px`;
      const list = F.parseMoneyList(input.value);
      preview.innerHTML = !list.length ? '' : list.length === 1 ? quickPreview(list[0]) : `${totalsText(list)} · กด Enter เพื่อตรวจก่อนบันทึก`;
    };
    // Enter = บันทึก, Shift+Enter = ขึ้นบรรทัดใหม่
    input.onkeydown = (e) => {
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
      e.preventDefault();
      quick.requestSubmit();
    };
    quick.onsubmit = (e) => {
      e.preventDefault();
      const list = F.parseMoneyList(input.value);
      if (list.length > 1) return reviewEntries(list);
      if (!list[0]?.amount) return toast('ใส่จำนวนเงินด้วย เช่น กาแฟ 65');
      const tx = saveTx(fillDefaults(list[0]));
      toast(`บันทึก ${money(tx.amount)}${tx.type === 'transfer' ? ' · โอน' : ` · ${catOf(tx.categoryId).name}`} · ${F.wallet(tx.walletId)?.name || ''}`);
      if (F.canSplit(tx)) return splitIncome(tx);
      setTimeout(() => root.querySelector('[data-quick] textarea')?.focus(), 0);
    };
  }

  // ปัดรายการรอยืนยัน: ขวา = ยืนยัน, ซ้าย = แก้
  root.onpointerdown = (e) => {
    const item = e.target.closest('.pending-item');
    if (!item || e.pointerType === 'mouse') return;
    startSwipe(e, item, {
      onRight: () => confirmTx(store.get('transactions', item.dataset.id)),
      onLeft: () => editTransaction(store.get('transactions', item.dataset.id)),
    });
  };
}

function quickPreview(raw) {
  const p = fillDefaults(raw);
  const parts = [];
  if (p.type === 'transfer') parts.push(`โอน ${esc(F.wallet(p.walletId)?.name || '')} → ${esc(F.wallet(p.toWalletId)?.name || '')}`);
  else parts.push(p.type === 'income' ? 'รายรับ' : 'รายจ่าย');
  parts.push(p.amount ? `<b>${money(p.amount)}</b>` : '<span class="warn">ยังไม่มียอด</span>');
  if (p.type !== 'transfer') parts.push(esc(catOf(p.categoryId).name));
  if (p.type !== 'transfer') parts.push(esc(F.wallet(p.walletId)?.name || ''));
  parts.push(relDay(p.date));
  return parts.join(' · ');
}

function confirmTx(t) {
  if (!t) return;
  if (!(t.amount > 0)) return editTransaction(t);
  const saved = saveTx(t);
  toast(`ยืนยันแล้ว ${money(t.amount)}`);
  splitIncome(saved);
}

async function confirmAll() {
  const list = pending().filter((t) => t.amount > 0);
  if (!list.length) return;
  if (!(await confirmBox(`ยืนยันสลิปทั้งหมด ${list.length} รายการ?`, { ok: 'ยืนยันทั้งหมด' }))) return;
  store.batch(() => list.forEach((t) => saveTx(t)));
  toast(`ยืนยันแล้ว ${list.length} รายการ`);
}

async function runImport(files, root) {
  let close = () => {};
  openSheet({
    title: 'กำลังอ่านสลิป',
    body: `<div class="scan-progress">
      <div class="spinner" aria-hidden="true"></div>
      <p data-status>กำลังเตรียม…</p>
      <p class="hint">อ่านในเครื่อง รูปไม่ถูกส่งไปที่ไหน · ครั้งแรกต้องโหลดตัวอ่านภาษาไทย อาจใช้เวลาสักครู่</p>
    </div>`,
    onMount(sheet, c) {
      close = c;
    },
  });
  const status = document.querySelector('.scan-progress [data-status]');
  const steps = { 'loading tesseract core': 'กำลังโหลดตัวอ่าน', 'loading language traineddata': 'กำลังโหลดภาษาไทย', 'initializing api': 'กำลังเตรียม', 'recognizing text': 'กำลังอ่าน' };
  try {
    const r = await slips.importSlips(files, ({ index, total, status: s, progress: pr }) => {
      if (status) status.textContent = `สลิป ${index}/${total} · ${steps[s] || 'กำลังอ่าน'}${pr ? ` ${Math.round(pr * 100)}%` : ''}`;
    });
    close();
    tab = 'overview';
    const msg = [r.added && `อ่านแล้ว ${r.added} ใบ รอยืนยัน`, r.duplicates && `ซ้ำ ${r.duplicates} ใบ (ข้าม)`, r.failed && `อ่านไม่ได้ ${r.failed} ใบ`].filter(Boolean).join(' · ');
    toast(msg || 'ไม่มีสลิปใหม่');
    render(root);
  } catch (e) {
    console.error(e);
    close();
    toast('อ่านสลิปไม่สำเร็จ ตรวจสอบอินเทอร์เน็ตตอนใช้ครั้งแรกแล้วลองใหม่');
  }
}

// ---------- ภาพรวม ----------

function overview() {
  const s = F.safeToSpend();
  const pend = pending();
  const upcoming = F.upcomingBills();
  const suggestions = F.billSuggestions();
  const ws = F.wallets();
  const cashWs = F.cashWallets();
  const total = cashWs.reduce((n, w) => n + (F.walletBalance(w) ?? 0), 0);
  const allSet = cashWs.length && cashWs.every((w) => w.initialBalance != null);
  const cards = F.cardBills();
  const low = F.lowWallets();
  const lowIds = new Set(low.map((x) => x.w.id));
  const unsplit = F.unsplitIncome().slice(0, 3);
  const collect = F.advancesDue();
  const mk = monthOf(today());
  const sum = L.monthSummary(mk);
  const left = Math.max(0, s.left);
  const saved = Math.max(0, s.reserved);
  const reserved = F.reservedByWallet();
  const barTotal = s.spent + s.billsTotal + saved + left || 1;

  return `
    <section class="card pad hero">
      <span class="muted small">เหลือใช้จริงเดือนนี้</span>
      <div class="hero-amount">${money(left)}</div>
      <div class="hero-bar" aria-hidden="true">
        <span class="spent" style="width:${(s.spent / barTotal) * 100}%"></span>
        <span class="bills" style="width:${(s.billsTotal / barTotal) * 100}%"></span>
        <span class="saved" style="width:${(saved / barTotal) * 100}%"></span>
        <span class="left" style="width:${(left / barTotal) * 100}%"></span>
      </div>
      <div class="hero-legend small">
        <span><i class="lg-spent"></i>ใช้ไป ${money(s.spent)}</span>
        <span><i class="lg-bills"></i>บิลที่ยังไม่จ่าย ${money(s.billsTotal)}</span>
        ${saved ? `<span><i class="lg-saved"></i>กันไว้ออม ${money(saved)}</span>` : ''}
      </div>
      <p class="hero-day">อีก ${s.daysLeft} วันสิ้นเดือน · ใช้ได้วันละ ~<b>${money(Math.floor(s.perDay))}</b></p>
      ${s.left < 0 ? `<p class="hero-note">ใช้เกินไป ${money(-s.left)} เดือนหน้าค่อยว่ากันใหม่ 🌱</p>` : ''}
      <p class="hint">${
        s.mode === 'wallets'
          ? `คิดจากเงินในกระเป๋า ${money(s.cash)} หัก${s.owed ? `ยอดค้างบัตร ${money(s.owed)} ` : ''}บิลที่ยังไม่จ่ายและเงินที่ออมไว้`
          : `คิดจากรายรับเดือนนี้ ${money(s.income)} · <button class="link" data-act="set-balances">ใส่ยอดในกระเป๋า</button> เพื่อคิดจากเงินที่มีจริง`
      }</p>
    </section>

    <form class="card money-quick" data-quick autocomplete="off">
      <textarea name="text" rows="1" placeholder="เช่น กาแฟ 65, ข้าว 50 make" enterkeyhint="done" aria-label="บันทึกด่วน"></textarea>
      <button type="button" class="icon-btn accent" data-act="multi" aria-label="พิมพ์หลายรายการ">${icon('list', 20)}</button>
      <button type="button" class="icon-btn accent" data-act="scan" aria-label="สแกนสลิป">${icon('scan', 20)}</button>
    </form>
    <p class="quick-preview" data-preview></p>

    ${low.length ? `<div class="card pad suggest low"><b>เงินใกล้หมด</b>${low.map(lowRow).join('')}</div>` : ''}
    ${unsplit
      .map(
        (t) => `<div class="card pad suggest split" data-id="${t.id}">
          <div><b>รายรับยังไม่ได้แบ่ง</b> <span class="muted small">${relDay(t.date)}</span></div>
          <div class="row-between small"><span>${esc(t.payee || t.note || catOf(t.categoryId).name)} ${money(t.amount)}</span><button class="btn btn-sm btn-primary" data-act="split-income">แบ่งตามกฎ</button></div>
        </div>`
      )
      .join('')}

    ${
      pend.length
        ? `<div class="section-label row-between"><span>สลิปรอยืนยัน <b class="badge">${pend.length}</b></span><button class="link" data-act="confirm-all">ยืนยันทั้งหมด</button></div>
          <div class="list card">${pend.map(pendingRow).join('')}</div>
          <p class="hint center">ปัดขวายืนยัน · ปัดซ้ายแก้ · หรือแตะเพื่อดูรายละเอียด</p>`
        : ''
    }

    ${suggestions
      .map(
        (x) => `<div class="card pad suggest">
          <div><b>เจอบิลประจำ</b> <span class="muted small">${x.months} เดือนติด</span></div>
          <div class="small">${esc(x.payee)} ${money(x.amount)} · ทุกวันที่ ${x.day}</div>
          <div class="btn-row"><button class="btn btn-sm btn-primary" data-act="bill-suggest-add" data-key="${esc(x.key)}">เพิ่มเป็นบิลประจำ</button>
          <button class="btn btn-sm" data-act="bill-suggest-no" data-key="${esc(x.key)}">ไม่ใช่</button></div>
        </div>`
      )
      .join('')}

    <div class="section-label row-between"><span>บิลที่ใกล้ถึง</span><button class="link" data-tab="bills">ทั้งหมด</button></div>
    <div class="list card">${upcoming.length + cards.length ? cards.map(cardRow).join('') + upcoming.map(billRow).join('') : emptyState('ไม่มีบิลที่ต้องจ่ายเร็วๆ นี้')}</div>

    ${collect.length ? `<div class="section-label"><span>ถึงเวลาเก็บเงินคืน</span></div><div class="list card">${collect.map(advanceRow).join('')}</div>` : ''}

    <div class="section-label row-between"><span>กระเป๋า${allSet ? ` · รวม ${money(total)}` : ''}</span><button class="link" data-act="add-wallet">+ เพิ่ม</button></div>
    <div class="wallet-strip">
      ${ws
        .map(
          (w) => `<button class="wallet-card ${lowIds.has(w.id) ? 'is-low' : ''}" data-act="wallet" data-id="${w.id}" style="--c:${w.color}">
            <span class="wbadge">${esc(w.badge || w.name.slice(0, 2))}</span>
            <span class="wname">${esc(w.name)}</span>
            <b class="${!F.isCredit(w) && F.walletBalance(w) == null ? 'muted' : ''}">${F.fmtBalance(w)}</b>
            ${F.isCredit(w) && w.limit > 0 ? `<span class="wsub">เหลือวงเงิน ${money(F.cardInfo(w).available)}</span>` : ''}
            ${reserved.get(w.id) ? `<span class="wsaved">ออม ${money(reserved.get(w.id))}</span>` : ''}
          </button>`
        )
        .join('')}
    </div>

    <div class="section-label row-between"><span>${fmtMonth(mk)}</span><button class="link" data-act="budget">หมวดและงบ</button></div>
    ${summaryCard(sum)}
    ${budgetCard(sum)}
    ${categoryCard(sum)}
  `;
}

function lowRow({ w, value }) {
  const credit = F.isCredit(w);
  return `<div class="row-between small" data-id="${w.id}"><span>${esc(w.name)} ${credit ? 'เหลือวงเงิน' : 'ใช้ได้อีก'} <b>${money(value)}</b> <span class="muted">(ตั้งเตือนไว้ ${money(w.lowAt)})</span></span>
    <button class="btn btn-sm" data-act="${credit ? 'pay-card' : 'top-up'}">${credit ? 'จ่ายบัตร' : 'โอนเข้า'}</button></div>`;
}

function pendingRow(t) {
  const c = catOf(t.categoryId);
  const w = F.wallet(t.walletId);
  const bill = t.recurringId ? store.get('recurring', t.recurringId) : null;
  return `<div class="pending-item swipe-item" data-id="${t.id}">
    <div class="swipe-bg" aria-hidden="true"><span class="sw-done">${icon('check', 18)} ยืนยัน</span><span class="sw-date">แก้ ${icon('edit', 18)}</span></div>
    <div class="row">
      <button class="row-main" data-act="tx">
        <span class="avatar" style="--c:${c.color}">${esc((t.payee || c.name).trim().slice(0, 1) || '?')}</span>
        <span class="row-text">
          <span class="row-title">${esc(t.payee || 'ไม่ทราบผู้รับ')}</span>
          <span class="row-sub">${bill ? `จับคู่บิล "${esc(bill.name)}" แล้ว` : `${esc(c.name)} · ${esc(w?.name || 'ไม่ระบุกระเป๋า')}`} · ${relDay(t.date)}</span>
        </span>
        <span class="amount ${t.type === 'income' ? 'income' : ''}">${t.amount ? `${t.type === 'income' ? '+' : '−'}${money(t.amount)}` : '<span class="warn">ใส่ยอด</span>'}</span>
      </button>
      <button class="icon-btn sm accent" data-act="confirm" aria-label="ยืนยัน">${icon('check', 18)}</button>
    </div>
  </div>`;
}

function billRow(b) {
  const diff = dayDiff(today(), b.date);
  const when = diff === 0 ? 'วันนี้' : diff === 1 ? 'พรุ่งนี้' : diff > 0 ? `อีก ${diff} วัน · ${fmtDate(b.date)}` : `เลยมา ${-diff} วัน`;
  return `<div class="row" data-id="${b.r.id}">
    <button class="row-main" data-act="bill">
      <span class="swatch" style="--c:${catOf(b.r.categoryId).color}"></span>
      <span class="row-text"><span class="row-title">${esc(b.r.name)}</span>
      <span class="row-sub ${diff < 0 ? 'warn' : ''}">${when}${b.r.installments ? ` · งวด ${b.index}/${b.r.installments}` : ''}</span></span>
      <span class="amount">${money(b.amount)}</span>
    </button>
    <button class="btn btn-sm" data-act="pay-bill" data-mk="${b.mk}">บันทึกจ่าย</button>
  </div>`;
}

export function summaryCard(s) {
  return `<div class="card pad summary">
    <div><span>รายรับ</span><b class="income">${money(s.income)}</b></div>
    <div><span>รายจ่าย</span><b>${money(s.expense)}</b></div>
    <div><span>คงเหลือ</span><b class="${s.balance < 0 ? 'warn' : ''}">${money(s.balance)}</b></div>
  </div>`;
}

function budgetCard(s) {
  if (!s.budgetTotal) return '';
  const budgeted = L.categories('expense').filter((c) => c.budget > 0);
  return `<div class="card pad">
    <div class="row-between small"><span>งบที่ตั้งไว้ ใช้ไป ${money(s.budgetUsed)}</span><span class="muted">จาก ${money(s.budgetTotal)}</span></div>
    ${progress(s.budgetUsed / s.budgetTotal, s.budgetUsed > s.budgetTotal ? 'var(--warn)' : '')}
    <div class="budget-list">
      ${budgeted
        .map((c) => {
          const used = s.byCat.get(c.id) || 0;
          const over = used > c.budget;
          return `<button class="budget-item" data-act="cat" data-cat="${c.id}">
            <div class="row-between small"><span><i class="dot" style="background:${c.color}"></i>${esc(c.name)}</span>
              <span class="${over ? 'warn' : 'muted'}">${money(used)} / ${money(c.budget)}</span></div>
            ${progress(used / c.budget, over ? 'var(--warn)' : c.color, 'thin')}
          </button>`;
        })
        .join('')}
    </div>
  </div>`;
}

function categoryCard(s) {
  const rows = [...s.byCat.entries()].sort((a, b) => b[1] - a[1]);
  if (!rows.length) return '';
  return `${secTitle('chart', 'จ่ายไปกับอะไร', '<span class="muted">แตะเพื่อดูรายการ</span>')}
    <div class="card pad cat-bars">${rows
      .map(([id, v]) => {
        const c = catOf(id);
        return `<button class="cat-bar" data-act="cat" data-cat="${id}">
          <span class="name">${esc(c.name)}</span>
          <span>${money(v)} <span class="muted small">${Math.round((v / s.expense) * 100)}%</span></span>
          ${icon('right', 16)}
          ${progress(v / rows[0][1], c.color, 'thin')}
        </button>`;
      })
      .join('')}</div>`;
}

// ---------- รายการ ----------

function monthNav() {
  const cur = monthOf(today());
  return `<div class="nav-row">
    <button class="icon-btn" data-act="month" data-d="-1" aria-label="เดือนก่อน">${icon('left')}</button>
    <button class="link" data-act="month" data-d="0">${fmtMonth(month)}</button>
    <button class="icon-btn" data-act="month" data-d="1" aria-label="เดือนถัดไป" ${month >= (listMode === 'cal' ? addMonths(cur, 12) : cur) ? 'disabled' : ''}>${icon('right')}</button>
  </div>`;
}

function list() {
  const seg = `<div class="seg seg-sm loan-seg">
    <label><input type="radio" name="listmode" value="list" data-act="list-mode" ${listMode === 'list' ? 'checked' : ''}><span>รายการ</span></label>
    <label><input type="radio" name="listmode" value="cal" data-act="list-mode" ${listMode === 'cal' ? 'checked' : ''}><span>ปฏิทิน</span></label>
  </div>`;
  if (listMode === 'cal') return `${seg}${monthNav()}${moneyCal(month, calDay, { txRow, billRow })}`;
  const pend = pending();
  const txs = L.monthTransactions(month);
  const byDate = new Map();
  for (const t of txs) {
    if (!byDate.has(t.date)) byDate.set(t.date, []);
    byDate.get(t.date).push(t);
  }
  return `
    ${seg}
    ${monthNav()}
    ${pend.length ? `<div class="section-label row-between"><span>รอยืนยัน <b class="badge">${pend.length}</b></span><button class="link" data-act="confirm-all">ยืนยันทั้งหมด</button></div><div class="list card">${pend.map(pendingRow).join('')}</div>` : ''}
    ${
      txs.length
        ? [...byDate.entries()]
            .map(([date, items]) => {
              const net = items.filter(L.isSpendingTx).reduce((s, t) => s + (t.type === 'income' ? t.amount : -t.amount), 0);
              return `<div class="section-label row-between"><span>${relDay(date)}</span><span class="muted">${net >= 0 ? '+' : '−'}${money(Math.abs(net))}</span></div>
                <div class="list card">${items.map(txRow).join('')}</div>`;
            })
            .join('')
        : `<div class="card">${emptyState('ยังไม่มีรายการเดือนนี้')}</div>`
    }
  `;
}

export function txRow(t) {
  const w = F.wallet(t.walletId);
  if (t.type === 'transfer') {
    return `<button class="row tx-row" data-act="tx" data-id="${t.id}">
      <span class="avatar" style="--c:#64748b">${icon('repeat', 16)}</span>
      <span class="row-text"><span class="row-title">โอน ${esc(w?.name || '')} → ${esc(F.wallet(t.toWalletId)?.name || '')}</span>${t.note ? `<span class="row-sub">${esc(t.note)}</span>` : ''}</span>
      <span class="amount muted">${money(t.amount)}</span>
    </button>`;
  }
  // บิลที่แยกของ: โชว์ทุกหมวดที่อยู่ในบิล สีตามหมวดที่จ่ายเยอะสุด
  const byCat = new Map();
  for (const p of L.txParts(t)) byCat.set(p.categoryId, (byCat.get(p.categoryId) || 0) + p.amount);
  const cats = [...byCat].sort((a, b) => b[1] - a[1]).map(([id]) => catOf(id));
  const c = cats[0];
  const catText = cats.map((x) => x.name).join(' + ');
  const title = t.payee || t.note || catText;
  const sub = [(t.payee || t.note) && (t.categoryId || !t.excluded) ? catText : '', w?.name || L.PAY_METHODS[t.method], !t.excluded ? '' : F.isAdvance(store.get('splits', t.splitId)) ? 'จ่ายแทน' : 'ยืม/หาร', t.taxTag ? 'ลดหย่อนภาษี' : ''].filter(Boolean).join(' · ');
  return `<button class="row tx-row" data-act="tx" data-id="${t.id}">
    <span class="avatar" style="--c:${c.color}">${esc(title.trim().slice(0, 1))}</span>
    <span class="row-text"><span class="row-title">${esc(title)}${t.recurringId ? ` <span class="tag">${icon('repeat', 12)}</span>` : ''}${t.slipHash ? ` <span class="tag">${icon('scan', 12)}</span>` : ''}</span>${sub ? `<span class="row-sub">${esc(sub)}</span>` : ''}</span>
    <span class="amount ${t.type === 'income' ? 'income' : ''} ${t.excluded ? 'muted' : ''}">${t.type === 'income' ? '+' : '−'}${money(t.amount)}</span>
  </button>`;
}

// ---------- บิล ----------

function billsTab() {
  const mk = monthOf(today());
  const items = store.all('recurring').sort((a, b) => a.day - b.day);
  const sugg = F.billSuggestions();
  return `
    <p class="muted small intro">บิลประจำและรายการผ่อน แอปจะเตือนในหน้าภาพรวมและหักออกจาก "เหลือใช้จริง" ล่วงหน้า กด "จ่ายแล้ว" หรือสแกนสลิปแล้วระบบจะจับคู่ให้</p>
    ${sugg
      .map(
        (x) => `<div class="card pad suggest">
          <div><b>เจอบิลประจำ</b> <span class="muted small">${x.months} เดือนติด</span></div>
          <div class="small">${esc(x.payee)} ${money(x.amount)} · ทุกวันที่ ${x.day}</div>
          <div class="btn-row"><button class="btn btn-sm btn-primary" data-act="bill-suggest-add" data-key="${esc(x.key)}">เพิ่มเป็นบิลประจำ</button>
          <button class="btn btn-sm" data-act="bill-suggest-no" data-key="${esc(x.key)}">ไม่ใช่</button></div>
        </div>`
      )
      .join('')}
    <div class="list card">
      ${
        items.length
          ? items
              .map((r) => {
                const c = catOf(r.categoryId);
                const b = F.billDue(r, mk);
                const index = L.installmentIndex(r, mk);
                const finished = r.installments && !index && mk > L.firstBillMonth(r);
                const status = !r.active
                  ? '<span class="muted small">ปิดอยู่</span>'
                  : finished
                    ? '<span class="chip-done">ผ่อนครบ</span>'
                    : !b
                      ? '<span class="muted small">ยังไม่ถึงรอบ</span>'
                      : b.skipped
                        ? '<span class="muted small">ไม่มียอด</span>'
                      : b.paid
                        ? '<span class="chip-done">จ่ายแล้ว ✓</span>'
                        : r.type === 'income'
                          ? '<span class="muted small">รอรับ</span>'
                          : `<button class="btn btn-sm" data-act="pay-bill" data-mk="${mk}">บันทึกจ่าย</button>`;
                const amount = !r.variable ? money(r.amount) : !b ? '' : b.skipped ? '' : b.paid ? money(F.billPayment(r, mk)?.amount ?? b.amount) : money(b.amount);
                // บิลยอดไม่คงที่: โชว์ยอดรอบถัดไปและทางลัดไปใส่ยอด
                const next = r.variable && r.active ? F.billRounds(r, addMonths(mk, 1), 1)[0] : null;
                return `<div class="row ${next ? 'has-next' : ''}" data-id="${r.id}">
                  <button class="row-main" data-act="bill">
                    <span class="swatch" style="--c:${c.color}"></span>
                    <span class="row-text"><span class="row-title">${esc(r.name)}</span>
                    <span class="row-sub">ทุกวันที่ ${r.day}${r.installments ? ` · งวด ${index || r.installments}/${r.installments}` : ''}${r.auto !== false ? ' · บันทึกอัตโนมัติ' : ''}${amount ? ` · ${amount}` : ''}</span></span>
                  </button>
                  ${status}
                  ${next ? `<button class="bill-next" data-act="bill-months"><span>${fmtMonth(next.mk)} <b>${next.skipped ? 'ไม่มียอด' : money(next.amount)}</b></span><span class="link">แก้ยอด / เพิ่มรายการ</span></button>` : ''}
                </div>`;
              })
              .join('')
          : emptyState('ยังไม่มีบิลประจำ เช่น ค่าเช่า ค่าเน็ต ค่าผ่อน')
      }
    </div>`;
}

function payBillSheet(r, mk) {
  const bill = F.billDue(r, mk);
  const next = r.variable ? F.billRounds(r, addMonths(mk, 1), 1)[0] : null;
  openSheet({
    title: `จ่าย ${r.name}`,
    body: `<form class="form" novalidate>
      <label class="field amount-field"><span>ยอดที่จ่าย</span><input name="amount" inputmode="decimal" value="${bill?.amount || ''}" placeholder="0"></label>
      ${r.variable && F.installmentsIn(r, mk).length ? `<p class="hint">ในบิลนี้: ${[r.base > 0 && `ยอดหลัก ${money(r.base)}`, ...F.installmentsIn(r, mk).map((x) => `${partName(x)} ${money(x.p.amount)}`)].filter(Boolean).join(' · ')}</p>` : ''}
      <div class="field-row">
        <label class="field"><span>จ่ายจาก</span>${walletSelect('walletId', r.walletId || F.defaultWalletId())}</label>
        <label class="field"><span>วันที่</span><input name="date" type="date" value="${today()}"></label>
      </div>
      ${
        next
          ? `<label class="field"><span>ยอดรอบถัดไป · ${fmtMonth(next.mk)} (ถ้ามี)</span><input name="next" inputmode="decimal" value="${next.amount || ''}" placeholder="เว้นว่าง = ไม่มียอด"></label>`
          : ''
      }
      <div class="sheet-actions"><button class="btn btn-primary grow">บันทึกว่าจ่ายแล้ว</button></div>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      form.onsubmit = (e) => {
        e.preventDefault();
        const amount = parseAmount(form.elements.amount.value);
        if (!(amount > 0)) return toast('ใส่ยอดก่อน');
        const nextAmount = next ? readMonthAmount(form.elements.next) : 0;
        if (Number.isNaN(nextAmount)) return toast('ยอดรอบถัดไปต้องเป็นตัวเลข');
        store.batch(() => {
          F.payBill({ ...r, amount }, mk, { walletId: form.elements.walletId.value, date: form.elements.date.value || today() });
          if (next) F.setBillAmounts(r.id, { [next.mk]: nextAmount });
        });
        close();
        toast(`จ่าย ${r.name} แล้ว`);
      };
    },
  });
}

// เว้นว่าง = 0 (ไม่มียอดเดือนนั้น), พิมพ์ผิด = NaN
function readMonthAmount(input) {
  if (!input.value.trim()) return 0;
  const v = parseAmount(input.value);
  return v >= 0 ? v : NaN;
}

// "หูฟัง 1/3" สำหรับของผ่อน, "Netflix" สำหรับแพ็กเสริมเดือนเดียวหรือไม่มีกำหนด
const partName = ({ p, n }) => `${esc(p.name)}${p.months > 1 ? ` ${n}/${p.months}` : ''}`;

// ใส่ยอดล่วงหน้าของแต่ละเดือน และของผ่อน/แพ็กเสริม สำหรับบิลที่ยอดไม่เท่ากันทุกเดือน
function billMonthsSheet({ id }) {
  const bill = () => store.get('recurring', id);
  openSheet({
    title: `ยอดรายเดือน: ${bill().name}`,
    body: `<form class="form" novalidate>
      <div class="field">
        <div class="row-between"><span class="muted small">ของผ่อน / แพ็กเสริม</span><button type="button" class="link" data-buy>+ เพิ่มรายการ</button></div>
        <div data-purchases></div>
      </div>
      <p class="muted small">ยอดที่ต้องจ่ายแต่ละเดือน แอปรวม${bill().base > 0 ? `ยอดหลัก ${money(bill().base)} กับ` : ''}รายการข้างบนให้แล้ว แก้ตัวเลขให้ตรงกับยอดจริงได้ เดือนที่เว้นว่างแปลว่าไม่มียอด</p>
      <div class="stack" data-months></div>
      <div class="sheet-actions"><button class="btn btn-primary grow">บันทึกยอด</button></div>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      const inputs = () => [...sheet.querySelectorAll('[data-months] input:not(:disabled)')];
      const total = (r, mk) => F.billDue(r, mk)?.amount || 0;

      // typed: ยอดที่พิมพ์ค้างไว้ของแต่ละเดือน เก็บไว้ไม่ให้หายตอนเพิ่มของผ่อน
      const draw = (typed = {}) => {
        const r = bill();
        const mk = monthOf(today());
        const active = (r.purchases || []).filter((p) => F.purchaseEnd(p) >= mk);
        sheet.querySelector('[data-purchases]').innerHTML = active.length
          ? `<div class="goal-history">${active
              .map((p) => `<button type="button" data-purchase="${p.id}"><span>${esc(p.name)} <small class="muted">${p.months > 1 ? `${p.months} เดือน · ${shortMonth(p.start)}–${shortMonth(F.purchaseEnd(p))}` : p.months ? `เฉพาะ ${shortMonth(p.start)}` : `ทุกเดือน ตั้งแต่ ${shortMonth(p.start)}`}</small></span><b>${money(p.amount)}</b></button>`)
              .join('')}</div>`
          : '<p class="hint">ยังไม่มี ใส่ของที่ผ่อนหรือแพ็กเสริมตรงนี้ครั้งเดียว แอปจะบวกเข้าเดือนที่ต้องจ่ายให้</p>';
        const lastMonth = active.filter((p) => p.months).map(F.purchaseEnd).sort().at(-1) || mk;
        const rounds = F.billRounds(r, mk, 60).filter((b, i) => i < 6 || b.mk <= lastMonth);
        sheet.querySelector('[data-months]').innerHTML =
          rounds
            .map((b) => {
              const done = b.paid && !b.skipped;
              const value = done ? (F.billPayment(r, b.mk)?.amount ?? b.amount) : (typed[b.mk] ?? (b.amount || ''));
              const parts = F.installmentsIn(r, b.mk);
              return `<label class="field inline"><span>${fmtMonth(b.mk)} <small class="muted">${done ? 'จ่ายแล้ว ✓' : `วันที่ ${Number(b.date.slice(8))}`}</small>${
                parts.length ? `<small class="month-parts">${parts.map(partName).join(', ')}</small>` : ''
              }</span>
                <input name="${b.mk}" inputmode="decimal" value="${esc(value)}" placeholder="ไม่มียอด" ${done ? 'disabled' : ''}></label>`;
            })
            .join('') || emptyState('บิลนี้ไม่มีรอบที่ต้องจ่ายแล้ว');
      };
      draw();

      // บันทึกของผ่อนทันที แล้วบวก/ลบยอดที่พิมพ์ค้างไว้ตามงวดที่เปลี่ยน
      const change = (purchases) => {
        const before = bill();
        const typed = Object.fromEntries(inputs().map((i) => [i.name, i.value]));
        F.setPurchases(id, purchases);
        const after = bill();
        for (const mk of Object.keys(typed)) {
          const v = readMonthAmount({ value: typed[mk] });
          if (Number.isNaN(v)) continue;
          if (v === total(before, mk)) delete typed[mk]; // ไม่ได้แก้ ใช้ยอดใหม่จากแอป
          else {
            const sum = (r) => F.installmentsIn(r, mk).reduce((n, x) => n + x.p.amount, 0);
            typed[mk] = String(Math.max(0, Math.round((v + sum(after) - sum(before)) * 100) / 100) || '');
          }
        }
        draw(typed);
      };
      sheet.querySelector('[data-buy]').onclick = () => purchaseSheet(bill(), null, change);
      sheet.querySelector('[data-purchases]').onclick = (e) => {
        const row = e.target.closest('[data-purchase]');
        if (row) purchaseSheet(bill(), bill().purchases.find((p) => p.id === row.dataset.purchase), change);
      };

      form.onsubmit = (e) => {
        e.preventDefault();
        const list = inputs();
        const totals = Object.fromEntries(list.map((i) => [i.name, readMonthAmount(i)]));
        const bad = list.find((i) => Number.isNaN(totals[i.name]));
        if (bad) {
          toast('ใส่ยอดเป็นตัวเลข');
          return bad.focus();
        }
        F.setBillAmounts(id, totals);
        close();
        toast('บันทึกยอดรายเดือนแล้ว');
      };
    },
  });
}

const shortMonth = (mk) => fmtDate(`${mk}-01`).replace(/^1 /, '');

// ของผ่อนหรือแพ็กเสริมหนึ่งรายการ onChange รับรายการชุดใหม่ทั้งหมด
function purchaseSheet(r, item, onChange) {
  const isNew = !item;
  const others = (r.purchases || []).filter((p) => p.id !== item?.id);
  const starts = F.billRounds(r, monthOf(today()), 4).filter((b) => !b.paid || b.skipped).map((b) => b.mk);
  if (item && !starts.includes(item.start)) starts.unshift(item.start);
  if (!starts.length) return toast('บิลนี้ไม่มีรอบที่ต้องจ่ายแล้ว');
  // ของผ่อนที่ซื้อวันนี้มักเริ่มจ่ายรอบหน้า ส่วนแพ็กเสริมของบิลที่มียอดหลักมักอยู่ในบิลรอบนี้เลย
  const start = item?.start || (!(r.base > 0) && starts.find((mk) => mk > monthOf(today()))) || starts[0];
  const forever = !!item && !item.months;
  openSheet({
    title: isNew ? 'เพิ่มรายการในบิล' : 'แก้ไขรายการในบิล',
    body: `<form class="form" novalidate>
      <label class="field"><span>ชื่อ</span><input name="name" value="${esc(item?.name || '')}" placeholder="เช่น Netflix, แพ็กเน็ตเสริม, หูฟัง" maxlength="40" autofocus></label>
      <div class="field-row">
        <label class="field"><span>เดือนละ (บาท)</span><input name="amount" inputmode="decimal" value="${item?.amount || ''}" placeholder="0"></label>
        <label class="field"><span>กี่เดือน</span><input name="months" type="number" inputmode="numeric" min="1" max="48" value="${item?.months || 1}" ${forever ? 'disabled' : ''}></label>
      </div>
      <label class="check-line"><input type="checkbox" name="forever" ${forever ? 'checked' : ''}><span>ทุกเดือนจนกว่าจะยกเลิก</span></label>
      <label class="field"><span>เริ่มบิลรอบ</span><select name="start">${starts.map((mk) => `<option value="${mk}" ${mk === start ? 'selected' : ''}>${fmtMonth(mk)}</option>`).join('')}</select></label>
      <p class="items-status" data-sum></p>
      <p class="hint">มีแค่เดือนเดียวใส่ 1 · ของที่ผ่อนมาแล้วใส่เฉพาะงวดที่เหลือ · ไม่ต้องจดเป็นรายจ่ายแยก แอปนับตอนจ่ายบิล</p>
      <div class="sheet-actions">
        ${isNew ? '' : `<button type="button" class="btn btn-danger-ghost" data-delete>${icon('trash', 18)} ลบ</button>`}
        <button class="btn btn-primary grow">${isNew ? 'เพิ่ม' : 'บันทึก'}</button>
      </div>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      const f = form.elements;
      const read = () => ({
        id: item?.id || uid(),
        name: f.name.value.trim(),
        amount: parseAmount(f.amount.value),
        months: f.forever.checked ? null : Number(f.months.value),
        start: f.start.value,
      });
      const valid = (p) => p.amount > 0 && (p.months === null || (Number.isInteger(p.months) && p.months >= 1 && p.months <= 48));
      const show = () => {
        const p = read();
        sheet.querySelector('[data-sum]').textContent = !valid(p)
          ? 'ใส่ยอดต่อเดือนและจำนวนเดือน'
          : p.months === null
            ? `${money(p.amount)} ทุกเดือน ตั้งแต่ ${shortMonth(p.start)}`
          : p.months === 1
            ? `จ่าย ${money(p.amount)} รอบ ${shortMonth(p.start)}`
            : `${money(p.amount)} × ${p.months} เดือน = ${money(p.amount * p.months)} · ${shortMonth(p.start)} ถึง ${shortMonth(F.purchaseEnd(p))}`;
      };
      f.forever.onchange = () => {
        f.months.disabled = f.forever.checked;
        // ยกเลิกแพ็กที่เคยเป็นทุกเดือน: ตั้งให้จบที่รอบเดือนนี้ แก้ตัวเลขเองได้
        if (!f.forever.checked && forever) {
          const mk = monthOf(today());
          let n = 1;
          while (addMonths(item.start, n) <= mk) n++;
          f.months.value = n;
        }
        show();
      };
      form.addEventListener('input', show);
      show();
      form.onsubmit = (e) => {
        e.preventDefault();
        const p = read();
        if (!p.name) return f.name.focus();
        if (!valid(p)) return toast('ใส่ยอดต่อเดือน และจำนวนเดือน 1–48');
        close();
        // แก้ของเดิมให้อยู่ตำแหน่งเดิม
        onChange(isNew ? [...others, p] : r.purchases.map((x) => (x.id === p.id ? p : x)));
        toast(isNew ? `เพิ่ม ${p.name} แล้ว` : 'แก้ไขแล้ว');
      };
      sheet.querySelector('[data-delete]')?.addEventListener('click', async () => {
        if (!(await confirmBox(`ลบ "${item.name}"? ยอดเดือนที่ยังไม่จ่ายจะลดลงตาม บิลที่จ่ายไปแล้วไม่เปลี่ยน`, { ok: 'ลบ', danger: true }))) return;
        close();
        onChange(others);
      });
    },
  });
}

// ---------- ยืม / หาร ----------

function loansTab() {
  const seg = `<div class="seg seg-sm loan-seg">
    <label><input type="radio" name="lmode" value="loans" data-act="loan-mode" ${loanMode === 'loans' ? 'checked' : ''}><span>ยืม / ให้ยืม</span></label>
    <label><input type="radio" name="lmode" value="splits" data-act="loan-mode" ${loanMode === 'splits' ? 'checked' : ''}><span>หารกับเพื่อน</span></label>
    <label><input type="radio" name="lmode" value="advance" data-act="loan-mode" ${loanMode === 'advance' ? 'checked' : ''}><span>จ่ายแทน</span></label>
  </div>`;
  if (loanMode === 'advance') return seg + advanceTab();
  if (loanMode === 'splits') {
    const items = store.all('splits').filter((s) => !F.isAdvance(s)).sort((a, b) => b.date.localeCompare(a.date));
    return `${seg}${
      items.length
        ? items
            .map((s) => {
              const info = F.splitInfo(s);
              return `<button class="card pad loan-card" data-act="split" data-id="${s.id}">
                <div class="row-between"><b>${esc(s.title)}</b><span class="muted small">${fmtDate(s.date)}</span></div>
                <div class="small">${money(s.total)} · หาร ${s.people.length + 1} คน · คนละ ${money(s.people[0]?.amount || s.myShare)}</div>
                ${progress(info.owed ? info.got / info.owed : 1)}
                <div class="row-between small"><span class="muted">${info.done ? 'ได้คืนครบแล้ว' : `ได้คืนแล้ว ${money(info.got)} จาก ${money(info.owed)}`}</span>
                <span class="people">${s.people.map((p) => `<i class="${p.paid ? 'paid' : ''}" title="${esc(p.name)}">${esc(p.name.slice(0, 1))}</i>`).join('')}</span></div>
              </button>`;
            })
            .join('')
        : `<div class="card">${emptyState('ยังไม่มีรายการหาร กดปุ่ม + เพื่อหารค่าอาหาร ค่าที่พัก ฯลฯ')}</div>`
    }`;
  }
  const items = store.all('loans').sort((a, b) => F.loanInfo(a).done - F.loanInfo(b).done || b.startDate.localeCompare(a.startDate));
  return `${seg}${
    items.length
      ? items
          .map((l) => {
            const i = F.loanInfo(l);
            return `<button class="card pad loan-card ${i.done ? 'is-done' : ''}" data-act="loan" data-id="${l.id}">
              <div class="row-between"><b>${esc(l.person)} ${l.direction === 'lent' ? 'ยืมไป' : '(เรายืม)'}</b><span class="muted small">${i.done ? 'ครบแล้ว ✓' : `งวดถัดไป ${relDay(i.nextDue)}`}</span></div>
              <div class="small">${money(l.principal)}${l.rate ? ` · ดอกเบี้ย ${l.rate}%/เดือน` : ''} · ${i.months} งวด งวดละ ${money(i.per)}</div>
              ${progress(i.total ? i.paid / i.total : 0)}
              <div class="row-between small"><span class="muted">${l.direction === 'lent' ? 'คืนแล้ว' : 'จ่ายแล้ว'} ${i.paidCount} จาก ${i.months} งวด</span><span>เหลือ <b>${money(i.remaining)}</b></span></div>
            </button>`;
          })
          .join('')
      : `<div class="card">${emptyState('ยังไม่มีรายการยืม กดปุ่ม + เพื่อจดว่าใครยืมเท่าไหร่')}</div>`
  }`;
}

// หารกับเพื่อนมักเป็นค่าอาหาร ถ้าหมวดอาหารถูกลบแล้วใช้หมวดแรก
const defaultSplitCategory = () => (store.get('categories', 'c_food') ? 'c_food' : L.categories('expense')[0]?.id || '');

// ---------- ฟอร์มรายการ ----------

// preset: ค่าที่เติมให้ล่วงหน้าของรายการใหม่ เช่น วันที่จากปฏิทิน
export function editTransaction(tx, type = 'expense', preset = {}) {
  // ส่วนที่จ่ายแทนแก้ที่รายการจ่ายแทน ยอดของแต่ละคนจะได้ตรงกัน
  const advance = tx?.excluded && tx.splitId ? store.get('splits', tx.splitId) : null;
  if (F.isAdvance(advance)) return advanceSheet(advance, { qr: qrSheet });
  const isNew = !tx;
  const isPending = tx?.status === 'pending';
  tx ??= { type, amount: '', categoryId: '', date: today(), walletId: F.defaultWalletId({ cash: type !== 'expense' }), payee: '', note: '', ...preset };
  const splits = splitCount(tx);
  const bill = tx.recurringId ? store.get('recurring', tx.recurringId) : null;
  let categoryTouched = !!tx.categoryId && !isPending;
  // รายการโอนของเป้าออม: แก้ยอด/วันที่ได้ แต่ประเภทและกระเป๋าล็อกไว้ ไม่งั้นยอดในเป้าจะไม่ตรง
  const goal = goalOfTx(tx);
  const lock = goal ? 'disabled' : '';

  openSheet({
    title: isPending ? 'ตรวจสลิป' : isNew ? 'บันทึกรายการ' : 'แก้ไขรายการ',
    body: `<form class="form" novalidate>
      ${tx.slipHash ? '<div class="slip-preview" data-slip><span class="muted small">กำลังโหลดรูปสลิป…</span></div>' : ''}
      <div class="seg">
        <label><input type="radio" name="type" value="expense" ${tx.type === 'expense' ? 'checked' : ''} ${lock}><span>รายจ่าย</span></label>
        <label><input type="radio" name="type" value="income" ${tx.type === 'income' ? 'checked' : ''} ${lock}><span>รายรับ</span></label>
        <label><input type="radio" name="type" value="transfer" ${tx.type === 'transfer' ? 'checked' : ''} ${lock}><span>โอนระหว่างกระเป๋า</span></label>
      </div>
      ${goal ? `<p class="hint">รายการนี้เป็นการโอนของเป้าออม "${esc(goal.name)}" แก้หรือลบแล้วยอดในเป้าจะเปลี่ยนตาม</p>` : ''}
      <label class="field amount-field"><span>จำนวนเงิน (บาท)</span>
        <input name="amount" inputmode="decimal" placeholder="0" value="${tx.amount ?? ''}" ${isNew ? 'autofocus' : ''} autocomplete="off">
      </label>
      ${goal || tx.splitId || tx.loanId ? '' : '<button type="button" class="link split-link" data-show="expense" data-to-advance>จ่ายแทนคนอื่น หรือมีส่วนของคนอื่นด้วย?</button>'}
      <label class="field" data-show="expense income"><span data-payee-label>${tx.type === 'income' ? 'ได้จาก' : 'จ่ายให้ / ร้าน'}</span>
        <input name="payee" value="${esc(tx.payee || '')}" placeholder="เช่น ร้านข้าวมันไก่, ลูกค้า" maxlength="60" autocomplete="off">
      </label>
      <div class="field" data-show="expense income">
        <div class="row-between"><span class="muted small" data-cat-label>หมวดหมู่</span><button type="button" class="cat-manage" data-cat-manage>จัดการหมวด</button></div>
        <div class="chips" data-cats>${categoryChips(tx.type === 'income' ? 'income' : 'expense', tx.categoryId)}</div>
      </div>
      <div data-show="expense" data-items-host></div>
      <div class="field-row">
        <label class="field"><span data-wallet-label>${tx.type === 'income' ? 'เข้ากระเป๋า' : 'จากกระเป๋า'}</span>${walletSelect('walletId', tx.walletId || F.defaultWalletId())}</label>
        <label class="field" data-show="transfer"><span>ไปกระเป๋า</span>${walletSelect('toWalletId', tx.toWalletId || F.wallets().find((w) => w.id !== tx.walletId)?.id)}</label>
        <label class="field" data-show="expense income"><span>วันที่</span><input name="date" type="date" value="${tx.date}"></label>
      </div>
      <p class="hint warn" data-old-date hidden></p>
      <label class="field" data-show="transfer"><span>วันที่</span><input name="date2" type="date" value="${tx.date}"></label>
      <label class="field"><span>โน้ต</span><input name="note" value="${esc(tx.note || '')}" placeholder="ถ้ามี" maxlength="120"></label>
      <label class="field" data-show="expense"><span>ลดหย่อนภาษี</span>
        <select name="taxTag"><option value="">ไม่ใช่</option>${Object.entries(F.TAX_TAGS).map(([k, v]) => `<option value="${k}" ${tx.taxTag === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>
      </label>
      ${bill ? `<p class="hint">จับคู่กับบิล "${esc(bill.name)}" ${tx.billMonth ? `เดือน ${fmtMonth(tx.billMonth)}` : ''}</p>` : ''}
      ${splits ? `<p class="hint">รายรับนี้แบ่งไปแล้ว ${splits} รายการ ถ้าแก้ยอด ส่วนที่แบ่งไว้จะไม่เปลี่ยนตาม</p>` : ''}
      ${isNew ? '<button type="button" class="link split-link" data-show="income" data-rules>ตั้งกฎแบ่งรายรับอัตโนมัติ</button>' : ''}
      ${tx.splitId && !tx.excluded ? '<p class="hint">ส่วนของเราจากรายการหาร/จ่ายแทน ถ้าจะแก้ยอดให้แก้ที่แท็บ "ยืม/หาร"</p>' : ''}
      ${tx.excluded ? '<p class="hint">รายการนี้มาจากยืม/หาร ไม่นับเป็นรายรับรายจ่าย แต่มีผลกับยอดในกระเป๋า</p>' : ''}
      <div class="sheet-actions">
        ${isNew ? '' : `<button type="button" class="btn btn-danger-ghost" data-delete>${icon('trash', 18)} ลบ</button>`}
        <button class="btn btn-primary grow">${isPending ? 'ยืนยัน' : 'บันทึก'}</button>
      </div>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      const f = form.elements;
      let split = null; // ตัวแยกของในบิล
      const show = () => {
        const type = f.type.value;
        for (const el of form.querySelectorAll('[data-show]')) el.hidden = !el.dataset.show.split(' ').includes(type);
        sheet.querySelector('[data-payee-label]').textContent = type === 'income' ? 'ได้จาก' : 'จ่ายให้ / ร้าน';
        sheet.querySelector('[data-wallet-label]').textContent = type === 'income' ? 'เข้ากระเป๋า' : 'จากกระเป๋า';
        sheet.querySelector('[data-cat-label]').textContent = type === 'expense' && split?.count() ? 'หมวดของส่วนที่เหลือ' : 'หมวดหมู่';
      };
      const main = () => form.querySelector('[name=categoryId]:checked')?.value || '';
      split = billItems(sheet.querySelector('[data-items-host]'), {
        items: tx.items,
        getTotal: () => parseAmount(f.amount.value) || 0,
        getMain: main,
        onChange(count, sum) {
          f.amount.placeholder = sum > 0 ? String(sum) : '0';
          const label = sheet.querySelector('[data-cat-label]');
          label.textContent = f.type.value === 'expense' && count ? 'หมวดของส่วนที่เหลือ' : 'หมวดหมู่';
        },
      });
      show();
      sheet.querySelector('[data-rules]')?.addEventListener('click', editSplitRules);
      if (goal) f.walletId.disabled = f.toWalletId.disabled = true;
      f.amount.addEventListener('input', () => split.status());
      bindCategoryAdd(sheet);
      sheet.querySelector('[data-cat-manage]').onclick = () => {
        const type = f.type.value === 'income' ? 'income' : 'expense';
        manageCategories(type, (moved) => {
          const current = main();
          sheet.querySelector('[data-cats]').innerHTML = categoryChips(type, moved.get(current) || current);
          split.refresh(moved);
        });
      };
      // สลิป: เตือนถ้าวันที่ที่อ่านได้เก่าผิดปกติ (OCR อาจอ่านเดือนผิด เช่น ธ.ค. เป็น ส.ค.)
      if (tx.slipHash) {
        const warnBox = sheet.querySelector('[data-old-date]');
        const checkDate = () => {
          const age = f.date.value ? dayDiff(f.date.value, today()) : 0;
          warnBox.hidden = age <= 45;
          warnBox.textContent = `วันที่นี้ห่างจากวันนี้ ${age} วัน ตรวจกับวันที่ในรูปสลิปอีกครั้ง ตัวอ่านอาจอ่านเดือนผิด`;
        };
        f.date.addEventListener('input', checkDate);
        checkDate();
      }
      form.querySelectorAll('[name=type]').forEach((r) => {
        r.onchange = () => {
          if (r.value !== 'transfer') sheet.querySelector('[data-cats]').innerHTML = categoryChips(r.value, F.guessCategory(f.payee.value, r.value));
          show();
          if (r.value === 'expense') split.refresh();
        };
      });
      form.addEventListener('change', (e) => {
        if (e.target.name !== 'categoryId') return;
        categoryTouched = true;
        split.refresh();
      });
      // เดาหมวดจากชื่อผู้รับ (ถ้ายังไม่ได้เลือกเอง)
      f.payee.oninput = () => {
        if (categoryTouched || f.type.value === 'transfer') return;
        const guess = F.guessCategory(f.payee.value, f.type.value);
        const radio = form.querySelector(`[name=categoryId][value="${guess}"]`);
        if (radio && !radio.checked) {
          radio.checked = true;
          split.refresh();
        }
      };

      if (tx.slipHash) {
        slips.imageUrl(tx.id, tx.slipFileId).then((url) => {
          const box = sheet.querySelector('[data-slip]');
          if (box) box.innerHTML = url ? `<img src="${url}" alt="สลิป">` : '<span class="muted small">ไม่มีรูปสลิปในเครื่องนี้</span>';
        });
      }

      // อ่านค่าในฟอร์ม คืน null ถ้ายังกรอกไม่ครบ
      const read = () => {
        const type = f.type.value;
        if (type === 'expense' && split.incomplete()) return toast(`ใส่ราคาของ "${split.incomplete().name.trim()}" ก่อน`), null;
        const items = type === 'expense' ? split.read() : [];
        // ไม่ได้พิมพ์ยอดบิล = ใช้ยอดรวมของทุกชิ้น
        let amount = parseAmount(f.amount.value);
        if (!(amount > 0) && items.length) amount = split.sum();
        if (!(amount > 0)) {
          toast('ใส่จำนวนเงินก่อน');
          f.amount.focus();
          return null;
        }
        if (type === 'transfer' && f.walletId.value === f.toWalletId.value) return toast('เลือกกระเป๋าปลายทางที่ต่างกัน'), null;
        const categoryId = type === 'transfer' ? null : form.querySelector('[name=categoryId]:checked')?.value || F.guessCategory(f.payee.value, type);
        return {
          ...tx,
          items: items.length ? items : undefined,
          type,
          amount,
          payee: type === 'transfer' ? '' : f.payee.value.trim(),
          categoryId,
          walletId: f.walletId.value,
          toWalletId: type === 'transfer' ? f.toWalletId.value : null,
          date: (type === 'transfer' ? f.date2.value : f.date.value) || today(),
          note: f.note.value.trim(),
          taxTag: type === 'expense' ? f.taxTag.value || null : null,
        };
      };
      sheet.querySelector('[data-to-advance]')?.addEventListener('click', () => {
        const from = read();
        if (from) editAdvance(null, close, { from });
      });
      form.onsubmit = (e) => {
        e.preventDefault();
        const fields = read();
        if (!fields) return;
        const saved = saveTx(fields);
        F.rememberItems(saved);
        syncGoalTx(saved);
        close();
        toast(isPending ? 'ยืนยันแล้ว' : isNew ? 'บันทึกแล้ว' : 'แก้ไขแล้ว');
        if (isNew || isPending) splitIncome(saved);
      };
      sheet.querySelector('[data-delete]')?.addEventListener('click', async () => {
        const ask = goal ? `ลบรายการนี้? ยอดในเป้าออม "${goal.name}" จะเปลี่ยนตามด้วย` : splits ? `ลบรายรับนี้? ส่วนที่แบ่งไปกระเป๋าและเป้าออม ${splits} รายการจะถูกลบด้วย` : isPending ? 'ลบสลิปนี้?' : 'ลบรายการนี้?';
        if (!(await confirmBox(ask, { ok: 'ลบ', danger: true }))) return;
        store.batch(() => {
          removeGoalTx(tx);
          if (splits) undoSplit(tx);
          store.remove('transactions', tx.id);
        });
        close();
      });
    },
  });
}

// ---------- กระเป๋า ----------

// จ่ายบัตร = โอนจากกระเป๋าเงินเข้าบัตร ไม่นับเป็นรายจ่ายซ้ำ
function payCard(w) {
  const c = F.cardInfo(w);
  editTransaction(null, 'transfer', { toWalletId: w.id, amount: c.due || c.owed || '', note: `จ่ายบัตร ${w.name}` });
}

// เติมเงินกระเป๋าที่ใกล้หมด จากกระเป๋าที่มีเงินมากที่สุด
function topUp(w) {
  const from = F.cashWallets().filter((x) => x.id !== w.id).sort((a, b) => (F.walletBalance(b) ?? 0) - (F.walletBalance(a) ?? 0))[0];
  editTransaction(null, 'transfer', { walletId: from?.id, toWalletId: w.id });
}

function cardSummary(w) {
  const c = F.cardInfo(w);
  const lines = [
    w.limit > 0 && ['วงเงินเหลือ', `${money(c.available)} จาก ${money(w.limit)}`],
    c.dueDate && (c.due ? [`ต้องจ่ายภายใน ${relDay(c.dueDate)}`, money(c.due)] : ['รอบที่ตัดแล้ว', 'ไม่มียอดต้องจ่าย ✓']),
    w.cutDay && ['ตัดรอบ', `ทุกวันที่ ${w.cutDay}`],
    w.dueDay && ['ครบกำหนดจ่าย', `ทุกวันที่ ${w.dueDay}`],
  ].filter(Boolean);
  return `${w.limit > 0 ? progress(c.owed / w.limit, c.owed > w.limit * 0.8 ? 'var(--warn)' : w.color) : ''}
    ${lines.map(([a, b]) => `<div class="row-between small"><span class="muted">${a}</span><b>${b}</b></div>`).join('')}`;
}

function walletSheet(w) {
  const credit = F.isCredit(w);
  const recent = store
    .all('transactions')
    .filter((t) => t.status !== 'pending' && (t.walletId === w.id || t.toWalletId === w.id))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)
    .slice(0, 8);
  const bal = F.walletBalance(w);
  const saved = F.reservedByWallet().get(w.id) || 0;
  openSheet({
    title: w.name,
    body: `<div class="form">
      <div class="wallet-hero" style="--c:${w.color}"><span class="wbadge">${esc(w.badge || '')}</span>
        <div><span class="muted small">${credit ? 'ยอดค้าง' : 'ยอดในกระเป๋า'}</span><b>${credit ? money(F.cardInfo(w).owed) : bal == null ? 'ยังไม่ได้ตั้งยอด' : money(bal)}</b>
          ${saved ? `<span class="muted small">กันไว้ออม ${money(saved)}${bal == null ? '' : ` · ใช้ได้ ${money(bal - saved)}`}</span>` : ''}</div></div>
      ${credit ? cardSummary(w) : ''}
      <form class="field-inline" data-balance>
        <label class="field grow"><span>${credit ? 'ยอดค้างจริงตอนนี้ (ดูจากแอปบัตร)' : 'ยอดจริงตอนนี้ (ดูจากแอปธนาคาร)'}</span><input name="balance" inputmode="decimal" placeholder="${credit ? F.cardInfo(w).owed : bal ?? '0'}"></label>
        <button class="btn">อัปเดต</button>
      </form>
      <div class="btn-row">
        <button type="button" class="btn" data-transfer>${icon('repeat', 18)} ${credit ? 'จ่ายบัตร' : 'โอนเงิน'}</button>
        <button type="button" class="btn" data-edit>${icon('edit', 18)} แก้ไข</button>
      </div>
      <h3 class="section-label">รายการล่าสุด</h3>
      <div class="list card">${recent.length ? recent.map(txRow).join('') : emptyState('ยังไม่มีรายการ')}</div>
    </div>`,
    onMount(sheet, close) {
      sheet.querySelector('[data-balance]').onsubmit = (e) => {
        e.preventDefault();
        const v = parseAmount(e.target.elements.balance.value);
        if (!Number.isFinite(v)) return toast('ใส่ยอดเป็นตัวเลข');
        F.setWalletBalance(w, credit ? -v : v);
        close();
        toast(`ตั้งยอด${credit ? 'ค้าง' : ''} ${w.name} = ${money(v)}`);
      };
      sheet.querySelector('[data-transfer]').onclick = () => {
        close();
        if (credit) payCard(w);
        else editTransaction(null, 'transfer', { walletId: w.id });
      };
      sheet.querySelector('[data-edit]').onclick = () => {
        close();
        editWallet(w);
      };
      sheet.querySelector('.list').onclick = (e) => {
        const row = e.target.closest('[data-id]');
        if (row) editTransaction(store.get('transactions', row.dataset.id));
      };
    },
  });
}

// ใส่ยอดทุกกระเป๋าในหน้าเดียว
function walletsSheet() {
  openSheet({
    title: 'ยอดเงินในกระเป๋า',
    body: `<form class="form" novalidate>
      <p class="muted small">ใส่ยอดจริงตอนนี้ของแต่ละกระเป๋า (ดูจากแอปธนาคาร) แอปจะบวกลบตามรายการที่บันทึกหลังจากนี้ แล้วใช้คำนวณ "เหลือใช้จริง"</p>
      ${F.wallets()
        .map((w) => `<label class="field inline"><span><i class="dot" style="background:${w.color}"></i>${esc(w.name)}${F.isCredit(w) ? ' (ยอดค้าง)' : ''}</span><input name="${w.id}" inputmode="decimal" placeholder="${F.isCredit(w) ? F.cardInfo(w).owed : F.walletBalance(w) ?? '0'}"></label>`)
        .join('')}
      <div class="sheet-actions"><button class="btn btn-primary grow">บันทึก</button></div>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      form.onsubmit = (e) => {
        e.preventDefault();
        store.batch(() => {
          for (const w of F.wallets()) {
            const raw = form.elements[w.id].value.trim();
            if (raw === '' && w.initialBalance != null) continue;
            const v = raw === '' ? 0 : parseAmount(raw);
            if (Number.isFinite(v)) F.setWalletBalance(w, F.isCredit(w) ? -v : v);
          }
        });
        close();
        toast('บันทึกยอดแล้ว');
      };
    },
  });
}

function editWallet(w) {
  const isNew = !w;
  w ??= { name: '', badge: '', color: COLORS[F.wallets().length % COLORS.length], aliases: [], initialBalance: null };
  const daySelect = (name, label) => `<label class="field"><span>${label}</span><select name="${name}"><option value="">ไม่ระบุ</option>${Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}" ${i + 1 === w[name] ? 'selected' : ''}>วันที่ ${i + 1}</option>`).join('')}</select></label>`;
  openSheet({
    title: isNew ? 'เพิ่มกระเป๋า' : 'แก้ไขกระเป๋า',
    body: `<form class="form" novalidate>
      ${
        isNew
          ? `<div class="seg">
        <label><input type="radio" name="kind" value="cash" checked><span>กระเป๋าเงิน / บัญชี</span></label>
        <label><input type="radio" name="kind" value="credit"><span>บัตรเครดิต</span></label>
      </div>`
          : ''
      }
      <div class="field-row">
        <label class="field"><span>ชื่อ</span><input name="name" value="${esc(w.name)}" placeholder="เช่น SCB, เงินสด" maxlength="24" autofocus></label>
        <label class="field"><span>ตัวย่อ (2 ตัว)</span><input name="badge" value="${esc(w.badge || '')}" maxlength="3" placeholder="SC"></label>
      </div>
      <label class="field"><span>คำที่ใช้เรียก (คั่นด้วย ,)</span><input name="aliases" value="${esc((w.aliases || []).join(', '))}" placeholder="เช่น scb, ไทยพาณิชย์"></label>
      <p class="hint">ใช้จับคำตอนพิมพ์ เช่น "กาแฟ 65 scb" และตอนอ่านสลิป</p>
      <div class="form" data-credit>
        <label class="field"><span>วงเงิน (บาท)</span><input name="limit" inputmode="decimal" value="${w.limit || ''}" placeholder="0"></label>
        <div class="field-row">${daySelect('cutDay', 'วันตัดรอบ')}${daySelect('dueDay', 'วันครบกำหนดจ่าย')}</div>
        <p class="hint">รูดบัตรนับเป็นรายจ่ายทันที ตอนจ่ายบัตรบันทึกเป็นการโอน จึงไม่นับซ้ำ</p>
      </div>
      ${isNew ? `<label class="field"><span data-bal-label></span><input name="balance" inputmode="decimal" placeholder="0"></label>` : ''}
      <label class="field"><span data-low-label></span><input name="lowAt" inputmode="decimal" value="${w.lowAt || ''}" placeholder="ไม่เตือน"></label>
      <div class="field"><span>สี</span>${colorPicker(COLORS, w.color)}</div>
      <div class="sheet-actions">
        ${isNew ? '' : `<button type="button" class="btn btn-danger-ghost" data-archive>${icon('archive', 18)} เก็บ</button>`}
        <button class="btn btn-primary grow">บันทึก</button>
      </div>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      const credit = () => (isNew ? form.elements.kind.value === 'credit' : F.isCredit(w));
      const show = () => {
        const c = credit();
        sheet.querySelector('[data-credit]').hidden = !c;
        sheet.querySelector('[data-low-label]').textContent = c ? 'เตือนเมื่อวงเงินเหลือต่ำกว่า (บาท)' : 'เตือนเมื่อเงินที่ใช้ได้เหลือต่ำกว่า (บาท)';
        if (isNew) sheet.querySelector('[data-bal-label]').textContent = c ? 'ยอดค้างตอนนี้ (ถ้ามี)' : 'ยอดตอนนี้ (ถ้ามี)';
      };
      form.querySelectorAll('[name=kind]').forEach((r) => (r.onchange = show));
      show();
      form.onsubmit = (e) => {
        e.preventDefault();
        const f = form.elements;
        const name = f.name.value.trim();
        if (!name) return f.name.focus();
        const saved = store.put('wallets', {
          ...w,
          name,
          badge: f.badge.value.trim() || name.slice(0, 2).toUpperCase(),
          aliases: f.aliases.value.split(',').map((a) => a.trim().toLowerCase()).filter(Boolean),
          color: f.color.value,
          order: w.order ?? store.all('wallets').length,
          lowAt: Math.max(0, parseAmount(f.lowAt.value) || 0) || null,
          ...(credit() && { kind: 'credit', limit: Math.max(0, parseAmount(f.limit.value) || 0), cutDay: Number(f.cutDay.value) || null, dueDay: Number(f.dueDay.value) || null }),
        });
        // บัตรที่ไม่ใส่ยอดค้างถือว่าเริ่มจากศูนย์ ส่วนกระเป๋าเงินเว้นไว้ได้
        const bal = isNew && f.balance.value.trim() ? parseAmount(f.balance.value) : isNew && credit() ? 0 : NaN;
        if (Number.isFinite(bal)) F.setWalletBalance(saved, credit() ? -bal : bal);
        close();
      };
      sheet.querySelector('[data-archive]')?.addEventListener('click', async () => {
        if (!(await confirmBox(`เก็บกระเป๋า "${w.name}"? รายการเดิมยังอยู่ครบ แค่ไม่แสดงในหน้าภาพรวม`, { ok: 'เก็บ' }))) return;
        store.patch('wallets', w.id, { archived: true });
        close();
      });
    },
  });
}

// ---------- เมนู ----------

function moneyMenu(root) {
  openSheet({
    title: 'การเงิน',
    body: `<div class="menu-list">
      <button data-m="scan">${icon('scan')} สแกนสลิป (เลือกหลายใบได้)</button>
      <button data-m="balances">${icon('money')} ใส่ยอดเงินในกระเป๋า</button>
      <button data-m="wallet">${icon('plus')} เพิ่มกระเป๋า</button>
      <button data-m="rules">${icon('goal')} แบ่งรายรับอัตโนมัติ</button>
      <button data-m="promptpay">${icon('scan')} พร้อมเพย์ของฉัน (ใช้ทวงเงิน/หาร)</button>
      <button data-m="tax">${icon('flag')} สรุปลดหย่อนภาษี</button>
      <button data-m="csv">${icon('download')} ส่งออก CSV (เปิดใน Excel)</button>
    </div>`,
    onMount(sheet, close) {
      sheet.querySelector('.menu-list').onclick = (e) => {
        const m = e.target.closest('[data-m]')?.dataset.m;
        if (!m) return;
        close();
        if (m === 'scan') root.querySelector('[data-slips]').click();
        else if (m === 'balances') walletsSheet();
        else if (m === 'wallet') editWallet();
        else if (m === 'rules') editSplitRules();
        else if (m === 'promptpay') promptPaySheet();
        else if (m === 'tax') taxSheet(new Date().getFullYear());
        else if (m === 'csv') exportCsv();
      };
    },
  });
}

function exportCsv() {
  const blob = new Blob([F.transactionsCsv()], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `noteme-transactions-${today()}.csv`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  toast('ส่งออกแล้ว');
}

function taxSheet(year) {
  const { totals, txs } = F.taxSummary(year);
  openSheet({
    title: `ลดหย่อนภาษีปี ${year + 543}`,
    body: `<div class="form">
      <div class="tax-grid">${Object.entries(F.TAX_TAGS)
        .map(([k, v]) => `<div class="card pad"><span class="muted small">${esc(v)}</span><b>${money(totals[k] || 0)}</b></div>`)
        .join('')}</div>
      <p class="hint">ติดป้ายได้ที่ช่อง "ลดหย่อนภาษี" ในหน้าแก้ไขรายการ · ตรวจเพดานลดหย่อนของแต่ละประเภทกับกรมสรรพากรอีกครั้งก่อนยื่น</p>
      <div class="list card">${txs.length ? txs.map(txRow).join('') : emptyState('ยังไม่มีรายการที่ติดป้ายลดหย่อนในปีนี้')}</div>
    </div>`,
  });
}

// ---------- พร้อมเพย์ / QR ----------

function promptPaySheet(then) {
  const cur = store.settings().promptpay || '';
  openSheet({
    title: 'พร้อมเพย์ของฉัน',
    body: `<form class="form" novalidate>
      <label class="field"><span>เบอร์มือถือหรือเลขบัตรประชาชนที่ผูกพร้อมเพย์</span><input name="pp" inputmode="numeric" value="${esc(cur)}" placeholder="08x-xxx-xxxx" autofocus></label>
      <label class="field"><span>ชื่อที่แสดงตอนทวง (ถ้ามี)</span><input name="ppName" value="${esc(store.settings().promptpayName || '')}" placeholder="เช่น นุ่น" maxlength="30"></label>
      <p class="hint">เก็บไว้ในเครื่องและ Google Drive ของคุณเท่านั้น ใช้สร้าง QR พร้อมยอดให้เพื่อนสแกนโอนคืน</p>
      <div class="sheet-actions"><button class="btn btn-primary grow">บันทึก</button></div>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      form.onsubmit = (e) => {
        e.preventDefault();
        const v = form.elements.pp.value.replace(/\D/g, '');
        if (!pp.isValidTarget(v)) return toast('ใส่เบอร์ 10 หลัก หรือเลขบัตร 13 หลัก');
        store.setSettings({ promptpay: v, promptpayName: form.elements.ppName.value.trim() });
        close();
        then?.();
      };
    },
  });
}

async function qrSheet({ amount, title, message }) {
  const target = store.settings().promptpay;
  if (!target) return promptPaySheet(() => qrSheet({ amount, title, message }));
  openSheet({
    title,
    body: `<div class="qr-box">
      <div data-qr class="qr-img"><span class="muted small">กำลังสร้าง QR…</span></div>
      <b class="qr-amount">${moneyPlain(amount)}</b>
      <span class="muted small">พร้อมเพย์ ${esc(store.settings().promptpayName || '')} ••${esc(target.slice(-4))}</span>
      <div class="btn-row"><button class="btn btn-primary" data-share>แชร์ (LINE ฯลฯ)</button></div>
    </div>`,
    async onMount(sheet) {
      let file = null;
      try {
        const canvas = await pp.qrCanvas(pp.payload(target, amount));
        sheet.querySelector('[data-qr]').replaceChildren(canvas);
        file = new File([await pp.canvasBlob(canvas)], 'promptpay.png', { type: 'image/png' });
      } catch (e) {
        console.error(e);
        sheet.querySelector('[data-qr]').innerHTML = '<span class="muted small">สร้าง QR ไม่สำเร็จ (ครั้งแรกต้องต่ออินเทอร์เน็ต)</span>';
      }
      sheet.querySelector('[data-share]').onclick = () => shareOrCopy({ text: message, file });
    },
  });
}

// ---------- ยืม / ให้ยืม ----------

function editLoan(l) {
  const isNew = !l;
  l ??= { direction: 'lent', person: '', principal: '', rate: 0, months: 1, startDate: today(), dueDay: Number(today().slice(8)), note: '', payments: [], attachments: [] };
  openSheet({
    title: isNew ? 'จดเงินยืม' : 'แก้ไขเงินยืม',
    body: `<form class="form" novalidate>
      <div class="seg">
        <label><input type="radio" name="direction" value="lent" ${l.direction === 'lent' ? 'checked' : ''}><span>ให้คนอื่นยืม</span></label>
        <label><input type="radio" name="direction" value="borrowed" ${l.direction === 'borrowed' ? 'checked' : ''}><span>เรายืมคนอื่น</span></label>
      </div>
      <div class="field-row">
        <label class="field"><span>ชื่อ</span><input name="person" value="${esc(l.person)}" placeholder="เช่น ต้น" maxlength="30" autofocus></label>
        <label class="field"><span>เงินต้น (บาท)</span><input name="principal" inputmode="decimal" value="${l.principal}"></label>
      </div>
      <div class="field-row">
        <label class="field"><span>ดอกเบี้ย % ต่อเดือน</span><input name="rate" inputmode="decimal" value="${l.rate || ''}" placeholder="0"></label>
        <label class="field"><span>แบ่งจ่ายกี่งวด</span><input name="months" type="number" inputmode="numeric" min="1" max="120" value="${l.months}"></label>
      </div>
      <div class="field-row">
        <label class="field"><span>เริ่มวันที่</span><input name="startDate" type="date" value="${l.startDate}"></label>
        <label class="field"><span>คืนทุกวันที่</span><input name="dueDay" type="number" inputmode="numeric" min="1" max="31" value="${l.dueDay}"></label>
      </div>
      ${isNew ? `<label class="field"><span>เงินออก/เข้ากระเป๋าไหน</span>${walletSelect('walletId', F.defaultWalletId(), { allowNone: true })}</label>` : ''}
      <label class="field"><span>โน้ต</span><input name="note" value="${esc(l.note || '')}" maxlength="120"></label>
      <p class="hint" data-calc></p>
      <div class="sheet-actions">
        ${isNew ? '' : `<button type="button" class="btn btn-danger-ghost" data-delete>${icon('trash', 18)} ลบ</button>`}
        <button class="btn btn-primary grow">บันทึก</button>
      </div>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      const f = form.elements;
      const read = () => ({
        ...l,
        direction: f.direction.value,
        person: f.person.value.trim(),
        principal: parseAmount(f.principal.value) || 0,
        rate: parseAmount(f.rate.value) || 0,
        months: Math.max(1, parseInt(f.months.value, 10) || 1),
        startDate: f.startDate.value || today(),
        dueDay: Math.min(31, Math.max(1, parseInt(f.dueDay.value, 10) || 1)),
        note: f.note.value.trim(),
      });
      const calc = () => {
        const v = read();
        const i = F.loanInfo(v);
        sheet.querySelector('[data-calc]').textContent = v.principal ? `รวม ${money(i.total)}${i.interest ? ` (ดอกเบี้ย ${money(i.interest)})` : ''} · ${i.months} งวด งวดละ ${money(i.per)}` : '';
      };
      form.oninput = calc;
      calc();
      form.onsubmit = (e) => {
        e.preventDefault();
        const v = read();
        if (!v.person) return f.person.focus();
        if (!(v.principal > 0)) return toast('ใส่เงินต้นก่อน');
        const saved = store.put('loans', { ...v, createdAt: v.createdAt || Date.now() });
        // บันทึกเงินที่ออกจาก/เข้ากระเป๋าตอนเริ่มยืม (ไม่นับเป็นรายจ่าย/รายรับ)
        if (isNew && f.walletId.value) {
          saveTx({
            type: v.direction === 'lent' ? 'expense' : 'income',
            amount: v.principal,
            walletId: f.walletId.value,
            payee: v.person,
            note: v.direction === 'lent' ? `ให้ ${v.person} ยืม` : `ยืม ${v.person}`,
            date: v.startDate,
            excluded: true,
            loanId: saved.id,
            categoryId: L.categories(v.direction === 'lent' ? 'expense' : 'income').at(-1)?.id,
          });
        }
        close();
        if (isNew) loanSheet(saved);
      };
      sheet.querySelector('[data-delete]')?.addEventListener('click', async () => {
        if (!(await confirmBox(`ลบรายการยืมของ ${l.person}? รายการเงินเข้าออกที่บันทึกไว้ยังอยู่`, { ok: 'ลบ', danger: true }))) return;
        store.remove('loans', l.id);
        close();
      });
    },
  });
}

function loanSheet(l) {
  openSheet({
    title: `${l.person} ${l.direction === 'lent' ? 'ยืมไป' : '(เรายืม)'}`,
    body: '<div data-loan></div>',
    onMount(sheet, close) {
      const box = sheet.querySelector('[data-loan]');
      const draw = () => {
        l = store.get('loans', l.id);
        if (!l) return close();
        const i = F.loanInfo(l);
        const lent = l.direction === 'lent';
        box.innerHTML = `
          <div class="kv loan-kv">
            <div><span>เงินต้น</span><b>${money(l.principal)}</b></div>
            ${i.interest ? `<div><span>ดอกเบี้ยคงที่ ${l.rate}% ต่อเดือน</span><b>${money(i.interest)}</b></div>` : ''}
            <div><span>${i.months} งวด · งวดละ</span><b>${money(i.per)}</b></div>
            <div><span>${lent ? 'คืนแล้ว' : 'จ่ายแล้ว'} ${i.paidCount} จาก ${i.months} งวด</span><b>เหลือ ${money(i.remaining)}</b></div>
          </div>
          ${progress(i.total ? i.paid / i.total : 0)}
          ${i.done ? '<p class="all-done center">ครบแล้ว 🎉</p>' : `<p class="small muted">งวดที่ ${i.nextIndex} · ${money(i.nextAmount)} · ครบกำหนด ${relDay(i.nextDue)}</p>`}
          ${
            i.done
              ? ''
              : `<div class="btn-row">
                  <button class="btn btn-primary" data-a="pay">${lent ? 'รับคืน' : 'จ่ายคืน'} งวดที่ ${i.nextIndex}</button>
                  ${lent ? `<button class="btn" data-a="qr">${icon('scan', 18)} ทวงด้วย QR</button>` : ''}
                </div>`
          }
          <h3 class="section-label">ประวัติการ${lent ? 'รับคืน' : 'จ่ายคืน'}</h3>
          <div class="list card">${
            (l.payments || []).length
              ? l.payments
                  .map((p, n) => `<div class="row"><span class="row-text"><span class="row-title">งวดที่ ${n + 1} · ${money(p.amount)}</span><span class="row-sub">${fmtDate(p.date)}</span></span>
                    <button class="icon-btn sm" data-a="del-pay" data-pid="${p.id}" aria-label="ลบ">${icon('x', 16)}</button></div>`)
                  .join('')
              : emptyState('ยังไม่มี')
          }</div>
          <h3 class="section-label">หลักฐาน</h3>
          <div class="list card">
            ${(l.attachments || [])
              .map((a) => `<div class="row"><button class="row-main" data-a="open-att" data-att="${a.id}">${icon(a.kind === 'note' ? 'edit' : 'download', 18)}
                <span class="row-text"><span class="row-title">${esc(a.kind === 'note' ? a.text : a.name)}</span></span></button>
                <button class="icon-btn sm" data-a="del-att" data-att="${a.id}" aria-label="ลบ">${icon('x', 16)}</button></div>`)
              .join('')}
            <div class="row att-add">
              <label class="btn btn-sm">${icon('plus', 16)} แนบสลิป / รูป / PDF<input type="file" accept="image/*,application/pdf" hidden data-att-file></label>
              <button class="btn btn-sm" data-a="add-note">${icon('edit', 16)} โน้ต</button>
            </div>
          </div>
          <div class="sheet-actions"><button class="btn" data-a="edit">${icon('edit', 18)} แก้ไข</button></div>`;
        box.querySelector('[data-att-file]').onchange = async (e) => {
          const file = e.target.files[0];
          if (!file) return;
          const id = uid();
          await slips.saveImage(id, file);
          store.patch('loans', l.id, { attachments: [...(l.attachments || []), { id, kind: 'file', name: file.name, mime: file.type }] });
          slips.uploadPending();
          draw();
        };
      };
      draw();
      box.onclick = async (e) => {
        const btn = e.target.closest('[data-a]');
        if (!btn) return;
        const a = btn.dataset.a;
        const i = F.loanInfo(l);
        if (a === 'pay') return loanPaySheet(l, draw);
        if (a === 'qr') return qrSheet({ amount: i.nextAmount, title: `ทวง ${l.person} งวดที่ ${i.nextIndex}`, message: `${l.person} งวดที่ ${i.nextIndex}/${i.months} ยอด ${moneyPlain(i.nextAmount)} ครบกำหนด ${fmtDate(i.nextDue)} สแกน QR พร้อมเพย์ได้เลยนะ 🙏` });
        if (a === 'edit') {
          close();
          return editLoan(l);
        }
        if (a === 'del-pay') {
          const p = l.payments.find((x) => x.id === btn.dataset.pid);
          if (!(await confirmBox(`ลบงวด ${money(p.amount)}?`, { ok: 'ลบ', danger: true }))) return;
          store.batch(() => {
            if (p.txId) store.remove('transactions', p.txId);
            store.patch('loans', l.id, { payments: l.payments.filter((x) => x.id !== p.id) });
          });
          return draw();
        }
        if (a === 'add-note') {
          return askText('โน้ตหลักฐาน', 'เช่น ยืมไปจ่ายค่าเทอม คุยกันทาง LINE วันที่ 5', (text) => {
            store.patch('loans', l.id, { attachments: [...(store.get('loans', l.id).attachments || []), { id: uid(), kind: 'note', text }] });
            draw();
          });
        }
        if (a === 'open-att') {
          const att = l.attachments.find((x) => x.id === btn.dataset.att);
          if (att.kind === 'note') return toast(att.text);
          const url = await slips.imageUrl(att.id, att.fileId);
          return url ? open(url, '_blank') : toast('ไม่มีไฟล์ในเครื่องนี้');
        }
        if (a === 'del-att') {
          store.patch('loans', l.id, { attachments: l.attachments.filter((x) => x.id !== btn.dataset.att) });
          return draw();
        }
      };
    },
  });
}

function loanPaySheet(l, after) {
  const i = F.loanInfo(l);
  const lent = l.direction === 'lent';
  openSheet({
    title: `${lent ? 'รับคืน' : 'จ่ายคืน'} งวดที่ ${i.nextIndex}`,
    body: `<form class="form" novalidate>
      <label class="field amount-field"><span>ยอด</span><input name="amount" inputmode="decimal" value="${i.nextAmount}"></label>
      <div class="field-row">
        <label class="field"><span>${lent ? 'เข้ากระเป๋า' : 'จากกระเป๋า'}</span>${walletSelect('walletId', F.defaultWalletId(), { allowNone: true })}</label>
        <label class="field"><span>วันที่</span><input name="date" type="date" value="${today()}"></label>
      </div>
      <div class="sheet-actions"><button class="btn btn-primary grow">บันทึก</button></div>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      form.onsubmit = (e) => {
        e.preventDefault();
        const amount = parseAmount(form.elements.amount.value);
        if (!(amount > 0)) return toast('ใส่ยอดก่อน');
        const date = form.elements.date.value || today();
        let txId = null;
        if (form.elements.walletId.value) {
          txId = saveTx({
            type: lent ? 'income' : 'expense',
            amount,
            walletId: form.elements.walletId.value,
            payee: l.person,
            note: `${lent ? 'รับคืนจาก' : 'คืน'} ${l.person} งวดที่ ${i.nextIndex}`,
            date,
            excluded: true,
            loanId: l.id,
            categoryId: L.categories(lent ? 'income' : 'expense').at(-1)?.id,
          }).id;
        }
        store.patch('loans', l.id, { payments: [...(l.payments || []), { id: uid(), date, amount, txId }] });
        close();
        after?.();
        toast('บันทึกแล้ว');
      };
    },
  });
}

// ---------- หารกับเพื่อน ----------

function editSplit() {
  openSheet({
    title: 'หารกับเพื่อน',
    body: `<form class="form" novalidate>
      <label class="field"><span>ค่าอะไร</span><input name="title" placeholder="เช่น หมูกระทะ" maxlength="40" autofocus></label>
      <label class="field amount-field"><span>ยอดรวมที่เราจ่ายไปก่อน</span><input name="total" inputmode="decimal" placeholder="0"></label>
      <label class="field"><span>หารกับใครบ้าง (คั่นด้วย , หรือขึ้นบรรทัดใหม่)</span><textarea name="people" rows="2" placeholder="ต้น, มายด์, เบส"></textarea></label>
      <label class="toggle-row"><span>รวมเราด้วย<small>ปิดถ้าไม่ได้กิน/ใช้ด้วย · ยอดแต่ละคนไม่เท่ากันให้ใช้แท็บ "จ่ายแทน"</small></span><span class="switch"><input type="checkbox" name="me" checked><span></span></span></label>
      <div class="field"><span>หมวด (ส่วนของเรา)</span><div class="chips" data-cats>${categoryChips('expense', defaultSplitCategory())}</div></div>
      <div class="field-row">
        <label class="field"><span>จ่ายจาก</span>${walletSelect('walletId', F.defaultWalletId())}</label>
        <label class="field"><span>วันที่</span><input name="date" type="date" value="${today()}"></label>
      </div>
      <p class="hint" data-calc></p>
      <div class="sheet-actions"><button class="btn btn-primary grow">หาร</button></div>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      const f = form.elements;
      bindCategoryAdd(sheet);
      const read = () => {
        const total = parseAmount(f.total.value) || 0;
        const names = f.people.value.split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
        const n = names.length + (f.me.checked ? 1 : 0);
        const share = n ? Math.ceil((total / n) * 100) / 100 : 0;
        const myShare = f.me.checked ? Math.max(0, Math.round((total - share * names.length) * 100) / 100) : 0;
        return { total, names, share, myShare };
      };
      const calc = () => {
        const v = read();
        sheet.querySelector('[data-calc]').textContent = v.total && v.names.length ? `หาร ${v.names.length + (f.me.checked ? 1 : 0)} คน · คนละ ${money(v.share)}${f.me.checked ? ` · ส่วนของเรา ${money(v.myShare)}` : ''}` : '';
      };
      form.oninput = calc;
      form.onchange = calc;
      form.onsubmit = (e) => {
        e.preventDefault();
        const v = read();
        const title = f.title.value.trim() || 'หารค่าใช้จ่าย';
        if (!(v.total > 0)) return toast('ใส่ยอดรวมก่อน');
        if (!v.names.length) return toast('ใส่ชื่อเพื่อนอย่างน้อย 1 คน');
        const id = uid();
        const date = f.date.value || today();
        const walletId = f.walletId.value;
        const categoryId = form.querySelector('[name=categoryId]:checked')?.value || defaultSplitCategory();
        store.batch(() => {
          const txIds = [];
          if (v.myShare > 0) txIds.push(saveTx({ type: 'expense', amount: v.myShare, walletId, categoryId, payee: title, note: `ส่วนของเรา (หาร)`, date, splitId: id }).id);
          txIds.push(saveTx({ type: 'expense', amount: Math.round((v.total - v.myShare) * 100) / 100, walletId, categoryId, payee: title, note: 'ออกให้เพื่อนก่อน', date, excluded: true, splitId: id }).id);
          store.put('splits', { id, title, date, total: v.total, myShare: v.myShare, walletId, categoryId, txIds, people: v.names.map((name) => ({ id: uid(), name, amount: v.share, paid: false })) });
        });
        close();
        splitSheet(store.get('splits', id));
      };
    },
  });
}

function splitSheet(s) {
  openSheet({
    title: s.title,
    body: '<div data-split></div>',
    onMount(sheet, close) {
      const box = sheet.querySelector('[data-split]');
      const draw = () => {
        s = store.get('splits', s.id);
        if (!s) return close();
        const info = F.splitInfo(s);
        box.innerHTML = `
          <p class="small">${money(s.total)} · ${fmtDate(s.date)} · หาร ${s.people.length + (s.myShare ? 1 : 0)} คน${s.myShare ? ` · ส่วนของเรา ${money(s.myShare)}` : ''}</p>
          ${progress(info.owed ? info.got / info.owed : 1)}
          <p class="small muted">${info.done ? 'ได้คืนครบแล้ว 🎉' : `ได้คืนแล้ว ${money(info.got)} จาก ${money(info.owed)}`}</p>
          <div class="list card">
            ${s.people
              .map(
                (p) => `<div class="row" data-pid="${p.id}">
                  <span class="avatar" style="--c:${p.paid ? 'var(--accent)' : '#9aa1ab'}">${esc(p.name.slice(0, 1))}</span>
                  <span class="row-text"><span class="row-title">${esc(p.name)}</span><span class="row-sub">${p.paid ? 'จ่ายแล้ว' : `รอโอน ${money(p.amount)}`}</span></span>
                  ${p.paid ? '' : `<button class="icon-btn sm" data-a="qr" aria-label="QR ของ ${esc(p.name)}">${icon('scan', 18)}</button>`}
                  <button class="btn btn-sm ${p.paid ? '' : 'btn-primary'}" data-a="toggle">${p.paid ? 'ยกเลิก' : 'ได้คืนแล้ว'}</button>
                </div>`
              )
              .join('')}
          </div>
          <div class="btn-row">
            ${info.done ? '' : `<button class="btn btn-primary" data-a="share">ส่งสรุปเข้ากลุ่ม</button>`}
            <button class="btn btn-danger-ghost" data-a="delete">${icon('trash', 18)} ลบ</button>
          </div>`;
      };
      draw();
      box.onclick = async (e) => {
        const btn = e.target.closest('[data-a]');
        if (!btn) return;
        const p = s.people.find((x) => x.id === btn.closest('[data-pid]')?.dataset.pid);
        const a = btn.dataset.a;
        if (a === 'toggle') {
          store.batch(() => {
            let txId = p.txId;
            if (!p.paid) txId = saveTx({ type: 'income', amount: p.amount, walletId: F.refundWalletId(s), payee: p.name, note: `${p.name} คืนค่า${s.title}`, date: today(), excluded: true, splitId: s.id, categoryId: L.categories('income').at(-1)?.id }).id;
            else if (txId) store.remove('transactions', txId);
            store.patch('splits', s.id, { people: s.people.map((x) => (x.id === p.id ? { ...x, paid: !x.paid, txId: x.paid ? null : txId } : x)) });
          });
          return draw();
        }
        if (a === 'qr') return qrSheet({ amount: p.amount, title: `${p.name} · ${s.title}`, message: `${p.name} ค่า${s.title} ${moneyPlain(p.amount)} สแกน QR พร้อมเพย์ได้เลย 🙏` });
        if (a === 'share') {
          const waiting = s.people.filter((x) => !x.paid);
          const text = `หารค่า${s.title} ${moneyPlain(s.total)}\n${waiting.map((x) => `• ${x.name} ${moneyPlain(x.amount)}`).join('\n')}\nสแกน QR พร้อมเพย์ได้เลย 🙏`;
          const same = waiting.every((x) => x.amount === waiting[0].amount);
          if (same && store.settings().promptpay) {
            try {
              const canvas = await pp.qrCanvas(pp.payload(store.settings().promptpay, waiting[0].amount));
              const file = new File([await pp.canvasBlob(canvas)], 'promptpay.png', { type: 'image/png' });
              return shareOrCopy({ text, file });
            } catch {
              // ส่งแค่ข้อความ
            }
          }
          return shareOrCopy({ text });
        }
        if (a === 'delete') {
          if (!(await confirmBox(`ลบรายการหาร "${s.title}" และรายการเงินที่เกี่ยวข้อง?`, { ok: 'ลบ', danger: true }))) return;
          store.batch(() => {
            for (const id of [...(s.txIds || []), ...s.people.map((x) => x.txId).filter(Boolean)]) store.remove('transactions', id);
            store.remove('splits', s.id);
          });
          close();
        }
      };
    },
  });
}

// ---------- บิลประจำ (ฟอร์ม) ----------

function editBill(r, suggestion) {
  const isNew = !r;
  r ??= {
    name: suggestion?.payee || '',
    payee: suggestion?.payee || '',
    type: 'expense',
    amount: suggestion?.amount || '',
    categoryId: suggestion?.categoryId || '',
    walletId: suggestion?.walletId || F.defaultWalletId(),
    day: suggestion?.day || 1,
    startDate: today(),
    installments: null,
    auto: false,
    active: true,
  };
  openSheet({
    title: isNew ? 'เพิ่มบิลประจำ' : 'แก้ไขบิลประจำ',
    body: `<form class="form" novalidate>
      <div class="seg">
        <label><input type="radio" name="type" value="expense" ${r.type === 'expense' ? 'checked' : ''}><span>บิล / รายจ่าย</span></label>
        <label><input type="radio" name="type" value="income" ${r.type === 'income' ? 'checked' : ''}><span>รายรับประจำ</span></label>
      </div>
      <label class="field"><span>ชื่อ</span><input name="name" value="${esc(r.name)}" placeholder="เช่น ค่าผ่อนรถ, Netflix" maxlength="60" autofocus></label>
      <div class="field-row">
        <label class="field"><span data-amount-label></span><input name="amount" inputmode="decimal" value="${(r.variable ? r.base : r.amount) || ''}" placeholder="0"></label>
        <label class="field"><span>ทุกวันที่</span>
          <select name="day">${Array.from({ length: 31 }, (_, i) => `<option ${i + 1 === r.day ? 'selected' : ''}>${i + 1}</option>`).join('')}</select>
        </label>
      </div>
      <label class="field"><span>ชื่อผู้รับในสลิป (ใช้จับคู่ ถ้ามี)</span><input name="payee" value="${esc(r.payee || '')}" placeholder="เช่น NETFLIX.COM" maxlength="60"></label>
      <div class="field"><span>หมวดหมู่</span><div class="chips" data-cats>${categoryChips(r.type, r.categoryId)}</div></div>
      <div class="field-row">
        <label class="field"><span>จ่ายจาก / เข้า</span>${walletSelect('walletId', r.walletId || F.defaultWalletId())}</label>
        <label class="field"><span>ผ่อนกี่งวด (ถ้ามี)</span><input name="installments" type="number" inputmode="numeric" min="1" value="${r.installments || ''}" placeholder="ไม่จำกัด"></label>
      </div>
      <label class="field"><span>เริ่มตั้งแต่</span><input name="startDate" type="date" value="${r.startDate}"></label>
      <label class="toggle-row" data-variable><span>ยอดไม่เท่ากันทุกเดือน<small>เช่น ค่าเน็ตที่บางเดือนมีแพ็กเสริม ใส่ยอดหลักไว้ · Shopee PayLater ที่ไม่มียอดประจำ เว้นยอดหลักว่าง</small></span>
        <span class="switch"><input type="checkbox" name="variable" ${r.variable ? 'checked' : ''}><span></span></span></label>
      ${r.variable ? '<button type="button" class="btn" data-months>แก้ยอดรายเดือน / เพิ่มรายการ</button>' : ''}
      <label class="toggle-row" data-auto><span>บันทึกให้อัตโนมัติเมื่อถึงวัน<small>เหมาะกับรายการที่ตัดบัตร/ตัดบัญชีเอง ถ้าปิด แอปจะเตือนให้กด "จ่ายแล้ว"</small></span>
        <span class="switch"><input type="checkbox" name="auto" ${r.auto !== false ? 'checked' : ''}><span></span></span></label>
      <div class="sheet-actions">
        ${isNew ? '' : `<button type="button" class="btn btn-danger-ghost" data-delete>${icon('trash', 18)} ลบ</button>`}
        <button class="btn btn-primary grow">บันทึก</button>
      </div>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      const f = form.elements;
      bindCategoryAdd(sheet);
      form.querySelectorAll('[name=type]').forEach((x) => {
        x.onchange = () => {
          sheet.querySelector('[data-cats]').innerHTML = categoryChips(x.value, '');
          showVariable();
        };
      });
      // ยอดไม่คงที่บันทึกให้เองไม่ได้ ต้องรอผู้ใช้ยืนยันยอดตอนจ่าย
      const isVariable = () => f.type.value === 'expense' && f.variable.checked;
      const showVariable = () => {
        sheet.querySelector('[data-variable]').hidden = f.type.value !== 'expense';
        sheet.querySelector('[data-auto]').hidden = isVariable();
        sheet.querySelector('[data-amount-label]').textContent = isVariable() ? 'ยอดหลักทุกเดือน (ถ้ามี)' : 'ยอด';
        f.amount.placeholder = isVariable() ? 'ไม่มี' : '0';
      };
      f.variable.onchange = showVariable;
      showVariable();
      sheet.querySelector('[data-months]')?.addEventListener('click', () => {
        close();
        billMonthsSheet(r);
      });
      form.onsubmit = (e) => {
        e.preventDefault();
        const name = f.name.value.trim();
        const amount = parseAmount(f.amount.value);
        const variable = isVariable();
        if (!name) return f.name.focus();
        if (!(amount > 0) && !variable) return toast('ใส่ยอดก่อน');
        const type = f.type.value;
        const saved = store.put('recurring', {
          ...r,
          name,
          type,
          amount: amount > 0 ? amount : 0,
          variable,
          base: variable && amount > 0 ? amount : 0,
          ...(variable && r.variable && { amounts: F.amountsForBase(store.get('recurring', r.id) || r, amount > 0 ? amount : 0) }),
          payee: f.payee.value.trim(),
          categoryId: form.querySelector('[name=categoryId]:checked')?.value || L.categories(type).at(-1)?.id,
          walletId: f.walletId.value,
          day: Number(f.day.value),
          installments: parseInt(f.installments.value, 10) || null,
          startDate: f.startDate.value || today(),
          auto: !variable && f.auto.checked,
          createdAt: r.createdAt || Date.now(),
        });
        L.generateRecurring();
        close();
        toast('บันทึกแล้ว');
        if (variable && !r.variable) billMonthsSheet(saved);
      };
      sheet.querySelector('[data-delete]')?.addEventListener('click', async () => {
        if (!(await confirmBox(`ลบบิล "${r.name}"? รายการที่จ่ายไปแล้วยังอยู่`, { ok: 'ลบ', danger: true }))) return;
        store.remove('recurring', r.id);
        close();
      });
    },
  });
}

// ---------- งบ / เป้าออม ----------

// แผ่น "หมวดและงบ": ตั้งงบรายเดือน + เพิ่ม/แก้ชื่อ/เปลี่ยนสี/ลบหมวด
function editBudgets() {
  openSheet({
    title: 'หมวดและงบ',
    body: `<form class="form" novalidate>
      <p class="muted small">แตะชื่อหมวดเพื่อแก้ชื่อ เปลี่ยนสี หรือลบ · ใส่งบต่อเดือนของหมวดรายจ่าย เว้นว่างถ้าไม่ต้องการตั้งงบ</p>
      <div class="stack" data-list></div>
      <div class="sheet-actions"><button class="btn btn-primary grow">บันทึกงบ</button></div>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      const list = sheet.querySelector('[data-list]');
      const nameBtn = (c) =>
        `<button type="button" class="cat-name" data-edit="${c.id}"><i class="dot" style="background:${c.color}"></i>${esc(c.name)}${icon('edit', 14)}</button>`;
      // วาดใหม่หลังแก้หมวด โดยเก็บงบที่พิมพ์ค้างไว้ไม่ให้หาย
      const draw = () => {
        const typed = Object.fromEntries([...list.querySelectorAll('input[data-budget]')].map((i) => [i.name, i.value]));
        list.innerHTML = ['expense', 'income']
          .map(
            (type) => `<div class="cat-group">
              <div class="row-between"><b class="small">${type === 'expense' ? 'รายจ่าย' : 'รายรับ'}</b>
                <button type="button" class="link" data-new="${type}">+ เพิ่มหมวด</button></div>
              ${
                L.categories(type)
                  .map((c) =>
                    type === 'expense'
                      ? `<div class="field inline">${nameBtn(c)}<input name="${c.id}" data-budget inputmode="decimal" placeholder="—" value="${esc(typed[c.id] ?? (c.budget || ''))}" aria-label="งบ ${esc(c.name)}"></div>`
                      : `<div class="cat-line">${nameBtn(c)}</div>`
                  )
                  .join('') || '<p class="muted small">ยังไม่มีหมวด</p>'
              }
            </div>`
          )
          .join('');
      };
      draw();
      list.onclick = (e) => {
        const edit = e.target.closest('[data-edit]');
        const add = e.target.closest('[data-new]');
        if (edit) editCategory(store.get('categories', edit.dataset.edit), draw);
        else if (add) editCategory({ type: add.dataset.new }, draw);
      };
      form.onsubmit = (e) => {
        e.preventDefault();
        store.batch(() => {
          for (const input of list.querySelectorAll('input[data-budget]')) {
            const c = store.get('categories', input.name);
            if (!c) continue;
            const v = parseAmount(input.value);
            const budget = v > 0 ? v : 0;
            if (budget !== (c.budget || 0)) store.patch('categories', c.id, { budget });
          }
        });
        close();
        toast('บันทึกงบแล้ว');
      };
    },
  });
}

function askText(title, placeholder, onOk) {
  openSheet({
    title,
    body: `<form class="form" novalidate>
      <textarea name="text" rows="3" class="note-input" placeholder="${esc(placeholder)}" autofocus></textarea>
      <div class="sheet-actions"><button class="btn btn-primary grow">บันทึก</button></div>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      form.onsubmit = (e) => {
        e.preventDefault();
        const text = form.elements.text.value.trim();
        if (text) onOk(text);
        close();
      };
    },
  });
}
