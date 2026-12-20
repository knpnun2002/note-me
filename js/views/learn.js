// หน้าเรียนรู้: วันนี้ (เริ่มเรียน / ทบทวน) · คลังความรู้ · วิชา

import * as store from '../store.js';
import * as K from '../learn.js';
import * as timer from '../timer.js';
import { esc, today, addDays, fmtDate, relDay, COLORS } from '../utils.js';
import { icon, openSheet, confirmBox, toast, emptyState, progress, colorPicker } from '../ui.js';
import { canStart, finishTimer } from './focus.js';

let tab = 'today';
let filter = 'all'; // 'all' | 'check' | id ของวิชา | '' (ทั่วไป)
let query = '';

const TABS = { today: 'วันนี้', notes: 'คลังความรู้', subjects: 'วิชา' };

const tile = (s) => `<span class="emoji-tile" style="--c:${s.color}">${esc(s.icon || '📘')}</span>`;
const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : '');

async function copyText(text, done = 'คัดลอกแล้ว') {
  try {
    await navigator.clipboard.writeText(text);
    toast(done);
  } catch {
    openSheet({
      title: 'คัดลอกข้อความนี้',
      body: `<div class="form"><label class="field"><textarea class="paste-box" rows="12" readonly>${esc(text)}</textarea></label></div>`,
      onMount: (sheet) => sheet.querySelector('textarea').select(),
    });
  }
}

export function render(root) {
  root.innerHTML = `
    <header class="page-head"><h1>เรียนรู้</h1>
      <button class="btn btn-sm" data-act="paste">${icon('paste', 16)} วางสรุป</button></header>
    <nav class="tabs" role="tablist">
      ${Object.entries(TABS).map(([k, v]) => `<button role="tab" class="${k === tab ? 'sel' : ''}" aria-selected="${k === tab}" data-tab="${k}">${v}</button>`).join('')}
    </nav>
    ${{ today: todayTab, notes: notesTab, subjects: subjectsTab }[tab]()}
    <div class="fab-space"></div>
    <button class="fab" data-act="add" aria-label="เพิ่ม">${icon('plus', 26)}</button>`;

  const search = root.querySelector('[data-search]');
  if (search)
    search.oninput = () => {
      query = search.value;
      root.querySelector('[data-notes]').innerHTML = noteList();
    };

  root.onclick = (e) => {
    const t = e.target.closest('[data-tab]');
    if (t) {
      tab = t.dataset.tab;
      return render(root);
    }
    const el = e.target.closest('[data-act]');
    if (!el) return;
    if (learnAction(el.dataset.act, el.dataset.id)) return;
    switch (el.dataset.act) {
      case 'add':
        return tab === 'subjects' ? editSubject() : addMenu();
      case 'note':
        return openNote(el.dataset.id);
      case 'filter':
        filter = el.dataset.id;
        return render(root);
      case 'subject':
        return editSubject(store.get('subjects', el.dataset.id));
      case 'prompt':
        return copyText(K.promptFor(store.get('subjects', el.dataset.id)), 'คัดลอกคำสั่งแล้ว วางใน Claude Project หรือ Gemini Gem ได้เลย');
    }
  };
}

// ปุ่มที่หน้าหลักใช้ร่วมด้วย คืน true ถ้าจัดการแล้ว
export function learnAction(act, id) {
  if (act === 'paste') openPaste();
  else if (act === 'review') openReview();
  else if (act === 'study') startStudy(store.get('subjects', id));
  else if (act === 'study-pick') pickSubject();
  else return false;
  return true;
}

function pickSubject() {
  if (timer.current()?.kind === 'study') return finishTimer();
  openSheet({
    title: 'เรียนวิชาไหน',
    body: `<div class="list">${K.subjects().map((s) => `<button class="row" data-id="${s.id}">${tile(s)}<span class="row-text"><span class="row-title">${esc(s.name)}</span></span>${icon('right', 18)}</button>`).join('') || emptyState('ยังไม่มีวิชา เพิ่มได้ที่หน้าเรียนรู้')}</div>`,
    onMount(sheet, close) {
      sheet.querySelector('.list').onclick = (e) => {
        const id = e.target.closest('[data-id]')?.dataset.id;
        if (!id) return;
        close();
        startStudy(store.get('subjects', id));
      };
    },
  });
}

// ---------- วันนี้ ----------

function studyRow(s) {
  const st = K.subjectStats(s.id);
  const studying = timer.current()?.kind === 'study' && timer.current().subjectId === s.id;
  const sub = st.times ? `${st.times} ครั้ง${st.minutes ? ` · ${K.fmtMinutes(st.minutes)}` : ''} · ล่าสุด ${relDay(st.last)}` : 'ยังไม่เคยเรียน';
  return `<div class="row">${tile(s)}
    <span class="row-text"><span class="row-title">${esc(s.name)}</span><span class="row-sub">${sub}</span></span>
    <button class="btn btn-sm" data-act="study" data-id="${s.id}">${studying ? 'กำลังเรียน' : 'เริ่มเรียน'}</button>
  </div>`;
}

function todayTab() {
  const t = today();
  const due = K.dueNotes();
  const week = K.sessionsBetween(addDays(t, -6), t, 'study');
  const days = new Set(week.map((s) => s.date)).size;
  const added = K.notes().filter((n) => n.date >= addDays(t, -6)).length;
  return `
    <button class="card pad review-card ${due.length ? 'has-due' : ''}" data-act="review" ${due.length ? '' : 'disabled'}>
      <span class="emoji-tile">🧠</span>
      <span class="row-text"><b>${due.length ? `ถึงเวลาทบทวน ${due.length} เรื่อง` : 'วันนี้ไม่มีเรื่องต้องทบทวน'}</b>
        <span class="muted small">${due.length ? 'แตะเพื่อเริ่ม' : 'ความรู้ใหม่จะกลับมาถามใน 1, 3, 7 และ 14 วัน'}</span></span>
      ${due.length ? icon('right') : ''}
    </button>
    <h3 class="section-label">เริ่มเรียน</h3>
    <div class="list card">${K.subjects().map(studyRow).join('') || emptyState('ยังไม่มีวิชา เพิ่มได้ที่แท็บวิชา')}</div>
    <p class="hint center">เรียนจบพิมพ์ในแชทว่า "สรุปลง Note Me" แล้วคัดลอกกลับมาวางที่นี่</p>
    <h3 class="section-label">7 วันที่ผ่านมา</h3>
    <div class="stat-line card pad">
      <div><b>${days}</b><span>วันที่เรียน</span></div>
      <div><b>${K.minutesOf(week)}</b><span>นาที</span></div>
      <div><b>${added}</b><span>ความรู้ใหม่</span></div>
    </div>`;
}

// ---------- คลังความรู้ ----------

function reviewText(n) {
  if (!n.due) return 'ทบทวนครบแล้ว';
  return n.due <= today() ? 'ถึงเวลาทบทวน' : `ทบทวน ${relDay(n.due)}`;
}

function noteList() {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const list = K.notes().filter((n) => {
    const sid = store.get('subjects', n.subjectId) ? n.subjectId : '';
    if (filter === 'check' ? n.checked !== false : filter !== 'all' && sid !== filter) return false;
    const text = `${n.title} ${n.body || ''} ${(n.cards || []).map((c) => `${c.q} ${c.a}`).join(' ')}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
  if (!list.length) return emptyState(words.length || filter !== 'all' ? 'ไม่พบความรู้ที่ค้นหา' : 'ยังไม่มีความรู้ กด "วางสรุป" หรือปุ่ม + เพื่อเริ่ม');
  return list
    .map((n) => {
      const s = K.subjectOf(n.subjectId);
      return `<button class="row" data-act="note" data-id="${n.id}">${tile(s)}
        <span class="row-text"><span class="row-title">${esc(n.title)}</span>
        <span class="row-sub">${n.checked === false ? '<span class="warn">ยังไม่ได้เช็ก</span> · ' : ''}${esc(s.name)} · ${fmtDate(n.date)} · ${reviewText(n)}</span></span>
        ${icon('right', 18)}</button>`;
    })
    .join('');
}

function notesTab() {
  const unchecked = K.notes().filter((n) => n.checked === false).length;
  const chips = [['all', 'ทั้งหมด'], ...(unchecked || filter === 'check' ? [['check', `ยังไม่ได้เช็ก ${unchecked}`]] : []), ...K.subjects().map((s) => [s.id, `${s.icon} ${s.name}`]), ['', `${K.GENERAL.icon} ทั่วไป`]];
  return `
    <label class="search-box">${icon('search', 18)}<input type="search" placeholder="ค้นหาในคลังความรู้" value="${esc(query)}" data-search aria-label="ค้นหา"></label>
    <div class="filter-chips">${chips.map(([id, l]) => `<button class="fchip ${id === filter ? 'sel' : ''}" data-act="filter" data-id="${id}">${esc(l)}</button>`).join('')}</div>
    <div class="list card" data-notes>${noteList()}</div>`;
}

// ---------- วิชา ----------

function subjectsTab() {
  return `
    <p class="hint top">คัดลอกคำสั่งของแต่ละวิชาไปวางในคำสั่งของ Claude Project หรือ Gemini Gem ครั้งเดียว จากนั้นพิมพ์ "สรุปลง Note Me" ได้ทุกครั้ง</p>
    ${K.subjects()
      .map((s) => {
        const links = [s.claude && 'Claude', s.gemini && 'Gemini'].filter(Boolean).join(' และ ');
        return `<div class="card"><button class="row" data-act="subject" data-id="${s.id}">${tile(s)}
          <span class="row-text"><span class="row-title">${esc(s.name)}</span><span class="row-sub">${links ? `มีลิงก์ ${links}` : 'ยังไม่ได้ใส่ลิงก์ห้องเรียน'} · ${K.subjectStats(s.id).notes} เรื่อง</span></span>${icon('edit', 18)}</button>
          <button class="add-row line-top" data-act="prompt" data-id="${s.id}">${icon('copy', 18)} คัดลอกคำสั่งสำเร็จรูป</button></div>`;
      })
      .join('')}`;
}

const STYLES = { general: 'ทั่วไป', language: 'ภาษา', marketing: 'การตลาด / ธุรกิจ', stock: 'การลงทุน', tax: 'กฎหมาย / ภาษี' };

function editSubject(s) {
  const isNew = !s;
  s ??= { name: '', icon: '📘', color: COLORS[K.subjects().length % COLORS.length], style: 'general', needsCheck: false, claude: '', gemini: '' };
  openSheet({
    title: isNew ? 'เพิ่มวิชา' : 'แก้ไขวิชา',
    body: `<form class="form" novalidate>
      <div class="field"><span>ไอคอนและชื่อวิชา</span><div class="name-row">
        <input class="emoji-input" name="icon" value="${esc(s.icon)}" maxlength="8" aria-label="ไอคอน">
        <input name="name" value="${esc(s.name)}" maxlength="40" placeholder="เช่น บัญชี" aria-label="ชื่อวิชา" autofocus></div></div>
      <label class="field"><span>ลิงก์ห้องเรียนใน Claude (ถ้ามี)</span><input name="claude" type="url" inputmode="url" value="${esc(s.claude)}" placeholder="https://claude.ai/project/…"></label>
      <label class="field"><span>ลิงก์ห้องเรียนใน Gemini (ถ้ามี)</span><input name="gemini" type="url" inputmode="url" value="${esc(s.gemini)}" placeholder="https://gemini.google.com/gem/…"></label>
      <label class="field"><span>รูปแบบสรุป</span><select name="style">${Object.entries(STYLES).map(([k, v]) => `<option value="${k}" ${k === (s.style || 'general') ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <label class="check-line"><input type="checkbox" name="needsCheck" ${s.needsCheck ? 'checked' : ''}><span>ข้อมูลเปลี่ยนได้ ให้ติดป้าย "ยังไม่ได้เช็ก" จนกว่าจะยืนยันเอง</span></label>
      <div class="field"><span>สี</span>${colorPicker(COLORS, s.color)}</div>
      <div class="sheet-actions">
        ${isNew ? '' : `<button type="button" class="btn btn-danger-ghost" data-delete>${icon('trash', 18)} ลบ</button>`}
        <button class="btn btn-primary grow">บันทึก</button></div>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      form.onsubmit = (e) => {
        e.preventDefault();
        const f = form.elements;
        const name = f.name.value.trim();
        if (!name) return f.name.focus();
        for (const k of ['claude', 'gemini']) if (f[k].value.trim() && !safeUrl(f[k].value.trim())) return toast('ลิงก์ต้องขึ้นต้นด้วย https://');
        store.put('subjects', {
          ...s,
          name,
          icon: f.icon.value.trim() || '📘',
          claude: f.claude.value.trim(),
          gemini: f.gemini.value.trim(),
          style: f.style.value,
          needsCheck: f.needsCheck.checked,
          color: f.color.value || s.color,
          order: s.order ?? K.subjects().length,
        });
        close();
        toast('บันทึกแล้ว');
      };
      sheet.querySelector('[data-delete]')?.addEventListener('click', async () => {
        if (!(await confirmBox(`ลบวิชา "${s.name}"? ความรู้ในวิชานี้ยังอยู่ และย้ายไปหมวดทั่วไป`, { ok: 'ลบ', danger: true }))) return;
        if (filter === s.id) filter = 'all';
        store.batch(() => {
          for (const n of K.notes()) if (n.subjectId === s.id) store.patch('knowledge', n.id, { subjectId: '' });
          store.remove('subjects', s.id);
        });
        close();
      });
    },
  });
}

// ---------- เริ่มเรียน ----------

function startStudy(s) {
  if (!s) return;
  const cur = timer.current();
  if (cur?.kind === 'study' && cur.subjectId === s.id) return finishTimer();
  if (!canStart()) return;
  const link = (own, home, label) =>
    `<a class="btn btn-primary" href="${esc(own || home)}" target="_blank" rel="noopener" data-go>${icon('link', 18)} เปิด ${label}${own ? '' : ' (หน้าแรก)'}</a>`;
  openSheet({
    title: `เริ่มเรียน: ${s.name}`,
    body: `<div class="form">
      <p class="small">แอปเริ่มจับเวลาทันทีที่กด เรียนจบแล้วพิมพ์ "สรุปลง Note Me" คัดลอก แล้วกลับมากด "จบ" ที่แถบเวลา</p>
      ${link(safeUrl(s.claude), 'https://claude.ai/', 'Claude')}
      ${link(safeUrl(s.gemini), 'https://gemini.google.com/app', 'Gemini')}
      <button class="btn" data-go>${icon('timer', 18)} จับเวลาอย่างเดียว</button>
      <button class="btn" data-ticked>${icon('check', 18)} เรียนแล้ววันนี้ ไม่จับเวลา</button>
      <button class="link" data-copy>คัดลอกคำสั่งสำเร็จรูปของวิชานี้</button>
    </div>`,
    onMount(sheet, close) {
      sheet.addEventListener('click', (e) => {
        if (e.target.closest('[data-go]')) {
          timer.start({ kind: 'study', subjectId: s.id, title: s.name });
          close();
        } else if (e.target.closest('[data-ticked]')) {
          let ticked;
          store.batch(() => {
            K.addSession({ kind: 'study', subjectId: s.id, title: s.name });
            ticked = K.autoTick('study');
          });
          close();
          toast(ticked.length ? `ติ๊ก "${ticked.join(', ')}" ให้แล้ว` : 'บันทึกการเรียนแล้ว');
        } else if (e.target.closest('[data-copy]')) copyText(K.promptFor(s), 'คัดลอกคำสั่งแล้ว');
      });
    },
  });
}

// ---------- วางสรุป ----------

function addMenu() {
  openSheet({
    title: 'เพิ่มความรู้',
    body: `<div class="menu-list">
      <button data-m="paste">${icon('paste')} วางสรุปจาก Claude / Gemini</button>
      <button data-m="self">${icon('edit')} จดเอง</button></div>`,
    onMount(sheet, close) {
      sheet.querySelector('.menu-list').onclick = (e) => {
        const m = e.target.closest('[data-m]')?.dataset.m;
        if (!m) return;
        close();
        if (m === 'paste') openPaste();
        else editNote();
      };
    },
  });
}

// opts: { subjectId, minutes, onSaved }
export function openPaste(opts = {}) {
  const cur = timer.current();
  // กดวางสรุประหว่างจับเวลาเรียนอยู่: ใช้วิชาและเวลาของตัวจับเวลานั้น
  if (!opts.onSaved && cur?.kind === 'study') opts = { subjectId: cur.subjectId, minutes: timer.elapsedMinutes(cur), onSaved: () => timer.stop() };
  openSheet({
    title: 'วางสรุป',
    body: `<form class="form" novalidate>
      <button type="button" class="btn" data-clip>${icon('paste', 18)} วางจากที่คัดลอกไว้</button>
      <label class="field"><span>หรือวางในช่องนี้เอง</span><textarea class="paste-box" name="text" rows="9" placeholder="[NOTE ME]&#10;หัวข้อ: …"></textarea></label>
      <div class="field"><span>มาจากไหน</span><div class="seg">
        <label><input type="radio" name="source" value="claude" checked><span>Claude</span></label>
        <label><input type="radio" name="source" value="gemini"><span>Gemini</span></label>
        <label><input type="radio" name="source" value="self"><span>อื่นๆ</span></label></div></div>
      <button class="btn btn-primary">ตรวจก่อนบันทึก</button>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      const last = store.settings().lastAi;
      if (K.SOURCES[last]) form.elements.source.value = last;
      form.onsubmit = (e) => {
        e.preventDefault();
        const list = K.parseNotes(form.elements.text.value, opts.subjectId || '');
        if (!list.length) return toast('ยังไม่มีข้อความ');
        const source = form.elements.source.value;
        if (source !== last) store.setSettings({ lastAi: source }, { silent: true });
        close();
        reviewPaste(list.map((n) => ({ ...n, source })), opts);
      };
      sheet.querySelector('[data-clip]').onclick = async () => {
        try {
          const text = await navigator.clipboard.readText();
          if (!text.trim()) return toast('ยังไม่ได้คัดลอกอะไรไว้');
          form.elements.text.value = text;
        } catch {
          toast('วางให้ไม่ได้ แตะค้างในช่องแล้วเลือกวาง');
          form.elements.text.focus();
        }
      };
    },
  });
}

const subjectSelect = (selected) =>
  `<select data-subject>${[...K.subjects(), K.GENERAL].map((s) => `<option value="${s.id}" ${s.id === (selected || '') ? 'selected' : ''}>${esc(`${s.icon} ${s.name}`)}</option>`).join('')}</select>`;

const cardFields = (c = { q: '', a: '' }) => `<div class="qa-card" data-card>
  <input data-q value="${esc(c.q)}" placeholder="คำถาม" aria-label="คำถาม">
  <textarea data-ans rows="2" placeholder="คำตอบ" aria-label="คำตอบ">${esc(c.a)}</textarea>
  <button type="button" class="icon-btn sm" data-del-card aria-label="ลบคำถาม">${icon('x', 16)}</button></div>`;

const noteFields = (n) => `
  <label class="field"><span>หัวข้อ</span><input data-title value="${esc(n.title)}" maxlength="120"></label>
  <label class="field"><span>วิชา</span>${subjectSelect(n.subjectId)}</label>
  <label class="field"><span>เนื้อหา</span><textarea class="paste-box" data-body rows="6">${esc(n.body || '')}</textarea></label>
  <div class="field" data-cards-field><span>คำถามทบทวน</span><div data-cards>${(n.cards || []).map(cardFields).join('')}</div>
    <button type="button" class="link link-plain" data-add-card>+ เพิ่มคำถาม</button></div>`;

function bindCards(root) {
  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-add-card]')) e.target.closest('[data-cards-field]').querySelector('[data-cards]').insertAdjacentHTML('beforeend', cardFields());
    else if (e.target.closest('[data-del-card]')) e.target.closest('[data-card]').remove();
  });
}

const readNote = (box) => ({
  title: box.querySelector('[data-title]').value.trim(),
  subjectId: box.querySelector('[data-subject]').value,
  body: box.querySelector('[data-body]').value.trim(),
  cards: [...box.querySelectorAll('[data-card]')]
    .map((c) => ({ q: c.querySelector('[data-q]').value.trim(), a: c.querySelector('[data-ans]').value.trim() }))
    .filter((c) => c.q || c.a),
});
// คำถามที่กรอกไม่ครบคู่ ไม่ทิ้งเงียบๆ ให้แก้ก่อน
const halfCard = (n) => n.cards.some((c) => !c.q || !c.a);

function reviewPaste(list, opts) {
  openSheet({
    title: `ตรวจก่อนบันทึก${list.length > 1 ? ` (${list.length} เรื่อง)` : ''}`,
    body: `<form class="form" novalidate>
      ${list
        .map(
          (n, i) => `<div class="paste-item form" data-item="${i}">
            ${n.structured ? '' : '<p class="hint warn">อ่านหัวข้อไม่ออก จึงเก็บข้อความไว้ทั้งก้อน แก้ได้ก่อนบันทึก</p>'}
            ${K.sameNote(n) ? '<p class="hint warn">เรื่องนี้มีในคลังอยู่แล้ว บันทึกอีกจะซ้ำ</p>' : ''}
            ${noteFields(n)}
            ${list.length > 1 ? `<button type="button" class="btn btn-sm btn-danger-ghost" data-drop>${icon('trash', 16)} ไม่เอาเรื่องนี้</button>` : ''}
          </div>`
        )
        .join('')}
      <label class="check-line"><input type="checkbox" name="tick" checked><span>นับเป็นการเรียนของวันนี้${opts.minutes ? ` (${K.fmtMinutes(opts.minutes)})` : ''} และติ๊กกิจวัตรให้</span></label>
      <div class="sheet-actions"><button class="btn btn-primary grow">บันทึก</button></div>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      bindCards(form);
      form.addEventListener('click', (e) => e.target.closest('[data-drop]') && e.target.closest('[data-item]').remove());
      form.onsubmit = (e) => {
        e.preventDefault();
        const boxes = [...form.querySelectorAll('[data-item]')];
        if (!boxes.length) return close();
        const ready = boxes.map((b) => ({ source: list[b.dataset.item].source, ...readNote(b) }));
        const bad = ready.findIndex((n) => !n.title || halfCard(n));
        if (bad >= 0) {
          boxes[bad].scrollIntoView({ block: 'start' });
          return toast(ready[bad].title ? 'มีคำถามที่ยังไม่ครบคู่ เติมหรือลบออกก่อน' : 'ใส่หัวข้อก่อน');
        }
        const counted = form.elements.tick.checked;
        if (counted) opts.onSaved?.();
        let ticked = [];
        store.batch(() => {
          const now = Date.now();
          ready.forEach((n, i) => K.addNote({ ...n, createdAt: now - i }));
          if (counted) {
            // หนึ่งครั้งที่วาง = เรียนหนึ่งครั้ง
            const subjectId = opts.subjectId || ready[0].subjectId;
            K.addSession({ kind: 'study', subjectId, title: K.subjectOf(subjectId).name, minutes: opts.minutes || 0 });
            ticked = K.autoTick('study');
          }
        });
        close();
        toast(`เก็บ ${ready.length} เรื่องแล้ว${ticked.length ? ` · ติ๊ก "${ticked.join(', ')}" ให้แล้ว` : ''}`);
      };
    },
  });
}

// ---------- ดู / แก้โน้ต ----------

function openNote(id) {
  openSheet({
    title: 'ความรู้',
    body: '<div data-note-view></div>',
    onMount(sheet, close) {
      const box = sheet.querySelector('[data-note-view]');
      const draw = () => {
        const n = store.get('knowledge', id);
        if (!n) return close();
        const s = K.subjectOf(n.subjectId);
        box.innerHTML = `<div class="form">
          <div><h3 class="note-title">${esc(n.title)}</h3>
            <p class="hint">${esc(`${s.icon} ${s.name}`)} · ${K.SOURCES[n.source] || 'จดเอง'} · ${fmtDate(n.date)} · ${reviewText(n)}</p></div>
          ${n.checked === false ? `<div class="notice">${icon('flag')}<span>ยังไม่ได้เช็กกับแหล่งจริง AI อาจตอบผิดหรือข้อมูลเก่า</span><button class="btn btn-sm" data-a="check">เช็กแล้ว</button></div>` : ''}
          ${n.body ? `<div class="note-body">${esc(n.body)}</div>` : ''}
          ${(n.cards || []).map((c) => `<details class="qa-view"><summary>${esc(c.q)}</summary><p>${esc(c.a)}</p></details>`).join('')}
          <div class="sheet-actions">
            <button class="btn btn-danger-ghost" data-a="delete">${icon('trash', 18)} ลบ</button>
            ${n.due ? '' : '<button class="btn" data-a="again">ทบทวนใหม่</button>'}
            <button class="btn btn-primary grow" data-a="edit">${icon('edit', 18)} แก้ไข</button></div></div>`;
      };
      draw();
      box.onclick = async (e) => {
        const a = e.target.closest('[data-a]')?.dataset.a;
        const n = store.get('knowledge', id);
        if (!a || !n) return;
        if (a === 'check') {
          store.patch('knowledge', id, { checked: true, checkedAt: today() });
          draw();
        } else if (a === 'again') {
          store.patch('knowledge', id, { step: 0, due: today() });
          draw();
        } else if (a === 'edit') {
          close();
          editNote(n);
        } else if (a === 'delete' && (await confirmBox(`ลบ "${n.title}"?`, { ok: 'ลบ', danger: true }))) {
          store.remove('knowledge', id);
          close();
          toast('ลบแล้ว');
        }
      };
    },
  });
}

function editNote(n) {
  const isNew = !n;
  n ??= { title: '', body: '', cards: [], subjectId: store.get('subjects', filter) ? filter : '' };
  openSheet({
    title: isNew ? 'จดความรู้' : 'แก้ไขความรู้',
    body: `<form class="form" novalidate>${noteFields(n)}<div class="sheet-actions"><button class="btn btn-primary grow">บันทึก</button></div></form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      bindCards(form);
      form.onsubmit = (e) => {
        e.preventDefault();
        const v = readNote(form);
        if (!v.title) return form.querySelector('[data-title]').focus();
        if (halfCard(v)) return toast('มีคำถามที่ยังไม่ครบคู่ เติมหรือลบออกก่อน');
        if (isNew) K.addNote({ ...v, source: 'self' });
        else store.patch('knowledge', n.id, v);
        close();
        toast('บันทึกแล้ว');
      };
    },
  });
}

// ---------- ทบทวน ----------

function openReview() {
  const due = K.dueNotes();
  if (!due.length) return;
  const queue = due.flatMap((n) => K.cardsOf(n).map((c, i, all) => ({ id: n.id, title: n.title, subjectId: n.subjectId, checked: n.checked, ...c, last: i === all.length - 1 })));
  let at = 0;
  let missed = false;
  let good = 0;
  let open = false;
  openSheet({
    title: 'ทบทวน',
    body: '<div data-review></div>',
    onMount(sheet) {
      const box = sheet.querySelector('[data-review]');
      const draw = () => {
        if (at >= queue.length) {
          const ticked = K.autoTick('review');
          box.innerHTML = `<div class="quiz-end"><span>🎉</span><b>ทบทวนครบแล้ว</b>
            <p class="muted">จำได้ ${good} จาก ${due.length} เรื่อง${good < due.length ? ' ที่เหลือจะกลับมาถามพรุ่งนี้' : ''}${ticked.length ? `<br>ติ๊ก "${esc(ticked.join(', '))}" ให้แล้ว` : ''}</p>
            <button class="btn btn-primary" data-close>เสร็จ</button></div>`;
          return;
        }
        const c = queue[at];
        const s = K.subjectOf(c.subjectId);
        box.innerHTML = `
          ${progress(at / queue.length)}
          <div class="flash"><small class="muted">${esc(`${s.icon} ${s.name}`)}${c.q !== c.title ? ` · ${esc(c.title)}` : ''}</small>
            <div class="flash-q">${esc(c.q)}</div>
            ${open ? `<div class="flash-a">${esc(c.a)}</div>${c.checked === false ? '<p class="hint warn">ข้อมูลนี้ยังไม่ได้เช็กกับแหล่งจริง</p>' : ''}` : ''}</div>
          <div class="sheet-actions">${open ? '<button class="btn grow" data-r="no">ยังจำไม่ได้</button><button class="btn btn-primary grow" data-r="yes">จำได้</button>' : '<button class="btn btn-primary grow" data-r="show">ดูคำตอบ</button>'}</div>`;
      };
      draw();
      box.onclick = (e) => {
        const r = e.target.closest('[data-r]')?.dataset.r;
        if (!r) return;
        if (r === 'show') open = true;
        else {
          if (r === 'no') missed = true;
          const c = queue[at++];
          open = false;
          if (c.last) {
            K.reviewed(c.id, !missed);
            if (!missed) good++;
            missed = false;
          }
        }
        draw();
      };
    },
  });
}
