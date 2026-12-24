// เรียนโปรแกรมวันละตัว: การ์ดของวันนี้ (แท็บวันนี้) เช็กลิสต์ทั้งหมด หน้าต่างทบทวน ควิซ และวางรายชื่อ
// ข้อมูลและการคำนวณอยู่ใน study.js

import * as store from '../store.js';
import * as W from '../work.js';
import * as S from '../study.js';
import { esc, fmtDate, today } from '../utils.js';
import { icon, openSheet, openPage, toast, progress, emptyState } from '../ui.js';
import { openProgram } from './programpage.js';

const DUE = '🔁';

// ---------- ชิ้นส่วนที่ใช้ร่วมกัน ----------

const tickBtn = (p, k, text) => `<button type="button" class="study-tick ${S.ticked(p, k) ? 'on' : ''}" data-st="tick" data-id="${p.id}" data-k="${k}" aria-pressed="${S.ticked(p, k)}"${text ? '' : ` aria-label="${esc(`${S.TICKS[k]}: ${p.name}`)}"`}><span class="st-check">${icon('check', 15)}</span>${text}</button>`;

// เปิดโปรแกรมจริงในแท็บใหม่ ยังไม่ได้จดลิงก์ = พาไปจดในการ์ด (here: อยู่ในการ์ดนั้นแล้ว ไม่ต้องพาไป)
const goLink = (p, here) => {
  const url = S.linkOf(p);
  if (url) return `<a class="study-go" href="${esc(url)}" target="_blank" rel="noopener noreferrer" aria-label="เปิด ${esc(p.name)}">เปิดโปรแกรม ↗</a>`;
  return here ? '' : `<button type="button" class="link study-nolink" data-st="open" data-id="${p.id}">ยังไม่มีลิงก์</button>`;
};

const ticksHtml = (p, here = false) => `<div class="study-ticks">${S.needOf(p)
  .map((k) => (k === 'real' || S.needOf(p).length === 1 ? `<div class="study-tick-row">${tickBtn(p, k, S.TICKS[k])}${goLink(p, here)}</div>` : tickBtn(p, k, S.TICKS[k])))
  .join('')}
  ${S.needOf(p).includes('tell') ? `<textarea class="study-say" data-say="${p.id}" rows="1" maxlength="200" placeholder="ลองเขียนประโยคของคุณเอง (ไม่เขียนก็ได้)" aria-label="ประโยคที่เล่าเอง">${esc(p.study?.say || '')}</textarea>` : ''}</div>`;

const cardBtn = (p) => `<button type="button" class="row study-now" data-st="open" data-id="${p.id}"><span class="emoji-tile">${esc(W.nodeIcon(p))}</span>
  <span class="row-text"><span class="row-title">${esc(p.name)}</span><span class="row-sub">${esc(S.doesLine(p) || 'ยังไม่ได้จดอะไรไว้ แตะเพื่อเริ่มจด')}</span></span>${icon('right', 18)}</button>`;

// ชุดที่แค่รู้จัก: แถวละตัว ติ๊กเดียวจบ
const batchHtml = (batch) => `<div class="study-batch">${batch
  .map((p) => `<div class="study-tick-row">${tickBtn(p, 'what', '')}<button type="button" class="row-text study-lite" data-st="open" data-id="${p.id}"><span class="row-title">${esc(p.name)}</span><span class="row-sub">${esc(S.doesLine(p) || p.menu || 'ยังไม่ได้จดอะไรไว้')}</span></button>${S.linkOf(p) ? goLink(p).replace('เปิดโปรแกรม ↗', 'เปิด ↗') : ''}</div>`)
  .join('')}</div>`;

const learned = (p) => {
  const next = S.levelOf(p) === 'lite' ? '' : 'ทบทวนครั้งแรกพรุ่งนี้';
  toast(['เรียน', p.name, 'แล้ว', next].filter(Boolean).join(' '));
};

// ปุ่มที่ใช้ได้ทุกที่ (data-st) คืน true = จัดการแล้ว
export function studyClick(e) {
  const el = e.target.closest('[data-st]');
  if (!el) return false;
  const { st, id, k } = el.dataset;
  const p = id && store.get('programs', id);
  if (id && !p) return true;
  if (st === 'tick') {
    if (S.tick(id, k, !S.ticked(p, k))) learned(p);
  } else if (st === 'open') openProgram(id);
  else if (st === 'about') openStudy(id);
  else if (st === 'all') openChecklist();
  else if (st === 'review') openReview(S.due().map((x) => x.id));
  else if (st === 'quiz') openStudyQuiz();
  else if (st === 'more') S.pick(S.todays().next?.id);
  else if (st === 'swap') swap();
  else if (st === 'level') S.setLevel(id, S.levelOf(p) === 'deep' ? 'lite' : 'deep');
  else if (st === 'names') openNames();
  return true;
}

// พิมพ์ค้างอยู่แล้วสลับไปแอปอื่นหรือปิดแอป: เก็บข้อความก่อน
let keep = () => {};
addEventListener('pagehide', () => keep());
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && keep());

// ช่องเขียนประโยค: บันทึกเงียบๆ แล้วขยับติ๊กเอง ไม่วาดหน้าใหม่ทับปุ่มที่กำลังแตะ
export function mountSay(root) {
  for (const box of root.querySelectorAll('[data-say]')) {
    let timer = 0;
    const grow = () => {
      box.style.height = 'auto';
      box.style.height = `${box.scrollHeight}px`;
    };
    grow();
    box.oninput = () => {
      grow();
      keep = () => S.setSay(box.dataset.say, box.value, { typing: true });
      clearTimeout(timer);
      timer = setTimeout(() => keep(), 600);
    };
    box.onchange = () => {
      clearTimeout(timer);
      keep = () => {};
      const id = box.dataset.say;
      const done = S.setSay(id, box.value);
      const p = store.get('programs', id);
      const tick = box.parentElement.querySelector('[data-k=tell]');
      tick?.classList.toggle('on', S.ticked(p, 'tell'));
      tick?.setAttribute('aria-pressed', S.ticked(p, 'tell'));
      if (!done) return;
      learned(p);
      setTimeout(store.redraw, 400);
    };
  }
}

// ---------- แท็บวันนี้ ----------

const doneText = (list) => (list.length > 2 ? `วันนี้เรียนแล้ว ${list.length} ตัว` : `วันนี้เรียน ${list.map((p) => p.name).join(', ')} แล้ว`);
const batchText = (batch) => {
  const left = batch.filter((p) => !S.isDone(p));
  return `ตัวง่ายอีก ${left.length} ตัว: ${left.slice(0, 2).map((p) => p.name).join(', ')}${left.length > 2 ? ' …' : ''}`;
};

// แถวในหน้าหลัก: วันนี้เรียนอะไร วันหยุดขึ้นเฉพาะตอนมีรอบทบทวน
export function studyHome() {
  if (!S.progress().total) return '';
  const { now, batch, done } = S.isRestDay() ? { now: null, batch: [], done: [] } : S.todays();
  const due = S.due().length;
  if (!due && !now && !batch.length && !done.length) return '';
  const title = now ? now.name : batch.length ? batchText(batch) : done.length ? doneText(done) : 'ทบทวนโปรแกรม';
  const busy = due || now || batch.length;
  return `<button type="button" class="card pad review-card ${busy ? 'has-due' : ''}" data-study-home><span class="emoji-tile">🎓</span>
    <span class="row-text">${now || batch.length ? '<span class="muted small">โปรแกรมของวันนี้</span>' : ''}<b>${esc(title)}</b>${due ? `<span class="muted small">ถึงรอบทบทวน ${due} ตัว</span>` : ''}</span>${icon('right')}</button>`;
}

export function studySection() {
  const { total, done, left, weeks } = S.progress();
  if (!total) return '';
  const { now, batch, done: finished, next } = S.todays();
  const due = S.due();
  const body = batch.length
    ? `<p class="study-label">${S.isLiteDay() ? 'วันศุกร์ ดูตัวง่ายรวดเดียว' : 'ดูตัวที่แค่รู้จักรวดเดียว'} ${batch.length} ตัว</p>${batchHtml(batch)}
       <div class="study-foot"><span class="muted small">ติ๊กเมื่อรู้แล้วว่าใช้ทำอะไร</span>${next && S.levelOf(next) === 'deep' ? '<button type="button" class="link" data-st="more">เรียนตัวละเอียดแทน</button>' : ''}</div>`
    : now
    ? `<p class="study-label">${S.isRestDay() ? 'วันหยุด พักก็ได้ หรือจะเรียนตัวนี้' : 'โปรแกรมของวันนี้'}</p>${cardBtn(now)}${ticksHtml(now)}
       <div class="study-foot"><span class="muted small">ติ๊กครบ ${S.needOf(now).length} ข้อ = เรียนแล้ว</span><button type="button" class="link" data-st="swap">เปลี่ยนตัว</button></div>`
    : finished.length
    ? `<p class="study-done">🐾 ${esc(doneText(finished))}</p>${next ? `<button type="button" class="btn study-more" data-st="more">เรียนต่ออีกตัว</button>` : ''}`
    : '<p class="study-done">🏆 เรียนครบทุกโปรแกรมแล้ว</p>';
  return `<div class="row-between section-label"><span>เรียนโปรแกรม วันละตัว</span><button type="button" class="link" data-st="all">เช็กลิสต์</button></div>
    <div class="card pad study-card">
      <div class="row-between study-head"><span>เรียนแล้ว <b>${done}</b> จาก ${total} ตัว</span><span class="muted small">${left ? `อีกประมาณ ${weeks} สัปดาห์` : ''}</span></div>
      ${progress(done / total)}${body}</div>
    ${
      due.length
        ? `<button type="button" class="card pad review-card has-due" data-st="review"><span class="emoji-tile">${DUE}</span>
            <span class="row-text"><b>ถึงรอบทบทวน ${due.length} ตัว</b><span class="muted small">${esc(due.slice(0, 3).map((p) => p.name).join(', '))}${due.length > 3 ? ' …' : ''}</span></span>${icon('right')}</button>`
        : ''
    }`;
}

// แถวเดียวในแท็บโปรแกรม
export function studyLine() {
  const { total, done } = S.progress();
  if (!total) return '';
  const due = S.due().length;
  const { now, batch } = S.todays();
  const sub = due ? `ถึงรอบทบทวน ${due} ตัว` : now ? `วันนี้: ${now.name}` : batch.length ? `วันนี้: ${batchText(batch)}` : 'วันนี้เรียนแล้ว';
  return `<button type="button" class="card pad review-card study-line" data-st="all"><span class="emoji-tile">🎓</span>
    <span class="row-text"><b>เรียนแล้ว ${done} จาก ${total} ตัว</b><span class="muted small">${esc(sub)}</span></span>${icon('right', 18)}</button>`;
}

// ---------- เปลี่ยนตัว ----------

function swap() {
  const list = S.waiting().filter((p) => p.id !== S.todays().now?.id);
  if (!list.length) return toast('ไม่มีตัวอื่นที่ยังไม่ได้เรียน');
  openSheet({
    title: 'วันนี้เรียนตัวไหน',
    body: `<div class="pick"><div class="list card">${list
      .map((p) => `<button type="button" class="row" data-id="${p.id}"><span class="emoji-tile">${esc(W.nodeIcon(p))}</span><span class="row-text"><span class="row-title">${esc(p.name)}</span><span class="row-sub">${esc(S.doesLine(p) || p.menu || 'ยังไม่ได้จดอะไรไว้')}</span></span></button>`)
      .join('')}</div></div>`,
    onMount(sheet, close) {
      sheet.querySelector('.pick').onclick = (e) => {
        const id = e.target.closest('[data-id]')?.dataset.id;
        if (!id) return;
        close();
        S.pick(id);
      };
    },
  });
}

// ---------- หน้าต่างของโปรแกรมหนึ่งตัว ----------

// here: เปิดจากหน้าการ์ดใบนั้นอยู่แล้ว ไม่ต้องมีปุ่มเปิดการ์ด
export function openStudy(id, { here = false } = {}) {
  let stop = () => {};
  openSheet({
    title: store.get('programs', id).name,
    guard: false,
    body: '<div class="form" data-box></div>',
    onMount(sheet, close) {
      const box = sheet.querySelector('[data-box]');
      const draw = () => {
        const p = store.get('programs', id);
        if (!p) return close();
        const s = p.study || {};
        const level = S.levelOf(p);
        const state = level === 'none' ? 'ไม่นับในเช็กลิสต์' : s.done ? `เรียนแล้วเมื่อ ${fmtDate(s.done)}${s.due ? ` · ทบทวนรอบถัดไป ${fmtDate(s.due)}` : level === 'deep' ? ' · ทบทวนครบทุกรอบแล้ว' : ''}` : `ติ๊กครบ ${S.needOf(p).length} ข้อ = เรียนแล้ว`;
        box.innerHTML = `
          <div class="seg seg-sm" role="radiogroup" aria-label="เรียนแค่ไหน">${Object.entries(S.LEVELS).map(([k, v]) => `<label><input type="radio" name="level" value="${k}" ${k === level ? 'checked' : ''}><span>${v}</span></label>`).join('')}</div>
          ${level === 'none' ? '' : ticksHtml(p, here)}
          <p class="hint top">${esc(state)}</p>
          <div class="sheet-actions">${S.canGuess(p) ? '<button type="button" class="btn" data-guess>ลองทาย</button>' : ''}${level === 'none' || s.done || S.todays().now?.id === id ? '' : '<button type="button" class="btn" data-pick>เรียนวันนี้</button>'}${here ? '<button type="button" class="btn btn-primary grow" data-close>เสร็จ</button>' : '<button type="button" class="btn btn-primary grow" data-card>เปิดการ์ด</button>'}</div>`;
        mountSay(box);
      };
      draw();
      stop = store.subscribe(draw);
      box.onchange = (e) => e.target.name === 'level' && S.setLevel(id, e.target.value);
      box.onclick = (e) => {
        if (studyClick(e)) return;
        if (e.target.closest('[data-card]')) {
          close();
          openProgram(id);
        } else if (e.target.closest('[data-pick]')) {
          close();
          S.pick(id);
        } else if (e.target.closest('[data-guess]')) openReview([id], true);
      };
    },
    onClose: () => stop(),
  });
}

// ---------- เช็กลิสต์ทั้งหมด ----------

const SHOW = { all: 'ทั้งหมด', left: 'ยังไม่เรียน', done: 'เรียนแล้ว' };
let show = 'all';

export function openChecklist() {
  let stop = () => {};
  openPage({
    label: 'เช็กลิสต์เรียนโปรแกรม',
    body: `<header class="np-top"><button type="button" class="icon-btn" data-back aria-label="กลับ">${icon('left', 22)}</button><b class="np-name">เช็กลิสต์เรียนโปรแกรม</b></header>
      <div class="np-scroll study-page"><div class="np-inner prog" data-box></div></div>`,
    onMount(page, back) {
      const box = page.querySelector('[data-box]');
      const draw = () => (box.innerHTML = checklist());
      draw();
      stop = store.subscribe(draw);
      page.onclick = (e) => {
        if (e.target.closest('[data-back]')) return back();
        const chip = e.target.closest('[data-show]');
        if (chip) {
          show = chip.dataset.show;
          return draw();
        }
        studyClick(e);
      };
    },
    onClose() {
      stop();
      store.redraw();
    },
  });
}

function checklist() {
  const { total, done, left, weeks } = S.progress();
  const cards = S.list().filter((p) => show === 'all' || S.isDone(p) === (show === 'done'));
  const row = (p) => {
    const n = S.tickCount(p);
    const sub = S.isDone(p) ? `เรียนแล้ว ${fmtDate(p.study.done)}` : n ? `ติ๊กแล้ว ${n} จาก ${S.needOf(p).length}` : S.doesLine(p) || 'ยังไม่ได้จดอะไรไว้';
    return `<div class="row study-row"><button type="button" class="study-open" data-st="about" data-id="${p.id}"><span class="st-check ${S.isDone(p) ? 'on' : n ? 'half' : ''}">${icon('check', 15)}</span>
      <span class="row-text"><span class="row-title">${esc(p.name)}</span><span class="row-sub">${esc(sub)}</span></span></button>
      <button type="button" class="study-level ${S.levelOf(p)}" data-st="level" data-id="${p.id}" aria-label="เปลี่ยนระดับ ตอนนี้ ${S.LEVELS[S.levelOf(p)]}">${S.LEVELS[S.levelOf(p)]}</button></div>`;
  };
  const groups = S.byMenu(cards);
  const group = ([name, list]) => {
    const all = S.list().filter((p) => (p.menu || '') === name);
    const title = name || (groups.length > 1 ? 'ยังไม่บอกกลุ่ม' : 'ทุกโปรแกรม');
    return `<h3 class="section-label row-between"><span>${esc(title)}</span><span class="muted small">${all.filter(S.isDone).length}/${all.length}</span></h3><div class="list card">${list.map(row).join('')}</div>`;
  };
  return `
    <div class="card pad study-card"><div class="row-between study-head"><span>เรียนแล้ว <b>${done}</b> จาก ${total} ตัว</span><span class="muted small">${left ? `อีกประมาณ ${weeks} สัปดาห์` : total ? 'ครบแล้ว 🏆' : ''}</span></div>${progress(total ? done / total : 0)}</div>
    <div class="btn-grid work-tools">
      <button type="button" class="btn" data-st="quiz">${icon('help', 18)} ควิซ</button>
      <button type="button" class="btn" data-st="names">${icon('paste', 18)} วางรายชื่อ</button></div>
    ${S.due().length ? `<button type="button" class="card pad review-card has-due" data-st="review"><span class="emoji-tile">${DUE}</span><span class="row-text"><b>ถึงรอบทบทวน ${S.due().length} ตัว</b><span class="muted small">${esc(S.due().slice(0, 3).map((p) => `${p.name} ${S.roundText(p)}`).join(' · '))}</span></span>${icon('right')}</button>` : ''}
    <div class="filter-chips study-show">${Object.entries(SHOW).map(([k, v]) => `<button type="button" class="fchip ${k === show ? 'sel' : ''}" data-show="${k}">${v}</button>`).join('')}</div>
    ${cards.length ? groups.map(group).join('') : `<div class="list card">${emptyState(total ? 'ไม่มีในกลุ่มนี้' : 'ยังไม่มีโปรแกรม กด วางรายชื่อ เพื่อเพิ่มทีเดียวหลายตัว')}</div>`}
    <p class="hint center">แตะป้ายด้านขวาเพื่อสลับ เรียนละเอียด / แค่รู้จัก<br>จันทร์ - พฤหัส เรียนละเอียดวันละตัว วันศุกร์ดูตัวที่แค่รู้จักรวดเดียว<br>เรียนละเอียดต้องติ๊กครบ 4 ข้อ แล้วกลับมาทบทวนใน 1, 3, 7 และ 14 วัน</p>`;
}

// ---------- ทบทวน: นึกก่อน แล้วแตะเฉลย ----------

// practice: ลองทายเล่น ไม่นับรอบ
export function openReview(ids, practice = false) {
  const queue = ids.filter((id) => store.get('programs', id));
  if (!queue.length) return;
  let at = 0;
  let sure = 0;
  let open = new Set();
  openSheet({
    title: practice ? 'ลองทาย' : 'ทบทวนโปรแกรม',
    guard: false,
    body: '<div data-review></div>',
    onMount(sheet, close) {
      const box = sheet.querySelector('[data-review]');
      // กล่องที่ปิดไว้ แตะแล้วเฉลย
      const hidden = (key, title, sub, cls = '') => {
        const on = open.has(key);
        return `<button type="button" class="guess ${cls} ${on ? 'on' : ''}" data-key="${esc(key)}" ${on ? 'disabled' : ''}>${on ? `<b>${esc(title)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}` : '<b>?</b><span>แตะเพื่อเฉลย</span>'}</button>`;
      };
      const parts = (p) => {
        const link = (dir) => (l, i) => hidden(`${dir}${i}`, `${W.nodeIcon(l.node)} ${l.node.name}`, l.label);
        const ins = W.incoming(p.id).map(link('in'));
        const outs = W.outgoing(p).map(link('out'));
        const users = W.usersOf(p).map((u) => u.node.name).join(', ');
        const what = [p.study?.say, S.doesLine(p)].filter(Boolean);
        return `
          ${what.length ? `<p class="study-label">ใช้ทำอะไร</p>${hidden('what', what[0], what[1], 'wide')}` : ''}
          ${users ? `<p class="study-label">แผนกไหนใช้</p>${hidden('users', users, '', 'wide')}` : ''}
          ${ins.length ? `<p class="study-label">1 · รับข้อมูลจาก</p><div class="guess-grid">${ins.join('')}</div><div class="guess-arrow">${icon('down', 20)}</div>` : ''}
          ${ins.length || outs.length ? `<div class="guess me"><b>${ins.length ? '2 · ' : ''}${esc(p.name)}</b></div>` : ''}
          ${outs.length ? `<div class="guess-arrow">${icon('down', 20)}</div><p class="study-label">${ins.length ? '3' : '2'} · ส่งต่อไปที่</p><div class="guess-grid">${outs.join('')}</div>` : ''}
          ${what.length || users || ins.length || outs.length ? '' : '<p class="hint">การ์ดนี้ยังไม่ได้จดอะไรไว้ เปิดการ์ดไปเติมก่อน แล้วรอบหน้าจะมีให้ทาย</p>'}`;
      };
      const draw = () => {
        if (at >= queue.length) {
          box.innerHTML = `<div class="quiz-end"><span>${sure === queue.length ? '🏆' : '👏'}</span><b>ทบทวนครบ ${queue.length} ตัว</b>
            <p class="muted">${sure === queue.length ? 'จำได้ทุกตัว' : `จำได้ ${sure} ตัว ที่เหลือจะกลับมาถามพรุ่งนี้`}</p>
            <div class="sheet-actions"><button type="button" class="btn" data-quiz>ทำควิซต่อ</button><button type="button" class="btn btn-primary" data-close>เสร็จ</button></div></div>`;
          return;
        }
        const p = store.get('programs', queue[at]);
        const html = parts(p);
        box.innerHTML = `${queue.length > 1 ? progress(at / queue.length) : ''}
          <div class="guess-head"><span class="emoji-tile">${esc(W.nodeIcon(p))}</span><span><b>${esc(p.name)}</b><small class="muted">นึกให้ออกก่อน แล้วแตะกล่องเพื่อเฉลย</small></span></div>
          ${html}
          <div class="sheet-actions">${practice ? '<button type="button" class="btn" data-all>เฉลยทั้งหมด</button><button type="button" class="btn btn-primary grow" data-close>เสร็จ</button>' : '<button type="button" class="btn" data-rate="0">ยังไม่แม่น</button><button type="button" class="btn btn-primary grow" data-rate="1">จำได้</button>'}</div>`;
      };
      draw();
      box.onclick = (e) => {
        const key = e.target.closest('[data-key]')?.dataset.key;
        const rate = e.target.closest('[data-rate]')?.dataset.rate;
        if (key) {
          open.add(key);
          draw();
        } else if (e.target.closest('[data-all]')) {
          box.querySelectorAll('[data-key]').forEach((b) => open.add(b.dataset.key));
          draw();
        } else if (rate) {
          S.reviewed(queue[at], rate === '1');
          if (rate === '1') sure++;
          at++;
          open = new Set();
          draw();
          box.closest('.sheet-body')?.scrollTo(0, 0);
        } else if (e.target.closest('[data-quiz]')) {
          close();
          openStudyQuiz();
        }
      };
    },
    onClose: () => !practice && store.redraw(),
  });
}

// ---------- ควิซ ----------

export function openStudyQuiz() {
  const quiz = S.makeQuiz();
  if (!quiz.length) return toast('ข้อมูลยังไม่พอทำควิซ จดว่าแต่ละโปรแกรมใช้ทำอะไรก่อน อย่างน้อย 2 ตัว');
  let at = 0;
  let right = 0;
  let picked = '';
  const wrong = new Set();
  openSheet({
    title: 'ควิซโปรแกรม',
    guard: false,
    body: '<div data-quiz></div>',
    onMount(sheet, close) {
      const box = sheet.querySelector('[data-quiz]');
      const draw = () => {
        if (at >= quiz.length) {
          box.innerHTML = `<div class="quiz-end"><span>${right === quiz.length ? '🏆' : '👏'}</span><b>ถูก ${right} จาก ${quiz.length} ข้อ</b>
            ${wrong.size ? `<p class="muted">ตัวที่ควรกลับไปอ่าน: ${esc([...wrong].join(', '))}</p>` : ''}
            <div class="sheet-actions"><button type="button" class="btn" data-again>ทำอีกรอบ</button><button type="button" class="btn btn-primary" data-close>เสร็จ</button></div></div>`;
          return;
        }
        const c = quiz[at];
        const ok = picked === c.answer;
        box.innerHTML = `${progress(at / quiz.length)}
          <div class="flash"><small class="muted">${at + 1}/${quiz.length} · ${esc(c.ask)}</small><div class="flash-q">${esc(c.prompt)}</div></div>
          <div class="quiz-choices">${c.choices.map((o) => `<button type="button" data-pick="${o.id}" class="${picked ? (o.id === c.answer ? 'right' : o.id === picked ? 'wrong' : 'dim') : ''}" ${picked ? 'disabled' : ''}>${esc(o.text)}</button>`).join('')}</div>
          ${picked ? `<p class="${ok ? 'quiz-ok' : 'quiz-no'}">${ok ? 'ถูกต้อง' : `ที่ถูกคือ ${esc(c.choices.find((o) => o.id === c.answer).text)}`}</p>
            <div class="sheet-actions">${ok ? '' : `<button type="button" class="btn" data-card>เปิดการ์ด</button>`}<button type="button" class="btn btn-primary grow" data-next>${at + 1 < quiz.length ? 'ข้อต่อไป' : 'ดูผล'}</button></div>` : ''}`;
      };
      draw();
      box.onclick = (e) => {
        const pick = e.target.closest('[data-pick]')?.dataset.pick;
        const c = quiz[at];
        if (pick && !picked) {
          picked = pick;
          S.recordAnswer(c.program.id, pick === c.answer);
          if (pick === c.answer) right++;
          else wrong.add(c.program.name);
          draw();
        } else if (e.target.closest('[data-next]')) {
          at++;
          picked = '';
          draw();
        } else if (e.target.closest('[data-card]')) openProgram(c.program.id);
        else if (e.target.closest('[data-again]')) {
          close();
          openStudyQuiz();
        }
      };
    },
  });
}

// ---------- วางรายชื่อ ----------

function openNames(text = '') {
  openSheet({
    title: 'วางรายชื่อโปรแกรม',
    body: `<form class="form" novalidate>
      <p class="hint top">บรรทัดละหนึ่งโปรแกรม ถ้าอยากแยกกลุ่ม ใส่ # หน้าชื่อกลุ่ม</p>
      <label class="field"><span>รายชื่อ</span><textarea class="paste-box" name="text" rows="9" placeholder="# กลุ่มเมนู&#10;ชื่อโปรแกรม 1&#10;ชื่อโปรแกรม 2">${esc(text)}</textarea></label>
      <p class="hint warn" data-error hidden>ยังไม่มีชื่อโปรแกรม</p>
      <button class="btn btn-primary">ตรวจก่อนเพิ่ม</button></form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      form.oninput = () => (sheet.querySelector('[data-error]').hidden = true);
      form.onsubmit = (e) => {
        e.preventDefault();
        const typed = form.elements.text.value;
        const rows = S.parseNames(typed);
        if (!rows.length) return (sheet.querySelector('[data-error]').hidden = false);
        close();
        checkNames(rows, typed);
      };
    },
  });
}

function checkNames(rows, typed) {
  const cards = W.programs().filter((p) => W.kindOf(p) !== 'person');
  const option = (v, text, on) => `<option value="${esc(v)}" ${on ? 'selected' : ''}>${esc(text)}</option>`;
  let menu = null;
  const row = (r, i) => {
    const head = r.menu !== menu ? `<h3 class="section-label">${esc((menu = r.menu) || 'ไม่บอกกลุ่ม')}</h3>` : '';
    const note = r.sure ? '<span class="badge">มีแล้ว</span>' : r.card ? '<span class="badge warn">คล้ายของเดิม</span>' : '';
    return `${head}<label class="field pp-link"><span><b>${esc(r.name)}</b> ${note}</span>
      <select data-i="${i}">${option('new', 'สร้างการ์ดใหม่', !r.card)}${cards.map((p) => option(p.id, `ใช้การ์ดเดิม ${W.nodeIcon(p)} ${p.name}`, p.id === r.card)).join('')}${option('', 'ไม่เอาตัวนี้')}</select></label>`;
  };
  const count = (f) => rows.filter(f).length;
  openSheet({
    title: 'ตรวจก่อนเพิ่ม',
    unsaved: true,
    body: `<form class="form names-check" novalidate>
      <p class="hint top">อ่านได้ ${rows.length} ชื่อ · ใหม่ ${count((r) => !r.card)} · มีแล้ว ${count((r) => r.sure)}${count((r) => r.card && !r.sure) ? ` · คล้ายของเดิม ${count((r) => r.card && !r.sure)} (เช็กก่อนว่าใช่ตัวเดียวกันไหม)` : ''}</p>
      ${rows.map(row).join('')}
      <div class="sheet-actions"><button type="button" class="btn" data-back>แก้รายชื่อ</button><button class="btn btn-primary grow">เพิ่มเข้าเช็กลิสต์</button></div></form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      sheet.querySelector('[data-back]').onclick = () => {
        close();
        openNames(typed);
      };
      form.onsubmit = (e) => {
        e.preventDefault();
        const made = S.addNames(rows.map((r, i) => ({ ...r, to: form.querySelector(`[data-i="${i}"]`).value })));
        close();
        toast(made ? `เพิ่ม ${made} ตัวแล้ว แตะป้ายเพื่อเลือกตัวที่แค่รู้จัก` : 'อัปเดตกลุ่มแล้ว');
      };
    },
  });
}

// ป้ายในหน้าการ์ด: เรียนถึงไหนแล้ว
export function studyBadge(p) {
  if (!p.id || S.levelOf(p) === 'none') return '';
  const due = p.study?.due && p.study.due <= today();
  const text = S.isDone(p) ? (due ? 'ถึงรอบทบทวน' : 'เรียนแล้ว') : S.tickCount(p) ? `เรียนแล้ว ${S.tickCount(p)} จาก ${S.needOf(p).length}` : 'ยังไม่ได้เรียน';
  return `<button class="np-subject toggle ${S.isDone(p) ? 'on' : ''}" data-a="study">🎓 ${text}</button>`;
}
