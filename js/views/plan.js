// หน้าแพลน: วันนี้ (แถบ 7 วัน, 3 เรื่องสำคัญ, แบ่งช่วงวัน) / ปฏิทินเดือน / Inbox / โปรเจกต์ (แบ่งเฟส) (+ ป้ายกำกับ, บอร์ด)
// เพิ่มงานด้วยการพิมพ์ภาษาธรรมชาติ, ปัดขวา = เสร็จ, ปัดซ้าย = เลื่อนวัน, ลากที่จุดจับเพื่อจัดลำดับ

import * as store from '../store.js';
import * as T from '../tasks.js';
import { parseQuickAdd } from '../quickadd.js';
import { esc, uid, today, addDays, weekStart, weekday, parseKey, toKey, fmtDate, dayDiff, TH_DAYS, TH_DAYS_SHORT, COLORS } from '../utils.js';
import { icon, openSheet, confirmBox, toast, progress, emptyState, ring, colorPicker, startSwipe } from '../ui.js';
import * as Life from '../life.js';
import { areaSelect, pickLife } from './life.js';
import { openFocus } from './focus.js';
import { viewCalendar, calendarAction, calendarDate, tasksBetween, ghostList } from './plancal.js';
import { pickEmoji } from '../emoji.js';
import { downloadTaskIcs } from '../reminders.js';

let tab = 'today';
let openProjectId = null;
let openLabel = null;
let showDone = false;
let showProjDone = false;
let showOverdue = false;
let pickedDay = null; // วันที่เลือกในแถบ 7 วัน (null = วันนี้)
let suppressClick = false;

const TABS = { today: 'วันนี้', calendar: 'ปฏิทิน', inbox: 'Inbox', projects: 'โปรเจกต์' };

export function render(root) {
  if (openProjectId && !T.project(openProjectId)) openProjectId = null;
  root.innerHTML = `
    <header class="page-head">
      <h1>แพลน</h1>
      <button class="icon-btn" data-act="stats" aria-label="ความคืบหน้าและงานที่เสร็จ">${icon('chart', 22)}</button>
    </header>
    <nav class="tabs" role="tablist">
      ${Object.entries(TABS).map(([k, v]) => `<button role="tab" class="${k === tab ? 'sel' : ''}" aria-selected="${k === tab}" data-tab="${k}">${v}</button>`).join('')}
    </nav>
    ${{ today: viewToday, calendar: viewCalendar, inbox: viewInbox, projects: viewProjects }[tab]()}
    <div class="fab-space"></div>
    <button class="fab" data-act="quick" aria-label="เพิ่มงาน">${icon('plus', 26)}</button>
  `;

  root.onclick = (e) => {
    if (suppressClick) return;
    const tabBtn = e.target.closest('[data-tab]');
    if (tabBtn) {
      tab = tabBtn.dataset.tab;
      openProjectId = null;
      openLabel = null;
      pickedDay = null;
      return render(root);
    }
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const task = store.get('tasks', el.closest('[data-id]')?.dataset.id);
    if (task && el.dataset.act === 'toggle') return completeWithAnimation(el.closest('.task-item'), task);
    if (task && taskAction(el.dataset.act, task)) return;
    const pid = el.dataset.pid || openProjectId;
    switch (el.dataset.act) {
      case 'quick':
        return openQuickAdd(el.dataset.ctx ? JSON.parse(el.dataset.ctx) : context());
      case 'stats':
        return openStats();
      case 'toggle-done':
        showDone = !showDone;
        return render(root);
      case 'toggle-overdue':
        showOverdue = !showOverdue;
        return render(root);
      case 'overdue-today':
        return moveOverdue(today());
      case 'reschedule-overdue':
        return pickDate({ date: today() }, ({ date }) => moveOverdue(date), { allowRecur: false });
      case 'day':
        pickedDay = el.dataset.date === today() ? null : el.dataset.date;
        return render(root);
      case 'pick-stars':
        return pickStars(curDay());
      case 'undo-log': {
        const t = store.get('tasks', el.dataset.task);
        if (t?.done) T.uncomplete(t);
        return;
      }
      case 'tc-pick':
      case 'tc-nav':
        if (calendarAction(el.dataset.act, el)) render(root);
        return;
      case 'goto-inbox':
        tab = 'inbox';
        return render(root);
      case 'open-project':
        openProjectId = el.dataset.pid;
        openLabel = null;
        render(root);
        return scrollTo(0, 0);
      case 'open-label':
        openLabel = el.dataset.label;
        openProjectId = null;
        render(root);
        return scrollTo(0, 0);
      case 'back':
        openProjectId = null;
        openLabel = null;
        return render(root);
      case 'proj-view':
        if (el.value !== T.project(pid)?.view) store.patch('projects', pid, { view: el.value });
        return;
      case 'project-menu':
        return projectMenu(T.project(pid));
      case 'new-project':
        return editProject();
      case 'new-section':
        return editSection({ projectId: pid });
      case 'toggle-proj-done':
        showProjDone = !showProjDone;
        return render(root);
      case 'section-menu':
        return sectionMenu(store.get('sections', el.dataset.sid));
    }
  };

  root.onpointerdown = (e) => {
    const handle = e.target.closest('[data-drag]');
    if (handle) return startDrag(e, handle);
    const item = e.target.closest('.task-item');
    if (item && e.pointerType !== 'mouse') swipeTask(e, item);
  };
}

// บริบทของปุ่ม + ตามหน้าที่เปิดอยู่ งานใหม่จะได้ค่าเริ่มต้นที่ตรงกับหน้านั้น
function context() {
  if (tab === 'today') return { date: curDay() < today() ? today() : curDay() };
  if (tab === 'calendar') return { date: calendarDate() };
  if (tab === 'projects' && openProjectId) return { projectId: openProjectId };
  if (tab === 'projects' && openLabel) return { labels: [openLabel] };
  return {};
}

// การกดที่แถวงาน ใช้ร่วมกับหน้าหลัก คืน true ถ้าจัดการแล้ว
export function taskAction(act, t) {
  if (!t) return false;
  if (act === 'toggle') toggleTask(t);
  else if (act === 'open') openTask(t);
  else if (act === 'later') postpone(t);
  else return false;
  return true;
}

function toggleTask(t) {
  if (t.done) return T.uncomplete(t);
  const before = T.doneTasksOn(today()).length;
  T.complete(t);
  const goal = T.goals().daily;
  if (before < goal && before + 1 >= goal) return toast(`ถึงเป้าวันนี้แล้ว 🎉 ${goal} งาน`);
  if (t.recur && t.date) toast(`เสร็จแล้ว · ครั้งถัดไป ${T.dueInfo(store.get('tasks', t.id).date).label}`);
}

// ติ๊กแล้วให้เห็นวงกลมเต็มก่อนงานหายจากรายการ
function completeWithAnimation(item, t) {
  if (t.done || !item) return toggleTask(t);
  item.classList.add('completing');
  setTimeout(() => toggleTask(t), 260);
}

// เลื่อนวันแล้วกดเลิกทำได้
function postpone(t) {
  const prev = { date: t.date ?? null, time: t.time ?? null, recur: t.recur ?? null, star: t.star ?? null };
  pickDate(t, (v) => {
    store.patch('tasks', t.id, v);
    if (v.date === prev.date && v.time === prev.time) return;
    toast(v.date ? `ย้ายไป ${T.dueInfo(v.date, v.time).label}` : 'เอาวันที่ออกแล้ว', () => store.patch('tasks', t.id, prev));
  });
}

function moveOverdue(date) {
  const list = T.overdueTasks().map((t) => [t.id, t.date]);
  const move = (to) => store.batch(() => list.forEach(([id, from]) => store.patch('tasks', id, { date: to === undefined ? from : to })));
  move(date);
  toast(date ? `ย้ายงานค้าง ${list.length} งานแล้ว · ${T.dueInfo(date).label}` : 'เอาวันที่ของงานค้างออกแล้ว', () => move());
}

// ---------- แถวงาน ----------

// บรรทัดเดียวเป็นหลัก: เวลา อิโมจิ ชื่องาน แล้วรายละเอียดเล็กๆ ชิดขวา บรรทัดสองมีเฉพาะวันที่และป้าย
// starDay: แถวอยู่ในกล่องเรื่องสำคัญของวันนั้น, now: เวลาปัจจุบัน ใช้บอกงานที่เลยเวลาแล้ว
export function taskRow(t, { showProject = true, showDate = true, sortable = false, starDay = null, now = '' } = {}) {
  const p = T.prio(t);
  const done = starDay ? T.starDone(t, starDay) : !!t.done;
  const due = showDate ? T.dueInfo(t.date, t.time) : null;
  const subs = T.subtasks(t.id);
  const proj = showProject ? T.project(t.projectId) : null;
  const meta = [];
  if (due) meta.push(`<span class="due ${due.cls}">${icon('plan', 12)}${esc(due.label)}</span>`);
  for (const l of t.labels || []) meta.push(`<span class="lbl">@${esc(l)}</span>`);
  const side = [];
  if (subs.length) side.push(`<span>${icon('subtask', 13)}${subs.filter((s) => s.done).length}/${subs.length}</span>`);
  if (t.note) side.push(`<span title="มีคำอธิบาย">${icon('list', 13)}</span>`);
  if (t.recur) side.push(`<span title="${esc(T.recurLabel(t.recur))}">${icon('repeat', 13)}</span>`);
  if (proj) side.push(`<span class="proj" title="${esc(proj.name)}"><i style="background:${proj.color}"></i><span class="proj-name">${esc(proj.name)}</span></span>`);

  return `<div class="task-item" data-id="${t.id}">
    <div class="swipe-bg" aria-hidden="true"><span class="sw-done">${icon('check', 18)} เสร็จ</span><span class="sw-date">เลื่อนวัน ${icon('plan', 18)}</span></div>
    <div class="row task-row ${done ? 'is-done' : ''}">
      <button class="tcheck p${p} ${done ? 'on' : ''}" ${done && !t.done ? 'disabled' : 'data-act="toggle"'} aria-pressed="${done}" aria-label="ทำเสร็จ">${icon('check', 14)}</button>
      <button class="row-main" data-act="open">
        ${!showDate && t.time ? `<span class="t-time ${!done && now && t.time < now ? 'past' : ''}">${t.time}</span>` : ''}
        ${t.icon ? `<span class="t-emoji">${esc(t.icon)}</span>` : ''}
        <span class="row-text">
          <span class="t-title">${esc(t.title)}</span>
          ${meta.length ? `<span class="t-meta">${meta.join('')}</span>` : ''}
        </span>
        ${side.length ? `<span class="t-side">${side.join('')}</span>` : ''}
      </button>
      ${done ? '' : `<button class="t-later" data-act="later" aria-label="เลื่อนวัน" title="เลื่อนวัน">${icon('later', 18)}</button>`}
      ${sortable && (showDate || !t.time) ? `<span class="drag-handle" data-drag aria-label="ลากเพื่อจัดลำดับ">${icon('grip', 16)}</span>` : ''}
    </div>
  </div>`;
}

export function addRow(ctx, label = 'เพิ่มงาน') {
  return `<button class="add-row" data-act="quick" data-ctx="${esc(JSON.stringify(ctx))}">${icon('plus', 18)} ${label}</button>`;
}

export function taskList(tasks, opts = {}, ctx = null) {
  return `<div class="list card tasks" ${opts.sortable ? 'data-sortable="1"' : ''}>
    ${tasks.map((t) => taskRow(t, opts)).join('')}
    ${ctx ? addRow(ctx) : ''}
  </div>`;
}

// ---------- วันนี้ (และวันอื่นในแถบ 7 วัน) ----------

const curDay = () => pickedDay || today();
const nowTime = () => new Date().toTimeString().slice(0, 5);

function viewToday() {
  const t = today();
  const d = curDay();
  const isToday = d === t;
  const now = isToday ? nowTime() : '';
  const all = T.tasksOn(d);
  const stars = T.starsOn(d);
  const rest = all.filter((x) => !stars.includes(x));
  const done = T.doneTasksOn(d);
  const ws = weekStart(d);
  const get = tasksBetween(ws, addDays(ws, 6));
  const { ghosts } = get(d);
  const empty = !all.length && !stars.length && !ghosts.length && !done.length;

  return `
    ${dayStrip(ws, d, get)}
    ${dayCard(d, all, done, now)}
    ${isToday ? overdueBar() : ''}
    ${starSection(d, stars, rest)}
    ${T.DAY_PARTS.map((part) => {
      const list = rest.filter((x) => T.partOf(x.time) === part.id);
      if (!list.length) return '';
      const cur = isToday && part.id !== 'any' && part.id === T.partOf(now);
      return `<h3 class="section-label part-label"><span class="part-emoji">${part.emoji}</span>${part.name}${cur ? '<span class="now-tag">ตอนนี้</span>' : ''}<span class="part-n">${list.length} งาน</span></h3>
        ${taskList(list, { showDate: false, sortable: part.id === 'any', now })}`;
    }).join('')}
    ${ghosts.length ? `<h3 class="section-label part-label"><span class="part-emoji">🔁</span>งานทำซ้ำที่จะถึง</h3>${ghostList(ghosts)}` : ''}
    ${empty ? `<div class="all-clear">${isToday ? 'วันนี้ยังว่างอยู่ 🌿' : 'ยังไม่มีงาน 🌿'}<span class="muted small">พิมพ์ "โทรหาลูกค้า บ่าย 2" ตอนเพิ่มงาน งานจะไปอยู่ช่องบ่ายให้เอง</span></div>` : ''}
    ${d < t ? '' : `<div class="list card add-card">${addRow({ date: d })}</div>`}
    ${done.length ? doneSection(done, d < t) : ''}
  `;
}

function dayStrip(ws, d, get) {
  const t = today();
  return `<div class="week-strip plan-strip">
    <button class="icon-btn sm" data-act="day" data-date="${addDays(d, -7)}" aria-label="สัปดาห์ก่อน">${icon('left')}</button>
    ${Array.from({ length: 7 }, (_, i) => {
      const x = addDays(ws, i);
      const { tasks, ghosts } = get(x);
      const n = tasks.length + ghosts.length;
      return `<button class="day-pill ${x === t ? 'today' : ''} ${x === d ? 'sel' : ''}" data-act="day" data-date="${x}" aria-pressed="${x === d}" aria-label="วัน${TH_DAYS[weekday(x)]} ${fmtDate(x)} ${n} งาน">
        <span class="dow">${TH_DAYS_SHORT[weekday(x)]}</span><span class="num">${parseKey(x).getDate()}</span>
        <span class="dots">${'<i></i>'.repeat(Math.min(3, n))}</span></button>`;
    }).join('')}
    <button class="icon-btn sm" data-act="day" data-date="${addDays(d, 7)}" aria-label="สัปดาห์ถัดไป">${icon('right')}</button>
  </div>`;
}

function dayCard(d, all, done, now) {
  const t = today();
  const date = `วัน${TH_DAYS[weekday(d)]}ที่ ${fmtDate(d)}`;
  if (d !== t) {
    const diff = dayDiff(t, d);
    const rel = diff === 1 ? 'พรุ่งนี้' : diff === -1 ? 'เมื่อวาน' : diff > 0 ? `อีก ${diff} วัน` : `${-diff} วันก่อน`;
    return `<div class="card day-card other"><div class="day-card-main"><small>${rel}</small><b>${date}</b>
      <span>${[all.length ? `${diff < 0 ? 'ยังไม่เสร็จ ' : ''}${all.length} งาน` : '', done.length ? `เสร็จ ${done.length} งาน` : ''].filter(Boolean).join(' · ') || 'ไม่มีงาน'}</span></div>
      <button class="btn btn-sm" data-act="day" data-date="${t}">กลับมาวันนี้</button></div>`;
  }
  const next = all.find((x) => x.time && x.time >= now);
  const total = all.length + done.length;
  const head = all.length ? `เหลืออีก ${all.length} งาน` : done.length ? 'ครบทุกงานแล้ว 🎉' : 'วันนี้ยังว่าง';
  return `<div class="card day-card"><div class="day-card-main"><small>${date}</small><b>${head}</b>
      ${
        next
          ? `<button class="day-next" data-id="${next.id}" data-act="open">ถัดไป <b>${next.time}</b> ${esc(next.title)}</button>`
          : `<span>${all.length ? 'ไม่มีนัดเวลาแล้ว หยิบงานไหนก่อนก็ได้' : done.length ? `วันนี้ทำไป ${done.length} งาน` : 'พักได้เต็มที่ หรือเพิ่มงานสักอย่าง'}</span>`
      }</div>
    <button class="day-ring" data-act="stats" aria-label="เสร็จ ${done.length} จาก ${total} งาน ดูความคืบหน้า">${ring(total ? done.length / total : 0)}<small>เสร็จ ${done.length}/${total}</small></button></div>`;
}

// งานค้างย่อเป็นแถบเดียว ไม่บังงานของวันนี้ (ใช้ในปฏิทินด้วย)
export function overdueBar() {
  const list = T.overdueTasks();
  if (!list.length) return '';
  return `<div class="late-bar">
      <button class="late-main fold ${showOverdue ? '' : 'closed'}" data-act="toggle-overdue" aria-expanded="${showOverdue}">⏰ งานค้าง ${list.length} งาน</button>
      <button class="late-btn" data-act="overdue-today">ย้ายมาวันนี้</button>
    </div>
    ${showOverdue ? `${taskList(list, {})}<div class="late-more"><button class="link" data-act="reschedule-overdue">ย้ายทั้งหมดไปวันอื่น</button></div>` : ''}`;
}

// ---------- 3 เรื่องสำคัญ (เลือกเอง ไม่เลือกก็ได้) ----------

function starSection(d, stars, rest) {
  if (!stars.length) {
    const some = rest.length || (d === today() && T.overdueTasks().length);
    return d >= today() && some ? `<button class="star-cta" data-act="pick-stars">⭐ เลือก ${T.MAX_STARS} เรื่องสำคัญ${d === today() ? 'ของวันนี้' : ''}</button>` : '';
  }
  const done = stars.filter((x) => T.starDone(x, d)).length;
  return `<h3 class="section-label part-label"><span class="part-emoji">⭐</span>เรื่องสำคัญ<span class="part-n">${done === stars.length ? 'ครบแล้ว 🎉' : `${done}/${stars.length}`}</span>
      ${d >= today() && done < T.MAX_STARS ? '<button class="link" data-act="pick-stars">เปลี่ยน</button>' : ''}</h3>
    <div class="tasks stars">${stars.map((x) => taskRow(x, { showDate: false, starDay: d, now: d === today() ? nowTime() : '' })).join('')}</div>`;
}

function pickStars(d) {
  const kept = T.starsOn(d).filter((x) => T.starDone(x, d)).length;
  const max = T.MAX_STARS - kept;
  const list = [...T.tasksOn(d), ...(d === today() ? T.overdueTasks() : [])];
  const chosen = new Set(T.starsOn(d).filter((x) => !T.starDone(x, d)).map((x) => x.id));
  openSheet({
    title: d === today() ? 'เรื่องสำคัญของวันนี้' : `เรื่องสำคัญ ${fmtDate(d)}`,
    body: `<p class="hint top">เลือกได้ ${max} เรื่อง${kept ? ` (เสร็จไปแล้ว ${kept})` : ''} ที่ถ้าทำเสร็จ ก็ถือว่าวันนั้นคุ้มแล้ว</p>
      <div class="list card star-pick">${list
        .map((x) => {
          const late = x.date < d;
          return `<button type="button" class="row" data-star="${x.id}"><span class="tick">${icon('check', 14)}</span>
            <span class="row-text"><span class="t-title">${x.icon ? `${esc(x.icon)} ` : ''}${esc(x.title)}</span>
              ${late ? '<span class="t-meta"><span class="due overdue">งานค้าง เลือกแล้วจะย้ายมาวันนี้</span></span>' : x.time ? `<span class="t-meta"><span>${x.time}</span></span>` : ''}</span></button>`;
        })
        .join('')}</div>
      <div class="sheet-actions"><button type="button" class="btn btn-primary grow" data-ok></button></div>`,
    onMount(sheet, close) {
      const ok = sheet.querySelector('[data-ok]');
      const draw = () => {
        sheet.querySelectorAll('[data-star]').forEach((b) => {
          const on = chosen.has(b.dataset.star);
          b.setAttribute('aria-pressed', on);
          b.querySelector('.tick').classList.toggle('on', on);
        });
        ok.textContent = chosen.size ? `ตกลง (${chosen.size}/${max})` : 'ไม่ปักเรื่องสำคัญ';
      };
      draw();
      sheet.querySelector('.star-pick').onclick = (e) => {
        const id = e.target.closest('[data-star]')?.dataset.star;
        if (!id) return;
        if (!chosen.delete(id)) {
          if (chosen.size >= max) return toast(`เลือกได้ ${max} เรื่อง เอาอันอื่นออกก่อน`);
          chosen.add(id);
        }
        draw();
      };
      ok.onclick = () => {
        close();
        T.setStars(d, [...chosen]);
      };
    },
  });
}

function doneSection(logs, open = false) {
  return `
    ${open ? `<h3 class="section-label">เสร็จแล้ว (${logs.length})</h3>` : `<button class="section-label link-plain fold ${showDone ? '' : 'closed'}" data-act="toggle-done">เสร็จแล้ว (${logs.length})</button>`}
    ${
      open || showDone
        ? `<div class="list card">${logs
            .map((l) => {
              const t = store.get('tasks', l.taskId);
              const undoable = t?.done;
              return `<div class="row done-row">
                <button class="tcheck on" ${undoable ? `data-act="undo-log" data-task="${t.id}" aria-label="ยกเลิกเสร็จ"` : 'disabled'}>${icon('check', 14)}</button>
                <span class="row-text"><span class="t-title">${t?.icon ? `${esc(t.icon)} ` : ''}${esc(l.title)}</span>${t?.recur ? `<span class="t-meta"><span>${icon('repeat', 12)} ${esc(T.recurLabel(t.recur))}</span></span>` : ''}</span>
              </div>`;
            })
            .join('')}</div>`
        : ''
    }`;
}

// ---------- Inbox ----------

function viewInbox() {
  const list = T.inboxTasks();
  return `
    <div class="view-head"><div><h2>Inbox</h2><span class="muted small">งานที่ยังไม่ได้จัดเข้าโปรเจกต์</span></div></div>
    ${list.length ? '' : '<div class="all-clear">Inbox ว่างแล้ว ✨<span class="muted small">จดทุกอย่างที่นึกได้ไว้ที่นี่ก่อน แล้วค่อยจัดเข้าโปรเจกต์ทีหลัง</span></div>'}
    ${taskList(list, { showProject: false, sortable: true }, {})}
  `;
}

// ---------- โปรเจกต์ / ป้าย ----------

function viewProjects() {
  if (openProjectId) return viewProject(T.project(openProjectId));
  if (openLabel) return viewLabel(openLabel);
  const labels = T.allLabels();
  // โปรเจกต์ที่ยังไม่มีอะไรเลยย่อเป็นแถว ไม่กินทั้งจอ
  const isEmpty = (p) => !T.projectProgress(p.id).total && !T.openCount(p.id) && !T.sections(p.id).length;
  const all = T.projects();
  const empty = all.filter(isEmpty);
  return `
    ${all.filter((p) => !isEmpty(p)).map(projectCard).join('')}
    ${
      empty.length
        ? `<div class="list card proj-empty">${empty
            .map(
              (p) => `<button class="row" data-act="open-project" data-pid="${p.id}"><span class="emoji-tile" style="--c:${p.color}">${esc(p.icon || '📁')}</span>
                <span class="row-text"><span class="row-title">${esc(p.name)}</span></span><span class="muted small">ยังไม่มีงาน</span>${icon('right', 16)}</button>`
            )
            .join('')}</div>`
        : ''
    }
    <button class="add-section" data-act="new-project">${icon('plus', 18)} เพิ่มโปรเจกต์</button>
    <div class="list card proj-inbox">
      <button class="row" data-act="goto-inbox">
        <span class="emoji-tile" style="--c:#64748b">${icon('inbox', 18)}</span>
        <span class="row-text"><span class="row-title">Inbox</span></span><span class="count">${T.inboxTasks().length || ''}</span>
      </button>
    </div>

    <h3 class="section-label">ป้ายกำกับ</h3>
    ${
      labels.length
        ? `<div class="label-chips">${labels.map(([l, n]) => `<button class="chip-btn" data-act="open-label" data-label="${esc(l)}">@${esc(l)} <span class="muted">${n}</span></button>`).join('')}</div>`
        : '<p class="hint">พิมพ์ @ตามด้วยชื่อป้ายตอนเพิ่มงาน เช่น @ด่วน @โทร แล้วป้ายจะมาอยู่ตรงนี้</p>'
    }

    <button class="row card history-link" data-act="stats">
      <span class="emoji-tile" style="--c:var(--accent)">${icon('chart', 18)}</span>
      <span class="row-text"><span class="row-title">ความคืบหน้าและงานที่เสร็จแล้ว</span><span class="row-sub">เป้าต่อวัน สถิติ และประวัติย้อนหลัง</span></span>
      ${icon('right', 18)}
    </button>
  `;
}

function projectCard(p) {
  const all = T.projectProgress(p.id);
  const phases = T.sections(p.id);
  const now = phases.filter((x) => T.phaseState(x) === 'now');
  const late = phases.filter((x) => T.phaseState(x) === 'late').length;
  const end = phases.map((x) => x.end).filter(Boolean).sort().at(-1);
  const sub = [
    now.length ? `ตอนนี้: ${now.map((x) => x.name).join(', ')}` : phases.length ? `${phases.length} เฟส` : 'ยังไม่แบ่งเฟส',
    end ? `จบ ${fmtDate(end)}` : '',
  ].filter(Boolean);
  return `<button class="card pad proj-card" data-act="open-project" data-pid="${p.id}">
    <span class="proj-card-top"><span class="emoji-tile" style="--c:${p.color}">${esc(p.icon || '📁')}</span>
      <span class="row-text"><span class="row-title">${esc(p.name)}</span><span class="row-sub">${esc(sub.join(' · '))}</span></span>
      <b class="proj-pct">${all.total ? `${Math.round(all.pct * 100)}%` : ''}</b></span>
    ${progress(all.pct, p.color)}
    <span class="muted small">${all.total ? `เสร็จ ${all.done}/${all.total} งาน` : T.openCount(p.id) ? 'มีแต่งานทำซ้ำ' : 'ยังไม่มีงาน'}${late ? ` · <span class="neg">เลยกำหนด ${late} เฟส</span>` : ''}</span>
  </button>`;
}

const PHASE_LABEL = { done: 'เสร็จแล้ว', now: 'กำลังทำ', late: 'เลยกำหนด', next: 'ยังไม่ถึง', none: '' };

const phaseDates = (s) => (s.start && s.end ? `${fmtDate(s.start)} – ${fmtDate(s.end)}` : s.start ? `เริ่ม ${fmtDate(s.start)}` : s.end ? `ถึง ${fmtDate(s.end)}` : '');

// ความคืบหน้ารวมและเส้นเวลาของเฟส
function projectOverview(p, secs) {
  const all = T.projectProgress(p.id);
  const t = today();
  const dated = secs.filter((s) => s.start || s.end);
  const keys = dated.flatMap((s) => [s.start, s.end]).filter(Boolean).sort();
  const from = keys[0];
  const span = from ? dayDiff(from, keys.at(-1)) + 1 : 0;
  const pos = (d) => (dayDiff(from, d) / span) * 100;
  const now = secs.filter((s) => T.phaseState(s) === 'now');
  const inSpan = from && t >= from && t <= keys.at(-1);
  return `<div class="card pad proj-overview">
    <div class="row-between"><b>${now.length ? `ตอนนี้อยู่เฟส ${esc(now.map((s) => s.name).join(', '))}` : 'ความคืบหน้า'}</b>
      <b class="proj-pct">${Math.round(all.pct * 100)}%</b></div>
    ${progress(all.pct, p.color)}
    <span class="muted small">เสร็จ ${all.done}/${all.total} งาน</span>
    ${
      dated.length
        ? `<div class="gantt">${dated
            .map((s) => {
              const a = s.start || from;
              const b = s.end || keys.at(-1);
              const left = pos(a);
              const width = Math.max(3, pos(addDays(b, 1)) - left);
              const pr = T.projectProgress(p.id, s.id);
              return `<div class="gantt-row ${T.phaseState(s)}">
                <span class="gantt-name">${esc(s.name)}</span>
                <span class="gantt-track">${inSpan ? `<i class="gantt-today" style="left:${pos(t)}%"></i>` : ''}
                  <span class="gantt-bar" style="left:${left}%;width:${Math.min(width, 100 - left)}%;--c:${p.color}"><span style="width:${Math.round(pr.pct * 100)}%"></span></span></span>
              </div>`;
            })
            .join('')}
            <div class="gantt-axis"><span>${fmtDate(from)}</span><span>${fmtDate(keys.at(-1))}</span></div></div>`
        : `<p class="hint">ใส่วันเริ่มและวันจบให้แต่ละเฟส เส้นเวลาจะขึ้นตรงนี้</p>`
    }
  </div>`;
}

function viewProject(p) {
  const secs = T.sections(p.id);
  const board = p.view === 'board';
  const head = `
    <div class="proj-head">
      <button class="icon-btn" data-act="back" aria-label="กลับ">${icon('left')}</button>
      <span class="emoji-tile" style="--c:${p.color}">${esc(p.icon || '📁')}</span>
      <h2>${esc(p.name)}</h2>
      <button class="icon-btn" data-act="project-menu" data-pid="${p.id}" aria-label="ตัวเลือกโปรเจกต์">${icon('more')}</button>
    </div>
    <div class="seg seg-sm proj-view">
      <label><input type="radio" name="pview" value="list" data-act="proj-view" data-pid="${p.id}" ${board ? '' : 'checked'}><span>${icon('list', 14)} รายการ</span></label>
      <label><input type="radio" name="pview" value="board" data-act="proj-view" data-pid="${p.id}" ${board ? 'checked' : ''}><span>${icon('board', 14)} บอร์ด</span></label>
    </div>
    ${projectOverview(p, secs)}`;
  const opts = { showProject: false, sortable: true };
  const finished = T.finishedTasks(p.id);
  const loose = T.projectTasks(p.id, null);

  if (board) {
    const col = (title, tasks, sid) => `
      <section class="board-col">
        <div class="board-col-head">
          <b>${esc(title)}</b><span class="muted small">${tasks.length}${sid ? ` · ${Math.round(T.projectProgress(p.id, sid).pct * 100)}%` : ''}</span>
          ${sid ? `<button class="icon-btn sm" data-act="section-menu" data-sid="${sid}" aria-label="ตัวเลือกหมวด">${icon('more', 16)}</button>` : ''}
        </div>
        ${taskList(tasks, opts, { projectId: p.id, sectionId: sid })}
      </section>`;
    return `${head}
      <div class="board">
        ${col('ทั่วไป', loose, null)}
        ${secs.map((s) => col(s.name, T.projectTasks(p.id, s.id), s.id)).join('')}
        <button class="board-add" data-act="new-section" data-pid="${p.id}">${icon('plus', 18)} เพิ่มเฟส</button>
      </div>`;
  }
  return `${head}
    ${taskList(loose, opts, { projectId: p.id })}
    ${secs
      .map((s) => {
        const pr = T.projectProgress(p.id, s.id);
        const state = T.phaseState(s);
        return `<div class="row-between sec-head phase-head"><div>
            <b>${esc(s.name)}</b> ${PHASE_LABEL[state] ? `<span class="phase-tag ${state}">${PHASE_LABEL[state]}</span>` : ''}
            <span class="muted small">${[phaseDates(s), pr.total ? `${pr.done}/${pr.total} · ${Math.round(pr.pct * 100)}%` : ''].filter(Boolean).join(' · ')}</span></div>
          <button class="icon-btn sm" data-act="section-menu" data-sid="${s.id}" aria-label="ตัวเลือกเฟส">${icon('more', 16)}</button></div>
          ${taskList(T.projectTasks(p.id, s.id), opts, { projectId: p.id, sectionId: s.id })}`;
      })
      .join('')}
    <button class="add-section" data-act="new-section" data-pid="${p.id}">${icon('plus', 18)} เพิ่มเฟส</button>
    ${
      finished.length
        ? `<button class="section-label link-plain fold ${showProjDone ? '' : 'closed'}" data-act="toggle-proj-done">เสร็จแล้ว (${finished.length})</button>
          ${showProjDone ? taskList(finished, { showProject: false, showDate: false }) : ''}`
        : ''
    }
  `;
}

function viewLabel(label) {
  return `
    <div class="proj-head">
      <button class="icon-btn" data-act="back" aria-label="กลับ">${icon('left')}</button>
      <span class="emoji-tile" style="--c:#8b5cf6">${icon('tag', 18)}</span>
      <h2>@${esc(label)}</h2>
    </div>
    ${taskList(T.labelTasks(label), {}, { labels: [label] })}
  `;
}

// ---------- ปัดซ้ายขวา (มือถือ): ขวา = เสร็จ, ซ้าย = เลื่อนวัน ----------

function swipeTask(e, item) {
  // งานทำซ้ำที่เสร็จของวันนั้นแล้ว ปัดอีกจะไปโดนรอบหน้า
  if (item.querySelector('.tcheck:disabled')) return;
  const task = () => store.get('tasks', item.dataset.id);
  startSwipe(e, item, {
    rowSel: '.task-row',
    onRight: () => task() && completeWithAnimation(item, task()),
    onLeft: () => task() && postpone(task()),
  });
}

// ---------- ลากจัดลำดับ (จับที่จุด ⋮⋮) ----------

function startDrag(e, handle) {
  const item = handle.closest('.task-item');
  const list = item?.closest('[data-sortable]');
  if (!list) return;
  e.preventDefault();
  const others = [...list.querySelectorAll(':scope > .task-item')].filter((x) => x !== item);
  const y0 = e.clientY;
  let target = null;
  let after = false;
  item.classList.add('dragging');
  try {
    handle.setPointerCapture(e.pointerId);
  } catch {
    // ไม่มีผลต่อการลาก เพราะฟัง pointermove ที่ window อยู่แล้ว
  }

  // ไม่ย้าย DOM ระหว่างลาก แค่แสดงเส้นบอกตำแหน่งที่จะวาง แล้วค่อยบันทึกลำดับตอนปล่อย
  const move = (ev) => {
    item.style.transform = `translateY(${ev.clientY - y0}px)`;
    target = others.find((o) => {
      const r = o.getBoundingClientRect();
      return ev.clientY < r.top + r.height / 2;
    });
    after = !target;
    if (!target) target = others.at(-1) || null;
    others.forEach((o) => {
      o.classList.toggle('drop-before', o === target && !after);
      o.classList.toggle('drop-after', o === target && after);
    });
  };
  const up = () => {
    removeEventListener('pointermove', move);
    removeEventListener('pointerup', up);
    removeEventListener('pointercancel', up);
    item.classList.remove('dragging');
    item.style.transform = '';
    others.forEach((o) => o.classList.remove('drop-before', 'drop-after'));
    suppressClick = true;
    setTimeout(() => (suppressClick = false), 350);
    if (!target) return;
    const idx = others.indexOf(target) + (after ? 1 : 0);
    const get = (el) => el && store.get('tasks', el.dataset.id);
    const prev = get(others[idx - 1]);
    const next = get(others[idx]);
    const cur = store.get('tasks', item.dataset.id);
    const order = T.orderBetween(prev, next);
    if (cur && order !== cur.order) store.patch('tasks', cur.id, { order });
  };
  addEventListener('pointermove', move);
  addEventListener('pointerup', up);
  addEventListener('pointercancel', up);
}

// ---------- เพิ่มงาน (Quick Add) ----------

function findProject(name) {
  const n = name.toLowerCase();
  const list = T.projects();
  return list.find((p) => p.name.toLowerCase() === n) || list.find((p) => p.name.toLowerCase().startsWith(n)) || null;
}

export function openQuickAdd(ctx = {}) {
  const fresh = () => ({
    date: ctx.date ?? null,
    time: ctx.time ?? null,
    recur: null,
    priority: 4,
    areaId: '',
    lifeGoalId: '',
    icon: '',
    projectId: ctx.projectId ?? null,
    sectionId: ctx.sectionId ?? null,
    labels: [...(ctx.labels || [])],
  });
  let state = fresh();
  let ignore = [];

  openSheet({
    title: 'เพิ่มงาน',
    body: `<form class="qa" novalidate>
      <div class="qa-line"><button type="button" class="qa-emoji" data-tool="icon" aria-label="ใส่อิโมจิ"></button>
        <input name="text" class="qa-input" placeholder="เช่น ส่งรายงาน บ่าย 2" autocomplete="off" enterkeyhint="send" autofocus></div>
      <div class="qa-days" role="group" aria-label="วันที่"></div>
      <div class="qa-chips" data-chips></div>
      <textarea name="note" class="qa-note" rows="1" placeholder="คำอธิบาย (ถ้ามี)"></textarea>
      <div class="qa-tools">
        <button type="button" class="chip-btn" data-tool="priority">${icon('flag', 16)} ความสำคัญ</button>
        <button type="button" class="chip-btn" data-tool="project">${icon('hash', 16)} โปรเจกต์</button>
        <button type="button" class="chip-btn" data-tool="labels">${icon('tag', 16)} ป้าย</button>
        <button type="button" class="chip-btn" data-tool="life">${icon('life', 16)} ด้านชีวิต</button>
      </div>
      <div class="sheet-actions"><button class="btn btn-primary grow">เพิ่มงาน</button></div>
      <p class="hint">พิมพ์ในชื่องานได้เลย: วันนี้ · พรุ่งนี้ · วันศุกร์ · 20 ธ.ค. · 9 โมง · บ่าย 2 · ทุกวันจันทร์ · ทุกวันที่ 5 · #โปรเจกต์ · p1–p4 · @ป้าย</p>
    </form>`,
    onMount(sheet) {
      const form = sheet.querySelector('form');
      const input = form.elements.text;
      const chipsEl = sheet.querySelector('[data-chips]');
      const daysEl = sheet.querySelector('.qa-days');
      const emojiBtn = sheet.querySelector('.qa-emoji');
      const days = quickDays().slice(0, 3);

      // ค่าที่พิมพ์ในข้อความชนะค่าที่เลือกจากปุ่ม
      const compute = () => {
        const p = parseQuickAdd(input.value, { ignore });
        const proj = p.project ? findProject(p.project) : null;
        const projectId = p.project ? proj?.id ?? null : state.projectId;
        // พิมพ์แค่เวลา ตัวแปลภาษาจะเดาเป็นวันนี้ ให้ใช้วันที่เลือกไว้ก่อน
        const typedDate = p.raws.date.length || p.recur ? p.date : null;
        return {
          p,
          title: p.title,
          date: p.noDate ? null : typedDate ?? state.date ?? p.date,
          time: p.noDate ? null : p.time ?? (typedDate ? null : state.time),
          recur: p.recur ?? state.recur,
          priority: p.priority ?? state.priority,
          projectId,
          newProject: p.project && !proj ? p.project : null,
          sectionId: projectId === state.projectId ? state.sectionId : null,
          labels: [...new Set([...state.labels, ...p.labels])],
        };
      };

      const chip = (kind, html, extra = '') => `<span class="qa-chip ${kind}">${html}<button type="button" data-remove="${kind}" ${extra} aria-label="ไม่ใช้">${icon('x', 12)}</button></span>`;
      const drawChips = () => {
        const v = compute();
        const proj = T.project(v.projectId);
        const due = T.dueInfo(v.date, v.time);
        const parts = [];
        const quick = days.some(([, d]) => d === v.date);
        daysEl.innerHTML = `${days.map(([label, d]) => `<button type="button" data-day="${d}" class="${v.date === d ? 'sel' : ''}" aria-pressed="${v.date === d}">${label}</button>`).join('')}
          <button type="button" data-tool="date" class="${v.date && !quick ? 'sel' : ''}">${icon('plan', 16)} ${v.date && !quick ? esc(T.dueInfo(v.date).label) : 'เลือกวัน'}</button>`;
        emojiBtn.innerHTML = state.icon ? esc(state.icon) : icon('smile', 22);
        // วันที่ตรงกับปุ่มด้านบนแล้ว ไม่ต้องขึ้นซ้ำ นอกจากมีเวลาด้วย
        if (due && v.time) parts.push(chip('date', `${icon('plan', 13)} ${esc(due.label)}`));
        if (v.recur) parts.push(chip('recur', `${icon('repeat', 13)} ${esc(T.recurLabel(v.recur))}`));
        if (v.priority < 4) parts.push(chip('priority', `<i class="pdot" style="background:${T.PRIORITIES[v.priority].color}"></i>${T.PRIORITIES[v.priority].name}`));
        if (v.newProject) parts.push(chip('project', `${icon('hash', 13)} สร้าง "${esc(v.newProject)}"`));
        else if (proj) parts.push(chip('project', `${esc(proj.icon || '')} ${esc(proj.name)}`));
        for (const l of v.labels) parts.push(chip('label', `@${esc(l)}`, `data-label="${esc(l)}"`));
        const life = store.get('lifeGoals', state.lifeGoalId)?.title || Life.area(state.areaId)?.name;
        if (life) parts.push(chip('life', `${icon('life', 13)} ${esc(life)}`));
        chipsEl.innerHTML = parts.join('');
      };

      input.oninput = drawChips;
      drawChips();

      chipsEl.onclick = (e) => {
        const btn = e.target.closest('[data-remove]');
        if (!btn) return;
        const { p } = compute();
        const kind = btn.dataset.remove;
        if (kind === 'date') {
          ignore.push(...p.raws.date, ...p.raws.time);
          state.date = null;
          state.time = null;
        } else if (kind === 'recur') {
          ignore.push(...p.raws.recur);
          state.recur = null;
        } else if (kind === 'priority') {
          ignore.push(...p.raws.priority);
          state.priority = 4;
        } else if (kind === 'project') {
          ignore.push(...p.raws.project);
          state.projectId = null;
          state.sectionId = null;
        } else if (kind === 'life') {
          state.areaId = '';
          state.lifeGoalId = '';
        } else if (kind === 'label') {
          const l = btn.dataset.label;
          ignore.push(...p.raws.labels.filter((r) => r === `@${l}`));
          state.labels = state.labels.filter((x) => x !== l);
        }
        drawChips();
        input.focus();
      };

      form.onclick = (e) => {
        const day = e.target.closest('[data-day]')?.dataset.day;
        const tool = e.target.closest('[data-tool]')?.dataset.tool;
        if (!day && !tool) return;
        const v = compute();
        if (day) {
          // วันที่พิมพ์ไว้ในข้อความถูกแทนด้วยปุ่มที่กด (กดซ้ำ = ไม่ระบุวัน) งานทำซ้ำเริ่มรอบแรกตั้งแต่วันที่กด
          for (const raw of [...v.p.raws.date, ...v.p.raws.recur]) input.value = input.value.replace(raw, '').replace(/\s{2,}/g, ' ');
          const off = v.date === day && !v.recur;
          Object.assign(state, { date: off ? null : v.recur ? T.firstOccurrence(v.recur, day) : day, time: off ? null : v.p.time ? null : state.time, recur: off ? null : v.recur });
          drawChips();
          return input.focus();
        }
        if (tool === 'icon')
          return pickEmoji({
            title: 'อิโมจิของงาน',
            remove: state.icon ? 'ไม่ใช้อิโมจิ' : '',
            onPick: (x) => {
              state.icon = x;
              drawChips();
              input.focus();
            },
          });
        if (tool === 'date')
          pickDate(v, (r) => {
            Object.assign(state, r);
            drawChips();
          });
        else if (tool === 'priority')
          pickPriority(v.priority, (n) => {
            state.priority = n;
            drawChips();
          });
        else if (tool === 'project')
          pickProject(v, (r) => {
            Object.assign(state, r);
            drawChips();
          });
        else if (tool === 'life')
          pickLife(state, (r) => {
            Object.assign(state, r);
            drawChips();
          });
        else if (tool === 'labels')
          pickLabels(v.labels, (labels) => {
            state.labels = labels;
            drawChips();
          });
      };

      form.onsubmit = (e) => {
        e.preventDefault();
        const v = compute();
        if (!v.title) {
          toast('พิมพ์ชื่องานก่อน');
          return input.focus();
        }
        let projectId = v.projectId;
        if (v.newProject) {
          projectId = store.put('projects', {
            name: v.newProject,
            icon: '📁',
            color: COLORS[T.projects().length % COLORS.length],
            order: T.projects().length,
            view: 'list',
          }).id;
        }
        store.put('tasks', {
          title: v.title,
          icon: state.icon,
          note: form.elements.note.value.trim(),
          date: v.date,
          time: v.date ? v.time : null,
          recur: v.date ? v.recur : null,
          priority: v.priority,
          projectId,
          sectionId: v.sectionId,
          labels: v.labels,
          areaId: state.areaId,
          lifeGoalId: state.lifeGoalId,
          done: false,
          order: T.nextOrder(),
          createdAt: Date.now(),
        });
        const due = T.dueInfo(v.date, v.time);
        toast(`เพิ่มแล้ว${due ? ` · ${due.label}` : ''}`);
        // พร้อมเพิ่มงานถัดไปทันที แบบ Todoist
        input.value = '';
        form.elements.note.value = '';
        state = fresh();
        ignore = [];
        drawChips();
        input.focus();
      };
    },
  });
}

// ---------- ตัวเลือกวันที่ / ความสำคัญ / โปรเจกต์ / ป้าย ----------

// วันที่เลือกบ่อย ใช้ทั้งตอนเพิ่มงานและเลื่อนวัน
function quickDays() {
  const t = today();
  const wd = weekday(t);
  // วันศุกร์: "พรุ่งนี้" คือเสาร์นี้อยู่แล้ว จึงเสนอวันอาทิตย์แทน / วันเสาร์อาทิตย์: เสาร์ถัดไป
  const sat = wd === 5 ? ['อาทิตย์นี้', addDays(t, 2)] : wd === 6 ? ['เสาร์หน้า', addDays(t, 7)] : wd === 0 ? ['เสาร์หน้า', addDays(t, 6)] : ['เสาร์นี้', addDays(t, 6 - wd)];
  return [['วันนี้', t], ['พรุ่งนี้', addDays(t, 1)], sat, ['สัปดาห์หน้า', addDays(weekStart(t), 7)]];
}

export function pickDate(cur, onPick, { allowRecur = true } = {}) {
  const t = today();
  const quick = [...quickDays(), ['ไม่มีวันที่', null]];
  const r = cur.recur;
  const base = cur.date || t;
  const presets = {
    daily: { kind: 'daily' },
    workdays: { kind: 'weekly', days: [1, 2, 3, 4, 5] },
    weekly: { kind: 'weekly', days: [weekday(base)] },
    monthly: { kind: 'monthly', day: Number(base.slice(8)) },
    yearly: { kind: 'yearly' },
  };
  const curKey = !r ? '' : Object.keys(presets).find((k) => T.recurLabel(presets[k]) === T.recurLabel(r)) || 'current';

  openSheet({
    title: 'กำหนดวัน',
    body: `<div class="form">
      <div class="date-quick">
        ${quick
          .map(
            ([label, d]) => `<button type="button" data-d="${d || ''}" class="${(cur.date || '') === (d || '') ? 'sel' : ''}">
              <span>${label}</span><small>${d ? `${TH_DAYS_SHORT[weekday(d)]} ${parseKey(d).getDate()}` : '—'}</small></button>`
          )
          .join('')}
      </div>
      <div class="field-row">
        <label class="field"><span>วันที่</span><input type="date" name="date" value="${cur.date || ''}"></label>
        <label class="field"><span>เวลา (ถ้ามี)</span><input type="time" name="time" value="${cur.time || ''}"></label>
      </div>
      ${
        allowRecur
          ? `<label class="field"><span>ทำซ้ำ</span>
              <select name="recur">
                <option value="">ไม่ทำซ้ำ</option>
                ${curKey === 'current' ? `<option value="current" selected>${esc(T.recurLabel(r))}</option>` : ''}
                ${Object.entries(presets).map(([k, v]) => `<option value="${k}" ${curKey === k ? 'selected' : ''}>${esc(T.recurLabel(v))}</option>`).join('')}
                <option value="custom">กำหนดเอง…</option>
              </select></label>
            <label class="field" data-custom hidden><span>พิมพ์รูปแบบ</span><input name="recurText" placeholder="เช่น ทุก 2 วัน, ทุกวันจันทร์และพฤหัส, ทุกวันที่ 15"></label>`
          : ''
      }
      <div class="sheet-actions"><button type="button" class="btn btn-primary grow" data-ok>ตกลง</button></div>
    </div>`,
    onMount(sheet, close) {
      const $ = (n) => sheet.querySelector(`[name=${n}]`);
      const recurSel = $('recur');
      const custom = sheet.querySelector('[data-custom]');
      if (recurSel) recurSel.onchange = () => (custom.hidden = recurSel.value !== 'custom');

      const readRecur = (date) => {
        if (!recurSel?.value) return null;
        if (recurSel.value === 'current') return r;
        if (recurSel.value === 'custom') return parseQuickAdd($('recurText').value).recur;
        const d = date || t;
        return { ...presets[recurSel.value], ...(recurSel.value === 'weekly' && { days: [weekday(d)] }), ...(recurSel.value === 'monthly' && { day: Number(d.slice(8)) }) };
      };
      // งานทำซ้ำ: เลื่อนวันกำหนดไปวันแรกที่ตรงรูปแบบ (เช่น ทุกจันทร์ แต่เลือกวันอังคาร -> จันทร์หน้า)
      const finish = (date) => {
        const recur = readRecur(date);
        if (recur) date = T.firstOccurrence(recur, date || t);
        onPick({ date: date || null, time: date ? $('time').value || null : null, recur: date ? recur : null });
        close();
      };
      sheet.querySelector('.date-quick').onclick = (e) => {
        const b = e.target.closest('[data-d]');
        if (b) finish(b.dataset.d || null);
      };
      sheet.querySelector('[data-ok]').onclick = () => finish($('date').value || null);
    },
  });
}

function pickPriority(cur, onPick) {
  openSheet({
    title: 'ความสำคัญ',
    body: `<div class="menu-list">${[1, 2, 3, 4]
      .map(
        (n) => `<button data-p="${n}"><span class="pflag" style="color:${T.PRIORITIES[n].color}">${icon('flag')}</span>
          ${T.PRIORITIES[n].name} · ${T.PRIORITIES[n].label}${n === cur ? ` <span class="muted">✓</span>` : ''}</button>`
      )
      .join('')}</div>`,
    onMount(sheet, close) {
      sheet.querySelector('.menu-list').onclick = (e) => {
        const b = e.target.closest('[data-p]');
        if (!b) return;
        onPick(Number(b.dataset.p));
        close();
      };
    },
  });
}

function pickProject(cur, onPick) {
  const sel = (pid, sid) => (cur.projectId || null) === pid && (cur.sectionId || null) === sid;
  openSheet({
    title: 'ย้ายไปที่',
    body: `<div class="menu-list">
      <button data-pid="" data-sid="">${icon('inbox')} Inbox ${sel(null, null) ? '<span class="muted">✓</span>' : ''}</button>
      ${T.projects()
        .map(
          (p) => `<button data-pid="${p.id}" data-sid=""><span class="pemoji">${esc(p.icon || '📁')}</span> ${esc(p.name)} ${sel(p.id, null) ? '<span class="muted">✓</span>' : ''}</button>
            ${T.sections(p.id)
              .map((s) => `<button class="indent" data-pid="${p.id}" data-sid="${s.id}">${icon('subtask', 16)} ${esc(s.name)} ${sel(p.id, s.id) ? '<span class="muted">✓</span>' : ''}</button>`)
              .join('')}`
        )
        .join('')}
    </div>`,
    onMount(sheet, close) {
      sheet.querySelector('.menu-list').onclick = (e) => {
        const b = e.target.closest('[data-pid]');
        if (!b) return;
        onPick({ projectId: b.dataset.pid || null, sectionId: b.dataset.sid || null });
        close();
      };
    },
  });
}

function pickLabels(cur, onPick) {
  const chosen = new Set(cur);
  const all = [...new Set([...T.allLabels().map(([l]) => l), ...cur])];
  openSheet({
    title: 'ป้ายกำกับ',
    body: `<form class="form" novalidate>
      <div class="chips" data-list>
        ${all.map((l) => `<label class="chip"><input type="checkbox" value="${esc(l)}" ${chosen.has(l) ? 'checked' : ''}><span>@${esc(l)}</span></label>`).join('') || '<p class="hint">ยังไม่มีป้าย</p>'}
      </div>
      <label class="field"><span>ป้ายใหม่</span><input name="newLabel" placeholder="เช่น ด่วน, โทร, ข้างนอก" maxlength="24" autocomplete="off"></label>
      <div class="sheet-actions"><button class="btn btn-primary grow">ตกลง</button></div>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      form.onsubmit = (e) => {
        e.preventDefault();
        const labels = [...form.querySelectorAll('[data-list] input:checked')].map((x) => x.value);
        for (const l of form.elements.newLabel.value.split(/[,\s]+/)) {
          const name = l.replace(/^@/, '').trim();
          if (name && !labels.includes(name)) labels.push(name);
        }
        onPick(labels);
        close();
      };
    },
  });
}

// ---------- รายละเอียดงาน (บันทึกทันทีที่แก้) ----------

export function openTask(t) {
  const where = () => {
    const p = T.project(t.projectId);
    const s = t.sectionId ? store.get('sections', t.sectionId) : null;
    return p ? `${p.icon || '📁'} ${p.name}${s ? ` / ${s.name}` : ''}` : 'Inbox';
  };
  openSheet({
    title: where(),
    guard: '[data-subform] input',
    body: '<div data-task></div>',
    onMount(sheet, close) {
      const box = sheet.querySelector('[data-task]');
      const draw = () => {
        t = store.get('tasks', t.id);
        if (!t) return close();
        sheet.querySelector('.sheet-head h2').textContent = where();
        const p = T.prio(t);
        const due = T.dueInfo(t.date, t.time);
        const subs = T.subtasks(t.id);
        const subsDone = subs.filter((s) => s.done).length;
        box.innerHTML = `
          <div class="td-head">
            <button class="tcheck p${p} ${t.done ? 'on' : ''}" data-a="toggle" aria-label="ทำเสร็จ">${icon('check', 14)}</button>
            <button class="qa-emoji" data-a="icon" aria-label="อิโมจิของงาน">${t.icon ? esc(t.icon) : icon('smile', 22)}</button>
            <input class="td-title" data-f="title" value="${esc(t.title)}" aria-label="ชื่องาน">
          </div>
          <textarea class="td-note" rows="2" data-f="note" placeholder="คำอธิบาย">${esc(t.note || '')}</textarea>
          <div class="td-props">
            <button class="td-prop" data-a="date">${icon('plan')}<span>วันที่</span>
              <b class="due ${due?.cls || ''}">${due ? esc(due.label) : 'ไม่มี'}${t.recur ? ` · ${esc(T.recurLabel(t.recur))}` : ''}</b></button>
            ${
              t.done || t.parentId || !t.date || t.date < today()
                ? ''
                : `<button class="td-prop" data-a="star" aria-pressed="${t.star === t.date}">${icon('star')}<span>เรื่องสำคัญ</span><b>${t.star === t.date ? '⭐ ปักไว้แล้ว' : 'ยังไม่ปัก'}</b></button>`
            }
            <button class="td-prop" data-a="priority"><span class="pflag" style="color:${T.PRIORITIES[p].color}">${icon('flag')}</span><span>ความสำคัญ</span>
              <b>${T.PRIORITIES[p].name} · ${T.PRIORITIES[p].label}</b></button>
            <button class="td-prop" data-a="project">${icon('hash')}<span>อยู่ใน</span><b>${esc(where())}</b></button>
            <button class="td-prop" data-a="labels">${icon('tag')}<span>ป้าย</span><b>${(t.labels || []).map((l) => `@${esc(l)}`).join(' ') || 'ไม่มี'}</b></button>
            ${t.parentId ? '' : `<button class="td-prop" data-a="life">${icon('life')}<span>เพื่ออะไร</span><b>${esc(store.get('lifeGoals', t.lifeGoalId)?.title || Life.area(Life.taskArea(t))?.name || 'ไม่ระบุ')}</b></button>`}
          </div>
          ${t.done || t.parentId ? '' : `<button class="btn btn-sm td-focus" data-a="focus">${icon('timer', 16)} จับเวลาทำงานนี้</button>`}
          ${t.done || !t.date ? '' : `<button class="btn btn-sm td-focus" data-a="ics">${icon('plan', 16)} ใส่ปฏิทินในเครื่อง</button>`}
          ${
            t.parentId
              ? ''
              : `<div class="section-label row-between"><span>งานย่อย</span><span class="muted">${subs.length ? `${subsDone}/${subs.length}` : ''}</span></div>
                ${subs.length ? progress(subsDone / subs.length) : ''}
                <div class="list card subs">
                  ${subs
                    .map(
                      (s) => `<div class="row sub-row ${s.done ? 'is-done' : ''}" data-sid="${s.id}">
                        <button class="tcheck p4 ${s.done ? 'on' : ''}" data-a="sub-toggle" aria-label="ทำเสร็จ">${icon('check', 12)}</button>
                        <input class="sub-title" value="${esc(s.title)}" data-sub-title aria-label="ชื่องานย่อย">
                        <button class="icon-btn sm" data-a="sub-del" aria-label="ลบงานย่อย">${icon('x', 16)}</button>
                      </div>`
                    )
                    .join('')}
                  <form class="add-sub" data-subform><span class="tcheck p4 ghost">${icon('plus', 12)}</span><input name="sub" placeholder="เพิ่มงานย่อย" autocomplete="off" enterkeyhint="done"></form>
                </div>`
          }
          <div class="sheet-actions td-foot">
            <span class="muted small grow">สร้างเมื่อ ${fmtDate(toKey(new Date(t.createdAt || Date.now())))}</span>
            <button class="btn btn-danger-ghost" data-a="delete">${icon('trash', 18)} ลบ</button>
          </div>`;
      };
      draw();

      box.addEventListener('change', (e) => {
        const f = e.target.dataset.f;
        if (f === 'title') {
          const v = e.target.value.trim();
          if (v) store.patch('tasks', t.id, { title: v });
          else e.target.value = t.title;
        } else if (f === 'note') store.patch('tasks', t.id, { note: e.target.value.trim() });
        else if (e.target.matches('[data-sub-title]')) {
          const sid = e.target.closest('[data-sid]').dataset.sid;
          const v = e.target.value.trim();
          if (v) store.patch('tasks', sid, { title: v });
        }
      });
      box.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && e.target.matches('.td-title, [data-sub-title]')) e.target.blur();
      });
      box.addEventListener('submit', (e) => {
        e.preventDefault();
        const input = e.target.elements.sub;
        const title = input.value.trim();
        if (!title) return;
        store.put('tasks', { title, parentId: t.id, projectId: t.projectId || null, priority: 4, labels: [], done: false, order: T.nextOrder(), createdAt: Date.now() });
        draw();
        box.querySelector('[data-subform] input').focus();
      });
      box.addEventListener('click', async (e) => {
        const a = e.target.closest('[data-a]')?.dataset.a;
        if (!a) return;
        const sid = e.target.closest('[data-sid]')?.dataset.sid;
        if (a === 'toggle') {
          toggleTask(t);
          return draw();
        }
        if (a === 'sub-toggle') {
          const s = store.get('tasks', sid);
          if (s.done) T.uncomplete(s);
          else T.complete(s);
          return draw();
        }
        if (a === 'sub-del') {
          store.remove('tasks', sid);
          return draw();
        }
        if (a === 'date') return pickDate(t, (v) => (store.patch('tasks', t.id, v), draw()));
        if (a === 'icon')
          return pickEmoji({ title: 'อิโมจิของงาน', remove: t.icon ? 'ไม่ใช้อิโมจิ' : '', onPick: (x) => (store.patch('tasks', t.id, { icon: x }), draw()) });
        if (a === 'star') {
          const on = t.star === t.date;
          if (!on && T.starsOn(t.date).length >= T.MAX_STARS) return toast(`วันนั้นปักครบ ${T.MAX_STARS} เรื่องแล้ว`);
          store.patch('tasks', t.id, { star: on ? null : t.date });
          return draw();
        }
        if (a === 'priority') return pickPriority(T.prio(t), (priority) => (store.patch('tasks', t.id, { priority }), draw()));
        if (a === 'project')
          return pickProject(t, (v) => {
            store.batch(() => {
              store.patch('tasks', t.id, v);
              for (const s of T.subtasks(t.id)) store.patch('tasks', s.id, { projectId: v.projectId });
            });
            draw();
          });
        if (a === 'life') return pickLife(t, (v) => (store.patch('tasks', t.id, v), draw()));
        if (a === 'ics') {
          downloadTaskIcs(t);
          return toast(t.time ? 'เปิดไฟล์เพื่อเพิ่มนัด ปฏิทินจะเตือนตามเวลา' : 'เพิ่มเป็นนัดทั้งวัน (ใส่เวลาถ้าอยากให้เตือน)');
        }
        if (a === 'focus') {
          close();
          return openFocus(t.id);
        }
        if (a === 'labels') return pickLabels(t.labels || [], (labels) => (store.patch('tasks', t.id, { labels }), draw()));
        if (a === 'delete') {
          const n = T.subtasks(t.id).length;
          if (!(await confirmBox(`ลบงาน "${t.title}"${n ? ` และงานย่อย ${n} รายการ` : ''}?`, { ok: 'ลบ', danger: true }))) return;
          T.removeTask(t);
          close();
          toast('ลบแล้ว');
        }
      });
    },
  });
}

// ---------- โปรเจกต์และหมวด ----------

const PROJECT_ICONS = ['📁', '💼', '🏠', '📚', '🎯', '💡', '🛒', '✈️', '💰', '❤️', '🏃', '🎨', '🧑‍💻', '🍳', '🎓', '🌱'];

function editProject(p) {
  const isNew = !p;
  p ??= { name: '', icon: '📁', color: COLORS[T.projects().length % COLORS.length], view: 'list' };
  openSheet({
    title: isNew ? 'เพิ่มโปรเจกต์' : 'แก้ไขโปรเจกต์',
    body: `<form class="form" novalidate>
      <label class="field"><span>ชื่อโปรเจกต์</span><input name="name" value="${esc(p.name)}" maxlength="40" placeholder="เช่น ทริปญี่ปุ่น, ย้ายบ้าน" autofocus></label>
      <div class="field"><span>ไอคอน</span>
        <div class="emoji-pick inline">${PROJECT_ICONS.map((e) => `<label><input type="radio" name="icon" value="${e}" ${e === p.icon ? 'checked' : ''}><span>${e}</span></label>`).join('')}</div>
      </div>
      <label class="field"><span>อยู่ด้านไหนของชีวิต</span>${areaSelect('areaId', p.id ? Life.projectArea(p.id) : '')}</label>
      <div class="field"><span>สี</span>${colorPicker(COLORS, p.color)}</div>
      <div class="sheet-actions">
        ${isNew ? '' : `<button type="button" class="btn btn-danger-ghost" data-delete>${icon('trash', 18)} ลบ</button>`}
        <button class="btn btn-primary grow">บันทึก</button>
      </div>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      form.onsubmit = (e) => {
        e.preventDefault();
        const name = form.elements.name.value.trim();
        if (!name) return form.elements.name.focus();
        const id = p.id || uid();
        // โปรเจกต์ใหม่: เปิดหน้าโปรเจกต์นั้นเลย (ตั้งค่าก่อนบันทึก หน้าจอจะวาดใหม่หลังบันทึก)
        if (isNew) {
          tab = 'projects';
          openProjectId = id;
          openLabel = null;
        }
        store.put('projects', { ...p, id, name, icon: form.elements.icon.value || '📁', color: form.elements.color.value, areaId: form.elements.areaId.value, order: p.order ?? T.projects().length });
        close();
      };
      sheet.querySelector('[data-delete]')?.addEventListener('click', async () => {
        const n = T.openCount(p.id);
        if (!(await confirmBox(`ลบโปรเจกต์ "${p.name}"?${n ? ` งาน ${n} รายการจะย้ายไป Inbox` : ''}`, { ok: 'ลบ', danger: true }))) return;
        deleteProject(p);
        close();
      });
    },
  });
}

function deleteProject(p) {
  store.batch(() => {
    for (const t of store.all('tasks')) if (t.projectId === p.id) store.patch('tasks', t.id, { projectId: null, sectionId: null });
    for (const s of T.sections(p.id)) store.remove('sections', s.id);
    store.remove('projects', p.id);
  });
  openProjectId = null;
  toast('ลบโปรเจกต์แล้ว');
}

function projectMenu(p) {
  openSheet({
    title: `${p.icon || '📁'} ${p.name}`,
    body: `<div class="menu-list">
      <button data-m="edit">${icon('edit')} แก้ไขชื่อ ไอคอน สี</button>
      <button data-m="section">${icon('plus')} เพิ่มเฟส</button>
      <button data-m="delete" class="danger">${icon('trash')} ลบโปรเจกต์</button>
    </div>`,
    onMount(sheet, close) {
      sheet.querySelector('.menu-list').onclick = async (e) => {
        const m = e.target.closest('[data-m]')?.dataset.m;
        if (!m) return;
        close();
        if (m === 'edit') editProject(p);
        else if (m === 'section') editSection({ projectId: p.id });
        else if (await confirmBox(`ลบโปรเจกต์ "${p.name}"? งานที่ยังไม่เสร็จจะย้ายไป Inbox`, { ok: 'ลบ', danger: true })) deleteProject(p);
      };
    },
  });
}

function editSection(s) {
  const isNew = !s.id;
  openSheet({
    title: isNew ? 'เพิ่มเฟส' : 'แก้ไขเฟส',
    body: `<form class="form" novalidate>
      <label class="field"><span>ชื่อเฟส</span><input name="name" value="${esc(s.name || '')}" maxlength="40" placeholder="เช่น เตรียมข้อมูล, ลงมือทำ, ตรวจและส่ง" autofocus></label>
      <div class="field-row">
        <label class="field"><span>วันเริ่ม</span><input type="date" name="start" value="${s.start || ''}"></label>
        <label class="field"><span>วันจบ</span><input type="date" name="end" value="${s.end || ''}"></label>
      </div>
      <div class="sheet-actions"><button class="btn btn-primary grow">บันทึก</button></div>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      form.onsubmit = (e) => {
        e.preventDefault();
        const name = form.elements.name.value.trim();
        if (!name) return form.elements.name.focus();
        const start = form.elements.start.value || null;
        const end = form.elements.end.value || null;
        if (start && end && end < start) return toast('วันจบต้องไม่ก่อนวันเริ่ม');
        store.put('sections', { ...s, name, start, end, order: s.order ?? T.sections(s.projectId).length });
        close();
      };
    },
  });
}

function sectionMenu(s) {
  openSheet({
    title: s.name,
    body: `<div class="menu-list">
      <button data-m="edit">${icon('edit')} แก้ชื่อและวันที่</button>
      <button data-m="delete" class="danger">${icon('trash')} ลบเฟส</button>
    </div>`,
    onMount(sheet, close) {
      sheet.querySelector('.menu-list').onclick = async (e) => {
        const m = e.target.closest('[data-m]')?.dataset.m;
        if (!m) return;
        close();
        if (m === 'edit') return editSection(s);
        if (!(await confirmBox(`ลบเฟส "${s.name}"? งานในเฟสนี้จะย้ายไป "ทั่วไป"`, { ok: 'ลบ', danger: true }))) return;
        store.batch(() => {
          for (const t of store.all('tasks')) if (t.sectionId === s.id) store.patch('tasks', t.id, { sectionId: null });
          store.remove('sections', s.id);
        });
      };
    },
  });
}

// ---------- ความคืบหน้า + ประวัติงานที่เสร็จ ----------

function openStats() {
  openSheet({
    title: 'ความคืบหน้า',
    guard: false,
    body: '<div data-stats></div>',
    onMount(sheet) {
      const box = sheet.querySelector('[data-stats]');
      const draw = () => {
        const t = today();
        const g = T.goals();
        const counts = T.completedCounts();
        const todayN = counts.get(t) || 0;
        const days = Array.from({ length: 7 }, (_, i) => addDays(t, i - 6));
        const max = Math.max(g.daily, ...days.map((d) => counts.get(d) || 0), 1);
        const total = store.all('taskLog').length;
        const history = [];
        for (let i = 0; i < 14; i++) {
          const d = addDays(t, -i);
          const logs = T.doneTasksOn(d);
          if (logs.length) history.push([d, logs]);
        }
        box.innerHTML = `
          <div class="ring-card">
            ${ring(todayN / g.daily, 'var(--accent)', 'วันนี้')}
            <div class="kv">
              <div><span>วันนี้</span><b>${todayN}/${g.daily} งาน</b></div>
              <div><span>สัปดาห์นี้</span><b>${T.weekDone()}/${g.weekly} งาน</b></div>
              <div><span>ถึงเป้าติดกัน</span><b>${T.goalStreak()} วัน</b></div>
              <div><span>ทำเสร็จทั้งหมด</span><b>${total} งาน</b></div>
            </div>
          </div>
          <div class="bars task-bars">
            ${days
              .map((d) => {
                const n = counts.get(d) || 0;
                return `<div class="bar-col ${d === t ? 'today' : ''}">
                  <span class="bar-num">${n || ''}</span>
                  <div class="bar ${n >= g.daily ? 'hit' : ''}"><span style="height:${Math.round((n / max) * 100)}%"></span></div>
                  <span class="bar-label">${TH_DAYS_SHORT[weekday(d)]}<br>${parseKey(d).getDate()}</span>
                </div>`;
              })
              .join('')}
          </div>
          <div class="field-row goal-fields">
            <label class="field"><span>เป้าต่อวัน (งาน)</span><input type="number" inputmode="numeric" min="1" max="99" data-goal="dailyGoal" value="${g.daily}"></label>
            <label class="field"><span>เป้าต่อสัปดาห์ (งาน)</span><input type="number" inputmode="numeric" min="1" max="500" data-goal="weeklyGoal" value="${g.weekly}"></label>
          </div>
          <h3 class="section-label">งานที่เสร็จ 14 วันล่าสุด</h3>
          ${
            history.length
              ? history
                  .map(
                    ([d, logs]) => `<div class="day-head"><b>${d === t ? 'วันนี้' : d === addDays(t, -1) ? 'เมื่อวาน' : `วัน${TH_DAYS[weekday(d)]} ${fmtDate(d)}`}</b> <span class="muted">${logs.length} งาน</span></div>
                    <div class="list card">${logs
                      .map((l) => {
                        const p = T.project(l.projectId);
                        return `<div class="row done-row"><span class="tcheck on">${icon('check', 12)}</span>
                          <span class="row-text"><span class="t-title">${esc(l.title)}</span>${p ? `<span class="t-meta"><span class="proj"><i style="background:${p.color}"></i>${esc(p.name)}</span></span>` : ''}</span></div>`;
                      })
                      .join('')}</div>`
                  )
                  .join('')
              : emptyState('ยังไม่มีงานที่ทำเสร็จ')
          }`;
      };
      draw();
      box.addEventListener('change', (e) => {
        const key = e.target.dataset.goal;
        if (!key) return;
        const v = Math.max(1, parseInt(e.target.value, 10) || 1);
        store.setSettings({ [key]: v });
        draw();
      });
    },
  });
}
