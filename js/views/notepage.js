// หน้าจดความรู้แบบเต็มจอ: แตะแล้วพิมพ์ได้เลย บันทึกเองตลอด ไม่มีปุ่มบันทึก

import * as store from '../store.js';
import * as K from '../learn.js';
import * as B from '../blocks.js';
import { mountEditor } from '../editor.js';
import { mountEmoji, pickEmoji } from '../emoji.js';
import { esc, today, fmtDate, relDay } from '../utils.js';
import { icon, openSheet, openPage, confirmBox, toast } from '../ui.js';
import { openPaste } from './learn.js';

export function reviewText(n) {
  if (!n.due) return 'ทบทวนครบแล้ว';
  return n.due <= today() ? 'ถึงเวลาทบทวน' : `ทบทวน ${relDay(n.due)}`;
}

const TOOLS = [
  ['head', 'หัวข้อ', 'heading'],
  ['bold', 'ตัวหนา', 'bold'],
  ['color', 'สี', 'palette'],
  ['emoji', 'อิโมจิ', 'smile'],
  ['ul', 'รายการ', 'list'],
  ['todo', 'เช็กลิสต์', 'habits'],
  ['call', 'กล่องสี', 'bulb'],
  ['q', 'ถาม-ตอบ', 'help'],
  ['ol', 'ลำดับเลข', 'olist'],
  ['hr', 'เส้นคั่น', 'minus'],
  ['out', 'ลดเยื้อง', 'outdent'],
  ['in', 'เยื้องเข้า', 'indent'],
];
const COLOR_TABS = { c: 'ตัวหนังสือ', h: 'ไฮไลต์', box: 'กล่อง' };

export function swatches(kind, sel = '') {
  return `<div class="sw-grid">${[['', 'ปกติ'], ...B.PALETTE]
    .map(([k, name]) => `<button type="button" class="sw sw-${kind} ${k === sel ? 'sel' : ''}" data-color="${k}" ${k ? `data-${kind}="${k}"` : ''} aria-label="${name}" title="${name}">${k ? (kind === 'box' ? '' : 'ก') : icon('x', 14)}</button>`)
    .join('')}</div>`;
}

// id ว่าง = โน้ตใหม่ (ยังไม่สร้างในคลังจนกว่าจะพิมพ์อะไรลงไป)
export function openNotePage(id = '', { subjectId = '' } = {}) {
  let rec = id ? store.get('knowledge', id) : { title: '', body: '', cards: [], subjectId, icon: '' };
  if (!rec) return;
  const fresh = !id;
  let subject = rec.subjectId || '';
  let emoji = rec.icon || '';
  let base = '';
  let timer = 0;
  let removed = false;
  let unsubscribe;
  let finish = () => {};

  openPage({
    label: fresh ? 'จดความรู้' : 'ความรู้',
    body: `
      <header class="np-top">
        <button class="icon-btn" data-a="back" aria-label="กลับ">${icon('left', 22)}</button>
        <span class="np-status" data-status role="status"></span>
        <button class="icon-btn" data-a="undo" aria-label="ย้อนกลับ">${icon('undo')}</button>
        <button class="icon-btn" data-a="redo" aria-label="ทำซ้ำ">${icon('redo')}</button>
        <button class="icon-btn" data-a="more" aria-label="ตัวเลือก">${icon('more')}</button>
      </header>
      <div class="np-scroll" data-scroll>
        <div class="np-inner">
          <div data-icon></div>
          <textarea class="np-title" data-title rows="1" maxlength="120" placeholder="หัวข้อ" aria-label="หัวข้อ" enterkeyhint="next"></textarea>
          <div class="np-meta" data-meta></div>
          <div class="doc" data-doc aria-label="เนื้อหา"></div>
          <div data-starter></div>
        </div>
      </div>
      <div class="np-tools">
        <div class="np-panel" data-panel hidden></div>
        <div class="np-bar" data-bar>${TOOLS.map(([k, label, ic]) => `<button type="button" data-tool="${k}">${icon(ic, 20)}<span>${label}</span></button>`).join('')}</div>
      </div>`,
    onMount(page, back) {
      const $ = (s) => page.querySelector(s);
      const title = $('[data-title]');
      const doc = $('[data-doc]');
      const panel = $('[data-panel]');
      const touchOnly = matchMedia('(hover: none), (pointer: coarse)').matches;
      let open = ''; // แผงที่เปิดอยู่: '' | 'color' | 'emoji'
      let colorTab = 'c';

      // ---------- บันทึก ----------

      const collect = () => ({ title: title.value.trim(), ...editor.get(), subjectId: subject, icon: emoji });
      const isBlank = (v) => !v.title && !v.body && !v.cards.length;
      const status = (t) => ($('[data-status]').textContent = t);

      function save() {
        clearTimeout(timer);
        timer = 0;
        if (removed) return;
        const v = collect();
        const json = JSON.stringify(v);
        if (json === base) return rec.id && status('บันทึกแล้ว ✓');
        const quiet = { silent: true };
        if (!rec.id) {
          if (isBlank(v)) return status('');
          rec = K.addNote({ ...v, source: 'self' }, quiet);
          drawMeta();
        } else {
          // ถูกลบจากอีกเครื่องระหว่างที่พิมพ์อยู่: ของที่พิมพ์ต้องไม่หาย เขียนกลับไปใหม่
          const cur = store.get('knowledge', rec.id) || rec;
          const moved = fresh && cur.subjectId !== subject ? { checked: !K.subjectOf(subject).needsCheck } : {};
          rec = store.put('knowledge', { ...cur, ...v, ...moved }, quiet);
        }
        base = json;
        status('บันทึกแล้ว ✓');
      }
      function touched() {
        status('กำลังบันทึก…');
        clearTimeout(timer);
        timer = setTimeout(save, 600);
        drawStarter();
      }

      // ---------- ส่วนหัว ----------

      const grow = () => {
        title.style.height = 'auto';
        title.style.height = `${title.scrollHeight}px`;
      };
      function drawIcon() {
        $('[data-icon]').innerHTML = emoji
          ? `<button class="np-icon" data-a="icon" aria-label="เปลี่ยนไอคอน">${esc(emoji)}</button>`
          : `<button class="np-add-icon" data-a="icon">${icon('smile', 16)} ใส่ไอคอน</button>`;
      }
      function drawMeta() {
        const s = K.subjectOf(subject);
        $('[data-meta]').innerHTML = `
          <button class="np-subject" data-a="subject" style="--c:${s.color}" aria-label="เปลี่ยนวิชา">${esc(`${s.icon || '📘'} ${s.name}`)}${icon('down', 14)}</button>
          <span class="muted small">${rec.id ? `${fresh ? '' : `${K.SOURCES[rec.source] || 'จดเอง'} · `}${fmtDate(rec.date)} · ${reviewText(rec)}` : fmtDate(today())}</span>
          ${rec.id && rec.checked === false ? `<div class="notice">${icon('flag')}<span>ยังไม่ได้เช็กกับแหล่งจริง${rec.source === 'self' ? '' : ' AI อาจตอบผิดหรือข้อมูลเก่า'}</span><button class="btn btn-sm" data-a="check">เช็กแล้ว</button></div>` : ''}`;
      }
      function drawStarter() {
        const show = fresh && isBlank(collect());
        const box = $('[data-starter]');
        if (show === !!box.firstElementChild) return;
        box.innerHTML = show
          ? `<div class="np-starter"><button class="btn btn-sm" data-a="paste">${icon('paste', 16)} วางสรุปจาก Claude / Gemini</button>
              <p class="hint">${touchOnly ? 'แต่งหน้าโน้ตด้วยปุ่มด้านล่าง' : 'พิมพ์ / เพื่อเลือกรูปแบบ หรือขึ้นบรรทัดด้วย # หัวข้อ · - รายการ · [] เช็กลิสต์ · > กล่องสี · ? ถาม-ตอบ'}</p></div>`
          : '';
      }

      // ---------- แถบเครื่องมือ ----------

      let shown = '';
      function drawTools() {
        const s = editor.state();
        const on = { head: s.t === 'h1' || s.t === 'h2', bold: s.bold, [s.t]: true, [open]: true };
        const key = JSON.stringify([on, s.list, s.undo, s.redo, s.selected, s.plainNext, s.c, s.h, s.box]);
        if (key === shown) return;
        shown = key;
        for (const b of page.querySelectorAll('[data-tool]')) {
          const k = b.dataset.tool;
          b.classList.toggle('on', !!on[k]);
          b.setAttribute('aria-pressed', !!on[k]);
          // ใช้ไม่ได้ก็แค่จาง ไม่ซ่อน ปุ่มอื่นจะได้ไม่ขยับที่
          if (k === 'in' || k === 'out') b.disabled = !s.list;
        }
        $('[data-a="undo"]').disabled = !s.undo;
        $('[data-a="redo"]').disabled = !s.redo;
        const hint = panel.querySelector('[data-ink-hint]');
        if (!hint) return;
        hint.textContent = inkHint(s);
        panel.querySelectorAll('.sw').forEach((b) => b.classList.toggle('sel', b.dataset.color === s[colorTab]));
      }
      const inkHint = (s) => (colorTab === 'box' ? 'เปลี่ยนบรรทัดนี้เป็นกล่องสี' : s.plainNext ? 'พิมพ์ต่อได้เลย เป็นสีปกติแล้ว' : s.selected ? 'ใส่สีให้ข้อความที่เลือก' : 'ยังไม่ได้เลือกข้อความ จะใส่สีทั้งบรรทัด');

      function togglePanel(name) {
        open = open === name ? '' : name;
        panel.hidden = !open;
        panel.className = `np-panel ${open}`;
        if (open === 'color') drawColors();
        else if (open === 'emoji') {
          // แผงอิโมจิสูง ให้คีย์บอร์ดหลบไปก่อน แตะข้อความเพื่อพิมพ์ต่อ
          if (touchOnly) doc.blur();
          panel.innerHTML = '';
          mountEmoji(panel, (e) => editor.cmd('emoji', e, !touchOnly));
        } else panel.innerHTML = '';
        drawTools();
        editor.reveal();
      }
      function drawColors() {
        panel.innerHTML = `<div class="seg seg-sm">${Object.entries(COLOR_TABS).map(([k, l]) => `<label><input type="radio" name="ink" value="${k}" ${k === colorTab ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
          ${swatches(colorTab, null)}<p class="hint" data-ink-hint></p>`;
        shown = '';
        drawTools();
      }

      const editor = mountEditor(doc, {
        onChange: touched,
        onSelect: () => drawTools(),
        onTop: () => {
          title.focus();
          title.setSelectionRange(title.value.length, title.value.length);
        },
        onTool: (k) => (k === 'file' ? toast('ยังใส่รูปหรือไฟล์ในโน้ตไม่ได้') : open !== k && togglePanel(k)),
        onBox(block, paint) {
          doc.blur();
          pickEmoji({
            title: 'สีและไอคอนของกล่อง',
            top: `<div class="field box-colors"><span>สี</span>${swatches('box', block.c || '')}</div><div class="field"><span>ไอคอน</span></div>`,
            onPick: (e) => paint({ e }),
            onMount(sheet) {
              sheet.querySelector('.box-colors').onclick = (e) => {
                const b = e.target.closest('[data-color]');
                if (!b) return;
                paint({ c: b.dataset.color });
                sheet.querySelectorAll('.box-colors .sw').forEach((x) => x.classList.toggle('sel', x === b));
              };
            },
          });
        },
      });

      // ---------- เปิดโน้ต ----------

      function load(n, opts) {
        rec = n;
        subject = n.subjectId || '';
        emoji = n.icon || '';
        title.value = n.title || '';
        editor.set(n, opts);
        base = JSON.stringify(collect());
        grow();
        drawIcon();
        drawMeta();
        drawStarter();
        drawTools();
      }
      load(rec);
      if (fresh) title.focus();

      // ข้อมูลใหม่จากอีกเครื่อง: ถ้าไม่ได้พิมพ์ค้างอยู่ให้แสดงของใหม่ ถ้าพิมพ์อยู่ใช้ของเครื่องนี้
      unsubscribe = store.subscribe((opts) => {
        if (!opts.fromSync || !rec.id || timer) return;
        const n = store.get('knowledge', rec.id);
        if (n && n.updatedAt !== rec.updatedAt && JSON.stringify(collect()) === base) load(n, { keep: true });
      });

      const flush = () => document.visibilityState === 'hidden' && timer && save();
      const leave = () => timer && save();
      document.addEventListener('visibilitychange', flush);
      addEventListener('pagehide', leave);

      // ---------- การกด ----------

      title.addEventListener('input', () => {
        if (title.value.includes('\n')) title.value = title.value.replace(/\s*\n\s*/g, ' ');
        grow();
        touched();
      });
      title.addEventListener('keydown', (e) => {
        if (e.isComposing) return;
        const last = title.selectionStart === title.value.length;
        if (e.key === 'Enter' || (e.key === 'ArrowDown' && last)) {
          e.preventDefault();
          editor.focus('start');
        }
      });
      page.addEventListener('fit', () => editor.reveal());

      // กดปุ่มแล้วเคอร์เซอร์และคีย์บอร์ดต้องไม่หาย
      page.querySelector('.np-tools').addEventListener('mousedown', (e) => e.target.closest('button, label') && e.preventDefault());
      $('.np-top').addEventListener('mousedown', (e) => e.target.closest('[data-a="undo"], [data-a="redo"]') && e.preventDefault());
      doc.addEventListener('focus', () => touchOnly && open === 'emoji' && togglePanel('emoji'));
      // จอกว้าง: แผงลอยทับเนื้อหา คลิกกลับไปที่เนื้อหาแล้วปิดให้เลย
      $('.np-scroll').addEventListener('mousedown', () => open && matchMedia('(min-width: 900px)').matches && togglePanel(open));

      panel.addEventListener('click', (e) => {
        const tabBtn = e.target.closest('.seg label');
        if (tabBtn) {
          e.preventDefault();
          colorTab = tabBtn.querySelector('input').value;
          return drawColors();
        }
        const sw = e.target.closest('[data-color]');
        if (sw) editor.cmd(colorTab, sw.dataset.color);
      });

      page.addEventListener('click', (e) => {
        const tool = e.target.closest('[data-tool]')?.dataset.tool;
        if (tool) return tool === 'color' || tool === 'emoji' ? togglePanel(tool) : editor.cmd(tool);
        const a = e.target.closest('[data-a]')?.dataset.a;
        if (!a) {
          // แตะที่ว่างใต้เนื้อหา = พิมพ์ต่อ
          if (e.target.matches('.np-scroll, .np-inner, .np-starter')) editor.focusEnd();
          return;
        }
        if (a === 'undo' || a === 'redo') return editor.cmd(a);
        if (a === 'back') return back();
        document.activeElement?.blur();
        if (a === 'icon')
          pickEmoji({
            title: 'ไอคอนของโน้ต',
            remove: emoji ? 'เอาไอคอนออก' : '',
            onPick(v) {
              emoji = v;
              drawIcon();
              touched();
            },
          });
        else if (a === 'subject') pickSubject();
        else if (a === 'check') {
          save();
          rec = store.patch('knowledge', rec.id, { checked: true, checkedAt: today() }, { silent: true }) || rec;
          drawMeta();
        } else if (a === 'paste') {
          back(() => openPaste({ subjectId: subject }));
        } else if (a === 'more') moreMenu();
      });

      function pickSubject() {
        openSheet({
          title: 'อยู่ในวิชาไหน',
          body: `<div class="list card">${[...K.subjects(), K.GENERAL]
            .map((s) => `<button class="row" data-id="${s.id}"><span class="emoji-tile" style="--c:${s.color}">${esc(s.icon || '📘')}</span><span class="row-text"><span class="row-title">${esc(s.name)}</span></span>${s.id === subject ? icon('check', 18) : ''}</button>`)
            .join('')}</div>`,
          onMount(sheet, close) {
            sheet.querySelector('.list').onclick = (e) => {
              const row = e.target.closest('[data-id]');
              if (!row) return;
              subject = row.dataset.id;
              close();
              save();
              drawMeta();
            };
          },
        });
      }

      function moreMenu() {
        save();
        if (!rec.id) return toast('โน้ตนี้ยังว่างอยู่');
        openSheet({
          title: K.titleOf(rec),
          body: `<div class="menu-list">
            ${rec.due ? '' : `<button data-m="again">${icon('repeat')} ทบทวนใหม่ตั้งแต่ต้น</button>`}
            <button data-m="copy">${icon('copy')} คัดลอกทั้งโน้ต</button>
            <button data-m="delete" class="danger">${icon('trash')} ลบโน้ต</button></div>`,
          onMount(sheet, close) {
            sheet.querySelector('.menu-list').onclick = async (e) => {
              const m = e.target.closest('[data-m]')?.dataset.m;
              if (!m) return;
              close();
              if (m === 'copy') {
                try {
                  await navigator.clipboard.writeText([rec.title, B.toPlainText(B.fromNote(rec))].filter(Boolean).join('\n\n'));
                  toast('คัดลอกแล้ว');
                } catch {
                  toast('คัดลอกไม่ได้ ลองเลือกข้อความแล้วคัดลอกเอง');
                }
              } else if (m === 'again') {
                rec = store.patch('knowledge', rec.id, { step: 0, due: today() }, { silent: true }) || rec;
                drawMeta();
              } else if (await confirmBox(`ลบ "${K.titleOf(rec)}"?`, { ok: 'ลบ', danger: true })) {
                removed = true;
                store.remove('knowledge', rec.id, { silent: true });
                back();
                toast('ลบแล้ว');
              }
            };
          },
        });
      }

      finish = () => {
        save();
        document.removeEventListener('visibilitychange', flush);
        removeEventListener('pagehide', leave);
        // โน้ตใหม่ที่ลบข้อความทิ้งหมด ไม่ต้องเหลือโน้ตเปล่าไว้
        if (!removed && fresh && rec.id && isBlank(collect())) store.remove('knowledge', rec.id, { silent: true });
      };
    },
    onClose() {
      unsubscribe?.();
      finish();
      store.redraw();
    },
  });
}
