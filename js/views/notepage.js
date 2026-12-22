// หน้าจดความรู้แบบเต็มจอ: แตะแล้วพิมพ์ได้เลย บันทึกเองตลอด ไม่มีปุ่มบันทึก (โครงของหน้าอยู่ใน docpage.js)

import * as store from '../store.js';
import * as K from '../learn.js';
import * as B from '../blocks.js';
import { pickEmoji } from '../emoji.js';
import { esc, today, fmtDate, relDay } from '../utils.js';
import { icon, openSheet, confirmBox, toast } from '../ui.js';
import { openDocPage, touchOnly } from './docpage.js';
import { openPaste } from './learn.js';

export function reviewText(n) {
  if (!n.due) return 'ทบทวนครบแล้ว';
  return n.due <= today() ? 'ถึงเวลาทบทวน' : `ทบทวน ${relDay(n.due)}`;
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    toast('คัดลอกแล้ว');
  } catch {
    toast('คัดลอกไม่ได้ ลองเลือกข้อความแล้วคัดลอกเอง');
  }
}

// id ว่าง = โน้ตใหม่ (ยังไม่สร้างในคลังจนกว่าจะพิมพ์อะไรลงไป)
export function openNotePage(id = '', { subjectId = '' } = {}) {
  let rec = id ? store.get('knowledge', id) : { title: '', body: '', cards: [], subjectId, icon: '' };
  if (!rec) return;
  const fresh = !id;
  let subject = rec.subjectId || '';
  let emoji = rec.icon || '';
  const quiet = { silent: true };

  openDocPage({
    label: fresh ? 'จดความรู้' : 'ความรู้',
    tools: ['head', 'bold', 'color', 'emoji', 'ul', 'todo', 'call', 'q', 'ol', 'hr', 'out', 'in'],
    titleHint: 'หัวข้อ',
    above: '<div data-icon></div>',
    inner: `
      <div class="np-meta" data-meta></div>
      <div class="doc" data-doc aria-label="เนื้อหา"></div>
      <div data-starter></div>`,
    setup(kit) {
      const { $, title, save, touched, back } = kit;
      const editor = kit.editor($('[data-doc]'), {
        onChange() {
          touched();
          drawStarter();
        },
        onTop() {
          title.focus();
          title.setSelectionRange(title.value.length, title.value.length);
        },
      });

      const collect = () => ({ title: title.value.trim(), ...editor.get(), subjectId: subject, icon: emoji });
      const isBlank = (v) => !v.title && !v.body && !v.cards.length;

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
      title.addEventListener('input', drawStarter);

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
              if (m === 'copy') copyText([rec.title, B.toPlainText(B.fromNote(rec))].filter(Boolean).join('\n\n'));
              else if (m === 'again') {
                rec = store.patch('knowledge', rec.id, { step: 0, due: today() }, quiet) || rec;
                drawMeta();
              } else if (await confirmBox(`ลบ "${K.titleOf(rec)}"?`, { ok: 'ลบ', danger: true })) {
                kit.drop();
                store.remove('knowledge', rec.id, quiet);
                back();
                toast('ลบแล้ว');
              }
            };
          },
        });
      }

      return {
        id: () => rec.id || '',
        collect,
        commit(v) {
          if (!rec.id) {
            if (isBlank(v)) return false;
            rec = K.addNote({ ...v, source: 'self' }, quiet);
            drawMeta();
            return true;
          }
          // ถูกลบจากอีกเครื่องระหว่างที่พิมพ์อยู่: ของที่พิมพ์ต้องไม่หาย เขียนกลับไปใหม่
          const cur = store.get('knowledge', rec.id) || rec;
          const moved = fresh && cur.subjectId !== subject ? { checked: !K.subjectOf(subject).needsCheck } : {};
          rec = store.put('knowledge', { ...cur, ...v, ...moved }, quiet);
          return true;
        },
        stale() {
          const n = rec.id && store.get('knowledge', rec.id);
          return !!n && n.updatedAt !== rec.updatedAt;
        },
        load(opts) {
          rec = (rec.id && store.get('knowledge', rec.id)) || rec;
          subject = rec.subjectId || '';
          emoji = rec.icon || '';
          title.value = rec.title || '';
          editor.set(rec, opts);
          drawIcon();
          drawMeta();
          drawStarter();
        },
        ready: () => fresh && title.focus(),
        // โน้ตใหม่ที่ลบข้อความทิ้งหมด ไม่ต้องเหลือโน้ตเปล่าไว้
        end() {
          if (fresh && rec.id && isBlank(collect())) store.remove('knowledge', rec.id, quiet);
        },
        click(a) {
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
            rec = store.patch('knowledge', rec.id, { checked: true, checkedAt: today() }, quiet) || rec;
            drawMeta();
          } else if (a === 'paste') back(() => openPaste({ subjectId: subject }));
          else if (a === 'more') moreMenu();
        },
      };
    },
  });
}
