// การเงินแบบ Ebbly: กระเป๋า, เหลือใช้จริง, บิลที่ใกล้ถึง, จำผู้รับ, พิมพ์ภาษาไทย, ยืม/หาร, ลดหย่อนภาษี
//
// transaction: { type: 'expense'|'income'|'transfer', amount, categoryId, walletId, toWalletId (โอน),
//                payee, note, date, status?: 'pending' (สลิปรอยืนยัน), excluded? (ยืม/หาร ไม่นับเป็นรายจ่าย),
//                recurringId?, billMonth?, loanId?, splitId?, taxTag?, slipHash?, slipFileId?,
//                items? [{ id, name, amount, categoryId }] (แยกของในบิล), goalId? (โอนของเป้าออม),
//                alloc? 'done'|'skip' (รายรับที่แบ่งแล้ว/ข้าม), allocOf? (รายการโอนที่เกิดจากการแบ่งรายรับ) }
// wallet บัตรเครดิต: { kind: 'credit', limit, cutDay, dueDay } ยอดติดลบ = ยอดค้าง · lowAt = เตือนเมื่อเหลือต่ำกว่า

import * as store from './store.js';
import { today, monthOf, addMonths, daysInMonth, pad, addDays, dayDiff, money, TH_MONTHS, TH_MONTHS_SHORT } from './utils.js';
import { categories, monthSummary, installmentIndex, txParts } from './logic.js';
import { parseQuickAdd } from './quickadd.js';

const round2 = (n) => Math.round(n * 100) / 100;
const sum = (xs) => xs.reduce((s, x) => s + x, 0);

// ---------- กระเป๋า ----------

export const wallets = () => store.all('wallets').filter((w) => !w.archived).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
export const wallet = (id) => (id ? store.get('wallets', id) : null);
export const isCredit = (w) => w?.kind === 'credit';
// กระเป๋าที่มีเงินจริง (ไม่รวมบัตรเครดิต)
export const cashWallets = () => wallets().filter((w) => !isCredit(w));
export const creditWallets = () => wallets().filter(isCredit);

// ยอดตั้งต้นใส่ ณ วันหนึ่ง: นับเฉพาะรายการหลังจากนั้น (สลิปย้อนหลังจะไม่ทำให้ยอดเพี้ยน)
const afterBalance = (t, w) => t.date > w.balanceDate || (t.date === w.balanceDate && (t.createdAt || 0) > (w.balanceSetAt || 0));

export function walletBalance(w) {
  if (w.initialBalance == null) return null;
  let b = w.initialBalance;
  for (const t of store.all('transactions')) {
    if (t.status === 'pending' || !afterBalance(t, w)) continue;
    if (t.walletId === w.id) b += t.type === 'income' ? t.amount : -t.amount;
    if (t.type === 'transfer' && t.toWalletId === w.id) b += t.amount;
  }
  return round2(b);
}

export function setWalletBalance(w, amount) {
  store.patch('wallets', w.id, { initialBalance: amount, balanceDate: today(), balanceSetAt: Date.now() });
}

// cash: ต้องเป็นกระเป๋าเงินจริง เช่น รับเงินเดือน หรือเอาเงินไปจ่ายบัตร
export function defaultWalletId({ cash = false } = {}) {
  const list = cash ? cashWallets() : wallets();
  const last = store.settings().lastWalletId;
  return (list.find((w) => w.id === last) || list[0])?.id || null;
}

// ---------- บัตรเครดิต ----------

const dayIn = (mk, day) => `${mk}-${pad(Math.min(day, daysInMonth(mk)))}`;

// owed = ยอดค้างทั้งหมด, due = ยอดของรอบที่ตัดแล้วและยังไม่ได้จ่าย, dueDate = วันครบกำหนดของรอบนั้น
export function cardInfo(w) {
  const balance = walletBalance(w) ?? 0;
  const owed = Math.max(0, -balance);
  const info = { owed, available: w.limit > 0 ? round2(w.limit + balance) : null, due: 0, dueDate: null, lastCut: null };
  if (!w.cutDay || !w.dueDay) return info;
  // รอบปิดเมื่อจบวันตัดรอบ ดังนั้นวันตัดรอบวันนี้ยังไม่นับว่าปิด
  const t = today();
  const mk = monthOf(t);
  const lastCut = dayIn(mk, w.cutDay) < t ? dayIn(mk, w.cutDay) : dayIn(addMonths(mk, -1), w.cutDay);
  const sameMonth = dayIn(monthOf(lastCut), w.dueDay);
  const dueDate = sameMonth > lastCut ? sameMonth : dayIn(addMonths(monthOf(lastCut), 1), w.dueDay);
  // ยอดตั้งต้นที่ใส่หลังวันตัดรอบ แยกไม่ได้ว่าส่วนไหนอยู่รอบใหม่ จึงนับเป็นยอดที่ต้องจ่ายทั้งหมด
  let billed = -(w.initialBalance ?? 0);
  for (const x of store.all('transactions')) {
    if (x.status === 'pending' || !afterBalance(x, w)) continue;
    const credit = (x.walletId === w.id ? (x.type === 'income' ? x.amount : -x.amount) : 0) + (x.type === 'transfer' && x.toWalletId === w.id ? x.amount : 0);
    if (x.date <= lastCut || credit > 0) billed -= credit;
  }
  return { ...info, lastCut, dueDate, due: round2(Math.max(0, Math.min(billed, owed))) };
}

// บัตรที่มียอดรอจ่าย เรียงตามวันครบกำหนด
export const cardBills = () =>
  creditWallets()
    .map((w) => ({ w, ...cardInfo(w) }))
    .filter((c) => c.due > 0)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

// ---------- เตือนเงินใกล้หมด ----------
// กระเป๋าเงิน: เทียบกับเงินที่ใช้ได้ (หักเงินออมที่กันไว้) · บัตรเครดิต: เทียบกับวงเงินที่เหลือ

export function lowWallets() {
  const reserved = reservedByWallet();
  const out = [];
  for (const w of wallets()) {
    if (!(w.lowAt > 0)) continue;
    const bal = walletBalance(w);
    const value = isCredit(w) ? cardInfo(w).available : bal == null ? null : round2(bal - (reserved.get(w.id) || 0));
    if (value != null && value < w.lowAt) out.push({ w, value });
  }
  return out;
}

// ---------- บิลประจำ ----------
// บิลที่ยอดไม่เท่ากันทุกเดือน (variable) เช่น Shopee PayLater:
// r.base = ยอดหลักทุกเดือน เช่น ค่าเน็ต (0 = ไม่มี เช่น PayLater)
// r.purchases = [{ id, name, amount (เดือนละ), months (กี่เดือน, null = จนกว่าจะยกเลิก), start: 'YYYY-MM' }] ของผ่อนหรือแพ็กเสริม
// r.amounts = { 'YYYY-MM': ส่วนที่แก้ทับ บวก/ลบจากยอดหลัก + รายการของเดือนนั้น }
// ยอดของเดือน = ยอดหลัก + รายการ + amounts, ได้ 0 = ไม่มียอดต้องจ่าย (ไม่ใช้ r.amount)

export const bills = () => store.all('recurring').filter((r) => r.active && r.type === 'expense');

export function billPaid(r, mk) {
  const id = `rec_${r.id}_${mk}`;
  if (store.get('transactions', id)) return true;
  // บิลอัตโนมัติที่ผู้ใช้ลบรายการไปแล้ว ถือว่าข้ามเดือนนั้น
  if (r.auto !== false && store.exists('transactions', id)) return true;
  return store.all('transactions').some((t) => t.recurringId === r.id && t.billMonth === mk && t.status !== 'pending');
}

// ของผ่อน/แพ็กเสริมที่อยู่ในบิลเดือนนั้น
export function installmentsIn(r, mk) {
  return (r.purchases || [])
    .map((p) => ({ p, n: monthsBetween(p.start, mk) + 1 }))
    .filter((x) => x.n >= 1 && (!x.p.months || x.n <= x.p.months));
}

const monthsBetween = (a, b) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5)) - Number(a.slice(5));
const partsSum = (r, mk) => round2((r.base || 0) + sum(installmentsIn(r, mk).map((x) => x.p.amount)));
const monthTotal = (r, mk) => Math.max(0, round2(partsSum(r, mk) + (r.amounts?.[mk] || 0)));
export const purchaseEnd = (p) => (p.months ? addMonths(p.start, p.months - 1) : '9999-12');

export function billDue(r, mk) {
  const index = installmentIndex(r, mk);
  if (!index) return null;
  const date = `${mk}-${pad(Math.min(r.day, daysInMonth(mk)))}`;
  if (date < r.startDate) return null;
  const amount = r.variable ? monthTotal(r, mk) : r.amount;
  const done = billPaid(r, mk);
  const skipped = !!r.variable && !amount && !done;
  return { r, mk, date, index, amount, paid: done || skipped, skipped };
}

// รอบบิลตั้งแต่เดือนที่ระบุไป n รอบ (ข้ามเดือนก่อนเริ่มบิล และหยุดเมื่อผ่อนครบ)
export function billRounds(r, from = monthOf(today()), n = 6) {
  const out = [];
  for (let i = 0, mk = from; i < n + 12 && out.length < n; i++, mk = addMonths(mk, 1)) {
    const b = billDue(r, mk);
    if (b) out.push(b);
  }
  return out;
}

// ใส่ยอดทั้งเดือน: { 'YYYY-MM': ตัวเลข } 0 = ไม่มียอดเดือนนั้น (เก็บเฉพาะส่วนต่างจากยอดหลักและรายการ)
export function setBillAmounts(id, totals) {
  const r = store.get('recurring', id);
  const amounts = { ...r.amounts };
  for (const [mk, total] of Object.entries(totals)) {
    const diff = round2(total - partsSum(r, mk));
    if (diff) amounts[mk] = diff;
    else delete amounts[mk];
  }
  store.patch('recurring', id, { amounts });
}

// เพิ่ม/แก้/ลบของที่ผ่อน ยอดของแต่ละเดือนเปลี่ยนตามงวด
export function setPurchases(id, purchases) {
  const next = { ...store.get('recurring', id), purchases };
  // เดือนที่เคยถูกปรับลดไว้ ส่วนลดต้องไม่เกินงวดที่เหลือ ไม่งั้นจะไปหักของชิ้นใหม่ที่เพิ่มทีหลัง
  const amounts = { ...next.amounts };
  for (const mk of Object.keys(amounts)) {
    amounts[mk] = Math.max(amounts[mk], -partsSum(next, mk));
    if (!amounts[mk]) delete amounts[mk];
  }
  store.patch('recurring', id, { purchases, amounts });
}

// เปลี่ยนยอดหลัก: เดือนที่ตั้งไว้ว่าไม่มียอดยังเป็น 0 เหมือนเดิม ไม่ใช่เหลือส่วนต่างของราคาใหม่
export function amountsForBase(r, base) {
  const next = { ...r, base };
  const amounts = {};
  for (const [mk, v] of Object.entries(r.amounts || {})) amounts[mk] = monthTotal(r, mk) ? Math.max(v, -partsSum(next, mk)) : -partsSum(next, mk);
  return Object.fromEntries(Object.entries(amounts).filter(([, v]) => v));
}

// รายการที่จ่ายบิลรอบนั้นจริง
// รอบเดียวอาจมีสองรายการ ถ้าแยกส่วนที่จ่ายแทนคนอื่นออกไป
export function billPayment(r, mk) {
  const txs = store.all('transactions').filter((t) => t.recurringId === r.id && t.billMonth === mk && t.status !== 'pending');
  return txs.length ? { amount: round2(sum(txs.map((t) => t.amount))) } : null;
}

// บิลที่ยังไม่จ่ายของเดือนนี้ (รวมที่เลยวันแล้ว) และของเดือนหน้าที่จะถึงภายใน 7 วัน
export function upcomingBills(days = 7) {
  const t = today();
  const mk = monthOf(t);
  const out = [];
  for (const r of bills()) {
    for (const m of [mk, addMonths(mk, 1)]) {
      const b = billDue(r, m);
      if (!b || b.paid) continue;
      if (m !== mk && b.date > addDays(t, days)) continue;
      out.push(b);
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

export function unpaidThisMonth() {
  const mk = monthOf(today());
  return bills()
    .map((r) => billDue(r, mk))
    .filter((b) => b && !b.paid);
}

export function payBill(r, mk, { walletId, date = today() } = {}) {
  const id = `rec_${r.id}_${mk}`;
  store.put('transactions', {
    id,
    type: 'expense',
    amount: r.amount,
    categoryId: r.categoryId,
    walletId: walletId || r.walletId || defaultWalletId(),
    payee: r.payee || '',
    note: r.name,
    date,
    recurringId: r.id,
    billMonth: mk,
    createdAt: Date.now(),
  });
}

// จับคู่สลิปกับบิลที่ยังไม่จ่าย: ชื่อผู้รับคล้ายกัน หรือยอดเท่ากัน (ต่างไม่เกิน 2%)
export function matchBill(tx) {
  if (tx.type !== 'expense' || !tx.amount) return null;
  const mk = monthOf(tx.date || today());
  const key = payeeKey(tx.payee || '');
  return (
    unpaidThisMonth().find((b) => {
      const near = Math.abs(b.amount - tx.amount) <= b.amount * 0.02;
      const bkey = payeeKey(b.r.payee || b.r.name);
      const sameName = key && bkey && (key.includes(bkey) || bkey.includes(key));
      return b.mk === mk && (sameName ? Math.abs(b.amount - tx.amount) <= b.amount * 0.15 : near && key === '');
    }) || null
  );
}

// เจอบิลประจำเอง: จ่ายผู้รับเดิม 3 เดือนติด ยอดใกล้กัน (ต่างไม่เกิน 10%) และยังไม่ได้ตั้งเป็นบิล
export function billSuggestions() {
  const dismissed = new Set(store.settings().dismissedBills || []);
  const linked = new Set(store.all('recurring').map((r) => payeeKey(r.payee || r.name)));
  const groups = new Map();
  for (const t of store.all('transactions')) {
    if (t.type !== 'expense' || t.status === 'pending' || t.excluded || t.recurringId || !t.payee) continue;
    const key = payeeKey(t.payee);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(t);
  }
  const cm = monthOf(today());
  const out = [];
  for (const [key, txs] of groups) {
    if (dismissed.has(key) || linked.has(key)) continue;
    const byMonth = new Map(txs.map((t) => [monthOf(t.date), t]));
    // 3 เดือนติดกัน จบที่เดือนนี้หรือเดือนก่อน
    const end = byMonth.has(cm) ? cm : addMonths(cm, -1);
    const months = [addMonths(end, -2), addMonths(end, -1), end];
    if (!months.every((m) => byMonth.has(m))) continue;
    const amounts = months.map((m) => byMonth.get(m).amount).sort((a, b) => a - b);
    const mid = amounts[1];
    if (amounts.some((a) => Math.abs(a - mid) > mid * 0.1)) continue;
    const last = byMonth.get(end);
    out.push({ key, payee: last.payee, amount: mid, day: Number(last.date.slice(8)), categoryId: last.categoryId, walletId: last.walletId, months: 3 });
  }
  return out;
}

export function dismissBillSuggestion(key) {
  store.setSettings({ dismissedBills: [...(store.settings().dismissedBills || []), key] });
}

// ---------- เหลือใช้จริง ----------
// รายได้ไม่แน่นอน จึงนับเป็นเดือนปฏิทิน
// ถ้าใส่ยอดตั้งต้นครบทุกกระเป๋า: เงินในกระเป๋าทั้งหมด − ยอดค้างบัตร − บิลที่ยังไม่จ่ายถึงสิ้นเดือน
// ถ้ายังไม่ได้ใส่: รายรับเดือนนี้ − ใช้ไปแล้ว − บิลที่ยังไม่จ่าย

// เงินที่กันไว้ในเป้าออม แยกตามกระเป๋าที่เก็บ (นับเฉพาะกระเป๋าที่ยังใช้อยู่)
export function reservedByWallet() {
  const active = new Set(cashWallets().map((w) => w.id));
  const map = new Map();
  for (const g of store.all('goals')) {
    if (!active.has(g.walletId) || !(g.saved > 0)) continue;
    map.set(g.walletId, round2((map.get(g.walletId) || 0) + g.saved));
  }
  return map;
}

// ยอดออมสุทธิของเดือน จากประวัติเป้าออม (ไม่นับการแก้ตัวเลขด้วยมือ)
export function savedInMonth(mk) {
  let n = 0;
  for (const g of store.all('goals')) {
    for (const h of g.history || []) if (!h.adjust && h.date.startsWith(mk)) n += h.amount;
  }
  return round2(n);
}

export function safeToSpend() {
  const t = today();
  const mk = monthOf(t);
  const s = monthSummary(mk);
  const unpaid = unpaidThisMonth();
  const billsTotal = sum(unpaid.map((b) => b.amount));
  const ws = cashWallets();
  const allSet = ws.length > 0 && ws.every((w) => w.initialBalance != null);
  const cash = allSet ? sum(ws.map(walletBalance)) : null;
  // ใช้บัตรไปแล้วคือเงินที่ต้องจ่ายคืน จึงหักยอดค้างออก (โหมดรายรับนับเป็นรายจ่ายไปแล้วตอนรูด)
  const owed = allSet ? round2(sum(creditWallets().map((w) => cardInfo(w).owed))) : 0;
  // โหมดกระเป๋า: หักเงินออมที่กันไว้ทั้งหมด, โหมดรายรับ: หักที่ออมในเดือนนี้
  const reserved = allSet ? sum([...reservedByWallet().values()]) : savedInMonth(mk);
  const left = round2(allSet ? cash - owed - billsTotal - reserved : s.income - s.expense - billsTotal - reserved);
  const daysLeft = daysInMonth(mk) - Number(t.slice(8)) + 1;
  return { mode: allSet ? 'wallets' : 'income', cash, owed, income: s.income, spent: s.expense, billsTotal, reserved, unpaid, left, daysLeft, perDay: left > 0 ? left / daysLeft : 0 };
}

// ---------- จำผู้รับ -> หมวด ----------

export const payeeKey = (s) => String(s || '').toLowerCase().replace(/^(นาย|นางสาว|นาง|น\.ส\.|ร้าน|บจก\.?|บริษัท)\s*/, '').replace(/\s+/g, ' ').trim();

export function rememberPayee(tx) {
  if (!tx.payee || tx.type === 'transfer' || tx.excluded) return;
  const key = payeeKey(tx.payee);
  if (!key) return;
  const cur = store.get('payees', `py:${key}`);
  if (cur && cur.categoryId === tx.categoryId && cur.walletId === tx.walletId) return;
  store.put('payees', { id: `py:${key}`, name: tx.payee, type: tx.type, categoryId: tx.categoryId, walletId: tx.walletId || null }, { silent: true });
}

// เดาหมวดจากคำในชื่อ (ใช้เมื่อยังไม่เคยจ่ายผู้รับคนนี้)
const KEYWORDS = [
  // ของใช้ต้องมาก่อน เพราะ "น้ำยา" "ยาสีฟัน" มีคำว่า น้ำ / ยา อยู่ด้วย
  ['c_goods', /สบู่|ยาสีฟัน|แปรงสีฟัน|ทิชชู|ทิชชู่|กระดาษชำระ|แชมพู|ครีมนวด|ผงซักฟอก|น้ำยา|ถุงขยะ|ผ้าอนามัย|โกนหนวด|ฟองน้ำ|ไม้กวาด|หลอดไฟ|น้ำหอม|ของใช้/i],
  ['c_food', /ข้าว|กาแฟ|ชา|ก๋วยเตี๋ยว|อาหาร|ขนม|น้ำ(?!มัน)|มื้อ|หมูกระทะ|ชาบู|บุฟเฟ่|pizza|kfc|mcdonald|starbucks|café|cafe|bakery|ไก่|ส้มตำ|ร้านอาหาร|grabfood|lineman|foodpanda|robinhood/i],
  ['c_transport', /bts|mrt|แท็กซี่|taxi|grab(?!food)|bolt|น้ำมัน|ทางด่วน|ค่ารถ|วินมอไซ|รถเมล์|ปตท|ptt|shell|bangchak|บางจาก|ที่จอดรถ/i],
  ['c_home', /ค่าเช่า|ค่าห้อง|คอนโด|หอพัก|ส่วนกลาง/i],
  ['c_bills', /ค่าไฟ|ค่าน้ำประปา|ค่าน้ำ|ค่าเน็ต|อินเทอร์เน็ต|ค่าโทร|ais|dtac|true(?!money)|3bb|การไฟฟ้า|การประปา|บัตรเครดิต|ประกัน/i],
  ['c_shopping', /shopee|lazada|7-?11|7-?eleven|เซเว่น|lotus|โลตัส|big ?c|makro|แม็คโคร|ช้อป|ซื้อ|ห้าง|central|เสื้อ|รองเท้า|ikea|uniqlo/i],
  ['c_health', /ยา|หมอ|คลินิก|โรงพยาบาล|รพ\.|ฟิตเนส|fitness|ทำฟัน|ตรวจสุขภาพ|วิตามิน/i],
  ['c_fun', /netflix|spotify|youtube|disney|หนัง|ดูหนัง|เกม|game|steam|คอนเสิร์ต|เที่ยว|ตั๋ว|major|sf ?cinema/i],
  ['c_edu', /คอร์ส|course|หนังสือ|เรียน|ติว|udemy|สัมมนา/i],
];
const INCOME_WORDS = /เงินเดือน|รายได้|ได้รับ|รับเงิน|รับโอน|เงินเข้า|ค่าจ้าง|โบนัส|ขายได้|ขายของ|ลูกค้าโอน|ค่าคอม|ปันผล|ดอกเบี้ยรับ|คืนเงิน/;

export function guessCategory(text, type) {
  const memory = store.get('payees', `py:${payeeKey(text)}`);
  if (memory?.categoryId && store.get('categories', memory.categoryId)) return memory.categoryId;
  const has = (id) => !!store.get('categories', id);
  if (type === 'income') {
    if (/เงินเดือน|ค่าจ้าง|โบนัส/.test(text) && has('c_salary')) return 'c_salary';
    if (/ขาย|ลูกค้า|ค่าคอม|ฟรีแลนซ์|freelance/.test(text) && has('c_side')) return 'c_side';
    return categories('income').at(-1)?.id;
  }
  return matchCategory(text) || categories('expense').at(-1)?.id;
}

// หมวดรายจ่ายจากคำในชื่อ คืน null ถ้าไม่รู้
export function matchCategory(text) {
  for (const [id, re] of KEYWORDS) if (re.test(text) && store.get('categories', id)) return id;
  return null;
}

// ของในบิล: จำว่าชื่อนี้เคยอยู่หมวดไหน
const itemKey = (name) => `it:${String(name || '').toLowerCase().replace(/\s+/g, ' ').trim()}`;

export function itemCategory(name) {
  if (!String(name || '').trim()) return null;
  const memory = store.get('payees', itemKey(name));
  if (memory?.categoryId && store.get('categories', memory.categoryId)) return memory.categoryId;
  return matchCategory(name);
}

export function rememberItems(tx) {
  for (const i of tx.items || []) {
    if (!i.name || !i.categoryId) continue;
    const id = itemKey(i.name);
    if (store.get('payees', id)?.categoryId === i.categoryId) continue;
    store.put('payees', { id, name: i.name, type: 'item', categoryId: i.categoryId }, { silent: true });
  }
}

// ---------- พิมพ์ภาษาไทย: "กาแฟ 65 ทรูมันนี่", "เงินเดือน 25000 make", "โอน 1000 kbank ไป make" ----------

const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function walletAliasRe() {
  const pairs = [];
  for (const w of wallets()) for (const a of [w.name, ...(w.aliases || [])]) if (a) pairs.push([a.toLowerCase(), w.id]);
  pairs.sort((a, b) => b[0].length - a[0].length);
  return { re: pairs.length ? new RegExp(`(${pairs.map(([a]) => reEsc(a)).join('|')})`, 'gi') : null, map: new Map(pairs) };
}

export function findWallet(text) {
  const { re, map } = walletAliasRe();
  const m = re && String(text).match(re);
  return m ? map.get(m[0].toLowerCase()) : null;
}

// "15 ธ.ค." "15/12" "วันที่ 5" "อีก 3 วัน" "2 โมง" เป็นวันเวลา ไม่ใช่จำนวนเงิน
const MONTH_NAMES = TH_MONTHS.flatMap((full, i) => {
  const short = TH_MONTHS_SHORT[i];
  return [full, short, short.replace(/\.$/, ''), short.replace(/\./g, '')];
}).map(reEsc);
const DATE_AFTER = new RegExp(`^\\s*(?:\\/\\d|:\\d|โมง|ทุ่ม|(?:${MONTH_NAMES.join('|')})(?![ก-๙]))`);
function isDateNumber(text, m) {
  const before = text.slice(0, m.index);
  const after = text.slice(m.index + m[0].length);
  return DATE_AFTER.test(after) || /(?:\d\/|\d:|วันที่\s*)$/.test(before) || (/อีก\s*$/.test(before) && /^\s*(?:วัน|สัปดาห์|อาทิตย์|เดือน)/.test(after));
}

// ตัวแปลวันที่ทำมาสำหรับแพลน จึงเลือกวันข้างหน้าเสมอ แต่การจดเงินมักย้อนหลัง
function moneyDate(p) {
  const t = today();
  const { date } = p;
  const raw = p.raws.date.at(-1);
  if (date <= t || /พรุ่งนี้|มะรืน|หน้า|อีก|สุดสัปดาห์|เสาร์\s*อาทิตย์/.test(raw)) return date;
  if (/^วันที่/.test(raw)) return monthOf(date) === monthOf(t) ? date : `${monthOf(t)}${date.slice(7)}`;
  if (!/\d/.test(raw)) return addDays(date, -7); // ชื่อวัน เช่น วันศุกร์ = ศุกร์ที่ผ่านมา
  if (/\/\d+\/|[ก-๙.]\s*\d+$/.test(raw)) return date; // ระบุปีมาแล้ว
  const back = `${Number(date.slice(0, 4)) - 1}${date.slice(4)}`;
  if (Number(back.slice(8)) > daysInMonth(monthOf(back))) return date;
  return Math.abs(dayDiff(back, t)) <= dayDiff(t, date) ? back : date;
}

// หลายรายการในครั้งเดียว: คั่นด้วยจุลภาคหรือขึ้นบรรทัดใหม่ (จุลภาคใน 1,200 ไม่นับ)
export function parseMoneyList(input) {
  return String(input)
    .replace(/(\d),(?=\d{3}(?!\d))/g, '$1\u0000')
    .split(/[\n,;]+/)
    .map((s) => s.replace(/\u0000/g, ',').trim())
    .filter(Boolean)
    .map(parseMoney);
}

export function parseMoney(input) {
  let text = ` ${input} `;
  const out = { amount: null, type: 'expense', walletId: null, toWalletId: null, date: null, payee: '', categoryId: null };

  // จำนวนเงิน: ตัวเลขที่มี บาท/฿ ก่อน ถ้าไม่มีใช้ตัวเลขสุดท้าย
  const numRe = /(?:฿\s*)?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?\s*(บาท|฿|baht|thb)?/gi;
  const nums = [...text.matchAll(numRe)].filter((m) => m[0].trim() && !isDateNumber(text, m));
  const pick = nums.find((m) => m[3] || m[0].trim().startsWith('฿')) || nums.at(-1);
  if (pick) {
    out.amount = round2(Number(pick[1].replace(/,/g, '') + (pick[2] ? `.${pick[2]}` : '')));
    text = text.slice(0, pick.index) + ' ' + text.slice(pick.index + pick[0].length);
  }

  // โอนระหว่างกระเป๋า: "kbank ไป make", "จาก kbank เข้า make"
  const { re, map } = walletAliasRe();
  if (re) {
    const src = re.source;
    const tr = new RegExp(`(?:โอน\\s*)?(?:จาก\\s*)?${src}\\s*(?:ไป|เข้า|→|->|to)\\s*${src}`, 'i');
    const m = text.match(tr);
    const named = [...text.matchAll(re)].map((x) => wallet(map.get(x[0].toLowerCase())));
    const cards = creditWallets();
    const card = named.find(isCredit) || (cards.length === 1 ? cards[0] : null);
    if (!m && card && /^\s*(?:จ่าย|ชำระ)\s*(?:ยอด|หนี้|ค่า)?\s*บัตร/.test(text)) {
      // "จ่ายบัตร ktc 5000 kbank" = โอนไปจ่ายบัตร ไม่ใช่รายจ่ายใหม่ (นับเป็นรายจ่ายตอนรูดแล้ว)
      out.type = 'transfer';
      out.walletId = named.find((w) => !isCredit(w))?.id || defaultWalletId({ cash: true });
      out.toWalletId = card.id;
      text = text.replace(re, ' ');
    } else if (m) {
      out.type = 'transfer';
      out.walletId = map.get(m[1].toLowerCase());
      out.toWalletId = map.get(m[2].toLowerCase());
      text = text.replace(m[0], ' ');
    } else {
      const w = text.match(new RegExp(src, 'i'));
      if (w) {
        out.walletId = map.get(w[0].toLowerCase());
        text = text.replace(w[0], ' ').replace(/\s(?:จ่าย)?(?:ด้วย|ผ่าน|จาก|เข้า)\s*$/, ' ');
        if (isCredit(wallet(out.walletId))) text = text.replace(/\s(?:จ่าย|รูด)(?:ด้วย)?\s*(?:บัตร)?\s*$/, ' ');
      }
    }
  }
  text = text.replace(/\s(?:จ่าย)?(?:ด้วย|ผ่าน)\s/g, ' ');

  // วันที่ (ใช้ตัวแปลเดียวกับหน้าแพลน)
  const p = parseQuickAdd(text.trim());
  if (p.date && p.raws.date.length) {
    out.date = moneyDate(p);
    text = p.title;
  }

  if (out.type !== 'transfer' && INCOME_WORDS.test(text)) out.type = 'income';
  out.payee = text.replace(/^\s*(?:โอน|จ่าย|ซื้อ)\s+/, ' ').replace(/\s+/g, ' ').trim();
  if (out.type !== 'transfer') out.categoryId = guessCategory(out.payee, out.type);
  return out;
}

// ---------- แบ่งรายรับอัตโนมัติ ----------
// เก็บเป็น record แยกในคอลเลกชัน settings (id: incomeSplit) เครื่องที่ยังเป็นรุ่นเก่าจะได้ไม่ทิ้งตอนซิงค์
// rule: { id, target: 'w:<walletId>' | 'g:<goalId>', mode: 'pct' | 'fixed', value }

const SPLIT_ID = 'incomeSplit';

export function splitTarget(target) {
  const [kind, id] = [String(target).slice(0, 1), String(target).slice(2)];
  if (kind === 'g') {
    const goal = store.get('goals', id);
    return goal && { kind: 'goal', goal, name: goal.name, color: goal.color };
  }
  const w = wallet(id);
  return w && !w.archived && !isCredit(w) ? { kind: 'wallet', wallet: w, name: w.name, color: w.color } : null;
}

export const splitRules = () => (store.get('settings', SPLIT_ID)?.rules || []).filter((r) => r.value > 0 && splitTarget(r.target));

export function saveSplitRules(rules) {
  const cur = store.get('settings', SPLIT_ID);
  // since: รายรับที่บันทึกก่อนตั้งกฎจะไม่ถูกถามย้อนหลัง
  store.put('settings', { id: SPLIT_ID, rules, since: cur?.rules?.length ? cur.since : Date.now() });
}

// เสนอว่ารายรับก้อนนี้ควรแบ่งไปไหนเท่าไหร่ ทำตามลำดับกฎและรวมกันไม่เกินยอดที่ได้
export function splitPlan(amount, walletId, rules = splitRules()) {
  let left = amount;
  const out = [];
  for (const r of rules) {
    const t = splitTarget(r.target);
    if (!t || (t.kind === 'wallet' && t.wallet.id === walletId)) continue;
    let n = r.mode === 'pct' ? (amount * r.value) / 100 : r.value;
    if (t.kind === 'goal') n = Math.min(n, Math.max(0, t.goal.target - (t.goal.saved || 0)));
    n = round2(Math.min(n, left));
    if (!(n > 0)) continue;
    left = round2(left - n);
    out.push({ rule: r, target: t, amount: n });
  }
  return out;
}

export function canSplit(tx) {
  if (tx?.type !== 'income' || tx.status === 'pending' || tx.excluded || tx.alloc || !(tx.amount > 0)) return false;
  const w = wallet(tx.walletId);
  return !!w && !w.archived && !isCredit(w) && splitPlan(tx.amount, tx.walletId).length > 0;
}

// รายรับที่ยังไม่ได้แบ่ง (รวมรายรับประจำที่แอปบันทึกให้เอง)
export function unsplitIncome() {
  const since = store.get('settings', SPLIT_ID)?.since;
  if (!since || !splitRules().length) return [];
  return store
    .all('transactions')
    .filter((t) => (t.createdAt || 0) >= since && canSplit(t))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
}

// ---------- ปฏิทินเงิน ----------

export function moneyCalendar(mk) {
  const days = new Map();
  const at = (date) => {
    if (!days.has(date)) days.set(date, { income: 0, expense: 0, txs: [], bills: [], cards: [], loans: [], advances: [] });
    return days.get(date);
  };
  for (const t of store.all('transactions')) {
    if (t.status === 'pending' || !t.date.startsWith(mk)) continue;
    const d = at(t.date);
    d.txs.push(t);
    if (t.type === 'transfer' || t.excluded) continue;
    if (t.type === 'income') d.income = round2(d.income + t.amount);
    else d.expense = round2(d.expense + t.amount);
  }
  for (const d of days.values()) d.txs.sort((a, b) => b.createdAt - a.createdAt);
  // ของที่ต้องจ่าย: ดูเฉพาะเดือนนี้และเดือนข้างหน้า
  if (mk >= monthOf(today())) {
    for (const r of bills()) {
      const b = billDue(r, mk);
      if (b && !b.paid) at(b.date).bills.push(b);
    }
  }
  for (const c of cardBills()) if (c.dueDate.startsWith(mk)) at(c.dueDate).cards.push(c);
  for (const l of store.all('loans')) {
    const i = loanInfo(l);
    if (i.nextDue?.startsWith(mk)) at(i.nextDue).loans.push({ l, ...i });
  }
  for (const s of advances()) if (s.dueDate?.startsWith(mk) && !splitInfo(s).done) at(s.dueDate).advances.push(s);
  return days;
}

// ---------- ยืม / ให้ยืม ----------
// loan: { person, direction: 'lent' (ให้ยืม) | 'borrowed' (ยืมมา), principal, rate (% ต่อเดือน แบบคงที่),
//         months, startDate, dueDay, note, payments: [{id, date, amount, txId}], attachments: [{id, kind, name, text}] }

export function loanInfo(l) {
  const months = Math.max(1, l.months || 1);
  const interest = round2((l.principal * (l.rate || 0) * months) / 100);
  const total = round2(l.principal + interest);
  const per = Math.ceil(total / months);
  const paid = round2(sum((l.payments || []).map((p) => p.amount)));
  const remaining = Math.max(0, round2(total - paid));
  const paidCount = remaining <= 0 ? months : Math.min(months, Math.floor((paid + 0.005) / per));
  const nextIndex = remaining > 0 ? paidCount + 1 : null;
  const nextAmount = remaining > 0 ? Math.min(per, remaining) : 0;
  let nextDue = null;
  if (nextIndex) {
    const first = addMonths(monthOf(l.startDate), l.dueDay && l.dueDay < Number(l.startDate.slice(8)) ? 1 : 0);
    const m = addMonths(first, nextIndex - 1);
    nextDue = `${m}-${pad(Math.min(l.dueDay || Number(l.startDate.slice(8)), daysInMonth(m)))}`;
  }
  return { months, interest, total, per, paid, remaining, paidCount, nextIndex, nextAmount, nextDue, done: remaining <= 0 };
}

// ---------- หารกับเพื่อน ----------
// split: { title, date, total, myShare, people: [{id, name, amount, paid, txId}], walletId, categoryId, txIds: [] }

// จ่ายแทนก่อนเก็บทีหลัง: { kind: 'advance', dueDate (วันนัดเก็บ, มีหรือไม่มีก็ได้), myShare (0 = จ่ายแทนทั้งยอด),
//                        txIds: [รายการส่วนที่จ่ายแทน, รายการส่วนของเรา (ถ้ามี)],
//                        origin: { payee, note, items, taxTag } ถ้าเปลี่ยนมาจากรายจ่าย/สลิปที่จดไว้ ใช้ตอนเปลี่ยนกลับ,
//                        people: [{ ..., payments: [{id, date, amount, txId}] }] } แต่ละคนยอดไม่เท่ากันได้ คืนบางส่วนได้
export const isAdvance = (s) => s?.kind === 'advance';

// เงินที่ได้คืนจากคนนี้แล้ว / ที่ยังค้าง
export const personGot = (p) => (p.payments?.length ? round2(sum(p.payments.map((x) => x.amount))) : p.paid ? p.amount : 0);
export const personLeft = (p) => Math.max(0, round2(p.amount - personGot(p)));

export function splitInfo(s) {
  const others = s.people || [];
  const owed = round2(sum(others.map((p) => p.amount)));
  const got = round2(sum(others.map(personGot)));
  return { owed, got, waiting: round2(owed - got), done: got >= owed };
}

// รายการจ่ายแทน: ที่ยังเก็บไม่ครบขึ้นก่อน เรียงตามวันนัดเก็บ
export function advances() {
  return store
    .all('splits')
    .filter(isAdvance)
    .sort((a, b) => splitInfo(a).done - splitInfo(b).done || (a.dueDate || '9999').localeCompare(b.dueDate || '9999') || b.date.localeCompare(a.date));
}

// ถึงวันนัดเก็บแล้วหรือใกล้ถึง
export const advancesDue = (days = 7) => advances().filter((s) => s.dueDate && s.dueDate <= addDays(today(), days) && !splitInfo(s).done);

// เงินที่ได้คืนเข้ากระเป๋าเดิมที่จ่ายไป แต่ถ้าจ่ายด้วยบัตรเครดิตต้องเข้ากระเป๋าเงินจริง
export function refundWalletId(s) {
  return cashWallets().some((w) => w.id === s.walletId) ? s.walletId : defaultWalletId({ cash: true });
}

// ---------- ลดหย่อนภาษี ----------

export const TAX_TAGS = { esg: 'ThaiESG / กองทุนลดหย่อน', insurance: 'ประกันชีวิต / สุขภาพ', donation: 'เงินบริจาค', other: 'ลดหย่อนอื่นๆ' };

export function taxSummary(year) {
  const txs = store.all('transactions').filter((t) => t.taxTag && t.status !== 'pending' && t.date.startsWith(String(year)));
  const totals = Object.fromEntries(Object.keys(TAX_TAGS).map((k) => [k, 0]));
  for (const t of txs) totals[t.taxTag] = round2((totals[t.taxTag] || 0) + t.amount);
  return { totals, txs: txs.sort((a, b) => b.date.localeCompare(a.date)) };
}

// ---------- ส่งออก CSV (เปิดใน Excel ภาษาไทยได้) ----------

export function transactionsCsv() {
  const typeName = { expense: 'รายจ่าย', income: 'รายรับ', transfer: 'โอน' };
  const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [['วันที่', 'ประเภท', 'จำนวนเงิน', 'หมวด', 'กระเป๋า', 'ไปกระเป๋า', 'ผู้รับ/ผู้จ่าย', 'โน้ต', 'ลดหย่อนภาษี', 'ไม่นับเป็นรายจ่าย', 'ของที่ซื้อ']];
  const txs = store.all('transactions').filter((t) => t.status !== 'pending').sort((a, b) => a.date.localeCompare(b.date));
  for (const t of txs) {
    for (const p of txParts(t)) rows.push([
      t.date,
      typeName[t.type] || t.type,
      p.amount,
      store.get('categories', p.categoryId)?.name || '',
      wallet(t.walletId)?.name || '',
      wallet(t.toWalletId)?.name || '',
      t.payee || '',
      t.note || '',
      t.taxTag ? TAX_TAGS[t.taxTag] : '',
      t.excluded ? 'ใช่' : '',
      p.name || (p.rest ? 'ส่วนที่เหลือของบิล' : ''),
    ]);
  }
  return '﻿' + rows.map((r) => r.map(cell).join(',')).join('\r\n');
}

export const fmtBalance = (w) => {
  if (isCredit(w)) return `ค้าง ${money(cardInfo(w).owed)}`;
  const b = walletBalance(w);
  return b == null ? 'ตั้งยอด' : money(b);
};
