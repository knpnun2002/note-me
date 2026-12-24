// โครงของหน้าเต็มจอที่แตะแล้วพิมพ์ได้เลย บันทึกเองตลอด ใช้ร่วมกันทั้งความรู้ โปรแกรม และสินค้า
// ดูแลให้: หัวหน้า บันทึกอัตโนมัติ แถบเครื่องมือ (สี อิโมจิ รูปแบบ) และการรับข้อมูลใหม่จากอีกเครื่อง

import * as store from '../store.js';
import * as B from '../blocks.js';
import { mountEditor } from '../editor.js';
import { mountEmoji, pickEmoji } from '../emoji.js';
import { icon, openPage, topLayer, toast } from '../ui.js';

const TOOLS = {
  go: ['ไปโปรแกรม', 'link'],
  head: ['หัวข้อ', 'heading'],
  bold: ['ตัวหนา', 'bold'],
  color: ['สี', 'palette'],
  emoji: ['อิโมจิ', 'smile'],
  ul: ['รายการ', 'list'],
  todo: ['เช็กลิสต์', 'habits'],
  call: ['กล่องสี', 'bulb'],
  q: ['ถาม-ตอบ', 'help'],
  ol: ['ลำดับเลข', 'olist'],
  hr: ['เส้นคั่น', 'minus'],
  out: ['ลดเยื้อง', 'outdent'],
  in: ['เยื้องเข้า', 'indent'],
};
const COLOR_TABS = { c: 'ตัวหนังสือ', h: 'ไฮไลต์', box: 'กล่อง' };
const IN_STEPS = ['go', 'bold', 'color', 'emoji']; // ที่ใช้ได้ในรายการขั้นตอน
const FIELD = 'textarea, input:not([type]), input[type=text]';

export const touchOnly = matchMedia('(hover: none), (pointer: coarse)').matches;

export function swatches(kind, sel = '') {
  return `<div class="sw-grid">${[['', 'ปกติ'], ...B.PALETTE]
    .map(([k, name]) => `<button type="button" class="sw sw-${kind} ${k === sel ? 'sel' : ''}" data-color="${k}" ${k ? `data-${kind}="${k}"` : ''} aria-label="${name}" title="${name}">${k ? (kind === 'box' ? '' : 'ก') : icon('x', 14)}</button>`)
    .join('')}</div>`;
}

// quiet: แถบเครื่องมือขึ้นเฉพาะตอนกำลังเขียน (หน้าที่เปิดมาอ่านเป็นส่วนใหญ่)
// tools: ชื่อปุ่มในแถบ  inner: ส่วนที่อยู่ใต้ชื่อเรื่อง  above: ส่วนที่อยู่เหนือชื่อเรื่อง  cls: คลาสของเนื้อหา
// setup(kit) คืน {
//   id()        id ในคลัง ('' = ยังไม่ได้สร้าง)
//   collect()   ค่าทั้งหมดบนหน้า (แปลงเป็น JSON ได้) ใช้เทียบว่ามีอะไรเปลี่ยนไหม
//   commit(v)   เขียนลงคลัง คืน false = ยังว่างอยู่ ไม่ต้องบันทึก
//   load()      วาดค่าจากคลังลงหน้า
//   stale()     ข้อมูลในคลังเปลี่ยนจากที่แสดงอยู่ไหม (แก้จากอีกเครื่อง หรือจากหน้าที่เปิดซ้อน)
//   click(a, el, e)  ปุ่ม data-a อื่นๆ  · tool(k) ปุ่มในแถบที่หน้านี้จัดการเอง (คืน true)
//   ready()     เปิดหน้าเสร็จแล้ว (วางเคอร์เซอร์)
//   afterTitle() กด Enter ที่ชื่อเรื่อง  · end() ตอนปิดหน้า
//   show()      ช่องเขียนหลักกำลังจะถูกใช้ ถ้าพับอยู่ให้กางก่อน
// }
export function openDocPage({ label, tools, titleHint, titleMax = 120, above = '', cls = '', quiet = false, inner, setup }) {
  let finish = () => {};
  openPage({
    label,
    body: `
      <header class="np-top">
        <button class="icon-btn" data-a="back" aria-label="กลับ">${icon('left', 22)}</button>
        <span class="np-status" data-status role="status"></span>
        <button class="icon-btn" data-a="undo" aria-label="ย้อนกลับ">${icon('undo')}</button>
        <button class="icon-btn" data-a="redo" aria-label="ทำซ้ำ">${icon('redo')}</button>
        <button class="icon-btn" data-a="more" aria-label="ตัวเลือก">${icon('more')}</button>
      </header>
      <div class="np-scroll" data-scroll>
        <div class="np-inner ${cls}">
          ${above}
          <textarea class="np-title" data-title rows="1" maxlength="${titleMax}" placeholder="${titleHint}" aria-label="${titleHint}" enterkeyhint="next"></textarea>
          ${inner}
        </div>
      </div>
      <div class="np-tools">
        <div class="np-panel" data-panel hidden></div>
        <div class="np-bar" data-bar>${tools.map((k) => `<button type="button" data-tool="${k}">${icon(TOOLS[k][1], 20)}<span>${TOOLS[k][0]}</span></button>`).join('')}</div>
      </div>`,
    onMount(page, back) {
      try {
        finish = build(page, back, setup, quiet);
      } catch (e) {
        // หน้าที่เปิดไม่สมบูรณ์จะไม่บันทึกสิ่งที่พิมพ์ ปิดไปเลยดีกว่าปล่อยให้พิมพ์ทิ้ง
        console.error(e);
        back();
        toast('เปิดหน้านี้ไม่สำเร็จ ข้อมูลยังอยู่ครบ ปิดแอปแล้วเปิดใหม่อีกครั้ง');
      }
    },
    onClose() {
      finish();
      store.redraw();
    },
  });
}

function build(page, back, setup, quiet) {
  const $ = (s) => page.querySelector(s);
  const title = $('[data-title]');
  const panel = $('[data-panel]');
  const editors = [];
  let main = null; // ช่องเขียนหลัก ใช้เมื่อกดปุ่มทั้งที่ยังไม่ได้แตะช่องไหน
  let doc = null; // ช่องเขียนที่ใช้ล่าสุด
  let edited = null; // ช่องเขียนที่แก้ล่าสุด
  let field = null; // กำลังอยู่ในช่องพิมพ์ธรรมดา (ชื่อ รหัส ฯลฯ)
  let open = ''; // แผงที่เปิดอยู่: '' | 'color' | 'emoji'
  let colorTab = 'c';
  let hooks;

  // ---------- บันทึก ----------

  let base = '';
  let timer = 0;
  let removed = false;
  const status = (t) => ($('[data-status]').textContent = t);
  const now = () => JSON.stringify(hooks.collect());

  function save() {
    clearTimeout(timer);
    timer = 0;
    if (removed) return;
    const v = hooks.collect();
    const json = JSON.stringify(v);
    if (json !== base) {
      if (hooks.commit(v, base ? JSON.parse(base) : {}) === false) return status('');
      base = json;
    } else if (!$('[data-status]').textContent) return;
    status(hooks.id() ? 'บันทึกแล้ว ✓' : '');
  }
  function touched() {
    status('กำลังบันทึก…');
    clearTimeout(timer);
    timer = setTimeout(save, 600);
  }

  // ---------- ช่องพิมพ์ ----------

  const grow = (el) => {
    if (el.tagName !== 'TEXTAREA' || !el.offsetParent) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  };
  const growAll = () => page.querySelectorAll('.np-inner textarea').forEach(grow);

  function editor(root, { primary = false, ...opts } = {}) {
    const { onChange = touched, ...more } = opts;
    const ed = mountEditor(root, {
      onChange() {
        edited = ed;
        onChange();
      },
      onSelect: () => (doc === ed || !doc) && drawTools(),
      onTool: (k) => (k === 'file' ? toast('ยังใส่รูปหรือไฟล์ในโน้ตไม่ได้') : k === 'go' ? hooks.tool?.('go') : open !== k && togglePanel(k)),
      onBox(block, paint) {
        root.blur();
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
      ...more,
    });
    editors.push(ed);
    if (primary || !main) main = ed;
    return ed;
  }

  // ---------- แถบเครื่องมือ ----------

  const target = () => doc || main;

  // กำลังเขียนอยู่ = แถบขึ้น เลิกเขียนแล้วซ่อน ให้เหลือที่อ่านเต็มจอ
  let resting = 0;
  function writing(on) {
    clearTimeout(resting);
    if (!quiet || page.classList.contains('reading') !== on) return;
    const box = $('.np-scroll');
    const top = box.getBoundingClientRect().top;
    page.classList.toggle('reading', !on);
    // จอกว้างแถบอยู่ด้านบน บรรทัดที่เพิ่งแตะต้องอยู่ที่เดิม
    box.scrollTop += box.getBoundingClientRect().top - top;
    if (on) setTimeout(() => page.isConnected && target().reveal(), 250);
  }
  // รอสักครู่ก่อนซ่อน ปุ่มที่กำลังกดจะได้ไม่เลื่อนหนีนิ้ว
  function rest() {
    clearTimeout(resting);
    resting = setTimeout(() => {
      const el = document.activeElement;
      if (page.isConnected && !open && !(page.contains(el) && (editors.some((x) => x.root === el) || el.matches(FIELD)))) writing(false);
    }, 250);
  }
  // ย้อนกลับ / ทำซ้ำ: ช่องที่อยู่ตอนนี้ก่อน ถ้าไม่มีอะไรให้ย้อน ใช้ช่องที่เพิ่งแก้
  const history = (k) => [target(), edited].find((ed) => ed?.state()[k]) || null;
  let shown = '';
  function drawTools() {
    if (!hooks) return;
    const ed = target();
    const s = ed.state();
    const on = { head: s.t === 'h1' || s.t === 'h2', bold: s.bold, go: !!s.to, [ed.steps ? '' : s.t]: true, [open]: true };
    const [undo, redo] = [!!history('undo'), !!history('redo')];
    const key = JSON.stringify([on, editors.indexOf(ed), !!field, s.list, undo, redo, s.selected, s.plainNext, s.c, s.h, s.box]);
    if (key === shown) return;
    shown = key;
    for (const b of page.querySelectorAll('[data-tool]')) {
      const k = b.dataset.tool;
      const lit = !!on[k] && (!field || k === open);
      b.classList.toggle('on', lit);
      b.setAttribute('aria-pressed', lit);
      // ใช้ไม่ได้ก็แค่จาง ไม่ซ่อน ปุ่มอื่นจะได้ไม่ขยับที่
      b.disabled =
        k === 'emoji' || (k === open && open)
          ? false
          : field
            ? ['go', 'bold', 'color', 'in', 'out'].includes(k)
            : ed.steps
              ? !IN_STEPS.includes(k)
              : k === 'go' || ((k === 'in' || k === 'out') && !s.list);
    }
    $('[data-a="undo"]').disabled = !undo;
    $('[data-a="redo"]').disabled = !redo;
    const hint = panel.querySelector('[data-ink-hint]');
    if (!hint) return;
    if (ed.steps && colorTab === 'box') return drawColors();
    const boxTab = panel.querySelector('[value=box]');
    if (boxTab) boxTab.closest('label').hidden = ed.steps;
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
      if (touchOnly) (field || target().root).blur();
      panel.innerHTML = '';
      mountEmoji(panel, putEmoji);
    } else panel.innerHTML = '';
    if (!open) rest();
    drawTools();
    target().reveal();
  }
  function putEmoji(e) {
    if (!field?.isConnected) return target().cmd('emoji', e, !touchOnly);
    if (field.maxLength > 0 && field.value.length + e.length > field.maxLength) return toast('ช่องนี้ยาวเต็มแล้ว');
    field.setRangeText(e, field.selectionEnd, field.selectionEnd, 'end');
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }
  function drawColors() {
    if (target().steps && colorTab === 'box') colorTab = 'c';
    panel.innerHTML = `<div class="seg seg-sm">${Object.entries(COLOR_TABS).map(([k, l]) => `<label><input type="radio" name="ink" value="${k}" ${k === colorTab ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div>
      ${swatches(colorTab, null)}<p class="hint" data-ink-hint></p>`;
    shown = '';
    drawTools();
  }

  // ---------- เปิดหน้า ----------

  const kit = {
    page,
    $,
    back,
    title,
    editor,
    status,
    save,
    touched,
    togglePanel,
    grow,
    get dirty() {
      return !!timer;
    },
    // ลบรายการนี้แล้ว ไม่ต้องบันทึกอะไรอีก
    drop() {
      removed = true;
      clearTimeout(timer);
      timer = 0;
    },
    setTitle(v) {
      title.value = v;
    },
    // ค่าที่แสดงอยู่ตอนนี้ตรงกับในคลังแล้ว
    rebase() {
      base = now();
      growAll();
      shown = '';
      drawTools();
    },
    // กลับมาอยู่ช่องนี้หลังปิดหน้าต่างเลือก
    use(ed) {
      doc = ed;
      field = null;
      drawTools();
    },
    current: () => (field ? null : doc),
    // เปิดหน้าอื่นซ้อน: ของที่พิมพ์ค้างต้องลงคลังก่อน
    leave(go) {
      save();
      document.activeElement?.blur();
      go();
    },
  };
  page.classList.toggle('reading', quiet);
  hooks = setup(kit);
  hooks.load();
  kit.rebase();

  // ข้อมูลใหม่จากอีกเครื่อง จากหน้าที่เปิดซ้อน หรือจากหน้าต่างอื่น: ถ้าไม่ได้พิมพ์ค้างอยู่ให้แสดงของใหม่ ถ้าพิมพ์อยู่ใช้ของเครื่องนี้
  let waiting = false;
  function renew() {
    if (timer || removed || !page.isConnected || !hooks.stale() || now() !== base) return;
    // มีหน้าต่างเลือกเปิดค้างอยู่ รอให้ปิดก่อน
    if (!topLayer()?.page) return (waiting = true);
    hooks.load({ keep: true });
    kit.rebase();
  }
  const afterLayer = () => {
    if (!waiting) return;
    waiting = false;
    setTimeout(renew);
  };
  addEventListener('layerclose', afterLayer);
  const unsubscribe = store.subscribe((opts) => !opts.silent && renew());

  const flush = () => document.visibilityState === 'hidden' && timer && save();
  const leave = () => timer && save();
  document.addEventListener('visibilitychange', flush);
  addEventListener('pagehide', leave);
  // ความกว้างเปลี่ยน (หมุนจอ ย่อหน้าต่าง) ข้อความตัดบรรทัดใหม่ ช่องต้องสูงตาม
  let width = 0;
  const wide = new ResizeObserver(([r]) => r.contentRect.width !== width && ((width = r.contentRect.width), growAll()));
  wide.observe($('.np-inner'));

  // ---------- การกด ----------

  title.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    const last = title.selectionStart === title.value.length;
    if (e.key === 'Enter' || (e.key === 'ArrowDown' && last)) {
      e.preventDefault();
      (hooks.afterTitle || (() => main.focus('start')))();
    }
  });
  page.addEventListener('input', (e) => {
    const el = e.target;
    if (!el.matches?.(FIELD) || el.closest('.np-tools')) return;
    if (el === title && el.value.includes('\n')) el.value = el.value.replace(/\s*\n\s*/g, ' ');
    grow(el);
    if (!el.dataset.quiet) touched();
  });
  page.addEventListener('focusin', (e) => {
    const ed = editors.find((x) => x.root === e.target);
    if (ed) {
      doc = ed;
      field = null;
    } else if (e.target.matches(FIELD) && !e.target.closest('.np-tools')) field = e.target;
    else return;
    writing(true);
    if (touchOnly && open === 'emoji') togglePanel('emoji');
    drawTools();
  });
  page.addEventListener('focusout', rest);
  page.addEventListener('fit', () => target().reveal());

  // กดปุ่มแล้วเคอร์เซอร์และคีย์บอร์ดต้องไม่หาย
  $('.np-tools').addEventListener('mousedown', (e) => e.target.closest('button, label') && e.preventDefault());
  $('.np-top').addEventListener('mousedown', (e) => e.target.closest('[data-a="undo"], [data-a="redo"]') && e.preventDefault());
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
    if (sw) target().cmd(colorTab, sw.dataset.color);
  });

  page.addEventListener('click', (e) => {
    const tool = e.target.closest('[data-tool]')?.dataset.tool;
    if (tool) {
      if (tool === 'color' || tool === 'emoji') return togglePanel(tool);
      if (hooks.tool?.(tool)) return;
      // อยู่ในช่องพิมพ์ธรรมดาแล้วกดรูปแบบ: ไปเริ่มที่ช่องเขียนหลัก
      const ed = field ? main : target();
      if (ed === main) hooks.show?.();
      return ed.cmd(tool);
    }
    const el = e.target.closest('[data-a]');
    if (!el) {
      // แตะที่ว่างใต้เนื้อหา = พิมพ์ต่อ
      if (!e.target.matches('.np-scroll, .np-inner, .np-starter')) return;
      hooks.show?.();
      main.focusEnd();
      return;
    }
    const a = el.dataset.a;
    if (a === 'undo' || a === 'redo') return history(a)?.cmd(a);
    if (a === 'back') return back();
    if (!('keep' in el.dataset)) document.activeElement?.blur();
    hooks.click(a, el, e);
  });

  // ต้องทำทันทีตอนแตะ ไม่งั้น iPhone ไม่ยอมเปิดคีย์บอร์ดให้
  hooks.ready?.();

  return () => {
    clearTimeout(resting);
    unsubscribe();
    removeEventListener('layerclose', afterLayer);
    save();
    document.removeEventListener('visibilitychange', flush);
    removeEventListener('pagehide', leave);
    wide.disconnect();
    if (!removed) hooks.end?.();
  };
}
