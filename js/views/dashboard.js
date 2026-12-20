import * as store from '../store.js';
import * as L from '../logic.js';
import * as sync from '../sync.js';
import { esc, today, fmtDateLong, monthOf, money } from '../utils.js';
import { icon, eyeButton, emptyState, secTitle, ringIcon, progress, openSheet, toast } from '../ui.js';
import { habitRow, habitAction, saveNote, MOODS } from './habits.js';
import * as K from '../learn.js';
import * as Life from '../life.js';
import * as timer from '../timer.js';
import { areaStrip, lifeAction, goalCard as lifeGoalCard } from './life.js';
import { learnAction } from './learn.js';
import { openFocus, finishTimer } from './focus.js';
import * as T from '../tasks.js';
import * as F from '../finance.js';
import { taskRow, taskAction, openQuickAdd } from './plan.js';
import { summaryCard, txRow, editTransaction, openTab } from './money.js';
import { goalCard, addToGoal } from './goals.js';

function greeting() {
  const h = new Date().getHours();
  if (h < 11) return 'สวัสดีตอนเช้า';
  if (h < 16) return 'สวัสดีตอนบ่าย';
  if (h < 19) return 'สวัสดีตอนเย็น';
  return 'สวัสดีตอนค่ำ';
}

// ---------- แบนเนอร์ (ภาพวาดในตัว หรือรูปความฝันที่ผู้ใช้เลือก เก็บในเครื่องนี้เท่านั้น) ----------

const BANNER_KEY = 'banner';
const ART = `<svg viewBox="0 0 600 148" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
  <defs><linearGradient id="sky" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#cfe6ff"/><stop offset="1" stop-color="#ffd9c7"/></linearGradient></defs>
  <rect width="600" height="148" fill="url(#sky)"/>
  <circle cx="548" cy="56" r="15" fill="#fff3d6"/>
  <path d="M362 148 486 52l114 88v8z" fill="#8fa6cf"/>
  <path d="m458 74 28-22 29 22-14 5-14-9-13 10z" fill="#fff"/>
  <path d="M0 148v-12l110-13 115 16 105-19 100 18 90-14 80 12v12z" fill="#5f7db4"/>
</svg>`;

let photoUrl; // undefined = ยังไม่ได้อ่านจากเครื่อง, null = ไม่มีรูป

async function loadPhoto() {
  if (photoUrl !== undefined) return photoUrl;
  const blob = await store.kvGet(BANNER_KEY);
  photoUrl = blob ? URL.createObjectURL(blob) : null;
  return photoUrl;
}

async function showPhoto(root) {
  const url = await loadPhoto();
  const box = root.querySelector('.banner');
  if (!url || !box || box.classList.contains('has-photo')) return;
  box.querySelector('svg')?.remove();
  const img = document.createElement('img');
  img.src = url;
  img.alt = '';
  box.prepend(img);
  box.classList.add('has-photo');
}

async function shrink(file, max = 1400) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.8));
  } finally {
    URL.revokeObjectURL(url);
  }
}

function bannerSheet(root) {
  openSheet({
    title: 'รูปแบนเนอร์',
    body: `<div class="form">
      <p class="muted small">ใส่รูปความฝันของคุณ เช่น ที่เที่ยวหรือบ้านที่อยากได้ รูปเก็บไว้ในเครื่องนี้เท่านั้น ไม่ซิงค์ไปเครื่องอื่น</p>
      <label class="field"><span>เลือกรูป</span><input type="file" accept="image/*" data-file></label>
      ${photoUrl ? '<button type="button" class="btn btn-danger-ghost" data-reset>กลับไปใช้ภาพวาดเดิม</button>' : ''}
    </div>`,
    onMount(sheet, close) {
      const save = async (blob) => {
        await store.kvSet(BANNER_KEY, blob);
        if (photoUrl) URL.revokeObjectURL(photoUrl);
        photoUrl = blob ? URL.createObjectURL(blob) : null;
        close();
        render(root);
      };
      sheet.querySelector('[data-file]').onchange = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        try {
          await save(await shrink(file));
        } catch (err) {
          console.error(err);
          toast('เปิดรูปนี้ไม่ได้ ลองรูปอื่น');
        }
      };
      sheet.querySelector('[data-reset]')?.addEventListener('click', () => save(null));
    },
  });
}

// ---------- หน้าหลัก ----------

export function render(root) {
  const t = today();
  const hp = L.dayProgress(t);
  const habits = hp.list;
  const tasks = T.tasksOn(t);
  const openTasks = [...T.overdueTasks(), ...tasks];
  const doneToday = T.doneTasksOn(t).length;
  const taskTotal = openTasks.length + doneToday;
  const s = L.monthSummary(monthOf(t));
  const safe = F.safeToSpend();
  const left = Math.max(0, safe.left);
  const pendingSlips = store.all('transactions').filter((x) => x.status === 'pending').length;
  const recent = L.monthTransactions(monthOf(t)).slice(0, 3);
  const openGoals = store.all('goals').filter((g) => (g.saved || 0) < g.target).sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  const goalTarget = openGoals.reduce((n, g) => n + g.target, 0);
  const goalRatio = goalTarget ? openGoals.reduce((n, g) => n + (g.saved || 0), 0) / goalTarget : 0;
  const top = openGoals[0];
  const hasData = store.all('habits').filter((h) => h.id !== 'h_study').length + store.all('transactions').length + store.all('tasks').length > 0;

  const mood = store.get('notes', t)?.mood || 0;
  const due = K.dueNotes().length;
  const studied = K.sessionsBetween(t, t, 'study');
  const running = timer.current();
  const lifeGoals = Life.lifeGoals().filter((g) => !g.done).slice(0, 2);

  let notice = '';
  if (sync.status.state === 'needAuth') {
    notice = `<div class="notice">${icon('cloud')}<span>ต้องเข้าสู่ระบบ Google อีกครั้งเพื่อซิงค์ข้อมูล</span><button class="btn btn-sm" data-act="reconnect">เชื่อมต่อ</button></div>`;
  } else if (!sync.isConnected() && hasData && sync.isBackupDue()) {
    notice = `<div class="notice">${icon('download')}<span>ถึงเวลาสำรองข้อมูลแล้ว</span><button class="btn btn-sm" data-act="backup">ดาวน์โหลด</button></div>`;
  }

  const tile = (href, ratio, color, ic, label, value, attr = '') =>
    `<a class="card tile" href="${href}" ${attr}>${ringIcon(ratio, color, ic)}<span class="tile-text"><small>${label}</small><b>${value}</b></span></a>`;

  root.innerHTML = `
    ${notice}
    <header class="banner">
      ${ART}
      <div class="banner-text">
        <span class="banner-date">${fmtDateLong(t)}</span>
        <h1>${greeting()}</h1>
        ${top ? `<p>${esc(top.name)} เก็บได้ ${Math.round(L.goalInfo(top).pct * 100)}% แล้ว</p>` : ''}
      </div>
      ${eyeButton('banner-btn banner-eye', 18)}
      <button class="banner-btn" data-act="banner" aria-label="เปลี่ยนรูปแบนเนอร์">${icon('camera', 18)}</button>
    </header>

    <div class="tiles">
      ${tile('#/plan', taskTotal ? doneToday / taskTotal : 0, '#2563eb', 'plan', 'งานวันนี้', `${doneToday} / ${taskTotal}`)}
      ${tile('#/habits', hp.total ? hp.done / hp.total : 0, '#10b981', 'habits', 'กิจวัตร', `${hp.done} / ${hp.total}`)}
      ${tile('#/money', left + safe.spent > 0 ? left / (left + safe.spent) : 0, '#f5a50b', 'money', 'เหลือใช้จริง', money(left))}
      ${tile('#/money', goalRatio, '#8b5cf6', 'goal', 'เป้าออม', openGoals.length ? `${Math.round(goalRatio * 100)}%` : '—', 'data-goals')}
    </div>

    <div class="card mood-card"><span>${mood ? 'อารมณ์วันนี้' : 'วันนี้รู้สึกยังไง'}</span><div role="group" aria-label="อารมณ์วันนี้">
      ${MOODS.map((m, i) => `<button class="mood ${mood === i + 1 ? 'sel' : ''}" data-act="mood" data-mood="${i + 1}" aria-pressed="${mood === i + 1}">${m}</button>`).join('')}</div></div>

    ${secTitle('life', 'ชีวิต 6 ด้าน', '<a class="link" href="#/life">ดูทั้งหมด</a>')}
    ${areaStrip()}

    <div class="home-grid">
      <div>
        <section>
          ${secTitle('book', 'เรียนรู้', `<a class="link" href="#/learn">${studied.length ? 'เรียนแล้ววันนี้ ✓' : 'ดูทั้งหมด'}</a>`)}
          ${due ? `<button class="card pad review-card has-due" data-act="review"><span class="emoji-tile">🧠</span><span class="row-text"><b>ถึงเวลาทบทวน ${due} เรื่อง</b></span>${icon('right')}</button>` : ''}
          <div class="home-actions">
            <button class="btn" data-act="study-pick">${icon('book', 18)} ${running?.kind === 'study' ? 'เรียนจบ' : 'เริ่มเรียน'}</button>
            <button class="btn" data-act="paste">${icon('paste', 18)} วางสรุป</button>
            <button class="btn" data-act="focus">${icon('timer', 18)} ${running?.kind === 'focus' ? 'จบโฟกัส' : 'โฟกัส'}</button>
          </div>
        </section>
        <section>
          ${secTitle('habits', 'กิจวัตรวันนี้', `<a class="link" href="#/habits">${hp.allDone ? 'ทำครบแล้ว 🎉' : 'ดูทั้งหมด'}</a>`)}
          <div class="card">
            ${habits.length ? `${hp.total ? `<div class="pad-x">${progress(hp.done / hp.total, 'var(--success)')}</div>` : ''}<div class="list">${habits.map((h) => habitRow(h, t)).join('')}</div>` : emptyState('ยังไม่มีกิจวัตรสำหรับวันนี้')}
          </div>
        </section>

        <section>
          ${secTitle('plan', 'งานวันนี้', `<a class="link" href="#/plan">${openTasks.length ? `เหลือ ${openTasks.length}` : 'ดูทั้งหมด'}</a>`)}
          <div class="list card tasks">
            ${openTasks.length ? openTasks.slice(0, 5).map((x) => taskRow(x, { showDate: x.date !== t })).join('') : emptyState(doneToday ? 'ทำครบทุกงานแล้ว 👏' : 'ไม่มีงานวันนี้')}
            <button class="add-row" data-act="quick-task">${icon('plus', 18)} เพิ่มงาน</button>
          </div>
        </section>
      </div>

      <div>
        <section>
          ${secTitle('money', 'การเงินเดือนนี้', '<a class="link" href="#/money">ดูทั้งหมด</a>')}
          <a class="card pad money-line" href="#/money">
            ใช้ได้วันละ ~<b>${money(Math.floor(safe.perDay))}</b> · อีก ${safe.daysLeft} วันสิ้นเดือน
            ${pendingSlips ? `<div class="warn">สลิปรอยืนยัน ${pendingSlips} รายการ ›</div>` : ''}
            ${F.lowWallets().map(({ w, value }) => `<div class="warn">${esc(w.name)} ${F.isCredit(w) ? 'เหลือวงเงิน' : 'ใช้ได้อีก'} ${money(value)} ต่ำกว่าที่ตั้งเตือนไว้ ›</div>`).join('')}
          </a>
          ${summaryCard(s)}
          <div class="quick-money">
            <button class="btn" data-act="expense">${icon('minus', 18)} รายจ่าย</button>
            <button class="btn" data-act="income">${icon('plus', 18)} รายรับ</button>
          </div>
          ${recent.length ? `<div class="list card">${recent.map(txRow).join('')}</div>` : ''}
        </section>

        ${lifeGoals.length ? `<section>${secTitle('goal', 'เป้าหมายชีวิต', '<a class="link" href="#/life">ดูทั้งหมด</a>')}${lifeGoals.map(lifeGoalCard).join('')}</section>` : ''}

        ${openGoals.length ? `<section>${secTitle('goal', 'เป้าออม', '<a class="link" href="#/money" data-goals>ดูทั้งหมด</a>')}${openGoals.slice(0, 2).map(goalCard).join('')}</section>` : ''}
      </div>
    </div>
  `;

  showPhoto(root);

  root.onclick = (e) => {
    if (e.target.closest('[data-goals]')) return openTab('goals');
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const id = el.closest('[data-id]')?.dataset.id;
    if (el.closest('.habit-row') && habitAction(el.dataset.act, store.get('habits', id), t)) return;
    if (el.closest('.task-item') && taskAction(el.dataset.act, store.get('tasks', id))) return;
    if (learnAction(el.dataset.act, el.dataset.id) || lifeAction(el.dataset.act, el.dataset.id)) return;
    switch (el.dataset.act) {
      case 'mood':
        return saveNote(t, { mood: mood === Number(el.dataset.mood) ? 0 : Number(el.dataset.mood) });
      case 'focus':
        return timer.current()?.kind === 'focus' ? finishTimer() : openFocus();
      case 'banner':
        return bannerSheet(root);
      case 'quick-task':
        return openQuickAdd({ date: t });
      case 'expense':
      case 'income':
        return editTransaction(null, el.dataset.act);
      case 'tx':
        return editTransaction(store.get('transactions', id));
      case 'goal':
        openTab('goals');
        location.hash = '#/money';
        return;
      case 'goal-add':
        return addToGoal(store.get('goals', id));
      case 'reconnect':
        return sync.connect();
      case 'backup':
        sync.downloadToDevice();
        return render(root);
    }
  };
}
