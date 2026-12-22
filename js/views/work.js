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
import { openProduct } from './productpage.js';
import { openProgram } from './programpage.js';
import { programsTab, programsAct, centerMaps, factRows, privacyHint } from './workprograms.js';

let tab = 'today';
let query = '';
let group = '';

const TABS = { today: 'วันนี้', products: 'สินค้า', programs: 'โปรแกรม' };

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
    <h3 class="section-label">จำสินค้า</h3>
    <button class="card pad review-card ${products.length > 1 ? 'has-due' : ''}" data-act="quiz" ${products.length > 1 ? '' : 'disabled'}>
      <span class="emoji-tile">📦</span>
      <span class="row-text"><b>ควิซสินค้า</b><span class="muted small">${products.length > 1 ? `สุ่มจาก ${products.length} ตัว ตัวที่ตอบผิดจะออกบ่อยขึ้น` : 'เพิ่มสินค้าอย่างน้อย 2 ตัวก่อน'}</span></span>
      ${products.length > 1 ? icon('right') : ''}
    </button>
    ${products.length > 1 && !hasQuizHabit ? `<button class="add-row" data-act="quiz-habit">${icon('plus', 18)} ตั้งเป็นกิจวัตร ทำควิซจบแล้วติ๊กให้เอง</button>` : ''}`;
}

// ---------- สินค้า ----------

const sub = (p) => [p.code, p.look].filter(Boolean).join(' · ') || p.group || 'ยังไม่มีรายละเอียด';

const haystack = (p) => {
  const s = W.setOf(p);
  return [p.code, p.name, p.group, p.look, p.use, p.gear, p.mount, p.feature, p.material, plain(p.note), s?.name, ...Object.values(p.values || {})].join(' ').toLowerCase();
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
  openSheet({
    title: `🗂️ ${s.name}`,
    body: `<div class="form">
      ${s.imageId ? photo(s, 'photo-full', 'productSets', '🗂️') : ''}
      ${factRows([['ที่เหมือนกันทุกตัว', s.common]])}
      ${list.length ? compareTable(list.map((p) => p.id), { open: true }) : '<p class="hint">ยังไม่มีสินค้าในชุดนี้ กดแก้ไขชุดเพื่อเลือกสินค้า</p>'}
      ${list.length && !s.fields?.length ? '<p class="hint">ตั้งหัวข้อที่ต่างกัน เช่น ขนาด วัตต์ สีฝา ได้ที่ แก้ไขชุด แล้วตารางจะเทียบให้ทีละหัวข้อ</p>' : ''}
      <div class="sheet-actions">
        <button class="btn" data-a="add">${icon('plus', 18)} สินค้าใหม่ในชุด</button>
        <button class="btn btn-primary grow" data-a="edit">${icon('edit', 18)} แก้ไขชุด</button></div></div>`,
    onMount(sheet, close) {
      fillPhotos(sheet);
      sheet.addEventListener('click', (e) => {
        const open = e.target.closest('[data-open]')?.dataset.open;
        const a = e.target.closest('[data-a]')?.dataset.a;
        if (!open && !a) return;
        close();
        if (open) openProduct(open);
        else if (a === 'add') openProduct('', { setId: id, group: list[0]?.group || group });
        else editSet(store.get('productSets', id));
      });
    },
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

// แถว: รหัส ชุด (ถ้าต่างชุดกัน) จุดสังเกต หัวข้อของชุด กลุ่ม ใช้ทำอะไร โน้ต · open = แตะชื่อเพื่อเปิดการ์ด
function compareTable(ids, { open = false } = {}) {
  const list = ids.map((id) => store.get('products', id)).filter(Boolean);
  const setIds = list.map((p) => W.setOf(p)?.id || '');
  const oneSet = setIds[0] && setIds.every((x) => x === setIds[0]);
  const names = new Map();
  for (const p of list) for (const f of W.setOf(p)?.fields || []) if (!names.has(f.name.toLowerCase())) names.set(f.name.toLowerCase(), f.name);
  const val = (p, k) => String((typeof k === 'function' ? k(p) : p[k]) || '');
  const rows = [
    ['รหัส', 'code'],
    ...(oneSet ? [] : [['ชุด', (p) => W.setOf(p)?.name]]),
    ['จุดสังเกต', 'look'],
    ...[...names.values()].map((n) => [n, (p) => W.fieldValue(p, n)]),
    ['กลุ่ม', 'group'],
    ['ใช้ทำอะไร', 'use'],
    ['ฟีเจอร์', 'feature'],
    ['วัสดุ', 'material'],
    ['อุปกรณ์', 'gear'],
    ['ตัวยึด', 'mount'],
    ['โน้ต', (p) => plain(p.note)],
  ]
    .filter(([, k]) => list.some((p) => val(p, k)))
    .map(([label, k]) => {
      const differ = new Set(list.map((p) => val(p, k).trim().toLowerCase())).size > 1;
      return `<tr class="${differ ? 'differ' : ''}"><th scope="row">${esc(label)}</th>${list.map((p) => `<td>${esc(val(p, k) || '—')}</td>`).join('')}</tr>`;
    })
    .join('');
  const head = (p) => (open ? `<button type="button" class="cmp-open" data-open="${p.id}">${photo(p, 'photo-sm')}<span>${esc(p.name)}</span></button>` : `${photo(p, 'photo-sm')}<span>${esc(p.name)}</span>`);
  return `<div class="compare-wrap"><table class="compare">
    <thead><tr><th></th>${list.map((p) => `<th scope="col">${head(p)}</th>`).join('')}</tr></thead>
    <tbody>${rows}</tbody></table></div><p class="hint">แถวสีฟ้าคือจุดที่ต่างกัน${open ? ' · แตะชื่อเพื่อเปิดการ์ด' : ''}</p>`;
}

export function compare(ids) {
  openSheet({
    title: 'เทียบสินค้า',
    body: compareTable(ids, { open: true }),
    onMount(sheet, close) {
      fillPhotos(sheet);
      sheet.addEventListener('click', (e) => {
        const open = e.target.closest('[data-open]')?.dataset.open;
        if (!open) return;
        close();
        openProduct(open);
      });
    },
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
      <p class="small muted">คอลัมน์ "ชุด" ใช้จัดสินค้าที่หน้าตาเหมือนกันเข้าชุดเดียวกัน ส่วนคอลัมน์อื่นที่แอปไม่รู้จัก (เช่น วัตต์ ขนาด) จะกลายเป็นหัวข้อเทียบของชุดนั้น ตัวที่ไม่มีชุดจะเก็บไว้ในโน้ต</p>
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
        form.querySelector('[data-preview]').innerHTML = items.length
          ? `<p class="hint top">${r.header ? 'พบหัวตาราง' : 'ไม่พบหัวตาราง ใช้ลำดับคอลัมน์'} · ตัวอย่าง ${Math.min(3, items.length)} ตัวแรก</p>
             ${sets.length ? `<p class="hint top">ชุด: ${esc(sets.join(', '))}${r.extras.length ? ` · หัวข้อเทียบ: ${esc(r.extras.join(', '))}` : ''}</p>` : r.extras.length ? `<p class="hint top">ไม่มีคอลัมน์ชุด คอลัมน์ ${esc(r.extras.join(', '))} จะเก็บไว้ในโน้ต</p>` : ''}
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
        toast(`เพิ่ม ${added} ตัว${updated ? ` · อัปเดต ${updated} ตัวที่รหัสตรงกัน` : ''}${newSets ? ` · ชุดใหม่ ${newSets} ชุด` : ''}`);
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
