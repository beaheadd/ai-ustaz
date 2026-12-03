#!/usr/bin/env node
/**
 * Доводка веб-экспорта (запускается из `npm run export:web` после `expo export`).
 *
 * Делает три вещи:
 * 1) вставляет в dist/index.html Content-Security-Policy (meta), которая
 * запрещает браузеру ЛЮБЫЕ внешние запросы — скрипты, стили, шрифты, картинки, звук,
 * fetch/XHR/WebSocket только с того же сайта. Это страховка правила «без аналитики,
 * трекеров и внешних запросов»: даже если зависимость попробует сходить в сеть, браузер не даст.
 * В шаблон public/index.html политика не вшита, чтобы не мешать дев-серверу (HMR, eval).
 * connect-src 'self' пропускает только свой адрес — в том числе /api/speech/… своего домена (проверка голосом).
 * 2) ставит метку сборки <meta name="aiustaz-speech-check" content="on|off"> — была ли сборка с флагом
 *    проверки голосом (EXPO_PUBLIC_SPEECH_CHECK=1 в том же окружении, что и `expo export`). check-dist не
 *    пропустит сборку «on» для batr.kz (проверка голосом — только на своём домене, QML).
 * 3) ставит метку <meta name="aiustaz-media-preview" content="on|off"> — была ли сборка с флагом предпросмотра
 *    видео и аудио партнёров без разрешения авторов (EXPO_PUBLIC_MEDIA_PREVIEW=1, только для владельца).
 *    check-dist не пропустит «on» без MUGALIM_TARGET=preview (на batr.kz — никогда).
 * 4) ставит <link rel="preload" as="font" type="font/woff2" crossorigin> на оба начертания Inter (имена с хэшем —
 *    из dist/assets): шрифт интерфейса начинает грузиться вместе с JS, а не после его выполнения (CSP font-src 'self').
 * 5) PWA и экран «Домой» (владелец 19.11.2026: «TWA приложение для загрузки из сайта и объяснение в APPLE»):
 *    из значков dist/pwa/*.<md5>.png (рисует tools/icons/make-icons.mjs в app/public/pwa, Expo копирует) собирает
 *    манифест dist/pwa/manifest.<md5>.json (scripts/pwa.mjs) и ставит в <head>: <link rel="manifest">,
 *    <link rel="apple-touch-icon" sizes="180x180">, apple-mobile-web-app-capable / -title / -status-bar-style,
 *    mobile-web-app-capable, два <meta name="theme-color"> (светлая и тёмная — фон экрана) вместо одного от Expo.
 *    Помечены data-aiustaz-pwa — повторный запуск заменяет их. Манифест — того же сайта (CSP default-src 'self').
 * 6) Уведомления о времени намаза (владелец 20.11.2026): в dist/push-sw.js (service worker из app/public, только push и
 *    notificationclick, без кэша) подставляет адреса значков: __ЗНАЧОК__ → /pwa/icon-192.<md5>.png,
 *    __ЗНАЧОК_МОНО__ → /pwa/icon-mono-512.<md5>.png. CSP worker-src 'self' — только этот worker своего сайта
 *    (регистрирует его app/src/notify/push.ts и только на aiustaz.pro).
 * 7) Без сети (владелец 27.11.2026: «пусть все суры и другая информация сохраняются… пользоваться офлайн»): пишет список
 *    файлов сборки dist/offline/files.<sha256[:20]>.json — { версия, оболочка: [JS, шрифты, значки], группы: { коран,
 *    зикры, махраджи, хадисы, намаз: { файлы, байт } } } (адреса от корня /) — и подставляет его адрес в push-sw.js
 *    (__ОФЛАЙН__). Worker кэширует оболочку при установке, группы — по просьбе страницы (src/offline/offline.ts).
 * 8) Метка коммита сборки <meta name="aiustaz-commit" content="<sha>"> (владелец 28.11.2026: «как на batr.kz выводи кнопку
 *    „Обновить“»): MUGALIM_COMMIT или git rev-parse HEAD дерева mugalim. Приложение (src/update/update.ts) сравнивает её с
 *    /version.json, который пишет tools/release-batr.sh из того же чистого коммита, и показывает «Обновить».
 *    Нет git и переменной — метки нет, полоса не показывается (дев-сервер и сборки без git).
 * media-src 'self' blob: https://cdn.islamic.network — видео и аудио партнёров только со своего сервера (относительные
 * пути media/…; видеоуроки алфавита — /aiustaz-media/alifba/…, 01.12.2026, постер — img-src 'self'); чтение Корана — аудио AlQuran Cloud (владелец 27.11.2026, условия: учебное использование, стриминг)
 * и своя запись; YouTube не встраивается (frame-src — только 'self' для админки #/admin и окно кнопки Google), а
 * открывается ссылкой во внешнем приложении.
 *
 * 9) Android-приложение из Google Play (TWA, владелец 29.11.2026: «сначала Google Play»): dist/twa/assetlinks.json —
 *    Digital Asset Links для pro.aiustaz.app из поля fingerprints файла twa/twa-manifest.json (scripts/pwa.mjs
 *    построитьAssetLinks; неверный отпечаток — сборка падает). nginx aiustaz.pro отдаёт его как /.well-known/assetlinks.json.
 *
 * 6а) Экран «Азан» (владелец 02.12.2026): content/sounds/adhan.mp3 → dist/media/adhan.<sha256[:20]>.mp3 (имя — ФАЙЛ_АЗАНА
 *    в src/adhan/adhan.ts; другое — сборка падает).
 * 11) короткие ссылки для описаний на YouTube (владелец 02.12.2026): a/<серия>/<язык>.html → задания урока на языке
 *    ролика (scripts/short-links.mjs; check-dist п. 13г).
 * 10) sitemap.xml (владелец 29.11.2026: Search Console) — с 02.12.2026 индекс карт, пишет п. 12; robots.txt — как в app/public.
 * 12) SEO-страницы (владелец 02.12.2026): /<язык>/ — хабы, время намаза по городам, 114 сур; карта сайта; canonical, Open
 *    Graph, JSON-LD и ссылки на хабы в index.html (scripts/seo-pages.mjs; проверка — scripts/check-seo.mjs, check-dist п. 20).
 *
 * Контракт: node scripts/after-export.mjs [папка-сборки=dist]; повторный запуск ничего не меняет.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { записатьКороткиеСсылки } from './short-links.mjs';
import { записатьSEO } from './seo-pages.mjs';
import { ИМЯ_МАНИФЕСТА, ПАПКА_PWA, ПАПКА_TWA, ФАЙЛ_ASSETLINKS, ЦВЕТ_ТЕМЫ_СВЕТЛАЯ, ЦВЕТ_ТЕМЫ_ТЁМНАЯ, найтиЗначки, построитьAssetLinks, построитьМанифест } from './pwa.mjs';

const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const папка = path.resolve(корень, process.argv[2] ?? 'dist');
const файл = path.join(папка, 'index.html');

// «Войти через Google» (владелец 28.11.2026: «Google авторизация»): Google Identity Services — ровно те адреса, что
// требует GIS, и только они: скрипт …/gsi/client, его окно и запросы …/gsi/, стиль кнопки …/gsi/style. Скрипт грузится
// ТОЛЬКО по нажатию «Войти через Google» (src/account/google.ts) и только на aiustaz.pro (на batr.kz входа нет; сборка
// одна, поэтому адреса в политике есть и там, но код их не трогает). check-dist (п. 8) пропускает google только так.
export const GIS = 'https://accounts.google.com/gsi/';
// «Войти через Apple» (владелец 03.12.2026: «Через Apple, через Google, через почту»): Sign in with Apple JS — скрипт
// …/appleauth/static/jsapi/appleid/1/ с appleid.cdn-apple.com (грузится ТОЛЬКО по нажатию, src/account/apple.ts), окно и
// его сообщения — https://appleid.apple.com/ (frame-src и connect-src — на случай скрытого фрейма и запросов скрипта).
// Больше Apple нигде. check-dist (п. 8) пропускает apple только так.
export const APPLE_JS = 'https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/';
export const APPLE_ID = 'https://appleid.apple.com/';
export const ПОЛИТИКА = [
  "default-src 'self'",
  `script-src 'self' ${GIS}client ${APPLE_JS}`,
  `style-src 'self' 'unsafe-inline' ${GIS}style`, // react-native-web вставляет стили через <style>
  "img-src 'self' data: blob:", // значок — встроенный SVG (data:)
  "font-src 'self' data:",
  // Своя запись (object URL); видео и аудио партнёров — только свои файлы media/…, видеоуроки алфавита — свой
  // /aiustaz-media/ (01.12.2026, вертикальные 9:16; чужих видеохостов нет); чтение Корана — ТОЛЬКО CDN AlQuran
  // Cloud (владелец 27.11.2026; их условия: стриминг для учебного использования; src/audio/sources.ts РАЗРЕШЁННЫЕ_CDN).
  "media-src 'self' blob: https://cdn.islamic.network",
  `connect-src 'self' ${GIS} ${APPLE_ID}`,
  "worker-src 'self'", // только /push-sw.js (уведомления о времени намаза, 20.11.2026; регистрируется лишь на aiustaz.pro)
  // 'self' — только админка /admin/ во фрейме экрана #/admin (владелец 30.11.2026: «админку сделай в этом же сайте…»);
  // окно кнопки Google и Apple; YouTube и прочее не встраиваются.
  `frame-src 'self' ${GIS} ${APPLE_ID}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

// Встроенный скрипт каркаса главной (public/index.html #aiustaz-karkas-skript; быстрая первая загрузка, владелец
// 29.11.2026) — единственный встроенный скрипт: разрешён в script-src ТОЛЬКО своим sha256 (не 'unsafe-inline'); любая
// правка скрипта меняет хэш, и пересборка ставит новый. check-dist (п. 3) сверяет хэш с текстом скрипта.
export const ID_СКРИПТА_КАРКАСА = 'aiustaz-karkas-skript';
export function хэшСкриптаКаркаса(htmlСтраницы) {
  const найдено = [...htmlСтраницы.matchAll(new RegExp(`<script id="${ID_СКРИПТА_КАРКАСА}">([\\s\\S]*?)</script>`, 'g'))];
  if (найдено.length !== 1) throw new Error(`в index.html должен быть ровно один <script id="${ID_СКРИПТА_КАРКАСА}">, найдено: ${найдено.length}`);
  return `'sha256-${crypto.createHash('sha256').update(найдено[0][1], 'utf8').digest('base64')}'`;
}
/** Политика страницы: ПОЛИТИКА + хэш встроенного скрипта каркаса в script-src. */
export function политикаСтраницы(htmlСтраницы) {
  const хэш = хэшСкриптаКаркаса(htmlСтраницы);
  return ПОЛИТИКА.replace(/(^|; )script-src ([^;]*)/, `$1script-src $2 ${хэш}`);
}

const html = fs.readFileSync(файл, 'utf8');
{
  const мета = `<meta http-equiv="Content-Security-Policy" content="${политикаСтраницы(html)}" />`;
  if (html.includes('http-equiv="Content-Security-Policy"')) {
    fs.writeFileSync(файл, html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, мета));
    console.log('CSP обновлена в', path.relative(корень, файл));
  } else {
    if (!/<meta charset="utf-8"\s*\/?>/i.test(html)) throw new Error('В index.html нет <meta charset="utf-8"> — шаблон public/index.html изменён?');
    const новый = html.replace(/(<meta charset="utf-8"\s*\/?>)/i, `$1\n    ${мета}`);
    fs.writeFileSync(файл, новый);
    console.log('CSP добавлена в', path.relative(корень, файл));
  }
}

export const МЕТКА_ПРОВЕРКИ = 'aiustaz-speech-check';
const проверка = process.env.EXPO_PUBLIC_SPEECH_CHECK === '1' ? 'on' : 'off';
{
  const текущий = fs.readFileSync(файл, 'utf8');
  const мета = `<meta name="${МЕТКА_ПРОВЕРКИ}" content="${проверка}" />`;
  const образец = new RegExp(`<meta name="${МЕТКА_ПРОВЕРКИ}"[^>]*>`);
  const новый = образец.test(текущий) ? текущий.replace(образец, мета) : текущий.replace(/(<meta http-equiv="Content-Security-Policy"[^>]*>)/i, `$1\n    ${мета}`);
  if (!новый.includes(мета)) throw new Error('не удалось поставить метку проверки голосом в index.html');
  fs.writeFileSync(файл, новый);
  console.log(`Проверка голосом в сборке: ${проверка === 'on' ? 'ВКЛЮЧЕНА (только для своего домена, не batr.kz)' : 'выключена'}`);
}

export const МЕТКА_ПРЕДПРОСМОТРА = 'aiustaz-media-preview';
const предпросмотр = process.env.EXPO_PUBLIC_MEDIA_PREVIEW === '1' ? 'on' : 'off';
{
  const текущий = fs.readFileSync(файл, 'utf8');
  const мета = `<meta name="${МЕТКА_ПРЕДПРОСМОТРА}" content="${предпросмотр}" />`;
  const образец = new RegExp(`<meta name="${МЕТКА_ПРЕДПРОСМОТРА}"[^>]*>`);
  const новый = образец.test(текущий) ? текущий.replace(образец, мета) : текущий.replace(/(<meta name="aiustaz-speech-check"[^>]*>)/i, `$1\n    ${мета}`);
  if (!новый.includes(мета)) throw new Error('не удалось поставить метку предпросмотра медиа в index.html');
  fs.writeFileSync(файл, новый);
  console.log(`Предпросмотр видео и аудио партнёров: ${предпросмотр === 'on' ? 'ВКЛЮЧЁН (только для владельца, не batr.kz)' : 'выключен'}`);
}

export const МЕТКА_ПРЕДЗАГРУЗКИ = 'aiustaz-preload';
{
  const текущий = fs.readFileSync(файл, 'utf8');
  const ресурсы = path.join(папка, 'assets');
  const шрифты = fs.existsSync(ресурсы) ? fs.readdirSync(ресурсы).filter((и) => /^inter-(400|600)\.[0-9a-f]+\.woff2$/.test(и)).sort() : [];
  if (шрифты.length !== 2) throw new Error(`ожидались 2 файла Inter woff2 в dist/assets, найдено: ${шрифты.join(', ') || 'ни одного'}`);
  // @font-face того же семейства, что регистрирует expo-font (theme/fonts.web.ts), — сразу в странице: каркас главной
  // (public/index.html) и снимок прошлого раза рисуются Inter до загрузки JS, без смены шрифта при монтировании React.
  const лицо = (и) => `@font-face{font-family:AiUstazInter;src:url(/assets/${и}) format('woff2');font-weight:${/inter-600/.test(и) ? 600 : 400};font-style:normal;font-display:swap}`;
  const ссылки = [
    ...шрифты.map((и) => `<link rel="preload" as="font" type="font/woff2" crossorigin href="/assets/${и}" data-${МЕТКА_ПРЕДЗАГРУЗКИ} />`),
    `<style data-${МЕТКА_ПРЕДЗАГРУЗКИ}>${шрифты.map(лицо).join('')}</style>`,
  ].join('\n    ');
  const без = текущий
    .replace(new RegExp(`\\s*<link rel="preload"[^>]*data-${МЕТКА_ПРЕДЗАГРУЗКИ}[^>]*>`, 'g'), '')
    .replace(new RegExp(`\\s*<style data-${МЕТКА_ПРЕДЗАГРУЗКИ}>[^<]*</style>`, 'g'), '');
  const новый = без.replace(/(<meta name="aiustaz-media-preview"[^>]*>)/i, `$1\n    ${ссылки}`);
  if (!шрифты.every((и) => новый.includes(и))) throw new Error('не удалось поставить preload шрифтов в index.html');
  fs.writeFileSync(файл, новый);
  console.log('Предзагрузка шрифтов интерфейса:', шрифты.join(', '));
}

export const МЕТКА_PWA = 'aiustaz-pwa';
{
  const папкаPwa = path.join(папка, ПАПКА_PWA);
  if (!fs.existsSync(папкаPwa)) throw new Error(`нет ${ПАПКА_PWA}/ в сборке — значки лежат в app/public/pwa (node tools/icons/make-icons.mjs)`);
  for (const и of fs.readdirSync(папкаPwa)) if (ИМЯ_МАНИФЕСТА.test(и)) fs.unlinkSync(path.join(папкаPwa, и));
  const значки = найтиЗначки(fs.readdirSync(папкаPwa));
  const json = JSON.stringify(построитьМанифест(значки), null, 2) + '\n';
  const имяМанифеста = `manifest.${crypto.createHash('md5').update(json).digest('hex')}.json`;
  fs.writeFileSync(path.join(папкаPwa, имяМанифеста), json);
  const д = `data-${МЕТКА_PWA}`;
  const теги = [
    `<link rel="manifest" href="/${ПАПКА_PWA}/${имяМанифеста}" ${д} />`,
    `<link rel="apple-touch-icon" sizes="180x180" href="/${ПАПКА_PWA}/${значки['apple-touch-icon-180']}" ${д} />`,
    `<meta name="apple-mobile-web-app-capable" content="yes" ${д} />`,
    `<meta name="mobile-web-app-capable" content="yes" ${д} />`,
    `<meta name="apple-mobile-web-app-title" content="AI Ustaz" ${д} />`,
    `<meta name="apple-mobile-web-app-status-bar-style" content="default" ${д} />`,
    `<meta name="theme-color" media="(prefers-color-scheme: light)" content="${ЦВЕТ_ТЕМЫ_СВЕТЛАЯ}" ${д} />`,
    `<meta name="theme-color" media="(prefers-color-scheme: dark)" content="${ЦВЕТ_ТЕМЫ_ТЁМНАЯ}" ${д} />`,
  ];
  const текущий = fs.readFileSync(файл, 'utf8');
  const без = текущий
    .replace(new RegExp(`\\s*<(?:link|meta)[^>]*${д}[^>]*>`, 'g'), '')
    .replace(/\s*<meta name="theme-color"[^>]*>/g, ''); // одиночный theme-color от Expo (app.json) — заменяем парой
  const после = /(<meta name="aiustaz-media-preview"[^>]*>)/i;
  if (!после.test(без)) throw new Error('не нашёл место для тегов PWA в index.html');
  const новый = без.replace(после, `$1\n    ${теги.join('\n    ')}`);
  fs.writeFileSync(файл, новый);
  console.log('PWA:', `${ПАПКА_PWA}/${имяМанифеста};`, 'значки:', Object.values(значки).join(', '));
}

export const ФАЙЛ_SW = 'push-sw.js';
{
  const путь = path.join(папка, ФАЙЛ_SW);
  if (!fs.existsSync(путь)) throw new Error(`нет ${ФАЙЛ_SW} в сборке — он лежит в app/public/${ФАЙЛ_SW}`);
  const значки = найтиЗначки(fs.readdirSync(path.join(папка, ПАПКА_PWA)));
  const текст = fs.readFileSync(путь, 'utf8');
  const новый = текст
    .replace(/'(__ЗНАЧОК__|\/pwa\/icon-192\.[0-9a-f]{32}\.png)'/, `'/${ПАПКА_PWA}/${значки['icon-192']}'`)
    .replace(/'(__ЗНАЧОК_МОНО__|\/pwa\/icon-mono-512\.[0-9a-f]{32}\.png)'/, `'/${ПАПКА_PWA}/${значки['icon-mono-512']}'`);
  if (новый.includes('__ЗНАЧОК')) throw new Error(`не удалось подставить значки в ${ФАЙЛ_SW}`);
  fs.writeFileSync(путь, новый);
  console.log(`Service worker уведомлений: ${ФАЙЛ_SW} — значки ${значки['icon-192']}, ${значки['icon-mono-512']}`);
}

// 6а. Экран «Азан» (владелец 02.12.2026: «…сразу на экране показывает, что говорит муэззин»): веб-копия записи
// content/sounds/adhan.mp3 → media/adhan.<sha256[:20]>.mp3 (в JS её нет). Имя — то же, что ФАЙЛ_АЗАНА в src/adhan/adhan.ts
// (чанк экрана уже собран с ним): заменили запись, а имя не поправили — сборка падает с подсказкой.
const ИСТОЧНИК_АЗАНА = path.join(корень, '..', 'content', 'sounds', 'adhan.mp3');
function имяАзана(байты) {
  return `media/adhan.${crypto.createHash('sha256').update(байты).digest('hex').slice(0, 20)}.mp3`;
}
{
  const байты = fs.readFileSync(ИСТОЧНИК_АЗАНА);
  const имя = имяАзана(байты);
  const вКоде = fs.readFileSync(path.join(корень, 'src', 'adhan', 'adhan.ts'), 'utf8').match(/ФАЙЛ_АЗАНА = '\/([^']+)'/)?.[1];
  if (вКоде !== имя) throw new Error(`src/adhan/adhan.ts ФАЙЛ_АЗАНА = '/${вКоде}', а у content/sounds/adhan.mp3 — '/${имя}': поправьте имя и соберите заново`);
  fs.mkdirSync(path.join(папка, 'media'), { recursive: true });
  for (const ф of fs.readdirSync(path.join(папка, 'media'))) if (/^adhan\.[0-9a-f]{20}\.mp3$/.test(ф) && 'media/' + ф !== имя) fs.rmSync(path.join(папка, 'media', ф));
  fs.writeFileSync(path.join(папка, имя), байты);
  console.log(`Азан: ${имя} — ${(байты.length / 1048576).toFixed(2)} МБ (экран #/adhan)`);
}

// 7. Список файлов для работы без сети (владелец 27.11.2026).
export const ПАПКА_ОФЛАЙН = 'offline';
// quran-words/ (пословные тайминги, 28.11.2026) — с Кораном: подсветка слова работает и без сети.
// Хадисы tr, id, ur (владелец 28.11.2026) — свои группы: «Скачать хадисы» качает основу (индекс, ar, ru, en, uz) и
// только перевод языка интерфейса, а не все шесть (≈ 7 МБ вместо 14). «!» в начале — исключить из группы.
const ХАДИСЫ_ЯЗЫКА = (я) => [`hadith/${я}/`, `hadith/titles-${я}.`];
export const ГРУППЫ_ОФЛАЙН = {
  // fonts/ — шрифт «Мединский мусхаф» (KFGQPC Hafs, владелец 28.11.2026): грузится лениво с первым текстом Корана,
  // поэтому не в оболочке, а в группе «коран» — без сети Коран рисуется тем же шрифтом.
  коран: ['quran/', 'quran-words/', 'fonts/'],
  // 99 имён Аллаха (владелец 29.11.2026, names/ ≈ 32 КБ) — с зикрами: докачиваются сами, без сети тоже открываются.
  // Умра (владелец 29.11.2026, umra/ ≈ 46 КБ) — тоже с зикрами: гид и дуа открываются без сети у Каабы.
  зикры: ['dhikr/', 'names/', 'umra/'],
  махраджи: ['makharij/', 'makharij-index/'],
  хадисы: ['hadith/', ...['tr', 'id', 'ur'].flatMap((я) => ХАДИСЫ_ЯЗЫКА(я).map((н) => '!' + н))],
  'хадисы-tr': ХАДИСЫ_ЯЗЫКА('tr'),
  'хадисы-id': ХАДИСЫ_ЯЗЫКА('id'),
  'хадисы-ur': ХАДИСЫ_ЯЗЫКА('ur'),
  намаз: ['prayer/'],
  учимсяНамазу: ['namaz/'],
};
export const ОБОЛОЧКА_ОФЛАЙН = ['_expo/', 'assets/', 'pwa/'];
// Перевод смыслов и тафсир (владелец 28.11.2026; tools/quran_trans/build_translations.py → quran-trans/<ключ>/):
// группа на издание по виду и языку из его индекса — перевод-<язык> (докачивается сам, только язык интерфейса:
// src/offline/offline.ts докачатьПереводЯзыка) и тафсир-<язык> (не докачивается сам: объём большой; файл суры кладёт в
// кэш кнопка «Скачать суру»). Группа нужна и для того, чтобы worker не удалил такие файлы при смене версии.
{
  const папкаПереводов = path.join(папка, 'quran-trans');
  if (fs.existsSync(папкаПереводов)) {
    for (const ключ of fs.readdirSync(папкаПереводов).sort()) {
      const и = fs.readdirSync(path.join(папкаПереводов, ключ)).find((ф) => /^index\.[0-9a-f]{20}\.json$/.test(ф));
      if (!и) throw new Error(`quran-trans/${ключ}: нет индекса`);
      const индекс = JSON.parse(fs.readFileSync(path.join(папкаПереводов, ключ, и), 'utf8'));
      const имя = `${индекс.вид}-${индекс.язык}`;
      if (!/^(перевод|тафсир)-[a-z]{2}$/.test(имя) || ГРУППЫ_ОФЛАЙН[имя]) throw new Error(`quran-trans/${ключ}: группа «${имя}» неверна или повторяется`);
      ГРУППЫ_ОФЛАЙН[имя] = [`quran-trans/${ключ}/`];
    }
  }
}
{
  const все = [];
  (function обойти(п) {
    for (const и of fs.readdirSync(п, { withFileTypes: true })) {
      const полный = path.join(п, и.name);
      if (и.isDirectory()) обойти(полный);
      else все.push({ отн: path.relative(папка, полный).split(path.sep).join('/'), байт: fs.statSync(полный).size });
    }
  })(папка);
  const адрес = (отн) => '/' + отн;
  const оболочка = все.filter((ф) => ОБОЛОЧКА_ОФЛАЙН.some((н) => ф.отн.startsWith(н))).map((ф) => адрес(ф.отн)).sort();
  const группы = {};
  for (const [имя, начала] of Object.entries(ГРУППЫ_ОФЛАЙН)) {
    const включить = начала.filter((н) => !н.startsWith('!'));
    const исключить = начала.filter((н) => н.startsWith('!')).map((н) => н.slice(1));
    const ф = все
      .filter((ф) => включить.some((н) => ф.отн.startsWith(н)) && !исключить.some((н) => ф.отн.startsWith(н)))
      .sort((а, б) => (а.отн < б.отн ? -1 : 1));
    группы[имя] = { файлы: ф.map((х) => адрес(х.отн)), байт: ф.reduce((с, х) => с + х.байт, 0) };
  }
  const тело = { оболочка, группы };
  const версия = crypto.createHash('sha256').update(JSON.stringify(тело)).digest('hex').slice(0, 20);
  const текст = JSON.stringify({ версия, ...тело });
  const имя = `files.${crypto.createHash('sha256').update(текст).digest('hex').slice(0, 20)}.json`;
  const папкаОфлайн = path.join(папка, ПАПКА_ОФЛАЙН);
  fs.rmSync(папкаОфлайн, { recursive: true, force: true });
  fs.mkdirSync(папкаОфлайн, { recursive: true });
  fs.writeFileSync(path.join(папкаОфлайн, имя), текст);
  const путьSW = path.join(папка, ФАЙЛ_SW);
  const sw = fs.readFileSync(путьSW, 'utf8');
  const новый = sw.replace(/'(__ОФЛАЙН__|\/offline\/files\.[0-9a-f]{20}\.json)'/, `'/${ПАПКА_ОФЛАЙН}/${имя}'`);
  if (новый.includes('__ОФЛАЙН__')) throw new Error(`не удалось подставить список офлайн в ${ФАЙЛ_SW}`);
  fs.writeFileSync(путьSW, новый);
  const мб = (б) => (б / 1048576).toFixed(1) + ' МБ';
  console.log(`Без сети: ${ПАПКА_ОФЛАЙН}/${имя} — оболочка ${оболочка.length} файлов, ` + Object.entries(группы).map(([и, г]) => `${и} ${г.файлы.length} (${мб(г.байт)})`).join(', '));
}

// 9. Digital Asset Links для TWA (Google Play, владелец 29.11.2026). Отпечатки — только в twa/twa-manifest.json.
{
  const twa = JSON.parse(fs.readFileSync(path.join(корень, '..', 'twa', 'twa-manifest.json'), 'utf8'));
  const ссылки = построитьAssetLinks(twa);
  const папкаTwa = path.join(папка, ПАПКА_TWA);
  fs.mkdirSync(папкаTwa, { recursive: true });
  fs.writeFileSync(path.join(папкаTwa, ФАЙЛ_ASSETLINKS), JSON.stringify(ссылки, null, 2) + '\n');
  const число = ссылки[0].target.sha256_cert_fingerprints.length;
  console.log(`TWA: ${ПАПКА_TWA}/${ФАЙЛ_ASSETLINKS} — ${ссылки[0].target.package_name}, отпечатков: ${число}` + (число ? '' : ' (пока нет — адресная строка в приложении видна)'));
}

// 10. Карта сайта для поисковиков (владелец 29.11.2026: Search Console) — с 02.12.2026 её пишет п. 12 (SEO-страницы):
// sitemap.xml — индекс карт, адреса статических страниц — из app/public/sitemap.xml (sitemap-main.xml).

// 11. Короткие ссылки для описаний на YouTube (владелец 02.12.2026: «ссылка на этот же урок… На том языке, на котором
// ты выкладываешь видео»): a/<серия>/<язык>.html → /?lang=…&utm_…#/alifba/train?n=… (scripts/short-links.mjs).
{
  const число = записатьКороткиеСсылки(папка);
  console.log(`Короткие ссылки (a/<серия>/<язык>.html): ${число} страниц — node scripts/short-links.mjs --list`);
}

// 12. SEO-страницы (владелец 02.12.2026: «Да, начинай SEO с намаза и сур»; «У каждой страницы должна быть своя ссылка!»):
// /<язык>/…: хабы языков, время намаза по городам, 114 сур; карта сайта (индекс + по разделу); в index.html — canonical,
// Open Graph, JSON-LD сайта и ссылки на хабы (scripts/seo-pages.mjs; проверка — scripts/check-seo.mjs из check-dist п. 20).
// Адреса — MUGALIM_SEO_URLS (по умолчанию чистые: nginx try_files $uri $uri.html $uri/index.html =404).
{
  const итог = await записатьSEO(папка);
  console.log(
    `SEO-страницы: ${итог.страниц} (${Object.entries(итог.поРазделам).map(([к, в]) => `${к} ${в}`).join(', ')}), ` +
      `${(итог.байт / 1048576).toFixed(1)} МБ, адресов в карте сайта ${итог.адресов}`,
  );
  for (const п of итог.предупреждения) console.warn(`ПРЕДУПРЕЖДЕНИЕ SEO: ${п}`);
}

// 8. Коммит сборки — для полосы «Вышло обновление» (владелец 28.11.2026).
export const МЕТКА_КОММИТА = 'aiustaz-commit';
{
  let коммит = (process.env.MUGALIM_COMMIT ?? '').trim().toLowerCase();
  if (!коммит) {
    try {
      коммит = execFileSync('git', ['-C', корень, 'rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim().toLowerCase();
    } catch {
      коммит = '';
    }
  }
  if (коммит && !/^[0-9a-f]{7,40}$/.test(коммит)) throw new Error(`MUGALIM_COMMIT — не коммит git: «${коммит}»`);
  const текущий = fs.readFileSync(файл, 'utf8');
  const образец = new RegExp(`\\s*<meta name="${МЕТКА_КОММИТА}"[^>]*>`, 'g');
  const без = текущий.replace(образец, '');
  const после = /(<meta name="aiustaz-media-preview"[^>]*>)/i;
  if (!после.test(без)) throw new Error('не нашёл место для метки коммита в index.html');
  const новый = коммит ? без.replace(после, `$1\n    <meta name="${МЕТКА_КОММИТА}" content="${коммит}" />`) : без;
  fs.writeFileSync(файл, новый);
  console.log(`Коммит сборки (полоса «Обновить»): ${коммит || 'нет — git недоступен, полоса выключена'}`);
}
