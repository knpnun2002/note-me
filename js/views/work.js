// หน้างาน: งานประจำวัน · สินค้า (การ์ด เทียบ ควิซ) · โปรแกรม (การ์ด แผนผัง)

import * as store from '../store.js';
import * as L from '../logic.js';
import * as W from '../work.js';
import { autoTick } from '../learn.js';
import { esc, uid, today, fmtDate } from '../utils.js';
import { icon, openSheet, confirmBox, toast, emptyState, progress } from '../ui.js';
import { habitRow, habitAction, editHabit } from './habits.js';
import { resize, saveImage, imageUrl } from '../slips.js';

let tab = 'today';
let query = '';
let group = '';

const TABS = { today: 'วันนี้', products: 'สินค้า', programs: 'โปรแกรม' };

// ---------- รูปสินค้า ----------

const urls = new Map();
function photoUrl(p) {
  if (!p?.imageId) return Promise.resolve(null);
  if (!urls.has(p.imageId)) {
    const job = imageUrl(p.imageId, p.imageFileId).catch(() => null);
    urls.set(p.imageId, job);
    // ยังโหลดไม่ได้ (ออฟไลน์ หรืออีกเครื่องยังไม่อัปโหลด) ให้ลองใหม่ครั้งหน้า
    job.then((u) => !u && urls.delete(p.imageId));
  }
  return urls.get(p.imageId);
}

const photo = (p, cls = 'emoji-tile') => `<span class="${cls} p-photo" ${p.imageId ? `data-photo="${p.id}"` : ''}>📦</span>`;

async function fillPhotos(root) {
  for (const el of root.querySelectorAll('[data-photo]')) {
    photoUrl(store.get('products', el.dataset.photo)).then((url) => {
      if (url) el.innerHTML = `<img src="${url}" alt="">`;
    });
  }
}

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
    switch (el.dataset.act) {
      case 'add':
        return { today: addRoutine, products: addProductMenu, programs: () => editProgram() }[tab]();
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
      case 'product':
        return openProduct(id);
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

function productList() {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const list = W.products().filter((p) => (!group || p.group === group) && words.every((w) => [p.code, p.name, p.group, p.look, p.use, p.note].join(' ').toLowerCase().includes(w)));
  if (!list.length) return emptyState(words.length || group ? 'ไม่พบสินค้า' : 'ยังไม่มีสินค้า กด + เพื่อเพิ่ม หรือวางจาก Excel');
  return list
    .map(
      (p) => `<button class="row" data-act="product" data-id="${p.id}">${photo(p)}
        <span class="row-text"><span class="row-title">${esc(p.name)}</span><span class="row-sub">${esc(sub(p))}</span></span>
        ${p.similar?.length ? `<span class="muted small">คล้าย ${p.similar.length}</span>` : ''}${icon('right', 18)}</button>`
    )
    .join('');
}

const privacyHint = '<p class="hint center">ข้อมูลเก็บในเครื่องและ Google Drive ส่วนตัวของคุณ เช็กกับบริษัทก่อนใส่ข้อมูลที่เป็นความลับ</p>';

function productsTab() {
  const groups = W.groups();
  if (group && !groups.includes(group)) group = '';
  const n = W.products().length;
  return `
    <label class="search-box">${icon('search', 18)}<input type="search" placeholder="ค้นหารหัส ชื่อ หรือจุดสังเกต" value="${esc(query)}" data-search aria-label="ค้นหาสินค้า"></label>
    ${groups.length ? `<div class="filter-chips">${['', ...groups].map((g) => `<button class="fchip ${g === group ? 'sel' : ''}" data-act="group" data-group="${esc(g)}">${esc(g || 'ทั้งหมด')}</button>`).join('')}</div>` : ''}
    <div class="btn-grid work-tools">
      <button class="btn" data-act="compare" ${n > 1 ? '' : 'disabled'}>${icon('board', 18)} เทียบสินค้า</button>
      <button class="btn" data-act="import">${icon('upload', 18)} วางจาก Excel</button>
    </div>
    <div class="list card" data-products>${productList()}</div>
    ${privacyHint}`;
}

function addProductMenu() {
  openSheet({
    title: 'เพิ่มสินค้า',
    body: `<div class="menu-list"><button data-m="one">${icon('plus')} เพิ่มทีละตัว</button><button data-m="import">${icon('upload')} วางหลายตัวจาก Excel</button></div>`,
    onMount(sheet, close) {
      sheet.querySelector('.menu-list').onclick = (e) => {
        const m = e.target.closest('[data-m]')?.dataset.m;
        if (!m) return;
        close();
        if (m === 'one') editProduct();
        else importSheet();
      };
    },
  });
}

function editProduct(p) {
  const isNew = !p;
  p ??= { code: '', name: '', group, look: '', use: '', note: '', similar: [] };
  const others = W.products().filter((o) => o.id !== p.id);
  let blob = null;
  let dropPhoto = false;
  openSheet({
    title: isNew ? 'เพิ่มสินค้า' : 'แก้ไขสินค้า',
    body: `<form class="form" novalidate>
      <div class="photo-field">${photo(p, 'photo-lg')}
        <div class="photo-btns"><label class="btn btn-sm">${icon('camera', 16)} ${p.imageId ? 'เปลี่ยนรูป' : 'ใส่รูป'}<input type="file" accept="image/*" hidden data-file></label>
        <button type="button" class="link" data-nophoto ${p.imageId ? '' : 'hidden'}>เอารูปออก</button></div></div>
      <label class="field"><span>ชื่อสินค้า</span><input name="name" value="${esc(p.name)}" maxlength="120" autofocus></label>
      <div class="field-row">
        <label class="field"><span>รหัส / SKU</span><input name="code" value="${esc(p.code)}" maxlength="60" autocapitalize="characters"></label>
        <label class="field"><span>กลุ่ม</span><input name="group" value="${esc(p.group)}" maxlength="40" list="p-groups"></label>
      </div>
      <datalist id="p-groups">${W.groups().map((g) => `<option value="${esc(g)}">`).join('')}</datalist>
      <label class="field"><span>จุดสังเกต (ดูยังไงว่าเป็นตัวนี้)</span><textarea name="look" rows="2" placeholder="เช่น ฝาสีแดง ขอบมน มีโลโก้ด้านข้าง">${esc(p.look)}</textarea></label>
      <label class="field"><span>ใช้ทำอะไร / สเปก</span><textarea name="use" rows="2">${esc(p.use)}</textarea></label>
      <label class="field"><span>โน้ต</span><textarea name="note" rows="2">${esc(p.note)}</textarea></label>
      ${
        others.length
          ? `<div class="field"><span>หน้าตาคล้ายกับ</span>
              ${others.length > 8 ? '<input type="search" data-find placeholder="ค้นหาเพื่อเลือก" aria-label="ค้นหาสินค้าที่คล้าย">' : ''}
              <div class="chips similar-pick">${others.map((o) => `<label class="chip" data-name="${esc(`${o.name} ${o.code}`.toLowerCase())}"><input type="checkbox" name="similar" value="${o.id}" ${(p.similar || []).includes(o.id) ? 'checked' : ''}><span>${esc(o.name)}${o.code ? ` <small>${esc(o.code)}</small>` : ''}</span></label>`).join('')}</div></div>`
          : ''
      }
      <div class="sheet-actions">
        ${isNew ? '' : `<button type="button" class="btn btn-danger-ghost" data-delete>${icon('trash', 18)} ลบ</button>`}
        <button class="btn btn-primary grow">บันทึก</button></div>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      const box = sheet.querySelector('.photo-lg');
      const noPhoto = sheet.querySelector('[data-nophoto]');
      fillPhotos(sheet);
      sheet.querySelector('[data-file]').onchange = async (e) => {
        const file = e.target.files[0];
        e.target.value = '';
        if (!file) return;
        try {
          blob = await resize(file, 1000);
          dropPhoto = false;
          noPhoto.hidden = false;
          box.innerHTML = `<img src="${URL.createObjectURL(blob)}" alt="">`;
        } catch (err) {
          console.error(err);
          toast('เปิดรูปนี้ไม่ได้ ลองรูปอื่น');
        }
      };
      noPhoto.onclick = () => {
        blob = null;
        dropPhoto = true;
        noPhoto.hidden = true;
        box.textContent = '📦';
      };
      const find = sheet.querySelector('[data-find]');
      if (find)
        find.oninput = () => {
          const w = find.value.toLowerCase().trim();
          for (const c of sheet.querySelectorAll('.similar-pick .chip')) c.hidden = !c.querySelector('input').checked && !c.dataset.name.includes(w);
        };
      form.onsubmit = async (e) => {
        e.preventDefault();
        const f = form.elements;
        const name = f.name.value.trim();
        const code = f.code.value.trim();
        if (!name) return f.name.focus();
        const twin = code && W.products().find((o) => o.id !== p.id && o.code?.toLowerCase() === code.toLowerCase());
        if (twin) return toast(`รหัสนี้ใช้กับ "${twin.name}" แล้ว`);
        const next = { ...((!isNew && store.get('products', p.id)) || p), name, code };
        for (const k of ['group', 'look', 'use', 'note']) next[k] = f[k].value.trim();
        next.similar = [...form.querySelectorAll('[name=similar]:checked')].map((x) => x.value);
        next.createdAt ??= Date.now();
        if (blob || dropPhoto) {
          next.imageId = blob ? uid() : '';
          next.imageFileId = '';
          try {
            if (blob) await saveImage(next.imageId, blob);
          } catch (err) {
            console.error(err);
            return toast('เก็บรูปไม่สำเร็จ พื้นที่ในเครื่องอาจเต็ม');
          }
        }
        W.saveProduct(next);
        close();
        toast('บันทึกแล้ว');
      };
      sheet.querySelector('[data-delete]')?.addEventListener('click', async () => {
        if (!(await confirmBox(`ลบสินค้า "${p.name}"?`, { ok: 'ลบ', danger: true }))) return;
        store.batch(() => {
          for (const o of store.all('products')) if (o.similar?.includes(p.id)) store.patch('products', o.id, { similar: o.similar.filter((x) => x !== p.id) });
          store.remove('products', p.id);
        });
        close();
      });
    },
  });
}

const factRows = (list) => list.filter(([, v]) => v).map(([k, v]) => `<div class="fact"><span>${k}</span><p>${esc(v)}</p></div>`).join('');

function openProduct(id) {
  const p = store.get('products', id);
  if (!p) return;
  const near = W.similarTo(p);
  const s = p.stat || {};
  openSheet({
    title: p.name,
    body: `<div class="form">
      ${p.imageId ? photo(p, 'photo-full') : ''}
      ${factRows([['รหัส', p.code], ['กลุ่ม', p.group], ['จุดสังเกต', p.look], ['ใช้ทำอะไร', p.use], ['โน้ต', p.note]]) || '<p class="hint">ยังไม่มีรายละเอียด</p>'}
      ${s.last ? `<p class="hint">ควิซ: ถูก ${s.right || 0} ผิด ${s.wrong || 0} · ล่าสุด ${fmtDate(s.last)}</p>` : ''}
      ${near.length ? `<div class="field"><span>หน้าตาคล้ายกับ</span><div class="list card">${near.map((o) => `<button class="row" data-open="${o.id}">${photo(o)}<span class="row-text"><span class="row-title">${esc(o.name)}</span><span class="row-sub">${esc(sub(o))}</span></span></button>`).join('')}</div></div>` : ''}
      <div class="sheet-actions">
        ${near.length ? `<button class="btn" data-a="compare">${icon('board', 18)} เทียบกัน</button>` : ''}
        <button class="btn btn-primary grow" data-a="edit">${icon('edit', 18)} แก้ไข</button></div></div>`,
    onMount(sheet, close) {
      fillPhotos(sheet);
      sheet.addEventListener('click', (e) => {
        const open = e.target.closest('[data-open]')?.dataset.open;
        const a = e.target.closest('[data-a]')?.dataset.a;
        if (!open && !a) return;
        close();
        if (open) openProduct(open);
        else if (a === 'edit') editProduct(store.get('products', id));
        else compare([id, ...near.map((o) => o.id)].slice(0, 4));
      });
    },
  });
}

// ---------- เทียบสินค้า ----------

function compareTable(ids) {
  const list = ids.map((id) => store.get('products', id)).filter(Boolean);
  const rows = [['รหัส', 'code'], ['กลุ่ม', 'group'], ['จุดสังเกต', 'look'], ['ใช้ทำอะไร', 'use'], ['โน้ต', 'note']]
    .filter(([, k]) => list.some((p) => p[k]))
    .map(([label, k]) => {
      const differ = new Set(list.map((p) => (p[k] || '').trim().toLowerCase())).size > 1;
      return `<tr class="${differ ? 'differ' : ''}"><th scope="row">${label}</th>${list.map((p) => `<td>${esc(p[k] || '—')}</td>`).join('')}</tr>`;
    })
    .join('');
  return `<div class="compare-wrap"><table class="compare">
    <thead><tr><th></th>${list.map((p) => `<th scope="col">${photo(p, 'photo-sm')}<span>${esc(p.name)}</span></th>`).join('')}</tr></thead>
    <tbody>${rows}</tbody></table></div><p class="hint">แถวสีฟ้าคือจุดที่ต่างกัน</p>`;
}

function compare(ids) {
  openSheet({ title: 'เทียบสินค้า', body: compareTable(ids), onMount: fillPhotos });
}

function pickCompare() {
  openSheet({
    title: 'เลือก 2–4 ตัวที่จะเทียบ',
    body: `<form class="form" novalidate>
      <input class="search-plain" type="search" data-find placeholder="ค้นหา" aria-label="ค้นหา">
      <div class="chips similar-pick">${W.products().map((o) => `<label class="chip" data-name="${esc(`${o.name} ${o.code}`.toLowerCase())}"><input type="checkbox" value="${o.id}"><span>${esc(o.name)}${o.code ? ` <small>${esc(o.code)}</small>` : ''}</span></label>`).join('')}</div>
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
        if (ids.length < 2 || ids.length > 4) return toast('เลือก 2 ถึง 4 ตัว');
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
      <p class="small">ลากเลือกตารางใน Excel แล้วคัดลอกมาวาง ถ้ามีหัวตาราง แอปจะจับคู่คอลัมน์ให้เอง ถ้าไม่มี ให้เรียงเป็น รหัส, ชื่อ, กลุ่ม, จุดสังเกต, ใช้ทำอะไร, โน้ต</p>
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
        form.querySelector('[data-preview]').innerHTML = items.length
          ? `<p class="hint top">${r.header ? 'พบหัวตาราง' : 'ไม่พบหัวตาราง ใช้ลำดับคอลัมน์'} · ตัวอย่าง ${Math.min(3, items.length)} ตัวแรก</p>
             ${items.slice(0, 3).map((it) => `<div class="import-row">${W.COLUMNS.filter(([k]) => it[k]).map(([k, label]) => `<span><small>${label}</small> ${esc(it[k])}</span>`).join('')}</div>`).join('')}`
          : '';
      };
      form.onsubmit = (e) => {
        e.preventDefault();
        if (!items.length) return;
        const { added, updated } = W.importProducts(items);
        close();
        toast(`เพิ่ม ${added} ตัว${updated ? ` · อัปเดต ${updated} ตัวที่รหัสตรงกัน` : ''}`);
      };
    },
  });
}

// ---------- ควิซ ----------

function openQuiz() {
  const quiz = W.makeQuiz();
  if (!quiz.length) return toast('ข้อมูลยังไม่พอทำควิซ เติมรหัสหรือจุดสังเกตให้สินค้าก่อน');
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
          <div class="flash"><small class="muted">${at + 1}/${quiz.length} · ${c.ask}</small>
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

// ---------- โปรแกรม ----------

function programsTab() {
  const list = W.programs();
  return `
    ${list.some((p) => p.links?.length) ? `<h3 class="section-label">แผนผังการเชื่อมต่อ</h3><div class="card map-card">${programMap(list)}</div><p class="hint center">ลูกศรชี้ไปโปรแกรมที่รับข้อมูลต่อ แตะกล่องเพื่อดูรายละเอียด</p>` : ''}
    <h3 class="section-label">โปรแกรมทั้งหมด</h3>
    <div class="list card">${
      list
        .map(
          (p) => `<button class="row" data-act="program" data-id="${p.id}"><span class="emoji-tile">${esc(p.icon || '🖥️')}</span>
            <span class="row-text"><span class="row-title">${esc(p.name)}${p.mine ? ' <span class="badge">ทำเอง</span>' : ''}</span><span class="row-sub">${esc(p.does || 'ยังไม่ได้เขียนว่าทำอะไร')}</span></span>${icon('right', 18)}</button>`
        )
        .join('') || emptyState('ยังไม่มีโปรแกรม กด + เพื่อเพิ่มตัวแรก')
    }</div>
    ${privacyHint}`;
}

const BOX = { w: 148, h: 46, gx: 18, gy: 58 };

function programMap(list) {
  const linked = new Set(list.flatMap((p) => (p.links || []).filter((l) => store.get('programs', l.to)).flatMap((l) => [p.id, l.to])));
  const nodes = list.filter((p) => linked.has(p.id));
  if (!nodes.length) return '';
  const layers = W.mapLayers(nodes);
  const cols = Math.max(2, ...layers.map((l) => l.length));
  // เว้นขอบซ้ายขวาไว้ให้เส้นที่ต้องอ้อมกล่อง
  const side = 58;
  const width = cols * BOX.w + (cols - 1) * BOX.gx + side * 2;
  const height = layers.length * BOX.h + (layers.length - 1) * BOX.gy + 24;
  const pos = new Map();
  layers.forEach((ids, row) => {
    const rowW = ids.length * BOX.w + (ids.length - 1) * BOX.gx;
    ids.forEach((id, i) => pos.set(id, { x: (width - rowW) / 2 + i * (BOX.w + BOX.gx), y: 12 + row * (BOX.h + BOX.gy) }));
  });
  const rowOf = new Map(layers.flatMap((ids, row) => ids.map((id) => [id, row])));
  const cut = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
  let lines = '';
  let labels = '';
  for (const p of nodes) {
    for (const l of p.links || []) {
      const a = pos.get(p.id);
      const b = pos.get(l.to);
      if (!a || !b || l.to === p.id) continue;
      let d;
      let mx;
      let my;
      const ax = a.x + BOX.w / 2;
      const bx = b.x + BOX.w / 2;
      const span = rowOf.get(l.to) - rowOf.get(p.id);
      if (span === 1) {
        const y1 = a.y + BOX.h;
        const y2 = b.y - 3;
        const mid = (y1 + y2) / 2;
        d = `M${ax} ${y1}C${ax} ${mid} ${bx} ${mid} ${bx} ${y2}`;
        [mx, my] = [(ax + bx) / 2, mid];
      } else {
        // ข้ามชั้นลงไป: อ้อมทางซ้าย, ย้อนกลับขึ้น: อ้อมทางขวา โดยเลยกล่องที่กว้างสุดระหว่างทาง
        const left = span > 1;
        const lo = Math.min(rowOf.get(p.id), rowOf.get(l.to));
        const between = layers.slice(lo, lo + Math.abs(span) + 1).flat().map((id) => pos.get(id).x);
        const out = left ? Math.min(...between) - 22 : Math.max(...between) + BOX.w + 22;
        const x1 = left ? a.x : a.x + BOX.w;
        const x2 = left ? b.x - 3 : b.x + BOX.w + 3;
        const y1 = a.y + BOX.h / 2;
        const y2 = b.y + BOX.h / 2;
        const turn = y2 > y1 ? 16 : -16;
        d = `M${x1} ${y1}Q${out} ${y1} ${out} ${y1 + turn}L${out} ${y2 - turn}Q${out} ${y2} ${x2} ${y2}`;
        [mx, my] = [out, (y1 + y2) / 2];
      }
      lines += `<path d="${d}" class="map-line" marker-end="url(#arrow)"/>`;
      if (l.label) labels += `<text x="${mx}" y="${my + 4}" text-anchor="middle" class="map-label">${esc(cut(l.label, 18))}</text>`;
    }
  }
  const boxes = nodes
    .map((p) => {
      const { x, y } = pos.get(p.id);
      return `<g data-act="program" data-id="${p.id}" class="map-node ${p.mine ? 'mine' : ''}" role="button" tabindex="0" aria-label="${esc(p.name)}">
        <rect x="${x}" y="${y}" width="${BOX.w}" height="${BOX.h}" rx="12"/>
        <text x="${x + BOX.w / 2}" y="${y + BOX.h / 2 + 5}" text-anchor="middle">${esc(`${p.icon || '🖥️'} ${cut(p.name, 14)}`)}</text></g>`;
    })
    .join('');
  return `<svg viewBox="0 0 ${width} ${height}" style="min-width:${Math.min(width, Math.max(300, width * 0.85))}px;max-width:${width * 1.3}px">
    <defs><marker id="arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 8 4 0 8z" class="map-head"/></marker></defs>
    ${lines}${boxes}${labels}</svg>`;
}

function openProgram(id) {
  const p = store.get('programs', id);
  if (!p) return;
  const out = (p.links || []).map((l) => [store.get('programs', l.to), l.label]).filter(([o]) => o);
  const into = W.programs().flatMap((o) => (o.links || []).filter((l) => l.to === id).map((l) => [o, l.label]));
  const jobs = W.routines().filter((h) => h.programId === id);
  const linkList = (title, list) =>
    list.length
      ? `<div class="field"><span>${title}</span><div class="list card">${list.map(([o, label]) => `<button class="row" data-open="${o.id}"><span class="emoji-tile">${esc(o.icon || '🖥️')}</span><span class="row-text"><span class="row-title">${esc(o.name)}</span>${label ? `<span class="row-sub">${esc(label)}</span>` : ''}</span></button>`).join('')}</div></div>`
      : '';
  openSheet({
    title: `${p.icon || '🖥️'} ${p.name}`,
    body: `<div class="form">
      ${factRows([['ทำอะไร', p.does], ['เปิดที่ไหน', p.where], ['วิธีใช้', p.steps], ['ปัญหาที่เคยเจอและวิธีแก้', p.issues]]) || '<p class="hint">ยังไม่มีรายละเอียด</p>'}
      ${linkList('รับข้อมูลจาก', into)}${linkList('ส่งข้อมูลไปที่', out)}
      ${jobs.length ? `<p class="hint">ใช้ในงานประจำ: ${esc(jobs.map((h) => h.name).join(', '))}</p>` : ''}
      <div class="sheet-actions"><button class="btn btn-primary grow" data-edit>${icon('edit', 18)} แก้ไข</button></div></div>`,
    onMount(sheet, close) {
      sheet.addEventListener('click', (e) => {
        const open = e.target.closest('[data-open]')?.dataset.open;
        if (!open && !e.target.closest('[data-edit]')) return;
        close();
        if (open) openProgram(open);
        else editProgram(store.get('programs', id));
      });
    },
  });
}

function editProgram(p) {
  const isNew = !p;
  p ??= { name: '', icon: '🖥️', does: '', where: '', steps: '', issues: '', mine: false, links: [] };
  const others = W.programs().filter((o) => o.id !== p.id);
  const linkRow = (l = { to: '', label: '' }) => `<div class="link-row" data-link>
    <select data-to aria-label="โปรแกรมปลายทาง"><option value="">เลือกโปรแกรม</option>${others.map((o) => `<option value="${o.id}" ${o.id === l.to ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select>
    <input data-label value="${esc(l.label)}" placeholder="ส่งอะไร เช่น ยอดขาย" maxlength="40" aria-label="ส่งข้อมูลอะไร">
    <button type="button" class="icon-btn sm" data-del-link aria-label="ลบ">${icon('x', 16)}</button></div>`;
  openSheet({
    title: isNew ? 'เพิ่มโปรแกรม' : 'แก้ไขโปรแกรม',
    body: `<form class="form" novalidate>
      <div class="field"><span>ไอคอนและชื่อโปรแกรม</span><div class="name-row">
        <input class="emoji-input" name="icon" value="${esc(p.icon || '🖥️')}" maxlength="8" aria-label="ไอคอน">
        <input name="name" value="${esc(p.name)}" maxlength="60" aria-label="ชื่อโปรแกรม" autofocus></div></div>
      <label class="field"><span>ทำอะไร</span><textarea name="does" rows="2" placeholder="อธิบายสั้นๆ แบบที่เล่าให้คนใหม่ฟัง">${esc(p.does)}</textarea></label>
      <label class="field"><span>เปิดที่ไหน / ไฟล์อยู่ที่ไหน</span><input name="where" value="${esc(p.where)}"></label>
      <label class="field"><span>วิธีใช้ทีละขั้น</span><textarea name="steps" rows="4">${esc(p.steps)}</textarea></label>
      <label class="field"><span>ปัญหาที่เคยเจอและวิธีแก้</span><textarea name="issues" rows="3">${esc(p.issues)}</textarea></label>
      <div class="field"><span>ส่งข้อมูลไปที่</span>
        ${others.length ? `<div data-links>${(p.links || []).filter((l) => others.some((o) => o.id === l.to)).map(linkRow).join('')}</div><button type="button" class="link link-plain" data-add-link>+ เพิ่มการเชื่อมต่อ</button>` : '<p class="hint">เพิ่มโปรแกรมอื่นก่อน แล้วค่อยกลับมาเชื่อมกัน</p>'}</div>
      <label class="check-line"><input type="checkbox" name="mine" ${p.mine ? 'checked' : ''}><span>โปรแกรมที่ฉันทำเอง</span></label>
      <div class="sheet-actions">
        ${isNew ? '' : `<button type="button" class="btn btn-danger-ghost" data-delete>${icon('trash', 18)} ลบ</button>`}
        <button class="btn btn-primary grow">บันทึก</button></div>
    </form>`,
    onMount(sheet, close) {
      const form = sheet.querySelector('form');
      form.addEventListener('click', (e) => {
        if (e.target.closest('[data-add-link]')) form.querySelector('[data-links]').insertAdjacentHTML('beforeend', linkRow());
        else if (e.target.closest('[data-del-link]')) e.target.closest('[data-link]').remove();
      });
      form.onsubmit = (e) => {
        e.preventDefault();
        const f = form.elements;
        const name = f.name.value.trim();
        if (!name) return f.name.focus();
        const links = [...form.querySelectorAll('[data-link]')].map((r) => ({ to: r.querySelector('[data-to]').value, label: r.querySelector('[data-label]').value.trim() })).filter((l) => l.to);
        const next = { ...p, name, icon: f.icon.value.trim() || '🖥️', mine: f.mine.checked, links, createdAt: p.createdAt || Date.now() };
        for (const k of ['does', 'where', 'steps', 'issues']) next[k] = f[k].value.trim();
        store.put('programs', next);
        close();
        toast('บันทึกแล้ว');
      };
      sheet.querySelector('[data-delete]')?.addEventListener('click', async () => {
        if (!(await confirmBox(`ลบโปรแกรม "${p.name}"? การเชื่อมต่อที่เกี่ยวข้องจะหายไปด้วย`, { ok: 'ลบ', danger: true }))) return;
        store.batch(() => {
          for (const o of W.programs()) if (o.links?.some((l) => l.to === p.id)) store.patch('programs', o.id, { links: o.links.filter((l) => l.to !== p.id) });
          for (const h of W.routines()) if (h.programId === p.id) store.patch('habits', h.id, { programId: '' });
          store.remove('programs', p.id);
        });
        close();
      });
    },
  });
}
