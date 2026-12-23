import * as store from './store.js';
import * as L from './logic.js';
import * as sync from './sync.js';
import { icon } from './ui.js';
import * as dashboard from './views/dashboard.js';
import * as habits from './views/habits.js';
import * as plan from './views/plan.js';
import * as money from './views/money.js';
import * as settings from './views/settings.js';
import * as learn from './views/learn.js';
import * as work from './views/work.js';
import * as life from './views/life.js';
import * as summary from './views/summary.js';
import * as more from './views/more.js';
import { mountTimerBar } from './views/focus.js';
import { onTimer } from './timer.js';
import { onPrivacy, initPrivacy } from './privacy.js';
import './emoji.js';

const ROUTES = {
  home: { view: dashboard, label: 'หน้าหลัก', icon: 'home' },
  habits: { view: habits, label: 'กิจวัตร', icon: 'habits' },
  plan: { view: plan, label: 'แพลน', icon: 'plan' },
  money: { view: money, label: 'การเงิน', icon: 'money' },
  // side: อยู่ในเมนูซ้ายบนคอม ส่วนบนมือถือเข้าผ่าน "เพิ่มเติม"
  learn: { view: learn, label: 'เรียนรู้', icon: 'book', side: true },
  work: { view: work, label: 'งาน', icon: 'work', side: true },
  life: { view: life, label: 'ชีวิต', icon: 'life', side: true },
  summary: { view: summary, label: 'สรุป', icon: 'chart', side: true },
  settings: { view: settings, label: 'ตั้งค่า', icon: 'settings', side: true },
  more: { view: more, label: 'เพิ่มเติม', icon: 'grid', mobile: true },
};

const main = document.getElementById('main');
const nav = document.getElementById('nav');

const route = () => {
  const r = location.hash.replace(/^#\/?/, '');
  return ROUTES[r] ? r : 'home';
};

function renderNav() {
  const cur = route();
  nav.innerHTML = `
    <div class="brand"><img src="icons/icon-192.png" alt=""> Note Me <span class="sync-dot ${sync.status.state}" title="สถานะซิงค์"></span></div>
    ${Object.entries(ROUTES)
      .map(
        ([k, r]) =>
          `<a href="#/${k === 'home' ? '' : k}" class="${k === cur ? 'sel' : ''} ${r.side ? 'side' : ''} ${r.mobile ? 'mobile' : ''} ${k === 'more' && ROUTES[cur].side ? 'within' : ''}" ${k === cur ? 'aria-current="page"' : ''}>${icon(r.icon, 22)}<span>${r.label}</span></a>`
      )
      .join('')}`;
}

let lastRoute = null;
function render() {
  const cur = route();
  main.dataset.route = cur;
  ROUTES[cur].view.render(main);
  renderNav();
  if (cur !== lastRoute) {
    scrollTo(0, 0);
    lastRoute = cur;
  }
}

async function start() {
  // รีเฟรชระหว่างเปิดหน้าเต็มจอค้างไว้ หน้านั้นปิดไปแล้ว
  if (history.state?.page) history.replaceState(null, '');
  await store.load();
  const redirect = sync.handleRedirect();
  L.generateRecurring();

  store.subscribe((opts) => {
    if (opts.silent) return;
    // ข้อมูลจากการซิงค์มาระหว่างกำลังพิมพ์: รอให้พิมพ์เสร็จก่อนค่อยวาดใหม่ ข้อความจะได้ไม่หาย
    const active = document.activeElement;
    if (opts.fromSync && main.contains(active) && active.matches('input, textarea')) {
      active.addEventListener('blur', () => setTimeout(render, 400), { once: true });
      return;
    }
    render();
  });
  sync.onStatus(() => {
    // หน้าตั้งค่าและหน้าหลักแสดงสถานะซิงค์ ที่เหลืออัปเดตแค่จุดสถานะ
    if (['settings', 'home'].includes(route())) render();
    else renderNav();
  });
  addEventListener('hashchange', render);

  // เปิดแอปค้างไว้จนฟ้ามืดหรือสว่าง (setSky อยู่ใน index.html)
  setInterval(setSky, 60000);
  document.addEventListener('visibilitychange', setSky);

  // เปิดแอปข้ามวัน: วาดใหม่ให้ "วันนี้" ถูกต้อง และสร้างรายการประจำที่ถึงกำหนด
  let day = new Date().toDateString();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || new Date().toDateString() === day) return;
    day = new Date().toDateString();
    L.generateRecurring();
    render();
  });

  // ปุ่มเริ่มเรียนในหน้าเหล่านี้เปลี่ยนตามตัวจับเวลา
  onTimer(() => ['learn', 'home'].includes(route()) && render());
  mountTimerBar();
  initPrivacy();
  onPrivacy(render);

  render();
  sync.init(redirect);
  // ขอให้เบราว์เซอร์ไม่ลบข้อมูลของแอปเองตอนพื้นที่ใกล้เต็ม
  navigator.storage?.persist?.().catch(() => {});

  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW', e));
  }
}

start().catch((e) => {
  console.error(e);
  main.innerHTML = `<div class="card pad"><b>เปิดแอปไม่สำเร็จ</b><p class="small muted">${String(e.message || e)}</p></div>`;
});
