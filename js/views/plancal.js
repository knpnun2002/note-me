// ปฏิทินงานรายเดือนในหน้าแพลน (รายวันและรายสัปดาห์อยู่ในแถบ 7 วันของแท็บวันนี้)

import * as T from '../tasks.js';
import * as Life from '../life.js';
import { esc, today, addDays, addMonths, monthOf, daysInMonth, weekStart, weekday, parseKey, pad, fmtDate, fmtMonth, TH_DAYS, TH_DAYS_SHORT, TH_MONTHS_SHORT } from '../utils.js';
import { icon } from '../ui.js';
import { taskList, overdueBar } from './plan.js';

let sel = today();

export const calendarDate = () => (sel < today() ? today() : sel);

const colorOf = (t) => Life.area(Life.taskArea(t))?.color || '#94a3b8';

// งานในแต่ละวันของช่วง from–to: งานจริง และรอบถัดๆ ไปของงานทำซ้ำ (ghost)
export function tasksBetween(from, to) {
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
  <i class="dot" style="background:${colorOf(t)}"></i><span class="row-text"><span class="t-title">${t.icon ? `${esc(t.icon)} ` : ''}${esc(t.title)}</span>
  <span class="t-meta"><span>${icon('repeat', 12)} ${t.time ? `${t.time} · ` : ''}${esc(T.recurLabel(t.recur))}</span></span></span></button></div>`;

export const ghostList = (ghosts) => (ghosts.length ? `<div class="list card tc-ghosts">${ghosts.map(ghostRow).join('')}</div>` : '');

const dayTitle = (d) => {
  const t = today();
  const rel = d === t ? ' · วันนี้' : d === addDays(t, 1) ? ' · พรุ่งนี้' : '';
  return `<b>${parseKey(d).getDate()} ${TH_MONTHS_SHORT[parseKey(d).getMonth()]}</b> <span class="muted">วัน${TH_DAYS[weekday(d)]}${rel}</span>`;
};

const doneBlock = (d) => {
  const logs = T.doneTasksOn(d);
  return logs.length
    ? `<h3 class="section-label">เสร็จแล้ว (${logs.length})</h3><div class="list card">${logs
        .map((l) => `<div class="row done-row"><span class="tcheck on">${icon('check', 12)}</span><span class="row-text"><span class="t-title">${esc(l.title)}</span></span></div>`)
        .join('')}</div>`
    : '';
};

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
            <span class="tc-names">${list.slice(0, 2).map((x) => `<em style="--c:${colorOf(x)}">${x.icon ? `${esc(x.icon)} ` : ''}${esc(x.title)}</em>`).join('')}</span>
          </button>`;
        })
        .join('')}
    </div>
    ${legend(cells.flatMap((d) => [...get(d).tasks, ...get(d).ghosts]))}
    <div class="day-head">${dayTitle(sel)}</div>
    ${sel === t ? overdueBar() : ''}
    ${taskList(tasks, { showDate: false, sortable: true }, { date: sel })}${ghostList(ghosts)}
    ${doneBlock(sel)}`;
}

function legend(tasks) {
  const areas = new Map(tasks.map((t) => Life.area(Life.taskArea(t))).filter(Boolean).map((a) => [a.id, a]));
  return areas.size ? `<div class="cal-legend">${[...areas.values()].map((a) => `<span><i class="dot" style="background:${a.color}"></i>${esc(a.name)}</span>`).join('')}</div>` : '';
}

// ---------- รวม ----------

export function viewCalendar() {
  const month = monthOf(sel);
  const from = weekStart(`${month}-01`);
  const to = addDays(weekStart(`${month}-${pad(daysInMonth(month))}`), 6);
  return `
    <div class="nav-row">
      <button class="icon-btn" data-act="tc-nav" data-d="-1" aria-label="เดือนก่อน">${icon('left')}</button>
      <button class="link" data-act="tc-nav" data-d="0" title="กลับมาวันนี้">${fmtMonth(month)}</button>
      <button class="icon-btn" data-act="tc-nav" data-d="1" aria-label="เดือนถัดไป">${icon('right')}</button>
    </div>
    ${monthView(tasksBetween(from, to), from, to)}`;
}

// คืน true ถ้าต้องวาดหน้าใหม่
export function calendarAction(act, el) {
  if (act === 'tc-pick') sel = el.dataset.date;
  else if (act === 'tc-nav') {
    const m = addMonths(monthOf(sel), Number(el.dataset.d));
    sel = !Number(el.dataset.d) || m === monthOf(today()) ? today() : `${m}-01`;
  } else return false;
  return true;
}
