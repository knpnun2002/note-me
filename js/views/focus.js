// จับเวลาเรียน / โฟกัส: แถบเวลาลอยอยู่เหนือเมนู เห็นได้ทุกหน้า

import * as store from '../store.js';
import * as T from '../tasks.js';
import * as K from '../learn.js';
import * as timer from '../timer.js';
import { esc, pad, today } from '../utils.js';
import { icon, openSheet, confirmBox, toast } from '../ui.js';
import { openPaste } from './learn.js';

const PLANS = [[25, '25 นาที'], [45, '45 นาที'], [60, '60 นาที'], [0, 'ไม่จำกัด']];

const clock = (ms) => {
  const s = Math.floor(ms / 1000);
  const h = Math.floor(s / 3600);
  return `${h ? `${h}:` : ''}${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
};

// คืน true ถ้าเริ่มจับเวลาใหม่ได้ (ไม่มีตัวเดิมค้างอยู่)
export function canStart() {
  if (!timer.current()) return true;
  toast('กำลังจับเวลาอยู่ จบอันเดิมก่อน');
  return false;
}

export function openFocus(taskId = '') {
  if (!canStart()) return;
  const t = today();
  const tasks = [...T.overdueTasks(), ...T.tasksOn(t)];
  const picked = taskId && store.get('tasks', taskId);
  if (picked && !tasks.some((x) => x.id === taskId)) tasks.unshift(picked);
  openSheet({
    title: 'จับเวลาโฟกัส',
    body: `<form class="form" novalidate>
      <label class="field"><span>ทำงานไหน</span><select name="task">
        <option value="">ไม่ผูกกับงาน</option>
        ${tasks.map((x) => `<option value="${x.id}" ${x.id === taskId ? 'selected' : ''}>${esc(x.title)}</option>`).join('')}
      </select></label>
      <label class="field" data-title><span>กำลังจะทำอะไร (ถ้ามี)</span><input name="title" maxlength="60" placeholder="เช่น เคลียร์อีเมล"></label>
      <div class="field"><span>นานเท่าไหร่</span><div class="seg">
        ${PLANS.map(([v, l], i) => `<label><input type="radio" name="plan" value="${v}" ${i ? '' : 'checked'}><span>${l}</span></label>`).join('')}
      </div></div>
      <p class="hint">เวลาเดินต่อแม้สลับไปแอปอื่น แต่จะไม่มีเสียงเตือนถ้าไม่ได้เปิด Note Me อยู่</p>
      <div class="sheet-actions"><button class="btn btn-primary grow">${icon('play', 18)} เริ่ม</button></div>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      const sync = () => (sheet.querySelector('[data-title]').hidden = !!form.elements.task.value);
      form.onchange = sync;
      sync();
      form.onsubmit = (e) => {
        e.preventDefault();
        const f = form.elements;
        const task = store.get('tasks', f.task.value);
        timer.start({ kind: 'focus', taskId: task?.id || '', title: task?.title || f.title.value.trim() || 'โฟกัส', plan: Number(f.plan.value) });
        close();
      };
    },
  });
}

export function finishTimer() {
  const t = timer.current();
  if (!t) return;
  timer.pause();
  const minutes = timer.elapsedMinutes();
  const study = t.kind === 'study';
  const task = t.taskId && store.get('tasks', t.taskId);
  openSheet({
    title: study ? `เรียนจบแล้ว: ${t.title}` : `จบโฟกัส: ${t.title}`,
    body: `<form class="form" novalidate>
      <label class="field"><span>ใช้เวลาไป (นาที)</span><input name="minutes" type="number" inputmode="numeric" min="0" max="1440" value="${minutes}"></label>
      ${minutes > 180 ? '<p class="hint warn">นานกว่า 3 ชั่วโมง ถ้าลืมกดหยุดให้แก้ตัวเลขได้</p>' : ''}
      ${task && !task.done ? '<label class="check-line"><input type="checkbox" name="done"><span>งานนี้เสร็จแล้ว</span></label>' : ''}
      ${
        study
          ? `<button type="button" class="btn btn-primary" data-paste>${icon('paste', 18)} วางสรุปจาก AI</button>
             <button class="btn">${icon('check', 18)} เรียนแล้ว ไม่มีสรุป</button>`
          : '<button class="btn btn-primary">บันทึก</button>'
      }
      <div class="btn-grid">
        <button type="button" class="btn" data-resume>${icon('play', 18)} ทำต่อ</button>
        <button type="button" class="btn btn-danger-ghost" data-drop>ทิ้งเวลานี้</button>
      </div>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      const mins = () => Math.min(1440, Math.max(0, parseInt(form.elements.minutes.value, 10) || 0));
      form.onsubmit = (e) => {
        e.preventDefault();
        const m = mins();
        let ticked;
        timer.stop();
        store.batch(() => {
          K.addSession({ kind: t.kind, minutes: m, subjectId: t.subjectId || '', taskId: t.taskId || '', title: t.title });
          const cur = store.get('tasks', t.taskId);
          if (form.elements.done?.checked && cur) T.complete(cur);
          ticked = K.autoTick(study ? 'study' : 'focus');
        });
        close();
        toast(`บันทึก ${K.fmtMinutes(m)} แล้ว${ticked.length ? ` · ติ๊ก "${ticked.join(', ')}" ให้แล้ว` : ''}`);
      };
      form.querySelector('[data-paste]')?.addEventListener('click', () => {
        const m = mins();
        close();
        // จบตัวจับเวลาเมื่อบันทึกสรุปสำเร็จเท่านั้น ปิดหน้าวางไปเฉยๆ เวลาไม่หาย
        openPaste({ subjectId: t.subjectId, minutes: m, onSaved: () => timer.stop() });
      });
      form.querySelector('[data-resume]').onclick = () => {
        timer.resume();
        close();
      };
      form.querySelector('[data-drop]').onclick = async () => {
        if (!(await confirmBox('ทิ้งเวลาที่จับไว้?', { ok: 'ทิ้ง', danger: true }))) return;
        timer.stop();
        close();
      };
    },
  });
}

// ---------- แถบเวลา ----------

export function mountTimerBar() {
  const bar = document.createElement('div');
  bar.id = 'timerbar';
  bar.hidden = true;
  document.body.append(bar);
  let tick = null;

  const paint = () => {
    const t = timer.current();
    const time = bar.querySelector('[data-time]');
    if (!t || !time) return;
    const ms = timer.elapsedMs(t);
    const over = !!t.plan && ms >= t.plan * 60000;
    time.textContent = `${clock(ms)}${t.plan ? ` / ${t.plan} นาที` : ''}`;
    bar.classList.toggle('over', over);
    if (over && !t.rang) {
      timer.markRang();
      navigator.vibrate?.([200, 100, 200]);
      toast(`ครบ ${t.plan} นาทีแล้ว 🎉`);
    }
  };
  const draw = () => {
    const t = timer.current();
    clearInterval(tick);
    bar.hidden = !t;
    document.body.classList.toggle('has-timer', !!t);
    if (!t) {
      bar.innerHTML = '';
      return;
    }
    bar.innerHTML = `
      <span class="tb-ic">${icon(t.kind === 'study' ? 'book' : 'timer', 18)}</span>
      <span class="tb-text"><b data-time></b><small>${esc(t.title)}${t.running ? '' : ' · พักอยู่'}</small></span>
      <button class="icon-btn" data-tb="toggle" aria-label="${t.running ? 'พัก' : 'ทำต่อ'}">${icon(t.running ? 'pause' : 'play')}</button>
      <button class="btn btn-sm btn-primary" data-tb="finish">จบ</button>`;
    if (t.running) tick = setInterval(paint, 1000);
    paint();
  };
  bar.onclick = (e) => {
    const a = e.target.closest('[data-tb]')?.dataset.tb;
    if (a === 'finish') finishTimer();
    else if (a === 'toggle') {
      if (timer.current()?.running) timer.pause();
      else timer.resume();
    }
  };
  timer.onTimer(draw);
  draw();
}
