// หน้าจดสินค้าแบบเต็มจอ: รูป ชื่อ และจุดสังเกตก่อน ที่เหลือค่อยแตะเพิ่ม บันทึกเองตลอด

import * as store from '../store.js';
import * as W from '../work.js';
import * as B from '../blocks.js';
import { esc, fmtDate } from '../utils.js';
import { icon, openSheet, confirmBox, toast } from '../ui.js';
import { openDocPage } from './docpage.js';
import { copyText } from './notepage.js';
import { pickWord, pickProducts } from './pickers.js';
import { photo, setPhoto, fillPhotos, keepPhoto } from './photos.js';
import { compare, openSet } from './work.js';

const FIELDS = ['code', 'look', 'use', 'gear', 'mount'];
// หัวข้อที่ซ่อนไว้จนกว่าจะมีข้อมูลหรือแตะเพิ่ม
const EXTRA = [['use', '🔧 ใช้ทำอะไร / สเปก'], ['feature', '✨ ฟีเจอร์'], ['material', '🧱 วัสดุ'], ['gear', '📱 อุปกรณ์'], ['mount', '🧲 ตัวยึด'], ['similar', '🪞 หน้าตาคล้ายกับ']];
const TAGS = [['feature', '✨', 'ฟีเจอร์'], ['material', '🧱', 'วัสดุ']];

const tagSection = ([k, emoji, name]) => `<section class="ps" data-sec="${k}" hidden><h3 class="ps-head"><span>${emoji}</span><span>${name}</span></h3>
  <div class="tags"><span data-tags="${k}"></span><input data-tag="${k}" list="tags-${k}" maxlength="200" placeholder="+ ${name} แล้วกด Enter" aria-label="เพิ่ม${name}" autocomplete="off" enterkeyhint="done"></div>
  <datalist id="tags-${k}"></datalist></section>`;

// id ว่าง = สินค้าใหม่  seed: ค่าเริ่มต้น เช่น อยู่ในชุดไหน
export function openProduct(id = '', seed = {}) {
  let rec = id ? store.get('products', id) : { code: '', name: '', group: '', look: '', use: '', gear: '', mount: '', feature: '', material: '', note: '', similar: [], setId: '', values: {}, own: {}, ...seed };
  if (!rec) return;
  const fresh = !id;
  const quiet = { silent: true };
  const opened = new Set();
  let group = '';
  let setId = '';
  let values = {};
  let own = {}; // หัวข้อที่เพิ่มเอง { [fieldId]: ค่า }
  let similar = [];
  let tags = {};
  let imageId = '';
  let seen = '';

  openDocPage({
    label: fresh ? 'เพิ่มสินค้า' : rec.name,
    tools: ['bold', 'color', 'emoji', 'head', 'ul', 'todo', 'call', 'ol', 'hr', 'out', 'in'],
    quiet: true,
    titleHint: 'ชื่อสินค้า',
    above: '<div data-pic></div>',
    inner: `
      <div class="np-meta" data-meta>
        <label class="np-code"><span>รหัส</span><span class="fit" data-fit><input data-f="code" maxlength="60" placeholder="ใส่รหัส / SKU" autocapitalize="characters" autocomplete="off" enterkeyhint="done"></span></label>
        <span data-chips></span>
        <p class="np-warn" data-twin hidden></p>
      </div>
      <section class="ps"><h3 class="ps-head"><span>👀</span><span>จุดสังเกต</span></h3>
        <textarea class="np-line" data-f="look" rows="1" placeholder="ดูตรงไหนรู้ว่าเป็นตัวนี้ เช่น ฝาสีแดง ขอบมน" aria-label="จุดสังเกต" enterkeyhint="next"></textarea></section>
      <section class="ps" data-sec="values" hidden><h3 class="ps-head"><span>📐</span><span data-setname></span></h3><div class="pv" data-values></div></section>
      <section class="ps" data-sec="use" hidden><h3 class="ps-head"><span>🔧</span><span>ใช้ทำอะไร / สเปก</span></h3>
        <textarea class="np-line" data-f="use" rows="1" placeholder="เช่น สูบน้ำบ่อลึก 20 เมตร" aria-label="ใช้ทำอะไร สเปก" enterkeyhint="next"></textarea></section>
      ${TAGS.map(tagSection).join('')}
      <section class="ps" data-sec="gear" hidden><h3 class="ps-head"><span>📱</span><span>อุปกรณ์</span></h3>
        <textarea class="np-line" data-f="gear" rows="1" placeholder="ใช้คู่กับอะไรได้ เช่น โทรศัพท์ กล้อง ขาตั้ง" aria-label="อุปกรณ์" enterkeyhint="next"></textarea></section>
      <section class="ps" data-sec="mount" hidden><h3 class="ps-head"><span>🧲</span><span>ตัวยึด</span></h3>
        <textarea class="np-line" data-f="mount" rows="1" placeholder="เช่น MagSafe คลิปหนีบ เกลียว 1/4" aria-label="ตัวยึด" enterkeyhint="next"></textarea></section>
      <section class="ps" data-sec="own" hidden><h3 class="ps-head"><span>📝</span><span>หัวข้อที่เพิ่มเอง</span></h3><div class="pv" data-ownlist></div></section>
      <section class="ps" data-sec="similar" hidden><h3 class="ps-head"><span>🪞</span><span>หน้าตาคล้ายกับ</span></h3>
        <div class="list card" data-similar></div><button class="ps-add" data-a="similar">${icon('plus', 16)} เลือกสินค้า</button></section>
      <div class="ps-more" data-more></div>
      <section class="ps ps-note"><div class="doc" data-doc aria-label="โน้ต"></div></section>
      <div data-refs></div>`,
    setup(kit) {
      const { $, page, title, save } = kit;
      const f = Object.fromEntries(FIELDS.map((k) => [k, $(`[data-f="${k}"]`)]));
      const sec = (k) => page.querySelector(`[data-sec="${k}"]`);
      const caretEnd = (el) => {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      };
      const note = kit.editor($('[data-doc]'), {
        qa: false,
        hint: () => 'จดอะไรเพิ่มก็ได้ ใส่หัวข้อ สี อิโมจิได้',
        onTop: () => caretEnd([f.mount, f.gear, tagInput('material'), tagInput('feature'), f.use].find((x) => x.offsetParent) || f.look),
      });
      const set = () => (setId && store.get('productSets', setId)) || null;
      // ค่าของหัวข้อในชุด ถ้าเคยเติมเป็นหัวข้อที่เพิ่มเองชื่อเดียวกันไว้ ใช้ค่านั้น
      const setValue = (x) => values[x.id] ?? (W.ownValue({ own }, x.name) || '');
      // หัวข้อที่ชุดมีอยู่แล้วไม่ต้องแสดงซ้ำ
      const ownFields = () => {
        const inSet = new Set((set()?.fields || []).map((x) => x.name.trim().toLowerCase()));
        return W.ownFields().filter((x) => !inSet.has(x.name.trim().toLowerCase()));
      };
      const tagInput = (k) => $(`[data-tag="${k}"]`);
      // แท็กที่เพิ่มแล้ว รวมคำที่พิมพ์ค้างอยู่ในช่อง จะได้ไม่หายถ้าปิดหน้าก่อนกด Enter
      const tagList = (k) => W.tagsOf([...(tags[k] || []), tagInput(k).value].join('\n'));

      // ต้องมาจากสิ่งที่อยู่บนหน้าเท่านั้น ห้ามดูรายชื่อหัวข้อในคลัง: ถ้าหัวข้อถูกลบจากหน้าที่เปิดซ้อน
      // หน้านี้จะนึกว่ามีคนพิมพ์ค้างอยู่ แล้วเอาของเก่าไปทับของที่เพิ่งแก้ (คัดหัวข้อที่ใช้จริงตอน commit)
      const trimmed = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, String(v).trim()]));
      const collect = () => ({
        name: title.value.trim(),
        code: f.code.value.trim(),
        look: f.look.value.trim(),
        use: f.use.value.trim(),
        gear: f.gear.value.trim(),
        mount: f.mount.value.trim(),
        feature: tagList('feature').join(', '),
        material: tagList('material').join(', '),
        note: note.get().body,
        group,
        setId,
        values: trimmed(values),
        own: trimmed(own),
        similar,
        imageId,
      });
      const isBlank = (v) => !v.name && !v.code && !v.look && !v.use && !v.gear && !v.mount && !v.feature && !v.material && !v.note && !v.imageId && !v.similar.length && ![...Object.values(v.values), ...Object.values(v.own)].some(Boolean);
      const codeTwin = () => {
        const c = f.code.value.trim().toLowerCase();
        return c && W.products().find((o) => o.id !== rec.id && o.code?.toLowerCase() === c);
      };

      // ---------- วาด ----------

      function drawPic() {
        $('[data-pic]').innerHTML = imageId
          ? `<div class="pp-pic">${photo(rec, 'photo-full')}<button class="icon-btn" data-a="photo" aria-label="เปลี่ยนหรือเอารูปออก">${icon('camera')}</button></div>`
          : `<label class="pp-nopic">${icon('camera', 22)}<span>ใส่รูปสินค้า</span><input type="file" accept="image/*" hidden data-file></label>`;
        fillPhotos($('[data-pic]'));
      }
      async function usePhoto(file) {
        const kept = file && (await keepPhoto(file));
        if (!kept || !page.isConnected) return;
        imageId = kept;
        save();
        drawPic();
      }
      function photoMenu() {
        openSheet({
          title: 'รูปสินค้า',
          body: `<div class="menu-list"><button data-m="change">${icon('camera')} เปลี่ยนรูป</button>
            <button data-m="drop" class="danger">${icon('trash')} เอารูปออก</button></div>
            <input type="file" accept="image/*" hidden data-file>`,
          onMount(sheet, close) {
            const input = sheet.querySelector('[data-file]');
            input.onchange = () => {
              const file = input.files[0];
              close();
              usePhoto(file);
            };
            sheet.querySelector('.menu-list').onclick = (e) => {
              const m = e.target.closest('[data-m]')?.dataset.m;
              if (m === 'change') input.click();
              else if (m === 'drop') {
                close();
                imageId = '';
                save();
                drawPic();
              }
            };
          },
        });
      }
      // ช่องรหัสกว้างเท่าข้อความ ท้ายรหัส (เช่น สี) จะได้ไม่หลุดจอ
      const fitCode = () => ($('[data-fit]').dataset.fit = f.code.value || f.code.placeholder);
      function drawMeta() {
        const s = set();
        $('[data-chips]').innerHTML = `
          <button class="np-subject ${group ? '' : 'add'}" data-a="group" style="--c:var(--accent)">${group ? esc(group) : '+ กลุ่ม'}</button>
          <button class="np-subject ${s ? '' : 'add'}" data-a="${s ? 'set' : 'join'}" style="--c:#8b5cf6">${s ? `🗂️ ${esc(s.name)}` : '+ จับชุดกับตัวที่คล้ายกัน'}</button>`;
      }
      function drawValues() {
        const s = set();
        sec('values').hidden = !s?.fields?.length;
        if (!s?.fields?.length) return ($('[data-values]').innerHTML = '');
        $('[data-setname]').textContent = `ต่างจากตัวอื่นใน "${s.name}" ตรงไหน`;
        $('[data-values]').innerHTML = s.fields.map((x) => `<label><span>${esc(x.name)}</span><input data-fid="${x.id}" value="${esc(setValue(x))}" maxlength="80" placeholder="—"></label>`).join('');
      }
      const row = (o) => `<button class="row" data-a="visit" data-id="${o.id}">${photo(o)}<span class="row-text"><span class="row-title">${esc(o.name)}</span><span class="row-sub">${esc([o.look, o.code].filter(Boolean).join(' · '))}</span></span>${icon('right', 18)}</button>`;
      const mates = () => (setId ? W.members(setId).filter((o) => o.id !== rec.id) : []);
      const near = () => similar.map((x) => store.get('products', x)).filter(Boolean);

      function drawTags(k) {
        $(`[data-tags="${k}"]`).innerHTML = (tags[k] || []).map((t, i) => `<span class="tag">${esc(t)}<button type="button" data-a="untag" data-k="${k}" data-i="${i}" aria-label="เอา ${esc(t)} ออก">${icon('x', 14)}</button></span>`).join('');
        $(`#tags-${k}`).innerHTML = W.allTags(k).filter((t) => !tags[k].includes(t)).map((t) => `<option value="${esc(t)}"></option>`).join('');
      }
      function addTags(k) {
        const input = tagInput(k);
        if (!input.value.trim()) return;
        tags[k] = tagList(k);
        input.value = '';
        drawTags(k);
        save();
      }
      function drawSections() {
        const filled = (k) => (k === 'similar' ? !!near().length : k in tags ? !!tags[k].length : !!f[k].value.trim());
        const show = Object.fromEntries(EXTRA.map(([k]) => [k, opened.has(k) || filled(k)]));
        for (const k of Object.keys(show)) sec(k).hidden = !show[k];
        const mine = ownFields();
        const shown = mine.filter((x) => opened.has(x.id) || W.ownValue({ own }, x.name));
        sec('own').hidden = !shown.length;
        $('[data-ownlist]').innerHTML = shown.map((x) => `<label><span>${esc(x.name)}</span><input data-own="${x.id}" value="${esc(W.ownValue({ own }, x.name))}" maxlength="200" placeholder="—" enterkeyhint="next"></label>`).join('');
        $('[data-similar]').hidden = !near().length;
        $('[data-similar]').innerHTML = near().map(row).join('');
        const rest = [...EXTRA.filter(([k]) => !show[k] && (k !== 'similar' || W.products().some((o) => o.id !== rec.id))), ...mine.filter((x) => !shown.includes(x)).map((x) => [x.id, `📝 ${esc(x.name)}`])];
        $('[data-more]').innerHTML = rest.length ? `<span>เพิ่มเมื่ออยากเพิ่ม</span>${rest.map(([k, l]) => `<button class="ps-chip" data-a="open" data-k="${k}">${l}</button>`).join('')}` : '';
        fillPhotos($('[data-similar]'));
      }
      function drawRefs() {
        const s = set();
        const list = mates();
        const st = rec.stat || {};
        $('[data-refs]').innerHTML = `
          ${s ? `<section class="ps ps-ref"><h3 class="ps-head">อยู่ในชุด</h3><div class="list card"><button class="row" data-a="openset">${setPhoto(s)}<span class="row-text"><span class="row-title">${esc(s.name)}</span><span class="row-sub">${esc(list.length ? `อีก ${list.length} รุ่น: ${list.map((o) => o.name).join(', ')}` : 'ยังมีตัวเดียวในชุด')}</span></span>${icon('right', 18)}</button></div></section>` : ''}
          ${list.length || near().length ? `<button class="btn ps-compare" data-a="compare">${icon('board', 18)} เทียบกับตัวที่เหมือนกัน</button>` : ''}
          ${st.last ? `<p class="hint">ควิซ: ถูก ${st.right || 0} ผิด ${st.wrong || 0} · ล่าสุด ${fmtDate(st.last)}</p>` : ''}`;
        fillPhotos($('[data-refs]'));
      }
      function drawTwin() {
        const twin = codeTwin();
        $('[data-twin]').hidden = !twin;
        if (twin) $('[data-twin]').textContent = `รหัสนี้ใช้กับ "${twin.name}" แล้ว ยังไม่ได้เก็บรหัสนี้`;
      }

      // ---------- พิมพ์ในช่องธรรมดา ----------

      page.addEventListener('input', (e) => {
        if (e.target === f.code) {
          fitCode();
          drawTwin();
        } else if (e.target.dataset.fid) values[e.target.dataset.fid] = e.target.value;
        else if (e.target.dataset.own) own = W.withOwn(own, W.ownFields().find((x) => x.id === e.target.dataset.own)?.name, e.target.value);
      });
      page.addEventListener('keydown', (e) => {
        const el = e.target;
        if (e.isComposing || e.shiftKey || !el.matches?.('input, .np-line')) return;
        // ในช่องแท็ก Enter = เพิ่มแท็กแล้วพิมพ์ต่อได้ ถ้าช่องว่างค่อยไปช่องถัดไป
        if (e.key === 'Enter' && el.dataset.tag && el.value.trim()) {
          e.preventDefault();
          return addTags(el.dataset.tag);
        }
        const area = el.matches('.np-line');
        if (e.key === 'Enter' || (e.key === 'ArrowDown' && area && el.selectionStart === el.value.length)) {
          e.preventDefault();
          const order = [f.code, f.look, ...page.querySelectorAll('[data-fid]'), f.use, tagInput('feature'), tagInput('material'), f.gear, f.mount, ...page.querySelectorAll('[data-own]')].filter((x) => x.offsetParent);
          const next = order[order.indexOf(el) + 1];
          if (next) caretEnd(next);
          else note.focus('start');
        } else if (e.key === 'ArrowUp' && area && !el.selectionStart && !el.selectionEnd) {
          e.preventDefault();
          caretEnd(el === f.look ? title : f.look);
        }
      });
      page.addEventListener('change', (e) => {
        if (e.target.dataset.tag) return addTags(e.target.dataset.tag);
        if (!e.target.matches('[data-file]')) return;
        const file = e.target.files[0];
        e.target.value = '';
        usePhoto(file);
      });

      function moreMenu() {
        save();
        if (!rec.id) return toast('สินค้านี้ยังว่างอยู่');
        openSheet({
          title: rec.name,
          body: `<div class="menu-list"><button data-m="copy">${icon('copy')} คัดลอกเป็นข้อความ ไว้ส่งต่อ</button>
            <button data-m="delete" class="danger">${icon('trash')} ลบสินค้า</button></div>`,
          onMount(sheet, close) {
            sheet.querySelector('.menu-list').onclick = async (e) => {
              const m = e.target.closest('[data-m]')?.dataset.m;
              if (!m) return;
              close();
              if (m === 'copy') copyText(asText(rec));
              else if (await confirmBox(`ลบสินค้า "${rec.name}"?`, { ok: 'ลบ', danger: true })) {
                kit.drop();
                W.deleteProduct(rec.id, quiet);
                kit.back();
                toast('ลบแล้ว');
              }
            };
          },
        });
      }

      function snap() {
        const p = rec.id && store.get('products', rec.id);
        return p ? JSON.stringify([p, W.setOf(p), W.products().map((o) => [o.id, o.name, o.setId, o.imageId, o.look, o.code]), W.ownFields()]) : '';
      }
      function relink() {
        drawMeta();
        drawValues();
        drawSections();
        drawRefs();
      }

      return {
        id: () => rec.id || '',
        collect,
        commit(v) {
          if (!rec.id && isBlank(v)) return false;
          const cur = (rec.id && store.get('products', rec.id)) || rec;
          const next = { ...cur, ...v, name: v.name || W.NO_NAME, createdAt: cur.createdAt || Date.now() };
          // เก็บเฉพาะค่าของหัวข้อในชุดที่เลือกอยู่ และหัวข้อที่เพิ่มเองที่ชุดไม่มี
          next.values = Object.fromEntries((set()?.fields || []).map((x) => [x.id, String(setValue(x)).trim()]).filter(([, x]) => x));
          next.own = ownFields().reduce((o, x) => W.withOwn(o, x.name, W.ownValue(v, x.name)), {});
          // รหัสซ้ำกับตัวอื่น: ใช้รหัสเดิมไปก่อน (การนำเข้าจาก Excel จับคู่ด้วยรหัส)
          if (codeTwin()) next.code = cur.code || '';
          // รูปใหม่ยังไม่ได้อัปโหลด รูปเดิมใช้ไฟล์เดิมต่อ
          if (v.imageId !== (cur.imageId || '')) next.imageFileId = '';
          // อยู่ชุดเดียวกันแล้วไม่ต้องติ๊ก "คล้ายกัน" ซ้ำ
          const same = new Set(v.setId ? W.members(v.setId).map((o) => o.id) : []);
          next.similar = v.similar.filter((x) => !same.has(x));
          rec = W.saveProduct(next, quiet);
          seen = snap();
          return true;
        },
        stale() {
          const now = snap();
          return !!now && now !== seen;
        },
        load(opts) {
          rec = (rec.id && store.get('products', rec.id)) || rec;
          title.value = W.typedName(rec);
          for (const k of FIELDS) f[k].value = rec[k] || '';
          fitCode();
          group = rec.group || '';
          setId = W.setOf(rec) ? rec.setId : '';
          values = { ...(rec.values || {}) };
          own = { ...(rec.own || {}) };
          similar = [...(rec.similar || [])];
          for (const [k] of TAGS) {
            tags[k] = W.tagsOf(rec[k]);
            tagInput(k).value = '';
            drawTags(k);
          }
          imageId = rec.imageId || '';
          note.set({ body: rec.note }, opts);
          drawPic();
          relink();
          drawTwin();
          seen = snap();
        },
        ready: () => fresh && title.focus(),
        afterTitle: () => caretEnd(f.look),
        end() {
          if (fresh && rec.id && isBlank(collect())) W.deleteProduct(rec.id, quiet);
        },
        click(a, el) {
          if (a === 'more') moreMenu();
          else if (a === 'visit') kit.leave(() => openProduct(el.dataset.id));
          else if (a === 'openset') kit.leave(() => openSet(setId));
          else if (a === 'compare') kit.leave(() => compare([rec.id, ...mates().map((o) => o.id), ...near().map((o) => o.id)], { fold: true, keep: rec.id }));
          else if (a === 'untag') {
            const k = el.dataset.k;
            tags[k].splice(Number(el.dataset.i), 1);
            opened.add(k);
            drawTags(k);
            save();
          } else if (a === 'photo') photoMenu();
          else if (a === 'group')
            pickWord({
              title: 'อยู่ในกลุ่มไหน',
              placeholder: 'ค้นหา หรือพิมพ์กลุ่มใหม่',
              options: W.groups().map((name) => ({ name })),
              value: group,
              none: 'ไม่อยู่ในกลุ่ม',
              onPick(v) {
                group = v.slice(0, 40);
                drawMeta();
                save();
              },
            });
          else if (a === 'set')
            pickWord({
              title: 'ชุดหน้าตาเหมือน',
              placeholder: 'ค้นหา หรือพิมพ์ชื่อชุดใหม่',
              options: W.sets().map((s) => ({ name: s.name, sub: `${W.members(s.id).length} รุ่น` })),
              value: set()?.name || '',
              none: 'เอาออกจากชุด',
              onPick(v) {
                setId = v ? W.ensureSet(v, quiet).id : '';
                save();
                relink();
              },
            });
          else if (a === 'open') {
            opened.add(el.dataset.k);
            drawSections();
            const mine = $(`[data-own="${el.dataset.k}"]`);
            if (el.dataset.k === 'similar') pickSimilar();
            else if (mine) mine.focus();
            else (f[el.dataset.k] || tagInput(el.dataset.k)).focus();
          } else if (a === 'similar') pickSimilar();
          else if (a === 'join') joinSet();
        },
      };

      // สินค้าตัวเดี่ยว: ติ๊กตัวที่คล้ายกันแล้วกดจับชุด ตัวที่เคยติ๊ก "คล้ายกับ" ไว้ถูกเลือกให้ก่อน
      function joinSet() {
        save();
        if (!rec.id) return toast('พิมพ์ชื่อสินค้าก่อน แล้วค่อยจับชุด');
        pickProducts({
          title: 'อยู่ชุดเดียวกับตัวไหน',
          skip: [rec.id],
          selected: similar,
          done: 'จับชุด',
          onDone(ids) {
            if (!ids.length) return;
            const s = W.groupProducts([rec.id, ...ids], quiet);
            if (!s) return toast('ตัวที่เลือกอยู่คนละชุด เลือกจากชุดเดียว');
            rec = store.get('products', rec.id);
            setId = s.id;
            values = {};
            similar = [...(rec.similar || [])];
            relink();
            save();
            toast(`อยู่ใน "${s.name}" แล้ว · ${W.members(s.id).length} รุ่น`);
          },
        });
      }

      function pickSimilar() {
        pickProducts({
          title: 'หน้าตาคล้ายกับตัวไหน',
          skip: [rec.id, ...mates().map((o) => o.id)],
          selected: similar,
          onChange(ids) {
            similar = ids;
            drawSections();
            drawRefs();
            save();
          },
        });
      }
    },
  });
}

function asText(p) {
  const s = W.setOf(p);
  const line = (k, v) => v && `${k}: ${v}`;
  return [p.name, line('รหัส', p.code), line('กลุ่ม', p.group), line('ชุด', s?.name), line('จุดสังเกต', p.look), ...(s?.fields || []).map((f) => line(f.name, p.values?.[f.id])), line('ใช้ทำอะไร / สเปก', p.use), line('ฟีเจอร์', p.feature), line('วัสดุ', p.material), line('อุปกรณ์', p.gear), line('ตัวยึด', p.mount), ...W.ownFields().map((f) => line(f.name, W.ownValue(p, f.name))), p.note && `\n${B.toPlainText(B.parseBody(p.note))}`].filter(Boolean).join('\n');
}
