// ซ่อนยอดเงินบนจอ ตั้งแยกแต่ละเครื่อง ไม่ซิงค์ (มือถือซ่อน แต่คอมที่บ้านเปิดไว้ได้)
// เป็นการบังสายตา ไม่ใช่การเข้ารหัสข้อมูล

const HIDE = 'noteme.hideMoney';
const AUTO = 'noteme.autoHideMoney';
const listeners = new Set();
const read = (k) => {
  try {
    return localStorage.getItem(k) === '1';
  } catch {
    return false;
  }
};

export const isAuto = () => read(AUTO);
let hide = read(HIDE) || isAuto();
export const isHidden = () => hide;

export function setHidden(v) {
  if (hide === v) return;
  hide = v;
  localStorage.setItem(HIDE, v ? '1' : '0');
  for (const fn of listeners) fn();
}
export const setAuto = (v) => localStorage.setItem(AUTO, v ? '1' : '0');
export const onPrivacy = (fn) => listeners.add(fn);

// หน้าต่างที่เปิดค้างไว้วาดใหม่ไม่ได้ (จะเสียข้อความที่พิมพ์) จึงเบลอไว้ก่อน แตะเพื่อดูต่อ
function veilSheets() {
  for (const el of document.querySelectorAll('.sheet-wrap .sheet-body')) if (el.textContent.includes('฿') || el.querySelector('[inputmode=decimal]')) el.classList.add('veiled');
}

export function initPrivacy() {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden' || !isAuto()) return;
    veilSheets();
    setHidden(true);
  });
  document.addEventListener(
    'click',
    (e) => {
      const veiled = e.target.closest?.('.veiled');
      if (veiled) {
        e.preventDefault();
        e.stopPropagation();
        veiled.classList.remove('veiled');
      } else if (e.target.closest?.('[data-eye]')) {
        e.preventDefault();
        e.stopPropagation();
        setHidden(!hide);
      }
    },
    true
  );
}
