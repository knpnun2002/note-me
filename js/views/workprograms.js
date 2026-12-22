// หน้างาน › โปรแกรม: การ์ดโปรแกรมและที่มาข้อมูล (ไฟล์ ฐานข้อมูล คน ระบบภายนอก เอกสาร) กับแผนผังการเชื่อมต่อ

import * as store from '../store.js';
import * as W from '../work.js';
import { esc } from '../utils.js';
import { icon, openSheet, confirmBox, toast, emptyState } from '../ui.js';

export const factRows = (list) => list.filter(([, v]) => v).map(([k, v]) => `<div class="fact"><span>${esc(k)}</span><p>${esc(v)}</p></div>`).join('');

export const privacyHint = '<p class="hint center">ข้อมูลเก็บในเครื่องและ Google Drive ส่วนตัวของคุณ เช็กกับบริษัทก่อนใส่ข้อมูลที่เป็นความลับ</p>';

// ชื่อช่องในการ์ด เปลี่ยนตามชนิด
const LABELS = {
  program: { does: 'ทำอะไร', where: 'เปิดที่ไหน / ไฟล์อยู่ที่ไหน', steps: 'วิธีใช้ทีละขั้น' },
  file: { does: 'เก็บข้อมูลอะไร', where: 'ไฟล์อยู่ที่ไหน', steps: 'วิธีใช้ / วิธีอัปเดต' },
  db: { does: 'เก็บข้อมูลอะไร', where: 'อยู่ที่ไหน / เข้ายังไง', steps: 'วิธีดึงข้อมูล' },
  person: { does: 'ดูแลเรื่องอะไร', where: 'ติดต่อยังไง', steps: 'ขอข้อมูลยังไง' },
  outside: { does: 'คืออะไร ใช้ทำอะไร', where: 'เว็บ / เข้ายังไง', steps: 'วิธีใช้ทีละขั้น' },
  paper: { does: 'เป็นเอกสารอะไร', where: 'เก็บไว้ที่ไหน', steps: 'ใครกรอก กรอกยังไง' },
};
const label = (kind, k) => (LABELS[kind] || LABELS.program)[k];

// แท็บโปรแกรม: จัดรายการตามชนิดหรือแผนก และแผนผังที่เลือกดูเฉพาะแผนก / ตำแหน่ง
let groupBy = 'kind';
let mapDept = '';
let mapRole = '';

// ปุ่มในแท็บนี้ (หน้างานเรียกก่อนปุ่มอื่น) คืน true = จัดการแล้ว ให้วาดหน้าใหม่
export function programsAct(act, el) {
  if (act === 'group-by') groupBy = el.dataset.v;
  else if (act === 'map-dept') {
    mapDept = el.dataset.v;
    mapRole = '';
  } else if (act === 'map-role') mapRole = el.dataset.v;
  else return false;
  return true;
}

const kindOptions = (sel) => Object.entries(W.KINDS).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${v.icon} ${v.name}</option>`).join('');

// ---------- แท็บ ----------

function rowSub(p) {
  if (p.does) return p.does;
  const ins = W.incoming(p.id).length;
  const outs = W.outgoing(p).length;
  return [ins && `รับจาก ${ins}`, outs && `ส่งไป ${outs}`].filter(Boolean).join(' · ') || 'ยังไม่ได้เขียนรายละเอียด';
}

const badges = (p) => `${p.mine ? ' <span class="badge">ทำเอง</span>' : ''}${p.stub ? ' <span class="badge warn">ยังไม่ได้กรอก</span>' : ''}`;

const roleText = (u) => [u.roles.join(', '), u.use].filter(Boolean).join(' · ');

export function programsTab() {
  const list = W.programs();
  const depts = W.departments();
  if (mapDept && !depts.some((d) => d.id === mapDept)) mapDept = '';
  const roles = mapDept ? W.rolesOf(mapDept) : [];
  if (mapRole && !roles.includes(mapRole)) mapRole = '';
  if (!depts.length) groupBy = 'kind';
  const row = (p, sub = rowSub(p)) => `<button class="row" data-act="program" data-id="${p.id}"><span class="emoji-tile">${esc(W.nodeIcon(p))}</span>
    <span class="row-text"><span class="row-title">${esc(p.name)}${badges(p)}</span><span class="row-sub">${esc(sub)}</span></span>${icon('right', 18)}</button>`;
  const section = (title, rows) => `<h3 class="section-label">${esc(title)}</h3><div class="list card">${rows}</div>`;
  let sections;
  if (groupBy === 'dept') {
    // โปรแกรมที่หลายแผนกใช้ ขึ้นในทุกแผนก
    const used = new Set();
    sections = depts
      .map((d) =>
        section(
          `${W.nodeIcon(d)} ${d.name}`,
          W.usedBy(d.id)
            .map((u) => {
              used.add(u.program.id);
              return row(u.program, roleText(u) || rowSub(u.program));
            })
            .join('')
        )
      )
      .join('');
    const rest = list.filter((p) => !used.has(p.id) && W.kindOf(p) !== 'person');
    const people = list.filter((p) => W.kindOf(p) === 'person');
    sections += `${rest.length ? section('ยังไม่ระบุแผนก', rest.map((p) => row(p)).join('')) : ''}${people.length ? section(`${W.KINDS.person.icon} การ์ดคน / แผนก`, people.map((p) => row(p)).join('')) : ''}`;
  } else {
    const kinds = Object.keys(W.KINDS).filter((k) => list.some((p) => W.kindOf(p) === k));
    sections =
      kinds.length > 1
        ? kinds.map((k) => section(`${W.KINDS[k].icon} ${W.KINDS[k].name}`, list.filter((p) => W.kindOf(p) === k).map((p) => row(p)).join(''))).join('')
        : section('โปรแกรมทั้งหมด', list.map((p) => row(p)).join('') || emptyState('ยังไม่มีโปรแกรม กด + เพื่อเพิ่มตัวแรก'));
  }
  const focus = mapDept ? new Set(W.programsOf(mapDept, mapRole).map((p) => p.id)) : null;
  const hasMap = !!programMap(list);
  const map = hasMap && programMap(list, focus);
  const dept = mapDept && store.get('programs', mapDept);
  const chips = (act, items, sel) => `<div class="filter-chips ${act === 'map-role' ? 'sub' : ''}">${items.map(([v, text]) => `<button class="fchip ${v === sel ? 'sel' : ''}" data-act="${act}" data-v="${esc(v)}">${esc(text)}</button>`).join('')}</div>`;
  return `
    ${
      hasMap
        ? `<h3 class="section-label">แผนผังการเชื่อมต่อ</h3>
          ${depts.length ? chips('map-dept', [['', 'ทุกแผนก'], ...depts.map((d) => [d.id, `${W.nodeIcon(d)} ${d.name}`])], mapDept) : ''}
          ${roles.length ? chips('map-role', [['', 'ทุกตำแหน่ง'], ...roles.map((r) => [r, r])], mapRole) : ''}
          <div class="card map-card">${map}</div>
          <p class="hint center">${
            dept
              ? `เห็นเฉพาะโปรแกรมของ ${esc(dept.name)}${mapRole ? ` · ${esc(mapRole)}` : ''}${map.includes(' dim"') ? ' ตัวสีจางคือตัวที่เชื่อมอยู่แต่ไม่ได้ใช้เอง' : ''}`
              : 'ลูกศรทึบชี้จากที่มาข้อมูลไปตัวที่รับต่อ ลูกศรประคือข้อในวิธีใช้ที่พาไปอีกโปรแกรม แตะกล่องเพื่อดูรายละเอียด'
          }</p>`
        : ''
    }
    ${depts.length ? `<div class="group-by"><span class="muted small">จัดรายการตาม</span>${chips('group-by', [['kind', 'ชนิด'], ['dept', 'แผนก']], groupBy)}</div>` : ''}
    ${sections}
    ${privacyHint}`;
}

// ---------- แผนผัง ----------

const BOX = { w: 148, h: 46, gx: 18, gy: 58 };

// focus: id ของโปรแกรมที่จะดู (แผนก / ตำแหน่งที่เลือก) แสดงพร้อมตัวที่เชื่อมกับมันแบบสีจาง
function programMap(list, focus = null) {
  // เส้นส่งข้อมูล (ทึบ) และข้อในวิธีใช้ที่พาไปอีกโปรแกรม (ประสีส้ม) คู่เดียวกันหลายเส้นรวมเป็นเส้นเดียว
  const pairs = new Map();
  const add = (type, from, to, text) => {
    if (from === to || !store.get('programs', to)) return;
    const k = `${type}:${from}>${to}`;
    if (!pairs.has(k)) pairs.set(k, { type, from, to, labels: [] });
    if (text) pairs.get(k).labels.push(text);
  };
  for (const p of list) {
    for (const l of p.links || []) add('data', p.id, l.to, l.label);
    for (const s of W.stepsOut(p)) add('step', p.id, s.to, `ข้อ ${s.n}${s.text ? ` ${s.text}` : ''}`);
  }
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
  const height = layers.length * BOX.h + (layers.length - 1) * BOX.gy + 24;
  const pos = new Map();
  layers.forEach((ids, row) => {
    const rowW = ids.length * BOX.w + (ids.length - 1) * BOX.gx;
    ids.forEach((id, i) => pos.set(id, { x: (width - rowW) / 2 + i * (BOX.w + BOX.gx), y: 12 + row * (BOX.h + BOX.gy) }));
  });
  const rowOf = new Map(layers.flatMap((ids, row) => ids.map((id) => [id, row])));
  const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
  let lines = '';
  let labels = '';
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
      const y1 = a.y + BOX.h;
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
      const y1 = a.y + BOX.h / 2;
      const y2 = b.y + BOX.h / 2;
      const turn = y2 > y1 ? 16 : -16;
      d = `M${x1} ${y1}Q${out} ${y1} ${out} ${y1 + turn}L${out} ${y2 - turn}Q${out} ${y2} ${x2} ${y2}`;
      [mx, my] = [out, (y1 + y2) / 2];
    }
    lines += `<path d="${d}" class="map-line ${e.type}" marker-end="url(#arrow-${e.type})"/>`;
    if (e.labels.length) labels += `<text x="${mx}" y="${my + 4}" text-anchor="middle" class="map-label">${esc(cut(e.labels.join(', '), 18))}</text>`;
  }
  const boxes = nodes
    .map((p) => {
      const { x, y } = pos.get(p.id);
      return `<g data-act="program" data-id="${p.id}" class="map-node kind-${W.kindOf(p)} ${p.mine ? 'mine' : ''} ${p.stub ? 'stub' : ''} ${focus && !focus.has(p.id) ? 'dim' : ''}" role="button" tabindex="0" aria-label="${esc(p.name)}">
        <rect x="${x}" y="${y}" width="${BOX.w}" height="${BOX.h}" rx="12"/>
        <text x="${x + BOX.w / 2}" y="${y + BOX.h / 2 + 5}" text-anchor="middle">${esc(`${W.nodeIcon(p)} ${cut(p.name, 14)}`)}</text></g>`;
    })
    .join('');
  const kinds = Object.keys(W.KINDS).filter((k) => nodes.some((p) => W.kindOf(p) === k));
  const types = new Set([...pairs.values()].map((e) => e.type));
  const legend =
    kinds.length > 1 || nodes.some((p) => p.stub) || types.has('step')
      ? `<div class="map-legend">${kinds.map((k) => `<span class="mlg kind-${k}">${W.KINDS[k].icon} ${W.KINDS[k].name}</span>`).join('')}${nodes.some((p) => p.stub) ? '<span class="mlg stub">กรอบประ = ยังไม่ได้กรอก</span>' : ''}${
          types.has('step') ? `${types.has('data') ? '<span class="mlg line-data">━ ส่งข้อมูล</span>' : ''}<span class="mlg line-step">┅ ขั้นตอนที่พาไป</span>` : ''
        }</div>`
      : '';
  return `<svg viewBox="0 0 ${width} ${height}" style="min-width:${Math.min(width, Math.max(300, width * 0.85))}px;max-width:${width * 1.3}px">
    <defs>${['data', 'step'].map((t) => `<marker id="arrow-${t}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 8 4 0 8z" class="map-head ${t}"/></marker>`).join('')}</defs>
    ${lines}${boxes}${labels}</svg>${legend}`;
}

// ---------- การ์ด ----------

export function openProgram(id) {
  const p = store.get('programs', id);
  if (!p) return;
  const kind = W.kindOf(p);
  const ins = W.incoming(id);
  const outs = W.outgoing(p);
  const jobs = W.routines().filter((h) => h.programId === id);
  const steps = W.stepsOf(p);
  const cameFrom = W.stepsInto(id);
  const users = W.usersOf(p);
  const usersView = users.length
    ? `<div class="field"><span>ใครใช้</span><div class="list card">${users
        .map((u) => `<button class="row" data-open="${u.dept}"><span class="emoji-tile">${esc(W.nodeIcon(u.node))}</span><span class="row-text"><span class="row-title">${esc(u.node.name)}</span>${roleText(u) ? `<span class="row-sub">${esc(roleText(u))}</span>` : ''}</span>${icon('right', 18)}</button>`)
        .join('')}</div></div>`
    : '';
  // การ์ดแผนก: โปรแกรมที่แผนกนี้ใช้ แยกตามตำแหน่ง (ไม่ระบุตำแหน่ง = ทุกตำแหน่ง)
  const usedBy = W.usedBy(id);
  const progRow = (u) => `<button class="row" data-open="${u.program.id}"><span class="emoji-tile">${esc(W.nodeIcon(u.program))}</span><span class="row-text"><span class="row-title">${esc(u.program.name)}</span>${u.use || u.program.does ? `<span class="row-sub">${esc(u.use || u.program.does)}</span>` : ''}</span>${icon('right', 18)}</button>`;
  const byRole = [...W.rolesOf(id).map((r) => [r, usedBy.filter((u) => u.roles.includes(r))]), ['ทุกตำแหน่ง / ไม่ระบุตำแหน่ง', usedBy.filter((u) => !u.roles.length)]].filter(([, l]) => l.length);
  const usedView = usedBy.length
    ? `<div class="field"><span>โปรแกรมที่${kind === 'person' ? 'แผนกนี้' : 'ตัวนี้'}ใช้</span>${byRole.map(([r, l]) => `<div class="role-head">${esc(r)}</div><div class="list card">${l.map(progRow).join('')}</div>`).join('')}</div>`
    : '';
  const stepsView = steps.length
    ? `<div class="fact"><span>${esc(label(kind, 'steps'))}</span><ol class="steps-view">${steps
        .map((s) => {
          const go = s.to && s.to !== id && store.get('programs', s.to);
          return `<li><span>${esc(s.text)}</span>${go ? ` <button class="step-go" data-open="${go.id}">→ ${esc(W.nodeIcon(go))} ${esc(go.name)}</button>` : ''}</li>`;
        })
        .join('')}</ol></div>`
    : '';
  const linkList = (title, list, dir) =>
    list.length
      ? `<div class="field"><span>${title}</span><div class="list card">${list
          .map((l) => {
            const head = dir === 'in' && l.part ? `${l.node.name} › ${l.part}` : l.node.name;
            const sub = (dir === 'in' ? [l.label, l.how, l.when] : [l.label, l.part && `ออกจาก ${l.part}`, l.how, l.when]).filter(Boolean).join(' · ');
            return `<button class="row" data-open="${l.node.id}"><span class="emoji-tile">${esc(W.nodeIcon(l.node))}</span>
              <span class="row-text"><span class="row-title">${esc(head)}${l.node.stub ? ' <span class="badge warn">ยังไม่ได้กรอก</span>' : ''}</span>${sub ? `<span class="row-sub">${esc(sub)}</span>` : ''}</span>${icon('right', 18)}</button>`;
          })
          .join('')}</div></div>`
      : '';
  openSheet({
    title: `${W.nodeIcon(p)} ${p.name}`,
    body: `<div class="form">
      <p class="hint top">${esc(W.KINDS[kind].name)}${p.mine ? ' · ฉันทำ / ดูแลเอง' : ''}${p.stub ? ' · ยังไม่ได้กรอก สร้างจากการพิมพ์ชื่อตอนเชื่อมต่อ' : ''}</p>
      ${factRows([[label(kind, 'does'), p.does], [label(kind, 'where'), p.where]])}${usersView}${usedView}${stepsView}${factRows([['ปัญหาที่เคยเจอและวิธีแก้', p.issues]])}
      ${
        cameFrom.length
          ? `<div class="field"><span>เข้ามาจากขั้นตอนของ</span><div class="list card">${cameFrom
              .map((s) => `<button class="row" data-open="${s.node.id}"><span class="emoji-tile">${esc(W.nodeIcon(s.node))}</span><span class="row-text"><span class="row-title">${esc(s.node.name)}</span><span class="row-sub">${esc(`ข้อ ${s.n}${s.text ? ` · ${s.text}` : ''}`)}</span></span>${icon('right', 18)}</button>`)
              .join('')}</div></div>`
          : ''
      }
      ${linkList('ที่มาข้อมูล (รับข้อมูลจาก)', ins, 'in')}${linkList('ส่งข้อมูลไปที่', outs, 'out')}
      ${ins.length || outs.length ? '<p class="hint">แตะที่มาข้อมูลเพื่อไล่ย้อนไปต้นทางต่อ</p>' : steps.some((s) => s.to) || cameFrom.length || users.length || usedBy.length ? '' : '<p class="hint">ยังไม่ได้เชื่อมกับตัวอื่น กดแก้ไขเพื่อใส่ที่มาข้อมูลและปลายทาง</p>'}
      ${jobs.length ? `<p class="hint">ใช้ในงานประจำ: ${esc(jobs.map((h) => h.name).join(', '))}</p>` : ''}
      <div class="sheet-actions"><button class="btn btn-primary grow" data-edit>${icon('edit', 18)} ${p.stub ? 'กรอกรายละเอียด' : 'แก้ไข'}</button></div></div>`,
    onMount(sheet, close) {
      sheet.addEventListener('click', (e) => {
        const open = e.target.closest('[data-open]')?.dataset.open;
        if (!open && !e.target.closest('[data-edit]')) return;
        close();
        if (open) openProgram(open);
        else editProgram(store.get('programs', id));
      });
    },
  });
}

// ---------- ฟอร์ม ----------

function linkCard(dir, l = {}) {
  const node = l.node;
  const more = l.part || l.how || l.when;
  const how = W.HOW.includes(l.how) || !l.how ? W.HOW : [...W.HOW, l.how];
  return `<div class="link-card" data-link="${dir}">
    <div class="link-top"><span class="link-ic" data-ic>${esc(node ? W.nodeIcon(node) : W.KINDS.program.icon)}</span>
      <input data-name list="prog-names" value="${esc(node?.name || '')}" placeholder="${dir === 'in' ? 'มาจากไหน เช่น Stock.xlsx, ฝ่ายขาย' : 'ส่งไปที่ไหน เช่น โปรแกรมบัญชี'}" maxlength="60" aria-label="${dir === 'in' ? 'ที่มาข้อมูล' : 'ปลายทาง'}">
      <button type="button" class="icon-btn sm" data-del-link aria-label="ลบ">${icon('x', 16)}</button></div>
    <label class="link-new" hidden><span>ยังไม่มีในแอป จะสร้างการ์ดใหม่เป็น</span><select data-kind>${kindOptions('program')}</select></label>
    <input data-label value="${esc(l.label || '')}" placeholder="ข้อมูลอะไร เช่น ยอดขายรายวัน" maxlength="60" aria-label="ข้อมูลอะไร">
    <div class="link-more" ${more ? '' : 'hidden'}>
      <input data-part value="${esc(l.part || '')}" placeholder="${dir === 'in' ? 'ส่วนไหนของต้นทาง เช่น ชีต Stock คอลัมน์ C' : 'ออกจากส่วนไหนของตัวนี้ เช่น เมนู รายงาน › ยอดขาย'}" maxlength="80" aria-label="ส่วนไหน">
      <div class="link-pair"><select data-how aria-label="มายังไง"><option value="">มายังไง</option>${how.map((h) => `<option ${h === l.how ? 'selected' : ''}>${esc(h)}</option>`).join('')}</select>
        <input data-when list="when-list" value="${esc(l.when || '')}" placeholder="บ่อยแค่ไหน" maxlength="30" aria-label="บ่อยแค่ไหน"></div></div>
    ${more ? '' : '<button type="button" class="link link-plain" data-more>+ ส่วนไหน มายังไง บ่อยแค่ไหน</button>'}
  </div>`;
}

const roleChip = (r, typed = false) => `<span class="role-chip" data-role="${esc(r)}" ${typed ? 'data-typed' : ''}>${esc(r)}<button type="button" data-del-role aria-label="ลบตำแหน่ง ${esc(r)}">${icon('x', 14)}</button></span>`;

// แถว "ใครใช้": แผนก + ตำแหน่ง (หลายตำแหน่ง) + ใช้ทำอะไร
function userCard(u = {}) {
  return `<div class="link-card" data-user>
    <div class="link-top"><span class="link-ic" data-ic>${esc(u.node ? W.nodeIcon(u.node) : W.KINDS.person.icon)}</span>
      <input data-dept list="dept-names" value="${esc(u.node?.name || '')}" placeholder="แผนก เช่น ฝ่ายการตลาด" maxlength="60" aria-label="แผนก">
      <button type="button" class="icon-btn sm" data-del-user aria-label="ลบแผนกนี้">${icon('x', 16)}</button></div>
    <span class="link-new" hidden>ยังไม่มีในแอป จะสร้างการ์ดแผนกให้</span>
    <div class="role-box">${(u.roles || []).map((r) => roleChip(r)).join('')}<input data-role-input list="role-names" placeholder="+ ตำแหน่ง เช่น Content Creator" maxlength="40" aria-label="เพิ่มตำแหน่ง" enterkeyhint="done"></div>
    <input data-use value="${esc(u.use || '')}" placeholder="ตำแหน่งเหล่านี้ใช้ทำอะไร (ถ้ามี)" maxlength="120" aria-label="ใช้ทำอะไร">
  </div>`;
}

// ข้อในวิธีใช้ go = { name, icon } ปลายทางที่ข้อนี้พาไป
function stepRow(s = {}) {
  const go = s.to && store.get('programs', s.to);
  return `<li class="step-row" data-step>
    <span class="step-no"></span>
    <textarea data-text rows="1" placeholder="ทำอะไร เช่น กด &quot;สั่งงานผลิต&quot;" aria-label="ขั้นตอน">${esc(s.text || '')}</textarea>
    <div class="step-go-edit" ${go ? '' : 'hidden'}>
      <div class="link-top"><span class="link-ic" data-ic>${esc(go ? W.nodeIcon(go) : '→')}</span>
        <input data-go list="prog-names" value="${esc(go?.name || '')}" placeholder="ข้อนี้พาไปโปรแกรมไหน เช่น sku for media" maxlength="60" aria-label="ไปโปรแกรมไหน">
        <button type="button" class="icon-btn sm" data-del-go aria-label="ไม่พาไปไหน">${icon('x', 16)}</button></div>
      <label class="link-new" hidden><span>ยังไม่มีในแอป จะสร้างการ์ดใหม่เป็น</span><select data-kind>${kindOptions('program')}</select></label>
    </div>
    <div class="step-tools">
      <button type="button" class="link link-plain" data-add-go ${go ? 'hidden' : ''}>+ ไปโปรแกรมอื่น</button>
      <span class="grow"></span>
      <button type="button" class="icon-btn sm" data-up aria-label="ย้ายขึ้น">${icon('up', 16)}</button>
      <button type="button" class="icon-btn sm" data-down aria-label="ย้ายลง">${icon('down', 16)}</button>
      <button type="button" class="icon-btn sm" data-del-step aria-label="ลบขั้นตอน">${icon('trash', 16)}</button>
    </div></li>`;
}

export function editProgram(p) {
  const isNew = !p;
  p ??= { name: '', kind: 'program', icon: W.KINDS.program.icon, does: '', where: '', steps: '', issues: '', mine: false, links: [] };
  const kind = W.kindOf(p);
  const others = W.programs().filter((o) => o.id !== p.id);
  const ins = p.id ? W.incoming(p.id) : [];
  const outs = p.id ? W.outgoing(p) : [];
  openSheet({
    title: isNew ? 'เพิ่มโปรแกรม / ที่มาข้อมูล' : 'แก้ไขการ์ด',
    body: `<form class="form" novalidate>
      <label class="field"><span>ชนิด</span><select name="kind">${kindOptions(kind)}</select></label>
      <div class="field"><span>ไอคอนและชื่อ</span><div class="name-row">
        <input class="emoji-input" name="icon" value="${esc(W.nodeIcon(p))}" readonly aria-label="ไอคอน">
        <input name="name" value="${esc(p.name)}" maxlength="60" aria-label="ชื่อ" autofocus></div></div>
      <label class="field"><span data-l="does">${label(kind, 'does')}</span><textarea name="does" rows="2" placeholder="อธิบายสั้นๆ แบบที่เล่าให้คนใหม่ฟัง">${esc(p.does)}</textarea></label>
      <label class="field"><span data-l="where">${label(kind, 'where')}</span><input name="where" value="${esc(p.where)}"></label>
      <div class="field" data-users-field ${kind === 'person' ? 'hidden' : ''}><span>ใครใช้ (แผนกและตำแหน่ง)</span>
        <div data-users>${(p.id ? W.usersOf(p) : []).map(userCard).join('')}</div>
        <button type="button" class="link link-plain" data-add-user>+ เพิ่มแผนก</button>
        <p class="hint">ใช้หลายแผนกได้ แต่ละแผนกใส่ได้หลายตำแหน่ง พิมพ์ตำแหน่งแล้วกด Enter หรือคั่นด้วย ,</p></div>
      <div class="field"><span data-l="steps">${label(kind, 'steps')}</span>
        <ol class="step-edit" data-steps>${(W.stepsOf(p).length ? W.stepsOf(p) : [{}]).map(stepRow).join('')}</ol>
        <button type="button" class="link link-plain" data-add-step>+ เพิ่มขั้นตอน</button>
        <p class="hint">ข้อไหนกดแล้วไปอีกโปรแกรม กด "+ ไปโปรแกรมอื่น" ใต้ข้อนั้น</p></div>
      <label class="field"><span>ปัญหาที่เคยเจอและวิธีแก้</span><textarea name="issues" rows="3">${esc(p.issues)}</textarea></label>
      <div class="field"><span>ที่มาข้อมูล (รับข้อมูลจาก)</span>
        <div data-links="in">${ins.map((l) => linkCard('in', l)).join('')}</div>
        <button type="button" class="link link-plain" data-add-link="in">+ เพิ่มที่มาข้อมูล</button></div>
      <div class="field"><span>ส่งข้อมูลไปที่</span>
        <div data-links="out">${outs.map((l) => linkCard('out', l)).join('')}</div>
        <button type="button" class="link link-plain" data-add-link="out">+ เพิ่มปลายทาง</button></div>
      <p class="hint">พิมพ์ชื่อที่ยังไม่มีในแอปได้เลย แอปจะสร้างการ์ดเปล่าให้ไปเติมทีหลัง</p>
      <datalist id="prog-names">${others.map((o) => `<option value="${esc(o.name)}">`).join('')}</datalist>
      <datalist id="dept-names">${[...new Map([...W.departments(), ...W.programs().filter((o) => W.kindOf(o) === 'person')].filter((o) => o.id !== p.id).map((o) => [o.id, o])).values()].map((o) => `<option value="${esc(o.name)}">`).join('')}</datalist>
      <datalist id="role-names">${W.allRoles().map((r) => `<option value="${esc(r)}">`).join('')}</datalist>
      <datalist id="when-list">${W.WHEN.map((w) => `<option value="${esc(w)}">`).join('')}</datalist>
      <label class="check-line"><input type="checkbox" name="mine" ${p.mine ? 'checked' : ''}><span>ฉันทำ / ดูแลเอง</span></label>
      <div class="sheet-actions">
        ${isNew ? '' : `<button type="button" class="btn btn-danger-ghost" data-delete>${icon('trash', 18)} ลบ</button>`}
        <button class="btn btn-primary grow">บันทึก</button></div>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      const f = form.elements;
      let lastKind = kind;
      f.kind.onchange = () => {
        const k = f.kind.value;
        // ไอคอนยังเป็นของชนิดเดิมอยู่ เปลี่ยนตามชนิดใหม่
        if (!f.icon.value.trim() || f.icon.value.trim() === W.KINDS[lastKind].icon) f.icon.value = W.KINDS[k].icon;
        for (const el of form.querySelectorAll('[data-l]')) el.textContent = label(k, el.dataset.l);
        form.querySelector('[data-users-field]').hidden = k === 'person';
        lastKind = k;
      };
      // ชื่อที่ยังไม่มี: โชว์ตัวเลือกชนิด และเดาชนิดจากชื่อ (จนกว่าจะเลือกเอง)
      const refresh = (card) => {
        const name = card.querySelector('[data-name], [data-go]').value.trim();
        const found = W.findProgram(name, p.id);
        const self = name && name.toLowerCase() === f.name.value.trim().toLowerCase();
        const kindSel = card.querySelector('[data-kind]');
        if (!found && name && !self && !kindSel.dataset.touched) kindSel.value = W.guessKind(name);
        card.querySelector('.link-new').hidden = !name || !!found || self;
        card.querySelector('[data-ic]').textContent = found ? W.nodeIcon(found) : name ? W.KINDS[kindSel.value].icon : '→';
      };
      // แผนกที่ยังไม่มี: บอกว่าจะสร้างการ์ดแผนกให้
      const refreshUser = (card) => {
        const name = card.querySelector('[data-dept]').value.trim();
        const found = W.findProgram(name, p.id);
        const self = name && name.toLowerCase() === f.name.value.trim().toLowerCase();
        card.querySelector('.link-new').hidden = !name || !!found || self;
        card.querySelector('[data-ic]').textContent = found ? W.nodeIcon(found) : W.KINDS.person.icon;
      };
      // ตำแหน่งที่พิมพ์ค้างไว้กลายเป็นป้าย (คั่นหลายตำแหน่งด้วย , ได้)
      const addRoles = (input) => {
        const have = new Set([...input.parentElement.querySelectorAll('[data-role]')].map((c) => c.dataset.role.toLowerCase()));
        for (const r of input.value.split(/[,،]/).map((x) => x.trim()).filter(Boolean)) {
          if (have.has(r.toLowerCase())) continue;
          have.add(r.toLowerCase());
          input.insertAdjacentHTML('beforebegin', roleChip(r, true));
        }
        input.value = '';
      };
      form.addEventListener('keydown', (e) => {
        if (e.target.matches('[data-role-input]') && (e.key === 'Enter' || e.key === ',')) {
          e.preventDefault();
          addRoles(e.target);
        }
      });
      form.addEventListener('focusout', (e) => e.target.matches('[data-role-input]') && addRoles(e.target));
      const stepsBox = form.querySelector('[data-steps]');
      const number = () => stepsBox.querySelectorAll('.step-no').forEach((el, i) => (el.textContent = `${i + 1}.`));
      // ช่องขั้นตอนสูงตามข้อความ
      const grow = (ta) => {
        ta.style.height = 'auto';
        ta.style.height = `${ta.scrollHeight + 2}px`;
      };
      number();
      stepsBox.querySelectorAll('[data-text]').forEach(grow);
      form.addEventListener('input', (e) => {
        if (e.target.matches('[data-text]')) return grow(e.target);
        if (e.target.matches('[data-dept]')) return refreshUser(e.target.closest('[data-user]'));
        // เลือกจากรายการที่แนะนำ หรือพิมพ์ , ให้เป็นป้ายเลย
        if (e.target.matches('[data-role-input]')) return (e.inputType === 'insertReplacementText' || !e.inputType || /[,،]/.test(e.target.value)) && addRoles(e.target);
        const card = e.target.closest('[data-link], .step-go-edit');
        if (card && e.target.matches('[data-name], [data-go]')) refresh(card);
      });
      form.addEventListener('change', (e) => {
        const card = e.target.closest('[data-link], .step-go-edit');
        if (card && e.target.matches('[data-kind]')) {
          e.target.dataset.touched = '1';
          refresh(card);
        }
      });
      form.addEventListener('click', (e) => {
        const add = e.target.closest('[data-add-link]')?.dataset.addLink;
        if (add) {
          const box = form.querySelector(`[data-links="${add}"]`);
          box.insertAdjacentHTML('beforeend', linkCard(add));
          box.lastElementChild.querySelector('[data-name]').focus();
        } else if (e.target.closest('[data-del-link]')) e.target.closest('[data-link]').remove();
        else if (e.target.closest('[data-add-user]')) {
          const box = form.querySelector('[data-users]');
          box.insertAdjacentHTML('beforeend', userCard());
          box.lastElementChild.querySelector('[data-dept]').focus();
        } else if (e.target.closest('[data-del-user]')) e.target.closest('[data-user]').remove();
        else if (e.target.closest('[data-del-role]')) e.target.closest('[data-role]').remove();
        else if (e.target.closest('[data-add-step]')) {
          stepsBox.insertAdjacentHTML('beforeend', stepRow());
          number();
          stepsBox.lastElementChild.querySelector('[data-text]').focus();
        } else if (e.target.closest('[data-step] button')) {
          const row = e.target.closest('[data-step]');
          const b = e.target.closest('button');
          if (b.matches('[data-add-go]')) {
            row.querySelector('.step-go-edit').hidden = false;
            b.hidden = true;
            row.querySelector('[data-go]').focus();
          } else if (b.matches('[data-del-go]')) {
            row.querySelector('[data-go]').value = '';
            refresh(row.querySelector('.step-go-edit'));
            row.querySelector('.step-go-edit').hidden = true;
            row.querySelector('[data-add-go]').hidden = false;
          } else if (b.matches('[data-up]') && row.previousElementSibling) row.previousElementSibling.before(row);
          else if (b.matches('[data-down]') && row.nextElementSibling) row.nextElementSibling.after(row);
          else if (b.matches('[data-del-step]')) row.remove();
          number();
        }
        else if (e.target.closest('[data-more]')) {
          const card = e.target.closest('[data-link]');
          card.querySelector('.link-more').hidden = false;
          e.target.closest('[data-more]').remove();
          card.querySelector('[data-part]').focus();
        }
      });
      form.onsubmit = (e) => {
        e.preventDefault();
        const name = f.name.value.trim();
        if (!name) return f.name.focus();
        const twin = W.findProgram(name, p.id);
        if (twin) return toast(`มีการ์ดชื่อ "${twin.name}" แล้ว`);
        const rows = (dir) =>
          [...form.querySelectorAll(`[data-link="${dir}"]`)]
            .map((c) => ({
              name: c.querySelector('[data-name]').value.trim(),
              kind: c.querySelector('[data-kind]').value,
              label: c.querySelector('[data-label]').value,
              part: c.querySelector('[data-part]').value,
              how: c.querySelector('[data-how]').value,
              when: c.querySelector('[data-when]').value,
            }))
            .filter((r) => r.name);
        const steps = [...stepsBox.querySelectorAll('[data-step]')].map((r) => ({
          text: r.querySelector('[data-text]').value,
          name: r.querySelector('[data-go]').value.trim(),
          kind: r.querySelector('[data-kind]').value,
        }));
        for (const input of form.querySelectorAll('[data-role-input]')) addRoles(input);
        const users =
          f.kind.value === 'person'
            ? null
            : [...form.querySelectorAll('[data-user]')]
                .map((c) => ({ name: c.querySelector('[data-dept]').value.trim(), roles: [...c.querySelectorAll('[data-role]')].map((x) => x.dataset.role), use: c.querySelector('[data-use]').value }))
                .filter((r) => r.name);
        const next = { ...((p.id && store.get('programs', p.id)) || p), name, kind: f.kind.value, icon: f.icon.value.trim() || W.KINDS[f.kind.value].icon, mine: f.mine.checked, createdAt: p.createdAt || Date.now() };
        delete next.stub;
        for (const k of ['does', 'where', 'issues']) next[k] = f[k].value.trim();
        const { created } = W.saveProgram(next, { ins: rows('in'), outs: rows('out'), steps, users });
        close();
        toast(created ? `บันทึกแล้ว · สร้างการ์ดใหม่ ${created} ใบ` : 'บันทึกแล้ว');
      };
      sheet.querySelector('[data-delete]')?.addEventListener('click', async () => {
        if (!(await confirmBox(`ลบ "${p.name}"? การเชื่อมต่อที่เกี่ยวข้องจะหายไปด้วย`, { ok: 'ลบ', danger: true }))) return;
        W.deleteProgram(p.id);
        close();
      });
    },
  });
}
