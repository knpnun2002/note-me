// ตัวจับเวลาเรียน/โฟกัส เก็บเวลาเริ่มไว้ในเครื่องนี้ ปิดแอปหรือสลับไปแอปอื่นเวลาก็ยังเดินต่อ
// { kind: 'study'|'focus', subjectId?, taskId?, title, plan (นาที, 0 = ไม่จำกัด), startedAt, paused (ms สะสมก่อนหยุดพัก), running }

const KEY = 'noteme.timer';
const listeners = new Set();
export const onTimer = (fn) => listeners.add(fn);

export function current() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || null;
  } catch {
    return null;
  }
}

function write(t) {
  if (t) localStorage.setItem(KEY, JSON.stringify(t));
  else localStorage.removeItem(KEY);
  for (const fn of listeners) fn();
}

export const elapsedMs = (t = current()) => (t ? (t.paused || 0) + (t.running ? Math.max(0, Date.now() - t.startedAt) : 0) : 0);
export const elapsedMinutes = (t = current()) => Math.round(elapsedMs(t) / 60000);

export const start = (fields) => write({ plan: 0, title: '', ...fields, startedAt: Date.now(), paused: 0, running: true });
export function pause() {
  const t = current();
  if (t?.running) write({ ...t, paused: elapsedMs(t), running: false });
}
export function resume() {
  const t = current();
  if (t && !t.running) write({ ...t, startedAt: Date.now(), running: true });
}
export const stop = () => write(null);
export const markRang = () => {
  const t = current();
  if (t) write({ ...t, rang: true });
};
