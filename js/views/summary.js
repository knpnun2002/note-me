// สรุปรายสัปดาห์ / รายเดือน: นิสัย งาน เงิน อารมณ์ และการเรียน คำนวณจากข้อมูลในแอป ไม่ใช้ AI

import * as store from '../store.js';
import * as L from '../logic.js';
import * as K from '../learn.js';
import * as Life from '../life.js';
import { esc, today, addDays, addMonths, monthOf, daysInMonth, weekStart, dayDiff, pad, fmtDate, fmtMonth, money } from '../utils.js';
import { icon, eyeButton, secTitle, emptyState, progress } from '../ui.js';
import { MOODS } from './habits.js';
import { catOf } from './common.js';
import { areaStrip, lifeAction } from './life.js';

let mode = 'week';
let anchor = today();

function period(date) {
  const from = mode === 'week' ? weekStart(date) : `${monthOf(date)}-01`;
  const to = mode === 'week' ? addDays(from, 6) : `${monthOf(date)}-${pad(daysInMonth(monthOf(date)))}`;
  return { from, to };
}

export function collect(from, to) {
  const inRange = (d) => d >= from && d <= to;
  const habits = Life.habitRate(L.activeHabits(), from, to);
  const tasks = store.all('taskLog').filter((l) => inRange(l.date)).length;
  let income = 0;
  let expense = 0;
  const byCat = new Map();
  for (const t of store.all('transactions')) {
    if (t.status === 'pending' || !inRange(t.date) || !L.isSpendingTx(t)) continue;
    if (t.type === 'income') income += t.amount;
    else {
      expense += t.amount;
      for (const p of L.txParts(t)) {
        const k = L.catKey(p.categoryId);
        byCat.set(k, (byCat.get(k) || 0) + p.amount);
      }
    }
  }
  const round = (n) => Math.round(n * 100) / 100;
  const notes = store.all('notes').filter((n) => inRange(n.date) && n.mood);
  const study = K.sessionsBetween(from, to, 'study');
  const focus = K.sessionsBetween(from, to, 'focus');
  return {
    habits,
    tasks,
    income: round(income),
    expense: round(expense),
    cats: [...byCat].map(([id, v]) => [id, round(v)]).sort((a, b) => b[1] - a[1]),
    moods: MOODS.map((_, i) => notes.filter((n) => n.mood === i + 1).length),
    mood: notes.length ? notes.reduce((n, x) => n + x.mood, 0) / notes.length : null,
    moodDays: notes,
    study: { times: study.length, minutes: K.minutesOf(study), days: new Set(study.map((s) => s.date)).size },
    focus: { times: focus.length, minutes: K.minutesOf(focus) },
    learned: K.notes().filter((n) => inRange(n.date)).length,
  };
}

// ข้อสังเกตจากตัวเลข: บอกเฉพาะที่มีข้อมูลพอ
function insights(now, prev, unit, enough) {
  const out = [];
  // ต้นช่วงข้อมูลยังน้อย เทียบแล้วชวนเข้าใจผิด รอให้ผ่านไปอย่างน้อย 3 วัน
  if (enough && now.habits != null && prev.habits != null) {
    const d = Math.round((now.habits - prev.habits) * 100);
    if (d >= 5) out.push(['👏', `ทำกิจวัตรได้ดีขึ้น ${d} จุดจาก${unit}ก่อน`]);
    else if (d <= -5) out.push(['🌱', `กิจวัตรลดลง ${-d} จุดจาก${unit}ก่อน ลองเลือกทำให้ได้สักอย่างเดียวก่อน`]);
  }
  if (enough && prev.expense > 0 && now.expense > 0) {
    const d = Math.round((now.expense / prev.expense - 1) * 100);
    if (Math.abs(d) >= 10) out.push([d > 0 ? '💸' : '💰', `ใช้เงิน${d > 0 ? 'มากขึ้น' : 'น้อยลง'} ${Math.abs(d)}% เทียบกับช่วงเดียวกันของ${unit}ก่อน`]);
  }
  if (now.cats.length && now.expense > 0) {
    const [id, v] = now.cats[0];
    const share = Math.round((v / now.expense) * 100);
    if (share >= 30) out.push(['🧾', `${catOf(id).name} คือหมวดที่ใช้มากสุด ${money(v)} (${share}% ของรายจ่าย)`]);
  }
  // อารมณ์ในวันที่ทำกิจวัตรได้เกินครึ่ง เทียบกับวันอื่น ต้องมีอย่างน้อยฝั่งละ 3 วัน
  const good = [];
  const rest = [];
  for (const n of now.moodDays) {
    const p = L.dayProgress(n.date);
    if (p.total) (p.done / p.total >= 0.5 ? good : rest).push(n.mood);
  }
  if (good.length >= 3 && rest.length >= 3) {
    const avg = (l) => l.reduce((a, b) => a + b, 0) / l.length;
    const d = avg(good) - avg(rest);
    if (d >= 0.5) out.push(['🙂', 'วันที่ทำกิจวัตรได้เกินครึ่ง อารมณ์มักดีกว่าวันอื่น']);
  }
  if (now.study.days >= 3) out.push(['📚', `เรียน ${now.study.days} วัน${now.study.minutes ? ` รวม ${K.fmtMinutes(now.study.minutes)}` : ''}`]);
  return out;
}

function delta(now, prev, { invert = false, fmt = (n) => n } = {}) {
  if (now == null || prev == null || now === prev) return '';
  const up = now > prev;
  return `<small class="${up !== invert ? 'up' : 'down'}">${up ? '▲' : '▼'} ${fmt(Math.abs(now - prev))}</small>`;
}

export function render(root) {
  const t = today();
  const { from, to } = period(anchor);
  const end = to > t ? t : to;
  const days = dayDiff(from, end);
  // ช่วงที่ยังไม่จบ เทียบกับช่วงก่อนหน้าในจำนวนวันเท่ากัน
  const before = period(mode === 'week' ? addDays(from, -7) : `${addMonths(monthOf(from), -1)}-01`);
  const beforeEnd = to <= t ? before.to : [addDays(before.from, days), before.to].sort()[0];
  const now = collect(from, end);
  const prev = collect(before.from, beforeEnd);
  const unit = mode === 'week' ? 'สัปดาห์' : 'เดือน';
  const tips = insights(now, prev, unit, days >= 2);
  const isNow = to >= t;
  const cold = isNow ? Life.areas().filter((a) => Life.areaStats(a.id).state === 'cold') : [];
  const empty = now.habits == null && !now.tasks && !now.income && !now.expense && !now.moodDays.length && !now.study.times && !now.focus.times && !now.learned;
  const stat = (label, value, d = '') => `<div class="card pad stat-box"><span>${label}</span><b>${value}</b>${d}</div>`;

  root.innerHTML = `
    <header class="page-head"><h1>สรุป</h1>${eyeButton()}</header>
    <div class="grid-bar">
      <div class="seg seg-sm">
        <label><input type="radio" name="smode" value="week" ${mode === 'week' ? 'checked' : ''}><span>สัปดาห์</span></label>
        <label><input type="radio" name="smode" value="month" ${mode === 'month' ? 'checked' : ''}><span>เดือน</span></label></div>
      <div class="grid-nav"><button class="icon-btn" data-nav="-1" aria-label="${unit}ก่อน">${icon('left')}</button>
        <button class="link" data-nav="0">${mode === 'week' ? `${fmtDate(from)} – ${fmtDate(to)}` : fmtMonth(monthOf(from))}</button>
        <button class="icon-btn" data-nav="1" aria-label="${unit}ถัดไป" ${isNow ? 'disabled' : ''}>${icon('right')}</button></div></div>
    ${
      empty
        ? `<div class="card">${emptyState(`ยังไม่มีข้อมูลใน${unit}นี้`)}</div>`
        : `
    ${
      tips.length || cold.length
        ? `<div class="card pad insights">${tips.map(([e, s]) => `<p><span>${e}</span>${esc(s)}</p>`).join('')}${cold.length ? `<p><span>🫧</span>ด้านที่เงียบมา ${Life.WINDOW} วัน: ${esc(cold.map((a) => a.name).join(', '))}</p>` : ''}</div>`
        : ''
    }
    <div class="stat-grid">
      ${stat('กิจวัตร', now.habits == null ? '—' : `${Math.round(now.habits * 100)}%`, delta(now.habits == null ? null : Math.round(now.habits * 100), prev.habits == null ? null : Math.round(prev.habits * 100)))}
      ${stat('งานเสร็จ', now.tasks, delta(now.tasks, prev.tasks))}
      ${stat('รายรับ', money(now.income), delta(now.income, prev.income, { fmt: money }))}
      ${stat('รายจ่าย', money(now.expense), delta(now.expense, prev.expense, { invert: true, fmt: money }))}
      ${stat('เรียน', now.study.minutes ? K.fmtMinutes(now.study.minutes) : `${now.study.times} ครั้ง`, `<small>${now.learned} ความรู้ใหม่</small>`)}
      ${stat('โฟกัส', K.fmtMinutes(now.focus.minutes), `<small>${now.focus.times} รอบ</small>`)}
    </div>
    <p class="hint center">▲▼ เทียบกับ${unit}ก่อน${isNow ? 'ในจำนวนวันเท่ากัน' : ''}</p>
    ${
      now.moodDays.length
        ? `${secTitle('habits', 'อารมณ์', `เฉลี่ย ${MOODS[Math.round(now.mood) - 1]}`)}<div class="card pad mood-summary">${MOODS.map((m, i) => `<div class="${now.moods[i] ? '' : 'none'}"><span>${m}</span><b>${now.moods[i]}</b></div>`).join('')}</div>`
        : ''
    }
    ${
      now.cats.length
        ? `${secTitle('money', 'ใช้เงินกับอะไร')}<div class="card pad">${now.cats
            .slice(0, 5)
            .map(([id, v]) => `<div class="cat-line"><div class="row-between small"><span><i class="dot" style="background:${catOf(id).color}"></i>${esc(catOf(id).name)}</span><span>${money(v)}</span></div>${progress(v / now.cats[0][1], catOf(id).color)}</div>`)
            .join('')}</div>`
        : ''
    }`
    }
    ${isNow ? `${secTitle('life', 'ชีวิต 6 ด้าน', `<a class="link" href="#/life">ดูทั้งหมด</a>`)}${areaStrip()}` : ''}`;

  for (const r of root.querySelectorAll('[name=smode]'))
    r.onchange = () => {
      mode = r.value;
      render(root);
    };
  root.onclick = (e) => {
    const nav = e.target.closest('[data-nav]');
    if (nav) {
      const d = Number(nav.dataset.nav);
      anchor = !d ? today() : mode === 'week' ? addDays(from, d * 7) : `${addMonths(monthOf(from), d)}-01`;
      return render(root);
    }
    const el = e.target.closest('[data-act]');
    if (el) lifeAction(el.dataset.act, el.dataset.id);
  };
}
