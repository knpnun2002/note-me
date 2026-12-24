// เรียนโปรแกรมวันละตัว: เช็กลิสต์ โปรแกรมของวันนี้ รอบทบทวน และควิซจากการ์ดที่จดไว้
//
// เก็บไว้ในการ์ดโปรแกรมเอง ไม่แยก collection ใหม่ (เครื่องที่ยังเป็นรุ่นเก่าทิ้ง collection ที่ไม่รู้จักตอนซิงค์)
//   menu:  ชื่อกลุ่มเมนูที่โปรแกรมนี้อยู่
//   study: { level: 'deep' | 'lite' | 'none', ticks: { what, flow, real, tell: วันที่ติ๊ก }, say: ประโยคที่เล่าเอง,
//            pick: วันที่เลือกมาเรียน, done: วันที่เรียนครบ, step (ผ่านมาแล้วกี่รอบ), due (วันทบทวนถัดไป, '' = จบแล้ว), last, right, wrong }

import * as store from './store.js';
import * as W from './work.js';
import { STEPS } from './learn.js';
import { inlineText } from './blocks.js';
import { today, addDays, weekday } from './utils.js';

export const LEVELS = { deep: 'เรียนละเอียด', lite: 'แค่รู้จัก', none: 'ไม่ต้องเรียน' };
export const TICKS = {
  what: 'รู้ว่าใช้ทำอะไร ใครใช้',
  flow: 'รู้ว่าข้อมูลมาจากไหน ไปไหนต่อ',
  real: 'เปิดของจริงดูแล้ว',
  tell: 'เล่าเองได้ 1 ประโยค',
};
// จันทร์ - พฤหัส เรียนละเอียดวันละตัว วันศุกร์ดูตัวที่แค่รู้จักรวดเดียวหลายตัว เสาร์ - อาทิตย์ พัก
const LITE_PER_DAY = 5;
const LITE_DAY = 5;

const of = (p) => p.study || {};

// ยังไม่เคยเลือก: โปรแกรมต้องเรียน ส่วนไฟล์ ฐานข้อมูล แผนก ฯลฯ ไม่นับ
export const levelOf = (p) => of(p).level || (W.kindOf(p) === 'program' ? 'deep' : 'none');
export const needOf = (p) => (levelOf(p) === 'lite' ? ['what'] : Object.keys(TICKS));
export const ticked = (p, k) => !!of(p).ticks?.[k];
export const tickCount = (p) => needOf(p).filter((k) => ticked(p, k)).length;
export const isDone = (p) => !!of(p).done;
export const list = () => W.programs().filter((p) => levelOf(p) !== 'none');

export function progress() {
  const all = list();
  const left = all.filter((p) => !isDone(p));
  let deep = left.filter((p) => levelOf(p) === 'deep').length;
  let lite = left.length - deep;
  let weeks = 0;
  for (; deep > 0 || lite > 0; weeks++)
    for (let day = 1; day <= 5; day++) {
      if (lite > 0 && (day === LITE_DAY || deep <= 0)) lite -= LITE_PER_DAY;
      else deep--;
    }
  return { total: all.length, done: all.length - left.length, left: left.length, weeks };
}

// ---------- ติ๊ก ----------

// ติ๊กครบตามระดับ = เรียนแล้ว เริ่มนับรอบทบทวน (แค่รู้จักไม่ต้องทบทวน) เอาติ๊กออก = ยังเรียนไม่จบ
function save(p, change, opts) {
  const study = { ...of(p), ...change };
  const next = { ...p, study };
  const full = needOf(next).every((k) => study.ticks?.[k]);
  if (full && !study.done) Object.assign(study, { done: today(), step: 0 });
  if (!full) Object.assign(study, { done: '', due: '', step: 0 });
  else if (levelOf(next) === 'lite') study.due = '';
  else if (study.due === undefined || (!study.due && !study.step)) study.due = addDays(today(), STEPS[0]);
  store.patch('programs', p.id, { study }, opts);
  return !!study.done && !isDone(p);
}

// คืน true เมื่อติ๊กนี้ทำให้เรียนครบ
export function tick(id, k, on, opts) {
  const p = store.get('programs', id);
  if (!p) return false;
  return save(p, { ticks: { ...of(p).ticks, [k]: on ? today() : '' } }, opts);
}

// เขียนประโยคของตัวเอง = เล่าได้แล้ว ติ๊กให้เลย (typing: ยังพิมพ์ไม่จบ เก็บข้อความไว้ก่อน ยังไม่ติ๊ก)
export function setSay(id, text, { typing = false } = {}) {
  const p = store.get('programs', id);
  if (!p) return false;
  const say = text.trim();
  const mark = !typing && !!say && !ticked(p, 'tell');
  if (say === (of(p).say || '') && !mark) return false;
  return save(p, { say, ...(mark ? { ticks: { ...of(p).ticks, tell: today() } } : {}) }, { silent: true });
}

export function setLevel(id, level) {
  const p = store.get('programs', id);
  if (p) save(p, { level });
}

// เลือกตัวนี้มาเรียนวันนี้ แทนตัวที่เลือกไว้ก่อน
export function pick(id) {
  const p = store.get('programs', id);
  if (!p) return;
  store.batch(() => {
    for (const o of list()) if (o.id !== id && of(o).pick === today()) store.patch('programs', o.id, { study: { ...of(o), pick: '' } });
    store.patch('programs', id, { study: { ...of(p), pick: today() } });
  });
}

// ---------- โปรแกรมของวันนี้ ----------

const isLite = (p) => levelOf(p) === 'lite';

// ตัวที่เริ่มไว้แล้วมาก่อน เรียนละเอียดก่อนแค่รู้จัก แล้วค่อยเอาตัวที่จดเนื้อหาไว้แล้ว
const byTurn = (a, b) =>
  !!tickCount(b) - !!tickCount(a) ||
  (of(b).pick || '').localeCompare(of(a).pick || '') ||
  isLite(a) - isLite(b) ||
  W.isBlankCard(a) - W.isBlankCard(b) ||
  a.name.localeCompare(b.name, 'th', { numeric: true });

export const waiting = () => list().filter((p) => !isDone(p)).sort(byTurn);

export const isLiteDay = () => weekday(today()) === LITE_DAY;

// now: ตัวที่ต้องเรียนวันนี้  batch: ชุดที่แค่รู้จักของวันนี้ (มีอย่างใดอย่างหนึ่ง ไม่มีทั้งคู่ = วันนี้เรียนแล้ว หรือครบหมดแล้ว)
// done: ที่เรียนจบวันนี้  ขาดไปกี่วันก็ไม่ค้าง ตัวเดิมเลื่อนมาเป็นของวันนี้
export function todays() {
  const t = today();
  const done = list().filter((p) => of(p).done === t);
  const left = waiting();
  const deep = left.filter((p) => !isLite(p));
  const seen = done.filter(isLite);
  let now = left.find((p) => of(p).pick === t) || null;
  let batch = [];
  if (!now && (isLiteDay() ? left.length > deep.length || seen.length : !deep.length)) {
    const more = left.filter(isLite).slice(0, Math.max(0, LITE_PER_DAY - seen.length));
    // ติ๊กแล้วยังอยู่ที่เดิมในรายการ จนกว่าจะครบชุด
    if (more.length) batch = [...seen, ...more].sort((a, b) => W.isBlankCard(a) - W.isBlankCard(b) || a.name.localeCompare(b.name, 'th', { numeric: true }));
  } else if (!now && done.length === seen.length) now = deep[0] || null;
  return { now, batch, done, next: left.find((p) => p !== now && !batch.includes(p)) || null };
}

// ลิงก์เปิดโปรแกรมจริง เอาจากช่อง "เปิดที่ไหน"
export const linkOf = (p) => (p.where || '').match(/https?:\/\/[^\s"'<>()]+/i)?.[0].replace(/[.,;:]+$/, '') || '';

export const isRestDay = () => [0, 6].includes(weekday(today()));

// ---------- ทบทวน ----------

export const due = () => list().filter((p) => of(p).due && of(p).due <= today()).sort((a, b) => of(a).due.localeCompare(of(b).due));
export const roundText = (p) => `ครบ ${STEPS[of(p).step || 0]} วัน`;

// จำได้ = ไปรอบถัดไป, ยังไม่แม่น = เริ่มนับใหม่พรุ่งนี้
export function reviewed(id, ok) {
  const p = store.get('programs', id);
  if (!p) return;
  const step = ok ? (of(p).step || 0) + 1 : 0;
  store.patch('programs', id, { study: { ...of(p), step, due: step >= STEPS.length ? '' : addDays(today(), STEPS[step]), last: today() } }, { silent: true });
}

// มีอะไรให้ทายไหม
export const canGuess = (p) => !!(p.does || of(p).say || W.incoming(p.id).length || W.outgoing(p).length);

// ---------- ควิซ ----------

const shuffle = (a) => {
  const out = [...a];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

export const doesLine = (p) => inlineText((p.does || '').trim().split('\n')[0].replace(/^[-•*]\s*/, ''));

// คำอธิบายที่มีชื่อโปรแกรมอยู่ในตัวเฉลยตัวเอง ปิดชื่อไว้ก่อน
function hideName(text, name) {
  const words = name.split(/[\s()[\]/:&—–,-]+/).filter((w) => w.length > 2);
  return words.reduce((t, w) => t.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '____'), text);
}

// ถูกได้ข้อเดียว: ตัวลวงต้องไม่ใช่คำตอบที่ถูกอีกข้อ และชื่อต้องไม่ซ้ำกัน
function choices(right, pool, bad) {
  const names = new Set([right.name]);
  const wrong = shuffle(pool).filter((o) => o.id !== right.id && !bad.has(o.id) && !names.has(o.name) && names.add(o.name)).slice(0, 3);
  return wrong.length ? shuffle([right, ...wrong]).map((o) => ({ id: o.id, text: `${W.nodeIcon(o)} ${o.name}` })) : null;
}

function question(p, cards) {
  const some = (l) => l[Math.floor(Math.random() * l.length)];
  const uniq = (l) => [...new Map(l.map((x) => [x.node.id, x.node])).values()];
  const linked = (ask, nodes, pool) => {
    if (!nodes.length) return null;
    const right = some(nodes);
    const opts = choices(right, pool, new Set([p.id, ...nodes.map((n) => n.id)]));
    return opts && { program: p, ask, prompt: `${W.nodeIcon(p)} ${p.name}`, answer: right.id, choices: opts };
  };
  const things = cards.filter((o) => W.kindOf(o) !== 'person');
  const makers = [
    () => {
      const text = hideName(doesLine(p), p.name).slice(0, 160);
      const same = new Set(cards.filter((o) => o.id !== p.id && doesLine(o) === doesLine(p)).map((o) => o.id));
      const opts = text.replace(/_/g, '').trim() && choices(p, things.filter((o) => W.kindOf(o) === W.kindOf(p)), same);
      return opts && { program: p, ask: 'โปรแกรมไหนใช้ทำแบบนี้', prompt: text, answer: p.id, choices: opts };
    },
    () => linked('ส่งข้อมูลต่อไปที่ไหน', uniq(W.outgoing(p)), things),
    () => linked('รับข้อมูลมาจากไหน', uniq(W.incoming(p.id)), things),
    () => linked('แผนกไหนใช้โปรแกรมนี้', uniq(W.usersOf(p)), W.departments()),
  ];
  for (const make of shuffle(makers)) {
    const q = make();
    if (q) return q;
  }
  return null;
}

// ตัวที่ตอบผิดบ่อยออกบ่อยกว่า ถามเฉพาะตัวที่จดเนื้อหาไว้แล้ว
export function makeQuiz(n = 8) {
  const cards = W.programs();
  const weight = (p) => 1 + (of(p).wrong ? (of(p).wrong / (of(p).wrong + (of(p).right || 0))) * 6 : of(p).right ? 0 : 2);
  const ranked = list()
    .filter((p) => !W.isBlankCard(p) || W.outgoing(p).length || W.incoming(p.id).length)
    .map((p) => ({ p, k: Math.random() ** (1 / weight(p)) }))
    .sort((a, b) => b.k - a.k);
  const out = [];
  const asked = new Set();
  // มีไม่กี่ตัว: วนถามซ้ำได้ แต่ไม่ใช่โจทย์เดิม
  for (let round = 0; round < 3 && out.length < n; round++)
    for (const { p } of ranked) {
      const q = question(p, cards);
      const key = q && `${p.id}:${q.ask}`;
      if (!q || asked.has(key)) continue;
      asked.add(key);
      out.push(q);
      if (out.length >= n) break;
    }
  return out;
}

export function recordAnswer(id, ok) {
  const p = store.get('programs', id);
  if (!p) return;
  const k = ok ? 'right' : 'wrong';
  store.patch('programs', id, { study: { ...of(p), [k]: (of(p)[k] || 0) + 1 } }, { silent: true });
}

// ---------- วางรายชื่อทีเดียวหลายตัว ----------

const squash = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');

// "# กลุ่ม" หรือ "กลุ่ม:" ตามด้วยชื่อบรรทัดละตัว คืน [{ menu, name, card, sure }]
// card = การ์ดที่มีอยู่แล้ว sure = ชื่อตรงกันเลย (ไม่ sure = แค่คล้าย ให้ผู้ใช้ตัดสิน)
export function parseNames(text) {
  const cards = W.programs().filter((p) => W.kindOf(p) !== 'person');
  const out = [];
  const seen = new Set();
  let menu = '';
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = inlineText(raw).trim();
    if (!line) continue;
    const head = line.match(/^#+\s*(.+?)\s*:?$/) || line.match(/^(.+?)\s*[:：]$/);
    if (head) {
      menu = head[1].trim();
      continue;
    }
    const name = line.replace(/^(?:[-•*]|\d{1,3}[.)])\s*/, '').replace(/^\[[ xX]?\]\s*/, '').trim().slice(0, 60);
    const key = squash(name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const same = cards.find((p) => squash(p.name) === key);
    const near = same || (key.length > 3 && cards.find((p) => squash(p.name).length > 3 && (squash(p.name).includes(key) || key.includes(squash(p.name)))));
    out.push({ menu, name, card: near ? near.id : '', sure: !!same });
  }
  return out;
}

// rows: [{ name, menu, to }] to = id การ์ดเดิม | 'new' | '' (ไม่เอา)  คืนจำนวนการ์ดที่สร้างใหม่
export function addNames(rows) {
  let made = 0;
  store.batch(() => {
    for (const r of rows) {
      if (!r.to) continue;
      const card = r.to === 'new' ? W.addStub(r.name, 'program') : store.get('programs', r.to);
      if (!card) continue;
      if (r.to === 'new') made++;
      if (r.menu && card.menu !== r.menu) store.patch('programs', card.id, { menu: r.menu });
    }
  });
  return made;
}

// จัดตามกลุ่มเมนู ตัวที่ไม่ได้บอกกลุ่มอยู่ท้ายสุด
export function byMenu(cards) {
  const groups = new Map();
  for (const p of cards) groups.set(p.menu || '', [...(groups.get(p.menu || '') || []), p]);
  return [...groups].sort(([a], [b]) => !a - !b || a.localeCompare(b, 'th'));
}
