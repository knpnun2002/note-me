// เนื้อหาโน้ตแบบบล็อก: แปลงไปมาระหว่างข้อความที่เก็บ กับบล็อกที่แสดงและแก้ไขบนจอ
//
// เก็บเป็นข้อความธรรมดา บรรทัดละหนึ่งบล็อก (โน้ตเดิมจึงเปิดได้เลย และแอปเวอร์ชันเก่ายังอ่านออก)
//   # หัวข้อใหญ่   ## หัวข้อย่อย   - รายการ   1. ลำดับ   - [ ] เช็กลิสต์   > กล่องสี   --- เส้นคั่น
//   **ตัวหนา**   {{red|สีตัวหนังสือ}}   {{bg-yellow|ไฮไลต์}}   >{blue 🔥} กล่องที่เลือกสีและไอคอนเอง
//
// บล็อก: { t: 'p'|'h1'|'h2'|'ul'|'ol'|'todo'|'call'|'hr'|'q'|'a', x: ข้อความ, i: ระดับเยื้อง, n: เลขที่เริ่ม, done, c: สีกล่อง, e: ไอคอนกล่อง }
// ถาม-ตอบ (q/a) เก็บใน cards ของโน้ต: { q, a, at } at = อยู่หลังบล็อกที่เท่าไรของเนื้อหา ไม่มี = ต่อท้าย

import { esc } from './utils.js';

export const PALETTE = [
  ['gray', 'เทา'], ['brown', 'น้ำตาล'], ['red', 'แดง'], ['orange', 'ส้ม'], ['yellow', 'เหลือง'], ['lime', 'เขียวอ่อน'],
  ['green', 'เขียว'], ['teal', 'เขียวน้ำทะเล'], ['sky', 'ฟ้า'], ['blue', 'น้ำเงิน'], ['purple', 'ม่วง'], ['pink', 'ชมพู'],
];
const COLOR_KEYS = new Set(PALETTE.map(([k]) => k));
export const BOX_ICON = '💡';
export const LISTS = ['ul', 'ol', 'todo'];

// ---------- ข้อความในบรรทัด: ช่วงข้อความ { s, b: หนา, c: สี, h: ไฮไลต์ } ----------

const INLINE = /\{\{([a-z -]+)\|([\s\S]*?)\}\}|\*\*(?=\S)([\s\S]*?\S)\*\*/;

export function parseInline(x, base = {}) {
  const out = [];
  let rest = String(x ?? '');
  while (rest) {
    const m = rest.match(INLINE);
    if (!m) {
      out.push({ ...base, s: rest });
      break;
    }
    if (m.index) out.push({ ...base, s: rest.slice(0, m.index) });
    if (m[1] === undefined) out.push(...parseInline(m[3], { ...base, b: true }));
    else {
      const ink = {};
      for (const w of m[1].split(' ').filter(Boolean)) {
        if (COLOR_KEYS.has(w)) ink.c = w;
        else if (w.startsWith('bg-') && COLOR_KEYS.has(w.slice(3))) ink.h = w.slice(3);
      }
      // ไม่ใช่สีที่รู้จัก = ข้อความธรรมดาที่บังเอิญหน้าตาคล้ายกัน
      if (ink.c || ink.h) out.push(...parseInline(m[2], { ...base, ...ink }));
      else out.push({ ...base, s: m[0] });
    }
    rest = rest.slice(m.index + m[0].length);
  }
  return out;
}

const sameInk = (a, b) => !!a.b === !!b.b && (a.c || '') === (b.c || '') && (a.h || '') === (b.h || '');

export function mergeSegs(segs) {
  const out = [];
  for (const g of segs) {
    if (!g.s) continue;
    const last = out[out.length - 1];
    if (last && sameInk(last, g)) last.s += g.s;
    else out.push({ ...g });
  }
  return out;
}

export function segsToText(segs) {
  return mergeSegs(segs)
    .map((g) => {
      if (!(g.b || g.c || g.h) || !g.s.trim()) return g.s;
      const [, before, core, after] = g.s.match(/^(\s*)([\s\S]*?)(\s*)$/);
      let s = g.b ? `**${core}**` : core;
      const ink = [g.c, g.h && `bg-${g.h}`].filter(Boolean).join(' ');
      // มี }} อยู่ในข้อความเอง: ยอมไม่เก็บสี ดีกว่าข้อความเพี้ยน
      if (ink && !core.includes('}}')) s = `{{${ink}|${s}}}`;
      return before + s + after;
    })
    .join('');
}

export const cutSegs = (segs, from, to = Infinity) => {
  const out = [];
  let at = 0;
  for (const g of segs) {
    const s = g.s.slice(Math.max(0, from - at), Math.max(0, to - at));
    if (s) out.push({ ...g, s });
    at += g.s.length;
  }
  return out;
};

export const segsHtml = (segs) =>
  mergeSegs(segs)
    .map((g) => {
      let s = esc(g.s);
      if (g.b) s = `<b>${s}</b>`;
      if (g.c || g.h) s = `<span${g.c ? ` data-c="${g.c}"` : ''}${g.h ? ` data-h="${g.h}"` : ''}>${s}</span>`;
      return s;
    })
    .join('');

export const inlineHtml = (x) => segsHtml(parseInline(x));
export const inlineText = (x) => parseInline(x).map((g) => g.s).join('');

// ---------- ข้อความ ↔ บล็อก ----------

const width = (s) => [...s].reduce((n, c) => n + (c === '\t' ? 4 : 1), 0);

const TODO = /^(\s*)(?:[-*•]\s+)?\[( |x|X)?\](?:\s+(.*))?$/;

export function parseBody(text) {
  const src = String(text ?? '').replace(/\r/g, '');
  if (!src.trim()) return [];
  const out = [];
  // ความกว้างของการเยื้องแต่ละชั้นที่เปิดอยู่ (AI แต่ละตัวเยื้อง 2, 3 หรือ 4 ช่องไม่เท่ากัน)
  let nest = [];
  for (const line of src.split('\n')) {
    let m;
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) out.push({ t: 'hr', x: '' });
    else if ((m = line.match(/^\s{0,3}(#{1,6})\s+(.*)$/))) out.push({ t: m[1].length === 1 ? 'h1' : 'h2', x: m[2].replace(/\s+#+\s*$/, '') });
    else if ((m = line.match(/^>(?:\{([^{}|]*)\})?\s?(.*)$/))) {
      const b = { t: 'call', x: m[2] };
      for (const w of (m[1] || '').split(' ').filter(Boolean)) b[COLOR_KEYS.has(w) ? 'c' : 'e'] = w;
      out.push(b);
    } else if ((m = line.match(TODO) || line.match(/^(\s*)([-*•])(?:\s+(.*))?$/) || line.match(/^(\s*)(\d{1,3})[.)]\s+(.*)$/))) {
      const w = width(m[1]);
      while (nest.length && nest[nest.length - 1] > w) nest.pop();
      if (nest[nest.length - 1] !== w) nest.push(w);
      const b = { t: 'ul', x: m[3] || '', i: Math.min(3, nest.length - 1) };
      if (TODO.test(line)) Object.assign(b, { t: 'todo', done: /x/i.test(m[2] || '') });
      else if (/\d/.test(m[2])) Object.assign(b, { t: 'ol', n: Number(m[2]) });
      out.push(b);
      continue;
    } else out.push({ t: 'p', x: line });
    nest = [];
  }
  return out;
}

// เลขของรายการลำดับ: นับต่อกันในชั้นเดียวกัน ข้อแรกของชุดใช้เลขที่ตั้งไว้
export function numbers(list) {
  let run = [];
  return list.map((b) => {
    if (!LISTS.includes(b.t)) {
      run = [];
      return 0;
    }
    const i = b.i || 0;
    run.length = i + 1;
    run[i] = b.t === 'ol' ? (run[i] ? run[i] + 1 : b.n || 1) : 0;
    return run[i];
  });
}

export function toBody(list) {
  const nums = numbers(list);
  let last = list.length;
  while (last && list[last - 1].t !== 'hr' && !list[last - 1].x.trim()) last--;
  return list
    .slice(0, last)
    .map((b, k) => {
      const pad = '  '.repeat(b.i || 0);
      switch (b.t) {
        case 'h1': return `# ${b.x}`;
        case 'h2': return `## ${b.x}`;
        case 'ul': return `${pad}- ${b.x}`;
        case 'ol': return `${pad}${nums[k]}. ${b.x}`;
        case 'todo': return `${pad}- [${b.done ? 'x' : ' '}] ${b.x}`;
        case 'hr': return '---';
        case 'call': {
          const style = [b.c, b.e].filter(Boolean).join(' ');
          return `>${style ? `{${style}}` : ''} ${b.x}`;
        }
        default: return b.x;
      }
    })
    .join('\n')
    .trimEnd();
}

export function fromNote({ body, cards = [] }) {
  const lines = parseBody(body);
  const slots = new Map();
  for (const c of cards || []) {
    const at = Math.min(c.at ?? Infinity, lines.length);
    if (!slots.has(at)) slots.set(at, []);
    slots.get(at).push({ t: 'q', x: c.q }, ...String(c.a || '').split('\n').map((x) => ({ t: 'a', x })));
  }
  return [...Array(lines.length + 1).keys()].flatMap((k) => [...(slots.get(k) || []), ...(lines[k] ? [lines[k]] : [])]);
}

export function toNote(list) {
  const lines = [];
  const cards = [];
  let card = null;
  for (const b of list) {
    if (b.t === 'q') cards.push((card = { q: b.x.trim(), a: [], at: lines.length }));
    else if (b.t === 'a' && card) card.a.push(b.x);
    else {
      card = null;
      lines.push(b);
    }
  }
  return { body: toBody(lines), cards: cards.map((c) => ({ ...c, a: c.a.join('\n').trim() })).filter((c) => c.q || c.a) };
}

// ข้อความล้วน ไม่มีเครื่องหมาย ใช้ค้นหา ตัวอย่างในรายการ และเทียบโน้ตซ้ำ
export const plain = (text) =>
  parseBody(text)
    .map((b) => inlineText(b.x))
    .filter((s) => s.trim())
    .join('\n');

// ---------- วาดบนจอ ----------

export function blockHtml(b, num = 0) {
  if (b.t === 'hr') return '<div class="b" data-t="hr" contenteditable="false"></div>';
  const attrs = [
    b.i && `data-i="${b.i}"`,
    // n = เลขที่แสดง, s = เลขที่ตั้งให้เริ่ม (ข้อแรกของชุดที่ไม่ได้เริ่มจาก 1)
    b.t === 'ol' && `data-n="${num || b.n || 1}"${b.n > 1 ? ` data-s="${b.n}"` : ''}`,
    b.t === 'todo' && b.done && 'data-done="1"',
    b.t === 'call' && b.c && `data-box="${b.c}"`,
    b.t === 'call' && `data-e="${esc(b.e || BOX_ICON)}"`,
  ].filter(Boolean);
  return `<div class="b" data-t="${b.t}" ${attrs.join(' ')}>${inlineHtml(b.x) || '<br>'}</div>`;
}

// กล่องสีที่ติดกันรวมเป็นกล่องเดียว (สีและไอคอนตามบรรทัดแรก)
export function markBoxes(els) {
  els.forEach((el, k) => {
    if (el.dataset.t !== 'call') return el.classList.remove('box-first', 'box-last');
    el.classList.toggle('box-first', els[k - 1]?.dataset.t !== 'call');
    el.classList.toggle('box-last', els[k + 1]?.dataset.t !== 'call');
  });
}

// แสดงอย่างเดียว (การ์ดทบทวน ตรวจก่อนบันทึก)
export function viewHtml(text) {
  const list = parseBody(text);
  const nums = numbers(list);
  const box = document.createElement('div');
  box.innerHTML = list.map((b, k) => blockHtml(b, nums[k])).join('');
  markBoxes([...box.children]);
  return `<div class="doc view">${box.innerHTML}</div>`;
}

// ข้อความสำหรับวางในแอปอื่น เช่น LINE
export function toPlainText(list) {
  const nums = numbers(list);
  return list
    .map((b, k) => {
      const pad = '  '.repeat(b.i || 0);
      const mark = { ul: '• ', ol: `${nums[k]}. `, todo: b.done ? '☑ ' : '☐ ', call: k && list[k - 1].t === 'call' ? '' : `${b.e || BOX_ICON} `, q: 'ถาม: ', a: k && list[k - 1].t === 'a' ? '' : 'ตอบ: ' }[b.t] || '';
      return b.t === 'hr' ? '———' : pad + mark + inlineText(b.x);
    })
    .join('\n');
}

export function toHtml(list) {
  const nums = numbers(list);
  return list
    .map((b, k) => {
      const x = inlineHtml(b.x);
      if (b.t === 'hr') return '<hr>';
      if (b.t === 'h1' || b.t === 'h2') return `<h${b.t === 'h1' ? 2 : 3}>${x}</h${b.t === 'h1' ? 2 : 3}>`;
      if (b.t === 'ol') return `<ol start="${nums[k]}"><li>${x}</li></ol>`;
      if (b.t === 'ul' || b.t === 'todo') return `<ul><li>${b.t === 'todo' ? (b.done ? '☑ ' : '☐ ') : ''}${x}</li></ul>`;
      if (b.t === 'call') return `<blockquote>${x}</blockquote>`;
      return `<p>${x}</p>`;
    })
    .join('');
}

// ---------- ข้อความที่วางมาจากที่อื่น ----------

// บรรทัดว่างที่คั่นระหว่างหัวข้อหรือรายการไม่ต้องเก็บ บล็อกมีระยะห่างของตัวเองแล้ว
// และเลื่อนระดับหัวข้อให้ตัวบนสุดเป็นหัวข้อใหญ่ (AI มักเริ่มที่ ## หรือ ###)
export function tidy(text) {
  const lines = String(text ?? '').replace(/\r/g, '').split('\n');
  const levels = lines.map((l) => l.match(/^\s{0,3}(#{1,6})\s/)?.[1].length).filter(Boolean);
  const top = Math.min(...levels);
  const list = parseBody(lines.map((l) => l.replace(/^\s{0,3}(#{1,6})(?=\s)/, (_, h) => (h.length === top ? '#' : '##'))).join('\n'));
  const text1 = (b) => b && b.t === 'p' && b.x.trim();
  const kept = list.filter((b, k) => b.t !== 'p' || b.x.trim() || (text1(list[k - 1]) && text1(list[k + 1])));
  return toBody(kept);
}

const BLOCK_TAGS = new Set(['P', 'DIV', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'TR', 'TABLE', 'PRE', 'FIGURE', 'DL', 'DT', 'DD', 'UL', 'OL', 'BLOCKQUOTE']);
const SKIP_TAGS = new Set(['STYLE', 'SCRIPT', 'HEAD', 'TITLE', 'META', 'BUTTON', 'SVG', 'IMG', 'NOSCRIPT', 'TEMPLATE']);

// HTML จากคลิปบอร์ด: อ่านเฉพาะโครงและตัวหนา ไม่เอาแท็กเดิมเข้ามาในหน้า
export function fromHtml(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const out = [];
  let cur = null;
  const flush = () => {
    if (!cur) return;
    const x = segsToText(cur.segs).trim();
    const { segs, ...b } = cur;
    if (x) out.push({ ...b, x });
    cur = null;
  };
  const open = (b) => {
    flush();
    cur = { ...b, segs: [] };
  };
  const walk = (node, ctx) => {
    if (node.nodeType === 3) {
      const parts = ctx.pre ? node.data.split('\n') : [node.data.replace(/\s+/g, ' ')];
      parts.forEach((s, k) => {
        if (k) flush();
        if (!cur && !s.trim()) return;
        cur ??= { t: ctx.t || 'p', segs: [] };
        cur.segs.push({ s, b: ctx.b, c: ctx.c, h: ctx.h });
      });
      return;
    }
    const tag = node.nodeName.toUpperCase();
    if (node.nodeType !== 1 || SKIP_TAGS.has(tag)) return;
    const next = { ...ctx };
    const weight = node.style?.fontWeight;
    if (weight) next.b = weight === 'bold' || Number(weight) >= 600;
    else if (tag === 'B' || tag === 'STRONG') next.b = true;
    if (COLOR_KEYS.has(node.dataset?.c)) next.c = node.dataset.c;
    if (COLOR_KEYS.has(node.dataset?.h)) next.h = node.dataset.h;
    const kids = () => node.childNodes.forEach((k) => walk(k, next));
    if (tag === 'BR') return flush();
    if (tag === 'HR') {
      flush();
      return out.push({ t: 'hr', x: '' });
    }
    if (/^H[1-6]$/.test(tag)) {
      open({ t: tag < 'H3' ? 'h1' : 'h2' });
      next.b = false;
      kids();
      return flush();
    }
    if (tag === 'LI') {
      const check = node.querySelector(':scope > input[type=checkbox], :scope > label > input[type=checkbox], :scope > p > input[type=checkbox]');
      open({ t: check ? 'todo' : ctx.list || 'ul', i: Math.min(3, Math.max(0, (ctx.depth || 1) - 1)), ...(check ? { done: check.hasAttribute('checked') } : ctx.list === 'ol' ? { n: 1 } : {}) });
      next.inLi = true;
      kids();
      return flush();
    }
    if (tag === 'TD' || tag === 'TH') {
      if (cur?.segs.length) cur.segs.push({ s: ' · ' });
      return kids();
    }
    if (!BLOCK_TAGS.has(tag)) return kids();
    if (tag === 'UL' || tag === 'OL') Object.assign(next, { list: tag.toLowerCase(), depth: (ctx.depth || 0) + 1 });
    if (tag === 'BLOCKQUOTE') next.t = 'call';
    if (tag === 'PRE') next.pre = true;
    // <li><p>ข้อความ</p></li> ย่อหน้าแรกยังเป็นข้อความของรายการนั้น
    if (!(ctx.inLi && cur && !cur.segs.length)) flush();
    kids();
    flush();
  };
  walk(doc.body, {});
  return out;
}
