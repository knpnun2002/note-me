// หน้าเรียนรู้: วันนี้ (เริ่มเรียน / ทบทวน) · คลังความรู้ · วิชา

import * as store from '../store.js';
import * as K from '../learn.js';
import * as timer from '../timer.js';
import { esc, today, addDays, fmtDate, relDay, COLORS } from '../utils.js';
import { inlineHtml, plain, viewHtml } from '../blocks.js';
import { icon, openSheet, confirmBox, toast, emptyState, progress, colorPicker } from '../ui.js';
import { canStart, finishTimer } from './focus.js';
import { openNotePage, reviewText } from './notepage.js';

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

const copyPrompt = () => copyText(K.studyPrompt(), 'คัดลอกคำสั่งแล้ว วางใน Claude Project หรือ Gemini Gem ได้เลย');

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

  rowSize.disconnect();
  const row = root.querySelector('[data-subjects]');
  if (row) {
    fitSubjects(row);
    rowSize.observe(row);
  }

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
        return tab === 'subjects' ? editSubject() : openNotePage('', { subjectId: store.get('subjects', filter) ? filter : '' });
      case 'note':
        return openNotePage(el.dataset.id);
      case 'filter':
        filter = el.dataset.id;
        return render(root);
      case 'subjects':
        return pickFilter((id) => {
          filter = id;
          render(root);
        });
      case 'subject':
        return editSubject(store.get('subjects', el.dataset.id));
      case 'prompt':
        return copyPrompt();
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

function noteList() {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const list = K.notes().filter((n) => {
    if (filter === 'check' ? n.checked !== false : filter !== 'all' && K.subjectIdOf(n) !== filter) return false;
    const text = `${n.title} ${plain(n.body)} ${(n.cards || []).map((c) => plain(`${c.q}\n${c.a}`)).join(' ')}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
  if (!list.length && !words.length && !['all', 'check'].includes(filter)) return emptyState('ยังไม่มีความรู้ในวิชานี้ กด + เพื่อจดเรื่องแรก');
  if (!list.length) return emptyState(words.length || filter !== 'all' ? 'ไม่พบความรู้ที่ค้นหา' : 'ยังไม่มีความรู้ กด + เพื่อจดเรื่องแรก หรือ "วางสรุป" จาก AI');
  return list
    .map((n) => {
      const s = K.subjectOf(n.subjectId);
      const title = K.titleOf(n);
      const lines = plain(n.body).split('\n');
      if (!n.title && lines[0]?.slice(0, 80) === title) lines.shift();
      const preview = lines.join(' ').slice(0, 160) || (n.cards || []).map((c) => c.q).join(' ');
      return `<button class="note-card" data-act="note" data-id="${n.id}" style="--c:${s.color}">
        <span class="note-card-ic">${esc(n.icon || s.icon || '📘')}</span>
        <span class="note-card-text"><b>${esc(title)}</b>
          ${preview ? `<span class="note-card-body">${esc(preview)}</span>` : ''}
          <small>${n.checked === false ? '<span class="warn">ยังไม่ได้เช็ก</span> · ' : ''}${esc(s.name)} · ${fmtDate(n.date)} · ${reviewText(n)}${n.cards?.length ? ` · ${n.cards.length} คำถาม` : ''}</small></span></button>`;
    })
    .join('');
}

// แถวเลือกวิชายาวไม่เกินหนึ่งบรรทัด ที่ไม่พอดีไปรวมในปุ่ม "อีก N" (วิชาที่เลือกอยู่ต้องเห็นเสมอ)
// ปุ่มท้ายแถวอยู่ตลอด ถ้าเห็นครบทุกวิชาแล้วเขียนว่า "เลือกวิชา"
const nameOf = (s) => `${s.icon || '📘'} ${s.name}`;
const filterChip = (id, text, attrs = '') =>
  `<button class="fchip ${id === filter ? 'sel' : ''}" aria-pressed="${id === filter}" data-act="filter" data-id="${id}" ${attrs}>${esc(text)}</button>`;

function subjectRow() {
  const unchecked = K.notes().filter((n) => n.checked === false).length;
  const list = K.subjectsByPin();
  return `<div class="filter-chips fit" data-subjects>
    ${filterChip('all', 'ทั้งหมด')}
    ${unchecked || filter === 'check' ? filterChip('check', `ยังไม่ได้เช็ก ${unchecked}`) : ''}
    ${list.map((s, i) => filterChip(s.id, nameOf(s), `data-fit="${i}"`)).join('')}
    <button class="fchip rest" data-act="subjects" aria-haspopup="dialog"><span></span> ${icon('down', 14)}</button>
  </div>`;
}

function fitSubjects(row) {
  const rest = row.querySelector('.rest');
  const check = row.querySelector('[data-id="check"]');
  const chips = [...row.querySelectorAll('[data-fit]')].sort((a, b) => a.dataset.fit - b.dataset.fit);
  for (const el of row.children) el.hidden = false;
  row.classList.remove('tight');
  const gap = parseFloat(getComputedStyle(row).columnGap) || 0;
  const width = (el) => (el ? el.getBoundingClientRect().width + gap : 0);
  const label = (text) => (rest.querySelector('span').textContent = text);
  const place = (shown) => {
    for (const el of [...shown, ...chips.filter((c) => !shown.includes(c))]) {
      el.hidden = !shown.includes(el);
      rest.before(el);
    }
    label(shown.length === chips.length ? 'เลือกวิชา' : `อีก ${chips.length - shown.length}`);
  };

  const room = width(row) - width(row.firstElementChild) - width(check);
  label('เลือกวิชา');
  if (chips.reduce((n, el) => n + width(el), 0) <= room - width(rest)) return place(chips);

  label(`อีก ${chips.length}`);
  let free = room - width(rest);
  const pins = K.pinnedSubjects();
  // ใส่ทีละตัวเท่าที่พอ ตัวที่ยาวเกินข้ามไปเอาตัวสั้นมาเติม แต่ไม่ให้แซงตัวที่ปักไว้
  const fill = (list) => {
    let left = free;
    const out = [];
    for (const el of list) {
      if (width(el) <= left) {
        out.push(el);
        left -= width(el);
      } else if (pins.includes(el.dataset.id)) break;
    }
    // "อีก N" สั้นกว่า "เลือกวิชา" ที่ว่างอาจพอดีครบทุกตัว เว้นตัวท้ายไว้ให้ปุ่มยังมีของให้นับ
    return out.length > 1 && out.length === chips.length ? out.slice(0, -1) : out;
  };
  const sel = chips.find((el) => el.dataset.id === filter);
  let shown = fill(chips);
  if (sel && !shown.includes(sel)) {
    // ที่ไม่พอ: ให้วิชาที่เลือกอยู่ก่อน ปุ่ม "ยังไม่ได้เช็ก" กลับมาเมื่อกดทั้งหมด
    if (check && width(sel) > free) {
      free += width(check);
      check.hidden = true;
    }
    if (width(sel) > free) {
      row.classList.add('tight');
      shown = [sel];
    } else shown = fill([sel, ...chips.filter((el) => el !== sel)]);
  }
  place(shown);
}

// จอหมุน หน้าต่างเปลี่ยนขนาด หรือฟอนต์เพิ่งโหลดเสร็จ: จัดแถวใหม่
const refit = () => {
  const row = document.querySelector('[data-subjects]');
  if (row) fitSubjects(row);
};
const rowSize = new ResizeObserver(refit);
document.fonts?.addEventListener?.('loadingdone', refit);

// ตารางเลือกวิชา เลือกได้ว่าวิชาไหนปักไว้แถวหน้า
function pickFilter(onPick) {
  const list = K.subjectsByPin();
  const counts = K.noteCounts();
  let pinning = false;
  openSheet({
    title: 'เลือกวิชา',
    guard: false,
    body: `<div class="pick">
      ${list.length > 8 ? `<label class="search-box">${icon('search', 18)}<input type="search" placeholder="พิมพ์ชื่อวิชา" data-find autocomplete="off" aria-label="ค้นหาวิชา" autofocus></label>` : ''}
      <div class="row-between subject-head"><span class="muted small" data-hint></span><button type="button" class="btn btn-sm" data-mode></button></div>
      <div class="subject-grid" data-grid></div></div>`,
    onMount(sheet, close) {
      const find = sheet.querySelector('[data-find]');
      const grid = sheet.querySelector('[data-grid]');
      // พิมพ์ชื่อที่ยังไม่มีในช่องค้นหา: เอาไปเป็นชื่อวิชาใหม่ได้เลย
      const newName = () => {
        const name = (find?.value || '').trim();
        return list.some((s) => s.name.toLowerCase() === name.toLowerCase()) ? '' : name;
      };
      const draw = () => {
        const pins = K.pinnedSubjects();
        const words = (find?.value || '').toLowerCase().split(/\s+/).filter(Boolean);
        const found = list.filter((s) => words.every((w) => [s.name, ...(s.aliases || [])].join(' ').toLowerCase().includes(w)));
        sheet.querySelector('[data-hint]').textContent = pinning ? 'แตะวิชาที่อยากให้อยู่แถวหน้า ปักก่อนขึ้นก่อน' : `${list.length} วิชา`;
        sheet.querySelector('[data-mode]').textContent = pinning ? 'เสร็จแล้ว' : '📌 ปักหมุด';
        grid.innerHTML =
          found
            .map((s) => {
              const pinned = pins.includes(s.id);
              const on = pinning ? pinned : s.id === filter;
              const end = pinning ? `<span class="tick ${pinned ? 'on' : ''}">${icon('check', 16)}</span>` : `<small>${pinned ? '📌 ' : ''}${counts.get(s.id) || 0}</small>`;
              return `<button type="button" class="subject-tile ${on ? 'sel' : ''}" aria-pressed="${on}" data-id="${s.id}"><span class="subject-ic">${esc(s.icon || '📘')}</span><span class="subject-name">${esc(s.name)}</span>${end}</button>`;
            })
            .join('') || '<p class="hint top">ไม่พบวิชานี้</p>';
        if (!pinning) {
          const name = newName();
          grid.innerHTML += `<button type="button" class="subject-tile add" data-add>${icon('plus', 18)}<span class="subject-name">${name ? `เพิ่ม "${esc(name)}"` : 'เพิ่มวิชา'}</span></button>`;
        }
        return found;
      };
      draw();
      const pick = (id) => {
        close();
        onPick(id);
      };
      if (find) {
        find.oninput = draw;
        find.onkeydown = (e) => {
          if (e.key !== 'Enter' || e.isComposing || pinning) return;
          e.preventDefault();
          const [first] = draw();
          if (first && find.value.trim()) pick(first.id);
        };
      }
      sheet.querySelector('[data-mode]').onclick = () => {
        pinning = !pinning;
        draw();
      };
      grid.onclick = (e) => {
        if (e.target.closest('[data-add]')) {
          close();
          return editSubject(null, { name: newName(), onSaved: onPick });
        }
        const id = e.target.closest('[data-id]')?.dataset.id;
        if (id === undefined) return;
        if (!pinning) return pick(id);
        K.togglePin(id);
        draw();
        grid.querySelector(`[data-id="${id}"]`)?.focus();
      };
    },
  });
}

function notesTab() {
  // วิชาที่เลือกไว้ถูกลบไปแล้ว (เช่นลบจากอีกเครื่อง)
  if (!['all', 'check', ''].includes(filter) && !store.get('subjects', filter)) filter = 'all';
  return `
    <button class="btn prompt-btn" data-act="prompt">${icon('copy', 18)} คัดลอกคำสั่งให้ AI</button>
    <p class="hint center">วางใน Claude Project หรือ Gemini Gem ครั้งเดียว ใช้ได้ทุกวิชา</p>
    <label class="search-box">${icon('search', 18)}<input type="search" placeholder="ค้นหาในคลังความรู้" value="${esc(query)}" data-search aria-label="ค้นหา"></label>
    ${subjectRow()}
    <div class="note-cards" data-notes>${noteList()}</div>`;
}

// ---------- วิชา ----------

function subjectsTab() {
  return `
    <p class="hint top">คำสั่งให้ AI อยู่ที่แท็บคลังความรู้ ปุ่มเดียวใช้ได้ทุกวิชา เพิ่มหรือแก้วิชาแล้วให้คัดลอกไปวางใหม่</p>
    ${K.subjects()
      .map((s) => {
        const links = [s.claude && 'Claude', s.gemini && 'Gemini'].filter(Boolean).join(' และ ');
        return `<div class="card"><button class="row" data-act="subject" data-id="${s.id}">${tile(s)}
          <span class="row-text"><span class="row-title">${esc(s.name)}</span><span class="row-sub">${links ? `มีลิงก์ ${links}` : 'ยังไม่ได้ใส่ลิงก์ห้องเรียน'} · ${K.subjectStats(s.id).notes} เรื่อง</span></span>${icon('edit', 18)}</button></div>`;
      })
      .join('')}`;
}

const STYLES = { general: 'ทั่วไป', language: 'ภาษา', marketing: 'การตลาด / ธุรกิจ', stock: 'การลงทุน', tax: 'กฎหมาย / ภาษี' };

// name: ชื่อที่เติมให้ก่อน  onSaved(id): หลังบันทึก
function editSubject(s, { name = '', onSaved } = {}) {
  const isNew = !s;
  s ??= { name, icon: '📘', color: COLORS[K.subjects().length % COLORS.length], style: 'general', needsCheck: false, claude: '', gemini: '' };
  openSheet({
    title: isNew ? 'เพิ่มวิชา' : 'แก้ไขวิชา',
    body: `<form class="form" novalidate>
      <div class="field"><span>ไอคอนและชื่อวิชา</span><div class="name-row">
        <input class="emoji-input" name="icon" value="${esc(s.icon)}" readonly aria-label="ไอคอน">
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
        const saved = store.put('subjects', {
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
        toast(isNew ? 'เพิ่มวิชาแล้ว' : 'บันทึกแล้ว');
        onSaved?.(saved.id);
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
      <button class="link" data-copy>คัดลอกคำสั่งให้ AI</button>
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
        } else if (e.target.closest('[data-copy]')) copyPrompt();
      });
    },
  });
}

// ---------- วางสรุป ----------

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
          form.elements.text.dispatchEvent(new Event('input', { bubbles: true }));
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

function reviewPaste(list, opts) {
  openSheet({
    title: `ตรวจก่อนบันทึก${list.length > 1 ? ` (${list.length} เรื่อง)` : ''}`,
    unsaved: true,
    body: `<form class="form" novalidate>
      ${list
        .map(
          (n, i) => `<div class="paste-item form" data-item="${i}">
            ${n.structured ? '' : '<p class="hint warn">อ่านหัวข้อไม่ออก จึงเก็บข้อความไว้ทั้งก้อน แก้ได้ก่อนบันทึก</p>'}
            ${K.sameNote(n) ? '<p class="hint warn">เรื่องนี้มีในคลังอยู่แล้ว บันทึกอีกจะซ้ำ</p>' : ''}
            <label class="field"><span>หัวข้อ</span><input data-title value="${esc(n.title)}" maxlength="120"></label>
            <label class="field"><span>วิชา</span>${subjectSelect(n.subjectId)}</label>
            <div class="paste-view">${viewHtml(n.body)}${n.cards.map((c) => `<details class="qa-view"><summary>${inlineHtml(c.q)}</summary>${viewHtml(c.a)}</details>`).join('')}</div>
            ${list.length > 1 ? `<button type="button" class="btn btn-sm btn-danger-ghost" data-drop>${icon('trash', 16)} ไม่เอาเรื่องนี้</button>` : ''}
          </div>`
        )
        .join('')}
      <p class="hint">แก้เนื้อหาได้ในหน้าโน้ตหลังบันทึก</p>
      <label class="check-line"><input type="checkbox" name="tick" checked><span>นับเป็นการเรียนของวันนี้${opts.minutes ? ` (${K.fmtMinutes(opts.minutes)})` : ''} และติ๊กกิจวัตรให้</span></label>
      <div class="sheet-actions"><button class="btn btn-primary grow">บันทึก</button></div>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      form.addEventListener('click', (e) => e.target.closest('[data-drop]') && e.target.closest('[data-item]').remove());
      form.onsubmit = (e) => {
        e.preventDefault();
        const boxes = [...form.querySelectorAll('[data-item]')];
        if (!boxes.length) return close();
        const ready = boxes.map((b) => {
          const { source, body, cards } = list[b.dataset.item];
          return { source, body, cards, title: b.querySelector('[data-title]').value.trim(), subjectId: b.querySelector('[data-subject]').value };
        });
        const bad = ready.findIndex((n) => !n.title);
        if (bad >= 0) {
          boxes[bad].scrollIntoView({ block: 'start' });
          return toast('ใส่หัวข้อก่อน');
        }
        const counted = form.elements.tick.checked;
        if (counted) opts.onSaved?.();
        let ticked = [];
        let made = [];
        store.batch(() => {
          const now = Date.now();
          made = ready.map((n, i) => K.addNote({ ...n, createdAt: now - i }));
          if (counted) {
            // หนึ่งครั้งที่วาง = เรียนหนึ่งครั้ง
            const subjectId = opts.subjectId || ready[0].subjectId;
            K.addSession({ kind: 'study', subjectId, title: K.subjectOf(subjectId).name, minutes: opts.minutes || 0 });
            ticked = K.autoTick('study');
          }
        });
        close();
        toast(`เก็บ ${ready.length} เรื่องแล้ว${ticked.length ? ` · ติ๊ก "${ticked.join(', ')}" ให้แล้ว` : ''}`);
        if (made.length === 1) openNotePage(made[0].id);
      };
    },
  });
}

// ---------- ทบทวน ----------

function openReview() {
  const due = K.dueNotes();
  if (!due.length) return;
  const queue = due.flatMap((n) => K.cardsOf(n).map((c, i, all) => ({ id: n.id, title: K.titleOf(n), subjectId: n.subjectId, checked: n.checked, ...c, last: i === all.length - 1 })));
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
            <div class="flash-q">${inlineHtml(c.q)}</div>
            ${open ? `<div class="flash-a">${viewHtml(c.a)}</div>${c.checked === false ? '<p class="hint warn">ข้อมูลนี้ยังไม่ได้เช็กกับแหล่งจริง</p>' : ''}` : ''}</div>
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
