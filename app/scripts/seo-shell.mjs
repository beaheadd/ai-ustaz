/**
 * Общий каркас SEO-страниц (scripts/seo-pages.mjs): языки, адреса, оболочка страницы, разделы, JSON-LD сайта.
 * Отдельный модуль, чтобы модули разделов (seo-prayer.mjs, seo-quran.mjs, …) не импортировали seo-pages.mjs по кругу.
 * Контракт — в шапке scripts/seo-pages.mjs.
 */
import crypto from 'node:crypto';
import { ТЕКСТЫ } from './seo-texts.mjs';
import { словарьЭкрана, строка, строкаИнтерфейса } from './seo-dict.mjs';

// ky, tt, az, zh (владелец 03.12.2026: «Нужно добавить на наш сайт туркоязычные языки… Китайский ещё нужно добавить») — пока
// ТОЛЬКО интерфейс приложения (ленивые чанки) и короткие ссылки /a/<урок>/<язык>.html. SEO-страниц на этих языках в этой
// ветке нет осознанно: тексты seo-texts/seo-prayer/seo-alphabet/seo-guides и названия городов ещё не переведены, а
// ≈ +80 МБ страниц без вычитанного перевода — следующий шаг (HANDOFF «ky, tt, az, zh»). Добавлять — сюда, в ЯЗЫК_HTML, OG_ЛОКАЛЬ.
export const ЯЗЫКИ_SEO = ['ru', 'kk', 'uz', 'en', 'ar', 'tr', 'id', 'ur', 'bn'];
export const ДОМЕН = 'https://aiustaz.pro';
/** lang= страницы; hreflang — двухбуквенный код (Google: ISO 639-1). */
export const ЯЗЫК_HTML = { ru: 'ru', kk: 'kk', uz: 'uz-Latn', en: 'en', ar: 'ar', tr: 'tr', id: 'id', ur: 'ur', bn: 'bn' };
export const RTL = new Set(['ar', 'ur']);
/** Папки языков в сборке — только SEO-страницы (check-dist п. 14). */
export const ПАПКИ_SEO = ЯЗЫКИ_SEO;
/** Картинка превью — та же, что у карточки aiustaz.pro (batr-world server/aiustaz_og.py). */
export const КАРТИНКА_OG = `${ДОМЕН}/api/aiustaz/og.jpg`;
/** Файлы карты сайта: индекс и по файлу на раздел (main — корень, статические страницы, хабы). */
export const КАРТЫ = { индекс: 'sitemap.xml', main: 'sitemap-main.xml', namaz: 'sitemap-namaz.xml', quran: 'sitemap-quran.xml', alphabet: 'sitemap-alphabet.xml', tajweed: 'sitemap-tajweed.xml', dhikr: 'sitemap-dhikr.xml', guides: 'sitemap-guides.xml', hadith: 'sitemap-hadith.xml' };
export const МЕТКА_ССЫЛОК = 'aiustaz-seo';

export function видАдресов() {
  const в = (process.env.MUGALIM_SEO_URLS ?? '').trim();
  if (в === 'html') return 'html';
  if (в === '' || в === 'clean') return 'чистые';
  throw new Error(`MUGALIM_SEO_URLS: ожидается html или clean, а не «${в}»`);
}

export function файлСтраницы(путь) {
  return путь.endsWith('/') || путь === '' ? путь + 'index.html' : путь + '.html';
}

export function адрес(путь, вид) {
  if (путь === '') return '/';
  if (вид === 'html') return '/' + файлСтраницы(путь);
  return '/' + путь;
}

export const экр = (с) => String(с).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Ссылка в приложение: язык интерфейса (src/i18n/linkLang.ts) и своя статистика UTM (src/stats/landing.ts). */
export function ссылкаПриложения(язык, маршрут, кампания) {
  return `/?lang=${язык}&utm_source=seo&utm_medium=site&utm_campaign=${encodeURIComponent(кампания)}#/${маршрут}`;
}

export const sha256base64 = (с) => crypto.createHash('sha256').update(с, 'utf8').digest('base64');

/** JSON для <script type="application/ld+json"> и data-блоков: без «</» внутри. */
export const jsonВHtml = (о) => JSON.stringify(о).replace(/</g, '\\u003c');

/** Разделы сайта: ключ, хаб раздела, подпись — для шапки, подвала, хаба языка и карты сайта. */
export const РАЗДЕЛЫ = [
  { ключ: 'namaz', хаб: (я) => `${я}/namaz/`, имя: (я) => ТЕКСТЫ[я].разделНамаз, есть: () => true },
  { ключ: 'quran', хаб: (я) => `${я}/quran/`, имя: (я) => ТЕКСТЫ[я].разделКоран, есть: () => true },
  { ключ: 'alphabet', хаб: (я) => `${я}/alphabet/`, имя: (я) => ТЕКСТЫ[я].разделАлфавит, есть: () => true },
  // Таджвид — языки правил приложения (quran/tajweed.ts ПРАВИЛА_ТАДЖВИДА: ru, kk, uz, en); как seo-alphabet ЯЗЫКИ_ТАДЖВИДА.
  { ключ: 'tajweed', хаб: (я) => `${я}/tajweed/`, имя: (я) => ТЕКСТЫ[я].разделТаджвид, есть: (я) => ['ru', 'kk', 'uz', 'en'].includes(я) },
  // Группа 3 — только в подвале (шапка: false; в шапке — 4 главных раздела). Названия — строки приложения (плитки
  // главной HomeDhikr, вход умры и када, экран киблы, i18n «экран.*»). Языки — те, на которых у раздела есть тексты.
  { ключ: 'dhikr', шапка: false, хаб: (я) => `${я}/dhikr/`, имя: (я) => строкаПриложения('src/components/HomeDhikr.tsx', 'СЛОВАРЬ', я, 'зикры'), есть: (я) => ЯЗЫКИ_4.includes(я) },
  { ключ: 'dua', шапка: false, хаб: (я) => `${я}/dua/`, имя: (я) => строкаПриложения('src/components/HomeDhikr.tsx', 'СЛОВАРЬ', я, 'дуа'), есть: (я) => ЯЗЫКИ_4.includes(я) },
  { ключ: 'names', шапка: false, хаб: (я) => `${я}/names/`, имя: (я) => строкаПриложения('src/components/HomeDhikr.tsx', 'СЛОВАРЬ', я, 'имена'), есть: (я) => ЯЗЫКИ_4.includes(я) },
  { ключ: 'salah', шапка: false, хаб: (я) => `${я}/salah/`, имя: (я) => строкаИнтерфейса(я, 'экран.учимсяНамазу'), есть: (я) => ЯЗЫКИ_4.includes(я) },
  { ключ: 'umra', шапка: false, хаб: (я) => `${я}/umra/`, имя: (я) => строкаПриложения('src/umra/entry.ts', 'СЛОВАРЬ_ВХОДА_УМРЫ', я, 'название'), есть: (я) => ЯЗЫКИ_4.includes(я) },
  { ключ: 'hadith', шапка: false, хаб: (я) => `${я}/hadith/`, имя: (я) => строкаИнтерфейса(я, 'экран.хадисы'), есть: (я) => ЯЗЫКИ_ХАДИСОВ.includes(я) },
  { ключ: 'zakat', шапка: false, хаб: (я) => `${я}/zakat`, имя: (я) => строкаПриложения('src/components/HomeDhikr.tsx', 'СЛОВАРЬ', я, 'закят'), есть: () => true },
  { ключ: 'qibla', шапка: false, хаб: (я) => `${я}/qibla`, имя: (я) => строкаПриложения('src/screens/QiblaScreen.tsx', 'СЛОВАРЬ', я, 'заголовок'), есть: () => true },
  { ключ: 'qada', шапка: false, хаб: (я) => `${я}/qada`, имя: (я) => строкаПриложения('src/qada/entry.ts', 'СЛОВАРЬ_ВХОДА_КАДА', я, 'название'), есть: () => true },
];
/** Языки разделов группы 3 с данными на 4 языках приложения (зикры, дуа, 99 имён, намаз, умра). */
export const ЯЗЫКИ_4 = ['ru', 'kk', 'uz', 'en'];
/**
 * Хадисы — языки, на которых у хадиса есть свой перевод HadeethEnc (hadith/loader.ts языкПеревода), и ar (только
 * арабский текст выгрузки). kk и bn в приложении показывают чужой перевод (ru / en с пометкой) — страниц не делаем.
 */
export const ЯЗЫКИ_ХАДИСОВ = ['ru', 'uz', 'en', 'ar', 'tr', 'id', 'ur'];
const строкаПриложения = (файл, переменная, я, ключ) => строка(словарьЭкрана(файл, переменная), я, ключ);
/** «О проекте» (i18n экран.оПроекте) и «Удалить аккаунт» (AccountScreen) — подвал всех страниц. */
const оПроекте = (я) => строкаИнтерфейса(я, 'экран.оПроекте');
const удалитьАккаунт = (я) => строкаПриложения('src/screens/AccountScreen.tsx', 'СЛОВАРЬ', я, 'удалить');
/** Разделы, у которых есть страницы на языке. */
export const разделыЯзыка = (я) => РАЗДЕЛЫ.filter((р) => р.есть(я));

// Цвета — токены темы приложения (app/src/theme/tokens.ts: фон, поверхность, текст, акцент, граница, плашка).
const СТИЛЬ = `:root{--ф:#F5EFE2;--п:#FFFCF5;--пa:#E1ECE5;--т:#1B2520;--т2:#54605A;--а:#13574A;--ат:#FFFCF5;--г:#E4D9C4;--пл:#F4E4BC;--плт:#4A3A12;--с:#EACB86;--ст:#10382F;color-scheme:light dark}
@media (prefers-color-scheme:dark){:root{--ф:#121715;--п:#1A211E;--пa:#1C3A31;--т:#E6E1D6;--т2:#B3BFBA;--а:#7CC7AC;--ат:#0D1A15;--г:#2C3632;--пл:#3B3220;--плт:#F0DDAE;--с:#D9B96F;--ст:#14241F}}
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--ф);color:var(--т);font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans",sans-serif;padding-bottom:72px;overflow-wrap:anywhere}
a{color:var(--а)}h1{font-size:1.6rem;line-height:1.25;margin:.3em 0 .4em}h2{font-size:1.25rem;margin:1.4em 0 .5em}
.w{max-width:760px;margin:0 auto;padding:0 16px}
.h{background:var(--п);border-bottom:1px solid var(--г)}.h .w{display:flex;align-items:center;gap:12px;min-height:52px;flex-wrap:wrap}
.b{display:flex;align-items:center;gap:8px;font-weight:700;text-decoration:none;color:var(--т)}.b img{border-radius:7px}
.n{display:flex;gap:14px;flex-wrap:wrap;margin-inline-start:auto}.n a{text-decoration:none;font-weight:600}
.bc ol{list-style:none;margin:12px 0 0;padding:0;display:flex;flex-wrap:wrap;gap:4px;font-size:.85rem;color:var(--т2)}.bc li+li:before{content:"›";margin-inline-end:4px}
[dir=rtl] .bc li+li:before{content:"‹"}
.k{background:var(--п);border:1px solid var(--г);border-radius:16px;padding:14px 16px;margin:14px 0}
.ka{background:var(--пa);border-color:transparent}
.m{color:var(--т2);font-size:.9rem}
.pl{display:inline-block;background:var(--пл);color:var(--плт);border-radius:8px;padding:2px 8px;font-size:.8rem;font-weight:600;margin:4px 0}
.btn{display:inline-block;background:var(--а);color:var(--ат);text-decoration:none;font-weight:700;border-radius:12px;padding:10px 16px;border:0;font-size:1rem;cursor:pointer}
.btn2{background:transparent;color:var(--а);border:1px solid var(--а)}
.bar{position:fixed;inset-inline:0;bottom:0;padding:10px 16px calc(10px + env(safe-area-inset-bottom));background:var(--п);border-top:1px solid var(--г);text-align:center;z-index:9}
.bar .btn{width:100%;max-width:520px}
ul.l{list-style:none;padding:0;margin:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px 14px}
ul.l a{text-decoration:none}ul.l small{color:var(--т2)}
.f{border-top:1px solid var(--г);margin-top:28px;padding:16px 0 8px;font-size:.88rem;color:var(--т2)}.f nav{display:flex;flex-wrap:wrap;gap:6px 14px;margin:6px 0}
details summary{cursor:pointer;color:var(--а);font-weight:600}
@media print{.h,.bar,.f,.bc,.np{display:none!important}body{padding:0;background:#fff;color:#000}.k{border:0;padding:0}}`;

/** og:locale — язык_ТЕРРИТОРИЯ, как ждёт Open Graph (ревью 02.12.2026: не «ru», а «ru_RU»). */
export const OG_ЛОКАЛЬ = { ru: 'ru_RU', kk: 'kk_KZ', uz: 'uz_UZ', en: 'en_US', ar: 'ar_SA', tr: 'tr_TR', id: 'id_ID', ur: 'ur_PK', bn: 'bn_BD' };

/**
 * Оболочка страницы. альтернативы — [{ язык, путь }] той же страницы на других языках (вместе с этой); крошки —
 * [{ имя, путь, lang? }] от хаба языка до этой страницы (последняя — сама страница; lang — язык имени, если не язык страницы).
 */
export function оболочка({ язык, путь, вид, титул, описание, крошки, тело, ld = [], альтернативы, скрипт = '', данные = '', стиль = '', шрифты = '', приложение, предзагрузка = '', медиа = false, языкСтраницы }) {
  const т = ТЕКСТЫ[язык];
  // lang страницы — язык и письмо основного текста (uz хадисы — кириллица: uz-Cyrl); шапка, крошки, подвал и полоса —
  // строки сайта на письме языка (ЯЗЫК_HTML) со своим lang.
  const langСтраницы = языкСтраницы ?? ЯЗЫК_HTML[язык];
  const langСайта = langСтраницы !== ЯЗЫК_HTML[язык] ? ` lang="${ЯЗЫК_HTML[язык]}"` : '';
  const а = (п) => адрес(п, вид);
  const канон = ДОМЕН + а(путь);
  const альт = [...альтернативы].sort((x, y) => ЯЗЫКИ_SEO.indexOf(x.язык) - ЯЗЫКИ_SEO.indexOf(y.язык));
  const поУмолчанию = альт.find((x) => x.язык === 'en') ?? альт.find((x) => x.язык === 'ru') ?? альт[0];
  const hreflang = альт.length > 1
    ? альт.map((x) => `<link rel="alternate" hreflang="${x.hreflang ?? x.язык}" href="${ДОМЕН + а(x.путь)}">`).join('') +
      `<link rel="alternate" hreflang="x-default" href="${ДОМЕН + а(поУмолчанию.путь)}">`
    : '';
  const крошкиLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: крошки.map((к, i) => ({ '@type': 'ListItem', position: i + 1, name: к.имя, item: ДОМЕН + а(к.путь) })),
  };
  // connect-src 'self' — только ради аудиторов (Lighthouse читает robots.txt запросом из страницы; без него «robots.txt
  // не скачан» и SEO 92); скрипт страницы запросов не делает, чужие адреса по-прежнему закрыты.
  const политика = `default-src 'none'; connect-src 'self'; ${скрипт ? `script-src 'sha256-${sha256base64(скрипт)}'; ` : ''}style-src 'unsafe-inline'; img-src 'self'; ${медиа ? "media-src 'self'; " : ''}font-src 'self'; base-uri 'none'; form-action 'none'`;
  const языкиПодвала = ЯЗЫКИ_SEO.map((я) => {
    const своя = альт.find((x) => x.язык === я);
    const п = своя ? своя.путь : `${я}/`;
    return я === язык ? `<b lang="${ЯЗЫК_HTML[я]}">${экр(ТЕКСТЫ[я].язык)}</b>` : `<a href="${а(п)}" hreflang="${своя?.hreflang ?? я}" lang="${ЯЗЫК_HTML[я]}">${экр(ТЕКСТЫ[я].язык)}</a>`;
  }).join('');
  const ссылкаРаздела = (р) => `<a href="${а(р.хаб(язык))}">${экр(р.имя(язык))}</a>`;
  const разделы = разделыЯзыка(язык).filter((р) => р.шапка !== false).map(ссылкаРаздела).join('');
  const всеРазделы = разделыЯзыка(язык).map(ссылкаРаздела).join('');
  return (
    `<!doctype html>\n<html lang="${langСтраницы}"${RTL.has(язык) ? ' dir="rtl"' : ''}><head><meta charset="utf-8">` +
    `<meta http-equiv="Content-Security-Policy" content="${политика}">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer">` +
    `<title>${экр(титул)}</title><meta name="description" content="${экр(описание)}">` +
    `<link rel="canonical" href="${канон}">${hreflang}` +
    `<meta property="og:type" content="website"><meta property="og:site_name" content="AI Ustaz"><meta property="og:title" content="${экр(титул)}">` +
    `<meta property="og:description" content="${экр(описание)}"><meta property="og:url" content="${канон}"><meta property="og:image" content="${КАРТИНКА_OG}">` +
    `<meta property="og:locale" content="${OG_ЛОКАЛЬ[язык]}"><meta name="twitter:card" content="summary_large_image">` +
    `<meta name="theme-color" content="#F5EFE2" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#121715" media="(prefers-color-scheme: dark)">` +
    `<link rel="icon" href="/favicon.ico" sizes="48x48"><link rel="icon" type="image/svg+xml" href="/favicon.svg"><link rel="apple-touch-icon" href="/apple-touch-icon.png">` +
    предзагрузка +
    `<style>${СТИЛЬ}${шрифты}${стиль}</style>` +
    [крошкиLd, ...ld].map((о) => `<script type="application/ld+json">${jsonВHtml(о)}</script>`).join('') +
    `</head><body>` +
    `<header class="h"${langСайта}><div class="w"><a class="b" href="${а(`${язык}/`)}"><img src="/favicon.svg" width="28" height="28" alt="">AI Ustaz</a><nav class="n">${разделы}</nav></div></header>` +
    `<main class="w"><nav class="bc" aria-label="breadcrumb"${langСайта}><ol>` +
    крошки.map((к, i) => {
      // lang крошки — когда имя на другом языке или письме (тема хадиса без перевода на язык страницы).
      const ln = (к.lang && к.lang !== ЯЗЫК_HTML[язык] ? ` lang="${к.lang}"` : '') + (к.класс ? ` class="${к.класс}"` : '');
      return i === крошки.length - 1 ? `<li aria-current="page"${ln}>${экр(к.имя)}</li>` : `<li${ln}><a href="${а(к.путь)}">${экр(к.имя)}</a></li>`;
    }).join('') +
    `</ol></nav>${тело}</main>` +
    `<footer class="f w"${langСайта}><nav>${всеРазделы}</nav><nav aria-label="${экр(т.языки)}">${языкиПодвала}</nav>` +
    `<p>${экр(т.подвал)}</p><nav><a href="${а(`${язык}/about`)}">${экр(оПроекте(язык))}</a><a href="/privacy.html">${экр(т.приватность)}</a><a href="/support.html">${экр(т.поддержка)}</a><a href="/account-delete.html">${экр(удалитьАккаунт(язык))}</a><a href="/">aiustaz.pro</a></nav></footer>` +
    `<div class="bar"${langСайта}><a class="btn" href="${экр(приложение)}">${экр(т.полоса)}</a></div>` +
    данные +
    (скрипт ? `<script>${скрипт}</script>` : '') +
    `</body></html>\n`
  );
}

/** Организация, сайт и приложение — для хабов и index.html (одинаковые на всех языках). */
export function ldСайта(язык, описание) {
  return [
    { '@context': 'https://schema.org', '@type': 'Organization', '@id': `${ДОМЕН}/#org`, name: 'AI Ustaz', url: `${ДОМЕН}/`, logo: `${ДОМЕН}/favicon-192x192.png` },
    { '@context': 'https://schema.org', '@type': 'WebSite', '@id': `${ДОМЕН}/#site`, name: 'AI Ustaz', url: `${ДОМЕН}/`, inLanguage: ЯЗЫКИ_SEO, publisher: { '@id': `${ДОМЕН}/#org` } },
    {
      '@context': 'https://schema.org',
      '@type': 'MobileApplication',
      name: 'AI Ustaz',
      url: `${ДОМЕН}/`,
      operatingSystem: 'Android, iOS, Web',
      applicationCategory: 'EducationalApplication',
      inLanguage: язык,
      description: описание,
      isAccessibleForFree: true,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      publisher: { '@id': `${ДОМЕН}/#org` },
    },
  ];
}

