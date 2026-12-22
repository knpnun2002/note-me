// หน้าชีวิต: 6 ด้าน และเป้าหมายชีวิต

import * as store from '../store.js';
import * as L from '../logic.js';
import * as Life from '../life.js';
import * as K from '../learn.js';
import * as T from '../tasks.js';
import { esc, uid, today, addDays, fmtMonth, money, COLORS } from '../utils.js';
import { icon, openSheet, confirmBox, toast, emptyState, progress, colorPicker, secTitle } from '../ui.js';
import { pickDate, openTask } from './plan.js';
import { habitDetail } from './habits.js';

const tile = (a) => `<span class="emoji-tile" style="--c:${a?.color || '#64748b'}">${esc(a?.icon || '🎯')}</span>`;
const pct = (r) => `${Math.round(r * 100)}%`;

// วงแหวนเล็กของแต่ละด้าน (ตัวเลข = ทำกิจวัตรได้กี่ % ใน 14 วัน)
function areaRing(a, st) {
  const c = 2 * Math.PI * 22;
  const r = st.rate ?? 0;
  return `<span class="area-ring" style="--c:${a.color}"><svg viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="22" class="track"/>${r > 0 ? `<circle cx="26" cy="26" r="22" class="arc" stroke-dasharray="${(r * c).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 26 26)"/>` : ''}</svg><span>${esc(a.icon)}</span></span>`;
}

export function areaStrip() {
  return `<div class="area-strip card">${Life.areas()
    .map((a) => {
      const st = Life.areaStats(a.id);
      return `<button data-act="area" data-id="${a.id}" aria-label="${esc(a.name)} ${Life.STATES[st.state][0]}">${areaRing(a, st)}<span class="area-name">${esc(a.name)}</span><i class="state-dot ${Life.STATES[st.state][1]}"></i></button>`;
    })
    .join('')}</div>`;
}

export function render(root) {
  const goals = Life.lifeGoals();
  const open = goals.filter((g) => !g.done);
  const done = goals.filter((g) => g.done);
  const loose = Life.unsortedHabits().length;
  root.innerHTML = `
    <header class="page-head"><h1>ชีวิต</h1></header>
    ${secTitle('grid', 'ชีวิต 6 ด้าน', `${Life.WINDOW} วันที่ผ่านมา`)}
    ${loose ? `<div class="notice">${icon('habits')}<span>มีกิจวัตร ${loose} อย่างที่ยังไม่ได้บอกว่าอยู่ด้านไหน</span><button class="btn btn-sm" data-act="sort">จัดเลย</button></div>` : ''}
    <div class="area-grid">${Life.areas()
      .map((a) => {
        const st = Life.areaStats(a.id);
        const [label, cls] = Life.STATES[st.state];
        return `<button class="card area-card" data-act="area" data-id="${a.id}">${areaRing(a, st)}
          <span class="row-text"><b>${esc(a.name)}</b><span class="state ${cls}">${label}</span><small class="muted">${st.rate != null ? `กิจวัตร ${pct(st.rate)}` : st.activity ? `${st.activity} ครั้ง` : st.habits.length ? `${st.habits.length} กิจวัตร` : '—'}</small></span></button>`;
      })
      .join('')}</div>
    ${secTitle('goal', 'เป้าหมายชีวิต')}
    ${open.map(goalCard).join('') || `<div class="card">${emptyState('ยังไม่มีเป้าหมาย ลองเขียนสิ่งที่อยากให้เกิดขึ้นในปีนี้')}</div>`}
    ${done.length ? `<h3 class="section-label">สำเร็จแล้ว</h3>${done.map(goalCard).join('')}` : ''}
    <div class="fab-space"></div>
    <button class="fab" data-act="add" aria-label="เพิ่มเป้าหมาย">${icon('plus', 26)}</button>`;

  root.onclick = (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) return;
    if (lifeAction(el.dataset.act, el.dataset.id)) return;
    if (el.dataset.act === 'add') editLifeGoal();
    else if (el.dataset.act === 'sort') sortHabits();
  };
}

// ปุ่มที่หน้าหลักใช้ร่วมด้วย
export function lifeAction(act, id) {
  if (act === 'area') openArea(id);
  else if (act === 'life-goal') openLifeGoal(id);
  else return false;
  return true;
}

export function goalCard(g) {
  const p = Life.goalProgress(g);
  const a = Life.area(g.areaId);
  const bits = [a?.name, p.total ? `${p.done}/${p.total} ขั้น` : '', g.deadline ? `ภายใน ${fmtMonth(g.deadline)}` : ''].filter(Boolean);
  return `<button class="card life-goal" data-act="life-goal" data-id="${g.id}" style="--c:${a?.color || 'var(--accent)'}">${tile(a)}
    <span class="row-text"><span class="row-between"><b>${g.done ? '✓ ' : ''}${esc(g.title)}</b><span class="muted small">${p.pct == null ? '' : pct(p.pct)}</span></span>
    ${p.pct == null ? '' : progress(p.pct, a?.color)}<span class="muted small">${esc(bits.join(' · '))}</span></span></button>`;
}

// ---------- แต่ละด้าน ----------

function openArea(id) {
  const a = Life.area(id);
  if (!a) return;
  const st = Life.areaStats(id);
  const t = today();
  const facts = [
    st.habitDone && `ทำกิจวัตร ${st.habitDone} ครั้ง`,
    st.tasks && `งานเสร็จ ${st.tasks} งาน`,
    st.sessions.length && `เรียน/โฟกัส ${st.sessions.length} ครั้ง${K.minutesOf(st.sessions) ? ` (${K.fmtMinutes(K.minutesOf(st.sessions))})` : ''}`,
    st.notes && `ความรู้ใหม่ ${st.notes} เรื่อง`,
    st.savings && `ออมเงิน ${st.savings} ครั้ง`,
  ].filter(Boolean);
  openSheet({
    title: `${a.icon} ${a.name}`,
    body: `<div class="form">
      <div class="area-head">${areaRing(a, st)}<div><span class="state ${Life.STATES[st.state][1]}">${Life.STATES[st.state][0]}</span>
        <p class="hint">${Life.WINDOW} วันที่ผ่านมา: ${facts.join(' · ') || 'ยังไม่มีอะไรเกิดขึ้น'}</p></div></div>
      <div class="field"><span>กิจวัตร</span><div class="list card">${
        st.habits
          .map((h) => {
            const r = Life.habitRate([h], addDays(t, 1 - Life.WINDOW), t);
            return `<button class="row" data-habit="${h.id}"><span class="emoji-tile" style="--c:${h.color}">${esc(L.habitIcon(h))}</span><span class="row-text"><span class="row-title">${esc(h.name)}</span></span><b>${r == null ? '—' : pct(r)}</b></button>`;
          })
          .join('') || emptyState('ยังไม่มีกิจวัตรในด้านนี้')
      }</div></div>
      ${st.goals.length ? `<div class="field"><span>เป้าหมาย</span>${st.goals.map(goalCard).join('')}</div>` : ''}
      <div class="btn-grid"><button class="btn" data-a="sort">${icon('habits', 18)} เลือกกิจวัตร</button><button class="btn" data-a="goal">${icon('goal', 18)} เพิ่มเป้าหมาย</button></div>
      <button class="link" data-a="edit">แก้ชื่อ ไอคอน และสีของด้านนี้</button></div>`,
    onMount(sheet, close) {
      sheet.addEventListener('click', (e) => {
        const habit = e.target.closest('[data-habit]')?.dataset.habit;
        const goal = e.target.closest('[data-act="life-goal"]')?.dataset.id;
        const act = e.target.closest('[data-a]')?.dataset.a;
        if (!habit && !goal && !act) return;
        close();
        if (habit) habitDetail(store.get('habits', habit));
        else if (goal) openLifeGoal(goal);
        else if (act === 'sort') pickHabits(a);
        else if (act === 'goal') editLifeGoal(null, id);
        else editArea(a);
      });
    },
  });
}

function editArea(a) {
  openSheet({
    title: 'แก้ไขด้าน',
    body: `<form class="form" novalidate>
      <div class="field"><span>ไอคอนและชื่อ</span><div class="name-row"><input class="emoji-input" name="icon" value="${esc(a.icon)}" readonly aria-label="ไอคอน"><input name="name" value="${esc(a.name)}" maxlength="30" aria-label="ชื่อด้าน"></div></div>
      <div class="field"><span>สี</span>${colorPicker(COLORS, a.color)}</div>
      <div class="sheet-actions"><button class="btn btn-primary grow">บันทึก</button></div></form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      form.onsubmit = (e) => {
        e.preventDefault();
        const name = form.elements.name.value.trim();
        if (!name) return form.elements.name.focus();
        store.patch('areas', a.id, { name, icon: form.elements.icon.value.trim() || a.icon, color: form.elements.color.value || a.color });
        close();
      };
    },
  });
}

// เลือกกิจวัตรทั้งหมดของด้านเดียว
function pickHabits(a) {
  const habits = L.activeHabits();
  openSheet({
    title: `กิจวัตรในด้าน${a.name}`,
    body: habits.length
      ? `<form class="form" novalidate><div class="chips">${habits.map((h) => `<label class="chip"><input type="checkbox" value="${h.id}" ${Life.habitArea(h) === a.id ? 'checked' : ''}><span>${esc(`${L.habitIcon(h)} ${h.name}`)}</span></label>`).join('')}</div>
          <p class="hint">หนึ่งกิจวัตรอยู่ได้ด้านเดียว เลือกที่นี่จะย้ายมาจากด้านเดิม</p>
          <div class="sheet-actions"><button class="btn btn-primary grow">บันทึก</button></div></form>`
      : emptyState('ยังไม่มีกิจวัตร เพิ่มได้ที่หน้ากิจวัตร'),
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      if (!form) return;
      form.onsubmit = (e) => {
        e.preventDefault();
        store.batch(() => {
          for (const box of form.querySelectorAll('input')) {
            const h = store.get('habits', box.value);
            if (!h) continue;
            const here = Life.habitArea(h) === a.id;
            if (box.checked && !here) store.patch('habits', h.id, { areaId: a.id });
            // ด้านมาจากเป้าหมายที่ผูกไว้: เอาออกจากด้านนี้ต้องปลดเป้าหมายด้วย
            else if (!box.checked && here) store.patch('habits', h.id, { areaId: '', lifeGoalId: '' });
          }
        });
        close();
      };
    },
  });
}

export const areaSelect = (name, selected, none = 'ไม่ระบุ') =>
  `<select name="${name}"><option value="">${none}</option>${Life.areas().map((a) => `<option value="${a.id}" ${a.id === selected ? 'selected' : ''}>${esc(`${a.icon} ${a.name}`)}</option>`).join('')}</select>`;

export const lifeGoalSelect = (name, selected) =>
  `<select name="${name}"><option value="">ไม่ผูก</option>${Life.lifeGoals()
    .filter((g) => !g.done || g.id === selected)
    .map((g) => `<option value="${g.id}" ${g.id === selected ? 'selected' : ''}>${esc(g.title)}</option>`)
    .join('')}</select>`;

function sortHabits() {
  const list = Life.unsortedHabits();
  openSheet({
    title: 'จัดกิจวัตรเข้าด้าน',
    body: `<form class="form" novalidate>${list.map((h) => `<label class="field inline sort-row"><span>${esc(`${L.habitIcon(h)} ${h.name}`)}</span>${areaSelect(h.id, '', 'เลือกด้าน')}</label>`).join('')}
      <div class="sheet-actions"><button class="btn btn-primary grow">บันทึก</button></div></form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      form.onsubmit = (e) => {
        e.preventDefault();
        store.batch(() => {
          for (const s of form.querySelectorAll('select')) if (s.value) store.patch('habits', s.name, { areaId: s.value });
        });
        close();
      };
    },
  });
}

// เลือกด้านและเป้าหมายของงานในแพลน
export function pickLife(cur, onPick) {
  openSheet({
    title: 'ด้านและเป้าหมาย',
    body: `<form class="form" novalidate>
      <label class="field"><span>เป้าหมายชีวิต</span>${lifeGoalSelect('lifeGoalId', cur.lifeGoalId)}</label>
      <label class="field"><span>ด้านของชีวิต</span>${areaSelect('areaId', cur.areaId, 'ตามเป้าหมายหรือโปรเจกต์')}</label>
      <div class="sheet-actions"><button class="btn btn-primary grow">ตกลง</button></div></form>`,
    onMount(sheet, close) {
      const f = sheet.querySelector('form');
      f.onsubmit = (e) => {
        e.preventDefault();
        onPick({ lifeGoalId: f.elements.lifeGoalId.value, areaId: f.elements.areaId.value });
        close();
      };
    },
  });
}

// ---------- เป้าหมายชีวิต ----------

function editLifeGoal(g, areaId = '') {
  const isNew = !g;
  g ??= { title: '', why: '', areaId, deadline: '', steps: [], savingGoalId: '' };
  const savings = store.all('goals');
  openSheet({
    title: isNew ? 'ตั้งเป้าหมายชีวิต' : 'แก้ไขเป้าหมาย',
    body: `<form class="form" novalidate>
      <label class="field"><span>อยากให้อะไรเกิดขึ้น</span><input name="title" value="${esc(g.title)}" maxlength="80" placeholder="เช่น คุยงานภาษาอังกฤษได้คล่อง" autofocus></label>
      <label class="field"><span>ทำไมถึงสำคัญ (ถ้ามี)</span><textarea name="why" rows="2">${esc(g.why)}</textarea></label>
      <div class="field-row">
        <label class="field"><span>ด้าน</span>${areaSelect('areaId', g.areaId)}</label>
        <label class="field"><span>ภายในเดือน</span><input name="deadline" type="month" value="${g.deadline || ''}"></label></div>
      ${isNew ? '<label class="field"><span>ขั้นย่อย บรรทัดละ 1 ขั้น (เพิ่มทีหลังได้)</span><textarea name="steps" rows="4" placeholder="สมัครคอร์ส&#10;ฝึกพูดครบ 30 วัน"></textarea></label>' : ''}
      ${savings.length ? `<label class="field"><span>ผูกกับเป้าออมเงิน</span><select name="savingGoalId"><option value="">ไม่ผูก</option>${savings.map((s) => `<option value="${s.id}" ${s.id === g.savingGoalId ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>` : ''}
      <div class="sheet-actions">
        ${isNew ? '' : `<button type="button" class="btn btn-danger-ghost" data-delete>${icon('trash', 18)} ลบ</button>`}
        <button class="btn btn-primary grow">บันทึก</button></div></form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      form.onsubmit = (e) => {
        e.preventDefault();
        const f = form.elements;
        const title = f.title.value.trim();
        if (!title) return f.title.focus();
        const cur = (!isNew && store.get('lifeGoals', g.id)) || g;
        const steps = isNew ? f.steps.value.split('\n').map((x) => x.replace(/^[\s\-•*]+|^\s*\d+[.)]\s*/g, '').trim()).filter(Boolean).map((text) => ({ id: uid(), text, done: false })) : cur.steps || [];
        const saved = store.put('lifeGoals', { ...cur, title, why: f.why.value.trim(), areaId: f.areaId.value, deadline: f.deadline.value, steps, savingGoalId: f.savingGoalId?.value || '', createdAt: cur.createdAt || Date.now() });
        close();
        if (isNew) openLifeGoal(saved.id);
      };
      sheet.querySelector('[data-delete]')?.addEventListener('click', async () => {
        if (!(await confirmBox(`ลบเป้าหมาย "${g.title}"? กิจวัตรและงานที่ผูกไว้ยังอยู่`, { ok: 'ลบ', danger: true }))) return;
        store.batch(() => {
          // ด้านที่ได้มาจากเป้าหมาย เก็บไว้ที่ตัวกิจวัตร/งานเอง จะได้ไม่หลุดจากด้านเดิม
          for (const h of store.all('habits')) if (h.lifeGoalId === g.id) store.patch('habits', h.id, { lifeGoalId: '', areaId: h.areaId || g.areaId });
          for (const t of store.all('tasks')) if (t.lifeGoalId === g.id) store.patch('tasks', t.id, { lifeGoalId: '', areaId: t.areaId || g.areaId });
          store.remove('lifeGoals', g.id);
        });
        close();
      });
    },
  });
}

function openLifeGoal(id) {
  openSheet({
    title: 'เป้าหมายชีวิต',
    guard: '[data-new] input',
    body: '<div data-goal></div>',
    onMount(sheet, close) {
      const box = sheet.querySelector('[data-goal]');
      const draw = () => {
        const g = store.get('lifeGoals', id);
        if (!g) return close();
        const p = Life.goalProgress(g);
        const a = Life.area(g.areaId);
        const t = today();
        box.innerHTML = `<div class="form" style="--c:${a?.color || 'var(--accent)'}">
          <div><h3 class="note-title">${esc(g.title)}</h3>
            <p class="hint">${esc([a && `${a.icon} ${a.name}`, g.deadline && `ภายใน ${fmtMonth(g.deadline)}`].filter(Boolean).join(' · '))}</p>
            ${g.why ? `<p class="detail-desc">${esc(g.why)}</p>` : ''}
            ${p.pct == null ? '' : `${progress(p.pct, a?.color)}<p class="hint">คืบหน้า ${pct(p.pct)}</p>`}</div>
          <div class="field"><span>ขั้นย่อย</span><div class="list card">
            ${(g.steps || [])
              .map((s) => {
                const task = s.taskId && store.get('tasks', s.taskId);
                const due = task && T.dueInfo(task.date, task.time);
                const done = Life.stepDone(s);
                return `<div class="row step-row ${done ? 'is-done' : ''}" data-step="${s.id}"><button class="check round ${done ? 'on' : ''}" data-a="step" aria-label="เสร็จ">${icon('check', 14)}</button>
                  <input class="sub-title" value="${esc(s.text)}" data-text aria-label="ขั้นย่อย">
                  ${task ? `<button class="link" data-a="task">${due ? esc(due.label) : 'ในแพลน'}</button>` : done ? '' : '<button class="link" data-a="plan">ใส่ในแพลน</button>'}
                  <button class="icon-btn sm" data-a="del" aria-label="ลบขั้นนี้">${icon('x', 16)}</button></div>`;
              })
              .join('')}
            <form class="add-sub" data-new><span class="tcheck p4 ghost">${icon('plus', 12)}</span><input name="step" placeholder="เพิ่มขั้นย่อย" autocomplete="off" enterkeyhint="done" aria-label="เพิ่มขั้นย่อย"></form></div></div>
          ${p.habits.length ? `<div class="field"><span>กิจวัตรที่ช่วยเป้านี้ (${Life.WINDOW} วัน)</span><div class="list card">${p.habits.map((h) => { const r = Life.habitRate([h], addDays(t, 1 - Life.WINDOW), t); return `<div class="row"><span class="emoji-tile" style="--c:${h.color}">${esc(L.habitIcon(h))}</span><span class="row-text">${esc(h.name)}</span><b>${r == null ? '—' : pct(r)}</b></div>`; }).join('')}</div></div>` : ''}
          ${p.tasks.length ? `<div class="field"><span>งานที่ผูกไว้</span><div class="list card">${p.tasks.map((x) => `<button class="row ${x.done ? 'is-done' : ''}" data-a="open-task" data-task="${x.id}"><span class="row-title">${x.done ? '✓ ' : ''}${esc(x.title)}</span></button>`).join('')}</div></div>` : ''}
          ${p.saving ? `<p class="small">💰 ${esc(p.saving.name)}: ${money(p.saving.saved || 0)} จาก ${money(p.saving.target)}</p>` : ''}
          <p class="hint">ผูกกิจวัตรกับเป้านี้ได้ในหน้าแก้ไขกิจวัตร</p>
          <div class="sheet-actions"><button class="btn" data-a="edit">${icon('edit', 18)} แก้ไข</button><button class="btn ${g.done ? '' : 'btn-primary'} grow" data-a="done">${g.done ? 'กลับมาทำต่อ' : 'สำเร็จแล้ว 🎉'}</button></div></div>`;
      };
      draw();
      const setStep = (sid, fields) => {
        const g = store.get('lifeGoals', id);
        store.patch('lifeGoals', id, { steps: g.steps.map((s) => (s.id === sid ? { ...s, ...fields } : s)) });
      };
      box.addEventListener('change', (e) => {
        if (!e.target.matches('[data-text]')) return;
        const v = e.target.value.trim();
        if (v) setStep(e.target.closest('[data-step]').dataset.step, { text: v });
      });
      box.addEventListener('submit', (e) => {
        e.preventDefault();
        const text = e.target.elements.step.value.trim();
        if (!text) return;
        const g = store.get('lifeGoals', id);
        store.patch('lifeGoals', id, { steps: [...(g.steps || []), { id: uid(), text, done: false }] });
        draw();
        box.querySelector('[name=step]').focus();
      });
      box.addEventListener('click', (e) => {
        const el = e.target.closest('[data-a]');
        if (!el) return;
        const g = store.get('lifeGoals', id);
        const sid = el.closest('[data-step]')?.dataset.step;
        const s = sid && g.steps.find((x) => x.id === sid);
        const task = s?.taskId && store.get('tasks', s.taskId);
        switch (el.dataset.a) {
          case 'step': {
            const done = !Life.stepDone(s);
            store.batch(() => {
              if (task && !!task.done !== done) (done ? T.complete : T.uncomplete)(task);
              setStep(sid, { done });
            });
            break;
          }
          case 'del':
            store.patch('lifeGoals', id, { steps: g.steps.filter((x) => x.id !== sid) });
            if (task && !task.done) toast('งานในแพลนยังอยู่ ลบได้ที่หน้าแพลน');
            break;
          case 'plan':
            return pickDate({ date: today() }, (v) => {
              store.batch(() => {
                const t = store.put('tasks', { title: s.text, note: '', projectId: null, parentId: null, priority: 4, labels: [], done: false, order: T.nextOrder(), createdAt: Date.now(), date: v.date || null, time: v.time || null, lifeGoalId: id });
                setStep(sid, { taskId: t.id });
              });
              draw();
              toast('ใส่ในแพลนแล้ว');
            }, { allowRecur: false });
          case 'task':
            close();
            return openTask(task);
          case 'open-task':
            close();
            return openTask(store.get('tasks', el.dataset.task));
          case 'edit':
            close();
            return editLifeGoal(g);
          case 'done':
            store.patch('lifeGoals', id, { done: !g.done, doneAt: g.done ? '' : today() });
            close();
            return toast(g.done ? 'กลับมาทำต่อ สู้ๆ' : 'ยินดีด้วย ทำสำเร็จแล้ว 🎉');
        }
        draw();
      });
    },
  });
}
