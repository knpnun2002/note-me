// ตัวเลือกอิโมจิ แยกเป็นหมวด ใช้กับไอคอนโน้ต กล่องสี แทรกในข้อความ และช่องไอคอนในฟอร์มอื่น

import { esc } from './utils.js';
import { openSheet } from './ui.js';

const CATS = [
  ['⭐', 'ใช้บ่อย', '💡 📌 ⭐ ✅ ❗ ❓ 🔥 🎯 📚 📝 📖 🧠 ✏️ 🗓️ ⏰ 🔔 📈 📊 💰 💼 💻 📱 🏠 ❤️ 🌟 ✨ 🎉 👍 🙏 💪 🚀 🌱 ☕ 🍀 🌈 🔑 🔍 ⚠️ 🚫 📎'],
  ['😀', 'หน้าและความรู้สึก', '😀 😃 😄 😁 😆 😅 😂 🤣 🙂 🙃 😉 😊 😇 🥰 😍 🤩 😘 😗 😚 😙 🥲 😋 😛 😜 🤪 😝 🤑 🤗 🤭 🤫 🤔 🤐 🤨 😐 😑 😶 😏 😒 🙄 😬 😮‍💨 😌 😔 😪 🤤 😴 😷 🤒 🤕 🤢 🤮 🤧 🥵 🥶 🥴 😵 🤯 🤠 🥳 😎 🤓 🧐 😕 😟 🙁 😮 😯 😲 😳 🥺 😦 😧 😨 😰 😥 😢 😭 😱 😖 😣 😞 😓 😩 😫 🥱 😤 😡 😠 🤬 😈 👿 💀 💩 🤡 👻 👽 🤖 😺 😸 😹 😻 😼 😽 🙀 😿 😾 🙈 🙉 🙊'],
  ['👋', 'คนและมือ', '👋 🤚 ✋ 🖖 👌 🤌 🤏 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ 👍 👎 ✊ 👊 🤛 🤜 👏 🙌 👐 🤲 🤝 🙏 ✍️ 💅 🤳 💪 🧠 👀 👁️ 👂 👃 👄 🦷 👶 🧒 👦 👧 🧑 👨 👩 🧓 👴 👵 🙋 🙆 🙅 💁 🤷 🤦 🙇 💃 🕺 🚶 🏃 🧘 🧑‍💻 🧑‍🏫 🧑‍🎓 🧑‍💼 🧑‍🔧 🧑‍🔬 🧑‍🎨 🧑‍🍳 🧑‍⚕️ 🧑‍🌾 👮 🕵️ 👷 🤴 👸 🧙 🧚 🦸 👪 👫 👭 👬 🗣️ 👤 👥 👣'],
  ['📚', 'เรียนและทำงาน', '📚 📖 📕 📗 📘 📙 📓 📔 📒 📝 ✏️ ✒️ 🖋️ 🖊️ 🖍️ 📏 📐 ✂️ 📎 🖇️ 📌 📍 📋 📁 📂 🗂️ 🗃️ 🗄️ 🗒️ 🗓️ 📅 📆 📇 📈 📉 📊 💼 🎓 🏫 🏢 💻 🖥️ ⌨️ 🖱️ 🖨️ 💾 💿 📱 ☎️ 📞 📠 📧 📨 📩 📤 📥 📦 📫 📰 🗞️ 🔖 🏷️ 🔍 🔎 🔬 🔭 🧪 🧬 🧮 ⚙️ 🔧 🔨 🛠️ 🔩 🧰 🔗 🔒 🔓 🔑 🗝️ 🛡️ ⚖️ 📜 📃 📄 📑 🧾'],
  ['💰', 'เงินและช้อปปิ้ง', '💰 💵 💴 💶 💷 💸 💳 🪙 🏦 🏧 🧾 📈 📉 💹 💱 💲 🛒 🛍️ 🎁 🏷️ 💎 👛 👜 👝 🎒 👕 👖 👗 👚 👔 🧥 🧦 👟 👠 👞 🧢 👒 ⌚ 👓 🕶️ 💄 💍 🏪 🏬'],
  ['🍜', 'อาหารและเครื่องดื่ม', '🍜 🍚 🍛 🍲 🍝 🍱 🍣 🍤 🍙 🍘 🥟 🍢 🍡 🍔 🍟 🍕 🌭 🥪 🌮 🌯 🥗 🥘 🍳 🥚 🥞 🧇 🥓 🍗 🍖 🥩 🍞 🥐 🥖 🥨 🧀 🥦 🥬 🥒 🌶️ 🌽 🥕 🧄 🧅 🥔 🍠 🍄 🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🍈 🍒 🍑 🥭 🍍 🥥 🥝 🍅 🥑 🍆 🍿 🍩 🍪 🎂 🍰 🧁 🥧 🍫 🍬 🍭 🍮 🍯 🍦 🍧 🍨 ☕ 🍵 🧋 🥛 🍼 🧃 🥤 🍺 🍻 🥂 🍷 🍹 🍴 🥢 🥄'],
  ['🌿', 'สัตว์และธรรมชาติ', '🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐦 🐤 🦆 🦅 🦉 🦇 🐺 🐗 🐴 🦄 🐝 🐛 🦋 🐌 🐞 🐜 🐢 🐍 🦎 🐙 🦑 🦐 🦀 🐡 🐠 🐟 🐬 🐳 🐋 🦈 🐊 🐘 🦒 🦘 🐑 🐐 🦌 🐕 🐈 🐇 🦔 🐾 🌵 🎄 🌲 🌳 🌴 🌱 🌿 ☘️ 🍀 🎋 🍃 🍂 🍁 🌾 💐 🌷 🌹 🥀 🌺 🌸 🌼 🌻 🌞 🌝 🌛 🌙 🌎 🪐 💫 ⭐ 🌟 ✨ ⚡ 🔥 🌈 ☀️ 🌤️ ⛅ ☁️ 🌧️ ⛈️ ❄️ ⛄ 💨 💧 💦 🌊'],
  ['✈️', 'เดินทางและสถานที่', '✈️ 🛫 🛬 🚗 🚕 🚙 🚌 🚎 🏎️ 🚓 🚑 🚒 🚐 🚚 🚛 🚜 🛵 🏍️ 🛺 🚲 🛴 🚂 🚆 🚇 🚄 🚅 🚢 ⛵ 🚤 🛶 🚁 🚀 🛸 🏠 🏡 🏢 🏣 🏥 🏨 🏪 🏫 🏭 🏯 🏰 🗼 🗽 ⛪ 🕌 🛕 ⛩️ 🏖️ 🏝️ 🏔️ ⛰️ 🌋 🏕️ ⛺ 🌅 🌄 🌆 🌃 🎡 🎢 🎠 ⛲ 🗺️ 🧭 🧳 🎫 ⛽ 🚦 🚏 🛣️'],
  ['⚽', 'กิจกรรมและของใช้', '⚽ 🏀 🏈 ⚾ 🎾 🏐 🏉 🎱 🏓 🏸 🥊 🥋 ⛳ 🎣 🏊 🚴 🏋️ 🤸 🧗 🏆 🥇 🥈 🥉 🏅 🎖️ 🎮 🕹️ 🎲 ♟️ 🧩 🎯 🎳 🎨 🖌️ 🎭 🎬 🎤 🎧 🎵 🎶 🎹 🥁 🎷 🎺 🎸 🎻 📷 📸 📹 🎥 📺 📻 🔔 📢 📣 ⏰ ⏳ ⌛ ⏱️ 🔋 🔌 💡 🔦 🕯️ 🛋️ 🛏️ 🚿 🛁 🧹 🧺 🧼 🧽 🧴 💊 💉 🩹 🩺 🌡️ 🧸 🎈 🎀 🎊 🎉 🪄 🔮'],
  ['❤️', 'หัวใจและสัญลักษณ์', '❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💯 ✅ ☑️ ✔️ ❌ ❎ ⭕ 🚫 ⛔ ❗ ❕ ❓ ❔ ‼️ ⁉️ ⚠️ ➕ ➖ ➗ ✖️ ♾️ 🔴 🟠 🟡 🟢 🔵 🟣 ⚫ ⚪ 🟤 🟥 🟧 🟨 🟩 🟦 🟪 ⬛ ⬜ 🔶 🔷 🔸 🔹 🔺 🔻 ➡️ ⬅️ ⬆️ ⬇️ ↗️ ↘️ ↩️ ↪️ 🔄 🔁 🔀 ▶️ ⏸️ ⏹️ ⏩ 1️⃣ 2️⃣ 3️⃣ 4️⃣ 5️⃣ 6️⃣ 7️⃣ 8️⃣ 9️⃣ 🔟 0️⃣ #️⃣ 🆕 🆗 🆒 🆓 🔝 ♻️ 💤 💬 💭 🗯️ 🏁 🚩 🎌'],
].map(([tab, name, all]) => ({ tab, name, list: all.split(' ') }));

const RECENT = 'noteme.emoji';
const recent = () => {
  try {
    return JSON.parse(localStorage.getItem(RECENT)) || [];
  } catch {
    return [];
  }
};
const remember = (e) => localStorage.setItem(RECENT, JSON.stringify([e, ...recent().filter((x) => x !== e)].slice(0, 24)));

// วางตัวเลือกลงในกล่องที่ให้มา แตะอิโมจิแล้วเรียก onPick
export function mountEmoji(host, onPick) {
  let at = 0;
  host.classList.add('emo');
  host.innerHTML = `<div class="emo-tabs" role="tablist">${CATS.map((c, k) => `<button type="button" role="tab" data-cat="${k}" aria-label="${esc(c.name)}">${c.tab}</button>`).join('')}</div><div class="emo-body" data-emo></div>`;
  const body = host.querySelector('[data-emo]');
  const grid = (list) => `<div class="emo-grid">${list.map((e) => `<button type="button" data-emoji="${e}">${e}</button>`).join('')}</div>`;
  const draw = () => {
    const last = at ? [] : recent();
    body.innerHTML = `${last.length ? `<small>ล่าสุด</small>${grid(last)}` : ''}<small>${esc(CATS[at].name)}</small>${grid(CATS[at].list)}`;
    body.scrollTop = 0;
    host.querySelectorAll('[data-cat]').forEach((b, k) => {
      b.classList.toggle('sel', k === at);
      b.setAttribute('aria-selected', k === at);
    });
  };
  host.addEventListener('click', (ev) => {
    const cat = ev.target.closest('[data-cat]');
    const e = ev.target.closest('[data-emoji]')?.dataset.emoji;
    if (cat) {
      at = Number(cat.dataset.cat);
      draw();
    } else if (e) {
      remember(e);
      onPick(e);
    }
  });
  draw();
}

// หน้าต่างเลือกอิโมจิ top: ส่วนที่วางไว้เหนือรายการ, remove: ข้อความปุ่มเอาออก (ส่งค่าว่างกลับไป)
export function pickEmoji({ title = 'เลือกอิโมจิ', top = '', remove = '', onPick, onMount }) {
  openSheet({
    title,
    guard: false,
    body: `${top}<div data-host></div>
      <form class="emo-own" novalidate><input name="own" maxlength="8" placeholder="หรือพิมพ์อิโมจิเอง" aria-label="พิมพ์อิโมจิเอง" autocomplete="off" enterkeyhint="done"><button class="btn">ใช้</button></form>
      ${remove ? `<button type="button" class="btn emo-remove" data-remove>${esc(remove)}</button>` : ''}`,
    onMount(sheet, close) {
      const pick = (e) => {
        close();
        onPick(e);
      };
      mountEmoji(sheet.querySelector('[data-host]'), pick);
      sheet.querySelector('form').onsubmit = (ev) => {
        ev.preventDefault();
        const v = ev.target.elements.own.value.trim();
        if (v) pick(v);
      };
      sheet.querySelector('[data-remove]')?.addEventListener('click', () => pick(''));
      onMount?.(sheet, close);
    },
  });
}

// ช่องไอคอนในฟอร์มต่างๆ (class emoji-input) แตะแล้วเปิดตัวเลือกแทนการพิมพ์เอง
document.addEventListener('click', (ev) => {
  const input = ev.target.closest?.('.emoji-input');
  if (!input) return;
  input.blur();
  pickEmoji({
    onPick(e) {
      input.value = e;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    },
  });
});
