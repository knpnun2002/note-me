// แคชไฟล์ของแอปไว้ให้เปิดได้แม้ออฟไลน์
// เปิดจากแคชก่อนให้เร็ว แล้วโหลดเวอร์ชันใหม่เก็บไว้ใช้ครั้งถัดไป
// แก้ CACHE ทุกครั้งที่อัปเดตแอปขึ้นเว็บ

const CACHE = 'noteme-v28';
const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/style.css',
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
  'js/views/productpage.js',
  'js/views/life.js',
  'js/views/summary.js',
  'js/views/more.js',
  'icons/icon-192.png',
  'icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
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
      const key = e.request.mode === 'navigate' ? './' : e.request;
      const cached = await cache.match(key, { ignoreSearch: e.request.mode === 'navigate' });
      const fresh = fetch(e.request)
        .then((res) => {
          if (res.ok) cache.put(key, res.clone());
          return res;
        })
        .catch(() => cached);
      return cached || fresh;
    })
  );
});
