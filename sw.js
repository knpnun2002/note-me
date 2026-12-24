// แคชไฟล์ของแอปไว้ให้เปิดได้แม้ออฟไลน์
// ไฟล์ในแคชหนึ่งชุดต้องเป็นรุ่นเดียวกันทั้งหมด (ไฟล์เก่าปนใหม่ทำให้หน้าจดพังได้) จึงไม่อัปเดตทีละไฟล์
// รุ่นใหม่ = โหลดชุดใหม่ทั้งชุดแล้วค่อยสลับ ต้องแก้ CACHE ทุกครั้งที่อัปเดตแอปขึ้นเว็บ

const CACHE = 'noteme-v42b';
const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/style.css',
  'css/theme.css',
  'css/art/sky-day.svg',
  'css/art/sky-night.svg',
  'css/art/cat-day.svg',
  'css/art/cat-night.svg',
  'css/art/peek-day.svg',
  'css/art/peek-night.svg',
  'css/art/paw.svg',
  'js/app.js',
  'js/config.js',
  'js/utils.js',
  'js/privacy.js',
  'js/store.js',
  'js/logic.js',
  'js/sync.js',
  'js/ui.js',
  'js/habit-templates.js',
  'js/tasks.js',
  'js/quickadd.js',
  'js/finance.js',
  'js/promptpay.js',
  'js/slips.js',
  'js/reminders.js',
  'js/learn.js',
  'js/blocks.js',
  'js/editor.js',
  'js/emoji.js',
  'js/timer.js',
  'js/work.js',
  'js/study.js',
  'js/programsum.js',
  'js/life.js',
  'js/views/dashboard.js',
  'js/views/habits.js',
  'js/views/plan.js',
  'js/views/plancal.js',
  'js/views/money.js',
  'js/views/common.js',
  'js/views/categories.js',
  'js/views/billitems.js',
  'js/views/catdetail.js',
  'js/views/goals.js',
  'js/views/multientry.js',
  'js/views/alloc.js',
  'js/views/moneycal.js',
  'js/views/advance.js',
  'js/views/settings.js',
  'js/views/learn.js',
  'js/views/docpage.js',
  'js/views/notepage.js',
  'js/views/pickers.js',
  'js/views/photos.js',
  'js/views/focus.js',
  'js/views/work.js',
  'js/views/workprograms.js',
  'js/views/programpage.js',
  'js/views/programpaste.js',
  'js/views/programstudy.js',
  'js/views/productpage.js',
  'js/views/life.js',
  'js/views/summary.js',
  'js/views/more.js',
  'icons/icon-192.png',
  'icons/apple-touch-icon.png',
];

// เอาจากเว็บตรงๆ ไม่เอาไฟล์เก่าที่เบราว์เซอร์หรือ GitHub Pages จำไว้ (จำได้ถึง 10 นาที)
async function download(cache, path) {
  const res = await fetch(`${path}?v=${CACHE}`, { cache: 'reload' });
  if (!res.ok) throw new Error(`${path} ${res.status}`);
  await cache.put(path, new Response(await res.blob(), { headers: { 'Content-Type': res.headers.get('Content-Type') || '' } }));
}

self.addEventListener('install', (e) => {
  // โหลดไม่ครบทุกไฟล์ = ไม่สลับ ใช้รุ่นเดิมต่อไปก่อน
  e.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => Promise.all(SHELL.map((path) => download(cache, path))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// ไลบรารีอ่านสลิปและ QR โหลดจาก CDN ครั้งแรก แล้วเก็บไว้ใช้ออฟไลน์
// (ไฟล์ภาษาของตัวอ่านสลิป Tesseract เก็บใน IndexedDB ของมันเองอยู่แล้ว)
const CACHEABLE_HOSTS = [self.location.host, 'fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.jsdelivr.net'];

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || !CACHEABLE_HOSTS.includes(url.host)) return;
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const page = e.request.mode === 'navigate';
      const cached = await cache.match(page ? './' : e.request, { ignoreSearch: page });
      if (cached) return cached;
      const res = await fetch(e.request);
      if (res.ok && !page) cache.put(e.request, res.clone());
      return res;
    })
  );
});
