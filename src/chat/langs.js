// Languages a player can pick. Codes match the server's list (worker/chat-api.js LANGS).
export const LANGS = [
  ['en', 'English'], ['de', 'Deutsch'], ['fr', 'Français'], ['es', 'Español'], ['it', 'Italiano'],
  ['pt', 'Português'], ['nl', 'Nederlands'], ['pl', 'Polski'], ['ro', 'Română'], ['sq', 'Shqip'],
  ['el', 'Ελληνικά'], ['tr', 'Türkçe'], ['ru', 'Русский'], ['uk', 'Українська'], ['sr', 'Srpski'],
  ['hr', 'Hrvatski'], ['ar', 'العربية'], ['fa', 'فارسی'], ['hi', 'हिन्दी'], ['id', 'Bahasa Indonesia'],
  ['vi', 'Tiếng Việt'], ['th', 'ไทย'], ['zh', '中文'], ['ja', '日本語'], ['ko', '한국어']
];
const NAMES = Object.fromEntries(LANGS);
export const langName = code => NAMES[code] || code;

export function guessLang() {
  for (const l of navigator.languages || [navigator.language || 'en']) {
    const code = String(l).slice(0, 2).toLowerCase();
    if (NAMES[code]) return code;
  }
  return 'en';
}

export const langOptions = selected =>
  LANGS.map(([c, n]) => `<option value="${c}"${c === selected ? ' selected' : ''}>${n}</option>`).join('');
