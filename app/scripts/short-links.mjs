#!/usr/bin/env node
/**
 * Короткие ссылки для описаний роликов на YouTube: https://aiustaz.pro/a/<серия>/<язык>.html → задания урока на языке
 * ролика.
 *
 * Владелец 02.12.2026: «в описании… обязательно должна быть ссылка на этот же урок… Должна быть общая ссылка… и именно
 * ссылка на этот урок… На том языке, на котором ты выкладываешь видео. Если это английский, то человек должен перейти
 * сразу на задание на английском языке… создай ссылки на каждый урок, на каждое задание с выбором языка, чтобы он сразу
 * попадал к нам». И: «мы с YouTube должны к нам отправлять».
 *
 * Почему «…/en.html», а не «…/en/»: nginx aiustaz.pro (batr-world deploy/aiustaz-app.nginx.conf, location /) отдаёт
 * только ФАЙЛЫ (try_files $uri =404) — каталог /a/1/en/ даёт 404 (проверено nginx с этим конфигом и на aiustaz.pro:
 * /pwa/ → 404). Без правки nginx работает только адрес файла; /a/1/en.html — самый короткий такой адрес.
 *
 * Страница (≈ 0,6 КБ): мгновенный переход location.replace() и <noscript> с meta refresh на
 *   /?lang=<язык>&utm_source=youtube&utm_medium=video&utm_campaign=alifba-s<NN>#/alifba/train?n=<буква>
 * — экран «Задания» буквы серии (маршрут тренажёрАлифбы, номер буквы в порядке «Муаллим сани», content/letters.json).
 * lang — язык интерфейса (src/i18n/linkLang.ts: включает и сохраняет, онбординг откладывает до главной), utm_* —
 * своя статистика «Кампании (UTM)» (src/stats/landing.ts). Без внешних адресов и чужих скриптов; CSP страницы:
 * default-src 'none', script-src — только sha256 своего встроенного скрипта; noindex.
 *
 * Серии — content/alifba/episodes.json (номер → буква); языки — все языки интерфейса (src/i18n/languages.ts ВСЕ_ЯЗЫКИ):
 * задания есть для любой буквы на любом языке, даже если ролика на этом языке нет.
 *
 * Контракт:
 *   серииАлифбы() → [{ номер, буква, тема, n }] (n — номер буквы в маршруте);
 *   короткиеСсылки() → [{ серия, язык, путь: 'a/1/en.html', адрес: 'https://aiustaz.pro/a/1/en.html', цель, html }];
 *   записатьКороткиеСсылки(папкаСборки) → число страниц (after-export.mjs; папку a/ пересоздаёт);
 *   ПАПКА_ССЫЛОК = 'a', ДОМЕН = 'https://aiustaz.pro'.
 * Запуск: node scripts/short-links.mjs --list — таблица «серия × язык → ссылка» (для описаний на YouTube; Markdown).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ПАПКА_ССЫЛОК = 'a';
export const ДОМЕН = 'https://aiustaz.pro';
/** Как src/i18n/languages.ts ВСЕ_ЯЗЫКИ (check-dist сверяет). */
export const ЯЗЫКИ_ССЫЛОК = ['ru', 'kk', 'uz', 'en', 'ar', 'tr', 'id', 'ur', 'bn', 'ky', 'tt', 'az', 'zh'];
const ЯЗЫК_HTML = { ru: 'ru', kk: 'kk', uz: 'uz-Latn', en: 'en', ar: 'ar', tr: 'tr', id: 'id', ur: 'ur', bn: 'bn', ky: 'ky', tt: 'tt', az: 'az-Latn', zh: 'zh-Hans' };

export function серииАлифбы() {
  const серии = JSON.parse(fs.readFileSync(path.join(корень, '..', 'content', 'alifba', 'episodes.json'), 'utf8')).серии;
  const буквы = JSON.parse(fs.readFileSync(path.join(корень, '..', 'content', 'letters.json'), 'utf8'));
  return серии.map((с) => {
    const б = буквы.find((б) => б.id === с.буква && б.вид === 'буква');
    if (!б || !(б.порядок >= 1 && б.порядок <= 28)) throw new Error(`content/alifba/episodes.json: серия ${с.номер} — буквы ${с.буква} нет в letters.json`);
    return { номер: с.номер, буква: с.буква, тема: с.тема ?? '', n: б.порядок };
  });
}

const экранировать = (с) => с.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

function страница(язык, цель) {
  const скрипт = `location.replace(${JSON.stringify(цель)})`;
  const хэш = crypto.createHash('sha256').update(скрипт, 'utf8').digest('base64');
  const ц = экранировать(цель);
  return (
    `<!doctype html><html lang="${ЯЗЫК_HTML[язык]}"><head><meta charset="utf-8">` +
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${хэш}'">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">` +
    `<title>AI Ustaz</title><script>${скрипт}</script>` +
    `<noscript><meta http-equiv="refresh" content="0;url=${ц}"></noscript></head>` +
    `<body><a href="${ц}">AI Ustaz</a></body></html>\n`
  );
}

export function короткиеСсылки() {
  const итог = [];
  for (const с of серииАлифбы()) {
    const кампания = 'alifba-s' + String(с.номер).padStart(2, '0');
    for (const язык of ЯЗЫКИ_ССЫЛОК) {
      const цель = `/?lang=${язык}&utm_source=youtube&utm_medium=video&utm_campaign=${кампания}#/alifba/train?n=${с.n}`;
      const путь = `${ПАПКА_ССЫЛОК}/${с.номер}/${язык}.html`;
      итог.push({ серия: с, язык, путь, адрес: `${ДОМЕН}/${путь}`, цель, html: страница(язык, цель) });
    }
  }
  return итог;
}

export function записатьКороткиеСсылки(папкаСборки) {
  const папка = path.join(папкаСборки, ПАПКА_ССЫЛОК);
  fs.rmSync(папка, { recursive: true, force: true });
  const ссылки = короткиеСсылки();
  for (const с of ссылки) {
    const файл = path.join(папкаСборки, с.путь);
    fs.mkdirSync(path.dirname(файл), { recursive: true });
    fs.writeFileSync(файл, с.html);
  }
  return ссылки.length;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && process.argv.includes('--list')) {
  const ссылки = короткиеСсылки();
  console.log('| Серия | Буква | ' + ЯЗЫКИ_ССЫЛОК.join(' | ') + ' |');
  console.log('|---|---|' + ЯЗЫКИ_ССЫЛОК.map(() => '---').join('|') + '|');
  for (const с of серииАлифбы()) {
    const строка = ЯЗЫКИ_ССЫЛОК.map((я) => ссылки.find((л) => л.серия.номер === с.номер && л.язык === я).адрес);
    console.log(`| s${String(с.номер).padStart(2, '0')} | ${с.тема} | ${строка.join(' | ')} |`);
  }
  console.log('\nПо одной на строку:');
  for (const л of ссылки) console.log(`s${String(л.серия.номер).padStart(2, '0')} ${л.язык}  ${л.адрес}`);
}
