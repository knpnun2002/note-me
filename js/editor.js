// ตัวเขียนโน้ตแบบบล็อก ใช้ contenteditable กล่องเดียว แต่ละบล็อกคือ <div class="b" data-t="ชนิด">
// การพิมพ์ปกติปล่อยให้เบราว์เซอร์ทำเอง (คีย์บอร์ดไทยและคำแนะนำบนมือถือทำงานตามปกติ)
// ส่วนที่ข้ามบล็อก (ขึ้นบรรทัด รวมบรรทัด ลบหลายบรรทัด วาง) จัดการเองเพื่อให้โครงไม่พัง
//
// ตำแหน่งในเอกสาร = [ลำดับบล็อก, ตัวอักษรที่] และช่วงที่เลือก = { a: เริ่ม, z: จบ }
//
// steps: true = รายการขั้นตอน ทุกบรรทัดเป็นข้อที่นับเลขเอง (วิธีใช้โปรแกรม)
//   ข้อที่พาไปการ์ดอื่นมี data-to = id ปลายทาง ป้ายชื่อท้ายข้อวาดด้วย CSS จาก data-go จึงไม่กวนเคอร์เซอร์
// foldHeads: n = หัวข้อย่อยพับได้ และพับไว้ก่อนถ้ามีตั้งแต่ n หัวข้อ (data-shut อยู่บนจอเท่านั้น ไม่เก็บในเนื้อหา)

import * as B from './blocks.js';
import { esc } from './utils.js';
import { icon } from './ui.js';

const HINT = { h1: 'หัวข้อใหญ่', h2: 'หัวข้อย่อย', ul: 'รายการ', ol: 'รายการ', todo: 'สิ่งที่ต้องทำ', call: 'ข้อความสำคัญ', q: 'คำถาม', a: 'คำตอบ' };

// เมนู "/" keys: คำที่พิมพ์ค้นได้นอกจากชื่อ
export const MENU = [
  ['h1', 'หัวข้อใหญ่', 'heading', 'h1 heading title'],
  ['h2', 'หัวข้อย่อย', 'heading', 'h2 heading sub'],
  ['ul', 'รายการ', 'list', 'bullet list จุด'],
  ['ol', 'ลำดับเลข', 'olist', 'number list 123 ขั้นตอน'],
  ['todo', 'เช็กลิสต์', 'habits', 'todo check งาน ติ๊ก'],
  ['call', 'กล่องสี', 'bulb', 'callout box สำคัญ'],
  ['q', 'ถาม-ตอบ', 'help', 'question toggle quiz คำถาม ทบทวน'],
  ['go', 'ไปโปรแกรมอื่น', 'link', 'link go program ลิงก์'],
  ['hr', 'เส้นคั่น', 'minus', 'divider line'],
  ['emoji', 'อิโมจิ', 'smile', 'emoji icon'],
  ['color', 'สี', 'palette', 'color highlight ไฮไลต์'],
  ['p', 'ข้อความธรรมดา', 'text', 'text paragraph'],
];

const len = (el) => el.textContent.length;
const IN_STEPS = ['go', 'emoji', 'color'];
// คำสั่งที่เปลี่ยนชนิดบรรทัด ใช้ในรายการขั้นตอนไม่ได้
const SHAPES = ['h1', 'h2', 'head', 'ul', 'ol', 'todo', 'call', 'q', 'hr', 'in', 'out', 'box', 'plain'];

// ข้อความใน element เป็นช่วงๆ พร้อมตัวหนาและสี
function readSegs(el) {
  const out = [];
  const walk = (node, ink) => {
    if (node.nodeType === 3) return out.push({ ...ink, s: node.data.replace(/\u00a0/g, ' ').replace(/\u200b/g, '') });
    if (node.nodeType !== 1) return;
    const next = { ...ink };
    const w = node.style?.fontWeight;
    if (node !== el) {
      if (w) next.b = w === 'bold' || Number(w) >= 600;
      else if (node.nodeName === 'B' || node.nodeName === 'STRONG') next.b = true;
      if (node.dataset.c) next.c = node.dataset.c;
      if (node.dataset.h) next.h = node.dataset.h;
    }
    node.childNodes.forEach((k) => walk(k, next));
  };
  walk(el, {});
  // หัวข้อหนาอยู่แล้ว ไม่ต้องเก็บตัวหนาซ้ำ
  return B.mergeSegs(/^h/.test(el.dataset.t) ? out.map((g) => ({ ...g, b: false })) : out);
}

// qa: ใช้บล็อกถาม-ตอบได้ไหม  hint(ลำดับ, จำนวน): ข้อความจางในบรรทัดว่าง  goLabel(id): ชื่อการ์ดปลายทางของข้อ ('' = ไม่มีแล้ว)
// onBottom: ออกทางด้านล่าง (ลูกศรลงที่บรรทัดสุดท้าย หรือ Enter บนข้อว่าง)  onGo(id): แตะป้ายท้ายข้อ
export function mountEditor(root, { onChange = () => {}, onSelect = () => {}, onBox = () => {}, onTop = () => {}, onTool = () => {}, onBottom = null, onGo = () => {}, steps = false, qa = true, foldHeads = 0, hint = null, goLabel = () => '' } = {}) {
  const BASE = steps ? 'ol' : 'p';
  const items = MENU.filter(([t]) => (steps ? IN_STEPS.includes(t) : t !== 'go' && (qa || t !== 'q')));
  root.contentEditable = 'true';
  root.setAttribute('role', 'textbox');
  root.setAttribute('aria-multiline', 'true');
  root.classList.toggle('folds', !!foldHeads);

  let saved = null; // ช่วงที่เลือกล่าสุด ใช้ตอนกดปุ่มแล้วเคอร์เซอร์หลุดจากช่อง
  let composing = false;
  let cur = { json: '', sel: null };
  let undo = [];
  let redo = [];
  let lastAt = 0;
  let runAt = 0;
  let lastKind = '';
  let menu = null;
  let native = false; // กำลังสั่งเบราว์เซอร์เอง (Safari ส่ง beforeinput กลับมาด้วย ต้องไม่วนซ้ำ)
  let nextInk = null; // สีของตัวที่จะพิมพ์ต่อ ใช้ตอนเลือก "ปกติ" ท้ายข้อความสี

  const kids = () => [...root.children];
  const isHead = (el) => el.dataset.t === 'h1' || el.dataset.t === 'h2';
  const isSub = (el) => el.dataset.t === 'h2';
  const at = (i) => root.children[i];
  const indexOf = (el) => Array.prototype.indexOf.call(root.children, el);
  const write = (el, segs) => (el.innerHTML = B.segsHtml(segs) || '<br>');
  const make = (b) => {
    const t = document.createElement('template');
    t.innerHTML = B.blockHtml(b);
    const el = t.content.firstElementChild;
    if (b.t === 'q') el.dataset.open = '1';
    setGo(el, b.to);
    return el;
  };
  const setGo = (el, to) => {
    if (to) el.dataset.to = to;
    else delete el.dataset.to;
  };

  const readBlock = (el) => {
    const d = el.dataset;
    const b = { t: d.t, x: d.t === 'hr' ? '' : B.segsToText(readSegs(el)) };
    if (d.i) b.i = Number(d.i);
    if (d.t === 'ol') b.n = Number(d.n) || 1;
    if (d.to) b.to = d.to;
    if (d.t === 'todo') b.done = !!d.done;
    if (d.t === 'call') {
      if (d.box) b.c = d.box;
      if (d.e && d.e !== B.BOX_ICON) b.e = d.e;
    }
    return b;
  };
  const read = () => kids().map(readBlock);

  // ---------- ช่วงที่เลือก ----------

  function pos(node, off) {
    if (node === root) return off < root.childNodes.length ? [off, 0] : [root.children.length - 1, len(root.lastElementChild)];
    let el = node;
    while (el.parentNode !== root) el = el.parentNode;
    const r = document.createRange();
    r.selectNodeContents(el);
    r.setEnd(node, off);
    return [indexOf(el), r.toString().length];
  }

  function live() {
    const s = getSelection();
    if (!s.rangeCount || !root.children.length) return null;
    const r = s.getRangeAt(0);
    if (!root.contains(r.startContainer) || !root.contains(r.endContainer)) return null;
    const a = pos(r.startContainer, r.startOffset);
    let z = r.collapsed ? a : pos(r.endContainer, r.endOffset);
    // คลิกสามครั้งเพื่อเลือกทั้งบรรทัด เบราว์เซอร์เลือกเลยไปถึงต้นบรรทัดถัดไป
    if (z[0] > a[0] && z[1] === 0 && a[1] === 0) z = [z[0] - 1, len(at(z[0] - 1))];
    return { a, z };
  }

  const end = () => [root.children.length - 1, len(root.lastElementChild)];
  const sel = () => {
    const s = live() || saved || { a: end(), z: end() };
    const fix = ([i, o]) => (i < root.children.length ? [i, Math.min(o, len(at(i)))] : end());
    return { a: fix(s.a), z: fix(s.z) };
  };
  const same = (s) => s.a[0] === s.z[0] && s.a[1] === s.z[1];

  function point([i, off]) {
    const el = at(i);
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let last = null;
    for (let n = w.nextNode(); n; n = w.nextNode()) {
      if (off <= n.length) return [n, off];
      off -= n.length;
      last = n;
    }
    return last ? [last, last.length] : [el, 0];
  }

  function place(s, focus = true) {
    saved = s;
    unfold(at(s.a[0]));
    unfold(at(s.z[0]));
    if (focus && document.activeElement !== root) root.focus({ preventScroll: true });
    if (document.activeElement !== root) return;
    const [an, ao] = point(s.a);
    const [zn, zo] = same(s) ? [an, ao] : point(s.z);
    getSelection().setBaseAndExtent(an, ao, zn, zo);
    reveal();
  }

  // บรรทัดที่พับอยู่ใต้หัวข้อย่อย: กางหัวข้อนั้นก่อน เคอร์เซอร์อยู่ในที่มองไม่เห็นไม่ได้
  function unfold(el) {
    if (!foldHeads || !el?.classList.contains('fold')) return;
    let h = el;
    while (h && !isHead(h)) h = h.previousElementSibling;
    if (!h?.dataset.shut) return;
    delete h.dataset.shut;
    refresh();
  }
  // ช่วงที่เลือกคร่อมเนื้อหาที่พับอยู่: กางให้เห็นก่อน คืน true = ยังไม่ต้องลบ
  function showHidden(s) {
    const hidden = foldHeads ? kids().slice(s.a[0], s.z[0] + 1).filter((el) => el.classList.contains('fold')) : [];
    hidden.forEach(unfold);
    if (hidden.length) place(s);
    return !!hidden.length;
  }

  // เลื่อนให้เห็นบรรทัดที่กำลังพิมพ์
  function reveal() {
    const box = root.closest('[data-scroll]');
    const s = getSelection();
    if (!box || !s.rangeCount || document.activeElement !== root) return;
    const el = at((live() || saved)?.z[0]);
    const r = s.getRangeAt(0).getClientRects()[0] || el?.getBoundingClientRect();
    if (!r) return;
    const v = box.getBoundingClientRect();
    if (r.bottom > v.bottom - 16) box.scrollTop += r.bottom - v.bottom + 32;
    else {
      // แถบสารบัญที่ติดอยู่บนสุดบังบรรทัดได้
      const top = v.top + (box.querySelector('[data-lid]')?.offsetHeight || 0);
      if (r.top < top + 8) box.scrollTop -= top - r.top + 24;
    }
  }

  // ---------- จัดโครงให้ถูกต้องเสมอ ----------

  function refresh() {
    // เบราว์เซอร์อาจแทรก element อื่นเข้ามา เก็บข้อความไว้แล้วจัดใหม่เป็นบล็อก
    if ([...root.childNodes].some((n) => n.nodeType !== 1 || !n.classList.contains('b') || n.querySelector('div, p'))) {
      const s = live();
      for (const n of [...root.childNodes]) {
        if (n.nodeType === 1 && n.classList.contains('b')) {
          if (n.querySelector('div, p')) write(n, readSegs(n));
          continue;
        }
        const text = n.textContent;
        if (!text.trim()) n.remove();
        else n.replaceWith(make({ t: BASE, x: text }));
      }
      if (s && root.children.length) place({ a: [Math.min(s.a[0], root.children.length - 1), s.a[1]], z: [Math.min(s.a[0], root.children.length - 1), s.a[1]] }, false);
    }
    if (!root.children.length || root.lastElementChild.dataset.t === 'hr') root.append(make({ t: BASE, x: '' }));
    if (steps)
      for (const el of kids()) {
        if (el.dataset.t !== 'ol') el.replaceWith(make({ t: 'ol', x: readBlock(el).x }));
        else {
          delete el.dataset.i;
          const name = el.dataset.to && goLabel(el.dataset.to);
          if (name) el.dataset.go = name;
          else {
            delete el.dataset.to;
            delete el.dataset.go;
          }
        }
      }
    let q = null;
    for (const el of kids()) {
      const t = el.dataset.t;
      if (t === 'a' && !q) el.dataset.t = 'p';
      else if (q && t !== 'a' && q.nextElementSibling === el) el.before(make({ t: 'a', x: '' }));
      if (t === 'q') q = el;
      else if (t !== 'a') q = null;
    }
    if (root.lastElementChild.dataset.t === 'q') root.append(make({ t: 'a', x: '' }));
    const els = kids();
    const rows = els.map((el) => ({ t: el.dataset.t, i: Number(el.dataset.i) || 0, n: Number(el.dataset.s) || 1 }));
    // ข้อที่ไม่ใช่ข้อแรกของชุดนับต่อจากข้อบนเสมอ ลบข้อแรกทิ้งแล้วจะได้กลับมาเริ่มที่ 1
    B.numbers(rows.map((b) => ({ ...b, n: 1 }))).forEach((n, k) => {
      if (n === 1 || !els[k].dataset.s) return;
      delete els[k].dataset.s;
      rows[k].n = 1;
    });
    const nums = B.numbers(rows);
    let fold = false;
    let shut = false;
    els.forEach((el, k) => {
      const t = el.dataset.t;
      if (t === 'ol') el.dataset.n = nums[k];
      if (t === 'q') fold = !el.dataset.open;
      if (isHead(el)) shut = !!el.dataset.shut;
      el.classList.toggle('fold', (t === 'a' && fold) || (shut && !isHead(el)));
      if (t === 'hr') return;
      const blank = !el.textContent;
      if (blank && !composing && !el.querySelector('br')) el.innerHTML = '<br>';
      el.classList.toggle('empty', blank);
      const ghost = ((steps || (t === 'p' && els.length === 1)) && hint?.(k, els.length)) || HINT[t] || (els.length === 1 ? 'แตะแล้วพิมพ์ได้เลย' : 'พิมพ์ต่อ หรือพิมพ์ / เพื่อเลือกรูปแบบ');
      if (el.dataset.hint !== ghost) el.dataset.hint = ghost;
    });
    B.markBoxes(els);
  }

  function changed(kind = 'op') {
    refresh();
    const json = JSON.stringify(read());
    const now = Date.now();
    if (json !== cur.json) {
      // พิมพ์ติดกันนับเป็นการย้อนครั้งเดียว
      if (!(kind === 'type' && lastKind === 'type' && now - lastAt < 900 && now - runAt < 5000)) {
        undo.push(cur);
        if (undo.length > 200) undo.shift();
        runAt = now;
      }
      redo = [];
      lastAt = now;
      lastKind = kind;
      cur = { json, sel: live() || saved };
      onChange();
    }
    notify();
  }

  // auto: หัวข้อย่อยที่ยังไม่เคยแสดง พับไว้ก่อนไหม หัวข้อที่แสดงอยู่แล้วคงไว้อย่างเดิม
  function render(list, auto = false) {
    const nums = B.numbers(list);
    const was = new Map(foldHeads ? kids().filter(isSub).map((el) => [el.textContent, !!el.dataset.shut]) : []);
    root.innerHTML = list.map((b, k) => B.blockHtml(b, nums[k])).join('');
    if (steps) list.forEach((b, k) => setGo(at(k), b.to));
    if (foldHeads) {
      const heads = kids().filter(isSub);
      for (const el of heads) if (was.get(el.textContent) ?? (auto && heads.length >= foldHeads)) el.dataset.shut = '1';
    }
    refresh();
  }

  function travel(from, to) {
    const next = from.pop();
    if (!next) return;
    closeMenu();
    to.push(cur);
    cur = next;
    const s = next.sel;
    render(JSON.parse(next.json));
    kids().forEach((el) => el.dataset.t === 'q' && (el.dataset.open = '1'));
    refresh();
    lastKind = 'travel';
    if (s) place({ a: clampPos(s.a), z: clampPos(s.z) });
    onChange();
    notify();
  }
  const clampPos = ([i, o]) => (i < root.children.length ? [i, Math.min(o, len(at(i)))] : end());

  // ---------- คำสั่งแก้ไข ----------

  // ลบช่วงที่เลือก คืนตำแหน่งเคอร์เซอร์
  function cut(s) {
    const [i, ao] = s.a;
    const [j, zo] = s.z;
    if (same(s)) return s.a;
    const first = at(i);
    if (i === j) {
      const segs = readSegs(first);
      write(first, [...B.cutSegs(segs, 0, ao), ...B.cutSegs(segs, zo)]);
      return s.a;
    }
    const all = i === 0 && ao === 0 && j === root.children.length - 1 && zo === len(at(j));
    const segs = [...B.cutSegs(readSegs(first), 0, ao), ...B.cutSegs(readSegs(at(j)), zo)];
    // ป้ายปลายทางอยู่ท้ายข้อ: เหลืออยู่ก็ต่อเมื่อท้ายข้อสุดท้ายไม่ได้ถูกลบ
    setGo(first, zo < len(at(j)) && at(j).dataset.to);
    kids().slice(i + 1, j + 1).forEach((el) => el.remove());
    if (all || first.dataset.t === 'hr') first.replaceWith(make({ t: BASE, x: B.segsToText(segs) }));
    else write(first, segs);
    return s.a;
  }

  function insert(text, focus = true, style = {}, kind = 'op') {
    const [i, o] = cut(sel());
    const el = at(i);
    const segs = readSegs(el);
    const before = B.cutSegs(segs, 0, o);
    const ink = before[before.length - 1] || {};
    write(el, [...before, { ...ink, ...style, s: text }, ...B.cutSegs(segs, o)]);
    const p = [i, o + text.length];
    place({ a: p, z: p }, focus);
    changed(kind);
  }

  const setType = (el, b) => {
    const now = readBlock(el);
    const next = make({ x: now.x, ...(B.LISTS.includes(b.t) && B.LISTS.includes(now.t) && now.i ? { i: now.i } : {}), ...b });
    el.replaceWith(next);
    return next;
  };

  function enter() {
    const [i, o] = cut(sel());
    const el = at(i);
    const t = el.dataset.t;
    const b = readBlock(el);
    if (t === 'q') {
      // จบคำถาม ไปพิมพ์คำตอบต่อ
      el.dataset.open = '1';
      const right = B.cutSegs(readSegs(el), o);
      if (right.length) {
        write(el, B.cutSegs(readSegs(el), 0, o));
        el.after(make({ t: 'a', x: B.segsToText(right) }));
      }
      refresh();
      return done([i + 1, 0]);
    }
    if (steps && !len(el) && !b.to) {
      // Enter บนข้อว่าง = จบรายการ ไปส่วนถัดไป
      if (el.nextElementSibling) return done([i + 1, 0]);
      if (i) {
        el.remove();
        saved = { a: end(), z: end() };
        changed();
      }
      return onBottom?.();
    }
    if (!steps && !len(el) && t !== 'p') {
      // กด Enter บนบรรทัดเปล่า = ออกจากรายการหรือกล่อง
      if (b.i) el.dataset.i = b.i - 1;
      else if (t === 'a' && el.previousElementSibling?.dataset.t === 'q') el.after(make({ t: 'p', x: '' }));
      else setType(el, { t: 'p' });
      return done([t === 'a' && at(i).dataset.t === 'a' ? i + 1 : i, 0]);
    }
    const segs = readSegs(el);
    // ป้ายปลายทางไปกับข้อความส่วนท้าย
    const next = { ...b, t: /^h/.test(t) ? 'p' : t, done: false, to: o < len(el) ? b.to : '' };
    if (o === 0 && len(el)) {
      delete next.to;
      el.before(make({ ...next, x: '' }));
      return done([i + 1, 0]);
    }
    write(el, B.cutSegs(segs, 0, o));
    if (next.to) setGo(el, '');
    el.after(make({ ...next, x: B.segsToText(B.cutSegs(segs, o)) }));
    done([i + 1, 0]);
  }

  // ลบที่ต้นบรรทัด: ลดเยื้อง → กลับเป็นข้อความธรรมดา → รวมกับบรรทัดบน
  function backspace() {
    const { a } = sel();
    const el = at(a[0]);
    const t = el.dataset.t;
    const prev = el.previousElementSibling;
    if (steps) {
      // ข้อว่างที่เหลือแต่ป้าย เอาป้ายออกก่อน
      if (!len(el) && el.dataset.to) {
        setGo(el, '');
        return done(a);
      }
      if (!prev) return onTop();
      const p = [a[0] - 1, len(prev)];
      write(prev, [...readSegs(prev), ...readSegs(el)]);
      setGo(prev, el.dataset.to || prev.dataset.to);
      el.remove();
      return done(p);
    }
    if (Number(el.dataset.i)) {
      el.dataset.i = Number(el.dataset.i) - 1;
      return done(a);
    }
    if (t === 'a' && prev?.dataset.t === 'q') return place({ a: [a[0] - 1, len(prev)], z: [a[0] - 1, len(prev)] });
    if (t !== 'p' && t !== 'a') {
      if (t === 'q') {
        el.dataset.open = '1';
        for (let n = el.nextElementSibling; n?.dataset.t === 'a'; ) {
          const after = n.nextElementSibling;
          if (len(n)) setType(n, { t: 'p' });
          else n.remove();
          n = after;
        }
      }
      setType(el, { t: 'p' });
      return done(a);
    }
    if (!prev) return onTop();
    if (prev.dataset.t === 'hr') {
      prev.remove();
      return done([a[0] - 1, 0]);
    }
    if (prev.dataset.t === 'a') openAnswer(prev);
    const p = [a[0] - 1, len(prev)];
    write(prev, [...readSegs(prev), ...readSegs(el)]);
    el.remove();
    done(p);
  }

  function joinNext() {
    const { a } = sel();
    const el = at(a[0]);
    const next = el.nextElementSibling;
    if (!next) return;
    if (next.classList.contains('fold') && foldHeads) return unfold(next);
    if (next.dataset.t !== 'hr') {
      if (el.dataset.t === 'q' || next.dataset.t === 'q') return;
      write(el, [...readSegs(el), ...readSegs(next)]);
      if (next.dataset.to) setGo(el, next.dataset.to);
    }
    next.remove();
    done(a);
  }

  function openAnswer(el) {
    let q = el;
    while (q && q.dataset.t !== 'q') q = q.previousElementSibling;
    if (q) q.dataset.open = '1';
  }

  function done(p, focus = true) {
    refresh();
    const s = { a: clampPos(p), z: clampPos(p) };
    place(s, focus);
    changed();
  }

  const chosen = (s) => kids().slice(s.a[0], s.z[0] + 1).filter((el) => el.dataset.t !== 'hr');

  // เปลี่ยนชนิดของบรรทัดที่เลือก กดซ้ำ = กลับเป็นข้อความธรรมดา
  function toggleType(t, extra = {}) {
    const s = sel();
    let els = chosen(s);
    if (!els.length) return;
    // ยังไม่ได้แตะในช่อง: ต่อท้ายเป็นบรรทัดใหม่ ไม่ไปเปลี่ยนบรรทัดสุดท้าย
    if (!live() && !saved && len(root.lastElementChild)) {
      root.append(make({ t: 'p', x: '' }));
      return (saved = { a: end(), z: end() }), toggleType(t, extra);
    }
    if (t === 'q') {
      const el = els[0];
      if (el.dataset.t === 'q') return backspaceAt(el);
      const had = len(el);
      const q = setType(el, { t: 'q' });
      q.dataset.open = '1';
      refresh();
      const i = indexOf(q);
      return done(had ? [i + 1, 0] : [i, 0]);
    }
    const off = els.every((el) => el.dataset.t === t) && !Object.keys(extra).length;
    els = els.map((el) => setType(el, off ? { t: 'p' } : { t, ...(el.dataset.t === t ? readBlock(el) : {}), ...extra }));
    refresh();
    place({ a: clampPos(s.a), z: clampPos(s.z) });
    changed();
  }
  function backspaceAt(el) {
    saved = { a: [indexOf(el), 0], z: [indexOf(el), 0] };
    place(saved);
    backspace();
  }

  function rule() {
    const { z } = sel();
    const el = at(z[0]);
    const hr = make({ t: 'hr', x: '' });
    if (el.dataset.t === 'p' && !len(el)) el.replaceWith(hr);
    else {
      let last = el;
      while (last.nextElementSibling?.dataset.t === 'a') last = last.nextElementSibling;
      last.after(hr);
    }
    if (!hr.nextElementSibling || len(hr.nextElementSibling) || hr.nextElementSibling.dataset.t !== 'p') hr.after(make({ t: 'p', x: '' }));
    done([indexOf(hr) + 1, 0]);
  }

  function indent(d) {
    const s = sel();
    for (const el of chosen(s)) {
      if (!B.LISTS.includes(el.dataset.t)) continue;
      const prev = el.previousElementSibling;
      const max = prev && B.LISTS.includes(prev.dataset.t) ? Math.min(3, (Number(prev.dataset.i) || 0) + 1) : 0;
      el.dataset.i = Math.max(0, Math.min(max, (Number(el.dataset.i) || 0) + d));
    }
    place(s);
    changed();
  }

  // ทำกับข้อความที่เลือก ถ้าไม่ได้เลือก = ทั้งบรรทัด
  function ink(change, focus = true) {
    const s = sel();
    const whole = same(s);
    const [k, v] = Object.entries(change)[0];
    if (whole && !v) {
      // เคอร์เซอร์อยู่ท้ายข้อความสี แล้วเลือก "ปกติ": สีเดิมอยู่ครบ ตัวที่พิมพ์ต่อเป็นสีปกติ
      const segs = readSegs(at(s.a[0]));
      const before = B.cutSegs(segs, 0, s.a[1]);
      if (before[before.length - 1]?.[k] && segs.some((g) => !g[k])) {
        place(s, focus);
        nextInk = { ...nextInk, [k]: undefined };
        return notify();
      }
    }
    for (const el of chosen(s)) {
      const i = indexOf(el);
      const from = whole || i > s.a[0] ? 0 : s.a[1];
      const to = whole || i < s.z[0] ? len(el) : s.z[1];
      const segs = readSegs(el);
      write(el, [...B.cutSegs(segs, 0, from), ...B.cutSegs(segs, from, to).map((g) => ({ ...g, ...change })), ...B.cutSegs(segs, to)]);
    }
    place(s, focus);
    changed();
  }

  function selectedSegs(s) {
    return chosen(s).flatMap((el) => {
      const i = indexOf(el);
      return B.cutSegs(readSegs(el), i > s.a[0] ? 0 : s.a[1], i < s.z[0] ? Infinity : s.z[1]);
    });
  }

  function caretBold() {
    native = true;
    document.execCommand('styleWithCSS', false, false);
    document.execCommand('bold');
    native = false;
  }

  function bold() {
    const s = sel();
    // ยังไม่ได้เลือกข้อความ: ตัวที่พิมพ์ต่อจากนี้เป็นตัวหนา ให้เบราว์เซอร์จำสถานะให้
    if (same(s)) {
      place(s);
      caretBold();
      return notify();
    }
    const segs = selectedSegs(s);
    ink({ b: !segs.every((g) => g.b) });
  }

  // ---------- วาง / คัดลอก ----------

  function insertBlocks(list) {
    if (steps) list = list.filter((b) => b.t !== 'hr' && b.x.trim()).map((b, k, all) => (all.length === 1 && b.t === 'p' ? b : { t: 'ol', x: b.x, to: b.to }));
    else if (!qa) list = list.map((b) => (b.t === 'q' ? { t: 'p', x: `**${B.inlineText(b.x)}**` } : b.t === 'a' ? { ...b, t: 'p' } : b));
    if (!list.length) return;
    const [i, o] = cut(sel());
    let el = at(i);
    const segs = readSegs(el);
    if (list.length === 1 && list[0].t === 'p') {
      const add = B.parseInline(list[0].x);
      write(el, [...B.cutSegs(segs, 0, o), ...add, ...B.cutSegs(segs, o)]);
      return done([i, o + add.reduce((n, g) => n + g.s.length, 0)]);
    }
    const t = el.dataset.t;
    const right = B.cutSegs(segs, o);
    // วางหลายบรรทัดในกล่องหรือคำตอบ: ข้อความธรรมดาอยู่ต่อในกล่องเดิม
    const into = steps ? 'ol' : t === 'call' || t === 'a' ? t : t === 'q' ? 'a' : 'p';
    const tail = el.dataset.to;
    let rows = list.filter((b) => b.t !== 'q' || into === 'p').map((b) => (b.t === 'p' || into === 'a' ? { ...b, t: into } : b));
    if (o || t !== 'p') {
      const [first, ...others] = rows;
      if (first.t === into || t === 'q') {
        write(el, [...B.cutSegs(segs, 0, o), ...B.parseInline(first.x)]);
        if (steps && (first.to || others.length)) setGo(el, first.to);
        rows = others;
      } else write(el, B.cutSegs(segs, 0, o));
    }
    const made = rows.map(make);
    if (!o && t === 'p' && made.length) {
      el.replaceWith(...made);
      el = made[0];
    } else el.after(...made);
    const last = made[made.length - 1] || el;
    if (steps && tail && !last.dataset.to) setGo(last, tail);
    const p = [indexOf(last), len(last)];
    if (right.length) {
      if (last.dataset.t === into) write(last, [...readSegs(last), ...right]);
      else last.after(make({ t: into, x: B.segsToText(right) }));
    }
    done(p);
  }

  function picked() {
    const s = sel();
    if (same(s)) return null;
    return kids()
      .slice(s.a[0], s.z[0] + 1)
      .map((el, k) => {
        const i = s.a[0] + k;
        const from = i === s.a[0] ? s.a[1] : 0;
        const b = readBlock(el);
        const x = B.segsToText(B.cutSegs(readSegs(el), from, i === s.z[0] ? s.z[1] : Infinity));
        // เลือกแค่บางส่วนของบรรทัดเดียว = ข้อความธรรมดา
        return s.a[0] === s.z[0] && (from || s.z[1] < len(el)) ? { t: 'p', x } : { ...b, x };
      });
  }

  function onCopy(e) {
    const list = picked();
    if (!list) return;
    e.preventDefault();
    const named = list.map((b) => (b.to ? { ...b, x: `${b.x} → ${goLabel(b.to)}` } : b));
    e.clipboardData.setData('text/plain', B.toPlainText(named));
    e.clipboardData.setData('text/html', B.toHtml(named));
    e.clipboardData.setData('text/x-noteme', JSON.stringify(list));
    if (e.type === 'cut') done(cut(sel()));
  }

  root.addEventListener('copy', onCopy);
  root.addEventListener('cut', (e) => {
    const s = live();
    if (s && showHidden(s)) return e.preventDefault();
    onCopy(e);
  });
  root.addEventListener('paste', (e) => {
    e.preventDefault();
    closeMenu();
    const over = live();
    if (over && showHidden(over)) return;
    const d = e.clipboardData;
    const own = d.getData('text/x-noteme');
    if (own) return insertBlocks(JSON.parse(own));
    const text = d.getData('text/plain');
    const html = d.getData('text/html');
    const rich = html ? B.fromHtml(html) : [];
    if (rich.some((b) => b.t !== 'p' || /\*\*|\{\{/.test(b.x)) || (!text && rich.length)) return insertBlocks(rich);
    if (text) return insertBlocks(text.includes('\n') ? B.parseBody(B.tidy(text)) : [{ t: 'p', x: text }]);
    if (d.files?.length) onTool('file');
  });
  for (const type of ['dragstart', 'drop']) root.addEventListener(type, (e) => e.preventDefault());

  // ---------- พิมพ์ ----------

  root.addEventListener('compositionstart', () => (composing = true));
  root.addEventListener('compositionend', (e) => {
    composing = false;
    typed(true, e.data);
  });

  root.addEventListener('beforeinput', (e) => {
    if (native) return;
    const type = e.inputType;
    if (type === 'historyUndo' || type === 'historyRedo') {
      e.preventDefault();
      return type === 'historyUndo' ? travel(undo, redo) : travel(redo, undo);
    }
    if (type.startsWith('format')) {
      e.preventDefault();
      if (type === 'formatBold') bold();
      return;
    }
    if (composing || !e.cancelable) return;
    const s = live();
    if (!s) return;
    const el = at(s.a[0]);
    const many = s.a[0] !== s.z[0];
    if (many && showHidden(s)) return e.preventDefault();
    if (type === 'insertParagraph' || type === 'insertLineBreak') {
      e.preventDefault();
      enter();
    } else if (type.startsWith('delete')) {
      if (many) {
        e.preventDefault();
        done(cut(s));
      } else if (same(s)) {
        const back = !type.includes('Forward');
        if (back && s.a[1] === 0) {
          e.preventDefault();
          backspace();
        } else if (!back && s.a[1] === len(el)) {
          e.preventDefault();
          joinNext();
        }
      }
    } else if (many && type.startsWith('insert')) {
      e.preventDefault();
      const text = e.data ?? e.dataTransfer?.getData('text/plain') ?? '';
      if (text) insert(text);
    } else if (nextInk && type === 'insertText' && e.data) {
      e.preventDefault();
      insert(e.data, true, nextInk, 'type');
      nextInk = null;
    }
  });

  root.addEventListener('input', (e) => typed(!e.inputType || e.inputType.startsWith('insert'), e.data));

  // พิมพ์เครื่องหมายต้นบรรทัดแล้วเว้นวรรค เปลี่ยนเป็นบล็อกให้เลย
  const SHORT = [
    [/^#\s/, () => ({ t: 'h1' })],
    [/^##+\s/, () => ({ t: 'h2' })],
    [/^\[ ?\]\s/, () => ({ t: 'todo' })],
    [/^[-*•]\s/, () => ({ t: 'ul' })],
    [/^(\d{1,3})[.)]\s/, (m) => ({ t: 'ol', n: Number(m[1]) })],
    [/^>\s/, () => ({ t: 'call' })],
    [/^\?\s/, () => ({ t: 'q' })],
    [/^---$/, () => ({ t: 'hr' })],
  ];

  function typed(inserted, data = '') {
    if (composing) return;
    changed('type');
    const s = live();
    if (!s || !same(s)) return closeMenu();
    const [i, o] = s.a;
    const el = at(i);
    const before = el.textContent.slice(0, o).replace(/\u00a0/g, ' ');
    const t = el.dataset.t;
    // พิมพ์เลขข้อเองจนชิน: เลขมีให้แล้ว เอาตัวที่พิมพ์ออก
    const own = steps && inserted && before.match(/^\d{1,3}[.)]\s/);
    if (own && (own[0].length === o || (data?.length || 0) >= o)) {
      write(el, B.cutSegs(readSegs(el), own[0].length));
      return done([i, o - own[0].length]);
    }
    if (inserted && (t === 'p' || t === 'ul')) {
      for (const [re, to] of SHORT) {
        const m = before.match(re);
        if (!m || (t === 'ul' && !/^\[/.test(before))) continue;
        // พิมพ์ทีละตัว: เปลี่ยนตอนเคาะเว้นวรรคเท่านั้น (ย้อนกลับแล้วพิมพ์ต่อจะไม่โดนเปลี่ยนซ้ำ)
        // พูดให้พิมพ์หรือเลือกคำแนะนำ: ข้อความมาทั้งก้อน เครื่องหมายจึงอยู่ต้นก้อน
        if (m[0].length !== o && !((data?.length || 0) >= o)) continue;
        const b = to(m);
        if (b.t === 'q' && !qa) continue;
        write(el, B.cutSegs(readSegs(el), m[0].length));
        saved = { a: [i, 0], z: [i, 0] };
        if (b.t === 'hr') {
          place(saved);
          return rule();
        }
        const next = setType(el, b);
        if (b.t === 'q') next.dataset.open = '1';
        return done([i, o - m[0].length]);
      }
    }
    // **ข้อความ** กลายเป็นตัวหนาทันทีที่พิมพ์ปิด
    if (inserted && /\*\*[^*\s](?:[^*]*[^*\s])?\*\*/.test(before) && !/^h/.test(t)) {
      const segs = readSegs(el);
      const head = B.cutSegs(segs, 0, o).flatMap((g) => B.parseInline(g.s, { b: g.b, c: g.c, h: g.h }));
      write(el, [...head, ...B.cutSegs(segs, o)]);
      done([i, head.reduce((n, g) => n + g.s.length, 0)]);
      // พิมพ์ต่อเป็นตัวปกติ
      if (document.queryCommandState('bold')) caretBold();
      return;
    }
    const slash = before.match(/(?:^|\s)\/([^\s/]*)$/);
    if (slash) openMenu(i, o - slash[1].length - 1, slash[1]);
    else closeMenu();
  }

  root.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    if (menu && ['ArrowDown', 'ArrowUp', 'Enter', 'Tab', 'Escape'].includes(e.key)) {
      e.preventDefault();
      if (e.key === 'Escape') return closeMenu();
      if (e.key === 'Enter' || e.key === 'Tab') return chooseMenu(menu.at);
      menu.at = (menu.at + (e.key === 'ArrowDown' ? 1 : -1) + menu.items.length) % menu.items.length;
      return drawMenu();
    }
    if (mod && !e.altKey && (e.code === 'KeyZ' || e.code === 'KeyY')) {
      e.preventDefault();
      return e.code === 'KeyY' || e.shiftKey ? travel(redo, undo) : travel(undo, redo);
    }
    if (mod && (k === 'b' || e.code === 'KeyB')) {
      e.preventDefault();
      return bold();
    }
    const s = live();
    if (!s) return;
    const el = at(s.a[0]);
    if (mod && e.key === 'Enter') {
      e.preventDefault();
      return poke(el);
    }
    if (e.key === 'Tab' && !steps && B.LISTS.includes(el.dataset.t)) {
      e.preventDefault();
      return indent(e.shiftKey ? -1 : 1);
    }
    if (e.key === 'ArrowUp' && s.a[0] === 0 && same(s)) {
      const r = getSelection().getRangeAt(0).getClientRects()[0];
      if (!r || r.top - el.getBoundingClientRect().top < 20) {
        e.preventDefault();
        onTop();
      }
    }
    if (e.key === 'ArrowDown' && onBottom && same(s) && !kids().slice(s.a[0] + 1).some((x) => !x.classList.contains('fold'))) {
      const r = getSelection().getRangeAt(0).getClientRects()[0];
      const text = document.createRange();
      text.selectNodeContents(el);
      if (!r || text.getBoundingClientRect().bottom - r.bottom < 12) {
        e.preventDefault();
        onBottom();
      }
    }
  });

  // ---------- เมนู "/" ----------

  function openMenu(i, o, word) {
    const w = word.toLowerCase();
    const found = items.filter(([, label, , keys]) => !w || label.includes(w) || keys.split(' ').some((x) => x.startsWith(w)));
    if (!found.length) return closeMenu();
    if (!menu) {
      menu = { el: document.createElement('div'), at: 0 };
      menu.el.className = 'slash';
      menu.el.setAttribute('role', 'listbox');
      menu.el.addEventListener('mousedown', (e) => e.preventDefault());
      menu.el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-k]');
        if (b) chooseMenu(Number(b.dataset.k));
      });
      root.parentElement.append(menu.el);
    }
    Object.assign(menu, { items: found, i, o, len: word.length + 1, at: Math.min(menu.at, found.length - 1) });
    drawMenu();
    const r = getSelection().getRangeAt(0).getClientRects()[0] || at(i).getBoundingClientRect();
    const box = root.closest('[data-scroll]')?.getBoundingClientRect() || { bottom: innerHeight, right: innerWidth };
    const full = Math.min(264, found.length * 42 + 14);
    // อยู่ใต้บรรทัดก่อน จะได้ไม่บังสิ่งที่เขียนไว้ ถ้าที่ไม่พอจริงๆ ค่อยย้ายขึ้นบน
    const room = box.bottom - r.bottom - 14;
    const below = room >= Math.min(full, 150);
    const h = below ? Math.min(full, room) : full;
    menu.el.style.maxHeight = `${h}px`;
    menu.el.style.left = `${Math.max(8, Math.min(r.left, box.right - 232))}px`;
    menu.el.style.top = `${below ? r.bottom + 6 : Math.max(8, r.top - h - 6)}px`;
  }
  function drawMenu() {
    menu.el.innerHTML = menu.items.map(([, label, ic], k) => `<button type="button" role="option" class="${k === menu.at ? 'sel' : ''}" aria-selected="${k === menu.at}" data-k="${k}">${icon(ic, 18)}<span>${esc(label)}</span></button>`).join('');
    menu.el.children[menu.at].scrollIntoView({ block: 'nearest' });
  }
  function closeMenu() {
    menu?.el.remove();
    menu = null;
  }
  function chooseMenu(k) {
    const { items: list, i, o, len: n } = menu;
    const [t] = list[k];
    closeMenu();
    const el = at(i);
    const segs = readSegs(el);
    write(el, [...B.cutSegs(segs, 0, o), ...B.cutSegs(segs, o + n)]);
    place({ a: [i, o], z: [i, o] });
    changed();
    if (IN_STEPS.includes(t)) return onTool(t);
    cmd(t === 'p' ? 'plain' : t);
  }

  // ---------- แตะช่องติ๊ก / ลูกศรพับ / ไอคอนกล่อง (อยู่ด้านซ้ายของบรรทัด) ----------

  function poke(el) {
    if (el.dataset.to) onGo(el.dataset.to);
    else if (el.dataset.t === 'todo') {
      if (el.dataset.done) delete el.dataset.done;
      else el.dataset.done = '1';
      changed();
    } else if (el.dataset.t === 'q') {
      if (el.dataset.open) delete el.dataset.open;
      else el.dataset.open = '1';
      refresh();
    } else if (foldHeads && isSub(el)) {
      if (el.dataset.shut) delete el.dataset.shut;
      else el.dataset.shut = '1';
      refresh();
      // เคอร์เซอร์อยู่ในส่วนที่เพิ่งพับ ย้ายมาไว้ท้ายชื่อหัวข้อ
      const s = live();
      if (s && at(s.a[0]).classList.contains('fold')) place({ a: [indexOf(el), len(el)], z: [indexOf(el), len(el)] });
    } else if (el.dataset.t === 'call') {
      while (!el.classList.contains('box-first')) el = el.previousElementSibling;
      onBox(readBlock(el), (style) => paintBox(el, style));
    }
  }
  // สีและไอคอนเป็นของทั้งกล่อง
  function paintBox(el, { c, e }) {
    for (let n = el; n?.dataset.t === 'call'; n = n.nextElementSibling) {
      if (c !== undefined) c ? (n.dataset.box = c) : delete n.dataset.box;
      if (e !== undefined) n.dataset.e = e || B.BOX_ICON;
    }
    changed();
  }

  // ป้ายท้ายข้อเป็น ::after จับการแตะไม่ได้ตรงๆ คำนวณตำแหน่งจากจุดจบของข้อความกับความกว้างของป้าย
  function onPill(el, x, y) {
    const box = el.getBoundingClientRect();
    const css = getComputedStyle(el, '::after');
    const w = parseFloat(css.width) + (css.boxSizing === 'border-box' ? 0 : parseFloat(css.paddingLeft) + parseFloat(css.paddingRight) + 2);
    const left = box.left + parseFloat(getComputedStyle(el).paddingLeft);
    const r = document.createRange();
    r.selectNodeContents(el);
    const rects = len(el) ? r.getClientRects() : [];
    const last = rects[rects.length - 1];
    if (!last) return x >= left && x <= left + w + 4;
    const inline = last.right + 8 + w <= box.right + 1;
    return inline ? y >= last.top - 6 && x > last.right + 4 && x <= last.right + 14 + w : y > last.bottom && x >= left && x <= left + w + 14;
  }

  const gutter = (target, x, y) => {
    const el = target.closest?.('.b');
    if (el?.dataset.go) return onPill(el, x, y) ? el : null;
    // หัวข้อที่พับอยู่แตะตรงไหนก็กาง กางแล้วแตะลูกศรเพื่อพับ แตะชื่อเพื่อแก้
    if (foldHeads && el && isSub(el)) return el.dataset.shut || x - el.getBoundingClientRect().left < 34 ? el : null;
    if (!el || !['todo', 'q', 'call'].includes(el.dataset.t)) return null;
    const r = el.getBoundingClientRect();
    if (el.dataset.t === 'call' && (!el.classList.contains('box-first') || y - r.top > 44)) return null;
    return x - r.left < parseFloat(getComputedStyle(el).paddingLeft) - 2 ? el : null;
  };
  root.addEventListener('mousedown', (e) => {
    const el = e.button === 0 && gutter(e.target, e.clientX, e.clientY);
    if (!el) return;
    e.preventDefault();
    poke(el);
  });
  let touch = null;
  root.addEventListener('touchstart', (e) => (touch = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null), { passive: true });
  root.addEventListener('touchend', (e) => {
    const p = e.changedTouches[0];
    if (!touch || Math.hypot(p.clientX - touch[0], p.clientY - touch[1]) > 10) return;
    const el = gutter(e.target, p.clientX, p.clientY);
    if (!el) return;
    // ไม่ให้คีย์บอร์ดเด้งขึ้นมาตอนแค่ติ๊กหรือพับ
    e.preventDefault();
    poke(el);
  });

  // ---------- สถานะและคำสั่งจากแถบเครื่องมือ ----------

  let focusEl = null;
  function notify() {
    const s = live() || saved;
    const el = s && at(s.a[0]);
    if (el !== focusEl) {
      focusEl?.classList.remove('cur');
      focusEl = el;
    }
    el?.classList.toggle('cur', document.activeElement === root);
    onSelect();
  }
  function onSelection() {
    if (!root.isConnected) return document.removeEventListener('selectionchange', onSelection);
    const s = live();
    if (!s) return;
    if (nextInk && saved && (s.a[0] !== saved.a[0] || s.a[1] !== saved.a[1] || !same(s))) nextInk = null;
    saved = s;
    if (menu && (!same(s) || s.a[0] !== menu.i || s.a[1] <= menu.o)) closeMenu();
    notify();
  }
  document.addEventListener('selectionchange', onSelection);
  root.addEventListener('blur', () => {
    focusEl?.classList.remove('cur');
    // เลือกเมนูด้วยการแตะ: โฟกัสหลุดก่อนถึงจะได้คลิก
    setTimeout(() => document.activeElement !== root && closeMenu(), 200);
  });
  root.addEventListener('focus', notify);

  function cmd(name, value, focus = true) {
    if (name === 'undo') return travel(undo, redo);
    if (name === 'redo') return travel(redo, undo);
    if (steps && SHAPES.includes(name)) return;
    if (name === 'go') {
      const { a } = sel();
      setGo(at(a[0]), value);
      return done([a[0], len(at(a[0]))], focus);
    }
    if (name === 'bold') return bold();
    if (name === 'hr') return rule();
    if (name === 'in' || name === 'out') return indent(name === 'in' ? 1 : -1);
    if (name === 'emoji') {
      // เลือกข้อความค้างไว้: ใส่ต่อท้าย ไม่ใช่แทนที่ ข้อความจะได้ไม่หาย
      const { z } = sel();
      saved = { a: z, z };
      getSelection().removeAllRanges();
      return insert(value, focus);
    }
    if (name === 'c' || name === 'h') return ink({ [name]: value || undefined }, focus);
    if (name === 'box') return toggleType('call', { c: value || undefined });
    if (name === 'plain') {
      const s = sel();
      chosen(s).forEach((el) => setType(el, { t: 'p' }));
      return done(s.z);
    }
    if (name === 'head') {
      const t = at(sel().a[0]).dataset.t;
      return t === 'h2' ? cmd('plain') : toggleType(t === 'h1' ? 'h2' : 'h1');
    }
    if (['h1', 'h2', 'ul', 'ol', 'todo', 'call', 'q'].includes(name)) toggleType(name);
  }

  return {
    cmd,
    steps,
    root,
    get: () => B.toNote(read()),
    blocks: read,
    // เปิดโน้ต (keep: ข้อมูลใหม่มาจากอีกเครื่อง คงตำแหน่งเคอร์เซอร์ไว้) note = { body, cards } หรือรายการบล็อก
    set(note, { keep = false } = {}) {
      const s = keep ? live() : null;
      render(Array.isArray(note) ? note : B.fromNote(note), true);
      undo = [];
      redo = [];
      lastKind = '';
      cur = { json: JSON.stringify(read()), sel: null };
      saved = null;
      if (s) place({ a: clampPos(s.a), z: clampPos(s.z) }, false);
      notify();
    },
    focus(where = 'start') {
      const p = where === 'end' ? end() : [0, 0];
      place({ a: p, z: p });
      notify();
    },
    // แตะที่ว่างใต้เนื้อหา: พิมพ์ต่อที่บรรทัดใหม่
    focusEnd() {
      const last = root.lastElementChild;
      if (len(last) || last.dataset.to || last.dataset.t !== BASE) root.append(make({ t: BASE, x: '' }));
      refresh();
      place({ a: end(), z: end() });
      notify();
    },
    reveal,
    redraw: refresh, // คำใบ้หรือชื่อการ์ดปลายทางเปลี่ยน
    isEmpty: () => root.children.length === 1 && !len(root.firstElementChild) && root.firstElementChild.dataset.t === BASE && !root.firstElementChild.dataset.to,
    state() {
      const s = live() || saved;
      const el = s && at(s.a[0]);
      const segs = s && !same(s) ? selectedSegs(s) : [];
      // สีที่ใช้อยู่ (ปนกันหลายสี = undefined)
      const inks = segs.length ? segs : el ? readSegs(el) : [];
      const one = (k) => (inks.every((g) => (g[k] || '') === (inks[0][k] || '')) ? inks[0]?.[k] || '' : undefined);
      return {
        c: one('c'),
        h: one('h'),
        box: el?.dataset.t === 'call' ? el.dataset.box || '' : undefined,
        t: el?.dataset.t || BASE,
        to: el?.dataset.to || '',
        list: !steps && B.LISTS.includes(el?.dataset.t),
        bold: segs.length ? segs.every((g) => g.b) : document.activeElement === root && document.queryCommandState('bold') && !/^h/.test(el?.dataset.t),
        selected: !!segs.length,
        plainNext: !!nextInk,
        undo: undo.length > 0,
        redo: redo.length > 0,
      };
    },
  };
}
