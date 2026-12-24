// หน้างาน: งานประจำวัน · สินค้า (ชุดหน้าตาเหมือน เทียบ ควิซ) · โปรแกรม (อยู่ใน workprograms.js)
// หน้าจดของสินค้าแต่ละตัวอยู่ใน productpage.js

import * as store from '../store.js';
import * as L from '../logic.js';
import * as W from '../work.js';
import { autoTick } from '../learn.js';
import { esc, uid, today } from '../utils.js';
import { icon, openSheet, confirmBox, toast, emptyState, progress } from '../ui.js';
import { habitRow, habitAction, editHabit } from './habits.js';
import { plain } from '../blocks.js';
import { resize } from '../slips.js';
import { photo, setPhoto, fillPhotos, storePhoto } from './photos.js';
import { pickWord } from './pickers.js';
import { openProduct } from './productpage.js';
import { openProgram } from './programpage.js';
import { openProgramPaste, copyProgramPrompt } from './programpaste.js';
import { studySection, studyClick, mountSay } from './programstudy.js';
import { programsTab, programsAct, mountPrograms, centerMaps, factRows, privacyHint } from './workprograms.js';

let tab = 'today';
let query = '';
let group = '';

const TABS = { today: 'วันนี้', products: 'สินค้า', programs: 'โปรแกรม' };

// มาจากหน้าอื่น เปิดที่แท็บนี้เลย
export function openWorkTab(name) {
  tab = name;
  location.hash = '#/work';
}

// ---------- รูปชุด ----------

// เลือกรูป / เอารูปออก ในฟอร์มชุด
function photoPicker(sheet, ph) {
  const state = { blob: null, drop: false };
  const box = sheet.querySelector('.photo-lg');
  const noPhoto = sheet.querySelector('[data-nophoto]');
  sheet.querySelector('[data-file]').onchange = async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      state.blob = await resize(file, 1000);
      state.drop = false;
      noPhoto.hidden = false;
      box.innerHTML = `<img src="${URL.createObjectURL(state.blob)}" alt="">`;
    } catch (err) {
      console.error(err);
      toast('เปิดรูปนี้ไม่ได้ ลองรูปอื่น');
    }
  };
  noPhoto.onclick = () => {
    state.blob = null;
    state.drop = true;
    noPhoto.hidden = true;
    box.textContent = ph;
  };
  return state;
}

// ใส่รูปที่เลือกลงใน record คืน false ถ้าเก็บรูปไม่สำเร็จ
async function applyPhoto(rec, state) {
  if (!state.blob && !state.drop) return true;
  const id = state.blob ? await storePhoto(state.blob) : '';
  if (state.blob && !id) return false;
  rec.imageId = id;
  rec.imageFileId = '';
  return true;
}

const photoField = (inner, has) => `<div class="photo-field">${inner}
  <div class="photo-btns"><label class="btn btn-sm">${icon('camera', 16)} ${has ? 'เปลี่ยนรูป' : 'ใส่รูป'}<input type="file" accept="image/*" hidden data-file></label>
  <button type="button" class="link" data-nophoto ${has ? '' : 'hidden'}>เอารูปออก</button></div></div>`;

// ---------- หน้า ----------

export function render(root) {
  root.innerHTML = `
    <header class="page-head"><h1>งาน</h1></header>
    <nav class="tabs" role="tablist">
      ${Object.entries(TABS).map(([k, v]) => `<button role="tab" class="${k === tab ? 'sel' : ''}" aria-selected="${k === tab}" data-tab="${k}">${v}</button>`).join('')}
    </nav>
    ${{ today: todayTab, products: productsTab, programs: programsTab }[tab]()}
    <div class="fab-space"></div>
    <button class="fab" data-act="add" aria-label="เพิ่ม">${icon('plus', 26)}</button>`;
  fillPhotos(root);
  centerMaps(root);
  mountPrograms(root);
  mountSay(root);

  const search = root.querySelector('[data-search]');
  if (search)
    search.oninput = () => {
      query = search.value;
      root.querySelector('[data-products]').innerHTML = productList();
      fillPhotos(root);
    };

  root.onclick = (e) => {
    const t = e.target.closest('[data-tab]');
    if (t) {
      tab = t.dataset.tab;
      return render(root);
    }
    if (studyClick(e)) return;
    const el = e.target.closest('[data-act]');
    if (!el) return;
    const id = el.closest('[data-id]')?.dataset.id;
    if (el.closest('.habit-row') && habitAction(el.dataset.act, store.get('habits', id), today())) return;
    if (tab === 'programs' && programsAct(el.dataset.act, el)) return render(root);
    switch (el.dataset.act) {
      case 'add':
        return { today: addRoutine, products: addProductMenu, programs: () => openProgram() }[tab]();
      case 'quiz':
        return openQuiz();
      case 'quiz-habit':
        return editHabit({ name: 'ทบทวนสินค้า', icon: '📦', areaId: 'a_work', auto: 'quiz', work: true, freq: { kind: 'weekdays', days: [1, 2, 3, 4, 5] }, startDate: today() });
      case 'group':
        group = el.dataset.group;
        return render(root);
      case 'import':
        return importSheet();
      case 'compare':
        return pickCompare();
      case 'new-set':
        return editSet();
      case 'sets-from-similar': {
        const n = W.setsFromSimilar();
        return toast(`รวมเป็น ${n} ชุดแล้ว แตะชุดเพื่อตั้งชื่อและหัวข้อที่ต่างกัน`);
      }
      case 'sets-skip':
        return store.setSettings({ simToSetsDone: true });
      case 'product':
        return openProduct(id);
      case 'set':
        return openSet(id);
      case 'program':
        return openProgram(id);
      case 'paste-sum':
        return openProgramPaste({ onSaved: openProgram });
      case 'copy-prompt':
        return copyProgramPrompt();
    }
  };
}

// ---------- งานประจำวัน ----------

const addRoutine = () => editHabit({ icon: '📋', work: true, areaId: 'a_work', freq: { kind: 'weekdays', days: [1, 2, 3, 4, 5] }, startDate: today() });

function todayTab() {
  const t = today();
  const all = W.routines();
  const list = all.filter((h) => L.isDue(h, t) && L.isActiveOn(h, t));
  const done = list.filter((h) => L.isDone(h, t)).length;
  const products = W.products();
  const ready = W.quizCount(); // ตัวที่ควิซถามได้
  const hasQuizHabit = L.activeHabits().some((h) => h.auto === 'quiz');
  return `
    <div class="row-between section-label"><span>งานประจำวัน</span><span class="muted">${list.length ? `${done}/${list.length}` : ''}</span></div>
    ${list.length ? progress(done / list.length) : ''}
    <div class="list card">
      ${
        list.length
          ? list
              .map((h) => {
                const p = h.programId && store.get('programs', h.programId);
                return `${habitRow(h, t)}${p ? `<button class="how-to" data-act="program" data-id="${p.id}">${icon('link', 14)} วิธีทำ: ${esc(p.name)}</button>` : ''}`;
              })
              .join('')
          : emptyState(all.length ? 'วันนี้ไม่มีงานประจำที่ต้องทำ' : 'ยังไม่มีงานประจำ กด + เพื่อเพิ่ม เช่น เช็กสต๊อก ปิดยอด')
      }
    </div>
    <p class="hint center">งานในหน้านี้เป็นกิจวัตรด้วย ติ๊กที่ไหนก็อัปเดตทั้งสองหน้า</p>
    ${studySection()}
    <h3 class="section-label">จำสินค้า</h3>
    <button class="card pad review-card ${ready ? 'has-due' : ''}" data-act="quiz" ${ready ? '' : 'disabled'}>
      <span class="emoji-tile">📦</span>
      <span class="row-text"><b>ควิซสินค้า</b><span class="muted small">${quizSub(ready, products.length)}</span></span>
      ${ready ? icon('right') : ''}
    </button>
    ${ready && !hasQuizHabit ? `<button class="add-row" data-act="quiz-habit">${icon('plus', 18)} ตั้งเป็นกิจวัตร ทำควิซจบแล้วติ๊กให้เอง</button>` : ''}`;
}

function quizSub(ready, total) {
  if (total < 2) return 'เพิ่มสินค้าอย่างน้อย 2 ตัวก่อน';
  if (!ready) return 'เติมจุดสังเกตหรือใช้ทำอะไรให้สินค้าก่อน';
  return `สุ่มจาก ${ready} ตัว ${ready < total ? `อีก ${total - ready} ตัวยังไม่มีข้อมูลให้ถาม` : 'ตัวที่ตอบผิดจะออกบ่อยขึ้น'}`;
}

// ---------- สินค้า ----------

const sub = (p) => [p.look, p.code].filter(Boolean).join(' · ') || p.group || 'ยังไม่มีรายละเอียด';

const haystack = (p) => {
  const s = W.setOf(p);
  return [p.code, p.name, p.group, p.look, p.use, p.gear, p.mount, p.feature, p.material, plain(p.note), s?.name, ...Object.values(p.values || {}), ...W.ownFields().map((f) => W.ownValue(p, f.name))].join(' ').toLowerCase();
};

// เลขลำดับหน้าแถว (ใส่เฉพาะรายการหลัก ตอนค้นหาไม่ใส่ เลขจะได้ไม่สลับ)
const num = (n) => (n ? `<span class="row-num">${n}</span>` : '');

const productRow = (p, withSet = false, n = 0) => {
  const s = withSet && W.setOf(p);
  return `<button class="row" data-act="product" data-id="${p.id}">${num(n)}${photo(p)}
    <span class="row-text"><span class="row-title">${esc(p.name)}</span><span class="row-sub">${esc(s ? `ชุด ${s.name} · ${sub(p)}` : sub(p))}</span></span>
    ${p.similar?.length ? `<span class="muted small">คล้าย ${p.similar.length}</span>` : ''}${icon('right', 18)}</button>`;
};

const setSub = (s, list) => (s.fields?.length ? `ต่างกันที่ ${s.fields.map((f) => f.name).join(', ')}` : '') || s.common || list.map((p) => p.name).join(', ') || 'ยังไม่มีสินค้าในชุด';

const setRow = (s, list, n = 0) => `<button class="row" data-act="set" data-id="${s.id}">${num(n)}${setPhoto(s)}
  <span class="row-text"><span class="row-title">${esc(s.name)}</span><span class="row-sub">${esc(setSub(s, list))}</span></span>
  <span class="badge">${list.length} รุ่น</span>${icon('right', 18)}</button>`;

// ไม่ได้ค้นหา: ชุดรวมเป็นการ์ดเดียวอยู่ก่อน ตามด้วยสินค้าที่ไม่มีชุด / ค้นหา: แสดงทีละตัว
function productList() {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const all = W.products().filter((p) => !group || p.group === group);
  if (words.length) {
    const list = all.filter((p) => words.every((w) => haystack(p).includes(w)));
    const sets = group ? [] : W.sets().filter((s) => words.every((w) => s.name.toLowerCase().includes(w)));
    return [...sets.map((s) => setRow(s, W.members(s.id))), ...list.map((p) => productRow(p, true))].join('') || emptyState('ไม่พบสินค้า');
  }
  const sets = W.sets()
    .map((s) => ({ s, list: all.filter((p) => p.setId === s.id) }))
    .filter((x) => x.list.length || !group);
  const loose = all.filter((p) => !W.setOf(p));
  if (!sets.length && !loose.length) return emptyState(group ? 'ไม่พบสินค้า' : 'ยังไม่มีสินค้า กด + เพื่อเพิ่ม หรือวางจาก Excel');
  return [...sets.map(({ s, list }, i) => setRow(s, list, i + 1)), ...loose.map((p, i) => productRow(p, false, sets.length + i + 1))].join('');
}

// กรอกแล้วกี่ตัว (ของกลุ่มที่เลือกอยู่) เลขหน้าแถวนับชุดเป็นหนึ่ง จึงบอกจำนวนตัวจริงไว้ตรงนี้
function filledText() {
  const list = W.products().filter((p) => !group || p.group === group);
  const n = list.filter(W.isFilled).length;
  return n === list.length ? `${n} ตัว กรอกครบแล้ว` : `กรอกแล้ว ${n} จาก ${list.length} ตัว`;
}

function productsTab() {
  const groups = W.groups();
  if (group && !groups.includes(group)) group = '';
  const n = W.products().length;
  const clusters = store.settings().simToSetsDone ? [] : W.similarClusters();
  return `
    <label class="search-box">${icon('search', 18)}<input type="search" placeholder="ค้นหารหัส ชื่อ ชุด หรือจุดสังเกต" value="${esc(query)}" data-search aria-label="ค้นหาสินค้า"></label>
    ${groups.length ? `<div class="filter-chips">${['', ...groups].map((g) => `<button class="fchip ${g === group ? 'sel' : ''}" data-act="group" data-group="${esc(g)}">${esc(g || 'ทั้งหมด')}</button>`).join('')}</div>` : ''}
    ${
      clusters.length
        ? `<div class="card pad sim-banner"><b>รวมตัวที่หน้าตาคล้ายกันเป็นชุดไหม</b>
            <p class="muted small">มีสินค้าที่ติ๊ก "หน้าตาคล้ายกับ" ถึงกันไว้ ${clusters.length} กลุ่ม (${esc(clusters.map((c) => c.map((p) => p.name).join(' / ')).slice(0, 2).join(', '))}${clusters.length > 2 ? ' …' : ''}) รวมเป็นชุดแล้วจะเทียบทั้งชุดและทำควิซในชุดได้</p>
            <div class="sheet-actions"><button class="btn" data-act="sets-skip">ไม่ต้อง</button><button class="btn btn-primary grow" data-act="sets-from-similar">รวมเป็นชุด</button></div></div>`
        : ''
    }
    <div class="btn-grid work-tools three">
      <button class="btn" data-act="compare" ${n > 1 ? '' : 'disabled'}>${icon('board', 18)} เทียบ</button>
      <button class="btn" data-act="new-set">${icon('grid', 18)} ชุดใหม่</button>
      <button class="btn" data-act="import">${icon('upload', 18)} วางจาก Excel</button>
    </div>
    ${n ? `<div class="row-between list-count"><span>${esc(group || 'ทั้งหมด')}</span><span>${filledText()}</span></div>` : ''}
    <div class="list card" data-products>${productList()}</div>
    <p class="hint center">ชุด = สินค้าที่หน้าตาเหมือนกันแต่ต่างกันนิดหน่อย แตะชุดเพื่อเทียบทุกตัวในชุด</p>
    ${privacyHint}`;
}

function addProductMenu() {
  openSheet({
    title: 'เพิ่มสินค้า',
    body: `<div class="menu-list"><button data-m="one">${icon('plus')} เพิ่มทีละตัว</button><button data-m="set">${icon('grid')} สร้างชุดหน้าตาเหมือน</button><button data-m="import">${icon('upload')} วางหลายตัวจาก Excel</button></div>`,
    onMount(sheet, close) {
      sheet.querySelector('.menu-list').onclick = (e) => {
        const m = e.target.closest('[data-m]')?.dataset.m;
        if (!m) return;
        close();
        if (m === 'one') openProduct('', { group });
        else if (m === 'set') editSet();
        else importSheet();
      };
    },
  });
}

// ---------- ชุดหน้าตาเหมือน ----------

export function openSet(id) {
  const s = store.get('productSets', id);
  if (!s) return;
  const list = W.members(id);
  let end;
  openSheet({
    title: `🗂️ ${s.name}`,
    body: `<div class="form">
      ${s.imageId ? photo(s, 'photo-full', 'productSets', '🗂️') : ''}
      ${factRows([['ที่เหมือนกันทุกตัว', s.common]])}
      ${list.length ? '<div data-compare></div>' : '<p class="hint">ยังไม่มีสินค้าในชุดนี้ กดแก้ไขชุดเพื่อเลือกสินค้า</p>'}
      ${list.length && !s.fields?.length && !W.ownFields().length ? '<p class="hint">อยากเทียบเรื่องอื่นด้วย เช่น ขนาด วัตต์ สีฝา กด เพิ่มหัวข้อ ใต้ตารางได้เลย</p>' : ''}
      <div class="sheet-actions">
        <button class="btn" data-a="add">${icon('plus', 18)} สินค้าใหม่ในชุด</button>
        <button class="btn btn-primary grow" data-a="edit">${icon('edit', 18)} แก้ไขชุด</button></div></div>`,
    onMount(sheet, close) {
      fillPhotos(sheet);
      const box = sheet.querySelector('[data-compare]');
      if (box)
        end = mountCompare(
          box,
          list.map((p) => p.id),
          (pid) => {
            close();
            openProduct(pid);
          },
          { fold: true },
        );
      sheet.addEventListener('click', (e) => {
        const a = e.target.closest('[data-a]')?.dataset.a;
        if (!a) return;
        close();
        if (a === 'add') openProduct('', { setId: id, group: list[0]?.group || group });
        else editSet(store.get('productSets', id));
      });
    },
    onClose: () => end?.(),
  });
}

function editSet(s) {
  const isNew = !s;
  s ??= { name: '', common: '', fields: [], imageId: '', imageFileId: '' };
  const all = W.products();
  // ค่าที่กำลังกรอกของแต่ละตัวในชุด { productId: { look, values } }
  const rows = {};
  for (const p of all) if (s.id && p.setId === s.id) rows[p.id] = { look: p.look || '', values: { ...(p.values || {}) } };
  const fields = (s.fields || []).map((f) => ({ ...f }));
  if (!fields.length) fields.push({ id: uid(), name: '' });
  const fieldLine = (f) => `<div class="field-line" data-frow="${f.id}"><input data-fname value="${esc(f.name)}" placeholder="เช่น ขนาด วัตต์ สีฝา" maxlength="30" aria-label="ชื่อหัวข้อ">
    <button type="button" class="icon-btn sm" data-del-field aria-label="ลบหัวข้อ">${icon('x', 16)}</button></div>`;
  const grid = () => {
    const list = all.filter((p) => rows[p.id]);
    if (!list.length) return '<p class="hint">เลือกสินค้าในชุดด้านบน แล้วกรอกค่าของแต่ละตัวตรงนี้</p>';
    const named = fields.filter((f) => f.name.trim());
    return list
      .map(
        (p) => `<div class="set-member"><div class="set-member-head">${photo(p)}<b>${esc(p.name)}</b>${p.code ? `<small class="muted">${esc(p.code)}</small>` : ''}</div>
        <div class="set-vals">${named.map((f) => `<label class="field"><span>${esc(f.name)}</span><input data-pid="${p.id}" data-fid="${f.id}" value="${esc(rows[p.id].values[f.id] || '')}" maxlength="80"></label>`).join('')}
          <label class="field wide"><span>จุดสังเกต</span><input data-pid="${p.id}" data-look value="${esc(rows[p.id].look)}" placeholder="ดูตรงไหนรู้ว่าเป็นตัวนี้" maxlength="200"></label></div></div>`
      )
      .join('');
  };
  openSheet({
    title: isNew ? 'สร้างชุดหน้าตาเหมือน' : 'แก้ไขชุด',
    body: `<form class="form" novalidate>
      ${photoField(s.imageId ? photo(s, 'photo-lg', 'productSets', '🗂️') : '<span class="photo-lg p-photo">🗂️</span>', !!s.imageId)}
      <label class="field"><span>ชื่อชุด</span><input name="name" value="${esc(s.name)}" maxlength="60" placeholder="เช่น ปั๊มน้ำรุ่น X" autofocus></label>
      <label class="field"><span>ที่เหมือนกันทุกตัว</span><textarea name="common" rows="2" placeholder="เช่น ตัวเครื่องสีเทา กล่องขนาดเท่ากัน">${esc(s.common)}</textarea></label>
      <div class="field"><span>หัวข้อที่ต่างกัน</span><div data-fields>${fields.map(fieldLine).join('')}</div>
        <button type="button" class="link link-plain" data-add-field>+ เพิ่มหัวข้อ</button></div>
      <div class="field"><span>สินค้าในชุด</span>
        ${all.length > 8 ? '<input type="search" data-find placeholder="ค้นหาเพื่อเลือก" aria-label="ค้นหาสินค้า">' : ''}
        ${
          all.length
            ? `<div class="chips similar-pick">${all
                .map((o) => {
                  const other = o.setId && o.setId !== s.id ? W.setOf(o) : null;
                  return `<label class="chip" data-name="${esc(`${o.name} ${o.code}`.toLowerCase())}"><input type="checkbox" data-member value="${o.id}" ${rows[o.id] ? 'checked' : ''}><span>${esc(o.name)}${o.code ? ` <small>${esc(o.code)}</small>` : ''}${other ? ` <small>· อยู่ชุด ${esc(other.name)}</small>` : ''}</span></label>`;
                })
                .join('')}</div>`
            : '<p class="hint">ยังไม่มีสินค้า เพิ่มสินค้าก่อน หรือบันทึกชุดไว้แล้วกด "สินค้าใหม่ในชุด"</p>'
        }</div>
      <div class="field"><span>ค่าของแต่ละตัว</span><div data-grid>${grid()}</div></div>
      <div class="sheet-actions">
        ${isNew ? '' : `<button type="button" class="btn btn-danger-ghost" data-delete>${icon('trash', 18)} ลบชุด</button>`}
        <button class="btn btn-primary grow">บันทึก</button></div>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      const pic = photoPicker(sheet, '🗂️');
      const gridBox = form.querySelector('[data-grid]');
      const redraw = () => {
        gridBox.innerHTML = grid();
        fillPhotos(gridBox);
      };
      fillPhotos(sheet);
      form.addEventListener('input', (e) => {
        const t = e.target;
        if (t.matches('[data-fname]')) {
          fields.find((f) => f.id === t.closest('[data-frow]').dataset.frow).name = t.value;
          redraw();
        } else if (t.dataset.pid && t.dataset.fid) rows[t.dataset.pid].values[t.dataset.fid] = t.value;
        else if (t.dataset.pid && 'look' in t.dataset) rows[t.dataset.pid].look = t.value;
        else if (t.matches('[data-find]')) {
          const w = t.value.toLowerCase().trim();
          for (const c of sheet.querySelectorAll('.similar-pick .chip')) c.hidden = !c.querySelector('input').checked && !c.dataset.name.includes(w);
        }
      });
      form.addEventListener('change', (e) => {
        if (!e.target.matches('[data-member]')) return;
        const p = store.get('products', e.target.value);
        if (e.target.checked) rows[p.id] ??= { look: p.look || '', values: p.setId === s.id ? { ...(p.values || {}) } : {} };
        else delete rows[p.id];
        redraw();
      });
      form.addEventListener('click', (e) => {
        if (e.target.closest('[data-add-field]')) {
          const f = { id: uid(), name: '' };
          fields.push(f);
          form.querySelector('[data-fields]').insertAdjacentHTML('beforeend', fieldLine(f));
          form.querySelector(`[data-frow="${f.id}"] input`).focus();
        } else if (e.target.closest('[data-del-field]')) {
          const row = e.target.closest('[data-frow]');
          fields.splice(fields.findIndex((f) => f.id === row.dataset.frow), 1);
          row.remove();
          redraw();
        }
      });
      form.onsubmit = async (e) => {
        e.preventDefault();
        const f = form.elements;
        const name = f.name.value.trim();
        if (!name) return f.name.focus();
        const twin = W.findSet(name);
        if (twin && twin.id !== s.id) return toast(`มีชุดชื่อ "${twin.name}" แล้ว`);
        const named = fields.filter((x) => x.name.trim()).map((x) => ({ id: x.id, name: x.name.trim() }));
        if (new Set(named.map((x) => x.name.toLowerCase())).size < named.length) return toast('มีหัวข้อชื่อซ้ำกัน');
        const next = { ...((s.id && store.get('productSets', s.id)) || s), name, common: f.common.value.trim(), fields: named };
        next.createdAt ??= Date.now();
        if (!(await applyPhoto(next, pic))) return;
        const moved = Object.keys(rows).filter((id) => {
          const p = store.get('products', id);
          return p?.setId && p.setId !== s.id;
        }).length;
        W.saveSet(next, rows);
        close();
        toast(moved ? `บันทึกแล้ว · ย้ายมาจากชุดอื่น ${moved} ตัว` : 'บันทึกแล้ว');
      };
      sheet.querySelector('[data-delete]')?.addEventListener('click', async () => {
        if (!(await confirmBox(`ลบชุด "${s.name}"? สินค้าในชุดยังอยู่ แต่ค่าของหัวข้อที่ต่างกันจะหายไป`, { ok: 'ลบชุด', danger: true }))) return;
        W.deleteSet(s.id);
        close();
      });
    },
  });
}

// ---------- เทียบสินค้า ----------

// หัวข้อที่มีทุกตัว [ชื่อ, ช่องใน product, แก้ในตารางแบบไหน] แบบว่าง = แก้ในหน้าสินค้า
const BUILT_IN = [
  ['รหัส', 'code', 'line'],
  ['ชุด', 'set', ''],
  ['จุดสังเกต', 'look', 'text'],
  ['กลุ่ม', 'group', 'pick'],
  ['ใช้ทำอะไร', 'use', 'text'],
  ['ฟีเจอร์', 'feature', 'tags'],
  ['วัสดุ', 'material', 'tags'],
  ['อุปกรณ์', 'gear', 'text'],
  ['ตัวยึด', 'mount', 'text'],
  ['โน้ต', 'note', ''],
];
const NOT_HEADS = ['ชื่อ', 'ชื่อสินค้า', 'รูป', 'รูปสินค้า'];
const lower = (s) => String(s || '').trim().toLowerCase();

// แถวของตาราง: { key, label, edit, get(p), field (ไม่ใช่หัวข้อที่มีทุกตัว), own (หัวข้อที่เพิ่มเอง) }
// all = เอาหัวข้อที่ยังว่างทุกตัวด้วย  extra = หัวข้อว่างที่เพิ่งเรียกขึ้นมาเติม
function compareRows(list, { all = false, extra = new Set() } = {}) {
  const sets = list.map((p) => W.setOf(p));
  const oneSet = sets[0] && sets.every((s) => s?.id === sets[0].id);
  // own = แก้ชื่อหรือลบหัวข้อจากตารางได้ (หัวข้อของชุดจัดการที่ แก้ไขชุด)
  const field = (name, own) => ({ key: `f:${lower(name)}`, label: name, edit: 'line', own, field: true, get: (p) => W.fieldValue(p, name) });
  const inSets = new Map(sets.flatMap((s) => s?.fields || []).map((f) => [lower(f.name), f.name]));
  const get = { set: (p) => W.setOf(p)?.name || '', note: (p) => plain(p.note) };
  const base = Object.fromEntries(BUILT_IN.map(([label, key, edit]) => [key, { key, label, edit, get: get[key] || ((p) => String(p[key] || '')) }]));
  const { code, set, look, note, ...rest } = base;
  return [
    code,
    ...(oneSet ? [] : [set]),
    look,
    ...[...inSets.values()].map((name) => field(name, false)),
    ...Object.values(rest),
    ...W.ownFields().filter((f) => !inSets.has(lower(f.name))).map((f) => field(f.name, true)),
    note,
  ].filter((r) => (all && r.field) || extra.has(r.key) || list.some((p) => r.get(p)));
}

// ช่องว่าง = ยังไม่รู้ ไม่นับว่าต่าง
const isDiffer = (r, list) => new Set(list.map((p) => lower(r.get(p))).filter(Boolean)).size > 1;
const cellHtml = (r, p, edit) => {
  const v = r.get(p);
  if (!edit) return esc(v || '—');
  const label = `${r.label} ของ ${p.name}`;
  return `<button type="button" class="cmp-cell ${v ? '' : 'empty'}" aria-label="${esc(v ? `${label}: ${v}` : `เติม${label}`)}">${v ? esc(v) : r.edit ? '+ เติม' : '—'}</button>`;
};

// open = แตะชื่อเพื่อเปิดการ์ด  edit = แตะช่องเพื่อแก้ (ต้องเปิดผ่าน mountCompare)
function compareTable(ids, { open = false, edit = false, extra } = {}) {
  const list = ids.map((id) => store.get('products', id)).filter(Boolean);
  const rows = compareRows(list, { all: edit, extra })
    .map((r) => {
      const head = edit && r.own ? `<button type="button" class="cmp-head" data-head="${esc(r.label)}" aria-label="แก้หัวข้อ ${esc(r.label)}">${esc(r.label)} ${icon('edit', 12)}</button>` : esc(r.label);
      return `<tr class="${isDiffer(r, list) ? 'differ' : ''}" ${edit ? `data-key="${esc(r.key)}"` : ''}><th scope="row">${head}</th>${list.map((p) => `<td ${edit ? `data-cell="${p.id}"` : ''}>${cellHtml(r, p, edit)}</td>`).join('')}</tr>`;
    })
    .join('');
  const head = (p) => (open ? `<button type="button" class="cmp-open" data-open="${p.id}">${photo(p, 'photo-sm')}<span>${esc(p.name)}</span></button>` : `${photo(p, 'photo-sm')}<span>${esc(p.name)}</span>`);
  return `<div class="compare-wrap"><table class="compare ${edit ? 'can-edit' : ''}">
    <thead><tr><th></th>${list.map((p) => `<th scope="col">${head(p)}</th>`).join('')}</tr></thead>
    <tbody>${rows}</tbody></table></div>
    ${edit ? `<button type="button" class="ps-add cmp-add" data-add-head>${icon('plus', 16)} เพิ่มหัวข้อ</button>` : ''}
    <p class="hint">${edit ? 'แตะช่องเพื่อเติมหรือแก้ บันทึกให้เอง · ' : ''}แถวที่มีสีคือจุดที่ต่างกัน${open ? ' · แตะชื่อสินค้าเพื่อเปิดการ์ด' : ''}</p>`;
}

// ตารางที่แก้ได้ในตัว บันทึกทันทีที่ออกจากช่อง  go(id) = เปิดการ์ดสินค้า
// fold = ตัวที่มีแค่ชื่อยังไม่มีอะไรให้เทียบ รวมไว้ใต้ตารางจนกว่าจะกรอกหรือกดใส่ในตาราง  keep = ตัวที่ต้องอยู่ในตารางเสมอ
// คืนฟังก์ชันที่ต้องเรียกตอนปิดหน้าต่าง
function mountCompare(box, ids, go, { fold = false, keep = '' } = {}) {
  const quiet = { silent: true };
  const extra = new Set();
  const cols = new Set(); // ตัวที่อยู่ในตารางแล้ว เรียงตามที่เข้ามา คอลัมน์จะได้ไม่สลับที่ระหว่างเติม
  let list = [];
  let rows = [];
  let now = null; // ช่องที่กำลังพิมพ์ { td, input, row, id }
  let changed = false;

  function draw() {
    const all = ids.map((id) => store.get('products', id)).filter(Boolean);
    const filled = all.filter(W.isFilled);
    for (const p of fold && filled.length ? [...all.filter((x) => x.id === keep), ...filled] : all) cols.add(p.id);
    const shown = [...cols];
    list = shown.map((id) => all.find((p) => p.id === id)).filter(Boolean);
    rows = compareRows(list, { all: true, extra });
    box.innerHTML = compareTable(shown, { open: true, edit: true, extra }) + blankHtml(all.filter((p) => !cols.has(p.id)));
    fillPhotos(box);
  }
  const blankHtml = (blank) =>
    blank.length
      ? `<div class="cmp-blank"><p><b>ยังไม่ได้กรอก ${blank.length} รุ่น</b><span class="muted small">แตะชื่อเพื่อเติมข้อมูล</span></p>
          <div>${blank.map((p) => `<button type="button" class="ps-chip" data-open="${p.id}">${esc(p.name)}</button>`).join('')}</div>
          <button type="button" class="ps-add" data-add-blank>${icon('plus', 16)} ใส่ในตารางทั้งหมด</button></div>`
      : '';
  const cells = (scope = box) => [...scope.querySelectorAll('[data-cell]')].filter((td) => rowOf(td).edit);
  const rowOf = (td) => rows.find((r) => r.key === td.parentElement.dataset.key);

  // เปลี่ยนเฉพาะแถวที่แก้ ไม่วาดทั้งตาราง ตำแหน่งที่เลื่อนไว้และช่องที่กำลังจะแตะต่อจะได้ไม่ขยับ
  function redrawCell(td, row) {
    list = list.map((p) => store.get('products', p.id) || p);
    td.classList.remove('editing');
    td.innerHTML = cellHtml(row, list.find((p) => p.id === td.dataset.cell), true);
    td.parentElement.classList.toggle('differ', isDiffer(row, list));
  }

  function write(row, id, text) {
    const p = store.get('products', id);
    if (!p) return;
    const v = row.edit === 'tags' ? W.tagsOf(text).join(', ') : row.edit === 'text' ? text.trim() : text.replace(/\s*\n\s*/g, ' ').trim();
    if (v === row.get(p)) return;
    if (row.key === 'code') {
      const twin = v && W.products().find((o) => o.id !== id && lower(o.code) === lower(v));
      if (twin) return toast(`รหัสนี้ใช้กับ "${twin.name}" แล้ว ยังไม่ได้เปลี่ยน`);
    }
    if (row.field) W.setFieldValue(id, row.label, v, quiet);
    else store.patch('products', id, { [row.key]: v }, quiet);
    changed = true;
  }

  function finish(keep = true) {
    if (!now) return;
    const { td, input, row, id } = now;
    now = null;
    if (keep) write(row, id, input.value);
    redrawCell(td, row);
  }

  const grow = (el) => {
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  };
  function start(td) {
    if (now?.td === td) return;
    const row = rowOf(td);
    const id = td.dataset.cell;
    const p = store.get('products', id);
    if (!p) return;
    if (!row.edit) {
      finish();
      return go(id);
    }
    if (row.edit === 'pick') {
      finish();
      return pickWord({
        title: `${row.label}ของ ${p.name}`,
        placeholder: 'ค้นหา หรือพิมพ์กลุ่มใหม่',
        options: W.groups().map((name) => ({ name })),
        value: p.group || '',
        none: 'ไม่อยู่ในกลุ่ม',
        onPick(v) {
          write(row, id, v.slice(0, 40));
          redrawCell(td, row);
        },
      });
    }
    const input = document.createElement('textarea');
    input.className = 'cmp-input';
    input.rows = 1;
    input.defaultValue = row.get(p);
    if (row.field) input.maxLength = 200;
    if (row.key === 'code') input.maxLength = 60;
    if (row.edit === 'tags') input.placeholder = 'คั่นด้วยจุลภาค';
    input.setAttribute('aria-label', `${row.label} ของ ${p.name}`);
    input.enterKeyHint = td.nextElementSibling ? 'next' : 'done';
    td.classList.add('editing');
    td.replaceChildren(input);
    // ช่องใหม่ได้โฟกัสก่อน แล้วค่อยปิดช่องเดิม คีย์บอร์ดมือถือจะได้ไม่หุบแล้วเด้ง
    const last = now;
    now = null;
    input.focus({ preventScroll: true });
    if (last) {
      write(last.row, last.id, last.input.value);
      redrawCell(last.td, last.row);
    }
    now = { td, input, row, id };
    grow(input);
    input.setSelectionRange(input.value.length, input.value.length);
    td.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  function addHead() {
    finish();
    const shown = new Set(rows.map((r) => r.key));
    pickWord({
      title: 'เพิ่มหัวข้อ',
      placeholder: 'พิมพ์ชื่อหัวข้อ เช่น น้ำหนัก',
      options: BUILT_IN.filter(([, key, edit]) => edit && !shown.has(key)).map(([name]) => ({ name, sub: 'มีในหน้าสินค้าอยู่แล้ว ยังว่างทุกตัว' })),
      onPick(typed) {
        const name = typed.replace(/\s+/g, ' ').trim().slice(0, 30);
        const known = BUILT_IN.find(([label]) => lower(label) === lower(name));
        if (NOT_HEADS.includes(lower(name)) || (known && !known[2])) return toast(`"${name}" แก้ได้ในหน้าสินค้า แตะชื่อสินค้าเพื่อเปิด`);
        const old = rows.find((r) => lower(r.label) === lower(name));
        if (old) toast(`มีหัวข้อ "${old.label}" อยู่แล้ว`);
        else if (known) extra.add(known[1]);
        else {
          W.ensureOwnField(name, quiet);
          changed = true;
        }
        draw();
        const key = known ? known[1] : `f:${lower(name)}`;
        const tds = cells([...box.querySelectorAll('[data-key]')].find((tr) => tr.dataset.key === key));
        const td = tds.find((x) => x.querySelector('.empty'));
        if (td && rowOf(td).edit !== 'pick') start(td);
        else tds[0].scrollIntoView({ block: 'nearest' });
      },
    });
  }

  function editHead(name) {
    finish();
    openSheet({
      title: 'แก้หัวข้อ',
      body: `<form class="form" novalidate>
        <label class="field"><span>ชื่อหัวข้อ</span><input name="name" value="${esc(name)}" maxlength="30" autocomplete="off" autofocus></label>
        <p class="hint">หัวข้อนี้ใช้กับสินค้าทุกตัว แก้ชื่อตรงนี้แล้วเปลี่ยนทุกตัว</p>
        <div class="sheet-actions"><button type="button" class="btn btn-danger-ghost" data-delete>${icon('trash', 18)} ลบหัวข้อ</button>
          <button class="btn btn-primary grow">บันทึก</button></div></form>`,
      onMount(sheet, close) {
        const form = sheet.querySelector('form');
        const done = () => {
          changed = true;
          close();
          draw();
        };
        form.onsubmit = (e) => {
          e.preventDefault();
          const to = form.elements.name.value.replace(/\s+/g, ' ').trim();
          if (!to) return form.elements.name.focus();
          const taken = lower(to) !== lower(name) && [...BUILT_IN.map(([label]) => label), ...NOT_HEADS, ...W.ownFields().map((f) => f.name)].some((x) => lower(x) === lower(to));
          if (taken) return toast(`มีหัวข้อ "${to}" อยู่แล้ว`);
          W.renameOwnField(name, to, quiet);
          done();
        };
        sheet.querySelector('[data-delete]').onclick = async () => {
          const n = W.products().filter((p) => W.ownValue(p, name)).length;
          if (!(await confirmBox(`ลบหัวข้อ "${name}"?${n ? ` ค่าที่เติมไว้ ${n} ตัวจะหายไปด้วย` : ''}`, { ok: 'ลบหัวข้อ', danger: true }))) return;
          W.deleteOwnField(name, quiet);
          done();
        };
      },
    });
  }

  // แตะช่องอื่นระหว่างพิมพ์: อย่าเพิ่งออกจากช่องเดิม ไม่งั้นตารางขยับก่อนแล้วแตะไม่โดน
  box.addEventListener('mousedown', (e) => now && e.target !== now.input && e.target.closest('[data-cell], button') && e.preventDefault());
  box.addEventListener('click', (e) => {
    const td = e.target.closest('[data-cell]');
    if (td) return start(td);
    const open = e.target.closest('[data-open]')?.dataset.open;
    const head = e.target.closest('[data-head]')?.dataset.head;
    if (open) {
      finish();
      go(open);
    } else if (head) editHead(head);
    else if (e.target.closest('[data-add-head]')) addHead();
    else if (e.target.closest('[data-add-blank]')) {
      finish();
      fold = false;
      draw();
    }
  });
  box.addEventListener('focusout', (e) => e.target === now?.input && finish());
  box.addEventListener('input', (e) => e.target === now?.input && grow(e.target));
  box.addEventListener('keydown', (e) => {
    if (e.target !== now?.input || e.isComposing) return;
    const { td, row } = now;
    if (e.key === 'Escape') {
      e.preventDefault();
      finish(false);
      td.querySelector('button').focus();
    } else if (e.key === 'Tab') {
      const all = cells().filter((x) => rowOf(x).edit !== 'pick');
      const next = all[all.indexOf(td) + (e.shiftKey ? -1 : 1)];
      if (!next) return;
      e.preventDefault();
      start(next);
    } else if (e.key === 'Enter' && !(e.shiftKey && row.edit === 'text')) {
      e.preventDefault();
      if (td.nextElementSibling) return start(td.nextElementSibling);
      finish();
      td.querySelector('button').focus();
    }
  });

  // พับแอปทั้งที่พิมพ์ค้าง: เก็บไว้ก่อน ช่องยังเปิดให้พิมพ์ต่อ
  const flush = () => now && document.visibilityState === 'hidden' && write(now.row, now.id, now.input.value);
  document.addEventListener('visibilitychange', flush);
  draw();
  return () => {
    document.removeEventListener('visibilitychange', flush);
    finish();
    if (changed) store.redraw();
  };
}

export function compare(ids, opts) {
  let end;
  openSheet({
    title: 'เทียบสินค้า',
    body: '<div data-compare></div>',
    onMount(sheet, close) {
      end = mountCompare(
        sheet.querySelector('[data-compare]'),
        ids,
        (id) => {
          close();
          openProduct(id);
        },
        opts,
      );
    },
    onClose: () => end(),
  });
}

function pickCompare() {
  openSheet({
    title: 'เลือก 2–6 ตัวที่จะเทียบ',
    body: `<form class="form" novalidate>
      <input class="search-plain" type="search" data-find placeholder="ค้นหา" aria-label="ค้นหา">
      <div class="chips similar-pick">${W.products().map((o) => `<label class="chip" data-name="${esc(`${o.name} ${o.code} ${W.setOf(o)?.name || ''}`.toLowerCase())}"><input type="checkbox" value="${o.id}"><span>${esc(o.name)}${o.code ? ` <small>${esc(o.code)}</small>` : ''}</span></label>`).join('')}</div>
      <div class="sheet-actions"><button class="btn btn-primary grow">เทียบ</button></div></form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      const find = sheet.querySelector('[data-find]');
      find.oninput = () => {
        const w = find.value.toLowerCase().trim();
        for (const c of sheet.querySelectorAll('.chip')) c.hidden = !c.querySelector('input').checked && !c.dataset.name.includes(w);
      };
      form.onsubmit = (e) => {
        e.preventDefault();
        const ids = [...form.querySelectorAll('.chip input:checked')].map((x) => x.value);
        if (ids.length < 2 || ids.length > 6) return toast('เลือก 2 ถึง 6 ตัว');
        close();
        compare(ids);
      };
    },
  });
}

// ---------- วางจาก Excel ----------

function importSheet() {
  openSheet({
    title: 'วางสินค้าจาก Excel',
    body: `<form class="form" novalidate>
      <p class="small">ลากเลือกตารางใน Excel แล้วคัดลอกมาวาง ถ้ามีหัวตาราง แอปจะจับคู่คอลัมน์ให้เอง ถ้าไม่มี ให้เรียงเป็น รหัส, ชื่อ, กลุ่ม, จุดสังเกต, ใช้ทำอะไร, โน้ต, ชุด, อุปกรณ์, ตัวยึด, ฟีเจอร์, วัสดุ</p>
      <p class="small muted">คอลัมน์ "ชุด" ใช้จัดสินค้าที่หน้าตาเหมือนกันเข้าชุดเดียวกัน ส่วนคอลัมน์อื่นที่แอปไม่รู้จัก (เช่น วัตต์ ขนาด) จะกลายเป็นหัวข้อเทียบของชุดนั้น ตัวที่ไม่มีชุดจะเก็บไว้ในโน้ต ถ้าชื่อตรงกับหัวข้อที่เพิ่มเองไว้ จะเข้าหัวข้อนั้นให้</p>
      <label class="field"><span>ตาราง</span><textarea class="paste-box" name="text" rows="8" wrap="off"></textarea></label>
      <div data-preview></div>
      <div class="sheet-actions"><button class="btn btn-primary grow" disabled>นำเข้า</button></div></form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      const btn = form.querySelector('.btn-primary');
      let items = [];
      form.elements.text.oninput = () => {
        const r = W.readProducts(form.elements.text.value);
        items = r.items;
        btn.disabled = !items.length;
        btn.textContent = items.length ? `นำเข้า ${items.length} ตัว` : 'นำเข้า';
        const sets = [...new Set(items.map((it) => it.set).filter(Boolean))];
        const plan = W.previewImport(items);
        form.querySelector('[data-preview]').innerHTML = items.length
          ? `<p class="hint top">${r.header ? 'พบหัวตาราง' : 'ไม่พบหัวตาราง ใช้ลำดับคอลัมน์'} · ตัวอย่าง ${Math.min(3, items.length)} ตัวแรก</p>
             ${plan.updated.length ? `<p class="hint top">เติมให้ตัวที่มีอยู่แล้ว ${plan.updated.length} ตัว: ${esc(plan.updated.join(', '))}</p>` : ''}
             ${plan.added ? `<p class="hint top">เพิ่มใหม่ ${plan.added} ตัว</p>` : ''}
             ${sets.length ? `<p class="hint top">ชุด: ${esc(sets.join(', '))}${r.extras.length ? ` · หัวข้อเทียบ: ${esc(r.extras.join(', '))}` : ''}</p>` : r.extras.length ? `<p class="hint top">ไม่มีคอลัมน์ชุด คอลัมน์ ${esc(r.extras.join(', '))} จะเก็บไว้ในโน้ต</p>` : ''}
             ${r.own.length ? `<p class="hint top">เข้าหัวข้อที่เพิ่มเอง: ${esc(r.own.join(', '))}</p>` : ''}
             ${items
               .slice(0, 3)
               .map((it) => `<div class="import-row">${W.COLUMNS.filter(([k]) => it[k]).map(([k, label]) => `<span><small>${label}</small> ${esc(it[k])}</span>`).join('')}${Object.entries(it.extra || {}).map(([k, v]) => `<span><small>${esc(k)}</small> ${esc(v)}</span>`).join('')}</div>`)
               .join('')}`
          : '';
      };
      form.onsubmit = (e) => {
        e.preventDefault();
        if (!items.length) return;
        const { added, updated, newSets } = W.importProducts(items);
        close();
        toast(`เพิ่ม ${added} ตัว${updated ? ` · เติมให้ตัวเดิม ${updated} ตัว` : ''}${newSets ? ` · ชุดใหม่ ${newSets} ชุด` : ''}`);
      };
    },
  });
}

// ---------- ควิซ ----------

function openQuiz() {
  const quiz = W.makeQuiz();
  if (!quiz.length) return toast('ข้อมูลยังไม่พอทำควิซ เติมจุดสังเกตหรือใช้ทำอะไรให้สินค้าก่อน');
  let at = 0;
  let right = 0;
  let picked = null;
  const wrong = [];
  openSheet({
    title: 'ควิซสินค้า',
    body: '<div data-quiz></div>',
    onMount(sheet, close) {
      const box = sheet.querySelector('[data-quiz]');
      const draw = () => {
        if (at >= quiz.length) {
          const ticked = autoTick('quiz');
          box.innerHTML = `<div class="quiz-end"><span>${right === quiz.length ? '🏆' : '👏'}</span><b>ถูก ${right} จาก ${quiz.length} ข้อ</b>
            ${ticked.length ? `<p class="muted">ติ๊ก "${esc(ticked.join(', '))}" ให้แล้ว</p>` : ''}
            ${wrong.length ? `<p class="muted">ตัวที่ยังสับสน: ${esc([...new Set(wrong)].join(', '))}</p>` : ''}
            <div class="sheet-actions"><button class="btn" data-again>ทำอีกรอบ</button><button class="btn btn-primary" data-close>เสร็จ</button></div></div>`;
          return;
        }
        const c = quiz[at];
        const ok = picked === c.product.id;
        box.innerHTML = `
          ${progress(at / quiz.length)}
          <div class="flash"><small class="muted">${at + 1}/${quiz.length} · ${esc(c.ask)}</small>
            ${c.image ? photo(c.product, 'photo-full') : `<div class="flash-q">${esc(c.prompt)}</div>`}</div>
          <div class="quiz-choices">${c.choices
            .map((o) => `<button data-pick="${o.id}" class="${picked ? (o.id === c.product.id ? 'right' : o.id === picked ? 'wrong' : 'dim') : ''}" ${picked ? 'disabled' : ''}>${esc(o.text)}</button>`)
            .join('')}</div>
          ${picked ? `<p class="${ok ? 'quiz-ok' : 'quiz-no'}">${ok ? 'ถูกต้อง' : `ที่ถูกคือ ${esc(c.choices.find((o) => o.id === c.product.id).text)}`}</p>
            ${ok ? '' : compareTable([c.product.id, picked])}
            <div class="sheet-actions"><button class="btn btn-primary grow" data-next>${at + 1 < quiz.length ? 'ข้อต่อไป' : 'ดูผล'}</button></div>` : ''}`;
        fillPhotos(box);
      };
      draw();
      box.onclick = (e) => {
        const pick = e.target.closest('[data-pick]')?.dataset.pick;
        if (pick && !picked) {
          picked = pick;
          const p = quiz[at].product;
          const ok = pick === p.id;
          W.recordAnswer(p.id, ok);
          if (ok) right++;
          else wrong.push(p.name);
          draw();
        } else if (e.target.closest('[data-next]')) {
          at++;
          picked = null;
          draw();
        } else if (e.target.closest('[data-again]')) {
          close();
          openQuiz();
        }
      };
    },
  });
}
