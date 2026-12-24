// แท็บ งาน › โปรแกรม: รายการการ์ดโปรแกรมและที่มาข้อมูล (ไฟล์ ฐานข้อมูล คน ระบบภายนอก เอกสาร) กับแผนผังการเชื่อมต่อ
// หน้าจดของแต่ละการ์ดอยู่ใน programpage.js

import * as store from '../store.js';
import * as W from '../work.js';
import { esc } from '../utils.js';
import { inlineText, plain } from '../blocks.js';
import { icon, emptyState } from '../ui.js';
import { pickCard } from './pickers.js';
import { studyLine } from './programstudy.js';

export const factRows = (list) => list.filter(([, v]) => v).map(([k, v]) => `<div class="fact"><span>${esc(k)}</span><p>${esc(v)}</p></div>`).join('');

export const privacyHint = '<p class="hint center">ข้อมูลเก็บในเครื่องและ Google Drive ส่วนตัวของคุณ เช็กกับบริษัทก่อนใส่ข้อมูลที่เป็นความลับ</p>';

// แท็บโปรแกรม: ค้นหา รายการจัดตามชนิดหรือแผนก และแผนผัง (กดเปิด) ที่เลือกดูเฉพาะแผนก / ตำแหน่ง หรือทีละโปรแกรม
let query = '';
let groupBy = 'kind';
let showBlank = false;
let showMap = false;
let mapDept = '';
let mapRole = '';
let mapOne = '';

// ปุ่มในแท็บนี้ (หน้างานเรียกก่อนปุ่มอื่น) คืน true = จัดการแล้ว ให้วาดหน้าใหม่
export function programsAct(act, el) {
  if (act === 'group-by') groupBy = el.dataset.v;
  else if (act === 'blank-cards') showBlank = !showBlank;
  else if (act === 'show-map') showMap = !showMap;
  else if (act === 'map-dept') {
    mapDept = el.dataset.v;
    mapRole = '';
  } else if (act === 'map-role') mapRole = el.dataset.v;
  else if (act === 'map-all') mapOne = '';
  else if (act === 'map-one') {
    // เลือกได้เฉพาะโปรแกรม (ฐานข้อมูล ไฟล์ แผนก ยังเห็นเป็นกล่องในภาพของโปรแกรมที่ใช้มัน) ตัวที่มีภาพแล้วอยู่ก่อน
    const linked = new Set([...edgesOf(W.programs()).values()].flatMap((e) => [e.from, e.to]));
    const pool = W.programs().filter((p) => W.kindOf(p) === 'program' && p.id !== mapOne);
    pickCard({
      title: 'ดูแผนผังของโปรแกรมไหน',
      pool,
      later: { title: 'ยังไม่มีภาพ', ids: new Set(pool.filter((p) => !linked.has(p.id)).map((p) => p.id)) },
      onPick(id) {
        mapOne = id;
        store.redraw();
      },
    });
  } else return false;
  return true;
}

// ช่องค้นหา: พิมพ์แล้ววาดเฉพาะรายการ เคอร์เซอร์จะได้ไม่หลุดจากช่อง
export function mountPrograms(root) {
  const box = root.querySelector('[data-psearch]');
  if (!box) return;
  box.oninput = () => {
    query = box.value;
    root.querySelector('[data-programs]').innerHTML = programList();
  };
}

// ---------- แท็บ ----------

const chips = (act, items, sel) => `<div class="filter-chips ${act === 'map-role' ? 'sub' : ''}">${items.map(([v, text]) => `<button class="fchip ${v === sel ? 'sel' : ''}" data-act="${act}" data-v="${esc(v)}">${esc(text)}</button>`).join('')}</div>`;

function rowSub(p) {
  if (p.does) return p.does.trim().split('\n')[0].replace(/^[-•*]\s*/, '');
  const ins = W.incoming(p.id).length;
  const outs = W.outgoing(p).length;
  const links = [ins && `รับจาก ${ins}`, outs && `ส่งไป ${outs}`].filter(Boolean).join(' · ');
  return links || plain(p.body).split('\n')[0] || inlineText(W.stepsOf(p)[0]?.text) || 'ยังไม่ได้เขียนรายละเอียด';
}

const badges = (p) => `${p.mine ? ' <span class="badge">ทำเอง</span>' : ''}${W.isBlankCard(p) ? ' <span class="badge warn">ยังไม่ได้กรอก</span>' : ''}`;

const roleText = (u) => [u.roles.join(', '), u.use].filter(Boolean).join(' · ');

const cardRow = (p, sub = rowSub(p)) => `<button class="row" data-act="program" data-id="${p.id}"><span class="emoji-tile">${esc(W.nodeIcon(p))}</span>
    <span class="row-text"><span class="row-title">${esc(p.name)}${badges(p)}</span><span class="row-sub">${esc(sub)}</span></span>${icon('right', 18)}</button>`;

const section = (title, rows) => (rows.length ? `<h3 class="section-label">${esc(title)}</h3><div class="list card">${rows.join('')}</div>` : '');

function programList() {
  if (query.trim()) {
    const found = W.searchPrograms(query);
    return found.length
      ? `<p class="hint found">พบ ${found.length} ใบ</p><div class="list card">${found.map(({ program, hit }) => cardRow(program, hit ? `${hit.where}: ${hit.text}` : rowSub(program))).join('')}</div>`
      : `<div class="list card">${emptyState('ไม่พบโปรแกรมนี้ ลองคำที่สั้นลง')}</div>`;
  }
  const list = W.programs();
  if (!list.length) return `<div class="list card">${emptyState('ยังไม่มีโปรแกรม กด + เพื่อเพิ่มตัวแรก')}</div>`;
  const depts = W.departments();
  if (!depts.length) groupBy = 'kind';
  // การ์ดที่ยังไม่ได้เขียนอะไร รวมไว้ท้ายสุดกลุ่มเดียว ไม่ปนกับตัวที่อ่านได้
  const used = new Set();
  const kindRows = (k, from) => from.filter((p) => W.kindOf(p) === k).map((p) => cardRow(p));
  const kindTitle = (k) => `${W.KINDS[k].icon} ${W.KINDS[k].name}`;
  let sections = '';
  if (groupBy === 'dept') {
    // โปรแกรมที่หลายแผนกใช้ ขึ้นในทุกแผนก
    for (const d of depts) {
      const rows = W.usedBy(d.id).map((u) => {
        used.add(u.program.id);
        return cardRow(u.program, roleText(u) || rowSub(u.program));
      });
      sections += section(`${W.nodeIcon(d)} ${d.name}`, rows);
    }
    const rest = list.filter((p) => !used.has(p.id) && !W.isBlankCard(p));
    sections += section('ยังไม่ระบุแผนก', rest.filter((p) => W.kindOf(p) !== 'person').map((p) => cardRow(p)));
    sections += section(`${W.KINDS.person.icon} การ์ดคน / แผนก`, kindRows('person', rest));
  } else {
    const written = list.filter((p) => !W.isBlankCard(p));
    sections = Object.keys(W.KINDS).map((k) => section(kindTitle(k), kindRows(k, written))).join('');
  }
  const blank = list.filter((p) => W.isBlankCard(p) && !used.has(p.id));
  const open = showBlank || !sections;
  return `${depts.length ? `<div class="group-by"><span class="muted small">จัดรายการตาม</span>${chips('group-by', [['kind', 'ชนิด'], ['dept', 'แผนก']], groupBy)}</div>` : ''}
    ${sections}
    ${
      blank.length
        ? `<button class="section-label fold-label ${open ? 'open' : ''}" data-act="blank-cards" aria-expanded="${open}">📭 การ์ดที่ยังว่าง <span class="badge warn">${blank.length}</span>${icon('down', 18)}</button>
          ${open ? `<div class="list card">${blank.map((p) => cardRow(p)).join('')}</div>` : '<p class="hint fold-hint">สร้างไว้ตอนเชื่อมต่อ ยังไม่มีรายละเอียด แตะเพื่อดูแล้วค่อยเติมทีละใบ</p>'}`
        : ''
    }`;
}

function mapSection(list) {
  const depts = W.departments();
  if (mapDept && !depts.some((d) => d.id === mapDept)) mapDept = '';
  const roles = mapDept ? W.rolesOf(mapDept) : [];
  if (mapRole && !roles.includes(mapRole)) mapRole = '';
  const one = mapOne && store.get('programs', mapOne);
  if (!one) mapOne = '';
  const solo = one ? soloMap(one.id) : '';
  const focus = mapDept ? new Set(W.programsOf(mapDept, mapRole).map((p) => p.id)) : null;
  const map = one ? solo || noFlow(`<button class="btn btn-sm" data-act="program" data-id="${one.id}">${icon('edit', 16)} เปิดการ์ดเพื่อเติม</button>`) : programMap(list, focus);
  const dept = mapDept && store.get('programs', mapDept);
  return `<div class="row-between section-label"><span>แผนผังการเชื่อมต่อ</span>${one ? '' : '<button class="link" data-act="map-one">ดูทีละโปรแกรม</button>'}</div>
    ${
      one
        ? `<div class="filter-chips"><button class="fchip" data-act="map-all">ดูทั้งหมด</button><button class="fchip sel" data-act="map-one">${esc(W.nodeIcon(one))} ${esc(one.name)} ${icon('down', 14)}</button></div>`
        : `${depts.length ? chips('map-dept', [['', 'ทุกแผนก'], ...depts.map((d) => [d.id, `${W.nodeIcon(d)} ${d.name}`])], mapDept) : ''}
          ${roles.length ? chips('map-role', [['', 'ทุกตำแหน่ง'], ...roles.map((r) => [r, r])], mapRole) : ''}`
    }
    <div class="card map-card">${map}</div>
    <p class="hint center" ${one && !solo ? 'hidden' : ''}>${
      one
        ? `เห็นเฉพาะตัวที่เชื่อมกับ ${esc(one.name)} โดยตรง ด้านบนคือที่มา ด้านล่างคือปลายทาง แตะกล่องเพื่อเปิดการ์ด`
        : dept
        ? `เห็นเฉพาะโปรแกรมของ ${esc(dept.name)}${mapRole ? ` · ${esc(mapRole)}` : ''}${map.includes(' dim"') ? ' ตัวสีจางคือตัวที่เชื่อมอยู่แต่ไม่ได้ใช้เอง' : ''}`
        : 'ลูกศรทึบชี้จากที่มาข้อมูลไปตัวที่รับต่อ ลูกศรประคือข้อในวิธีใช้ที่พาไปอีกโปรแกรม แตะกล่องเพื่อดูรายละเอียด'
    }</p>`;
}

export function programsTab() {
  const list = W.programs();
  const hasMap = list.some((p) => W.outgoing(p).length || W.stepsOut(p).length);
  if (!hasMap) showMap = false;
  return `
    ${list.length ? `<label class="search-box">${icon('search', 18)}<input type="search" placeholder="ค้นหาชื่อ แผนก ตาราง หรือเรื่องที่จดไว้" value="${esc(query)}" data-psearch aria-label="ค้นหาโปรแกรม"></label>` : ''}
    <div class="btn-grid work-tools ${hasMap ? 'three' : ''}">
      ${hasMap ? `<button class="btn ${showMap ? 'on' : ''}" data-act="show-map" aria-expanded="${showMap}">${icon('flow', 18)} แผนผัง</button>` : ''}
      <button class="btn" data-act="paste-sum" aria-label="วางสรุปจาก AI">${icon('paste', 18)} วางสรุป</button>
      <button class="btn" data-act="copy-prompt" aria-label="คัดลอกคำสั่งไปให้ AI">${icon('copy', 18)} คัดลอกคำสั่ง</button>
    </div>
    ${showMap ? mapSection(list) : ''}
    ${studyLine()}
    <div data-programs>${programList()}</div>
    ${privacyHint}`;
}

// ---------- แผนผัง ----------

const BOX = { w: 148, h: 46, gx: 18, gy: 58 };
const NAME = { font: '600 13px', line: 17 };
const SMALL = { font: '400 11px', line: 14 };

// ---------- ตัดบรรทัดข้อความในรูป (SVG ขึ้นบรรทัดใหม่เองไม่ได้) ----------

const pen = document.createElement('canvas').getContext('2d');
const widthOf = (text, font) => {
  pen.font = `${font} ${getComputedStyle(document.body).fontFamily}`;
  return pen.measureText(text).width * 1.03; // เผื่อฟอนต์จริงกว้างกว่าที่วัดได้นิดหน่อย
};
// ภาษาไทยไม่เว้นวรรค ให้เบราว์เซอร์ช่วยแยกคำ จะได้ไม่ตัดกลางคำ
const splitter = (by) => (globalThis.Intl?.Segmenter ? new Intl.Segmenter('th', { granularity: by }) : null);
const byWord = splitter('word');
const byLetter = splitter('grapheme');
const letters = (text) => (byLetter ? [...byLetter.segment(text)].map((x) => x.segment) : [...text]);
function wordsOf(text) {
  const out = [];
  for (const w of byWord ? [...byWord.segment(text)].map((x) => x.segment) : text.match(/\S+|\s+/g) || []) {
    const last = out[out.length - 1] || '';
    // วงเล็บปิด จุลภาค ๆ อยู่ติดคำหน้า วงเล็บเปิดอยู่ติดคำหลัง
    if (last && (/^[)\]}"'”’,.;:!?…%ๆฯ]+$/.test(w) || /[([{“‘]$/.test(last))) out[out.length - 1] += w;
    else out.push(w);
  }
  return out;
}

// คืนรายการบรรทัด max: กว้างได้เท่าไร  limit: เกินกี่บรรทัดถึงจะตัดท้าย (ไม่บอก = แสดงครบ)
function wrap(text, max, font, limit = Infinity) {
  const out = [''];
  const fits = (t) => widthOf(t.trimEnd(), font) <= max;
  for (let w of wordsOf(String(text).replace(/\s+/g, ' ').trim())) {
    while (w) {
      const line = out[out.length - 1];
      if (fits(line + w)) {
        out[out.length - 1] += w;
        break;
      }
      if (line.trim()) {
        out.push('');
        w = w.trimStart();
        continue;
      }
      // คำเดียวยาวกว่ากล่อง (เช่น ชื่อตาราง) ตัดตามตัวอักษร
      const chars = letters(w);
      let n = 1;
      while (n < chars.length && fits(chars.slice(0, n + 1).join(''))) n++;
      out[out.length - 1] = chars.slice(0, n).join('');
      w = chars.slice(n).join('');
      if (w) out.push('');
    }
  }
  const lines = out.map((l) => l.trim()).filter(Boolean);
  if (lines.length <= limit) return lines;
  const tail = letters(lines[limit - 1]);
  while (tail.length > 1 && !fits(`${tail.join('')}…`)) tail.pop();
  return [...lines.slice(0, limit - 1), `${tail.join('').trimEnd()}…`];
}

// ข้อความใต้กล่อง: ยาวเกินที่กำหนดเอารายละเอียดในวงเล็บหรือหลังขีดออกก่อน จะได้จบประโยค ไม่ใช่ค้างกลางคำ
function note(text, max, limit) {
  const full = wrap(text, max, SMALL.font);
  if (full.length <= limit) return full;
  const short = text.replace(/\s*[(（][^)）]*[)）]?/g, '').replace(/\s+[—–]\s.*$/, '').trim();
  return wrap(short || text, max, SMALL.font, limit);
}

const nameLines = (p, bold = false) => wrap(`${W.nodeIcon(p)} ${p.name}`, BOX.w - 18, bold ? '700 13px' : NAME.font);
const boxHeight = (lines, under = []) => Math.max(BOX.h, lines.length * NAME.line + under.length * SMALL.line + 26);

// แผนผังกว้างกว่าจอ: เริ่มที่กลางรูป
export function centerMaps(root) {
  for (const el of root.querySelectorAll('.map-card')) el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2;
}

// เส้นส่งข้อมูล (ทึบ) และข้อในวิธีใช้ที่พาไปอีกโปรแกรม (ประสีส้ม) คู่เดียวกันหลายเส้นรวมเป็นเส้นเดียว
function edgesOf(list) {
  const pairs = new Map();
  const add = (type, from, to, text, who) => {
    if (from === to || !store.get('programs', to)) return;
    const k = `${type}:${from}>${to}`;
    if (!pairs.has(k)) pairs.set(k, { type, from, to, labels: [], who: new Set() });
    if (text) pairs.get(k).labels.push(text);
    if (who) pairs.get(k).who.add(who);
  };
  for (const p of list) {
    for (const l of p.links || []) add('data', p.id, l.to, l.label, l.who);
    for (const s of W.stepsOut(p)) add('step', p.id, s.to, `ข้อ ${s.n}${s.text ? ` ${inlineText(s.text)}` : ''}`);
  }
  return pairs;
}

// lines: ชื่อที่ตัดบรรทัดแล้ว  under: บรรทัดเล็กใต้ชื่อ (แผนกที่ส่งมา / รับไป หรือสิ่งที่บันทึก)
const boxSvg = (p, { x, y, h }, lines, cls = '', under = []) => {
  const cx = x + BOX.w / 2;
  const top = y + (h - lines.length * NAME.line - under.length * SMALL.line) / 2;
  const small = top + lines.length * NAME.line;
  return `<g data-act="program" ${cls === 'center' ? '' : 'data-a="visit"'} data-id="${p.id}" class="map-node kind-${W.kindOf(p)} ${p.mine ? 'mine' : ''} ${p.stub ? 'stub' : ''} ${cls}" role="button" tabindex="0" aria-label="${esc(p.name)}">
        <rect x="${x}" y="${y}" width="${BOX.w}" height="${h}" rx="12"/>
        ${lines.map((l, i) => `<text x="${cx}" y="${top + i * NAME.line + 13}" text-anchor="middle">${esc(l)}</text>`).join('')}
        ${under.map((l, i) => `<text x="${cx}" y="${small + i * SMALL.line + 11}" text-anchor="middle" class="map-who">${esc(l)}</text>`).join('')}</g>`;
};

const labelSvg = (x, y, text) => `<text x="${x}" y="${y}" text-anchor="middle" class="map-label">${esc(text)}</text>`;

const lineSvg = (d, type, mark) => `<path d="${d}" class="map-line ${type}" marker-end="url(#${mark}-${type})"/>`;

const marksSvg = (mark) => `<defs>${['data', 'step'].map((t) => `<marker id="${mark}-${t}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 8 4 0 8z" class="map-head ${t}"/></marker>`).join('')}</defs>`;

// self: ตัวที่อยู่กลางรูป กรอบทึบเสมอ ไม่นับเป็นกรอบประ
function legendOf(nodes, edges, self = null) {
  const dashed = nodes.some((p) => p.stub && p !== self);
  const kinds = Object.keys(W.KINDS).filter((k) => nodes.some((p) => W.kindOf(p) === k));
  const types = new Set(edges.map((e) => e.type));
  if (kinds.length < 2 && !dashed && !types.has('step')) return '';
  return `<div class="map-legend">${kinds.map((k) => `<span class="mlg kind-${k}">${W.KINDS[k].icon} ${W.KINDS[k].name}</span>`).join('')}${dashed ? '<span class="mlg stub">กรอบเส้นประ = มีแค่ชื่อ แตะเพื่อเติม</span>' : ''}${
    types.has('step') ? `${types.has('data') ? '<span class="mlg line-data">━ ส่งข้อมูล</span>' : ''}<span class="mlg line-step">┅ ขั้นตอนที่พาไป</span>` : ''
  }</div>`;
}

// โปรแกรมที่ยังไม่ได้เชื่อมกับอะไร: บอกว่าทำไมไม่มีภาพ พร้อมปุ่มไปเติม
export const noFlow = (buttons) => `<div class="no-flow"><b>ยังไม่มีภาพ</b><p>ภาพวาดจากช่อง "รับข้อมูลจาก" และ "ส่งข้อมูลไปที่" ตัวนี้ยังไม่ได้ใส่ เติมช่องใดช่องหนึ่งแล้วภาพจะขึ้นเอง</p><div>${buttons}</div></div>`;

// แผนผังของการ์ดใบเดียว: ที่มาอยู่บน ตัวมันอยู่กลาง ปลายทางอยู่ล่าง คืนค่าว่างถ้ายังไม่เชื่อมกับตัวไหน
// วางแถวละสองกล่อง เส้นวิ่งตรงกลางระหว่างกล่อง เชื่อมกี่ตัวก็พอดีจอมือถือ
// ที่เดียวกันที่ทั้งส่งมาและรับไป (เช่น ฐานข้อมูลที่อ่านแล้วเขียนกลับ) มีสองกล่อง บนกับล่าง จะได้ไล่จากบนลงล่างได้
export function soloMap(id) {
  const me = id && store.get('programs', id);
  const edges = me ? [...edgesOf(W.programs()).values()].filter((e) => e.from === id || e.to === id) : [];
  if (!edges.length) return '';
  const otherOf = (e) => (e.from === id ? e.to : e.from);
  const isData = (other, into) => edges.some((e) => e.type === 'data' && otherOf(e) === other && (e.to === id) === into);
  // กล่อง: 'in:' (อยู่บน) หรือ 'out:' (อยู่ล่าง) + id  ข้อในวิธีใช้ไปอยู่กับกล่องส่งข้อมูลที่มีอยู่ก่อน
  const near = new Map();
  for (const e of edges) {
    const other = otherOf(e);
    const into = e.to === id;
    const above = e.type === 'step' && isData(other, true) !== isData(other, false) ? isData(other, true) : into;
    const key = `${above ? 'in' : 'out'}:${other}`;
    near.set(key, [...(near.get(key) || []), e]);
  }
  const top = [...near.keys()].filter((o) => o.startsWith('in:'));
  const low = [...near.keys()].filter((o) => !top.includes(o));
  const gap = 44;
  const width = BOX.w * 2 + gap + 16;
  const cx = width / 2;
  const nodeOf = (o) => store.get('programs', o.slice(o.indexOf(':') + 1));
  const whoOf = (o) => [...new Set(near.get(o).flatMap((e) => [...e.who]))].join(', ');
  // ฐานข้อมูลด้านล่าง: เขียนในกล่องเลยว่าบันทึกอะไรลงไป (มีชื่อแผนกแล้วใช้ชื่อแผนก ข้อมูลอยู่ใต้กล่องตามปกติ)
  const savedIn = (o) => {
    if (!o.startsWith('out:') || W.kindOf(nodeOf(o)) !== 'db' || whoOf(o)) return '';
    const what = near.get(o).filter((e) => e.type === 'data').flatMap((e) => e.labels).join(', ');
    return what && (/^(บันทึก|เก็บ)/.test(what) ? what : `บันทึก${what}`);
  };
  // ป้ายของแต่ละกล่อง เส้นที่สวนทางกับพวกใส่ลูกศรบอก
  const lone = (o) => (top.includes(o) ? top.length % 2 && o === top[0] : low.length % 2 && o === low[low.length - 1]);
  const textOf = new Map([...near.keys()].map((o) => [o, near.get(o)
    .filter((e) => e.labels.length && !(e.type === 'data' && savedIn(o)))
    .flatMap((e) => note(`${top.includes(o) === (e.to === id) ? '' : top.includes(o) ? '↑ ' : '↓ '}${e.labels.join(', ')}`, lone(o) ? 260 : BOX.w + 12, 3))]));
  const texts = (o) => textOf.get(o);
  // ชื่อเต็มในกล่อง กล่องสูงตามจำนวนบรรทัด กล่องในแถวเดียวกันสูงเท่ากัน
  const inBox = new Map([...near.keys()].map((o) => {
    const lines = nameLines(nodeOf(o));
    const small = note(whoOf(o) || savedIn(o) || '', BOX.w - 18, 3);
    return [o, { lines, small, h: boxHeight(lines, small) }];
  }));
  const rowH = (ids) => Math.max(...ids.map((o) => inBox.get(o).h));
  const meLines = nameLines(me, true);
  // จำนวนคี่: ตัวที่เหลือวางกลาง แถวที่ไกลจากกล่องกลางที่สุด เส้นจะได้ไม่ผ่ากล่อง
  const rows = (ids, single) => {
    const list = [...ids];
    const odd = list.length % 2 ? (single === 'first' ? list.shift() : list.pop()) : '';
    const out = [];
    while (list.length) out.push(list.splice(0, 2));
    if (odd) single === 'first' ? out.unshift([odd]) : out.push([odd]);
    return out;
  };
  const pos = new Map();
  let y = 10;
  let labels = '';
  const place = (ids) => ids.forEach((o, i) => pos.set(o, { x: ids.length === 1 ? cx - BOX.w / 2 : i ? width - 8 - BOX.w : 8, y, h: rowH(ids), alone: ids.length === 1 }));
  const write = (o, x, from) => texts(o).forEach((t, i) => (labels += labelSvg(x, from + i * 14, t)));
  const tall = (ids) => Math.max(...ids.map((o) => texts(o).length)) * 14;
  const under = (ids) => ids.forEach((o) => write(o, pos.get(o).x + BOX.w / 2, y + rowH(ids) + 14));
  for (const ids of rows(top, 'first')) {
    place(ids);
    if (ids.length === 1) write(ids[0], cx, y + rowH(ids) + 24);
    else under(ids);
    y += rowH(ids) + tall(ids) + (ids.length === 1 ? 32 : 18);
  }
  if (top.length > 1) y += 8;
  const mid = { x: cx - BOX.w / 2, y, h: boxHeight(meLines) };
  y += mid.h;
  if (low.length > 1) y += 24;
  for (const ids of rows(low, 'last')) {
    if (ids.length === 1) {
      write(ids[0], cx, y + 24);
      y += tall(ids) + 32;
    }
    place(ids);
    if (ids.length > 1) under(ids);
    y += rowH(ids) + (ids.length > 1 ? tall(ids) + 18 : 0);
  }
  const height = y + 10;
  const both = new Set(edges.map((e) => e.type)).size > 1;
  let lines = '';
  for (const [o, list] of near)
    for (const e of list) {
      const b = pos.get(o);
      const above = b.y < mid.y;
      const into = e.to === id;
      const tx = cx + (both ? (e.type === 'step' ? 6 : -6) : 0);
      const v = above ? 1 : -1;
      const end = above ? mid.y : mid.y + mid.h;
      let d;
      if (b.alone) {
        const edge = above ? b.y + b.h : b.y;
        d = into ? `M${tx} ${edge}V${end - v * 3}` : `M${tx} ${end}V${edge + v * 3}`;
      } else {
        const s = b.x < cx ? 1 : -1;
        const side = s > 0 ? b.x + BOX.w : b.x;
        const at = b.y + b.h / 2 + (list.some((x) => x.type !== e.type) ? (e.type === 'step' ? 6 : -6) : 0);
        d = into ? `M${side} ${at}H${tx - s * 10}Q${tx} ${at} ${tx} ${at + v * 10}V${end - v * 3}` : `M${tx} ${end}V${at + v * 10}Q${tx} ${at} ${tx - s * 10} ${at}H${side + s * 3}`;
      }
      lines += lineSvg(d, e.type, 'solo');
    }
  const nodes = [...near.keys()].map(nodeOf);
  return `<svg viewBox="0 0 ${width} ${height}" style="max-width:${width * 1.25}px">${marksSvg('solo')}
    ${lines}${[...near.keys()].map((o) => boxSvg(nodeOf(o), pos.get(o), inBox.get(o).lines, '', inBox.get(o).small)).join('')}${boxSvg(me, mid, meLines, 'center')}${labels}</svg>${legendOf([...nodes, me], edges, me)}`;
}

// ความกว้างป้ายโดยประมาณ (สระบนล่างและวรรณยุกต์ไม่กินที่)
const labelWidth = (s) => s.replace(/[\u0e31\u0e34-\u0e3a\u0e47-\u0e4e]/g, '').length * 6 + 6;

// focus: id ของโปรแกรมที่จะดู (แผนก / ตำแหน่งที่เลือก) แสดงพร้อมตัวที่เชื่อมกับมันแบบสีจาง
function programMap(list, focus = null) {
  const pairs = edgesOf(list);
  if (focus) for (const [k, e] of pairs) if (!focus.has(e.from) && !focus.has(e.to)) pairs.delete(k);
  const linked = new Set([...pairs.values()].flatMap((e) => [e.from, e.to]));
  if (focus) for (const id of focus) linked.add(id);
  const nodes = list.filter((p) => linked.has(p.id));
  if (!nodes.length) return '';
  const layers = W.mapLayers(nodes, [...pairs.values()]);
  const cols = Math.max(2, ...layers.map((l) => l.length));
  // เว้นขอบซ้ายขวาไว้ให้เส้นที่ต้องอ้อมกล่อง
  const side = 58;
  const width = cols * BOX.w + (cols - 1) * BOX.gx + side * 2;
  // ชื่อเต็ม กล่องในชั้นเดียวกันสูงเท่ากัน
  const names = new Map(nodes.map((p) => [p.id, nameLines(p)]));
  const pos = new Map();
  let y = 12;
  for (const ids of layers) {
    const h = Math.max(...ids.map((id) => boxHeight(names.get(id))));
    const rowW = ids.length * BOX.w + (ids.length - 1) * BOX.gx;
    ids.forEach((id, i) => pos.set(id, { x: (width - rowW) / 2 + i * (BOX.w + BOX.gx), y, h }));
    y += h + BOX.gy;
  }
  const height = y - BOX.gy + 12;
  const rowOf = new Map(layers.flatMap((ids, row) => ids.map((id) => [id, row])));
  let lines = '';
  let labels = '';
  const placed = [];
  // ป้ายที่จะทับป้ายอื่น ขยับขึ้นลงจนอ่านออก
  const label = (x, y, text) => {
    const w = labelWidth(text);
    const free = (dy) => placed.every((o) => Math.abs(o.x - x) >= (o.w + w) / 2 || Math.abs(o.y - y - dy) >= 13);
    const at = y + ([0, 14, -14, 27, -27].find(free) ?? 0);
    placed.push({ x, y: at, w });
    return labelSvg(x, at + 4, text);
  };
  for (const e of pairs.values()) {
    const a = pos.get(e.from);
    const b = pos.get(e.to);
    let d;
    let mx;
    let my;
    // มีทั้งเส้นส่งข้อมูลและข้อที่พาไประหว่างคู่เดียวกัน ขยับเส้นประออกไม่ให้ทับกัน
    const shift = e.type === 'step' && (pairs.has(`data:${e.from}>${e.to}`) || pairs.has(`data:${e.to}>${e.from}`)) ? 14 : 0;
    const ax = a.x + BOX.w / 2 + shift;
    const bx = b.x + BOX.w / 2 + shift;
    const span = rowOf.get(e.to) - rowOf.get(e.from);
    if (span === 1) {
      const y1 = a.y + a.h;
      const y2 = b.y - 3;
      const mid = (y1 + y2) / 2;
      d = `M${ax} ${y1}C${ax} ${mid} ${bx} ${mid} ${bx} ${y2}`;
      [mx, my] = [(ax + bx) / 2, mid];
    } else {
      // ข้ามชั้นลงไป: อ้อมทางซ้าย, ย้อนกลับขึ้น: อ้อมทางขวา โดยเลยกล่องที่กว้างสุดระหว่างทาง
      const left = span > 1;
      const lo = Math.min(rowOf.get(e.from), rowOf.get(e.to));
      const between = layers.slice(lo, lo + Math.abs(span) + 1).flat().map((id) => pos.get(id).x);
      const out = left ? Math.min(...between) - 22 : Math.max(...between) + BOX.w + 22;
      const x1 = left ? a.x : a.x + BOX.w;
      const x2 = left ? b.x - 3 : b.x + BOX.w + 3;
      const y1 = a.y + a.h / 2;
      const y2 = b.y + b.h / 2;
      const turn = y2 > y1 ? 16 : -16;
      d = `M${x1} ${y1}Q${out} ${y1} ${out} ${y1 + turn}L${out} ${y2 - turn}Q${out} ${y2} ${x2} ${y2}`;
      [mx, my] = [out, (y1 + y2) / 2];
    }
    lines += lineSvg(d, e.type, 'arrow');
    if (e.labels.length) labels += label(mx, my, wrap(e.labels.join(', '), 112, SMALL.font, 1)[0]);
  }
  return `<svg viewBox="0 0 ${width} ${height}" style="min-width:${Math.min(width, Math.max(300, width * 0.85))}px;max-width:${width * 1.3}px">${marksSvg('arrow')}
    ${lines}${nodes.map((p) => boxSvg(p, pos.get(p.id), names.get(p.id), focus && !focus.has(p.id) ? 'dim' : '')).join('')}${labels}</svg>${legendOf(nodes, [...pairs.values()])}`;
}
