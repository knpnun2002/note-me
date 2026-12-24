// คลังความรู้: แปลงสรุปจาก Claude / Gemini เป็นโน้ต, ทบทวนตามรอบ และติ๊กกิจวัตรให้เอง
//
// subject:   { name, icon, color, style, needsCheck, aliases: [], claude, gemini (ลิงก์ห้องเรียน), areaId? }
// knowledge: { title, icon, subjectId, body (รูปแบบใน blocks.js), cards: [{ q, a, at }], source: 'claude'|'gemini'|'self',
//              checked, date, createdAt, step (ผ่านมาแล้วกี่รอบ), due (วันทบทวนถัดไป, '' = จบแล้ว) }
// session:   { kind: 'study'|'focus', date, minutes, subjectId?, taskId?, title, at }

import * as store from './store.js';
import * as L from './logic.js';
import * as B from './blocks.js';
import { today, addDays } from './utils.js';

export const STEPS = [1, 3, 7, 14];
export const SOURCES = { claude: 'Claude', gemini: 'Gemini', self: 'จดเอง' };

export const subjects = () => store.all('subjects').sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
export const GENERAL = { id: '', name: 'ทั่วไป', icon: '💡', color: '#64748b' };
export const subjectOf = (id) => (id && store.get('subjects', id)) || GENERAL;
export const notes = () => store.all('knowledge').sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

// วิชาของโน้ต ถ้าวิชานั้นถูกลบไปแล้วนับเป็นทั่วไป
export const subjectIdOf = (n) => (store.get('subjects', n.subjectId) ? n.subjectId : '');

// จำนวนเรื่องของแต่ละวิชา: Map(id -> จำนวน)
export function noteCounts() {
  const out = new Map();
  for (const n of notes()) out.set(subjectIdOf(n), (out.get(subjectIdOf(n)) || 0) + 1);
  return out;
}

// วิชาที่ปักไว้แถวหน้าในคลังความรู้ เก็บเป็น record แยกในคอลเลกชัน settings (id ว่าง = ทั่วไป)
const PINS_ID = 'subjectPins';
export const pinnedSubjects = () => (store.get('settings', PINS_ID)?.ids || []).filter((id) => !id || store.get('subjects', id));
export function togglePin(id) {
  const cur = pinnedSubjects();
  store.put('settings', { id: PINS_ID, ids: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] });
}

// ทุกวิชารวมทั่วไป ตัวที่ปักมาก่อนตามลำดับที่ปัก ที่เหลือเรียงตามเดิม
export function subjectsByPin() {
  const all = [...subjects(), GENERAL];
  const pins = pinnedSubjects();
  return [...pins.map((id) => all.find((s) => s.id === id)), ...all.filter((s) => !pins.includes(s.id))];
}

// ---------- คำสั่งสำเร็จรูปสำหรับวางใน Claude Project / Gemini Gem ----------

const EXTRA = {
  marketing: ['ตัวอย่างจริง', 'เอาไปใช้กับงาน'],
  language: ['คำแปล', 'ตัวอย่าง', 'จุดที่มักใช้ผิด'],
  stock: ['ตัวอย่าง', 'ข้อมูล ณ วันที่', 'แหล่งอ้างอิง'],
  tax: ['ตัวเลขสำคัญ', 'ปีภาษี', 'แหล่งอ้างอิง'],
  general: ['ตัวอย่าง'],
};

// คำสั่งเดียวใช้ได้ทุกวิชา: AI เลือกหมวดเอง และจดด้วยเครื่องหมายสีที่ blocks.js อ่านออก
export function studyPrompt() {
  const list = [...subjects(), { ...GENERAL, style: 'general' }];
  return [
    'เมื่อฉันพิมพ์ว่า "สรุปลง Note Me" ให้สรุปสิ่งที่เราเพิ่งคุยกัน เหมือนจดโน้ตสีสันให้อ่านแล้วจำง่าย ตามกติกานี้เท่านั้น',
    '',
    'กติกา',
    '- ใส่ทั้งหมดในกล่องโค้ดเดียว ให้ฉันคัดลอกได้ในครั้งเดียว',
    '- หลายหัวข้อ ให้ขึ้นต้น [NOTE ME] ใหม่ทุกหัวข้อ',
    `- หมวด ให้เลือกหนึ่งจาก: ${list.map((s) => s.name).join(', ')}`,
    '- เนื้อหาทั้งหมดอยู่ระหว่างบรรทัด "สรุป:" กับ "คำถามทบทวน:"',
    '- ภาษาไทย สั้น เข้าใจง่าย บรรทัดละหนึ่งความคิด',
    '- ไม่แน่ใจหรืออาจเปลี่ยนตามเวลา ให้บอกตรงๆ ห้ามเดาตัวเลขหรือแหล่งอ้างอิง',
    '- มีคำถามทบทวน 1–3 ข้อต่อหัวข้อ เขียนคำถามคู่กับคำตอบทีละข้อ',
    '',
    'วิธีจดให้มีสี (พิมพ์เครื่องหมายตามนี้เป๊ะๆ)',
    '- หัวข้อย่อย: # ตามด้วยอีโมจิ เช่น # 🎯 ใจความหลัก',
    '- รายการ: ขึ้นต้นด้วย -',
    '- คำสำคัญ: {{bg-yellow|คำ}}',
    '- ตัวเลข สูตร วันที่: {{bg-sky|ตัวเลข}}',
    '- จุดที่มักพลาด: {{red|ข้อความ}}',
    '- ของที่เป็นชุด ให้คนละสี: {{bg-pink|ก}} {{bg-lime|ข}} {{bg-purple|ค}}',
    '- กล่องจำ: >{yellow 🧠} เคล็ดลับจำ',
    '- กล่องตัวอย่าง: >{green ✏️} ตัวอย่างจริง',
    '- กล่องระวัง: >{red ⚠️} ข้อควรระวัง',
    '- ไฮไลต์เฉพาะคำสั้นๆ ไม่ใช่ทั้งประโยค',
    '- อย่าวางกล่องติดกัน ให้มีหัวข้อหรือรายการคั่น',
    '',
    'เพิ่มตามหมวด (ใส่เป็นหัวข้อย่อยในสรุป)',
    ...list.map((s) => `- ${s.name}: ${(EXTRA[s.style] || EXTRA.general).join(', ')}`),
    '',
    '[NOTE ME]',
    'หัวข้อ: ',
    'หมวด: ',
    'สรุป: ',
    'คำถามทบทวน: ',
    'คำตอบ: ',
  ].join('\n');
}

// ---------- แยกข้อความที่วาง ----------

const LABELS = [
  ['title', ['หัวข้อ', 'ชื่อเรื่อง', 'title', 'topic']],
  ['subject', ['หมวด', 'วิชา', 'category', 'subject']],
  ['body', ['สรุป', 'เนื้อหา', 'summary']],
  ['q', ['คำถามทบทวน', 'คำถาม', 'ถาม', 'question', 'q']],
  ['a', ['คำตอบ', 'เฉลย', 'ตอบ', 'answer', 'a']],
  // หัวข้อย่อยที่เก็บต่อท้ายเนื้อหาพร้อมชื่อ
  ['extra', [...new Set(Object.values(EXTRA).flat()), 'ตัวอย่างการใช้', 'ข้อควรระวัง', 'อ้างอิง', 'แหล่งที่มา', 'หมายเหตุ']],
];
const LABEL_OF = new Map(LABELS.flatMap(([key, names]) => names.map((n) => [n.toLowerCase(), key])));
const NAMES = [...LABEL_OF.keys()].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const LABEL_RE = new RegExp(`^(${NAMES.join('|')})\\s*(?:ที่|ข้อ)?\\s*[\\d๐-๙]*\\s*[:：]\\s*(.*)$`, 'i');

// ข้อความหลังชื่อช่อง โดยเก็บตัวหนาในเนื้อหาไว้ ("**สรุป:** ราคา **ขาย**" เหลือ "ราคา **ขาย**")
function valueOf(raw) {
  const v = raw.slice(raw.search(/[:：]/) + 1).replace(/__/g, '').trim();
  if (v.split('**').length % 2) return v;
  // เครื่องหมายที่เหลือค้างจากชื่อช่อง
  return (v.startsWith('**') ? v.slice(2) : v.replace(/\*\*(?!.*\*\*)/, '')).trim();
}

// ตัดเครื่องหมาย markdown รอบชื่อช่อง เช่น "- **หัวข้อ:** xxx"
const cleanLine = (line) => line.replace(/^[\s>#*\-•]+(?=\S)/, '').replace(/\*\*|__/g, '').trim();

function parseBlock(text) {
  const out = { title: '', subject: '', body: [], cards: [] };
  let cur = null;
  let found = 0;
  for (const raw of text.split('\n')) {
    const m = cleanLine(raw).match(LABEL_RE);
    if (m) {
      found++;
      const key = LABEL_OF.get(m[1].toLowerCase());
      const value = key === 'title' || key === 'subject' ? m[2].trim() : valueOf(raw);
      cur = key;
      if (key === 'title' || key === 'subject') out[key] = value;
      else if (key === 'body') value && out.body.push(value);
      else if (key === 'extra') {
        out.body.push(`**${m[1]}:**${value ? ` ${value}` : ''}`);
        cur = 'body';
      } else if (key === 'q') out.cards.push({ q: value, a: '' });
      else if (key === 'a') {
        if (!out.cards.length) out.cards.push({ q: '', a: '' });
        // คำตอบมาเรียงกันหลังคำถามหลายข้อ: ใส่ให้ข้อแรกที่ยังไม่มีคำตอบ
        const card = out.cards.find((c) => !c.a) || out.cards[out.cards.length - 1];
        card.a = value;
        out.last = card;
      }
      continue;
    }
    const line = raw.replace(/__/g, '').trimEnd();
    if (!line.trim()) {
      if (cur === 'body' && out.body.length) out.body.push('');
      continue;
    }
    if (cur === 'title' || cur === 'subject') out[cur] = `${out[cur]} ${line.replace(/\*\*/g, '')}`.trim();
    else if (cur === 'q') {
      const c = out.cards[out.cards.length - 1];
      c.q = [c.q, line.trim()].filter(Boolean).join('\n');
    } else if (cur === 'a') out.last.a = [out.last.a, line.trim()].filter(Boolean).join('\n');
    else out.body.push(line);
  }
  const body = B.tidy(out.body.join('\n').replace(/\n{3,}/g, '\n\n').trim());
  const cards = out.cards.map((c) => ({ q: c.q.trim(), a: c.a.trim() })).filter((c) => c.q && c.a);
  // คำถามที่ไม่มีคำตอบ (หรือกลับกัน) ไม่ทิ้ง เก็บไว้ในเนื้อหาแทน
  const loose = out.cards.filter((c) => !(c.q.trim() && c.a.trim()) && (c.q + c.a).trim()).map((c) => `คำถามที่ยังไม่ครบ: ${c.q || c.a}`);
  return { title: out.title, subject: out.subject, body: [body, ...loose].filter(Boolean).join('\n'), cards, found };
}

export function matchSubject(name) {
  const n = String(name || '').toLowerCase().trim();
  if (!n) return '';
  const names = (s) => [s.name, ...(s.aliases || [])].map((x) => x.toLowerCase());
  const list = subjects();
  return (list.find((s) => names(s).includes(n)) || list.find((s) => names(s).some((x) => x.length > 1 && (n.includes(x) || x.includes(n)))))?.id || '';
}

// คืนรายการโน้ตที่แยกได้ structured = false คืออ่านหัวข้อไม่ออก เก็บข้อความทั้งก้อนไว้ให้แก้เอง
export function parseNotes(input, fallbackSubject = '') {
  const text = String(input || '').replace(/\r/g, '').replace(/^\s*```.*$/gm, '').trim();
  if (!text) return [];
  const marker = /^[\s>#*\-]*\[?\s*NOTE\s*ME\s*\]?[\s*]*$/gim;
  // ข้อความก่อน [NOTE ME] อันแรกเป็นคำเกริ่นของ AI ไม่ต้องเก็บ
  const pieces = marker.test(text) ? text.split(marker).slice(1) : [text];
  const out = [];
  for (const piece of pieces) {
    if (!piece.trim()) continue;
    const p = parseBlock(piece);
    const structured = p.found > 0 && !!p.title;
    if (structured) out.push({ title: p.title, subjectId: matchSubject(p.subject) || fallbackSubject, body: p.body, cards: p.cards, structured });
    else {
      const first = cleanLine(piece.trim().split('\n')[0]).slice(0, 80);
      out.push({ title: first, subjectId: matchSubject(p.subject) || fallbackSubject, body: B.tidy(piece.trim()), cards: p.cards, structured });
    }
  }
  return out;
}

export const sameNote = (n) => {
  const body = B.plain(n.body);
  return notes().find((x) => x.title === n.title && (x.subjectId || '') === (n.subjectId || '') && B.plain(x.body) === body);
};

// ชื่อที่แสดง: ยังไม่ได้ใส่หัวข้อ ใช้บรรทัดแรกของเนื้อหา
export const titleOf = (n) => n.title || B.plain(n.body).split('\n')[0].slice(0, 80) || n.cards?.[0]?.q || 'ไม่มีหัวข้อ';

export function addNote(n, opts) {
  const date = today();
  return store.put('knowledge', {
    ...n,
    checked: !subjectOf(n.subjectId).needsCheck,
    date,
    step: 0,
    due: addDays(date, STEPS[0]),
    createdAt: n.createdAt || Date.now(),
  }, opts);
}

// ---------- ทบทวน ----------

export const dueNotes = () => notes().filter((n) => n.due && n.due <= today()).sort((a, b) => a.due.localeCompare(b.due));
// ไม่มีคำถาม (หรือยังเขียนไม่ครบคู่): ใช้หัวข้อเป็นคำถาม เนื้อหาเป็นคำตอบ
export const cardsOf = (n) => {
  const ready = (n.cards || []).filter((c) => c.q && c.a);
  return ready.length ? ready : [{ q: titleOf(n), a: n.body || '(ยังไม่มีเนื้อหา)' }];
};

// จำได้ = ไปรอบถัดไป, จำไม่ได้ = เริ่มนับใหม่พรุ่งนี้
export function reviewed(id, ok) {
  const n = store.get('knowledge', id);
  if (!n) return;
  const step = ok ? (n.step || 0) + 1 : 0;
  store.patch('knowledge', id, { step, due: step >= STEPS.length ? '' : addDays(today(), STEPS[step]), lastReview: today() });
}

// ---------- กิจวัตรที่ติ๊กเอง ----------

export const AUTO = {
  study: 'บันทึกการเรียนหรือความรู้ใหม่',
  review: 'ทบทวนความรู้ครบของวันนั้น',
  quiz: 'ทำควิซสินค้าจบ',
  focus: 'จับเวลาโฟกัสจบ',
};

// คืนชื่อกิจวัตรที่เพิ่งติ๊กให้
export function autoTick(kind, date = today()) {
  const ticked = [];
  for (const h of L.activeHabits()) {
    if (h.auto !== kind || !L.isActiveOn(h, date) || L.isDone(h, date)) continue;
    L.setLog(h, date, h.type === 'count' ? L.logValue(h, date) + 1 : 1);
    if (L.isDone(h, date)) ticked.push(h.name);
  }
  return ticked;
}

// ---------- เวลาเรียน / โฟกัส ----------

export function addSession(fields) {
  const at = Date.now();
  return store.put('sessions', { date: today(), minutes: 0, at, ...fields });
}

export function sessionsBetween(from, to, kind) {
  return store.all('sessions').filter((s) => s.date >= from && s.date <= to && (!kind || s.kind === kind));
}

export const minutesOf = (list) => list.reduce((n, s) => n + (s.minutes || 0), 0);

export function fmtMinutes(m) {
  if (m < 60) return `${m} นาที`;
  const h = Math.floor(m / 60);
  return `${h} ชม.${m % 60 ? ` ${m % 60} นาที` : ''}`;
}

export function subjectStats(id) {
  const list = store.all('sessions').filter((s) => s.kind === 'study' && (s.subjectId || '') === id);
  const last = list.map((s) => s.date).sort().pop() || '';
  return { times: list.length, minutes: minutesOf(list), last, notes: notes().filter((n) => (n.subjectId || '') === id).length };
}
