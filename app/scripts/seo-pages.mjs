#!/usr/bin/env node
/**
 * SEO-страницы aiustaz.pro — настоящие HTML-страницы со своим адресом для поисковиков, собранные при сборке сайта из
 * своих проверенных данных и своего кода (приложение — SPA с адресами #/…, их поисковики не индексируют).
 *
 * Владелец 02.12.2026: «Да, начинай SEO с намаза и сур»; «У каждой страницы должна быть своя ссылка! … продвигай все
 * страницы и всё, что у нас есть». Группа 1 — время намаза по городам (scripts/seo-prayer.mjs) и 114 сур Корана
 * (scripts/seo-quran.mjs); группа 2 — алфавит, таджвид и махраджи (scripts/seo-alphabet.mjs); группа 3 — зикры, дуа и 99
 * имён (seo-dhikr.mjs), хадисы (seo-hadith.mjs), «Учимся намазу», умра и хадж, закят, кибла, када и «О проекте»
 * (seo-guides.mjs); общие источники (Tanzil, манифесты, sha256) — seo-sources.mjs, строки экранов — seo-dict.mjs (новый
 * раздел = модуль + строка в РАЗДЕЛЫ seo-shell.mjs + карта в КАРТЫ).
 *
 * Здесь — общий каркас: адреса, оболочка страницы (шапка и подвал со ссылками на все разделы, хлебные крошки с
 * BreadcrumbList, полоса «Открыть в AI Ustaz — бесплатно, без рекламы», hreflang + x-default, canonical, Open Graph,
 * CSP), хабы языков /<язык>/, карта сайта (индекс + файл на раздел), блок ссылок для index.html.
 *
 * Адреса (вид — env MUGALIM_SEO_URLS):
 *   'чистые' (по умолчанию): /ru/namaz/almaty → файл ru/namaz/almaty.html; хабы — /ru/, /ru/namaz/ → ru/index.html,
 *     ru/namaz/index.html. Нужен nginx aiustaz.pro (batr-world deploy/aiustaz-app.nginx.conf, location /):
 *     try_files $uri $uri.html $uri/index.html =404;
 *   'html' (MUGALIM_SEO_URLS=html): /ru/namaz/almaty.html — работает и с прежним try_files $uri =404 (хабы — /ru/index.html).
 *
 * Правила (CLAUDE.md): без рекламы, трекеров, внешних скриптов и запросов — CSP страницы default-src 'none', скрипт —
 * только встроенный по sha256; шрифт Корана — свой файл сборки (font-src 'self'). Бренд — «AI Ustaz». Нейтрально
 * (владелец 28.11.2026): ведомство страны — только в «Как считаем». Тексты кроме ru — черновики (scripts/seo-texts.mjs).
 * Основной JS-бандл приложения не меняется: страницы — отдельные файлы, приложение о них не знает.
 *
 * Контракт:
 *   ЯЗЫКИ_SEO, ДОМЕН, ЯЗЫК_HTML, RTL;
 *   видАдресов() → 'чистые' | 'html';
 *   адрес(путь, вид) → '/ru/namaz/almaty' | '/ru/namaz/almaty.html' | '/ru/' | '/ru/index.html' (путь — логический, без
 *     ведущего '/'; каталог — с '/' на конце); файлСтраницы(путь) → 'ru/namaz/almaty.html' | 'ru/index.html';
 *   ссылкаПриложения(язык, маршрут, кампания) → '/?lang=ru&utm_source=seo&utm_medium=site&utm_campaign=…#/prayer';
 *   оболочка({...}) → HTML страницы; экр(с) — экранирование;
 *   построитьSEO({ папкаСборки, вид, сейчас }) → { страницы: [{ путь, язык, группа, раздел, html, lastmod }], карты };
 *   записатьSEO(папкаСборки, { вид, сейчас }) → { страниц, байт, поРазделам, поЯзыкам } — пишет страницы, карту сайта
 *     (sitemap.xml — индекс; sitemap-main.xml, -namaz, -quran, -alphabet, -tajweed, -dhikr, -hadith, -guides) и блок
 *     ссылок в index.html;
 *   ПАПКИ_SEO — папки языков в сборке (check-dist: без хэша в именах, свой бюджет).
 * Запуск отдельно: node scripts/seo-pages.mjs [папка-сборки=dist] (обычно — из after-export.mjs, п. 12).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ТЕКСТЫ } from './seo-texts.mjs';
import { ЯЗЫКИ_SEO, ДОМЕН, ЯЗЫК_HTML, ПАПКИ_SEO, КАРТЫ, КАРТИНКА_OG, МЕТКА_ССЫЛОК, разделыЯзыка, адрес, видАдресов, файлСтраницы, экр, оболочка, ссылкаПриложения, ldСайта, jsonВHtml } from './seo-shell.mjs';

const разэкр = (с) => с.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

export * from './seo-shell.mjs';

const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Хаб языка /<язык>/: разделы с их содержимым (списки строят модули разделов). */
function хабЯзыка(язык, вид, блоки) {
  const т = ТЕКСТЫ[язык];
  const путь = `${язык}/`;
  const тело =
    `<h1>AI Ustaz</h1><p>${экр(т.хабВступление)}</p>` +
    `<p class="np"><a class="btn" href="${экр(ссылкаПриложения(язык, '', 'hub'))}">${экр(т.открыть)}</a></p>` +
    блоки.map((б) => `<section><h2><a href="${адрес(б.хаб, вид)}">${экр(б.заголовок)}</a></h2>${б.html}</section>`).join('');
  return {
    путь,
    язык,
    группа: 'hub',
    раздел: 'main',
    html: оболочка({
      язык, путь, вид,
      титул: т.хабТитул,
      описание: т.хабОписание,
      крошки: [{ имя: 'AI Ustaz', путь }],
      тело,
      ld: ldСайта(язык, т.хабОписание),
      альтернативы: ЯЗЫКИ_SEO.map((я) => ({ язык: я, путь: `${я}/` })),
      приложение: ссылкаПриложения(язык, '', 'hub'),
    }),
  };
}

/** Все страницы и данные карт сайта. сейчас — момент сборки (мс). */
export async function построитьSEO({ папкаСборки, вид = видАдресов(), сейчас = Date.now() }) {
  const { страницыНамаза } = await import('./seo-prayer.mjs');
  const { страницыКорана } = await import('./seo-quran.mjs');
  const { страницыАлфавита } = await import('./seo-alphabet.mjs');
  const намаз = await страницыНамаза({ папкаСборки, вид, сейчас });
  const коран = await страницыКорана({ папкаСборки, вид });
  const алфавит = await страницыАлфавита({ вид });
  // Группа 3: зикры, дуа, 99 имён (seo-dhikr), хадисы (seo-hadith), намаз, умра, закят, кибла, када, «О проекте»
  // (seo-guides). Настройки содержимого (скрытые админом хадисы, «проверил устаз») и список аудио «Хисн» — с сервера,
  // с кэшем app/.seo-cache (seo-sources).
  const { страницыЗикров } = await import('./seo-dhikr.mjs');
  const { страницыХадисов } = await import('./seo-hadith.mjs');
  const { страницыРуководств } = await import('./seo-guides.mjs');
  const { настройкиСодержимого, индексХисн } = await import('./seo-sources.mjs');
  const сеть = [];
  const настройки = await настройкиСодержимого(сеть);
  const хисн = await индексХисн(сеть);
  const зикры = await страницыЗикров({ папкаСборки, вид, настройки, хисн });
  const хадисы = await страницыХадисов({ вид, настройки });
  const руководства = await страницыРуководств({ папкаСборки, вид, хисн, города: намаз.города });
  const страницы = [...намаз.страницы, ...коран.страницы, ...алфавит.страницы, ...зикры.страницы, ...хадисы.страницы, ...руководства.страницы];
  for (const я of ЯЗЫКИ_SEO) {
    // Порядок блоков — как разделы в РАЗДЕЛЫ (шапка, подвал и хаб — в одном порядке).
    const порядок = разделыЯзыка(я).map((р) => р.хаб(я));
    const место = (б) => (порядок.includes(б.хаб) ? порядок.indexOf(б.хаб) : порядок.length);
    const блоки = [намаз.блокХаба(я), коран.блокХаба(я), ...алфавит.блокХаба(я), ...зикры.блокХаба(я), хадисы.блокХаба(я), ...руководства.блокХаба(я)]
      .filter(Boolean)
      .map((б, i) => ({ б, i }))
      .sort((x, y) => место(x.б) - место(y.б) || x.i - y.i)
      .map((x) => x.б);
    страницы.push(хабЯзыка(я, вид, блоки));
  }
  const пути = new Set();
  for (const с of страницы) {
    if (пути.has(с.путь)) throw new Error(`seo: путь дважды: ${с.путь}`);
    пути.add(с.путь);
  }
  return { страницы, вид, предупреждения: [...(намаз.предупреждения ?? []), ...алфавит.предупреждения, ...сеть, ...зикры.предупреждения, ...хадисы.предупреждения, ...руководства.предупреждения] };
}

const деньАлматы = (мс) => new Date(мс + 5 * 3_600_000).toISOString().slice(0, 10);

function urlset(записи) {
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    записи.map((з) => `  <url><loc>${экр(з.loc)}</loc><lastmod>${з.lastmod}</lastmod></url>\n`).join('') +
    `</urlset>\n`
  );
}

/** Адреса статических страниц из app/public/sitemap.xml (корень, privacy, support…) — источник карты «main». */
export function статическиеАдреса() {
  const исходник = fs.readFileSync(path.join(корень, 'public', 'sitemap.xml'), 'utf8');
  return [...исходник.matchAll(/<loc>([^<]+)<\/loc>/g)].map((м) => м[1]);
}

/** Блок ссылок на хабы для index.html (в <noscript>: роботы находят статические страницы с корня). */
export function блокСсылок(вид) {
  const ссылки = ЯЗЫКИ_SEO.map((я) =>
    `<li lang="${ЯЗЫК_HTML[я]}"><a href="${адрес(`${я}/`, вид)}">AI Ustaz — ${экр(ТЕКСТЫ[я].язык)}</a>: ` +
    разделыЯзыка(я).map((р) => `<a href="${адрес(р.хаб(я), вид)}">${экр(р.имя(я))}</a>`).join(' · ') + `</li>`,
  ).join('');
  return `<noscript data-${МЕТКА_ССЫЛОК}><ul>${ссылки}</ul></noscript>`;
}

export async function записатьSEO(папкаСборки, { вид = видАдресов(), сейчас = Date.now() } = {}) {
  const { страницы, предупреждения } = await построитьSEO({ папкаСборки, вид, сейчас });
  for (const я of ПАПКИ_SEO) fs.rmSync(path.join(папкаСборки, я), { recursive: true, force: true });
  let байт = 0;
  const поРазделам = {};
  const поЯзыкам = {};
  for (const с of страницы) {
    const файл = path.join(папкаСборки, файлСтраницы(с.путь));
    fs.mkdirSync(path.dirname(файл), { recursive: true });
    fs.writeFileSync(файл, с.html);
    const б = Buffer.byteLength(с.html);
    байт += б;
    поРазделам[с.раздел] = (поРазделам[с.раздел] ?? 0) + 1;
    поЯзыкам[с.язык] = (поЯзыкам[с.язык] ?? 0) + 1;
  }
  // Карта сайта: индекс + файл на раздел. lastmod — день сборки по Алматы; у сур — дата их шаблона (стр. не меняются).
  const день = деньАлматы(сейчас);
  const записи = { main: статическиеАдреса().map((loc) => ({ loc, lastmod: день })), namaz: [], quran: [], alphabet: [], tajweed: [], dhikr: [], hadith: [], guides: [] };
  for (const с of страницы) записи[с.раздел].push({ loc: ДОМЕН + адрес(с.путь, вид), lastmod: с.lastmod ?? день });
  for (const [раздел, список] of Object.entries(записи)) fs.writeFileSync(path.join(папкаСборки, КАРТЫ[раздел]), urlset(список));
  const индекс =
    `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    Object.keys(записи).map((р) => `  <sitemap><loc>${ДОМЕН}/${КАРТЫ[р]}</loc><lastmod>${день}</lastmod></sitemap>\n`).join('') +
    `</sitemapindex>\n`;
  fs.writeFileSync(path.join(папкаСборки, КАРТЫ.индекс), индекс);
  // index.html (корень, приложение): canonical, Open Graph, JSON-LD сайта (как у карточки aiustaz.pro) и ссылки на хабы
  // в <noscript> (роботы, которые не исполняют JS, находят статические страницы с корня). Прежние блоки заменяются.
  const файлИндекса = path.join(папкаСборки, 'index.html');
  if (fs.existsSync(файлИндекса)) {
    const было = fs.readFileSync(файлИндекса, 'utf8');
    let без = было
      .replace(new RegExp(`<noscript data-${МЕТКА_ССЫЛОК}>[\\s\\S]*?</noscript>\\s*`, 'g'), '')
      .replace(new RegExp(`[ \\t]*<!--${МЕТКА_ССЫЛОК}-->[\\s\\S]*?<!--/${МЕТКА_ССЫЛОК}-->\\n?`, 'g'), '');
    if (!/<body>/.test(без) || !/<\/head>/.test(без)) throw new Error('seo: в index.html нет <body> или </head>');
    const титул = без.match(/<title>([^<]*)<\/title>/)?.[1];
    const описание = без.match(/<meta name="description" content="([^"]*)"/)?.[1];
    if (!титул || !описание) throw new Error('seo: в index.html нет <title> или meta description (app.json web.description)');
    const голова =
      `<!--${МЕТКА_ССЫЛОК}--><link rel="canonical" href="${ДОМЕН}/">` +
      `<meta property="og:type" content="website"><meta property="og:site_name" content="AI Ustaz"><meta property="og:title" content="${титул}">` +
      `<meta property="og:description" content="${описание}"><meta property="og:url" content="${ДОМЕН}/"><meta property="og:image" content="${КАРТИНКА_OG}">` +
      `<meta name="twitter:card" content="summary_large_image">` +
      ldСайта('ru', разэкр(описание)).map((о) => `<script type="application/ld+json">${jsonВHtml(о)}</script>`).join('') +
      `<!--/${МЕТКА_ССЫЛОК}-->`;
    // Идемпотентно (ревью 02.12.2026): блок — отдельной строкой с отступом строки </head>; снимается вместе со своим
    // отступом и переводом строки — повторный запуск даёт тот же файл байт в байт (test-seo).
    без = без.replace(/([ \t]*)<\/head>/, (_, отступ) => `${отступ}${голова}\n${отступ}</head>`).replace('<body>', `<body>\n    ${блокСсылок(вид)}`);
    fs.writeFileSync(файлИндекса, без);
  }
  return { страниц: страницы.length, байт, поРазделам, поЯзыкам, адресов: Object.values(записи).reduce((с, з) => с + з.length, 0), предупреждения };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const папка = path.resolve(корень, process.argv[2] ?? 'dist');
  const итог = await записатьSEO(папка);
  console.log(`SEO: ${итог.страниц} страниц, ${(итог.байт / 1048576).toFixed(1)} МБ`, итог.поРазделам, итог.поЯзыкам);
  for (const п of итог.предупреждения) console.warn(`ПРЕДУПРЕЖДЕНИЕ SEO: ${п}`);
}
