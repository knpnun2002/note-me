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

const kindOptions = (sel) => Object.entries(W.KINDS).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${v.icon} ${v.name}</option>`).join('');

// ---------- แท็บ ----------

function rowSub(p) {
  if (p.does) return p.does;
  const ins = W.incoming(p.id).length;
  const outs = W.outgoing(p).length;
  return [ins && `รับจาก ${ins}`, outs && `ส่งไป ${outs}`].filter(Boolean).join(' · ') || 'ยังไม่ได้เขียนรายละเอียด';
}

const badges = (p) => `${p.mine ? ' <span class="badge">ทำเอง</span>' : ''}${p.stub ? ' <span class="badge warn">ยังไม่ได้กรอก</span>' : ''}`;

export function programsTab() {
  const list = W.programs();
  const row = (p) => `<button class="row" data-act="program" data-id="${p.id}"><span class="emoji-tile">${esc(W.nodeIcon(p))}</span>
    <span class="row-text"><span class="row-title">${esc(p.name)}${badges(p)}</span><span class="row-sub">${esc(rowSub(p))}</span></span>${icon('right', 18)}</button>`;
  const kinds = Object.keys(W.KINDS).filter((k) => list.some((p) => W.kindOf(p) === k));
  const sections =
    kinds.length > 1
      ? kinds.map((k) => `<h3 class="section-label">${W.KINDS[k].icon} ${W.KINDS[k].name}</h3><div class="list card">${list.filter((p) => W.kindOf(p) === k).map(row).join('')}</div>`).join('')
      : `<h3 class="section-label">โปรแกรมทั้งหมด</h3><div class="list card">${list.map(row).join('') || emptyState('ยังไม่มีโปรแกรม กด + เพื่อเพิ่มตัวแรก')}</div>`;
  const map = programMap(list);
  return `
    ${map ? `<h3 class="section-label">แผนผังการเชื่อมต่อ</h3><div class="card map-card">${map}</div><p class="hint center">ลูกศรชี้จากที่มาข้อมูลไปตัวที่รับต่อ แตะกล่องเพื่อดูรายละเอียด</p>` : ''}
    ${sections}
    ${privacyHint}`;
}

// ---------- แผนผัง ----------

const BOX = { w: 148, h: 46, gx: 18, gy: 58 };

function programMap(list) {
  const linked = new Set(list.flatMap((p) => (p.links || []).filter((l) => l.to !== p.id && store.get('programs', l.to)).flatMap((l) => [p.id, l.to])));
  const nodes = list.filter((p) => linked.has(p.id));
  if (!nodes.length) return '';
  const layers = W.mapLayers(nodes);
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
  // หลายเส้นระหว่างคู่เดียวกัน วาดเส้นเดียว ชื่อข้อมูลต่อกัน
  const pairs = new Map();
  for (const p of nodes) {
    for (const l of p.links || []) {
      if (l.to === p.id || !pos.has(l.to)) continue;
      const k = `${p.id}>${l.to}`;
      if (!pairs.has(k)) pairs.set(k, { from: p.id, to: l.to, labels: [] });
      if (l.label) pairs.get(k).labels.push(l.label);
    }
  }
  let lines = '';
  let labels = '';
  for (const e of pairs.values()) {
    const a = pos.get(e.from);
    const b = pos.get(e.to);
    let d;
    let mx;
    let my;
    const ax = a.x + BOX.w / 2;
    const bx = b.x + BOX.w / 2;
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
    lines += `<path d="${d}" class="map-line" marker-end="url(#arrow)"/>`;
    if (e.labels.length) labels += `<text x="${mx}" y="${my + 4}" text-anchor="middle" class="map-label">${esc(cut(e.labels.join(', '), 18))}</text>`;
  }
  const boxes = nodes
    .map((p) => {
      const { x, y } = pos.get(p.id);
      return `<g data-act="program" data-id="${p.id}" class="map-node kind-${W.kindOf(p)} ${p.mine ? 'mine' : ''} ${p.stub ? 'stub' : ''}" role="button" tabindex="0" aria-label="${esc(p.name)}">
        <rect x="${x}" y="${y}" width="${BOX.w}" height="${BOX.h}" rx="12"/>
        <text x="${x + BOX.w / 2}" y="${y + BOX.h / 2 + 5}" text-anchor="middle">${esc(`${W.nodeIcon(p)} ${cut(p.name, 14)}`)}</text></g>`;
    })
    .join('');
  const kinds = Object.keys(W.KINDS).filter((k) => nodes.some((p) => W.kindOf(p) === k));
  const legend =
    kinds.length > 1 || nodes.some((p) => p.stub)
      ? `<div class="map-legend">${kinds.map((k) => `<span class="mlg kind-${k}">${W.KINDS[k].icon} ${W.KINDS[k].name}</span>`).join('')}${nodes.some((p) => p.stub) ? '<span class="mlg stub">กรอบประ = ยังไม่ได้กรอก</span>' : ''}</div>`
      : '';
  return `<svg viewBox="0 0 ${width} ${height}" style="min-width:${Math.min(width, Math.max(300, width * 0.85))}px;max-width:${width * 1.3}px">
    <defs><marker id="arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 8 4 0 8z" class="map-head"/></marker></defs>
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
      ${factRows([[label(kind, 'does'), p.does], [label(kind, 'where'), p.where], [label(kind, 'steps'), p.steps], ['ปัญหาที่เคยเจอและวิธีแก้', p.issues]])}
      ${linkList('ที่มาข้อมูล (รับข้อมูลจาก)', ins, 'in')}${linkList('ส่งข้อมูลไปที่', outs, 'out')}
      ${ins.length || outs.length ? '<p class="hint">แตะที่มาข้อมูลเพื่อไล่ย้อนไปต้นทางต่อ</p>' : '<p class="hint">ยังไม่ได้เชื่อมกับตัวอื่น กดแก้ไขเพื่อใส่ที่มาข้อมูลและปลายทาง</p>'}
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
        <input class="emoji-input" name="icon" value="${esc(W.nodeIcon(p))}" maxlength="8" aria-label="ไอคอน">
        <input name="name" value="${esc(p.name)}" maxlength="60" aria-label="ชื่อ" autofocus></div></div>
      <label class="field"><span data-l="does">${label(kind, 'does')}</span><textarea name="does" rows="2" placeholder="อธิบายสั้นๆ แบบที่เล่าให้คนใหม่ฟัง">${esc(p.does)}</textarea></label>
      <label class="field"><span data-l="where">${label(kind, 'where')}</span><input name="where" value="${esc(p.where)}"></label>
      <label class="field"><span data-l="steps">${label(kind, 'steps')}</span><textarea name="steps" rows="4">${esc(p.steps)}</textarea></label>
      <label class="field"><span>ปัญหาที่เคยเจอและวิธีแก้</span><textarea name="issues" rows="3">${esc(p.issues)}</textarea></label>
      <div class="field"><span>ที่มาข้อมูล (รับข้อมูลจาก)</span>
        <div data-links="in">${ins.map((l) => linkCard('in', l)).join('')}</div>
        <button type="button" class="link link-plain" data-add-link="in">+ เพิ่มที่มาข้อมูล</button></div>
      <div class="field"><span>ส่งข้อมูลไปที่</span>
        <div data-links="out">${outs.map((l) => linkCard('out', l)).join('')}</div>
        <button type="button" class="link link-plain" data-add-link="out">+ เพิ่มปลายทาง</button></div>
      <p class="hint">พิมพ์ชื่อที่ยังไม่มีในแอปได้เลย แอปจะสร้างการ์ดเปล่าให้ไปเติมทีหลัง</p>
      <datalist id="prog-names">${others.map((o) => `<option value="${esc(o.name)}">`).join('')}</datalist>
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
        lastKind = k;
      };
      // ชื่อที่ยังไม่มี: โชว์ตัวเลือกชนิด และเดาชนิดจากชื่อ (จนกว่าจะเลือกเอง)
      const refresh = (card) => {
        const name = card.querySelector('[data-name]').value.trim();
        const found = W.findProgram(name, p.id);
        const self = name && name.toLowerCase() === f.name.value.trim().toLowerCase();
        const kindSel = card.querySelector('[data-kind]');
        if (!found && name && !self && !kindSel.dataset.touched) kindSel.value = W.guessKind(name);
        card.querySelector('.link-new').hidden = !name || !!found || self;
        card.querySelector('[data-ic]').textContent = found ? W.nodeIcon(found) : W.KINDS[kindSel.value].icon;
      };
      form.addEventListener('input', (e) => {
        const card = e.target.closest('[data-link]');
        if (card && e.target.matches('[data-name]')) refresh(card);
      });
      form.addEventListener('change', (e) => {
        const card = e.target.closest('[data-link]');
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
        const next = { ...((p.id && store.get('programs', p.id)) || p), name, kind: f.kind.value, icon: f.icon.value.trim() || W.KINDS[f.kind.value].icon, mine: f.mine.checked, createdAt: p.createdAt || Date.now() };
        delete next.stub;
        for (const k of ['does', 'where', 'steps', 'issues']) next[k] = f[k].value.trim();
        const { created } = W.saveProgram(next, rows('in'), rows('out'));
        close();
        toast(created ? `บันทึกแล้ว · สร้างการ์ดใหม่ ${created} ใบ` : 'บันทึกแล้ว');
      };
      sheet.querySelector('[data-delete]')?.addEventListener('click', async () => {
        if (!(await confirmBox(`ลบ "${p.name}"? การเชื่อมต่อที่เกี่ยวข้องจะหายไปด้วย`, { ok: 'ลบ', danger: true }))) return;
        store.batch(() => {
          for (const o of W.programs()) if (o.links?.some((l) => l.to === p.id)) store.patch('programs', o.id, { links: o.links.filter((l) => l.to !== p.id) });
          for (const h of W.routines()) if (h.programId === p.id) store.patch('habits', h.id, { programId: '' });
          store.remove('programs', p.id);
        });
        close();
      });
    },
  });
}
