// ชีวิต 6 ด้านและเป้าหมายชีวิต คำนวณจากข้อมูลที่มีในแอป
// area:     { name, icon, color, order }
// lifeGoal: { title, why, areaId, deadline, steps: [{ id, text, done, taskId? }], savingGoalId, done, createdAt }
// กิจวัตร งาน และโปรเจกต์ ผูกด้วย areaId / lifeGoalId ในตัวเอง

import * as store from './store.js';
import * as L from './logic.js';
import { today, addDays, toKey } from './utils.js';

export const WINDOW = 14; // วันย้อนหลังที่ใช้ดูว่าแต่ละด้านเป็นยังไง

export const areas = () => store.all('areas').sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
export const area = (id) => (id ? store.get('areas', id) : null);

const PROJECT_AREA = { p_work: 'a_work', p_study: 'a_learn' };
export function projectArea(pid) {
  const p = pid && store.get('projects', pid);
  return p ? p.areaId ?? PROJECT_AREA[p.id] ?? '' : '';
}
const goalArea = (id) => (id && store.get('lifeGoals', id)?.areaId) || '';
export const taskArea = (t) => t?.areaId || goalArea(t?.lifeGoalId) || projectArea(t?.projectId);
export const habitArea = (h) => h.areaId || goalArea(h.lifeGoalId);
const subjectArea = (id) => store.get('subjects', id)?.areaId || 'a_learn';
const sessionArea = (s) => (s.kind === 'study' ? subjectArea(s.subjectId) : taskArea(store.get('tasks', s.taskId)));

export const unsortedHabits = () => L.activeHabits().filter((h) => !area(habitArea(h)));

export function habitRate(habits, from, to) {
  let done = 0;
  let due = 0;
  for (const h of habits) {
    const s = L.periodStats(h, from, to);
    done += s.done;
    due += s.due;
  }
  return due ? Math.min(1, done / due) : null;
}

export function areaStats(id, to = today(), days = WINDOW) {
  const from = addDays(to, 1 - days);
  const inRange = (d) => d >= from && d <= to;
  const habits = L.activeHabits().filter((h) => habitArea(h) === id);
  const habitDone = habits.reduce((n, h) => n + L.doneCount(h, from, to), 0);
  const tasks = store.all('taskLog').filter((l) => inRange(l.date) && (taskArea(store.get('tasks', l.taskId)) || projectArea(l.projectId)) === id).length;
  const sessions = store.all('sessions').filter((s) => inRange(s.date) && sessionArea(s) === id);
  const notes = store.all('knowledge').filter((n) => inRange(n.date) && subjectArea(n.subjectId) === id).length;
  const savings = id === 'a_money' ? store.all('goals').reduce((n, g) => n + (g.history || []).filter((h) => !h.adjust && h.amount > 0 && inRange(h.date)).length, 0) : 0;
  const goals = lifeGoals().filter((g) => g.areaId === id);
  const rate = habitRate(habits, from, to);
  const activity = habitDone + tasks + sessions.length + notes + savings;
  let state;
  if (!habits.length && !goals.length && !activity) state = 'empty';
  // เพิ่งตั้งกิจวัตรหรือเป้าหมายไม่ถึง 14 วัน ยังบอกไม่ได้ว่าเงียบไป
  else if (!activity) state = habits.some((h) => L.habitStart(h) <= from) || goals.some((g) => toKey(new Date(g.createdAt)) <= from) ? 'cold' : 'new';
  else if (rate == null) state = 'active';
  else state = rate >= 0.7 ? 'good' : rate >= 0.4 ? 'ok' : 'low';
  return { habits, habitDone, tasks, sessions, notes, savings, goals, rate, activity, state };
}

export const STATES = {
  empty: ['ยังไม่มีอะไรในด้านนี้', 'muted'],
  new: ['เพิ่งเริ่ม', 'muted'],
  cold: [`เงียบมา ${WINDOW} วัน`, 'bad'],
  low: ['ต้องใส่ใจเพิ่ม', 'warn'],
  ok: ['พอใช้', 'mid'],
  active: ['มีความเคลื่อนไหว', 'mid'],
  good: ['ไปได้ดี', 'good'],
};

// ---------- เป้าหมายชีวิต ----------

export const lifeGoals = () => store.all('lifeGoals').sort((a, b) => !!a.done - !!b.done || (a.deadline || '9999').localeCompare(b.deadline || '9999') || (a.createdAt || 0) - (b.createdAt || 0));

// ขั้นย่อยที่ส่งไปแพลนแล้ว ถือว่าเสร็จเมื่องานนั้นเสร็จ
export const stepDone = (s) => !!s.done || !!(s.taskId && store.get('tasks', s.taskId)?.done);

export function goalProgress(g) {
  const steps = g.steps || [];
  const stepTasks = new Set(steps.map((s) => s.taskId).filter(Boolean));
  const tasks = store.all('tasks').filter((t) => t.lifeGoalId === g.id && !t.parentId && !stepTasks.has(t.id));
  const habits = L.activeHabits().filter((h) => h.lifeGoalId === g.id);
  const saving = g.savingGoalId ? store.get('goals', g.savingGoalId) : null;
  const total = steps.length + tasks.filter((t) => !t.recur).length;
  const done = steps.filter(stepDone).length + tasks.filter((t) => !t.recur && t.done).length;
  const parts = [];
  if (total) parts.push(done / total);
  if (saving) parts.push(L.goalInfo(saving).pct);
  const pct = g.done ? 1 : parts.length ? parts.reduce((a, b) => a + b, 0) / parts.length : null;
  return { total, done, tasks, habits, saving, pct };
}
