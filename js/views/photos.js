// รูปสินค้าและรูปชุด: วาดช่องไว้ก่อน แล้วค่อยเติมรูปจากคลังในเครื่อง (หรือ Google Drive)

import * as store from '../store.js';
import * as W from '../work.js';
import { uid } from '../utils.js';
import { toast } from '../ui.js';
import { resize, saveImage, imageUrl } from '../slips.js';

const urls = new Map();
function photoUrl(p) {
  if (!p?.imageId) return Promise.resolve(null);
  if (!urls.has(p.imageId)) {
    const job = imageUrl(p.imageId, p.imageFileId).catch(() => null);
    urls.set(p.imageId, job);
    // ยังโหลดไม่ได้ (ออฟไลน์ หรืออีกเครื่องยังไม่อัปโหลด) ให้ลองใหม่ครั้งหน้า
    job.then((u) => !u && urls.delete(p.imageId));
  }
  return urls.get(p.imageId);
}

export const photo = (p, cls = 'emoji-tile', col = 'products', ph = '📦') => `<span class="${cls} p-photo" ${p?.imageId ? `data-photo="${p.id}" data-col="${col}"` : ''}>${ph}</span>`;

// รูปชุด: รูปของชุดเอง ไม่มีก็ใช้รูปของสินค้าตัวแรกในชุดที่มีรูป
export function setPhoto(s, cls = 'emoji-tile') {
  if (s.imageId) return photo(s, cls, 'productSets', '🗂️');
  const m = W.members(s.id).find((p) => p.imageId);
  return m ? photo(m, cls) : `<span class="${cls} p-photo">🗂️</span>`;
}

export async function fillPhotos(root) {
  for (const el of root.querySelectorAll('[data-photo]')) {
    photoUrl(store.get(el.dataset.col || 'products', el.dataset.photo)).then((url) => {
      if (url) el.innerHTML = `<img src="${url}" alt="">`;
    });
  }
}

// ย่อรูปแล้วเก็บในเครื่อง คืน id ของรูป หรือ '' ถ้าไม่สำเร็จ
export async function keepPhoto(file) {
  let blob;
  try {
    blob = await resize(file, 1000);
  } catch (err) {
    console.error(err);
    toast('เปิดรูปนี้ไม่ได้ ลองรูปอื่น');
    return '';
  }
  return storePhoto(blob);
}

export async function storePhoto(blob) {
  const id = uid();
  try {
    await saveImage(id, blob);
    return id;
  } catch (err) {
    console.error(err);
    toast('เก็บรูปไม่สำเร็จ พื้นที่ในเครื่องอาจเต็ม');
    return '';
  }
}
