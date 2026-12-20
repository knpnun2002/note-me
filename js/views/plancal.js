// ปฏิทินงานในหน้าแพลน: วัน (เส้นเวลา) / สัปดาห์ / เดือน

import * as T from '../tasks.js';
import * as Life from '../life.js';
import { esc, today, addDays, addMonths, monthOf, daysInMonth, weekStart, weekday, parseKey, pad, fmtDate, fmtMonth, TH_DAYS, TH_DAYS_SHORT, TH_MONTHS_SHORT } from '../utils.js';
import { icon } from '../ui.js';
import { taskList, addRow } from './plan.js';

const MODES = { day: 'วัน', week: 'สัปดาห์', month: 'เดือน' };
let mode = 'month';
let sel = today();

export const calendarDate = () => sel;

const colorOf = (t) => Life.area(Life.taskArea(t))?.color || '#94a3b8';

// งานในแต่ละวันของช่วง from–to: งานจริง และรอบถัดๆ ไปของงานทำซ้ำ (ghost)
function between(from, to) {
  const days = new Map();
  const at = (d) => days.get(d) || days.set(d, { tasks: [], ghosts: [] }).get(d);
  for (let d = from; d <= to; d = addDays(d, 1)) for (const t of T.tasksOn(d)) at(d).tasks.push(t);
  for (const t of T.recurringTasks()) {
    let d = t.date;
    for (let i = 0; i < 1000 && d <= to; i++) {
      d = T.nextOccurrence(t.recur, d, d);
      if (d >= from && d <= to && d > today()) at(d).ghosts.push(t);
    }
  }
  for (const v of days.values()) v.ghosts.sort(T.byTimeThenOrder);
  return (d) => days.get(d) || { tasks: [], ghosts: [] };
}

const ghostRow = (t) => `<div class="row tc-ghost" data-id="${t.id}"><button class="row-main" data-act="open">
  <i class="dot" style="background:${colorOf(t)}"></i><span class="row-text"><span class="t-title">${esc(t.title)}</span>
  <span class="t-meta"><span>${icon('repeat', 12)} ${t.time ? `${t.time} · ` : ''}${esc(T.recurLabel(t.recur))}</span></span></span></button></div>`;

const ghostList = (ghosts) => (ghosts.length ? `<div class="list card tc-ghosts">${ghosts.map(ghostRow).join('')}</div>` : '');

const dayTitle = (d) => {
  const t = today();
  const rel = d === t ? ' · วันนี้' : d === addDays(t, 1) ? ' · พรุ่งนี้' : '';
  return `<b>${parseKey(d).getDate()} ${TH_MONTHS_SHORT[parseKey(d).getMonth()]}</b> <span class="muted">วัน${TH_DAYS[weekday(d)]}${rel}</span>`;
};

function overdueBlock() {
  const list = T.overdueTasks();
  return list.length ? `<h3 class="section-label neg">เลยกำหนด (${list.length})</h3>${taskList(list, {})}` : '';
}

const doneBlock = (d) => {
  const logs = T.doneTasksOn(d);
  return logs.length
    ? `<h3 class="section-label">เสร็จแล้ว (${logs.length})</h3><div class="list card">${logs
        .map((l) => `<div class="row done-row"><span class="tcheck on">${icon('check', 12)}</span><span class="row-text"><span class="t-title">${esc(l.title)}</span></span></div>`)
        .join('')}</div>`
    : '';
};

// ---------- วัน ----------

function dayView(get) {
  const { tasks, ghosts } = get(sel);
  const all = [...tasks.map((t) => ({ t })), ...ghosts.map((t) => ({ t, ghost: true }))];
  const loose = all.filter((x) => !x.t.time);
  const timed = all.filter((x) => x.t.time).sort((a, b) => a.t.time.localeCompare(b.t.time));
  const hours = timed.map((x) => Number(x.t.time.slice(0, 2)));
  const first = Math.min(7, ...hours);
  const last = Math.max(21, ...hours);
  const item = ({ t, ghost }) => `<div class="tc-event ${ghost ? 'ghost' : ''}" data-id="${t.id}" style="--c:${colorOf(t)}">
    ${ghost ? '' : `<button class="tcheck p${T.prio(t)}" data-act="toggle" aria-label="ทำเสร็จ">${icon('check', 12)}</button>`}
    <button class="tc-event-main" data-act="open"><b>${esc(t.title)}</b><span>${t.time}${ghost || t.recur ? ` ${icon('repeat', 11)}` : ''}</span></button></div>`;

  return `
    <div class="day-head">${dayTitle(sel)}</div>
    ${sel === today() ? overdueBlock() : ''}
    <h3 class="section-label">ทั้งวัน</h3>
    ${taskList(loose.filter((x) => !x.ghost).map((x) => x.t), { showDate: false, sortable: true }, { date: sel })}
    ${ghostList(loose.filter((x) => x.ghost).map((x) => x.t))}
    <h3 class="section-label">เส้นเวลา</h3>
    <div class="card tc-timeline">
      ${Array.from({ length: last - first + 1 }, (_, i) => {
        const h = first + i;
        const hh = `${pad(h)}:00`;
        return `<div class="tc-hour">
          <button class="tc-time" data-act="quick" data-ctx="${esc(JSON.stringify({ date: sel, time: hh }))}" aria-label="เพิ่มงานเวลา ${hh}">${hh}</button>
          <div class="tc-slot">${timed.filter((x) => Number(x.t.time.slice(0, 2)) === h).map(item).join('')}</div></div>`;
      }).join('')}
    </div>
    ${doneBlock(sel)}`;
}

// ---------- สัปดาห์ ----------

function weekView(get, ws) {
  const t = today();
  return `
    <div class="up-strip">
      ${Array.from({ length: 7 }, (_, i) => {
        const d = addDays(ws, i);
        const { tasks, ghosts } = get(d);
        return `<button class="day-pill ${d === t ? 'today' : ''}" data-act="tc-jump" data-date="${d}">
          <span class="dow">${TH_DAYS_SHORT[weekday(d)]}</span><span class="num">${parseKey(d).getDate()}</span>
          <span class="dot" style="opacity:${tasks.length + ghosts.length ? 1 : 0}"></span></button>`;
      }).join('')}
    </div>
    ${ws <= t && t <= addDays(ws, 6) && ws < t ? overdueBlock() : ''}
    ${Array.from({ length: 7 }, (_, i) => {
      const d = addDays(ws, i);
      const { tasks, ghosts } = get(d);
      // วันที่ผ่านไปแล้วและไม่มีงานค้าง ไม่ต้องแสดง (งานค้างรวมอยู่ด้านบนแล้ว)
      if (d < t && ws <= t && t <= addDays(ws, 6)) return '';
      return `<div class="day-head" id="day-${d}">${dayTitle(d)}</div>
        ${taskList(tasks, { showDate: false, sortable: true }, { date: d })}${ghostList(ghosts)}`;
    }).join('')}`;
}

// ---------- เดือน ----------

function monthView(get, start, end) {
  const t = today();
  const month = monthOf(sel);
  const cells = [];
  for (let d = start; d <= end; d = addDays(d, 1)) cells.push(d);
  const { tasks, ghosts } = get(sel);
  return `
    <div class="card tc-month">
      ${cells.slice(0, 7).map((d) => `<span class="tc-dow">${TH_DAYS_SHORT[weekday(d)]}</span>`).join('')}
      ${cells
        .map((d) => {
          const day = get(d);
          const list = [...day.tasks, ...day.ghosts];
          const done = T.doneTasksOn(d).length;
          return `<button class="tc-cell ${monthOf(d) === month ? '' : 'other'} ${d === t ? 'today' : ''} ${d === sel ? 'sel' : ''}" data-act="tc-pick" data-date="${d}"
            aria-label="${fmtDate(d)} ${list.length} งาน" aria-pressed="${d === sel}">
            <span class="num">${parseKey(d).getDate()}</span>
            <span class="tc-dots">${list.slice(0, 3).map((x) => `<i style="background:${colorOf(x)}"></i>`).join('')}${list.length > 3 ? `<small>+${list.length - 3}</small>` : ''}${!list.length && done ? icon('check', 10) : ''}</span>
            <span class="tc-names">${list.slice(0, 2).map((x) => `<em style="--c:${colorOf(x)}">${esc(x.title)}</em>`).join('')}</span>
          </button>`;
        })
        .join('')}
    </div>
    ${legend(cells.flatMap((d) => [...get(d).tasks, ...get(d).ghosts]))}
    <div class="day-head">${dayTitle(sel)}</div>
    ${sel === t ? overdueBlock() : ''}
    ${taskList(tasks, { showDate: false, sortable: true }, { date: sel })}${ghostList(ghosts)}
    ${doneBlock(sel)}`;
}

function legend(tasks) {
  const areas = new Map(tasks.map((t) => Life.area(Life.taskArea(t))).filter(Boolean).map((a) => [a.id, a]));
  return areas.size ? `<div class="cal-legend">${[...areas.values()].map((a) => `<span><i class="dot" style="background:${a.color}"></i>${esc(a.name)}</span>`).join('')}</div>` : '';
}

// ---------- รวม ----------

export function viewCalendar() {
  const ws = weekStart(sel);
  const month = monthOf(sel);
  let from = sel;
  let to = sel;
  let label = sel === today() ? `วันนี้ ${fmtDate(sel)}` : fmtDate(sel);
  if (mode === 'week') {
    from = ws;
    to = addDays(ws, 6);
    const a = parseKey(from);
    const b = parseKey(to);
    label = `${a.getDate()} ${TH_MONTHS_SHORT[a.getMonth()]} – ${b.getDate()} ${TH_MONTHS_SHORT[b.getMonth()]}`;
  } else if (mode === 'month') {
    from = weekStart(`${month}-01`);
    to = addDays(weekStart(`${month}-${pad(daysInMonth(month))}`), 6);
    label = fmtMonth(month);
  }
  const get = between(from, to);
  return `
    <div class="tc-bar">
      <div class="tc-modes" role="group" aria-label="มุมมองปฏิทิน">
        ${Object.entries(MODES).map(([k, v]) => `<button class="${k === mode ? 'sel' : ''}" aria-pressed="${k === mode}" data-act="tc-mode" data-mode="${k}">${v}</button>`).join('')}
      </div>
    </div>
    <div class="nav-row">
      <button class="icon-btn" data-act="tc-nav" data-d="-1" aria-label="ก่อนหน้า">${icon('left')}</button>
      <button class="link" data-act="tc-nav" data-d="0">${label}</button>
      <button class="icon-btn" data-act="tc-nav" data-d="1" aria-label="ถัดไป">${icon('right')}</button>
    </div>
    ${mode === 'day' ? dayView(get) : mode === 'week' ? weekView(get, ws) : monthView(get, from, to)}`;
}

// คืน true ถ้าต้องวาดหน้าใหม่
export function calendarAction(act, el, root) {
  if (act === 'tc-mode') mode = el.dataset.mode;
  else if (act === 'tc-pick') sel = el.dataset.date;
  else if (act === 'tc-nav') {
    const d = Number(el.dataset.d);
    if (!d) sel = today();
    else if (mode === 'month') {
      const m = addMonths(monthOf(sel), d);
      sel = m === monthOf(today()) ? today() : `${m}-01`;
    } else sel = addDays(sel, d * (mode === 'week' ? 7 : 1));
  } else if (act === 'tc-jump') {
    root.querySelector(`#day-${el.dataset.date}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return false;
  } else return false;
  return true;
}
