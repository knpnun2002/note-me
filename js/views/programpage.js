// หน้าจดโปรแกรม / ที่มาข้อมูลแบบเต็มจอ: เริ่มจากชื่อกับหนึ่งบรรทัด อยากจดเรื่องไหนค่อยแตะเพิ่มหัวข้อ
// แตะแล้วพิมพ์ได้เลย บันทึกเอง ของที่เชื่อมกับการ์ดอื่นเลือกจากรายการ จึงไม่มีการ์ดเปล่าเกินมาระหว่างพิมพ์

import * as store from '../store.js';
import * as W from '../work.js';
import * as B from '../blocks.js';
import { pickEmoji } from '../emoji.js';
import { esc } from '../utils.js';
import { icon, openSheet, confirmBox, toast } from '../ui.js';
import { openDocPage, touchOnly } from './docpage.js';
import { copyText } from './notepage.js';
import { pickCard } from './pickers.js';
import { soloMap, noFlow, centerMaps } from './workprograms.js';
import { openProgramPaste } from './programpaste.js';
import { openStudy, studyBadge } from './programstudy.js';

// ชื่อหัวข้อและคำใบ้ เปลี่ยนตามชนิดของการ์ด
const LABELS = {
  program: { does: 'ใช้ทำอะไร เล่าสั้นๆ แบบที่เล่าให้คนใหม่ฟัง', where: ['เปิดที่ไหน', 'เช่น ไอคอนบนเดสก์ท็อป หรือลิงก์เว็บ'], steps: ['วิธีใช้ทีละขั้น', 'เปิดแล้วทำอะไรก่อน'] },
  file: { does: 'เก็บข้อมูลอะไร', where: ['ไฟล์อยู่ที่ไหน', 'เช่น ไดรฟ์กลาง › Stock › 2026'], steps: ['วิธีใช้ / วิธีอัปเดต', 'เปิดไฟล์แล้วทำอะไรก่อน'] },
  db: { does: 'เก็บข้อมูลอะไร', where: ['อยู่ที่ไหน เข้ายังไง', 'เช่น เข้าผ่านโปรแกรมไหน เมนูอะไร'], steps: ['วิธีดึงข้อมูล', 'เริ่มจากตรงไหนก่อน'] },
  person: { does: 'ดูแลเรื่องอะไร', where: ['ติดต่อยังไง', 'เช่น เบอร์ต่อ หรือกลุ่มแชต'], steps: ['ขอข้อมูลยังไง', 'ทักไปบอกอะไรก่อน'] },
  outside: { does: 'คืออะไร ใช้ทำอะไร', where: ['เว็บ / เข้ายังไง', 'เช่น ลิงก์เว็บ'], steps: ['วิธีใช้ทีละขั้น', 'เข้าแล้วทำอะไรก่อน'] },
  paper: { does: 'เป็นเอกสารอะไร', where: ['เก็บไว้ที่ไหน', 'เช่น แฟ้มสีแดงโต๊ะบัญชี'], steps: ['กรอกยังไง', 'ช่องไหนก่อน'] },
};

// เรียงตามลำดับที่อ่านแล้วเข้าใจ (แผนผังอยู่บนสุดก่อนหัวข้อพวกนี้)
const SECTIONS = {
  about: ['💡', () => 'คืออะไร'],
  users: ['👥', () => 'ใครใช้ ใช้ทำอะไร'],
  where: ['📍', (k) => LABELS[k].where[0]],
  steps: ['📋', (k) => LABELS[k].steps[0]],
  calc: ['🧮', () => 'การคำนวณ'],
  data: ['🗄️', () => 'ข้อมูลและตาราง'],
  ins: ['📥', () => 'รับข้อมูลจาก'],
  outs: ['📤', () => 'ส่งข้อมูลไปที่'],
  asks: ['❓', () => 'ต้องไปถามคนใช้จริง'],
  issues: ['⚠️', () => 'ปัญหาที่เคยเจอและวิธีแก้'],
};
// หัวข้อที่เป็นช่องเขียนอิสระ และคำใบ้ตอนยังว่าง
const WRITE = {
  about: 'แก้ปัญหาอะไร ถ้าไม่มีจะลำบากตรงไหน',
  calc: 'คิดอะไร สูตรยังไง ยกตัวอย่างตัวเลขด้วยจะจำง่าย',
  data: 'ใช้ตารางไหน แต่ละตารางเก็บอะไร',
  asks: 'เช่น แผนกไหนเป็นคนกดยืนยัน',
  issues: 'เช่น เปิดไม่ขึ้นตอนเช้า ให้ปิดแล้วเปิดใหม่',
};
// ชื่อสั้นๆ ในแถบสารบัญ (ที่เหลือใช้ชื่อเต็ม)
const SHORT = { flow: ['🗺️', 'เส้นทาง'], users: ['👥', 'ใครใช้'], steps: ['📋', 'วิธีใช้'], data: ['🗄️', 'ตาราง'], ins: ['📥', 'รับจาก'], outs: ['📤', 'ส่งไป'], asks: ['❓', 'ต้องถาม'], issues: ['⚠️', 'ปัญหา'], note: ['📝', 'จดเพิ่ม'] };
// หัวข้อที่พับได้ และกลุ่มที่พับไว้ให้ก่อนเมื่อเนื้อหายาว (ส่วนที่ต้องอ่านก่อนเปิดไว้เสมอ)
const FOLD = ['about', 'users', 'steps', 'calc', 'data', 'ins', 'outs', 'asks', 'issues', 'note'];
const LONG = { calc: 600, data: 600, asks: 600, issues: 600, note: 600, ins: 3, outs: 3 };
// พับหรือกางเองไว้อย่างไร จำไว้จนกว่าจะปิดแอป { id การ์ด: { หัวข้อ: true = พับ } }
const folds = new Map();
// การ์ดคน / แผนก ไม่มีหัวข้อพวกนี้
const NOT_PERSON = ['users', 'calc', 'data'];

const clean = ({ id, label = '', part = '', how = '', when = '', who = '', next = '' }) => ({ id, label: label.trim(), part: part.trim(), how, when: when.trim(), who: who.trim(), next: next.trim() });

// id ว่าง = การ์ดใหม่ (ยังไม่สร้างในคลังจนกว่าจะพิมพ์อะไรลงไป)
export function openProgram(id = '') {
  let rec = id ? store.get('programs', id) : { name: '', kind: 'program', icon: W.KINDS.program.icon, does: '', where: '', about: '', data: '', calc: '', asks: '', steps: '', issues: '', body: '', mine: false, links: [], users: [] };
  if (!rec) return;
  const fresh = !id;
  const quiet = { silent: true };
  const opened = new Set(['steps']); // หัวข้อที่แตะเพิ่มไว้ ยังไม่มีเนื้อหาก็ยังแสดง
  let kind = W.kindOf(rec);
  let picked = false; // เลือกชนิดเองแล้ว ไม่ต้องเดาจากชื่ออีก
  let emoji = '';
  let mine = false;
  let ins = [];
  let outs = [];
  let users = [];
  let seen = '';

  const headIn = (k, emoji, name) => `<h3 class="ps-head"><button class="ps-fold" data-a="fold" data-k="${k}" aria-expanded="true"><span>${emoji}</span><span ${name ? '' : `data-label="${k}"`}>${name}</span><small data-count="${k}"></small>${icon('down', 18)}</button></h3>`;
  const head = (k) => (FOLD.includes(k) ? headIn(k, SECTIONS[k][0], '') : `<h3 class="ps-head"><span>${SECTIONS[k][0]}</span><span data-label="${k}"></span></h3>`);
  const docSection = (k, cls = '') => `<section class="ps" data-sec="${k}" hidden>${head(k)}<div class="doc ${cls}" data-write="${k}" aria-label="${SECTIONS[k][1]('program')}"></div></section>`;
  const relSection = (k, add) => `<section class="ps" data-sec="${k}" hidden>${head(k)}<div data-rel="${k}"></div><button class="ps-add" data-a="add-${k}">${icon('plus', 16)} ${add}</button></section>`;

  openDocPage({
    label: fresh ? 'เพิ่มโปรแกรม' : rec.name,
    tools: ['go', 'bold', 'color', 'emoji', 'head', 'ul', 'todo', 'call', 'ol', 'hr', 'out', 'in'],
    titleHint: 'ชื่อโปรแกรม ไฟล์ หรือแผนก',
    titleMax: 60,
    above: '<div data-icon></div>',
    cls: 'prog',
    quiet: true,
    inner: `
      <div data-twin></div>
      <textarea class="np-line" data-f="does" rows="1" aria-label="ใช้ทำอะไร" enterkeyhint="next"></textarea>
      <div class="np-meta" data-meta></div>
      <nav class="ps-toc" data-toc data-lid aria-label="สารบัญ" hidden></nav>
      <div data-flow></div>
      ${docSection('about')}${relSection('users', 'เพิ่มแผนก')}
      <section class="ps" data-sec="where" hidden>${head('where')}<textarea class="np-line" data-f="where" rows="1" aria-label="อยู่ที่ไหน" enterkeyhint="next"></textarea></section>
      <section class="ps" data-sec="steps">${head('steps')}<div class="doc steps" data-steps aria-label="วิธีใช้ทีละขั้น"></div></section>
      ${docSection('calc', 'bands calc')}${docSection('data', 'bands')}
      ${relSection('ins', 'เพิ่มที่มาข้อมูล')}${relSection('outs', 'เพิ่มปลายทาง')}
      ${docSection('asks')}${docSection('issues')}
      <div class="ps-more" data-more></div>
      <section class="ps ps-note" data-sec="note">${headIn('note', '📝', 'จดเพิ่มเติม')}<div class="doc" data-doc aria-label="จดเพิ่มเติม"></div></section>
      <div data-refs></div>
      <div data-starter></div>
      <datalist id="role-names">${W.allRoles().map((r) => `<option value="${esc(r)}">`).join('')}</datalist>`,
    setup(kit) {
      const { $, page, title, save, touched } = kit;
      const does = $('[data-f=does]');
      const where = $('[data-f=where]');
      const sec = (k) => page.querySelector(`[data-sec="${k}"]`);
      const caretEnd = (el) => {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      };
      const go = (to) => kit.leave(() => openProgram(to));

      // ช่องเขียน: วิธีใช้ (นับข้อเอง) · หัวข้อใน WRITE · จดเพิ่มอิสระ
      const note = kit.editor($('[data-doc]'), {
        primary: true,
        qa: false,
        hint: () => 'จดอะไรเพิ่มก็ได้ ใส่หัวข้อ สี อิโมจิได้',
        onTop: () => beside('note', -1),
      });
      const docs = Object.fromEntries(
        Object.keys(WRITE).map((k) => [
          k,
          kit.editor($(`[data-write="${k}"]`), {
            qa: false,
            foldHeads: k === 'calc' || k === 'data' ? 3 : 0,
            hint: () => WRITE[k],
            onTop: () => beside(k, -1),
            onBottom: () => beside(k, 1),
          }),
        ])
      );
      const steps = kit.editor($('[data-steps]'), {
        steps: true,
        hint: (k) => (k ? 'ขั้นต่อไป' : LABELS[kind].steps[1]),
        goLabel(to) {
          const p = store.get('programs', to);
          return p ? `${W.nodeIcon(p)} ${p.name}` : '';
        },
        onTop: () => beside('steps', -1),
        onBottom: () => beside('steps', 1),
        onGo: go,
      });
      // ช่องเขียนถัดไป (1) หรือก่อนหน้า (-1) ที่แสดงอยู่ ตามลำดับบนหน้า
      const order = ['does', 'about', 'where', 'steps', 'calc', 'data', 'asks', 'issues', 'note'];
      function beside(k, step) {
        const open = order.filter((x) => x === 'does' || x === k || (!sec(x).hidden && !shut.has(x)));
        const to = open[open.indexOf(k) + step];
        if (!to) return;
        if (to === 'does' || to === 'where') return caretEnd(to === 'does' ? does : where);
        ({ note, steps, ...docs })[to].focus(step > 0 ? 'start' : 'end');
      }

      const collect = () => ({
        name: title.value.trim(),
        does: does.value.trim(),
        where: where.value.trim(),
        kind,
        icon: emoji,
        mine,
        ...Object.fromEntries(Object.keys(WRITE).map((k) => [k, docs[k].get().body])),
        body: note.get().body,
        steps: steps.blocks().map((b) => ({ text: b.x.trim(), id: b.to || '' })).filter((s) => s.text || s.id),
        ins: ins.map(clean),
        outs: outs.map(clean),
        // ตำแหน่งที่พิมพ์ค้างอยู่ในช่องก็นับด้วย ปิดหน้าไปเลยจะได้ไม่หาย
        users: users.map((u, k) => ({ id: u.id, use: u.use.trim(), roles: addRoles(u.roles, $(`[data-u="${k}"] [data-role-input]`)?.value) })),
      });
      const isBlank = (v) => !v.name && !v.does && !v.where && !Object.keys(WRITE).some((k) => v[k]) && !v.body && !v.steps.length && !v.ins.length && !v.outs.length && !v.users.length;

      // ---------- วาด ----------

      const has = { note: () => !note.isEmpty(), where: () => !!where.value.trim(), steps: () => true, ...Object.fromEntries(Object.keys(WRITE).map((k) => [k, () => !docs[k].isEmpty()])), ins: () => !!ins.length, outs: () => !!outs.length, users: () => !!users.length };

      function drawHead() {
        $('[data-icon]').innerHTML = `<button class="np-icon" data-a="icon" aria-label="เปลี่ยนไอคอน">${esc(emoji)}</button>`;
        $('[data-meta]').innerHTML = `
          <button class="np-subject" data-a="kind" style="--c:var(--accent)" aria-label="เปลี่ยนชนิด">${W.KINDS[kind].icon} ${W.KINDS[kind].name}${icon('down', 14)}</button>
          <button class="np-subject toggle ${mine ? 'on' : ''}" data-a="mine" aria-pressed="${mine}">${mine ? icon('check', 14) : ''}ฉันทำ / ดูแลเอง</button>
          ${kind === 'person' ? '' : `<button class="np-subject add" data-a="paste">${icon('paste', 14)} วางสรุปจาก AI</button>`}
          ${studyBadge(rec)}
          ${rec.stub ? `<div class="notice soft">${icon('edit')}<span>การ์ดนี้ยังว่างอยู่ สร้างไว้ตอนเชื่อมต่อ แตะแล้วเขียนได้เลย</span></div>` : ''}`;
        does.placeholder = LABELS[kind].does;
        where.placeholder = LABELS[kind].where[1];
        for (const el of page.querySelectorAll('[data-label]')) el.textContent = SECTIONS[el.dataset.label][1](kind);
      }

      function drawSections() {
        const rest = [];
        for (const k of Object.keys(SECTIONS)) {
          const off = kind === 'person' && NOT_PERSON.includes(k) && !has[k]();
          const show = !off && (opened.has(k) || has[k]());
          sec(k).hidden = !show;
          if (!show && !off) rest.push(k);
        }
        $('[data-more]').innerHTML = rest.length ? `<span>เพิ่มเมื่ออยากเพิ่ม</span>${rest.map((k) => `<button class="ps-chip" data-a="open" data-k="${k}">${SECTIONS[k][0]} ${SECTIONS[k][1](kind)}</button>`).join('')}` : '';
      }

      // ---------- พับหัวข้อ และสารบัญ ----------

      const shut = new Set();
      const settled = new Set(); // หัวข้อที่ตัดสินแล้วว่าพับหรือกาง จะไม่พับใส่หน้าตอนกำลังเขียน

      const many = (k) => ({ ins, outs, users })[k]?.length ?? 0;
      function countOf(k) {
        const lines = (re) => (rec[k] || '').match(re)?.length || 0;
        if (k === 'users') return many(k) ? `${many(k)} แผนก` : '';
        if (k === 'ins' || k === 'outs') return many(k) ? `${many(k)} ที่` : '';
        if (k === 'steps') return steps.isEmpty() ? '' : `${W.stepsOf(rec).length} ข้อ`;
        if (k === 'calc' || k === 'data') return lines(/^## /gm) ? `${lines(/^## /gm)} หัวข้อ` : '';
        if (k !== 'asks' || !lines(/^\s*- \[[ x]\]/gim)) return '';
        return lines(/^\s*- \[ \]/gm) ? `เหลือ ${lines(/^\s*- \[ \]/gm)} ข้อ` : 'ถามครบแล้ว';
      }

      function drawFolds() {
        for (const k of FOLD) {
          const s = sec(k);
          s.classList.toggle('shut', shut.has(k));
          s.querySelector('.ps-fold').setAttribute('aria-expanded', !shut.has(k));
          s.querySelector('[data-count]').textContent = countOf(k);
        }
        sec('note').classList.toggle('bare', !has.note() && !shut.has('note'));
        drawToc();
      }

      // เนื้อหาเพิ่งมาถึง (เปิดการ์ด หรือวางสรุปจาก AI): ยาวเกินก็พับไว้ก่อน
      function settleFolds() {
        const mine = folds.get(rec.id) || {};
        for (const k of FOLD) {
          if (settled.has(k) || !has[k]()) continue;
          settled.add(k);
          const long = k in LONG && (many(k) || (k === 'note' ? rec.body : rec[k])?.length || 0) > LONG[k];
          if (mine[k] ?? long) shut.add(k);
        }
        drawFolds();
      }

      function setFold(k, on) {
        if (shut.has(k) === on) return;
        shut[on ? 'add' : 'delete'](k);
        settled.add(k);
        if (rec.id) folds.set(rec.id, { ...folds.get(rec.id), [k]: on });
        drawFolds();
      }

      let toc = '';
      let here = '';
      const tocItems = () => ['flow', ...Object.keys(SECTIONS), 'note'].filter((k) => (k === 'flow' ? !!sec(k) : !sec(k).hidden && (k === 'steps' ? !steps.isEmpty() : has[k]())));
      function drawToc() {
        const items = tocItems();
        const html = items.length < 4 ? '' : items.map((k) => `<button data-a="jump" data-k="${k}">${(SHORT[k] || [SECTIONS[k][0], SECTIONS[k][1](kind)]).join(' ')}</button>`).join('');
        if (html === toc) return;
        toc = html;
        const bar = $('[data-toc]');
        bar.innerHTML = html;
        bar.hidden = !html;
        here = '';
        spy();
      }
      const scroller = $('[data-scroll]');
      const lineOf = () => scroller.getBoundingClientRect().top + $('[data-toc]').offsetHeight + 12;
      function mark(k) {
        if (k === here) return;
        here = k;
        const bar = $('[data-toc]');
        for (const b of bar.children) {
          const on = b.dataset.k === k;
          b.classList.toggle('sel', on);
          if (on) bar.scrollLeft = b.offsetLeft - (bar.clientWidth - b.offsetWidth) / 2;
        }
      }
      // หัวข้อที่กำลังอ่านอยู่สว่างในสารบัญ
      function spy() {
        if (!toc) return;
        const line = lineOf() + 24;
        mark(tocItems().filter((k) => sec(k).getBoundingClientRect().top <= line).pop() || '');
      }
      let jumped = 0;
      let waiting = 0;
      scroller.addEventListener('scroll', () => {
        if (waiting || Date.now() - jumped < 200) return;
        waiting = requestAnimationFrame(() => {
          waiting = 0;
          spy();
        });
      }, { passive: true });
      function jump(k) {
        if (FOLD.includes(k)) setFold(k, false);
        jumped = Date.now();
        scroller.scrollTop += sec(k).getBoundingClientRect().top - lineOf();
        mark(k);
      }

      const nodeBtn = (p) => `<button class="rel-name" data-a="visit" data-id="${p.id}"><span class="emoji-tile">${esc(W.nodeIcon(p))}</span><b>${esc(p.name)}</b>${p.stub ? '<span class="badge warn">ยังว่าง</span>' : ''}${icon('right', 16)}</button>`;

      function drawLinks(k) {
        const list = k === 'ins' ? ins : outs;
        $(`[data-rel="${k}"]`).innerHTML = list
          .map((l, n) => {
            const more = [l.part, l.how, l.when].filter(Boolean).join(' · ');
            const then = [l.who, l.next].filter(Boolean).join(' · ');
            const p = store.get('programs', l.id);
            if (!p) return '';
            return `<div class="rel" data-l="${n}">${nodeBtn(p)}
              <button class="icon-btn sm" data-a="unlink" aria-label="เอาออก">${icon('x', 16)}</button>
              <input data-l-label value="${esc(l.label)}" placeholder="ข้อมูลอะไร เช่น ยอดขายรายวัน" maxlength="60" aria-label="ข้อมูลอะไร">
              <button class="rel-more" data-a="detail">${then ? `<span class="rel-who">${l.who ? '👤' : '➡️'} ${esc(then)}</span>` : ''}${more || then ? `<span>${esc(more)}</span>` : `+ แผนกไหน${k === 'ins' ? 'ส่งมา' : 'รับไปทำต่อ'} มายังไง บ่อยแค่ไหน`}</button></div>`;
          })
          .join('');
      }

      const chip = (r) => `<span class="role-chip" data-role="${esc(r)}">${esc(r)}<button type="button" data-a="unrole" aria-label="ลบตำแหน่ง ${esc(r)}">${icon('x', 14)}</button></span>`;
      function drawUsers() {
        $('[data-rel="users"]').innerHTML = users
          .map((u, n) => {
            const p = store.get('programs', u.id);
            if (!p) return '';
            return `<div class="rel" data-u="${n}">${nodeBtn(p)}
              <button class="icon-btn sm" data-a="unuser" aria-label="เอาแผนกนี้ออก">${icon('x', 16)}</button>
              <div class="rel-roles">${u.roles.map(chip).join('')}<input data-role-input list="role-names" placeholder="+ ตำแหน่ง" maxlength="40" aria-label="เพิ่มตำแหน่ง" enterkeyhint="done"></div>
              <input data-u-use value="${esc(u.use)}" placeholder="ใช้ทำอะไร (ถ้ามี)" maxlength="120" aria-label="ใช้ทำอะไร"></div>`;
          })
          .join('');
      }

      // ของที่รู้จากการ์ดอื่น ดูอย่างเดียว แตะเพื่อไปที่การ์ดนั้น
      // แผนผังเฉพาะการ์ดใบนี้ วาดใหม่เมื่อการเชื่อมต่อเปลี่ยน
      let flow = '';
      function drawFlow() {
        const map = soloMap(rec.id);
        // การ์ดที่กำลังสร้างใหม่ไม่ต้องบอก ช่องที่พิมพ์อยู่จะได้ไม่ขยับ
        const html = map || (rec.id && !fresh && kind === 'program' ? noFlow('<button class="ps-chip" data-a="add-ins">📥 รับข้อมูลจาก</button><button class="ps-chip" data-a="add-outs">📤 ส่งข้อมูลไปที่</button>') : '');
        if (html === flow) return;
        flow = html;
        // แผนผังอยู่เหนือช่องที่กำลังพิมพ์ สูงขึ้นหรือเตี้ยลงแล้วข้อความต้องไม่เลื่อนหนี
        const box = $('[data-flow]');
        const scroll = $('[data-scroll]');
        const above = box.getBoundingClientRect().bottom < scroll.getBoundingClientRect().top + 1;
        const before = box.offsetHeight;
        const top = scroll.scrollTop;
        box.innerHTML = html && `<section class="ps" ${map ? 'data-sec="flow"' : ''}><h3 class="ps-head"><span>🗺️</span><span>เส้นทางข้อมูล</span></h3>${map ? `<div class="map-card">${map}</div>` : html}</section>`;
        centerMaps(box);
        if (above && before) scroll.scrollTop = top + box.offsetHeight - before;
      }
      function drawRefs() {
        const row = (p, sub) => `<button class="row" data-a="visit" data-id="${p.id}"><span class="emoji-tile">${esc(W.nodeIcon(p))}</span><span class="row-text"><span class="row-title">${esc(p.name)}</span>${sub ? `<span class="row-sub">${esc(sub)}</span>` : ''}</span>${icon('right', 18)}</button>`;
        const box = (t, rows) => (rows.length ? `<section class="ps ps-ref"><h3 class="ps-head">${esc(t)}</h3><div class="list card">${rows.join('')}</div></section>` : '');
        const used = rec.id ? W.usedBy(rec.id) : [];
        const byRole = rec.id ? [...W.rolesOf(rec.id).map((r) => [r, used.filter((u) => u.roles.includes(r))]), ['ทุกตำแหน่ง / ไม่ระบุตำแหน่ง', used.filter((u) => !u.roles.length)]].filter(([, l]) => l.length) : [];
        const from = rec.id ? W.stepsInto(rec.id) : [];
        const jobs = rec.id ? W.routines().filter((h) => h.programId === rec.id) : [];
        $('[data-refs]').innerHTML = `
          ${byRole.map(([r, l]) => box(`โปรแกรมที่ใช้ · ${r}`, l.map((u) => row(u.program, u.use || u.program.does)))).join('')}
          ${box('เข้ามาจากขั้นตอนของ', from.map((s) => row(s.node, `ข้อ ${s.n}${s.text ? ` · ${B.inlineText(s.text)}` : ''}`)))}
          ${jobs.length ? `<p class="hint">ใช้ในงานประจำ: ${esc(jobs.map((h) => h.name).join(', '))}</p>` : ''}`;
      }

      function drawStarter() {
        const show = fresh && isBlank(collect());
        $('[data-starter]').innerHTML = show
          ? `<div class="np-starter"><p class="hint">จดแค่ชื่อกับวิธีใช้ก่อนก็พอ ที่เหลือค่อยกลับมาเติม<br>${touchOnly ? 'ข้อไหนพาไปอีกโปรแกรม แตะปุ่ม "ไปโปรแกรม" ที่แถบล่าง' : 'พิมพ์ / ในวิธีใช้ เพื่อบอกว่าข้อนั้นพาไปโปรแกรมไหน'}</p></div>`
          : '';
      }

      // ชื่อซ้ำกับการ์ดอื่น: ไม่ห้าม แค่บอก เผื่อมีการ์ดเปล่าที่สร้างไว้แล้ว
      function drawTwin() {
        const twin = W.findProgram(title.value, rec.id);
        $('[data-twin]').innerHTML = twin ? `<div class="notice soft">${icon('flag')}<span>มีการ์ดชื่อ "${esc(twin.name)}" อยู่แล้ว</span><button class="btn btn-sm" data-a="visit" data-id="${twin.id}">เปิดใบนั้น</button></div>` : '';
      }

      // ---------- พิมพ์ในช่องธรรมดา ----------

      page.addEventListener('input', (e) => {
        const el = e.target;
        if (el === title) {
          if (fresh && !picked) setKind(W.guessKind(title.value));
          drawTwin();
        } else if (el.matches('[data-l-label]')) linkOf(el).label = el.value;
        else if (el.matches('[data-u-use]')) users[el.closest('[data-u]').dataset.u].use = el.value;
        // เลือกตำแหน่งจากรายการที่แนะนำ หรือพิมพ์ , ให้เป็นป้ายเลย
        else if (el.matches('[data-role-input]') && (e.inputType === 'insertReplacementText' || !e.inputType || /[,،]/.test(el.value))) keepRole(el);
        drawStarter();
      });
      for (const el of [does, where])
        el.addEventListener('keydown', (e) => {
          if (e.isComposing || e.shiftKey) return;
          const down = e.key === 'Enter' || (e.key === 'ArrowDown' && el.selectionStart === el.value.length);
          if (down) {
            e.preventDefault();
            beside(el === does ? 'does' : 'where', 1);
          } else if (e.key === 'ArrowUp' && !el.selectionStart && !el.selectionEnd) {
            e.preventDefault();
            if (el === does) caretEnd(title);
            else beside('where', -1);
          }
        });
      page.addEventListener('keydown', (e) => {
        if (e.isComposing) return;
        if (e.target.matches?.('[data-role-input]') && (e.key === 'Enter' || e.key === ',')) {
          e.preventDefault();
          keepRole(e.target);
        } else if (e.key === 'Enter' && e.target.matches?.('[data-l-label], [data-u-use]')) e.target.blur();
      });
      page.addEventListener('focusout', (e) => e.target.matches?.('[data-role-input]') && keepRole(e.target));

      const linkOf = (el) => (el.closest('[data-rel]').dataset.rel === 'ins' ? ins : outs)[el.closest('[data-l]').dataset.l];

      // ตำแหน่งที่พิมพ์ไว้กลายเป็นป้าย (คั่นหลายตำแหน่งด้วย , ได้)
      function keepRole(input) {
        if (!input.value.trim()) return;
        const u = users[input.closest('[data-u]').dataset.u];
        const next = addRoles(u.roles, input.value);
        for (const r of next.slice(u.roles.length)) input.insertAdjacentHTML('beforebegin', chip(r));
        u.roles = next;
        input.value = '';
        touched();
      }

      function setKind(k) {
        if (k === kind) return;
        // ไอคอนยังเป็นของชนิดเดิมอยู่ เปลี่ยนตามชนิดใหม่
        if (emoji === W.KINDS[kind].icon) emoji = W.KINDS[k].icon;
        kind = k;
        drawHead();
        drawSections();
        steps.redraw();
      }

      // ---------- หน้าต่างเลือก ----------

      function pickKind() {
        openSheet({
          title: 'การ์ดนี้คืออะไร',
          body: `<div class="list card">${Object.entries(W.KINDS)
            .map(([k, v]) => `<button class="row" data-k="${k}"><span class="emoji-tile">${v.icon}</span><span class="row-text"><span class="row-title">${v.name}</span></span>${k === kind ? icon('check', 18) : ''}</button>`)
            .join('')}</div>`,
          onMount(sheet, close) {
            sheet.querySelector('.list').onclick = (e) => {
              const row = e.target.closest('[data-k]');
              if (!row) return;
              picked = true;
              close();
              setKind(row.dataset.k);
              save();
            };
          },
        });
      }

      function addTo(k) {
        opened.add(k);
        drawSections();
        setFold(k, false);
        if (k === 'users')
          return pickCard({
            title: 'แผนกไหนใช้',
            only: 'person',
            skip: [rec.id, ...users.map((u) => u.id)],
            onPick(to) {
              users.push({ id: to, roles: [], use: '' });
              drawUsers();
              save();
              $(`[data-u="${users.length - 1}"] [data-role-input]`).focus();
            },
          });
        pickCard({
          title: k === 'ins' ? 'รับข้อมูลมาจากไหน' : 'ส่งข้อมูลไปที่ไหน',
          skip: [rec.id],
          onPick(to) {
            const list = k === 'ins' ? ins : outs;
            list.push({ id: to, label: '', part: '', how: '', when: '', who: '', next: '' });
            drawLinks(k);
            save();
            $(`[data-rel="${k}"] [data-l="${list.length - 1}"] [data-l-label]`).focus();
          },
        });
      }

      // เอาแถวออก ถ้าเคยจดรายละเอียดไว้ถามก่อน
      async function takeOff(list, item, filled, draw) {
        const p = store.get('programs', item.id);
        if (filled(item) && !(await confirmBox(`เอา "${p?.name}" ออก? รายละเอียดที่จดไว้ในแถวนี้จะหายไป แต่การ์ดยังอยู่`, { ok: 'เอาออก', danger: true }))) return;
        list.splice(list.indexOf(item), 1);
        draw();
        save();
      }

      function linkDetail(k, l) {
        const p = store.get('programs', l.id);
        const pills = (name, list, value) => `<div class="chips">${list.map((x) => `<label class="chip"><input type="checkbox" data-pill="${name}" value="${esc(x)}" ${x === value ? 'checked' : ''}><span>${esc(x)}</span></label>`).join('')}</div>`;
        const with1 = (list, v) => (!v || list.includes(v) ? list : [...list, v]);
        openSheet({
          title: `${W.nodeIcon(p)} ${p.name}`,
          guard: false,
          body: `<div class="form">
            <label class="field"><span>${k === 'ins' ? 'แผนกไหนส่งมา' : 'แผนกไหนรับไปทำต่อ'}</span><input data-text="who" list="dept-names" value="${esc(l.who)}" maxlength="60" placeholder="เช่น จัดซื้อ"></label>
            ${k === 'outs' ? `<label class="field"><span>เอาไปทำอะไรต่อ</span><input data-text="next" value="${esc(l.next)}" maxlength="120" placeholder="เช่น เปิดใบสั่งซื้อ"></label>` : ''}
            <label class="field"><span>${k === 'ins' ? 'มาจากส่วนไหนของต้นทาง' : 'ออกจากส่วนไหนของการ์ดนี้'}</span><input data-text="part" value="${esc(l.part)}" maxlength="80" placeholder="${k === 'ins' ? 'เช่น ชีต Stock คอลัมน์ C' : 'เช่น เมนูรายงาน › ยอดขาย'}"></label>
            <div class="field"><span>มายังไง</span>${pills('how', with1(W.HOW, l.how), l.how)}</div>
            <div class="field"><span>บ่อยแค่ไหน</span>${pills('when', with1(W.WHEN, l.when), l.when)}<input data-when value="${W.WHEN.includes(l.when) ? '' : esc(l.when)}" maxlength="30" placeholder="หรือพิมพ์เอง" aria-label="บ่อยแค่ไหน พิมพ์เอง"></div>
            <datalist id="dept-names">${W.programs().filter((o) => W.kindOf(o) === 'person').map((o) => `<option value="${esc(o.name)}">`).join('')}</datalist>
            <div class="sheet-actions"><button type="button" class="btn btn-primary grow" data-close>เสร็จ</button></div></div>`,
          onMount(sheet) {
            sheet.addEventListener('input', (e) => {
              const el = e.target;
              if (el.dataset.text) l[el.dataset.text] = el.value;
              else if (el.matches('[data-when]')) {
                l.when = el.value;
                sheet.querySelectorAll('[data-pill=when]').forEach((x) => (x.checked = x.value === el.value));
              } else if (el.dataset.pill) {
                l[el.dataset.pill] = el.checked ? el.value : '';
                sheet.querySelectorAll(`[data-pill="${el.dataset.pill}"]`).forEach((x) => x !== el && (x.checked = false));
                if (el.dataset.pill === 'when') sheet.querySelector('[data-when]').value = '';
              }
              touched();
            });
          },
          onClose() {
            drawLinks(k);
            save();
          },
        });
      }

      // ยังไม่มีการ์ด: ปิดหน้าว่างนี้แล้วเปิดการ์ดที่ได้จากสรุปแทน
      function paste() {
        save();
        if (rec.id) openProgramPaste({ id: rec.id, onSaved: (to) => to !== rec.id && go(to) });
        else kit.back(() => openProgramPaste({ onSaved: openProgram }));
      }

      function moreMenu() {
        save();
        if (!rec.id) return toast('การ์ดนี้ยังว่างอยู่');
        openSheet({
          title: `${emoji} ${rec.name}`,
          body: `<div class="menu-list"><button data-m="copy">${icon('copy')} คัดลอกเป็นข้อความ ไว้ส่งต่อ</button>
            <button data-m="delete" class="danger">${icon('trash')} ลบการ์ด</button></div>`,
          onMount(sheet, close) {
            sheet.querySelector('.menu-list').onclick = async (e) => {
              const m = e.target.closest('[data-m]')?.dataset.m;
              if (!m) return;
              close();
              if (m === 'copy') copyText(asText(rec));
              else if (await confirmBox(`ลบ "${rec.name}"? การเชื่อมต่อที่เกี่ยวข้องจะหายไปด้วย`, { ok: 'ลบ', danger: true })) {
                kit.drop();
                W.deleteProgram(rec.id, quiet);
                kit.back();
                toast('ลบแล้ว');
              }
            };
          },
        });
      }

      // การ์ดนี้และทุกอย่างที่ชี้มาหา เปลี่ยนไปจากที่แสดงอยู่ไหม
      function snap() {
        const p = rec.id && store.get('programs', rec.id);
        if (!p) return '';
        return JSON.stringify([p, W.programs().map((o) => [o.id, o.name, o.icon, !!o.stub, (o.links || []).filter((l) => l.to === p.id), W.stepsOf(o).filter((s) => s.to === p.id), (o.users || []).filter((u) => u.dept === p.id)])]);
      }

      return {
        id: () => rec.id || '',
        collect,
        commit(v, was) {
          if (!rec.id && isBlank(v)) return false;
          // ถูกลบจากอีกเครื่องระหว่างที่พิมพ์อยู่: ของที่พิมพ์ต้องไม่หาย เขียนกลับไปใหม่
          const cur = (rec.id && store.get('programs', rec.id)) || rec;
          const next = { ...cur, createdAt: cur.createdAt || Date.now() };
          for (const k of ['does', 'where', 'kind', 'icon', 'mine', ...Object.keys(WRITE), 'body']) next[k] = v[k];
          next.name = v.name || W.NO_NAME;
          delete next.stub;
          // ส่วนที่ไม่ได้แก้ไม่ต้องเขียนทับ
          const part = (k) => (rec.id && JSON.stringify(v[k]) === JSON.stringify(was[k]) ? null : v[k]);
          const stub = rec.stub;
          rec = W.saveProgram(next, { ins: part('ins'), outs: part('outs'), steps: part('steps'), users: part('users') }, quiet);
          seen = snap();
          if (stub) drawHead();
          drawFlow();
          for (const k of FOLD) if (has[k]()) settled.add(k);
          drawFolds();
          return true;
        },
        stale: () => {
          const now = snap();
          return !!now && now !== seen;
        },
        load(opts) {
          rec = (rec.id && store.get('programs', rec.id)) || rec;
          kind = W.kindOf(rec);
          emoji = W.nodeIcon(rec);
          mine = !!rec.mine;
          title.value = W.typedName(rec);
          does.value = rec.does || '';
          where.value = rec.where || '';
          const link = (l) => ({ id: l.node.id, label: l.label || '', part: l.part || '', how: l.how || '', when: l.when || '', who: l.who || '', next: l.next || '' });
          ins = rec.id ? W.incoming(rec.id).map(link) : [];
          outs = W.outgoing(rec).map(link);
          users = W.usersOf(rec).map((u) => ({ id: u.dept, roles: [...u.roles], use: u.use }));
          steps.set(W.stepsOf(rec).map((s) => ({ t: 'ol', x: s.text, to: s.to })), opts);
          for (const k of Object.keys(WRITE)) docs[k].set({ body: rec[k] }, opts);
          note.set({ body: rec.body }, opts);
          drawHead();
          drawLinks('ins');
          drawLinks('outs');
          drawUsers();
          drawSections();
          drawFlow();
          settleFolds();
          drawRefs();
          drawTwin();
          drawStarter();
          seen = snap();
        },
        ready: () => fresh && title.focus(),
        show: () => setFold('note', false),
        afterTitle: () => caretEnd(does),
        // การ์ดใหม่ที่ลบทุกอย่างทิ้ง ไม่ต้องเหลือการ์ดเปล่าไว้
        end() {
          if (fresh && rec.id && isBlank(collect())) W.deleteProgram(rec.id, quiet);
        },
        tool(k) {
          if (k !== 'go') return false;
          pickCard({ title: 'ข้อนี้พาไปโปรแกรมไหน', skip: [rec.id], none: steps.state().to ? 'ไม่พาไปไหน' : '', onPick: (to) => steps.cmd('go', to) });
          return true;
        },
        click(a, el) {
          if (a === 'more') moreMenu();
          else if (a === 'paste') paste();
          else if (a === 'study') {
            save();
            openStudy(rec.id, { here: true });
          } else if (a === 'fold') setFold(el.dataset.k, !shut.has(el.dataset.k));
          else if (a === 'jump') jump(el.dataset.k);
          else if (a === 'visit') go(el.dataset.id);
          else if (a === 'kind') pickKind();
          else if (a === 'icon')
            pickEmoji({
              title: 'ไอคอนของการ์ด',
              remove: emoji === W.KINDS[kind].icon ? '' : 'ใช้ไอคอนของชนิด',
              onPick(v) {
                emoji = v || W.KINDS[kind].icon;
                drawHead();
                save();
              },
            });
          else if (a === 'mine') {
            mine = !mine;
            drawHead();
            save();
          } else if (a === 'open') {
            const { k } = el.dataset;
            if (['ins', 'outs', 'users'].includes(k)) return addTo(k);
            opened.add(k);
            drawSections();
            if (k === 'where') where.focus();
            else docs[k].focus('start');
          } else if (a.startsWith('add-')) addTo(a.slice(4));
          else if (a === 'detail') linkDetail(el.closest('[data-rel]').dataset.rel, linkOf(el));
          else if (a === 'unlink') {
            const k = el.closest('[data-rel]').dataset.rel;
            const list = k === 'ins' ? ins : outs;
            takeOff(list, linkOf(el), (l) => l.label || l.part || l.how || l.when || l.who || l.next, () => drawLinks(k));
          } else if (a === 'unuser') takeOff(users, users[el.closest('[data-u]').dataset.u], (u) => u.roles.length || u.use, drawUsers);
          else if (a === 'unrole') {
            const u = users[el.closest('[data-u]').dataset.u];
            const tag = el.closest('[data-role]');
            u.roles = u.roles.filter((r) => r !== tag.dataset.role);
            tag.remove();
            save();
          }
        },
      };
    },
  });
}

function addRoles(roles, text = '') {
  const out = [...roles];
  for (const r of text.split(/[,،]/).map((x) => x.trim()).filter(Boolean)) if (!out.some((x) => x.toLowerCase() === r.toLowerCase())) out.push(r);
  return out;
}

// การ์ดเป็นข้อความล้วน ไว้วางใน LINE หรืออีเมล
function asText(p) {
  const kind = W.kindOf(p);
  const block = (k, text) => text && `${SECTIONS[k][0]} ${SECTIONS[k][1](kind)}\n${text}`;
  const link = (l) => `• ${[l.node.name, l.label, l.who, l.next, l.part, l.how, l.when].filter(Boolean).join(' · ')}`;
  const doc = (body) => B.toPlainText(B.parseBody(body));
  return [
    [`${W.nodeIcon(p)} ${p.name}`, p.does].filter(Boolean).join('\n'),
    block('about', doc(p.about)),
    block('users', W.usersOf(p).map((u) => `• ${[u.node.name, u.roles.join(', '), u.use].filter(Boolean).join(' · ')}`).join('\n')),
    block('where', p.where),
    block('steps', W.stepsText(W.stepsOf(p))),
    block('calc', doc(p.calc)),
    block('data', doc(p.data)),
    block('ins', W.incoming(p.id).map(link).join('\n')),
    block('outs', W.outgoing(p).map(link).join('\n')),
    block('asks', doc(p.asks)),
    block('issues', doc(p.issues)),
    doc(p.body),
  ]
    .filter(Boolean)
    .join('\n\n');
}
