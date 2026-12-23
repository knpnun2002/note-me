// หน้า "เพิ่มเติม" บนมือถือ: รวมหน้าที่ไม่ได้อยู่ในเมนูล่าง (บนคอมเมนูซ้ายมีครบแล้ว)

import * as K from '../learn.js';
import { openFocus } from './focus.js';

export function render(root) {
  const due = K.dueNotes().length;
  const pic = (emoji, color) => `<span class="emoji-tile" style="--c:${color}">${emoji}</span>`;
  const item = (href, emoji, color, title, sub, badge = '') =>
    `<a class="card more-item" href="${href}">${pic(emoji, color)}<b>${title}</b><small>${sub}</small>${badge ? `<span class="badge">${badge}</span>` : ''}</a>`;
  root.innerHTML = `
    <header class="page-head"><h1>เพิ่มเติม</h1></header>
    <div class="more-grid">
      ${item('#/learn', '📚', '#5fae90', 'เรียนรู้', 'คลังความรู้และทบทวน', due ? `ทบทวน ${due}` : '')}
      ${item('#/work', '💼', '#c98a4b', 'งาน', 'สินค้า โปรแกรม งานประจำ')}
      ${item('#/life', '🌻', '#f2c230', 'ชีวิต', '6 ด้านและเป้าหมาย')}
      ${item('#/summary', '📊', '#4b9fd0', 'สรุป', 'รายสัปดาห์และรายเดือน')}
      <button class="card more-item" data-focus>${pic('⏰', '#9a8ad6')}<b>โฟกัส</b><small>จับเวลาทำงาน</small></button>
      ${item('#/settings', '🧰', '#e2655a', 'ตั้งค่า', 'ซิงค์และสำรองข้อมูล')}
    </div>`;
  root.onclick = (e) => e.target.closest('[data-focus]') && openFocus();
}
