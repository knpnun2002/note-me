// ใส่ OAuth Client ID จาก Google Cloud Console (ดูวิธีใน README.md)
// ถ้าเว้นว่างไว้ แอปยังใช้งานได้ แต่จะเก็บข้อมูลเฉพาะในเครื่องนี้
export const GOOGLE_CLIENT_ID = '63977249554-g2168g4stfd8ek6onb7dr89bfqil9js2.apps.googleusercontent.com';

// ชื่อโฟลเดอร์และไฟล์ใน Google Drive
export const DRIVE_FOLDER = 'Note Me';
export const DRIVE_DATA_FILE = 'noteme-data.json';
// โฟลเดอร์ย่อยใน Note Me (legacy = ชื่อเดิม จะถูกเปลี่ยนชื่อให้โดยไฟล์ข้างในอยู่ครบ)
export const DRIVE_SECTIONS = {
  data: { name: 'ข้อมูลหลัก' },
  backups: { name: 'สำรองข้อมูล', legacy: 'backups' },
  slips: { name: 'สลิป', legacy: 'slips' },
  loans: { name: 'หลักฐานเงินยืม', legacy: 'loans' },
  products: { name: 'รูปสินค้า' },
  old: { name: 'ของเก่า' },
};

export const APP_VERSION = '1.1.0';
