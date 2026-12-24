// สรุปโปรแกรมจาก AI (เช่น ZCode): คำสั่งให้ AI สรุปตามแบบฟอร์ม และตัวแยกคำตอบลงหัวข้อของการ์ดโปรแกรม
//
// AI ไม่ได้ทำตามแบบเป๊ะทุกครั้ง ตัวแยกจึงยืดหยุ่น: ระดับหัวข้อไม่ตรง เขียนเป็นจุดแทนหัวข้อย่อย ฯลฯ
// อะไรที่ไม่รู้ว่าควรอยู่ช่องไหน เก็บไว้ใน extra (ไปต่อท้ายช่องจดเพิ่ม) ไม่ทิ้ง

import * as store from './store.js';
import * as W from './work.js';
import * as B from './blocks.js';

// ---------- คำสั่งให้ AI ----------

const FIRST = 'ช่วยอ่านโค้ด แล้วสรุปโปรแกรมนี้ให้คนที่ไม่ใช่โปรแกรมเมอร์อ่านเข้าใจ';
const NAMES_MAX = 60; // แนบรายชื่อการ์ดไม่เกินนี้ คำสั่งจะได้ไม่ยาวเกินไป

const RULES = `กติกา
- อ่านอย่างเดียว ห้ามแก้ไฟล์ ห้ามสร้างไฟล์ ห้ามรันโปรแกรม ห้ามต่อฐานข้อมูล
- สรุปจากสิ่งที่เจอจริงเท่านั้น ห้ามเดา ข้อไหนไม่เจอให้เว้นว่างไว้ แล้วใส่เป็นคำถามในหัวข้อสุดท้าย
- ห้ามใส่รหัสผ่าน API key connection string หรือข้อมูลส่วนตัวของลูกค้า
- ภาษาไทยง่ายๆ บรรทัดละหนึ่งเรื่อง ศัพท์เทคนิคให้แปลในวงเล็บ
- ชื่อปุ่มและเมนู ให้เขียนตรงกับในโปรแกรม
- ไฮไลต์คำสำคัญแบบ {{bg-yellow|คำ}} และตัวเลขแบบ {{bg-sky|ตัวเลข}} เฉพาะคำสั้นๆ
- ห้ามใช้ตาราง markdown
- ตอบในกล่องโค้ดเดียว ตามแบบฟอร์มข้างล่าง ห้ามเปลี่ยนชื่อหัวข้อ

ความยาว
- ตาราง: เลือกเฉพาะตารางหลักที่ต้องรู้ ไม่เกิน 10 ตาราง ที่เหลือใส่แค่ชื่อในบรรทัด "ตารางอื่นที่ใช้ด้วย"
- ห้ามใส่ไฟล์โค้ด (.py .js .html) ในหัวข้อตาราง
- ช่องสำคัญ: ไม่เกิน 5 ช่องต่อตาราง
- "ข้อมูลอะไร" ไม่เกิน 40 ตัวอักษร รายละเอียดให้ไปใส่ในบรรทัด "มาจากส่วนไหน" หรือ "ออกจากส่วนไหน"
- วิธีใช้: ไม่เกิน 12 ขั้น

ต้นทางและปลายทาง
- ใส่เฉพาะระบบ ไฟล์ หรือฐานข้อมูลอื่น
- ห้ามใส่หน้าจอของโปรแกรมนี้เอง และห้ามใส่คนที่กดใช้`;

const FORM = `แบบฟอร์ม (หัวข้อที่มี ## ให้ทำซ้ำตามจำนวนรายการ)

[NOTE ME PROGRAM]
ชื่อโปรแกรม:
ไอคอน: (อิโมจิ 1 ตัวที่เห็นแล้วนึกถึงโปรแกรมนี้)
ใช้ทำอะไร: (หนึ่งประโยค)
เปิดที่ไหน: (ลิงก์เต็ม ถ้าเจอ)

# 💡 โปรแกรมนี้คืออะไร
- (แก้ปัญหาอะไร ถ้าไม่มีจะลำบากตรงไหน 3-5 บรรทัด)

# 🗄️ ข้อมูลและตาราง
- ฐานข้อมูลที่ใช้:
- เก็บข้อมูลยังไง:
- ตารางอื่นที่ใช้ด้วย: (ชื่อ, ชื่อ, ชื่อ)
## (ชื่อตารางหลัก)
- เก็บอะไร: (หนึ่งแถวคืออะไร)
- ช่องสำคัญ: (ชื่อช่อง = ความหมาย)
- โปรแกรมทำอะไรกับตารางนี้: (อ่าน / เพิ่ม / แก้ไข / ลบ)
- เชื่อมกับตารางไหน:

# 📥 รับข้อมูลจาก
## (ชื่อต้นทาง)
- ชนิด: (โปรแกรม / ไฟล์ / ฐานข้อมูล / ระบบภายนอก)
- ข้อมูลอะไร:
- แผนกไหนส่งมา:
- มาจากส่วนไหน:
- มายังไง: (อัตโนมัติ / ไฟล์ / คัดลอกวาง / อีเมล / คนคีย์)
- บ่อยแค่ไหน:

# 📤 ส่งข้อมูลไปที่
## (ชื่อปลายทาง)
- ชนิด:
- ข้อมูลอะไร:
- แผนกไหนรับไปทำต่อ:
- เอาไปทำอะไรต่อ:
- ออกจากส่วนไหน:
- ไปยังไง:
- บ่อยแค่ไหน:

# 📋 วิธีใช้ทีละขั้น
1. (กดอะไร ตรงไหน แล้วจะเห็นอะไร)
2. (ถ้าขั้นนี้ต้องไปทำต่อที่โปรแกรมอื่น ให้ลงท้ายด้วย → ชื่อโปรแกรม)

# 🧮 การคำนวณ
## (ชื่อสิ่งที่คำนวณ)
- คิดเพื่ออะไร:
- สูตร: (เขียนเป็นภาษาคน)
- ตัวอย่าง: (สมมติตัวเลขง่ายๆ เช่น 100 ชิ้น แล้วคิดให้ดูทีละขั้น)
- เห็นผลที่หน้าไหน:
- อยู่ในโค้ดตรงไหน:

# 👥 ใครใช้
## (ชื่อแผนก ถ้าไม่รู้ ไม่ต้องใส่หัวข้อนี้)
- ตำแหน่ง:
- ใช้ทำอะไร:

# ❓ ยังไม่แน่ใจ ต้องถามคนใช้จริง
- [ ] (คำถามที่เอาไปถามได้เลย)`;

// name: โปรแกรมที่จะให้สรุป  ชื่อการ์ดที่มีอยู่แนบไปด้วย AI จะได้ใช้ชื่อเดิม ไม่ตั้งชื่อใหม่ให้ของที่มีแล้ว
export function programPrompt(name) {
  const mine = aliasesOf(name).map(squash).filter((a) => a.length > 3);
  const cards = W.programs().filter((p) => p.name !== W.NO_NAME);
  const ready = (p) => !W.isBlankCard(p) || W.incoming(p.id).length > 0 || W.outgoing(p).length > 0;
  const others = cards
    // การ์ดเปล่าที่มีชื่อโปรแกรมนี้อยู่ในตัว (เช่น "หน้าเว็บ …") คือส่วนหนึ่งของมันเอง ไม่ใช่ต้นทางหรือปลายทาง
    .filter((p) => W.kindOf(p) !== 'person' && !isCalled(p.name, name) && !(p.stub && mine.some((a) => squash(p.name).includes(a))))
    .sort((a, b) => ready(b) - ready(a))
    .slice(0, NAMES_MAX)
    .map((p) => p.name);
  const depts = cards.filter((p) => W.kindOf(p) === 'person').map((p) => p.name);
  return [
    FIRST,
    `โปรแกรมที่ให้สรุป: ${name}\nอ่านเฉพาะไฟล์ที่เกี่ยวกับโปรแกรมนี้ โปรแกรมอื่นในโฟลเดอร์เดียวกันไม่ต้องสรุป`,
    [
      RULES,
      others.length && `- ถ้าเป็นตัวเดียวกับในรายชื่อนี้ ให้ใช้ชื่อนี้ตรงตัว: ${others.join(', ')}`,
      depts.length && `- แผนกที่มีอยู่แล้ว: ${depts.join(', ')}`,
    ]
      .filter(Boolean)
      .join('\n'),
    FORM,
  ].join('\n\n');
}
// วางคำสั่งแทนคำตอบ (คัดลอกผิดอัน) รวมถึงคำสั่งรุ่นก่อนที่อาจคัดลอกค้างไว้
export const isPrompt = (text) => [FIRST, 'ช่วยอ่านโค้ดและไฟล์ทั้งหมดในโฟลเดอร์นี้'].some((t) => String(text).includes(t));

// ---------- อ่านทีละบรรทัด ----------

// บรรทัดคำอธิบายในแบบฟอร์มที่ AI ลอกกลับมาทั้งบรรทัด ไม่ใช่คำตอบ
const TEMPLATE = new Set(FORM.split('\n').map((l) => l.trim()).filter((l) => /\(.+\)/.test(l) || /^\d\. .*→/.test(l)));

// \uFE0F ตามหลังอิโมจิบางตัว (🗄️ 🗺️) นับเป็นเครื่องหมายเสริมตัวอักษร ต้องตัดเอง
const squash = (s) => B.inlineText(s).replace(/[^\p{L}\p{M}\p{N}]|[\uFE00-\uFE0F\u20E3]/gu, '').toLowerCase();
export const sameName = (a, b) => !!squash(a) && squash(a) === squash(b);
// ชื่อที่ใช้เรียกได้: ชื่อเต็ม ชื่อที่ไม่มีวงเล็บ และชื่อเมนูในวงเล็บ เช่น "ระบบขาย (เมนู: Sales)"
const aliasesOf = (name) => [name, name.replace(/\s*[(（][^)）]*[)）]\s*/g, ' ').trim(), ...[...name.matchAll(/[(（]\s*เมนู\s*[:：]?\s*([^)）]+)[)）]/g)].map((m) => m[1].trim())].filter(Boolean);
// ชื่อหนึ่งเป็นชื่อเรียกของอีกชื่อ (ถ้าวงเล็บต่างกันทั้งคู่ ถือว่าคนละตัว)
export const isCalled = (a, b) => aliasesOf(a).some((x) => sameName(x, b)) || aliasesOf(b).some((x) => sameName(x, a));

// ชื่อหัวข้อ: exact = ตรงตามแบบ, loose = คำที่พอเดาได้ (ใช้กับหัวข้อระดับบนสุดเท่านั้น)
const SECTIONS = [
  ['outs', 'ส่งข้อมูลไปที่', /ส่งข้อมูล|ส่งไปที่|ส่งต่อ/],
  ['ins', 'รับข้อมูลจาก', /รับข้อมูล|รับจาก/],
  ['calc', 'การคำนวณ', /คำนวณ/],
  ['steps', 'วิธีใช้ทีละขั้น', /วิธีใช้|วิธีการใช้|ขั้นตอน/],
  ['flow', 'เส้นทางข้อมูลทั้งหมด', /เส้นทาง|แผนผัง|flow/i],
  ['users', 'ใครใช้', /ใครใช้|ผู้ใช้|ใครเป็นผู้/],
  ['asks', 'ยังไม่แน่ใจ ต้องถามคนใช้จริง', /ไม่แน่ใจ|ต้องถาม|ต้องไปถาม/],
  ['issues', 'ปัญหาที่เคยเจอและวิธีแก้', /ปัญหา/],
  ['about', 'โปรแกรมนี้คืออะไร', /คืออะไร/],
  ['data', 'ข้อมูลและตาราง', /ตาราง|ฐานข้อมูล/],
];
const exactOf = (s) => SECTIONS.find(([, name]) => squash(name) === squash(s))?.[0] || '';
const looseOf = (s) => exactOf(s) || SECTIONS.find(([, , re]) => re.test(B.inlineText(s)))?.[0] || '';
const HAS_ITEMS = new Set(['ins', 'outs', 'calc', 'data', 'users']);

const HEAD = /^\s{0,3}(#{1,6})\s+(.+?)\s*#*$/;
const BULLET = /^(\s*)(?:[-*•]\s+(?:\[[ xX]?\]\s*)?|\d{1,3}[.)]\s+)/;

// ชื่อที่ AI ใส่เครื่องหมายครอบมา เช่น `Products`, **POS**, 1. Orders
const nameOf = (s) => B.inlineText(s).replace(/[`*]/g, '').replace(/^\d{1,2}[.)]\s+/, '').trim();
const strip = (s) => s.replace(BULLET, '').trim();

// "- ป้าย: ค่า" คืน null ถ้าไม่ใช่ (ลิงก์ http:// และประโยคยาวที่มี : ไม่นับ)
function pair(line) {
  const s = strip(line).replace(/^\*\*(.+?)\*\*/, '$1');
  const m = s.match(/^([^:：]{1,45}?)\s*[:：](?!\/\/)\s*(.*)$/);
  return m ? { key: nameOf(m[1]), value: m[2].replace(/^\*\*\s*/, '').trim() } : null;
}

const NONE = /^(ไม่พบ(ในโค้ด|ข้อมูล)?|ไม่มี|ไม่ระบุ|ไม่ทราบ|ไม่แน่ใจ|[-–—]+|n\/?a|none)\.?$/i;
// "ไม่พบในโค้ด (ไม่ระบุแผนก)" ก็คือไม่รู้เหมือนกัน เอาไปตั้งเป็นชื่อการ์ดหรือตำแหน่งไม่ได้
const NONE_NAME = /^(ไม่(พบ|มี|ระบุ|ทราบ|แน่ใจ|รู้)|[-–—]+$|(n\/?a|none|unknown)\b)/i;
const isName = (v) => {
  const s = B.inlineText(v).replace(/`/g, '').trim().replace(/^\((.*)\)$/, '$1').trim();
  return !!s && !NONE_NAME.test(s);
};
// ค่าที่แปลว่า "ไม่รู้" ไม่ต้องลงช่อง (คำถามอยู่ในหัวข้อสุดท้ายแล้ว)
const known = (v) => {
  const s = B.inlineText(v).replace(/`/g, '').trim();
  return NONE.test(s.replace(/^\((.*)\)$/, '$1').trim()) ? '' : s;
};

// แบ่งด้วยจุลภาค ยกเว้นที่อยู่ในวงเล็บ marks: ตัวอักษรที่ใช้แบ่ง
function commas(v, marks = ',') {
  const out = [''];
  let deep = 0;
  for (const c of v) {
    if ('(（'.includes(c)) deep++;
    if (')）'.includes(c)) deep--;
    if (marks.includes(c) && deep <= 0) out.push('');
    else out[out.length - 1] += c;
  }
  return out.map((x) => x.trim()).filter(Boolean);
}
const words = (v) => commas(v.replace(/\s+และ\s*(?![^(（]*[)）])/g, ','), ',،、/');

// หัวข้อย่อย (ตาราง ต้นทาง แผนก ฯลฯ) แต่ละอันมีบรรทัดของตัวเอง pre = บรรทัดก่อนหัวข้อย่อยแรก
function split(lines) {
  const pre = [];
  const items = [];
  for (const l of lines) {
    if (l.head) items.push({ name: nameOf(l.head), lines: [] });
    else (items.length ? items[items.length - 1].lines : pre).push(l.text);
  }
  return { pre, items };
}

// ---------- แปลงแต่ละหัวข้อ ----------

const LINK_KEYS = [
  ['kind', /ชนิด|ประเภท/],
  ['who', /แผนก|ฝ่าย|ใคร/],
  ['next', /ทำอะไรต่อ|ทำต่อ|ใช้ทำอะไร/],
  ['part', /ส่วนไหน|จากไหน/],
  ['how', /ยังไง|อย่างไร|วิธี/],
  ['when', /บ่อย|เมื่อไ|ความถี่/],
  ['label', /^(ส่ง|รับ)?ข้อมูล$|ข้อมูลอะไร|ข้อมูลที่/],
];
const USER_KEYS = [
  ['roles', /ตำแหน่ง/],
  ['use', /ทำอะไร|หน้าที่/],
];
const keyOf = (list, key) => list.find(([, re]) => re.test(key))?.[0] || '';

const KIND_WORDS = [
  ['db', /ฐานข้อมูล|ตาราง|database|sql/i],
  ['file', /ไฟล์|ชีต|excel|csv|sheet|file/i],
  ['outside', /ภายนอก|เว็บ|api|web/i],
  ['paper', /คีย์|เอกสาร|กระดาษ/],
  ['person', /แผนก|ฝ่าย|ทีม|^คน|บุคคล/],
  ['program', /โปรแกรม|ระบบ|แอป/],
];
const kindFrom = (text, name) => KIND_WORDS.find(([, re]) => re.test(text))?.[0] || W.guessKind(name);

function howFrom(v) {
  if (/^(ไฟล์|export|import)/i.test(v) && v.length < 24) return W.HOW[1];
  if (/^(อีเมล|แชต|แชท)$/.test(v)) return W.HOW[3];
  return v;
}

// รายการที่เป็น ## ชื่อ + "- ป้าย: ค่า" ถ้า AI เขียนเป็นจุดอย่างเดียว ("- POS: ยอดขาย") ก็อ่านได้ first = ช่องที่ค่าหลังชื่อไปลง
// lost: AI บอกว่าไม่รู้ชื่อ ไม่สร้างการ์ดให้ แต่เรื่องอื่นที่เขียนไว้ใต้ชื่อนั้น (ใน rest) ต้องไม่หาย
function records(lines, keys, first) {
  const { pre, items } = split(lines);
  const out = [];
  const read = (rec, text) => {
    const p = pair(text);
    const k = p && keyOf(keys, p.key);
    if (k) {
      rec.last = k;
      if (known(p.value)) rec[k] = [rec[k], known(p.value)].filter(Boolean).join(', ');
    } else if (rec.last && known(strip(text)) && /^\s{2,}/.test(text)) {
      // ค่าที่ขึ้นบรรทัดใหม่ใต้ป้าย
      rec[rec.last] = [rec[rec.last], known(strip(text))].filter(Boolean).join(', ');
    } else if (known(strip(text))) rec.rest.push(text);
  };
  let cur = null;
  for (const text of pre) {
    const p = pair(text);
    if (cur && p && keyOf(keys, p.key)) {
      if (!cur.lost) read(cur, text);
      else if (known(p.value)) cur.rest.push(text);
      continue;
    }
    const name = nameOf(p ? p.key : strip(text));
    if (!BULLET.test(text)) continue;
    if (!isName(name)) {
      cur = { name, lost: true, rest: known(name) || (p && known(p.value)) ? [`- ${strip(text)}`] : [] };
      out.push(cur);
      continue;
    }
    cur = { name, rest: [] };
    if (p && known(p.value)) cur[first] = known(p.value);
    out.push(cur);
  }
  for (const it of items) {
    if (!isName(it.name)) {
      const told = it.lines.filter((l) => known(pair(l)?.value ?? strip(l)));
      const hint = it.name.match(/[(（](.+)[)）]/)?.[1];
      if (hint && isName(hint)) told.unshift(`- ${hint}`);
      if (told.length) out.push({ name: it.name, lost: true, rest: told });
      continue;
    }
    const rec = { name: it.name, rest: [] };
    it.lines.forEach((l) => read(rec, l));
    out.push(rec);
  }
  return out;
}

const OPS = { อ่าน: 'sky', เพิ่ม: 'lime', แก้ไข: 'yellow', แก้: 'yellow', ลบ: 'red' };

// ตารางและการคำนวณ: จัดให้อ่านง่าย ชื่อเป็นหัวข้อย่อย ป้ายเป็นตัวหนา ตัวอย่างอยู่ในกล่องสีเขียว
function pretty(lines, special) {
  const { pre, items } = split(lines);
  const out = [];
  const body = (list) => {
    let box = false; // บรรทัดเยื้องที่ตามหลังตัวอย่าง อยู่ในกล่องเดียวกัน
    for (const [i, text] of list.entries()) {
      const p = pair(text);
      if (p && !/^\s{2,}/.test(text)) {
        box = false;
        // ป้ายที่ไม่มีค่า และไม่มีบรรทัดย่อยตามมา ไม่ต้องแสดง
        if (!p.value && !/^\s{2,}\S/.test(list[i + 1] || '')) continue;
        const done = special(p, out);
        if (done) {
          box = done === 'box';
          continue;
        }
        out.push(`**${p.key}:** ${p.value}`.trim());
      } else if (box) out.push(`>{green ✏️} ${strip(text)}`);
      else out.push(text.replace(/^\s+/, (s) => (s.length >= 2 ? '' : s)));
    }
  };
  body(pre);
  for (const it of items) {
    out.push(`## ${it.name}`);
    body(it.lines);
  }
  return out.join('\n').trim();
}

const dataText = (lines) =>
  pretty(lines, ({ key, value }, out) => {
    if (/ทำอะไรกับ/.test(key)) {
      const ops = words(B.inlineText(value));
      if (!ops.length || !ops.every((o) => OPS[o])) return false;
      out.push(`**โปรแกรมนี้:** ${ops.map((o) => `{{bg-${OPS[o]}|${o}}}`).join(' ')}`);
      return true;
    }
    if (/ช่อง|คอลัมน์|field/i.test(key)) {
      const cols = commas(value);
      if (cols.length < 2) return false;
      out.push(`**${key}:**`, ...cols.map((c) => `- ${c}`));
      return true;
    }
    return false;
  });

const calcText = (lines) =>
  pretty(lines, ({ key, value }, out) => {
    if (/ตัวอย่าง/.test(key)) {
      out.push(`>{green ✏️} **ตัวอย่าง:** ${value}`.trim());
      return 'box';
    }
    if (/ในโค้ด/.test(key) && !value.includes('}}')) {
      if (known(value)) out.push(`{{gray|${key}: ${value.replace(/[`*]/g, '')}}}`);
      return true;
    }
    return false;
  });

// ทีละข้อ บรรทัดย่อยต่อท้ายข้อของมัน หัวข้อย่อยนำหน้าข้อถัดไป to = ชื่อการ์ดที่ข้อนี้พาไป (เฉพาะชื่อที่รู้จัก)
function stepsFrom(lines, names) {
  const out = [];
  let lead = '';
  for (const l of lines) {
    if (l.head) {
      lead = nameOf(l.head);
      continue;
    }
    const text = strip(l.text);
    if (!known(text)) continue;
    if (/^\s{2,}/.test(l.text) && out.length) {
      out[out.length - 1].text += ` ${text}`;
      continue;
    }
    out.push({ text: lead ? `**${lead}:** ${text}` : text, to: '' });
    lead = '';
  }
  for (const s of out) {
    const m = s.text.match(/^(.*?)\s*(?:→|->)\s*([^→]+)$/);
    const to = m && names.find((n) => sameName(n, m[2]));
    if (to) Object.assign(s, { text: m[1].trim(), to });
  }
  return out;
}

// "A → ข้อมูล → B" เส้นที่ยังไม่มีในรับ / ส่ง เพิ่มให้ เส้นที่ไม่เกี่ยวกับโปรแกรมนี้โดยตรงคืนเป็นข้อความ
function flowFrom(lines, sum) {
  const me = (s) => isCalled(sum.name, s) || sameName(s, 'โปรแกรมนี้');
  const left = [];
  for (const l of lines) {
    if (l.head) {
      left.push(`**${nameOf(l.head)}**`);
      continue;
    }
    const line = strip(l.text);
    if (!known(line)) continue;
    const parts = line.split(/\s*(?:→|->|➜|➡️?)\s*/).map(nameOf).filter(Boolean);
    const hops = parts.length === 2 ? [[parts[0], '', parts[1]]] : parts.length % 2 && parts.length > 2 ? parts.slice(0, -2).flatMap((_, i) => (i % 2 ? [] : [parts.slice(i, i + 3)])) : [];
    let all = !!hops.length;
    for (const [from, label, to] of hops) {
      const list = me(to) ? sum.ins : me(from) ? sum.outs : null;
      const other = me(to) ? from : to;
      if (!list || me(other) || !isName(other)) all = false;
      else if (!list.some((x) => isCalled(x.name, other))) list.push({ name: other, kind: W.guessKind(other), label, part: '', how: '', when: '', who: '', next: '' });
    }
    if (!all) left.push(`- ${line}`);
  }
  return left;
}

// ---------- แยกทั้งก้อน ----------

const EMPTY = { name: '', icon: '', does: '', where: '', about: '', data: '', calc: '', asks: '', issues: '', extra: '', steps: [], ins: [], outs: [], users: [] };

function parseOne(text) {
  const src = text.split('\n').filter((l) => !TEMPLATE.has(l.trim()));
  const heads = src.map((l) => l.match(HEAD)).filter(Boolean).map((m) => ({ level: m[1].length, text: m[2] }));
  const named = heads.filter((h) => exactOf(h.text));
  const top = Math.min(...(named.length ? named : heads.filter((h) => looseOf(h.text))).map((h) => h.level));
  const flat = !heads.some((h) => h.level > top);

  const sum = { ...EMPTY, ins: [], outs: [], users: [] };
  const parts = {};
  const extra = [];
  let cur = '';
  let found = 0;
  let lastTop = '';
  for (const line of src) {
    const h = line.match(HEAD);
    // หัวข้อที่ # หายไปตอนคัดลอกจากหน้าแชต
    const bare = !h && !BULLET.test(line) && exactOf(line);
    if (h || bare) {
      const level = h ? h[1].length : top;
      const title = h ? h[2] : line;
      const inItems = flat && HAS_ITEMS.has(cur);
      const key = bare || (level > top ? '' : exactOf(title) || (inItems ? '' : looseOf(title)));
      if (key) {
        cur = key;
        found++;
        parts[cur] ||= [];
      } else if (cur && cur !== 'other' && (level > top || inItems)) parts[cur].push({ head: title.trim() });
      // ชื่อเรื่องที่ AI ใส่ไว้บนสุด
      else if (!cur && !Object.keys(parts).length) sum.name ||= nameOf(title);
      else {
        cur = 'other';
        if (!sameName(title, sum.name)) extra.push(`# ${title.trim()}`);
      }
      continue;
    }
    if (!line.trim()) continue;
    if (!cur) {
      const p = pair(line);
      if (p && /^(ไอคอน|อิโมจิ|icon)/i.test(p.key)) {
        sum.icon = p.value.match(/\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier}|\u200D\p{Extended_Pictographic})*/u)?.[0] || '';
        lastTop = 'name';
        continue;
      }
      const k = p && (/^ชื่อ/.test(p.key) ? 'name' : /ทำอะไร/.test(p.key) ? 'does' : /ที่ไหน|เปิดยังไง/.test(p.key) ? 'where' : '');
      if (k) {
        found++;
        lastTop = k;
        sum[k] = known(p.value);
      } else if (lastTop && lastTop !== 'name' && known(line)) sum[lastTop] = [sum[lastTop], known(strip(line))].filter(Boolean).join(' ');
      continue;
    }
    if (cur === 'other') extra.push(line);
    else parts[cur].push({ text: line.trimEnd() });
  }

  const raw = (k) => (parts[k] || []).map((l) => (l.head ? `## ${l.head}` : l.text)).join('\n').trim();
  const loose = (title, list, what = 'ที่ไหน') => list.filter((r) => r.rest.length).forEach((r) => extra.push(`## ${title} ${r.lost ? `(ยังไม่รู้ว่า${what})` : r.name}`, ...r.rest));
  const link = (r) => ({ name: r.name, kind: kindFrom(r.kind || '', r.name), label: r.label || '', part: r.part || '', how: howFrom(r.how || ''), when: r.when || '', who: r.who || '', next: r.next || '' });
  for (const [k, title] of [['ins', 'รับข้อมูลจาก'], ['outs', 'ส่งข้อมูลไปที่']]) {
    const list = records(parts[k] || [], LINK_KEYS, 'label').filter((r) => !sameName(r.name, sum.name));
    sum[k] = list.filter((r) => !r.lost).map(link);
    loose(title, list);
  }
  const users = records(parts.users || [], USER_KEYS, 'use');
  sum.users = [];
  for (const r of users) {
    if (r.lost) continue;
    const roles = words(r.roles || '');
    // "ไม่พบในโค้ด (แยกแค่ admin กับผู้ใช้ทั่วไป)" ไม่ใช่ชื่อตำแหน่ง แต่เก็บคำอธิบายไว้
    const unsure = roles.filter((x) => !isName(x) && /[(（:]/.test(x));
    if (unsure.length) r.rest.push(`- ตำแหน่ง: ${unsure.join(', ')}`);
    sum.users.push({ name: r.name, roles: roles.filter(isName), use: r.use || '' });
  }
  loose('ใครใช้', users, 'แผนกไหน');
  const flow = flowFrom(parts.flow || [], sum);
  if (flow.length) extra.push('# 🗺️ เส้นทางข้อมูลอื่นๆ', ...flow);
  sum.steps = stepsFrom(parts.steps || [], [...sum.ins, ...sum.outs].map((l) => l.name).concat(W.programs().map((p) => p.name)).filter((n) => !sameName(n, sum.name)));
  sum.about = B.tidy(raw('about'));
  sum.data = dataText(parts.data || []);
  sum.calc = calcText(parts.calc || []);
  sum.issues = B.tidy(raw('issues'));
  sum.asks = (parts.asks || []).map((l) => (l.head ? `## ${nameOf(l.head)}` : known(strip(l.text)) && `- [ ] ${strip(l.text)}`)).filter(Boolean).join('\n');
  sum.extra = B.tidy(extra.join('\n'));
  return { ...sum, found };
}

// คืนรายการสรุป (ปกติมีอันเดียว) ว่าง = อ่านไม่ออกว่าเป็นสรุปโปรแกรม
export function parseProgram(input) {
  const all = String(input || '').replace(/\r/g, '');
  // คัดลอกมาทั้งข้อความแชต: เอาเฉพาะในกล่องโค้ด คำเกริ่นและคำลงท้ายไม่เอา
  const boxes = [...all.matchAll(/^\s*```.*\n([\s\S]*?)^\s*```\s*$/gm)].map((m) => m[1]).filter((t) => /NOTE\s*ME\s*PROGRAM/i.test(t));
  const text = (boxes.join('\n') || all).replace(/^\s*```.*$/gm, '');
  const marker = /^[\s>*]*\[?\s*NOTE\s*ME\s*PROGRAM\s*\]?[\s*]*$/gim;
  // ก่อน [NOTE ME PROGRAM] อันแรกเป็นคำเกริ่นของ AI
  const pieces = marker.test(text) ? text.split(marker).slice(1) : [text];
  return pieces.map(parseOne).filter((s) => s.found >= 2 && TEXT.concat('does', 'where', 'name', 'extra', LISTS).some((k) => s[k].length));
}

// ---------- รวมเข้ากับการ์ด ----------

export const TEXT = ['about', 'data', 'calc', 'asks', 'issues'];
const LISTS = ['steps', 'ins', 'outs', 'users'];

// หัวข้อที่ทั้งการ์ดและสรุปมีเนื้อหาไม่เหมือนกัน ต้องให้ผู้ใช้เลือก
export function clashes(rec, sum) {
  const same = { steps: () => W.stepsOf(rec).map((s) => B.inlineText(s.text)).join('\n') === sum.steps.map((s) => B.inlineText(s.text)).join('\n') };
  return ['does', 'where', ...TEXT, 'steps'].filter((k) => {
    const old = k === 'steps' ? W.stepsOf(rec).length : (rec[k] || '').trim();
    return old && sum[k].length && !(same[k] ? same[k]() : B.plain(rec[k]) === B.plain(sum[k]));
  });
}

const fill = (a, b, keys) => Object.fromEntries(keys.map((k) => [k, a[k] || b[k] || '']));
const LINK = ['label', 'part', 'how', 'when', 'who', 'next'];

// เส้นเดิมไม่ลบ เส้นเดียวกันเติมเฉพาะช่องที่ยังว่าง
function joinLinks(old, add) {
  const out = old.map((l) => ({ ...l }));
  for (const l of add) {
    const i = out.findIndex((o) => o.id === l.id && (!o.label || !l.label || sameName(o.label, l.label)));
    if (i < 0) out.push(l);
    else out[i] = { id: l.id, ...fill(out[i], l, LINK) };
  }
  return out;
}

// ไอคอนจาก AI ใช้เมื่อการ์ดยังเป็นไอคอนตั้งต้น ที่เลือกเองไว้แล้วไม่เปลี่ยน
export const takesIcon = (rec, sum) => !!sum.icon && (!rec?.icon || rec.icon === W.KINDS[W.kindOf(rec)].icon);

// บันทึกสรุปลงการ์ด id ('' = สร้างใหม่)
// cardOf: Map ชื่อในสรุป → { id } การ์ดที่มีอยู่ | { kind } สร้างใหม่ | null ไม่เอา   pick: { หัวข้อที่ชนกัน: 'old' | 'both' | 'new' }
export function applyProgram(id, sum, cardOf, pick = {}) {
  let saved;
  store.batch(() => {
    const made = new Map();
    const idOf = (name) => {
      const c = cardOf.get(name);
      if (!c) return '';
      if (c.id) return c.id;
      const key = squash(name);
      if (!made.has(key)) made.set(key, W.addStub(name, c.kind).id);
      return made.get(key);
    };
    const rec = (id && store.get('programs', id)) || { name: sum.name, kind: 'program', icon: W.KINDS.program.icon, does: '', where: '', steps: '', issues: '', body: '', mine: false, links: [], users: [], createdAt: Date.now() };
    const next = { ...rec };
    delete next.stub;
    if (rec.name === W.NO_NAME && sum.name) next.name = sum.name;
    if (takesIcon(rec, sum)) next.icon = sum.icon;
    const choose = (k, old, fresh, both) => (!fresh.length ? old : !old.length ? fresh : { new: fresh, both: both() }[pick[k]] || old);
    for (const k of ['does', 'where', ...TEXT]) next[k] = choose(k, (rec[k] || '').trim(), sum[k], () => `${rec[k].trim()}\n${sum[k]}`);
    if (sum.extra && !(rec.body || '').includes(sum.extra)) next.body = [(rec.body || '').trim(), sum.extra].filter(Boolean).join('\n');

    const link = (l) => ({ id: l.node.id, ...fill(l, {}, LINK) });
    const target = (list) => list.map((l) => ({ ...l, id: idOf(l.name) })).filter((l) => l.id && l.id !== rec.id);
    const oldSteps = W.stepsOf(rec).map((s) => ({ text: s.text, id: s.to }));
    const newSteps = sum.steps.map((s) => {
      const to = s.to && idOf(s.to);
      return { text: s.to && !to ? `${s.text} → ${s.to}` : s.text, id: to || '' };
    });
    saved = W.saveProgram(next, {
      ins: joinLinks(rec.id ? W.incoming(rec.id).map(link) : [], target(sum.ins)),
      outs: joinLinks(W.outgoing(rec).map(link), target(sum.outs)),
      steps: choose('steps', oldSteps, newSteps, () => [...oldSteps, ...newSteps]),
      users: joinUsers(W.usersOf(rec), target(sum.users)),
    });
  });
  return saved;
}

// แผนกเดิมเพิ่มตำแหน่งที่ยังไม่มี ส่วน "ใช้ทำอะไร" เติมเมื่อยังว่าง
function joinUsers(old, add) {
  const out = old.map((u) => ({ id: u.dept, roles: [...u.roles], use: u.use }));
  for (const u of add) {
    const cur = out.find((o) => o.id === u.id);
    if (!cur) out.push({ id: u.id, roles: u.roles, use: u.use });
    else {
      cur.roles.push(...u.roles.filter((r) => !cur.roles.some((x) => sameName(x, r))));
      cur.use ||= u.use;
    }
  }
  return out;
}
