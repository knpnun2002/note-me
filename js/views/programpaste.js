// วางสรุปโปรแกรมจาก AI: วาง → ตรวจก่อนบันทึก (การ์ดที่จะเชื่อม และหัวข้อที่มีของเดิมอยู่) → ลงการ์ด

import * as store from '../store.js';
import * as W from '../work.js';
import * as S from '../programsum.js';
import * as B from '../blocks.js';
import { esc } from '../utils.js';
import { icon, openSheet, toast } from '../ui.js';
import { pickWord } from './pickers.js';

// name: โปรแกรมที่จะให้ AI สรุป ('' = ถามก่อน)
export function copyProgramPrompt(name = '') {
  if (name && name !== W.NO_NAME) return copyFor(name);
  // ตัวที่ยังไม่ได้จดขึ้นก่อน เพราะเป็นตัวที่น่าจะเอาไปสรุปที่สุด
  const list = W.programs().filter((p) => W.kindOf(p) === 'program' && p.name !== W.NO_NAME).sort((a, b) => W.isBlankCard(b) - W.isBlankCard(a));
  pickWord({
    title: 'ให้ AI สรุปโปรแกรมไหน',
    placeholder: 'ค้นหา หรือพิมพ์ชื่อโปรแกรมใหม่',
    options: list.map((p) => ({ name: p.name, sub: W.isBlankCard(p) ? 'ยังไม่ได้กรอก' : p.does?.split('\n')[0] })),
    onPick: copyFor,
  });
}

async function copyFor(name) {
  const text = S.programPrompt(name);
  try {
    await navigator.clipboard.writeText(text);
    toast(`คัดลอกคำสั่งของ "${name}" แล้ว เปิดโฟลเดอร์โปรแกรมใน ZCode แล้ววางได้เลย`);
  } catch {
    openSheet({
      title: 'คัดลอกข้อความนี้',
      body: `<div class="form"><label class="field"><textarea class="paste-box" rows="12" readonly>${esc(text)}</textarea></label></div>`,
      onMount: (sheet) => sheet.querySelector('textarea').select(),
    });
  }
}

// id: เติมลงการ์ดนี้ ('' = หาจากชื่อในสรุป ไม่มีก็สร้างใหม่)  onSaved(id) หลังบันทึก
export function openProgramPaste({ id = '', onSaved = () => {} } = {}) {
  const card = id && store.get('programs', id);
  openSheet({
    title: 'วางสรุปจาก AI',
    body: `<form class="form" novalidate>
      ${card ? `<p class="hint top">จะเติมลงการ์ด ${esc(`${W.nodeIcon(card)} ${card.name}`)}</p>` : ''}
      <button type="button" class="btn" data-clip>${icon('paste', 18)} วางจากที่คัดลอกไว้</button>
      <label class="field"><span>หรือวางในช่องนี้เอง</span><textarea class="paste-box" name="text" rows="9" placeholder="[NOTE ME PROGRAM]&#10;ชื่อโปรแกรม: …"></textarea></label>
      <p class="hint warn" data-error hidden></p>
      <button class="btn btn-primary">ตรวจก่อนบันทึก</button>
      <button type="button" class="link" data-prompt>ยังไม่มีสรุป คัดลอกคำสั่งไปให้ AI ก่อน</button>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      const box = form.elements.text;
      const error = sheet.querySelector('[data-error]');
      const say = (t) => {
        error.textContent = t;
        error.hidden = !t;
      };
      box.oninput = () => say('');
      sheet.querySelector('[data-prompt]').onclick = () => copyProgramPrompt(card?.name);
      sheet.querySelector('[data-clip]').onclick = async () => {
        try {
          const text = await navigator.clipboard.readText();
          if (!text.trim()) return toast('ยังไม่ได้คัดลอกอะไรไว้');
          box.value = text;
          box.dispatchEvent(new Event('input', { bubbles: true }));
        } catch {
          toast('วางให้ไม่ได้ แตะค้างในช่องแล้วเลือกวาง');
          box.focus();
        }
      };
      form.onsubmit = (e) => {
        e.preventDefault();
        const text = box.value;
        if (!text.trim()) return say('ยังไม่มีข้อความ วางสรุปที่ได้จาก AI ก่อน');
        if (S.isPrompt(text)) return say('อันนี้คือคำสั่งที่เอาไปให้ AI ยังไม่ใช่คำตอบ ให้คัดลอกสรุปที่ AI ตอบกลับมา');
        const list = S.parseProgram(text);
        if (!list.length) return say('อ่านไม่ออกว่าเป็นสรุปโปรแกรม ลองคัดลอกคำตอบของ AI ทั้งกล่องอีกครั้ง');
        close();
        reviewAll(list, list.length > 1 ? '' : id, onSaved);
      };
    },
  });
}

// วางมาหลายโปรแกรม: ตรวจทีละอัน
function reviewAll([sum, ...rest], id, onSaved) {
  review(sum, id, (saved) => (rest.length ? reviewAll(rest, '', onSaved) : onSaved(saved)), rest.length);
}

const TITLES = {
  does: ['✏️', 'ใช้ทำอะไร'],
  where: ['📍', 'เปิดที่ไหน'],
  about: ['💡', 'โปรแกรมนี้คืออะไร'],
  steps: ['📋', 'วิธีใช้ทีละขั้น'],
  calc: ['🧮', 'การคำนวณ'],
  data: ['🗄️', 'ข้อมูลและตาราง'],
  asks: ['❓', 'ต้องไปถามคนใช้จริง'],
  issues: ['⚠️', 'ปัญหาที่เคยเจอและวิธีแก้'],
  extra: ['📝', 'อื่นๆ (ลงช่องจดเพิ่ม)'],
};
const PICKS = { old: 'ของเดิม', both: 'เอาทั้งสอง', new: 'ของใหม่' };

// ชื่อที่พูดถึงในสรุป รวมชื่อซ้ำเป็นอันเดียว พร้อมบอกว่าเกี่ยวกันยังไง
function mentioned(sum) {
  const list = [];
  const add = (name, kind, why) => {
    const cur = list.find((x) => S.sameName(x.name, name));
    if (!cur) return list.push({ name, kind, names: [name], why: [why] });
    cur.names.push(name);
    if (!cur.why.includes(why)) cur.why.push(why);
  };
  for (const l of sum.ins) add(l.name, l.kind, `ส่ง${l.label || 'ข้อมูล'}มาให้`);
  for (const l of sum.outs) add(l.name, l.kind, `รับ${l.label || 'ข้อมูล'}ไป`);
  for (const u of sum.users) add(u.name, 'person', u.roles.length ? `ใช้โปรแกรมนี้ (${u.roles.join(', ')})` : 'ใช้โปรแกรมนี้');
  return list;
}

function review(sum, id, onSaved, more) {
  const card = (id && store.get('programs', id)) || W.programs().find((p) => S.sameName(p.name, sum.name)) || (sum.name && W.programs().find((p) => S.isCalled(p.name, sum.name))) || null;
  const clash = card ? S.clashes(card, sum) : [];
  const cards = mentioned(sum);
  const others = W.programs().filter((p) => p.id !== card?.id);
  const named = card && card.name !== W.NO_NAME;

  const pickRow = (c, i) => {
    const same = others.find((p) => S.sameName(p.name, c.name));
    const twin = same || others.find((p) => S.isCalled(p.name, c.name)); // ชื่อใกล้กัน เลือกให้ก่อน แต่ยังเปลี่ยนเป็นสร้างใหม่ได้
    const option = (v, text, on) => `<option value="${esc(v)}" ${on ? 'selected' : ''}>${esc(text)}</option>`;
    return `<label class="field pp-link"><span><b>${esc(c.name)}</b> ${esc(c.why.join(' · '))}</span>
      <select data-card="${i}">
        ${same ? '' : option('new', `สร้างการ์ดใหม่ ${W.KINDS[c.kind].icon} ${c.name}`, !twin)}
        ${others.map((p) => option(p.id, `ใช้การ์ดเดิม ${W.nodeIcon(p)} ${p.name}`, p === twin)).join('')}
        ${option('', 'ไม่เชื่อม')}
      </select></label>`;
  };

  const stepsBody = sum.steps.map((s, i) => `${i + 1}. ${s.text}${s.to ? ` {{orange|→ ${s.to}}}` : ''}`).join('\n');
  const part = (k) => {
    const text = k === 'steps' ? stepsBody : sum[k];
    if (!text) return '';
    const picks = k === 'does' || k === 'where' ? ['old', 'new'] : ['old', 'both', 'new'];
    return `<details class="pp-part" ${clash.includes(k) || k === 'does' || k === 'about' ? 'open' : ''}>
      <summary><span>${TITLES[k][0]}</span><b>${TITLES[k][1]}</b>${clash.includes(k) ? '<span class="badge warn">มีของเดิม</span>' : ''}${icon('down', 16)}</summary>
      ${clash.includes(k) ? `<div class="seg seg-sm" role="radiogroup" aria-label="${TITLES[k][1]} ใช้อันไหน">${picks.map((p) => `<label><input type="radio" name="pick-${k}" value="${p}" ${p === 'old' ? 'checked' : ''}><span>${PICKS[p]}</span></label>`).join('')}</div>` : ''}
      ${B.viewHtml(text)}</details>`;
  };

  openSheet({
    title: 'ตรวจก่อนบันทึก',
    unsaved: true,
    body: `<form class="form" novalidate>
      ${
        named
          ? `<p class="hint top">เติมลงการ์ดที่มีอยู่แล้ว <b>${esc(`${W.nodeIcon(card)} ${card.name}`)}</b></p>
             ${sum.name && !S.isCalled(card.name, sum.name) ? `<p class="hint warn">สรุปนี้เขียนชื่อว่า "${esc(sum.name)}" เช็กก่อนว่าวางถูกการ์ด</p>` : ''}`
          : `<label class="field"><span>ชื่อโปรแกรม (สร้างการ์ดใหม่)</span><input name="name" value="${esc(sum.name)}" maxlength="60"></label>`
      }
      ${S.takesIcon(card, sum) ? `<p class="hint">ไอคอนใหม่: ${esc(sum.icon)}</p>` : ''}
      ${clash.length ? '<p class="hint">หัวข้อที่มีป้าย "มีของเดิม" จะเก็บของเดิมไว้ จนกว่าคุณจะเลือกเป็นอย่างอื่น</p>' : ''}
      ${['does', 'where', 'about', 'steps', 'calc', 'data', 'asks', 'issues', 'extra'].map(part).join('')}
      ${cards.length ? `<div class="pp-links"><h3>🔗 เชื่อมกับการ์ดไหน</h3><p class="hint">ถ้าชื่อไม่ตรงแต่เป็นตัวเดียวกัน เลือกการ์ดเดิมได้</p>${cards.map(pickRow).join('')}</div>` : ''}
      <div class="sheet-actions"><button class="btn btn-primary grow">บันทึก${more ? ` แล้วตรวจอันต่อไป (เหลือ ${more})` : ''}</button></div>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      form.onsubmit = (e) => {
        e.preventDefault();
        const name = form.elements.name?.value.trim();
        if (form.elements.name) {
          if (!name) {
            form.elements.name.focus();
            return toast('ใส่ชื่อโปรแกรมก่อน');
          }
          // เปลี่ยนชื่อไปตรงกับการ์ดที่มีอยู่: ต้องให้ดูของเดิมก่อน
          const twin = W.programs().find((p) => p.id !== card?.id && S.sameName(p.name, name));
          if (twin) {
            close();
            toast(`มีการ์ด "${twin.name}" อยู่แล้ว ตรวจอีกครั้งก่อนเติมลงไป`);
            return review({ ...sum, name }, twin.id, onSaved, more);
          }
        }
        const cardOf = new Map();
        cards.forEach((c, i) => {
          const v = form.querySelector(`[data-card="${i}"]`).value;
          c.names.forEach((n) => cardOf.set(n, v === 'new' ? { kind: c.kind } : v ? { id: v } : null));
        });
        // ข้อในวิธีใช้ที่พาไปการ์ดซึ่งไม่ได้อยู่ในรับ / ส่ง
        for (const s of sum.steps) {
          if (!s.to || cardOf.has(s.to)) continue;
          const known = cards.find((c) => S.sameName(c.name, s.to));
          const there = W.programs().find((p) => S.sameName(p.name, s.to));
          cardOf.set(s.to, known ? cardOf.get(known.name) : there ? { id: there.id } : null);
        }
        const pick = Object.fromEntries(clash.map((k) => [k, form.elements[`pick-${k}`].value]));
        const saved = S.applyProgram(card?.id || '', { ...sum, name: name || sum.name }, cardOf, pick);
        close();
        toast(`เก็บลง "${saved.name}" แล้ว`);
        onSaved(saved.id);
      };
    },
  });
}
