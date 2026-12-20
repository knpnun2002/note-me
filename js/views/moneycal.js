// ปฏิทินเงินรายเดือน: แต่ละวันจ่าย/รับเท่าไหร่ และวันไหนมีบิล บัตร หรือเงินยืมครบกำหนด

import * as F from '../finance.js';
import { esc, today, pad, weekday, daysInMonth, relDay, money, TH_DAYS_SHORT } from '../utils.js';
import { isHidden } from '../privacy.js';
import { icon, emptyState } from '../ui.js';
import { advanceRow } from './advance.js';

// ตัวเลขในช่องต้องสั้น: 12,345 แสดงเป็น 12.3k
const short = (n) => {
  if (isHidden()) return '•••';
  const v = Math.round(n);
  if (v < 10000) return v.toLocaleString('en-US');
  return v < 999500 ? `${(v / 1000).toFixed(v < 99950 ? 1 : 0).replace(/\.0$/, '')}k` : `${(v / 1e6).toFixed(1).replace(/\.0$/, '')}M`;
};

const EMPTY = { income: 0, expense: 0, txs: [], bills: [], cards: [], loans: [], advances: [] };

export function moneyCal(mk, selected, { txRow, billRow }) {
  const days = F.moneyCalendar(mk);
  const t = today();
  const lead = (weekday(`${mk}-01`) + 6) % 7; // สัปดาห์เริ่มวันจันทร์
  const cells = Array.from({ length: daysInMonth(mk) }, (_, i) => {
    const date = `${mk}-${pad(i + 1)}`;
    const d = days.get(date) || EMPTY;
    const due = d.bills.length + d.cards.length + d.loans.length + d.advances.length;
    const label = [relDay(date), d.expense && `จ่าย ${money(d.expense)}`, d.income && `รับ ${money(d.income)}`, due && `ครบกำหนด ${due} รายการ`].filter(Boolean).join(' ');
    return `<button class="mcal-day ${date === t ? 'today' : ''} ${date === selected ? 'sel' : ''} ${date > t ? 'future' : ''}" data-act="cal-day" data-date="${date}" aria-pressed="${date === selected}" aria-label="${esc(label)}">
      <span class="d">${i + 1}${due ? '<i class="due"></i>' : ''}</span>
      ${d.expense ? `<span class="out">${short(d.expense)}</span>` : ''}
      ${d.income ? `<span class="in">+${short(d.income)}</span>` : ''}
    </button>`;
  }).join('');

  return `<div class="card mcal">
      ${[1, 2, 3, 4, 5, 6, 0].map((n) => `<span class="mcal-dow">${TH_DAYS_SHORT[n]}</span>`).join('')}
      ${lead ? `<span style="grid-column:span ${lead}"></span>` : ''}${cells}
    </div>
    <div class="cal-legend"><span><b class="mcal-out">123</b> จ่าย</span><span><b class="income">+123</b> รับ</span><span><i class="due"></i>ครบกำหนดจ่าย/รับคืน</span></div>
    ${dayDetail(selected, days.get(selected) || EMPTY, { txRow, billRow })}`;
}

function dayDetail(date, d, { txRow, billRow }) {
  const sums = [d.expense && `จ่าย ${money(d.expense)}`, d.income && `รับ ${money(d.income)}`].filter(Boolean).join(' · ');
  const due = [...d.cards.map(cardRow), ...d.bills.map(billRow), ...d.loans.map(loanRow), ...d.advances.map(advanceRow)];
  return `<div class="section-label row-between"><span>${relDay(date)}</span><span class="muted">${sums}</span></div>
    ${due.length ? `<div class="list card">${due.join('')}</div>` : ''}
    ${d.txs.length ? `<div class="list card">${d.txs.map(txRow).join('')}</div>` : due.length ? '' : `<div class="card">${emptyState('ไม่มีรายการ')}</div>`}
    ${date <= today() ? `<button class="btn cal-add" data-act="add">${icon('plus', 18)} เพิ่มรายการ ${relDay(date)}</button>` : ''}`;
}

// แถวบัตรเครดิตที่รอจ่าย ใช้ในหน้าภาพรวมด้วย
export function cardRow(c) {
  const late = c.dueDate < today();
  return `<div class="row" data-id="${c.w.id}">
    <button class="row-main" data-act="wallet">
      <span class="swatch" style="--c:${c.w.color}"></span>
      <span class="row-text"><span class="row-title">จ่ายบัตร ${esc(c.w.name)}</span>
      <span class="row-sub ${late ? 'warn' : ''}">${late ? 'เลยกำหนด' : 'ครบกำหนด'} ${relDay(c.dueDate)}</span></span>
      <span class="amount">${money(c.due)}</span>
    </button>
    <button class="btn btn-sm" data-act="pay-card">บันทึกจ่าย</button>
  </div>`;
}

const loanRow = (x) => `<button class="row" data-act="loan" data-id="${x.l.id}">
  <span class="swatch" style="--c:#8b5cf6"></span>
  <span class="row-text"><span class="row-title">${x.l.direction === 'lent' ? `${esc(x.l.person)} ต้องคืน` : `คืนเงิน ${esc(x.l.person)}`}</span>
  <span class="row-sub">งวด ${x.nextIndex}/${x.months}</span></span>
  <span class="amount">${money(x.nextAmount)}</span>
</button>`;
