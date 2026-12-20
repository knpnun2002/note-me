// งานบริษัท: การ์ดสินค้า ควิซ และการ์ดโปรแกรม
//
// product: { code, name, group, look (จุดสังเกต), use (ใช้ทำอะไร / สเปก), note, similar: [id ที่หน้าตาคล้ายกัน],
//            imageId, imageFileId, stat: { right, wrong, last } }
// program: { name, icon, does, where, steps, issues, mine, links: [{ to, label }] (ส่งข้อมูลไปโปรแกรมไหน) }
// งานประจำวันคือกิจวัตรที่ work = true (programId = การ์ดวิธีทำที่ผูกไว้)

import * as store from './store.js';
import * as L from './logic.js';
import { today } from './utils.js';

export const products = () => store.all('products').sort((a, b) => (a.group || '').localeCompare(b.group || '', 'th') || (a.code || a.name).localeCompare(b.code || b.name, 'th', { numeric: true }));
export const programs = () => store.all('programs').sort((a, b) => a.name.localeCompare(b.name, 'th'));
export const routines = () => L.activeHabits().filter((h) => h.work);
export const groups = () => [...new Set(products().map((p) => p.group).filter(Boolean))];
export const similarTo = (p) => (p.similar || []).map((id) => store.get('products', id)).filter(Boolean);

// บันทึกสินค้า และทำให้ "คล้ายกัน" ตรงกันทั้งสองฝั่ง
export function saveProduct(p) {
  let saved;
  store.batch(() => {
    saved = store.put('products', p);
    const now = new Set(saved.similar || []);
    for (const o of store.all('products')) {
      if (o.id === saved.id) continue;
      const has = (o.similar || []).includes(saved.id);
      if (now.has(o.id) && !has) store.patch('products', o.id, { similar: [...(o.similar || []), saved.id] });
      else if (!now.has(o.id) && has) store.patch('products', o.id, { similar: o.similar.filter((x) => x !== saved.id) });
    }
  });
  return saved;
}

// ---------- นำเข้าจาก Excel (คัดลอกตารางมาวาง) ----------

// ตารางที่คัดลอกจาก Excel คั่นด้วยแท็บ ช่องที่มีขึ้นบรรทัดใหม่จะอยู่ในเครื่องหมายคำพูด
export function parseTable(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const s = String(text || '').replace(/\r\n?/g, '\n');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (s[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (ch === '"' && cell === '' && s.indexOf('"', i + 1) > 0) quoted = true;
    else if (ch === '\t' || ch === '\n') {
      row.push(cell.trim());
      cell = '';
      if (ch === '\n') {
        rows.push(row);
        row = [];
      }
    } else cell += ch;
  }
  row.push(cell.trim());
  rows.push(row);
  return rows.filter((r) => r.some(Boolean));
}

export const COLUMNS = [
  ['code', 'รหัส', /^(รหัส.*|sku|code|item ?(code|no\.?)|product ?code)$/i],
  ['name', 'ชื่อสินค้า', /^(ชื่อ.*|สินค้า|name|product( ?name)?|description)$/i],
  ['group', 'กลุ่ม', /^(กลุ่ม.*|หมวด.*|ประเภท.*|group|category|type)$/i],
  ['look', 'จุดสังเกต', /^(จุดสังเกต|ลักษณะ.*|สี.*|จุดเด่น)$/i],
  ['use', 'ใช้ทำอะไร', /^(ใช้.*|สเปก.*|spec.*|คุณสมบัติ|รายละเอียด)$/i],
  ['note', 'โน้ต', /^(โน้ต|หมายเหตุ|note|remark)$/i],
];

// คืน { items, header } แถวแรกเป็นหัวตารางไหม ดูจากชื่อคอลัมน์ ไม่งั้นใช้ลำดับ รหัส ชื่อ กลุ่ม จุดสังเกต ใช้ทำอะไร โน้ต
export function readProducts(text) {
  const rows = parseTable(text);
  if (!rows.length) return { items: [], header: false };
  const heads = rows[0].map((c) => COLUMNS.find(([, , re]) => re.test(c))?.[0] || null);
  const header = heads.filter(Boolean).length >= Math.min(2, rows[0].length);
  // หัวคอลัมน์ซ้ำชนิดกัน ใช้อันแรก
  const keys = header ? heads.map((k, i) => (heads.indexOf(k) === i ? k : null)) : COLUMNS.map((c) => c[0]);
  // วางมาคอลัมน์เดียวและไม่มีหัว = รายชื่อสินค้า
  const single = !header && rows.every((r) => r.length === 1);
  const items = [];
  for (const r of header ? rows.slice(1) : rows) {
    const item = {};
    if (single) item.name = r[0];
    else keys.forEach((k, i) => k && r[i] && (item[k] = r[i]));
    if (!item.name && !item.code) continue;
    items.push({ code: '', ...item, name: item.name || item.code });
  }
  return { items, header };
}

const codeKey = (c) => String(c || '').trim().toLowerCase();

// รหัสตรงกับของเดิม = อัปเดตเฉพาะช่องที่มีค่า ไม่มีรหัสเทียบด้วยชื่อ
export function importProducts(items) {
  let added = 0;
  let updated = 0;
  store.batch(() => {
    const all = store.all('products');
    const byCode = new Map(all.filter((p) => p.code).map((p) => [codeKey(p.code), p.id]));
    const byName = new Map(all.filter((p) => !p.code).map((p) => [codeKey(p.name), p.id]));
    for (const it of items) {
      const map = it.code ? byCode : byName;
      const key = codeKey(it.code || it.name);
      const id = map.get(key);
      if (id) {
        store.patch('products', id, Object.fromEntries(Object.entries(it).filter(([, v]) => v)));
        updated++;
      } else {
        map.set(key, store.put('products', { group: '', look: '', use: '', note: '', similar: [], ...it, createdAt: Date.now() }).id);
        added++;
      }
    }
  });
  return { added, updated };
}

// ---------- ควิซ ----------

const QUESTIONS = [
  { ask: 'ในรูปนี้คือสินค้าไหน', from: 'imageId', to: 'name', image: true },
  { ask: 'สินค้าไหนมีจุดสังเกตแบบนี้', from: 'look', to: 'name' },
  { ask: 'สินค้านี้มีจุดสังเกตอะไร', from: 'name', to: 'look' },
  { ask: 'รหัสของสินค้านี้คืออะไร', from: 'name', to: 'code' },
  { ask: 'สินค้ารหัสนี้คืออะไร', from: 'code', to: 'name' },
  { ask: 'สินค้านี้ใช้ทำอะไร', from: 'name', to: 'use' },
];

const shuffle = (list) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

// ตัวที่ตอบผิดบ่อยหรือยังไม่เคยถามมีน้ำหนักมากกว่า
export function weight(p) {
  const { right = 0, wrong = 0 } = p.stat || {};
  if (!right && !wrong) return 3;
  return 1 + (wrong / (right + wrong)) * 6;
}

function question(p, all) {
  const options = QUESTIONS.filter((q) => p[q.from] && p[q.to] && p[q.from] !== p[q.to]);
  for (const q of shuffle(options)) {
    // ตัวลวง: คำตอบต้องต่างกัน และโจทย์ต้องไม่ตรงกับตัวลวงด้วย ไม่งั้นถูกได้หลายข้อ
    const seen = new Set([p[q.to]]);
    const wrong = [];
    const near = new Set(p.similar || []);
    const pool = shuffle(all.filter((o) => o.id !== p.id)).sort((a, b) => near.has(b.id) - near.has(a.id) || ((b.group || '') === (p.group || '')) - ((a.group || '') === (p.group || '')));
    const taken = new Set(all.filter((o) => o.id !== p.id && o[q.from] === p[q.from]).map((o) => o[q.to]));
    for (const o of pool) {
      if (!o[q.to] || seen.has(o[q.to]) || taken.has(o[q.to])) continue;
      seen.add(o[q.to]);
      wrong.push(o);
      if (wrong.length === 3) break;
    }
    // โจทย์เดียวกันมีคำตอบได้หลายอย่าง (เช่น ชื่อซ้ำแต่คนละรหัส) ถามแบบนี้ไม่ได้
    if (!wrong.length || taken.size) continue;
    return { product: p, ask: q.ask, prompt: p[q.from], image: !!q.image, choices: shuffle([p, ...wrong]).map((o) => ({ id: o.id, text: o[q.to] })) };
  }
  return null;
}

export function makeQuiz(n = 8) {
  const all = products();
  const ranked = all.map((p) => ({ p, k: Math.random() ** (1 / weight(p)) })).sort((a, b) => b.k - a.k);
  const out = [];
  for (const { p } of ranked) {
    const q = question(p, all);
    if (q) out.push(q);
    if (out.length >= n) break;
  }
  return out;
}

export function recordAnswer(id, ok) {
  const p = store.get('products', id);
  if (!p) return;
  const s = p.stat || {};
  store.patch('products', id, { stat: { right: (s.right || 0) + (ok ? 1 : 0), wrong: (s.wrong || 0) + (ok ? 0 : 1), last: today() } }, { silent: true });
}

// ---------- แผนผังโปรแกรม ----------

// จัดชั้น: โปรแกรมที่ไม่มีใครส่งข้อมูลให้อยู่บนสุด ตัวที่รับต่ออยู่ชั้นล่างลงไป (วงกลับมาหาตัวเองไม่นับ)
export function mapLayers(list) {
  const ids = new Set(list.map((p) => p.id));
  const next = new Map(list.map((p) => [p.id, (p.links || []).map((l) => l.to).filter((id) => ids.has(id) && id !== p.id)]));
  const state = new Map();
  const back = new Set();
  const order = [];
  const visit = (id) => {
    state.set(id, 1);
    for (const to of next.get(id)) {
      if (state.get(to) === 1) back.add(`${id}>${to}`);
      else if (!state.has(to)) visit(to);
    }
    state.set(id, 2);
    order.unshift(id);
  };
  const hasInput = new Set([...next.values()].flat());
  for (const p of [...list].sort((a, b) => hasInput.has(a.id) - hasInput.has(b.id))) if (!state.has(p.id)) visit(p.id);
  const level = new Map(order.map((id) => [id, 0]));
  for (const id of order) for (const to of next.get(id)) if (!back.has(`${id}>${to}`)) level.set(to, Math.max(level.get(to), level.get(id) + 1));
  const layers = [];
  for (const id of order) (layers[level.get(id)] ??= []).push(id);
  return layers;
}
