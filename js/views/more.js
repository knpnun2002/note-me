// หน้า "เพิ่มเติม" บนมือถือ: รวมหน้าที่ไม่ได้อยู่ในเมนูล่าง (บนคอมเมนูซ้ายมีครบแล้ว)

import * as K from '../learn.js';
import { icon } from '../ui.js';
import { openFocus } from './focus.js';

export function render(root) {
  const due = K.dueNotes().length;
  const item = (href, ic, title, sub, badge = '') =>
    `<a class="card more-item" href="${href}"><span class="sec-ic">${icon(ic, 18)}</span><b>${title}</b><small>${sub}</small>${badge ? `<span class="badge">${badge}</span>` : ''}</a>`;
  root.innerHTML = `
    <header class="page-head"><h1>เพิ่มเติม</h1></header>
    <div class="more-grid">
      ${item('#/learn', 'book', 'เรียนรู้', 'คลังความรู้และทบทวน', due ? `ทบทวน ${due}` : '')}
      ${item('#/work', 'work', 'งาน', 'สินค้า โปรแกรม งานประจำ')}
      ${item('#/life', 'life', 'ชีวิต', '6 ด้านและเป้าหมาย')}
      ${item('#/summary', 'chart', 'สรุป', 'รายสัปดาห์และรายเดือน')}
      <button class="card more-item" data-focus><span class="sec-ic">${icon('timer', 18)}</span><b>โฟกัส</b><small>จับเวลาทำงาน</small></button>
      ${item('#/settings', 'settings', 'ตั้งค่า', 'ซิงค์และสำรองข้อมูล')}
    </div>`;
  root.onclick = (e) => e.target.closest('[data-focus]') && openFocus();
}
