// งานบริษัท: การ์ดสินค้า ชุดสินค้า ควิซ และการ์ดโปรแกรม / ที่มาข้อมูล
//
// product: { code, name, group, look (จุดสังเกต), use (ใช้ทำอะไร / สเปก), gear (อุปกรณ์ที่ใช้ด้วย), mount (ตัวยึด), note, similar: [id ที่หน้าตาคล้ายกัน],
//            feature (ฟีเจอร์), material (วัสดุ): แท็กคั่นด้วยจุลภาค (ดู tagsOf),
//            setId (ชุดหน้าตาเหมือน), values: { [fieldId]: ค่าของหัวข้อในชุด },
//            own: { [fieldId]: ค่าของหัวข้อที่เพิ่มเอง },
//            imageId, imageFileId, stat: { right, wrong, last } }
// productField: { name } หัวข้อที่เพิ่มเองจากตารางเทียบ ใช้ได้กับสินค้าทุกตัว
// productSet: { name, common (ที่เหมือนกันทุกตัว), fields: [{ id, name }] (หัวข้อที่ต่างกัน), imageId, imageFileId }
//   สินค้าหนึ่งตัวอยู่ได้ชุดเดียว ส่วน similar ใช้กับตัวที่คล้ายกันแต่อยู่คนละชุด
//   note ของสินค้า และ issues / body ของโปรแกรม เขียนด้วยรูปแบบบล็อก (ดู blocks.js) ช่องอื่นเป็นข้อความธรรมดา
// program: { name, kind (ดู KINDS), icon, does, where, steps, issues, body (จดเพิ่มอิสระ), mine, stub (สร้างจากการพิมพ์ชื่อ ยังไม่ได้กรอก),
//            about (คืออะไร), data (ข้อมูลและตาราง), calc (การคำนวณ), asks (ต้องไปถามคนใช้จริง): รูปแบบบล็อก เติมจากสรุปของ AI ได้ (ดู programsum.js)
//            links: [{ to, label (ข้อมูลอะไร), part (ส่วนไหนของต้นทาง), how (มายังไง), when (บ่อยแค่ไหน), who (แผนกที่ส่งมา / รับไป), next (เอาไปทำอะไรต่อ) }] }
//   เส้นเชื่อมเก็บไว้ที่ฝั่งต้นทางเสมอ "รับข้อมูลจาก" คือเส้นของตัวอื่นที่ชี้มาหาตัวนี้
//   stepList: [{ text, to }] วิธีใช้ทีละข้อ ข้อที่พาไปอีกโปรแกรมมี to = id ปลายทาง text มีตัวหนาและสีได้ (ดู blocks.js)
//   steps: ข้อความของวิธีใช้ (เขียนจาก stepList ให้เวอร์ชันเก่ายังอ่านได้) stepsAt: steps ตอนบันทึก stepList
//   ถ้า steps ไม่ตรง stepsAt แปลว่าเครื่องที่ยังเป็นเวอร์ชันเก่าแก้ไว้ ใช้ข้อความนั้นแยกเป็นข้อใหม่
//   users: [{ dept (id การ์ดชนิดคน / แผนก), roles: [ตำแหน่ง], use (ตำแหน่งเหล่านี้ใช้ทำอะไร) }] ใครใช้โปรแกรมนี้
// งานประจำวันคือกิจวัตรที่ work = true (programId = การ์ดวิธีทำที่ผูกไว้)

import * as store from './store.js';
import * as L from './logic.js';
import { inlineText, plain } from './blocks.js';
import { today, uid } from './utils.js';

const norm = (s) => String(s || '').trim().toLowerCase();
const byCodeName = (a, b) => (a.code || a.name).localeCompare(b.code || b.name, 'th', { numeric: true });

// ยังไม่ได้ตั้งชื่อ (หน้าจดบันทึกเองตลอด จึงเก็บได้ก่อนพิมพ์ชื่อ)
export const NO_NAME = 'ยังไม่มีชื่อ';
export const typedName = (p) => (p.name === NO_NAME ? '' : p.name || '');

export const products = () => store.all('products').sort((a, b) => (a.group || '').localeCompare(b.group || '', 'th') || byCodeName(a, b));
export const programs = () => store.all('programs').sort((a, b) => a.name.localeCompare(b.name, 'th', { numeric: true }));
export const routines = () => L.activeHabits().filter((h) => h.work);
export const groups = () => [...new Set(products().map((p) => p.group).filter(Boolean))];

// แท็กเก็บเป็นข้อความธรรมดา ค้นหา เทียบ และนำเข้าจาก Excel ใช้ได้เหมือนช่องอื่น (จุลภาคในตัวเลขอย่าง 1,000 ไม่ตัด)
export const tagsOf = (text) => [...new Set(String(text || '').split(/\n|,(?!\d{3}(?!\d))/).map((t) => t.trim()).filter(Boolean))];
export const allTags = (key) => [...new Set(products().flatMap((p) => tagsOf(p[key])))].sort((a, b) => a.localeCompare(b, 'th'));

// บันทึกสินค้า และทำให้ "คล้ายกัน" ตรงกันทั้งสองฝั่ง
export function saveProduct(p, opts) {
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
  }, opts);
  return saved;
}

export function deleteProduct(id, opts) {
  store.batch(() => {
    for (const o of store.all('products')) if (o.similar?.includes(id)) store.patch('products', o.id, { similar: o.similar.filter((x) => x !== id) });
    store.remove('products', id);
  }, opts);
}

// ---------- ชุดสินค้าหน้าตาเหมือน ----------

export const sets = () => store.all('productSets').sort((a, b) => a.name.localeCompare(b.name, 'th', { numeric: true }));
export const setOf = (p) => (p?.setId && store.get('productSets', p.setId)) || null;
export const members = (setId) => products().filter((p) => p.setId === setId);
export const mates = (p) => (p?.setId ? products().filter((o) => o.setId === p.setId && o.id !== p.id) : []);
export const findSet = (name) => (norm(name) && sets().find((s) => norm(s.name) === norm(name))) || null;

export function ensureSet(name, opts) {
  return findSet(name) || store.put('productSets', { name: String(name).trim(), common: '', fields: [], imageId: '', imageFileId: '', createdAt: Date.now() }, opts);
}

// id ของหัวข้อในชุด สร้างใหม่ถ้ายังไม่มี
export function ensureField(setId, name) {
  const s = store.get('productSets', setId);
  const f = (s.fields || []).find((x) => norm(x.name) === norm(name));
  if (f) return f.id;
  const id = uid();
  store.patch('productSets', setId, { fields: [...(s.fields || []), { id, name: String(name).trim() }] });
  return id;
}

// ---------- หัวข้อที่เพิ่มเอง ใช้ได้กับสินค้าทุกตัว ----------
// เก็บหัวข้อละ record ในคอลเลกชัน settings: เครื่องที่ยังเป็นรุ่นเก่าไม่ทิ้งตอนซิงค์ และสองเครื่องเพิ่มพร้อมกันไม่ทับกัน

const ownRecords = () => store.all('settings').filter((r) => r.kind === 'productField').sort((a, b) => a.createdAt - b.createdAt);
const ownNamed = (name) => ownRecords().filter((f) => norm(f.name) === norm(name));

// สองเครื่องเพิ่มชื่อเดียวกันไว้ นับเป็นหัวข้อเดียว
export const ownFields = () => ownRecords().filter((f, i, all) => all.findIndex((x) => norm(x.name) === norm(f.name)) === i);
export const ownValue = (p, name) => ownNamed(name).map((f) => p.own?.[f.id]).find(Boolean) || '';

export function ensureOwnField(name, opts) {
  return ownNamed(name)[0] || store.put('settings', { id: `pf_${uid()}`, kind: 'productField', name: String(name).trim(), createdAt: Date.now() }, opts);
}

// own ชุดใหม่ที่หัวข้อนี้มีค่า value (ว่าง = เอาออก)
export function withOwn(own, name, value) {
  const named = ownNamed(name);
  const next = { ...own };
  for (const f of named) delete next[f.id];
  if (named.length && value) next[named[0].id] = value;
  return next;
}

export function renameOwnField(name, to, opts) {
  const named = ownNamed(name);
  store.batch(() => named.forEach((f) => store.patch('settings', f.id, { name: String(to).trim() })), opts);
}

export function deleteOwnField(name, opts) {
  const named = ownNamed(name);
  store.batch(() => {
    for (const p of store.all('products')) if (named.some((f) => f.id in (p.own || {}))) store.patch('products', p.id, { own: withOwn(p.own, name, '') });
    for (const f of named) store.remove('settings', f.id);
  }, opts);
}

// ค่าของหัวข้อตามชื่อ ใช้ตอนเทียบสินค้าที่อยู่คนละชุดกัน ชุดไม่มีหัวข้อนี้หรือยังว่าง ใช้ค่าของหัวข้อที่เพิ่มเอง
const setField = (p, name) => setOf(p)?.fields?.find((x) => norm(x.name) === norm(name));
export function fieldValue(p, name) {
  const f = setField(p, name);
  return (f && p.values?.[f.id]) || ownValue(p, name);
}

// เขียนค่าตามชื่อหัวข้อ: ชุดของสินค้ามีหัวข้อนี้ก็เก็บที่ชุด ไม่มีก็เก็บเป็นหัวข้อที่เพิ่มเอง
export function setFieldValue(id, name, value, opts) {
  store.batch(() => {
    const p = store.get('products', id);
    if (!p) return;
    const f = setField(p, name);
    if (f) {
      const values = { ...p.values, [f.id]: value };
      if (!value) delete values[f.id];
      store.patch('products', id, { values, own: withOwn(p.own, name, '') });
    } else {
      if (value) ensureOwnField(name);
      store.patch('products', id, { own: withOwn(p.own, name, value) });
    }
  }, opts);
}

// ตัวที่อยู่ชุดเดียวกันแล้วไม่ต้องติ๊ก "คล้ายกัน" ซ้ำ
function tidySimilar(setId) {
  const ids = new Set(store.all('products').filter((p) => p.setId === setId).map((p) => p.id));
  for (const id of ids) {
    const p = store.get('products', id);
    if ((p.similar || []).some((x) => ids.has(x))) store.patch('products', id, { similar: p.similar.filter((x) => !ids.has(x)) });
  }
}

// บันทึกชุด พร้อมสมาชิก ค่าของแต่ละหัวข้อ และจุดสังเกตของแต่ละตัว
// rows: { [productId]: { look, values: { [fieldId]: ค่า } } } ตัวที่ไม่อยู่ใน rows จะถูกเอาออกจากชุด
export function saveSet(set, rows) {
  let saved;
  store.batch(() => {
    saved = store.put('productSets', set);
    const ids = new Set((saved.fields || []).map((f) => f.id));
    for (const p of store.all('products')) {
      const r = rows[p.id];
      if (r) {
        const values = Object.fromEntries(
          Object.entries(r.values || {})
            .map(([k, v]) => [k, String(v || '').trim()])
            .filter(([k, v]) => ids.has(k) && v)
        );
        const next = { setId: saved.id, values, look: String(r.look ?? p.look ?? '').trim() };
        if (JSON.stringify(next) !== JSON.stringify({ setId: p.setId, values: p.values || {}, look: p.look || '' })) store.patch('products', p.id, next);
      } else if (p.setId === saved.id) store.patch('products', p.id, { setId: '', values: {} });
    }
    tidySimilar(saved.id);
  });
  return saved;
}

// จับชุดจากหน้าสินค้าตัวเดี่ยว ids ตัวแรกคือตัวที่กดจับ ถ้าตัวที่เลือกมีชุดอยู่แล้วก็เข้าชุดนั้น ไม่มีก็สร้างชุดใหม่
// คืน null = ตัวที่เลือกอยู่คนละชุด (ไม่ย้ายใครออกจากชุดเดิมให้เอง)
export function groupProducts(ids, opts) {
  const list = ids.map((id) => store.get('products', id)).filter(Boolean);
  const found = [...new Set(list.map((p) => setOf(p)?.id).filter(Boolean))];
  if (list.length < 2 || found.length > 1) return null;
  let set = found[0] && store.get('productSets', found[0]);
  store.batch(() => {
    if (!set) {
      const base = `ชุด ${list.map(typedName).find(Boolean) || NO_NAME}`.slice(0, 55);
      let name = base;
      for (let n = 2; findSet(name); n++) name = `${base} ${n}`;
      set = ensureSet(name);
    }
    for (const p of list) if (p.setId !== set.id) store.patch('products', p.id, { setId: set.id, values: {} });
    tidySimilar(set.id);
  }, opts);
  return set;
}

export function deleteSet(id) {
  store.batch(() => {
    for (const p of store.all('products')) if (p.setId === id) store.patch('products', p.id, { setId: '', values: {} });
    store.remove('productSets', id);
  });
}

// กลุ่มสินค้าที่ติ๊ก "คล้ายกัน" ถึงกันไว้ (ยังไม่มีชุด) ใช้ตอนรวมเป็นชุดครั้งแรก
export function similarClusters() {
  const loose = products().filter((p) => !setOf(p));
  const ids = new Set(loose.map((p) => p.id));
  const seen = new Set();
  const out = [];
  for (const p of loose) {
    if (seen.has(p.id) || !(p.similar || []).some((x) => ids.has(x))) continue;
    const cluster = [];
    const stack = [p.id];
    seen.add(p.id);
    while (stack.length) {
      const cur = store.get('products', stack.pop());
      cluster.push(cur);
      for (const x of cur.similar || []) {
        if (ids.has(x) && !seen.has(x)) {
          seen.add(x);
          stack.push(x);
        }
      }
    }
    out.push(cluster.sort(byCodeName));
  }
  return out;
}

export function setsFromSimilar() {
  const clusters = similarClusters();
  store.batch(() => {
    for (const list of clusters) {
      let name = `ชุด ${list[0].name}`;
      for (let n = 2; findSet(name); n++) name = `ชุด ${list[0].name} ${n}`;
      const s = ensureSet(name);
      for (const p of list) store.patch('products', p.id, { setId: s.id, values: {} });
      tidySimilar(s.id);
    }
    store.setSettings({ simToSetsDone: true });
  });
  return clusters.length;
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
  ['look', 'จุดสังเกต', /^(จุดสังเกต|ลักษณะ.*|สี.*|(รายละเอียด ?)?\(?จุดเด่น\)?)$/i],
  ['use', 'ใช้ทำอะไร', /^(ใช้.*|คืออะไร|สเปก.*|spec.*|คุณสมบัติ|รายละเอียด)$/i],
  ['note', 'โน้ต', /^(โน้ต|หมายเหตุ|note|remark)$/i],
  ['set', 'ชุด', /^(ชุด.*|ซีรีส์|series|family|set)$/i],
  ['gear', 'อุปกรณ์', /^(อุปกรณ์.*|devices?|accessor(y|ies)|compatib.*)$/i],
  ['mount', 'ตัวยึด', /^(ตัวยึด.*|mount(ing)?)$/i],
  ['feature', 'ฟีเจอร์', /^(ฟีเจอร์.*|features?)$/i],
  ['material', 'วัสดุ', /^(วัสดุ.*|materials?)$/i],
];

// คืน { items, header, extras, own } แถวแรกเป็นหัวตารางไหม ดูจากชื่อคอลัมน์ ไม่งั้นใช้ลำดับ รหัส ชื่อ กลุ่ม จุดสังเกต ใช้ทำอะไร โน้ต ชุด
// คอลัมน์ที่มีหัวแต่แอปไม่รู้จัก (เช่น วัตต์ ขนาด) อยู่ใน item.extra และจะกลายเป็นหัวข้อเทียบของชุด
// ชื่อตรงกับหัวข้อที่เพิ่มเอง (รายชื่ออยู่ใน own) อยู่ใน item.extra เหมือนกัน แต่เข้าหัวข้อนั้น
export function readProducts(text) {
  const rows = parseTable(text);
  if (!rows.length) return { items: [], header: false, extras: [], own: [] };
  const isOwn = (c) => !!c && ownNamed(c).length > 0;
  const heads = rows[0].map((c) => (isOwn(c) ? null : COLUMNS.find(([, , re]) => re.test(c))?.[0] || null));
  const header = heads.filter((k, i) => k || isOwn(rows[0][i])).length >= Math.min(2, rows[0].length);
  // หัวคอลัมน์ซ้ำชนิดกัน ใช้อันแรก
  const keys = header ? heads.map((k, i) => (heads.indexOf(k) === i ? k : null)) : COLUMNS.map((c) => c[0]);
  const extraCols = header ? rows[0].map((c, i) => (!heads[i] && c ? c : null)) : [];
  // วางมาคอลัมน์เดียวและไม่มีหัว = รายชื่อสินค้า
  const single = !header && rows.every((r) => r.length === 1);
  const items = [];
  for (const r of header ? rows.slice(1) : rows) {
    const item = {};
    if (single) item.name = r[0];
    else keys.forEach((k, i) => k && r[i] && (item[k] = r[i]));
    const extra = Object.fromEntries(extraCols.map((c, i) => c && r[i] && [c, r[i]]).filter(Boolean));
    if (!item.name && !item.code) continue;
    items.push({ code: '', ...item, name: item.name || item.code, ...(Object.keys(extra).length ? { extra } : {}) });
  }
  return { items, header, extras: extraCols.filter((c) => c && !isOwn(c)), own: extraCols.filter(isOwn) };
}

const codeKey = (c) => String(c || '').trim().toLowerCase();

// ชื่อรุ่นอยู่ในรหัสไหม เช่น AB12 อยู่ใน XX-YY-AB12-BK (แต่ไม่ใช่ AB12S) คืนความยาวที่ตรง 0 = ไม่อยู่
function nameInCode(name, code) {
  const want = squash(name);
  if (want.length < 3 || !/\d/.test(want)) return 0;
  const parts = codeKey(code).split(/[^a-z0-9ก-๙]+/).filter(Boolean);
  return parts.some((_, i) => parts.some((__, j) => j >= i && parts.slice(i, j + 1).join('') === want)) ? want.length : 0;
}

// หาสินค้าเดิมของแถวที่วาง: รหัสตรงกันก่อน ไม่งั้นดูตัวที่ยังไม่ได้ใส่รหัส (ชื่อตรงกัน หรือชื่อรุ่นอยู่ในรหัสที่วาง)
// แถวที่ไม่มีรหัสดูจากชื่อ ตัวที่มีรหัสแล้วนับด้วยถ้าชื่อนั้นมีตัวเดียว (ไม่นับตัวที่เพิ่งเข้ามาพร้อมกัน)
function matcher() {
  const list = store.all('products').map((p) => ({ id: p.id, name: p.name, code: p.code }));
  return {
    find({ name, code }) {
      const named = list.filter((p) => codeKey(p.name) === codeKey(name));
      const bare = named.find((p) => !p.code);
      if (!code) {
        const before = named.filter((p) => !p.fresh);
        return bare || (before.length === 1 ? before[0] : null);
      }
      return (
        list.find((p) => p.code && codeKey(p.code) === codeKey(code)) ||
        bare ||
        list
          .filter((p) => !p.code)
          .map((p) => ({ p, n: nameInCode(p.name, code) }))
          .filter((x) => x.n)
          .sort((a, b) => b.n - a.n)[0]?.p ||
        null
      );
    },
    // แถวถัดไปต้องเห็นรหัสที่เพิ่งใส่ ตัวเดิมจะได้ไม่ถูกจับคู่ซ้ำกับอีกรหัส
    took(old, it, id) {
      if (old) old.code = it.code || old.code;
      else list.push({ id, name: it.name, code: it.code, fresh: true });
    },
  };
}

// ดูก่อนนำเข้าว่าแถวไหนไปอัปเดตตัวเดิม คืน { updated: [ชื่อตัวเดิม], added: จำนวนตัวใหม่ }
export function previewImport(items) {
  const m = matcher();
  const updated = new Set();
  const fresh = new Set();
  items.forEach((it, i) => {
    const old = m.find(it);
    m.took(old, it, `new${i}`);
    if (!old) fresh.add(`new${i}`);
    else if (!fresh.has(old.id)) updated.add(old.name);
  });
  return { updated: [...updated], added: fresh.size };
}

// เจอตัวเดิม (ดู matcher) = อัปเดตเฉพาะช่องที่มีค่า
// คอลัมน์ "ชุด" จัดเข้าชุด (สร้างชุดใหม่ถ้ายังไม่มี) คอลัมน์ที่ไม่รู้จักเป็นหัวข้อเทียบของชุด ตัวที่ไม่มีชุดเก็บไว้ในโน้ต
export function importProducts(items) {
  let added = 0;
  let updated = 0;
  let newSets = 0;
  store.batch(() => {
    const m = matcher();
    for (const raw of items) {
      const { set: setName, extra = {}, ...it } = raw;
      const cols = Object.entries(extra).filter(([, v]) => v);
      const mine = cols.filter(([k]) => ownNamed(k).length);
      let extras = cols.filter((c) => !mine.includes(c));
      if (setName) {
        if (!findSet(setName)) newSets++;
        const s = ensureSet(setName);
        it.setId = s.id;
        it.values = Object.fromEntries(extras.map(([k, v]) => [ensureField(s.id, k), v]));
        extras = [];
      }
      if (extras.length) it.note = [it.note, ...extras.map(([k, v]) => `${k}: ${v}`)].filter(Boolean).join('\n');
      const old = m.find(it);
      let id = old?.id;
      if (id) {
        const cur = store.get('products', id);
        const fields = Object.fromEntries(Object.entries(it).filter(([k, v]) => v && k !== 'values'));
        // ไม่มีคอลัมน์ชื่อ (ชื่อ = รหัส) หรือชื่อเดิมคือชื่อรุ่นที่อยู่ในรหัสแล้ว: ใช้ชื่อที่ตั้งไว้เดิม
        if (it.name === it.code || nameInCode(cur.name, it.code || cur.code)) delete fields.name;
        if (it.setId) fields.values = { ...(cur.setId === it.setId ? cur.values : {}), ...it.values };
        store.patch('products', id, fields);
        updated++;
      } else {
        id = store.put('products', { group: '', look: '', use: '', gear: '', mount: '', feature: '', material: '', note: '', similar: [], setId: '', values: {}, ...it, createdAt: Date.now() }).id;
        added++;
      }
      m.took(old, it, id);
      for (const [k, v] of mine) setFieldValue(id, k, v);
    }
    for (const s of sets()) tidySimilar(s.id);
  });
  return { added, updated, newSets };
}

// มีข้อมูลให้เทียบหรือให้จำแล้ว ไม่ใช่แค่ชื่อ รหัส กลุ่ม หรือชุด
export const isFilled = (p) => !!p.imageId || [p.look, p.use, p.gear, p.mount, p.feature, p.material, plain(p.note), ...Object.values(p.values || {}), ...Object.values(p.own || {})].some((v) => String(v || '').trim());

// ---------- ควิซ ----------

const QUESTIONS = [
  { ask: 'ในรูปนี้คือสินค้าไหน', from: 'imageId', to: 'name', image: true },
  { ask: 'สินค้าไหนมีจุดสังเกตแบบนี้', from: 'look', to: 'name' },
  { ask: 'สินค้านี้มีจุดสังเกตอะไร', from: 'name', to: 'look' },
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

// โจทย์ที่มีชื่อคำตอบอยู่ในตัว (เช่น รหัส TRI-…-MA60-BK แล้วถามว่าคือ MA60) เฉลยตัวเอง ไม่ถาม
const squash = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9ก-๙]/g, '');
function givesAway(prompt, name) {
  const text = squash(prompt);
  const words = [name, ...String(name).split(/[\s_/()]+/).filter((w) => /\d/.test(w))];
  return words.map(squash).some((w) => w.length > 2 && text.includes(w));
}

function question(p, all) {
  const options = QUESTIONS.filter((q) => p[q.from] && p[q.to] && p[q.from] !== p[q.to] && !(q.to === 'name' && givesAway(p[q.from], p.name)));
  for (const q of shuffle(options)) {
    // ตัวลวง: คำตอบต้องต่างกัน และโจทย์ต้องไม่ตรงกับตัวลวงด้วย ไม่งั้นถูกได้หลายข้อ
    const seen = new Set([p[q.to]]);
    const wrong = [];
    // ตัวลวงเอาจากชุดเดียวกันและตัวที่คล้ายกันก่อน
    const near = new Set([...(p.similar || []), ...all.filter((o) => p.setId && o.setId === p.setId).map((o) => o.id)]);
    // ตัวที่ยังไม่มีข้อมูลเป็นตัวลวงไม่ได้ เห็นแล้วรู้เลยว่าไม่ใช่
    const pool = shuffle(all.filter((o) => o.id !== p.id && (o[q.from] || isFilled(o)))).sort((a, b) => near.has(b.id) - near.has(a.id) || ((b.group || '') === (p.group || '')) - ((a.group || '') === (p.group || '')));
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

// โจทย์ในชุดเดียวกัน: แยกรุ่นจากหัวข้อที่ต่างกัน (ของชุด และที่เพิ่มเอง) ตัวลวงมาจากชุดเดียวกันทั้งหมด
function setQuestion(p, all) {
  const s = setOf(p);
  if (!s) return null;
  const others = all.filter((o) => o.setId === s.id && o.id !== p.id);
  if (!others.length) return null;
  // ชื่อซ้ำกันในชุด ต่อท้ายด้วยรหัสให้แยกออก
  const count = new Map();
  for (const o of [p, ...others]) count.set(norm(o.name), (count.get(norm(o.name)) || 0) + 1);
  const label = (o) => (count.get(norm(o.name)) > 1 && o.code ? `${o.name} (${o.code})` : o.name);
  const heads = new Map([...(s.fields || []), ...ownFields()].map((f) => [norm(f.name), f]));
  for (const f of shuffle([...heads.values()])) {
    const val = (o) => String(fieldValue(o, f.name)).trim();
    const v = val(p);
    // ตัวอื่นในชุดมีค่าเดียวกัน แยกด้วยหัวข้อนี้ไม่ได้
    if (!v || others.some((o) => norm(val(o)) === norm(v))) continue;
    // ตัวไหนมีค่านี้ (ชื่อตัวลวงต้องไม่ซ้ำกับคำตอบ ไม่งั้นแยกไม่ออก)
    const which = () => {
      const wrong = shuffle(others.filter((o) => isFilled(o) && label(o) !== label(p))).slice(0, 3);
      return wrong.length ? { product: p, ask: `ชุด "${s.name}" ตัวไหนมี${f.name}แบบนี้`, prompt: v, image: false, choices: shuffle([p, ...wrong]).map((o) => ({ id: o.id, text: label(o) })) } : null;
    };
    // ตัวนี้มีค่าอะไร
    const what = () => {
      const seen = new Set([norm(v)]);
      const wrong = [];
      for (const o of shuffle(others)) {
        const ov = val(o);
        if (!ov || seen.has(norm(ov))) continue;
        seen.add(norm(ov));
        wrong.push({ id: o.id, text: ov });
        if (wrong.length === 3) break;
      }
      return wrong.length ? { product: p, ask: `${f.name}ของตัวนี้คือ`, prompt: label(p), image: false, choices: shuffle([{ id: p.id, text: v }, ...wrong]) } : null;
    };
    // สุ่มว่าถามแบบไหน แบบนั้นถามไม่ได้ค่อยใช้อีกแบบ
    const [a, b] = shuffle([which, what]);
    const q = a() || b();
    if (q) return q;
  }
  return null;
}

// มีข้อมูลพอให้ควิซถามได้กี่ตัว
export function quizCount() {
  const all = products();
  return all.filter((p) => question(p, all) || setQuestion(p, all)).length;
}

export function makeQuiz(n = 8) {
  const all = products();
  const ranked = all.map((p) => ({ p, k: Math.random() ** (1 / weight(p)) })).sort((a, b) => b.k - a.k);
  const out = [];
  for (const { p } of ranked) {
    const q = (p.setId && Math.random() < 0.6 && setQuestion(p, all)) || question(p, all) || setQuestion(p, all);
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

// ---------- โปรแกรมและที่มาข้อมูล ----------

// ชนิดของกล่องในแผนผัง ทุกชนิดเก็บใน programs (ไม่มี kind = โปรแกรม)
export const KINDS = {
  program: { icon: '🖥️', name: 'โปรแกรม' },
  file: { icon: '📊', name: 'ไฟล์ / ชีต' },
  db: { icon: '🗄️', name: 'ฐานข้อมูล / ตาราง' },
  person: { icon: '👤', name: 'คน / แผนก' },
  outside: { icon: '🌐', name: 'ระบบภายนอก / เว็บ' },
  paper: { icon: '✍️', name: 'เอกสาร / คีย์มือ' },
};
export const kindOf = (p) => (p && KINDS[p.kind] ? p.kind : 'program');
export const nodeIcon = (p) => p?.icon || KINDS[kindOf(p)].icon;

// เดาชนิดจากชื่อที่พิมพ์ ใช้เป็นค่าเริ่มต้นตอนสร้างการ์ดใหม่
export function guessKind(name) {
  const s = norm(name);
  if (/\.(xlsx?|xlsm|csv)$|excel|ชีต|sheet/.test(s)) return 'file';
  if (/^(คุณ|พี่|น้อง|แผนก|ฝ่าย|ทีม)/.test(s)) return 'person';
  if (/^https?:|www\.|\.com|\.co\.th|เว็บ/.test(s)) return 'outside';
  if (/ฐานข้อมูล|database|^db\b|ตาราง|sql/.test(s)) return 'db';
  if (/ใบ|แบบฟอร์ม|เอกสาร|กระดาษ/.test(s)) return 'paper';
  return 'program';
}

export const HOW = ['อัตโนมัติ', 'Export / Import ไฟล์', 'คัดลอกวาง', 'อีเมล / แชต', 'คนคีย์'];
export const WHEN = ['ทุกวัน', 'ทุกเช้า', 'ทุกสัปดาห์', 'สิ้นเดือน', 'เมื่อมีงาน', 'ตลอดเวลา'];

// ยังไม่ได้เขียนอะไรเลย: การ์ดที่สร้างไว้ตอนเชื่อมต่อ หรือที่ตั้งแต่ชื่อไว้
export const isBlankCard = (p) => !!p.stub || !['does', 'where', 'about', 'data', 'calc', 'asks', 'issues', 'steps', 'body'].some((k) => (p[k] || '').trim());

export const findProgram = (name, except) => (norm(name) && programs().find((p) => p.id !== except && norm(p.name) === norm(name))) || null;

// เส้นที่ชี้เข้ามา / ออกไป พร้อมการ์ดอีกฝั่ง (node)
export const incoming = (id) => programs().flatMap((o) => (o.id === id ? [] : (o.links || []).filter((l) => l.to === id).map((l) => ({ ...l, node: o }))));
export const outgoing = (p) => (p.links || []).map((l) => ({ ...l, node: store.get('programs', l.to) })).filter((l) => l.node && l.to !== p.id);

// ---------- วิธีใช้ทีละข้อ ----------

// ข้อความวิธีใช้เดิม (หรือที่เวอร์ชันเก่าแก้) แยกเป็นข้อตามบรรทัด "… → ชื่อ" ท้ายบรรทัดคือข้อที่พาไปอีกโปรแกรม
export function parseSteps(text) {
  return String(text || '')
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(\d+\s*[.)]|[-•*])\s*/, '').trim())
    .filter(Boolean)
    .map((line) => {
      const m = line.match(/^(.*?)\s*→\s*([^→]+)$/);
      const to = m && findProgram(m[2]);
      return to ? { text: m[1].trim(), to: to.id } : { text: line, to: '' };
    });
}

export const stepsOf = (p) => (Array.isArray(p?.stepList) && (p.steps || '') === (p.stepsAt || '') ? p.stepList : parseSteps(p?.steps));

export const stepsText = (list) =>
  list
    .map((s, i) => {
      const to = s.to && store.get('programs', s.to);
      return `${i + 1}. ${inlineText(s.text)}${to ? ` → ${to.name}` : ''}`.trim();
    })
    .join('\n');

// ขั้นตอนของตัวอื่นที่พาเข้ามาที่ตัวนี้ { n (ข้อที่), text, node }
export const stepsInto = (id) =>
  programs().flatMap((o) => (o.id === id ? [] : stepsOf(o).map((s, i) => ({ ...s, n: i + 1, node: o })).filter((s) => s.to === id)));

// ขั้นตอนของตัวนี้ที่พาไปตัวอื่น
export const stepsOut = (p) => stepsOf(p).map((s, i) => ({ ...s, n: i + 1, node: s.to && s.to !== p.id ? store.get('programs', s.to) : null })).filter((s) => s.node);

// ---------- ใครใช้ (แผนกและตำแหน่ง) ----------

const byTh = (a, b) => a.localeCompare(b, 'th');

export const usersOf = (p) => (p?.users || []).map((u) => ({ ...u, roles: u.roles || [], use: u.use || '', node: u.dept !== p.id && store.get('programs', u.dept) })).filter((u) => u.node);

// โปรแกรมที่แผนกนี้ใช้ [{ program, roles, use }]
export const usedBy = (deptId) => programs().flatMap((p) => usersOf(p).filter((u) => u.dept === deptId).map((u) => ({ program: p, roles: u.roles, use: u.use })));

// แผนกที่มีโปรแกรมใช้อยู่
export function departments() {
  const ids = new Set(programs().flatMap((p) => usersOf(p).map((u) => u.dept)));
  return programs().filter((p) => ids.has(p.id));
}

export const rolesOf = (deptId) => [...new Set(usedBy(deptId).flatMap((u) => u.roles))].sort(byTh);
export const allRoles = () => [...new Set(programs().flatMap((p) => usersOf(p).flatMap((u) => u.roles)))].sort(byTh);

// โปรแกรมของแผนก (และตำแหน่ง ถ้าเลือก) ตำแหน่งที่ไม่ระบุ = ทุกตำแหน่งในแผนกนั้นใช้
export const programsOf = (deptId, role = '') =>
  usedBy(deptId)
    .filter((u) => !role || !u.roles.length || u.roles.includes(role))
    .map((u) => u.program);

const withSteps = (rec, list) => {
  const steps = stepsText(list);
  return { ...rec, stepList: list, steps, stepsAt: steps };
};

// ลบการ์ด: เอาเส้นเชื่อมและข้อที่พามาหาตัวนี้ออก งานประจำที่ผูกไว้ไม่ผูกต่อ
export function deleteProgram(id, opts) {
  store.batch(() => {
    for (const o of store.all('programs')) {
      if (o.id === id) continue;
      const fields = {};
      if (o.links?.some((l) => l.to === id)) fields.links = o.links.filter((l) => l.to !== id);
      const list = stepsOf(o);
      if (list.some((s) => s.to === id)) Object.assign(fields, withSteps({}, list.map((s) => (s.to === id ? { ...s, to: '' } : s))));
      if (o.users?.some((u) => u.dept === id)) fields.users = o.users.filter((u) => u.dept !== id);
      if (Object.keys(fields).length) store.patch('programs', o.id, fields);
    }
    for (const h of routines()) if (h.programId === id) store.patch('habits', h.id, { programId: '' });
    store.remove('programs', id);
  }, opts);
}

const DETAIL = ['label', 'part', 'how', 'when', 'who', 'next'];
const detail = (r) => Object.fromEntries(DETAIL.map((k) => [k, String(r[k] || '').trim()]).filter(([, v]) => v));

// การ์ดเปล่าที่สร้างจากการพิมพ์ชื่อตอนเชื่อมต่อ รอกรอกทีหลัง
export function addStub(name, kind, opts) {
  const k = KINDS[kind] ? kind : 'program';
  return store.put('programs', { name: String(name).trim(), kind: k, icon: KINDS[k].icon, does: '', where: '', steps: '', issues: '', mine: false, links: [], stub: true, createdAt: Date.now() }, opts);
}

// บันทึกการ์ดพร้อมเส้นเชื่อมทั้งสองฝั่ง ส่วนไหนเป็น null = ไม่แตะ (ของที่อีกเครื่องเพิ่งเพิ่มจะได้ไม่หาย)
// ins / outs: [{ id, label, part, how, when, who, next }]  steps: [{ text, id }] (id = ข้อนี้พาไปที่ไหน)  users: [{ id (แผนก), roles, use }]
export function saveProgram(rec, { ins = null, outs = null, steps = null, users = null } = {}, opts) {
  const id = rec.id || uid();
  const there = (x) => !!x && x !== id && !!store.get('programs', x);
  let saved;
  store.batch(() => {
    const next = { links: [], ...rec, id };
    if (outs) next.links = outs.filter((r) => there(r.id)).map((r) => ({ to: r.id, ...detail(r) }));
    if (users) {
      // แผนกเดียวกันหลายแถว รวมตำแหน่งเป็นแถวเดียว
      const byDept = new Map();
      for (const r of users) {
        if (!there(r.id)) continue;
        const cur = byDept.get(r.id) || { dept: r.id, roles: [], use: '' };
        cur.roles = [...new Set([...cur.roles, ...(r.roles || []).map((x) => String(x).trim()).filter(Boolean)])];
        cur.use = [cur.use, String(r.use || '').trim()].filter(Boolean).join(' · ');
        byDept.set(r.id, cur);
      }
      next.users = [...byDept.values()];
    }
    const list = steps && steps.map((r) => ({ text: String(r.text || '').trim(), to: there(r.id) ? r.id : '' })).filter((s) => s.text || s.to);
    saved = store.put('programs', list ? withSteps(next, list) : next);
    if (!ins) return;
    const want = new Map();
    for (const r of ins) if (there(r.id)) want.set(r.id, [...(want.get(r.id) || []), { to: id, ...detail(r) }]);
    for (const o of store.all('programs')) {
      if (o.id === id) continue;
      const had = (o.links || []).filter((l) => l.to === id);
      const now = want.get(o.id) || [];
      if (JSON.stringify(had) !== JSON.stringify(now)) store.patch('programs', o.id, { links: [...(o.links || []).filter((l) => l.to !== id), ...now] });
    }
  }, opts);
  return saved;
}

// ---------- ค้นหาการ์ด ----------

// ข้อความทั้งใบแยกตามหัวข้อ [ชื่อหัวข้อ, ข้อความ] ใบที่ยังไม่แก้ไม่ต้องแปลงซ้ำทุกตัวอักษรที่พิมพ์ค้นหา
const texts = new Map();
function textOf(p) {
  const old = texts.get(p.id);
  if (old?.at === p.updatedAt) return old.list;
  const list = [
    ['ใช้ทำอะไร', p.does],
    ['คืออะไร', plain(p.about)],
    ['เปิดที่ไหน', p.where],
    ['วิธีใช้', stepsText(stepsOf(p))],
    ['การคำนวณ', plain(p.calc)],
    ['ข้อมูลและตาราง', plain(p.data)],
    ['ปัญหาที่เคยเจอ', plain(p.issues)],
    ['ต้องไปถาม', plain(p.asks)],
    ['จดเพิ่มเติม', plain(p.body)],
  ].filter(([, v]) => v);
  texts.set(p.id, { at: p.updatedAt, list });
  return list;
}

// คืน [{ program, hit }] ชื่อตรงมาก่อน hit = { where: หัวข้อที่เจอ, text: ข้อความรอบๆ } ถ้าไม่ได้เจอในชื่อ
export function searchPrograms(query) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const out = [];
  for (const p of programs()) {
    const name = p.name.toLowerCase();
    const left = words.filter((w) => !name.includes(w));
    if (!left.length) {
      out.push({ program: p, hit: null });
      continue;
    }
    const near = [
      ...textOf(p),
      ['ใครใช้', usersOf(p).map((u) => [u.node.name, ...u.roles].join(' ')).join(', ')],
      ['รับข้อมูลจาก', incoming(p.id).map((l) => `${l.node.name} ${l.label || ''}`.trim()).join(', ')],
      ['ส่งข้อมูลไปที่', outgoing(p).map((l) => `${l.node.name} ${l.label || ''}`.trim()).join(', ')],
    ];
    if (!left.every((w) => near.some(([, v]) => v.toLowerCase().includes(w)))) continue;
    const [where, text] = near.find(([, v]) => v.toLowerCase().includes(left[0]));
    // เริ่มที่ต้นคำที่เจอ จอแคบจะได้ไม่ตัดคำนั้นทิ้ง
    const i = text.slice(0, text.toLowerCase().indexOf(left[0])).search(/\S*$/);
    out.push({ program: p, hit: { where, text: `${i ? '…' : ''}${text.slice(i, i + 90).replace(/\s+/g, ' ').trim()}` } });
  }
  return out.sort((a, b) => !!a.hit - !!b.hit);
}

// ---------- แผนผังโปรแกรม ----------

// จัดชั้น: ตัวที่ไม่มีเส้นชี้เข้าอยู่บนสุด ตัวที่รับต่ออยู่ชั้นล่างลงไป (วงกลับมาหาตัวเองไม่นับ)
// edges: [{ from, to }] ทั้งเส้นส่งข้อมูลและข้อที่พาไปอีกโปรแกรม
export function mapLayers(list, edges) {
  const ids = new Set(list.map((p) => p.id));
  const next = new Map(list.map((p) => [p.id, []]));
  for (const e of edges) if (ids.has(e.from) && ids.has(e.to) && e.from !== e.to && !next.get(e.from).includes(e.to)) next.get(e.from).push(e.to);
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
