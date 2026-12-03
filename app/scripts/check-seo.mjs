#!/usr/bin/env node
/**
 * Проверка SEO-страниц сборки (scripts/seo-pages.mjs) — перед каждой выкладкой: check-dist.mjs (п. 20) вызывает
 * проверитьSEO() и падает на любой ошибке; отдельно — npm run check:seo [папка-сборки=dist].
 *
 * Владелец 02.12.2026: «всю работу делай тщательно без ошибок! СЕО хорошо проработай!» (через ведущего — список проверок):
 *  1. Ссылки: каждый внутренний href/src страницы ведёт на файл сборки (как отдаёт nginx: чистые адреса — $uri,
 *     $uri.html, $uri/index.html); внешние — только свои домены и источники с условиями (tanzil.net, quranenc.com).
 *     Сирот нет: каждая страница достижима от корня (index.html → блок ссылок <noscript>) и есть в списке своего
 *     раздела (родитель из хлебных крошек ссылается на неё); каждая — в карте сайта.
 *  2. <title> ≤ 60 знаков и meta description ≤ 160 — свои у каждой страницы; ровно один <h1>; canonical = адрес самой
 *     страницы; hreflang взаимны (A → B, значит B → A с тем же набором) и есть x-default; lang страницы = её папке.
 *  3. JSON-LD разбирается, типы и обязательные поля schema.org: BreadcrumbList (позиции 1…n, name, item — адрес сборки),
 *     FAQPage (Question.name, acceptedAnswer.text), Organization (name, url, logo), WebSite (name, url),
 *     MobileApplication (name, operatingSystem, applicationCategory, offers.price), VideoObject (name, description,
 *     thumbnailUrl, uploadDate, contentUrl) — для будущих разделов.
 *  4. Карта сайта: индекс и файлы — правильный XML, у каждого адреса lastmod ГГГГ-ММ-ДД, адресов = страниц, robots.txt
 *     указывает на индекс и не закрывает страницы.
 *  5. Содержание: текст Корана на страницах сур — байт в байт = Tanzil (content/quran/quran-uthmani-marks.xml, sha256
 *     сверяется) по каждому аяту и басмале; похожего на Коран арабского (знаки остановки, надстрочный алиф, алиф васла)
 *     вне блоков аятов нет; плашки «черновик» — там же, где в приложении; бренд — только «AI Ustaz»; CSP: скрипт только
 *     встроенный и по своему sha256, без src, без обработчиков в атрибутах.
 *  6. Текст: нет «{ключ}», TODO, undefined, NaN, null; нет смеси языков — в тексте ru/kk нет латинских слов, в en, uz,
 *     tr, id, az — кириллических, в ky, tt — латинских, в ar, ur, bn, zh — ни тех, ни других, кроме названий (AI Ustaz,
 *     Tanzil, QuranEnc, GeoNames…; в bn, ky, tt, zh — и английской транслитерации сур и букв, как в приложении)
 *     и фрагментов с собственным lang (перевод смыслов, названия языков).
 *  7. Группа 3 (зикры, дуа, 99 имён, хадисы, намаз, умра, закят, кибла, када, «О проекте»): аят вне страниц сур — только
 *     <span class="ar" data-ref="сура:аят[-аят]"> и байт в байт = Tanzil по ссылке; арабский текст источника (hd) и
 *     перевод хадиса (hx) — как в данных (смесь языков и опечатки не проверяем), но без знаков мусхафа; аудио — только
 *     /aiustaz-audio/hisn/N.mp3 из списка сервера (кэш сборки), preload="none", без autoplay, media-src в CSP; плашки —
 *     строки экранов приложения; страница хадиса — ссылка на HadeethEnc с её номером, скрытых в админке хадисов нет; в
 *     намазе, закяте, кибле, када и «О проекте» — без хиджры.
 *  8. Ревью 03.12.2026 (ошибки сборки): цитата Корана (seo-sources цитатыКорана: 4 слова подряд из Tanzil, ﴿﴾) в тексте,
 *     title и description вне span.ar — ошибка; на страницах сур цитаты в переводе и сносках QuranEnc (tr, fn) только
 *     считаются; в абзаце data-sunna — только аяты из ДУА_СУННЫ; у каждого span.ar[data-ref] вне страниц сур — видимая
 *     ссылка «Коран, с:а» на страницу суры с якорем; «недействителен / не засчитывается» (словоФетвы, 9 языков) — только
 *     в тексте источника (hx, hd, tr, fn; считаются для устаза), в title/description — только если то же слово в тексте
 *     источника; «Хадис № n» (шаблон экрана хадиса) вне текста источника; строка «О проекте» о вариантах чтения;
 *     title не со знака препинания, кавычки парные; description хадисов ≥ 70; uz-хадисы — lang и hreflang uz-Cyrl;
 *     у зикров, дуа и имён — без внутреннего номера («№ n») в title, description, h1 и крошках.
 * Lighthouse и снимки 390 px — scripts/e2e-seo.mjs (браузер), не здесь.
 *
 * Контракт: проверитьSEO(папкаСборки) → { ошибки: string[], предупреждения: string[], итог: string }.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ЯЗЫКИ_SEO, ЯЗЫК_HTML, ДОМЕН, КАРТЫ, ПАПКИ_SEO, МЕТКА_ССЫЛОК } from './seo-shell.mjs';
import { словарьИзTsx } from './seo-alphabet.mjs';
import { словарьЭкрана, строка } from './seo-dict.mjs';
import { текстПоСсылке, цитатыКорана, словоФетвы, ДУА_СУННЫ } from './seo-sources.mjs';

/** Плашка «черновик» алфавита — строка экрана приложения (screens/AlifbaScreen.tsx). */
const ТЕКСТЫ_АЛФ_ЧЕРНОВИК = Object.fromEntries(Object.entries(словарьИзTsx('src/screens/AlifbaScreen.tsx', 'СЛОВАРЬ')).map(([я, д]) => [я, д.черновик]));
/** Плашки «черновик» группы 3 — строки экранов приложения: раздел → (язык → строка). Када — без плашки (проверена). */
const плашкаЭкрана = (файл, переменная, ключ) => (я) => строка(словарьЭкрана(файл, переменная), я, ключ);
const ПЛАШКИ_ГРУППЫ_3 = {
  dhikr: плашкаЭкрана('src/screens/dhikr/common.tsx', 'СЛОВАРЬ_ЗИКРОВ', 'черновик'),
  dua: плашкаЭкрана('src/screens/dhikr/common.tsx', 'СЛОВАРЬ_ЗИКРОВ', 'черновик'),
  names: плашкаЭкрана('src/screens/NamesScreen.tsx', 'СЛОВАРЬ', 'черновик'),
  salah: плашкаЭкрана('src/screens/NamazLearnScreen.tsx', 'СЛОВАРЬ', 'черновик'),
  umra: плашкаЭкрана('src/screens/UmraScreen.tsx', 'СЛОВАРЬ_8', 'черновик'),
  zakat: плашкаЭкрана('src/screens/ZakatScreen.tsx', 'СЛОВАРЬ', 'черновик'),
  qibla: плашкаЭкрана('src/screens/QiblaScreen.tsx', 'СЛОВАРЬ', 'черновик'),
  about: плашкаЭкрана('src/screens/AboutScreen.tsx', 'СЛОВАРЬ', 'плашкаЧерновик'),
  hadith: плашкаЭкрана('src/screens/hadith/common.tsx', 'СЛОВАРЬ_ХАДИСОВ', 'черновик'),
};
/** «Проверил устаз: {кто}, {когда}» (HadithItemScreen) — вместо плашки у одобренного хадиса. */
const ОДОБРЕНО_ХАДИС = (я) => строка(словарьЭкрана('src/screens/HadithItemScreen.tsx', 'СЛОВАРЬ'), я, 'одобрено');
/** «Хадис № {n}» — шаблон экрана хадиса (HadithItemScreen номер) на языке: внутренний номер приложения (ревью 03.12.2026). */
const НОМЕР_ХАДИСА = Object.fromEntries(
  Object.entries(словарьЭкрана('src/screens/HadithItemScreen.tsx', 'СЛОВАРЬ').языки)
    .filter(([, д]) => typeof д.номер === 'string')
    .map(([я, д]) => [я, new RegExp(д.номер.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace('\\{n\\}', '\\d+').replace('{n}', '\\d+'))]),
);
/** Строка «О проекте» о допустимых вариантах чтения (о проверке голосом) — на всех языках приложения. */
const ВАРИАНТЫ_ЧТЕНИЯ = /Допустимые варианты чтения|Acceptable recitation variants|Рұқсат етілген оқу нұсқаларын|Joiz qiroat variantlarini|Caiz kıraat vecihlerini|Variasi bacaan yang sah|جائز قراءتوں|أوجه القراءة الجائزة|কিরাআতের গ্রহণযোগ্য রূপভেদ|жол берилген варианттары|рөхсәт ителгән вариантлары|icazəli variantları|可接受的诵读差异/;
const БЕЗ_ХИДЖРЫ = new Set(['namaz', 'salah', 'zakat', 'qibla', 'qada', 'about']);
const ХИДЖРА = /islamic|umalqura|[Хх]иджр|Hijri|Hicri|Hijriah|Hijriy|ҺИЖРА|Һижра|هجري|ہجری|হিজরি|[Хх]ижр|[Һһ]иҗр|[Hh]icri|伊斯兰历|回历/;
import { ТЕКСТЫ } from './seo-texts.mjs';
import { SHA256_ИСТОЧНИКА } from './seo-quran.mjs';
import { ФАЙЛ_КЭША, МЕСЯЦЕВ, разжатьСтроки } from './seo-prayer.mjs';

const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ФАЙЛ_TANZIL = path.join(корень, '..', 'content', 'quran', 'quran-uthmani-marks.xml');

export const ПРЕДЕЛ_ТИТУЛА = 60;
export const ПРЕДЕЛ_ОПИСАНИЯ = 160;
/** Внешние адреса на страницах: свои и источники, чьи условия требуют ссылку. */
const ВНЕШНИЕ = ['https://aiustaz.pro/', 'https://tanzil.net/', 'https://quranenc.com/', 'https://hadeethenc.com/'];
/** Слова латиницей, допустимые в тексте на кириллице и в арабском письме (названия, коды, единицы). */
const ЛАТИНИЦА_МОЖНО = new Set(
  'AI Ustaz aiustaz pro muftyat kz muslim uz islom Tanzil Uthmani v1 QuranEnc com GeoNames CC BY adhan MIT UTC MWL ISNA JAKIM MUIS DUM RF SAMK QMDB Hafs net tanzil HadeethEnc sunnah KFGQPC'
    .split(' ')
    .map((с) => с.toLowerCase()),
);
// Знаки остановки и пр. мусхафа, алиф васла — только в тексте Корана; надстрочный алиф (U+0670) пишут и в урду
// («القریٰ»), поэтому он не признак; плотная огласовка (≥ 6 харакатов в одном фрагменте) — признак.
const ПОХОЖЕ_НА_КОРАН = /[\u0671\u06D6-\u06ED]/;
const огласовка = (т) => (т.match(/[\u064B-\u0652]/g) ?? []).length;
// Плотная — ≥ 6 харакатов и не меньше трети от числа букв: огласованный аят — почти у каждой буквы; строка интерфейса
// с парой огласовок для чтения («يُغني», «حرفيًّا») — нет.
const плотная = (т) => огласовка(т) >= 6 && огласовка(т) * 3 >= (т.match(/[\u0621-\u064A]/g) ?? []).length;
const ЗАПРЕТНЫЙ_БРЕНД = /AI\s*[-‐]?\s*(?:Устаз|Ұстаз|Ustoz|ustaz)|Ai\s+Ustaz|AI-Ustaz|AIUstaz|Ай\s*Устаз/;
const ПУСТЫЕ = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);

const разэкр = (с) => с.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

/**
 * Разбор HTML страниц, которые мы сами собираем: теги, атрибуты в двойных кавычках, текст с языком (ближайший lang) и
 * стеком классов. Возвращает { события, ошибки } — несбалансированные теги = ошибка.
 */
export function разобратьHTML(html) {
  const события = [];
  const ошибки = [];
  const стек = [];
  const ре = /<!--[\s\S]*?-->|<!doctype[^>]*>|<\/([a-zA-Z0-9]+)\s*>|<([a-zA-Z0-9]+)((?:\s+[^\s=>/]+(?:="[^"]*")?)*)\s*\/?>|([^<]+)/gi;
  let м;
  let i = 0;
  while ((м = ре.exec(html))) {
    if (м.index !== i) ошибки.push(`непонятная разметка у байта ${i}: «${html.slice(i, i + 40)}»`);
    i = ре.lastIndex;
    if (м[1]) {
      const имя = м[1].toLowerCase();
      const верх = стек.pop();
      if (!верх || верх.имя !== имя) {
        ошибки.push(`закрыт </${имя}>, открыт <${верх?.имя ?? '—'}>`);
        if (верх) стек.push(верх);
      }
      события.push({ вид: 'закрыт', имя });
    } else if (м[2]) {
      const имя = м[2].toLowerCase();
      const атр = {};
      for (const а of м[3].matchAll(/([^\s=>/]+)(?:="([^"]*)")?/g)) атр[а[1].toLowerCase()] = а[2] === undefined ? '' : разэкр(а[2]);
      const родитель = стек[стек.length - 1];
      const узел = { имя, атр, язык: атр.lang ?? родитель?.язык ?? '', классы: [...(родитель?.классы ?? []), ...(атр.class ? атр.class.split(/\s+/) : [])], сунна: атр['data-sunna'] ?? родитель?.сунна ?? null };
      события.push({ вид: 'открыт', ...узел });
      if (ПУСТЫЕ.has(имя)) continue;
      if (имя === 'script' || имя === 'style') {
        const конец = html.indexOf(`</${имя}>`, ре.lastIndex); // без toLowerCase: «İ» меняет длину строки
        if (конец < 0) {
          ошибки.push(`<${имя}> не закрыт`);
          break;
        }
        события.push({ вид: 'сырой', имя, атр, текст: html.slice(ре.lastIndex, конец) });
        ре.lastIndex = конец + имя.length + 3;
        i = ре.lastIndex;
        события.push({ вид: 'закрыт', имя });
        continue;
      }
      стек.push(узел);
    } else if (м[4]) {
      const верх = стек[стек.length - 1];
      события.push({ вид: 'текст', текст: разэкр(м[4]), язык: верх?.язык ?? '', классы: верх?.классы ?? [], теги: стек.map((с) => с.имя), сунна: верх?.сунна ?? null });
    }
  }
  if (i !== html.length) ошибки.push('разметка оборвалась');
  if (стек.length) ошибки.push(`не закрыты: ${стек.map((с) => с.имя).join(', ')}`);
  return { события, ошибки };
}

/** Простая проверка XML (карта сайта): пролог, баланс тегов, нет «&» без сущности. */
function проверитьXML(xml) {
  const ош = [];
  if (!xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')) ош.push('нет пролога <?xml version="1.0" encoding="UTF-8"?>');
  const стек = [];
  for (const м of xml.replace(/<\?xml[^>]*\?>/, '').matchAll(/<(\/?)([a-zA-Z:]+)[^>]*?(\/?)>/g)) {
    if (м[3]) continue;
    if (м[1]) {
      if (стек.pop() !== м[2]) ош.push(`несбалансированный </${м[2]}>`);
    } else стек.push(м[2]);
  }
  if (стек.length) ош.push(`не закрыты: ${стек.join(', ')}`);
  if (/&(?!(amp|lt|gt|quot|apos);)/.test(xml)) ош.push('«&» без сущности');
  return ош;
}

function обойти(каталог) {
  return fs.readdirSync(каталог, { withFileTypes: true }).flatMap((з) => {
    const п = path.join(каталог, з.name);
    return з.isDirectory() ? обойти(п) : [п];
  });
}

/** Tanzil: сура → { имя, аяты: [текст], бисмилла: [текст|null] } (атрибуты XML, сущности раскрыты). */
function прочитатьTanzil() {
  const байты = fs.readFileSync(ФАЙЛ_TANZIL);
  const sha = crypto.createHash('sha256').update(байты).digest('hex');
  if (sha !== SHA256_ИСТОЧНИКА) throw new Error(`Tanzil: sha256 ${ФАЙЛ_TANZIL} ≠ ${SHA256_ИСТОЧНИКА}`);
  const xml = байты.toString('utf8');
  const суры = {};
  for (const с of xml.matchAll(/<sura index="(\d+)" name="([^"]*)">([\s\S]*?)<\/sura>/g)) {
    const аяты = [];
    let бисмилла = null;
    for (const а of с[3].matchAll(/<aya index="(\d+)" text="([^"]*)"(?: bismillah="([^"]*)")?\s*\/>/g)) {
      аяты.push(разэкр(а[2]));
      if (а[1] === '1' && а[3] !== undefined) бисмилла = разэкр(а[3]);
    }
    суры[Number(с[1])] = { имя: разэкр(с[2]), аяты, бисмилла };
  }
  return суры;
}

const обязательные = {
  BreadcrumbList: (о, у) => {
    const э = о.itemListElement;
    if (!Array.isArray(э) || !э.length) return ['itemListElement пуст'];
    const ош = [];
    э.forEach((з, i) => {
      if (з['@type'] !== 'ListItem' || з.position !== i + 1 || !з.name || typeof з.item !== 'string') ош.push(`элемент ${i + 1}: нужны ListItem, position ${i + 1}, name, item`);
      else if (!у(з.item)) ош.push(`item ${з.item} — нет такой страницы`);
    });
    return ош;
  },
  FAQPage: (о) => {
    const в = о.mainEntity;
    if (!Array.isArray(в) || !в.length) return ['mainEntity пуст'];
    return в.flatMap((q, i) => (q['@type'] === 'Question' && q.name && q.acceptedAnswer?.['@type'] === 'Answer' && q.acceptedAnswer.text ? [] : [`вопрос ${i + 1}: нужны Question.name и acceptedAnswer.text`]));
  },
  Organization: (о) => (о.name && о.url && о.logo ? [] : ['нужны name, url, logo']),
  WebSite: (о) => (о.name && о.url ? [] : ['нужны name, url']),
  MobileApplication: (о) => (о.name && о.operatingSystem && о.applicationCategory && о.offers?.price !== undefined ? [] : ['нужны name, operatingSystem, applicationCategory, offers.price']),
  VideoObject: (о) => (о.name && о.description && о.thumbnailUrl && о.uploadDate && о.contentUrl ? [] : ['нужны name, description, thumbnailUrl, uploadDate, contentUrl']),
};

export function проверитьSEO(папка) {
  const ошибки = [];
  const предупреждения = [];
  const файлы = new Set(обойти(папка).map((а) => path.relative(папка, а).split(path.sep).join('/')));
  const страницыSEO = [...файлы].filter((ф) => ПАПКИ_SEO.includes(ф.split('/')[0]) && ф.endsWith('.html')).sort();
  if (!страницыSEO.length) return { ошибки: ['нет SEO-страниц (scripts/seo-pages.mjs из after-export.mjs)'], предупреждения, итог: 'нет' };
  // Имена — только [a-z0-9-] (на это рассчитан tools/seo-nginx.conf) и только .html в папках языков.
  for (const ф of файлы) {
    if (!ПАПКИ_SEO.includes(ф.split('/')[0])) continue;
    if (!/^[a-z]{2}(?:\/[a-z0-9-]+)*\.html$/.test(ф)) ошибки.push(`${ф}: имя не по правилу [a-z0-9-].html (tools/seo-nginx.conf)`);
  }
  // Вид адресов — по canonical хаба ru.
  const хабRu = fs.readFileSync(path.join(папка, 'ru/index.html'), 'utf8');
  const вид = /<link rel="canonical" href="https:\/\/aiustaz\.pro\/ru\/index\.html">/.test(хабRu) ? 'html' : 'чистые';
  /** Адрес (путь от корня, без ?#) → файл сборки или null — как nginx (чистые: $uri $uri.html $uri/index.html). */
  const файлАдреса = (п) => {
    if (п === '/' || п === '') return файлы.has('index.html') ? 'index.html' : null;
    const о = п.replace(/^\//, '');
    if (файлы.has(о)) return о;
    if (вид === 'чистые') {
      if (файлы.has(о + '.html')) return о + '.html';
      const д = о.replace(/\/$/, '') + '/index.html';
      if (файлы.has(д)) return д;
    } else if (о.endsWith('/') && файлы.has(о + 'index.html')) return о + 'index.html';
    return null;
  };
  const адресФайла = (ф) => (ф === 'index.html' ? '/' : вид === 'html' ? '/' + ф : '/' + ф.replace(/index\.html$/, '').replace(/\.html$/, ''));
  const абсолютный = (u) => (u.startsWith(ДОМЕН + '/') ? файлАдреса(u.slice(ДОМЕН.length).split(/[?#]/)[0]) : null);

  const tanzil = прочитатьTanzil();
  // bn, ky, tt, zh: названия сур — английская транслитерация Tanzil, как в приложении (src/screens/quran/common.ts; черновик).
  const индексКорана = JSON.parse(fs.readFileSync(path.join(корень, 'public', 'quran', fs.readdirSync(path.join(корень, 'public', 'quran')).find((и) => и.startsWith('index.'))), 'utf8'));
  const транслит = new Set(индексКорана.суры.flatMap((з) => (з.транслит.en ?? '').split(/[^A-Za-z'’]+/)).filter(Boolean).map((с) => с.toLowerCase()));
  // bn, ky, tt, zh: названия букв — en латиницей, как в приложении (alifba/data.ts названиеБуквы).
  const буквыКонтента = JSON.parse(fs.readFileSync(path.join(корень, '..', 'content', 'letters.json'), 'utf8'));
  for (const б of буквыКонтента) for (const с of (б.название?.en ?? '').split(/[^A-Za-z'’]+/)) if (с) транслит.add(с.toLowerCase());
  // Ролики алфавита: свои файлы /aiustaz-media/… из content/alifba/videos.json (их нет в сборке — их отдаёт nginx
  // aiustaz.pro; выкладка — workflow batr-world «AI Ustaz media»). Адрес → язык ролика.
  const медиа = new Map();
  for (const [id, языки] of Object.entries(JSON.parse(fs.readFileSync(path.join(корень, '..', 'content', 'alifba', 'videos.json'), 'utf8')))) {
    if (id.startsWith('_')) continue;
    for (const [я, р] of Object.entries(языки)) for (const к of ['src', 'src480', 'poster']) if (р[к]) медиа.set(р[к], я);
  }
  // Аудио «Хисн аль-муслим»: список сервера, с которым собраны страницы (кэш app/.seo-cache/remote, seo-sources).
  // Отметки админки (скрытые хадисы) — оттуда же.
  const кэш = (имя) => {
    try {
      return JSON.parse(fs.readFileSync(path.join(корень, '.seo-cache', 'remote', имя), 'utf8'));
    } catch {
      return null;
    }
  };
  const аудиоХисн = new Set((кэш('hisn-index.json')?.files ?? []).map((ф) => `/aiustaz-audio/hisn/${ф.id}.mp3`));
  const скрытыеХадисы = new Set(кэш('content-config.json')?.хадисы?.скрыты ?? []);
  const итогАудио = { страниц: 0, записей: 0 };
  let аятовВнеСур = 0;
  let цитатыВПереводе = 0;
  const дуаСунны = new Set();
  const фетваВИсточнике = [];
  const итогВидео = { страниц: 0, разметок: 0 };
  const титулы = new Map();
  const описания = new Map();
  const ссылкиСтраниц = new Map(); // файл → Set(файлов, на которые ссылается)
  const альтСтраниц = new Map(); // файл → Map(hreflang → файл)
  const родители = new Map(); // файл → файл родителя по крошкам
  let байт = 0;
  let аятовСверено = 0;
  const итогНамаза = { страниц: 0, официальных: 0, днейСверено: 0 };
  // КЗ/УЗ по расчёту (у ведомства нет таблицы пункта или MUGALIM_SEO_OFFICIAL=off) — одно предупреждение со списком.
  const безТаблицы = [];
  const поРазделам = {};

  for (const ф of страницыSEO) {
    const ош = (т) => ошибки.push(`${ф}: ${т}`);
    const html = fs.readFileSync(path.join(папка, ф), 'utf8');
    байт += Buffer.byteLength(html);
    const язык = ф.split('/')[0];
    const т = ТЕКСТЫ[язык];
    const раздел = ф.split('/')[1]?.replace(/\.html$/, '') ?? '';
    поРазделам[раздел || 'hub'] = (поРазделам[раздел || 'hub'] ?? 0) + 1;
    const { события, ошибки: ошРазбора } = разобратьHTML(html);
    for (const о of ошРазбора.slice(0, 3)) ош(`HTML: ${о}`);
    const теги = (имя) => события.filter((с) => с.вид === 'открыт' && с.имя === имя);
    // lang, dir
    const корневой = теги('html')[0];
    // uz: страницы хадиса и раздела хадисов — кириллица (перевод HadeethEnc), lang uz-Cyrl.
    const нуженLang = язык === 'uz' && /^uz\/hadith\/(?:\d+|topic-\d+)\.html$/.test(ф) ? 'uz-Cyrl' : ЯЗЫК_HTML[язык];
    if (корневой?.атр.lang !== нуженLang) ош(`<html lang="${корневой?.атр.lang}">, нужен ${нуженLang}`);
    if ((корневой?.атр.dir === 'rtl') !== ['ar', 'ur'].includes(язык)) ош('dir="rtl" — только у ar и ur');
    // title, description, h1
    const титулИ = html.indexOf('<title>');
    const титул = титулИ < 0 ? '' : разэкр(html.slice(титулИ + 7, html.indexOf('</title>', титулИ)));
    const описание = теги('meta').find((м) => м.атр.name === 'description')?.атр.content ?? '';
    if (!титул) ош('нет <title>');
    if ([...титул].length > ПРЕДЕЛ_ТИТУЛА) ош(`<title> ${[...титул].length} знаков > ${ПРЕДЕЛ_ТИТУЛА}: «${титул}»`);
    if (!описание) ош('нет meta description');
    if ([...описание].length > ПРЕДЕЛ_ОПИСАНИЯ) ош(`description ${[...описание].length} знаков > ${ПРЕДЕЛ_ОПИСАНИЯ}: «${описание}»`);
    // Ревью 03.12.2026: у хадисов и разделов хадисов description не короче 70 знаков (были ar-разделы по 40).
    if (/^[a-z]{2}\/hadith\//.test(ф) && [...описание].length < 70) ош(`description ${[...описание].length} знаков < 70: «${описание}»`);
    if (титулы.has(титул)) ош(`<title> как у ${титулы.get(титул)}: «${титул}»`);
    else титулы.set(титул, ф);
    if (описания.has(описание)) ош(`description как у ${описания.get(описание)}`);
    else описания.set(описание, ф);
    if (!титул.includes('AI Ustaz') && !описание.includes('AI Ustaz')) ош('бренд «AI Ustaz» — ни в title, ни в description');
    if (теги('h1').length !== 1) ош(`<h1>: ${теги('h1').length}, нужен ровно один`);
    // canonical, hreflang
    const канон = теги('link').filter((л) => л.атр.rel === 'canonical');
    if (канон.length !== 1 || канон[0].атр.href !== ДОМЕН + адресФайла(ф)) ош(`canonical ${канон[0]?.атр.href} ≠ ${ДОМЕН + адресФайла(ф)}`);
    const альт = new Map();
    for (const л of теги('link').filter((л) => л.атр.rel === 'alternate' && л.атр.hreflang)) {
      const цель = абсолютный(л.атр.href);
      if (!/^(?:[a-z]{2}(?:-Cyrl)?|x-default)$/.test(л.атр.hreflang)) ош(`hreflang «${л.атр.hreflang}» — не код языка`);
      if (!цель) ош(`hreflang ${л.атр.hreflang} → нет страницы ${л.атр.href}`);
      else альт.set(л.атр.hreflang, цель);
    }
    if (альт.size) {
      if (!альт.has('x-default')) ош('hreflang без x-default');
      if ([...альт].find(([к]) => к.split('-')[0] === язык)?.[1] !== ф) ош(`hreflang ${язык} не указывает на саму страницу`);
      const свой = [...альт].find(([к]) => к.split('-')[0] === язык)?.[0];
      if (свой && свой !== 'x-default' && свой !== (нуженLang === 'uz-Cyrl' ? 'uz-Cyrl' : язык)) ош(`hreflang «${свой}» ≠ lang страницы ${нуженLang}`);
    }
    альтСтраниц.set(ф, альт);
    // og
    for (const св of ['og:title', 'og:description', 'og:url', 'og:image']) if (!теги('meta').some((м) => м.атр.property === св && м.атр.content)) ош(`нет ${св}`);
    // ссылки
    const ссылки = new Set();
    for (const с of события.filter((с) => с.вид === 'открыт')) {
      for (const атр of ['href', 'src']) {
        const u = с.атр[атр];
        if (u === undefined || с.имя === 'link' && (с.атр.rel === 'canonical' || с.атр.rel === 'alternate')) continue;
        if (u.startsWith('/aiustaz-audio/')) {
          if (с.имя !== 'audio' || !аудиоХисн.has(u)) ош(`аудио не из списка сервера «Хисн» (кэш сборки) или не в <audio>: ${u}`);
        } else if (u.startsWith('/aiustaz-media/')) {
          if (!медиа.has(u)) ош(`медиа не из content/alifba/videos.json: ${u}`);
          else if (медиа.get(u) !== язык) ош(`ролик на другом языке (${медиа.get(u)}): ${u}`);
        } else if (u.startsWith('/')) {
          const цель = файлАдреса(u.split(/[?#]/)[0]);
          if (!цель) ош(`ссылка на несуществующее: ${u}`);
          else ссылки.add(цель);
        } else if (/^https?:/.test(u)) {
          if (!ВНЕШНИЕ.some((п) => u.startsWith(п))) ош(`внешняя ссылка не на свой домен: ${u}`);
        } else if (!u.startsWith('#')) ош(`относительная ссылка: ${u}`);
      }
      if (Object.keys(с.атр).some((а) => /^on/.test(а))) ош(`обработчик в атрибуте <${с.имя}>`);
    }
    ссылкиСтраниц.set(ф, ссылки);
    // CSP и скрипты
    const csp = теги('meta').find((м) => м.атр['http-equiv'] === 'Content-Security-Policy')?.атр.content ?? '';
    if (!csp.startsWith("default-src 'none'")) ош("CSP: нужен default-src 'none'");
    if (/https?:|\*|'unsafe-eval'|data:/.test(csp) || /script-src[^;]*'unsafe-inline'/.test(csp)) ош(`CSP открывает чужое: ${csp}`);
    const видео = теги('video');
    const аудио = теги('audio');
    if (/media-src/.test(csp) !== видео.length + аудио.length > 0) ош(видео.length + аудио.length ? "<video>/<audio> без media-src 'self' в CSP" : 'media-src в CSP без <video> и <audio>');
    if (видео.length) итогВидео.страниц++;
    if (аудио.length) итогАудио.страниц++, (итогАудио.записей += аудио.length);
    for (const в of [...видео, ...аудио]) if (в.атр.autoplay !== undefined || в.атр.preload !== 'none') ош(`<${в.имя}>: только preload="none", без autoplay`);
    const скрипты = события.filter((с) => с.вид === 'сырой' && с.имя === 'script');
    for (const с of теги('script')) if (с.атр.src !== undefined) ош('внешний <script src>');
    const исполняемые = скрипты.filter((с) => !с.атр.type);
    for (const с of исполняемые) {
      const хэш = crypto.createHash('sha256').update(с.текст, 'utf8').digest('base64');
      if (!csp.includes(`'sha256-${хэш}'`)) ош('встроенный скрипт не разрешён своим sha256 в CSP');
    }
    if (!исполняемые.length && /script-src/.test(csp)) ош('script-src без скрипта');
    // JSON-LD
    const типы = [];
    for (const с of скрипты.filter((с) => с.атр.type === 'application/ld+json')) {
      let о;
      try {
        о = JSON.parse(с.текст);
      } catch (е) {
        ош(`JSON-LD не разбирается: ${е.message}`);
        continue;
      }
      if (о['@context'] !== 'https://schema.org') ош('JSON-LD: @context не https://schema.org');
      const тип = о['@type'];
      типы.push(тип);
      const проверка = обязательные[тип];
      if (!проверка) ош(`JSON-LD: неизвестный тип ${тип}`);
      else for (const о2 of проверка(о, абсолютный)) ош(`JSON-LD ${тип}: ${о2}`);
      if (тип === 'VideoObject') {
        итогВидео.разметок++;
        for (const к of ['contentUrl', 'thumbnailUrl']) {
          const п = String(о[к] ?? '');
          if (!п.startsWith(ДОМЕН + '/aiustaz-media/') || медиа.get(п.slice(ДОМЕН.length)) !== язык) ош(`VideoObject ${к}: ${п} — не ролик этого языка из videos.json`);
        }
        if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:Z|[+-]\d{2}:\d{2})$/.test(о.uploadDate ?? '')) ош('VideoObject: uploadDate — нужны дата, время и пояс (ГГГГ-ММ-ДДTчч:мм:сс+05:00)');
        {
          const h1 = (/<h1>([\s\S]*?)<\/h1>/.exec(html)?.[1] ?? '').replace(/<[^>]+>/g, '');
          const имяБуквы = /^(?:Буква|The letter|حرف|Huruf|হরফ) (.+?) — |^(.+?) (?:әрпі|harfi) — /.exec(разэкр(h1));
          const и = имяБуквы?.[1] ?? имяБуквы?.[2];
          if (и && !String(о.name ?? '').includes(и)) ош(`VideoObject: в name нет названия буквы как в H1 («${и}»)`);
        }
        if (!/синтез|sintez|synthes|سنتھیسائزڈ|مُركَّب|sentezlen|sintetis|সংশ্লেষিত/i.test(о.description ?? '')) ош('VideoObject: в описании нет «синтезированный голос» (CLAUDE.md, правило 7)');
        if (!видео.some((в) => html.includes(`<source src="${о.contentUrl.slice(ДОМЕН.length)}"`))) ош('VideoObject: ролика нет в <video> страницы');
      }
      if (тип === 'BreadcrumbList') {
        const э = о.itemListElement;
        const последний = э[э.length - 1];
        if (последний && абсолютный(последний.item) !== ф) ош('BreadcrumbList: последняя крошка — не эта страница');
        if (э.length >= 2) родители.set(ф, абсолютный(э[э.length - 2].item));
      }
    }
    if (!типы.includes('BreadcrumbList')) ош('нет JSON-LD BreadcrumbList');
    for (const с of скрипты.filter((с) => с.атр.type === 'application/json')) {
      try {
        JSON.parse(с.текст);
      } catch {
        ош('данные страницы (#d) не разбираются');
      }
    }
    // текст: смесь языков, заглушки, бренд, Коран вне аятов
    const тексты = события.filter((с) => с.вид === 'текст' && !с.теги.includes('pre') && !с.теги.includes('title')); // title — отдельно (язык шапки)
    const весьТекст = [титул, описание, ...тексты.map((с) => с.текст)].join(' ');
    if (ЗАПРЕТНЫЙ_БРЕНД.test(весьТекст)) ош(`бренд не «AI Ustaz»: «${весьТекст.match(ЗАПРЕТНЫЙ_БРЕНД)[0]}»`);
    // Заглушки — в нашем тексте; в тексте источника (hd, hx, tr, fn) «null» — слово («null and void»).
    const нашТекст = [титул, описание, ...тексты.filter((с) => !['hd', 'hx', 'tr', 'fn'].some((к) => с.классы.includes(к))).map((с) => с.текст)].join(' ');
    const заглушка = нашТекст.match(/\{[^{}\s]{1,30}\}|\bTODO\b|\bFIXME\b|\bundefined\b|\bNaN\b|\bnull\b|\[object /);
    if (заглушка) ош(`заглушка в тексте: «${заглушка[0]}»`);
    // Язык title и description — страницы; если заголовок h1 на другом письме того же языка (uz: хадисы — кириллицей),
    // то его.
    const языкH1 = (/<h1[^>]*? lang="([^"]+)"/.exec(html) ?? /<h1[^>]*><span[^>]*? lang="([^"]+)"/.exec(html))?.[1];
    const языкШапки = языкH1 && языкH1.split('-')[0] === язык ? языкH1 : ЯЗЫК_HTML[язык];
    const кусочки = [
      ...тексты.map((с) => ({ текст: с.текст, язык: с.язык, классы: с.классы })),
      { текст: титул, язык: языкШапки, классы: [] },
      { текст: описание, язык: языкШапки, классы: [] },
    ];
    for (const к of кусочки) {
      const я = к.язык.split('-')[0];
      // Учебная запись (класс uc: буква, форма, слог, слово алфавита, термин махраджа — не Коран): только буквы,
      // огласовки, татвиль, пробел и скобки — плотная огласовка допустима, знаки мусхафа — нет. Правило таджвида (tjr) —
      // строка приложения: знак мусхафа в ней — одиночный пример знака (۟), не текст.
      const учебная = к.классы.includes('uc');
      const знакПравила = к.классы.includes('tjr') && [...к.текст.matchAll(/[\u0600-\u06FF]+/g)].every((м) => м[0].length <= 3);
      // Текст источника (hd — арабский хадиса, дуа, «Хисн», имени; hx — перевод хадиса HadeethEnc): плотная огласовка
      // допустима, знаки мусхафа — нет (аят — только блоком ar со ссылкой на Tanzil).
      const источник = к.классы.includes('hd') || к.классы.includes('hx');
      if (!к.классы.includes('ar') && !к.классы.includes('tr') && !к.классы.includes('fn') && !знакПравила && (ПОХОЖЕ_НА_КОРАН.test(к.текст) || (!учебная && !источник && плотная(к.текст)))) ош(`арабский текст со знаками Корана вне блока аятов: «${к.текст.slice(0, 40)}»`);
      if (учебная && !/^[\u0621-\u064A\u064B-\u0652\u0670\u0640\u200D ()]+$/.test(к.текст)) ош(`учебная запись не из арабских букв и огласовок: «${к.текст.slice(0, 40)}»`);
      // Перевод смыслов и сноски — текст издания QuranEnc как есть (не наш): смесь языков там не проверяем.
      // Текст источника (hd, hx) — дословно из данных приложения, тоже как есть.
      if (к.классы.includes('tr') || к.классы.includes('fn') || источник) continue;
      const слова = (ре) => [...к.текст.matchAll(ре)].map((м) => м[0]).filter((с) => !ЛАТИНИЦА_МОЖНО.has(с.toLowerCase()) && !(['bn', 'ky', 'tt', 'zh'].includes(я) && транслит.has(с.toLowerCase())));
      let чужие = [];
      if (['ru', 'kk', 'ky', 'tt'].includes(я)) чужие = слова(/[A-Za-z][A-Za-z'’]+/g);
      else if (['en', 'uz', 'tr', 'id', 'az'].includes(я) && к.язык !== 'uz-Cyrl') чужие = [...к.текст.matchAll(/[А-Яа-яЁёӘәҒғҚқҢңӨөҰұҮүҺһІі]{2,}/g)].map((м) => м[0]);
      else if (к.язык === 'uz-Cyrl') чужие = слова(/[A-Za-z][A-Za-z'’ʻ]+/g);
      else if (['ar', 'ur', 'bn', 'zh'].includes(я)) чужие = [...слова(/[A-Za-z][A-Za-z'’]+/g), ...[...к.текст.matchAll(/[А-Яа-яЁё]{2,}/g)].map((м) => м[0])];
      // Опечатки сборки фраз: «в. д..», двойной пробел, пробел перед знаком препинания.
      const опечатка = к.текст.match(/(?<!\.)\.\.(?!\.)|\S {2,}\S| [,.;:!?،۔।](?=\s|$)/);
      if (опечатка) ош(`опечатка «${опечатка[0]}» — «${к.текст.slice(0, 60)}»`);
      if (чужие.length) ош(`смесь языков (${к.язык}): ${[...new Set(чужие)].slice(0, 5).join(', ')} — «${к.текст.slice(0, 50)}»`);
    }
    // раздел: намаз — плашка черновика; Коран — аяты = Tanzil, подпись Tanzil, плашки
    const плашки = new Set(тексты.filter((с) => с.классы.includes('pl')).map((с) => с.текст));
    if (раздел === 'namaz' && ф.split('/').length === 3 && !ф.endsWith('/index.html') && !плашки.has(т.черновик)) ош(`нет плашки «${т.черновик}» в «Как считаем»`);
    // Алфавит, таджвид, махраджи — плашка «черновик», как в приложении (правило 11).
    if (раздел === 'alphabet' && !плашки.has(ТЕКСТЫ_АЛФ_ЧЕРНОВИК[язык])) ош(`нет плашки «${ТЕКСТЫ_АЛФ_ЧЕРНОВИК[язык]}»`);
    if (раздел === 'tajweed' && ![...плашки].some((п) => /[Чч]ерновик|[Жж]оба|[Qq]oralama|draft/.test(п))) ош('нет плашки «черновик» (таджвид/махраджи)');
    // Группа 3: плашка экрана приложения; у хадиса — она или «Проверил устаз: …» (отметка админки или индекса).
    if (ПЛАШКИ_ГРУППЫ_3[раздел]) {
      const нужна = ПЛАШКИ_ГРУППЫ_3[раздел](язык);
      const хадис = раздел === 'hadith' && /^[a-z]{2}\/hadith\/\d+\.html$/.test(ф);
      const шаблон = хадис ? new RegExp('^' + ОДОБРЕНО_ХАДИС(язык).replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{кто\}|\{когда\}/g, '.+') + '$') : null;
      if (!плашки.has(нужна) && !(хадис && тексты.some((с) => шаблон.test(с.текст)))) ош(`нет плашки «${нужна}»`);
    }
    if (раздел === 'qada' && плашки.size) ош('плашка у када — в приложении её нет (раздел проверен устазом)');
    if (БЕЗ_ХИДЖРЫ.has(раздел) && раздел !== 'namaz' && ХИДЖРА.test(весьТекст)) ош(`хиджра на странице: «${весьТекст.match(ХИДЖРА)[0]}» (владелец 19.11.2026: не показываем)`);
    {
      const хадис = ф.match(/^[a-z]{2}\/hadith\/(\d+)\.html$/);
      if (хадис) {
        if (скрытыеХадисы.has(Number(хадис[1]))) ош('хадис скрыт в админке — страницы быть не должно');
        if (!new RegExp(`href="https://hadeethenc\\.com/[a-z]{2}/browse/hadith/${хадис[1]}"`).test(html)) ош('нет ссылки на хадис в HadeethEnc (источник, номер)');
        if (!тексты.some((с) => с.классы.includes('hd'))) ош('нет арабского текста хадиса (hd)');
      }
    }
    // Аят вне страниц сур (зикры, дуа, намаз, умра): блок ar только со ссылкой data-ref и байт в байт = Tanzil.
    if (!/^[a-z]{2}\/quran\//.test(ф)) {
      for (const с of события) {
        if (с.вид !== 'открыт' || !(с.атр.class ?? '').split(' ').includes('ar')) continue;
        const ссылка = с.атр['data-ref'];
        const i = события.indexOf(с);
        const текст = события[i + 1]?.вид === 'текст' && события[i + 2]?.вид === 'закрыт' ? события[i + 1].текст : null;
        let эталон = null;
        try {
          эталон = ссылка ? текстПоСсылке(ссылка) : null;
        } catch {}
        if (!ссылка || эталон === null) ош(`аят без ссылки на Tanzil (data-ref «${ссылка ?? ''}»)`);
        else if (текст === null || Buffer.compare(Buffer.from(текст, 'utf8'), Buffer.from(эталон, 'utf8')) !== 0) ош(`аят ${ссылка} ≠ Tanzil байт в байт`);
        else аятовВнеСур++;
      }
    }
    // Ревью 03.12.2026 (правило 1): цитата Корана — только блоком аята (span.ar, data-ref = Tanzil) с видимой ссылкой
    // «сура:аят». Детектор seo-sources цитатыКорана (скелеты слов, 4-граммы всех аятов Tanzil, ﴿﴾) — по всему тексту
    // страницы, title и description. Исключения: span.ar (сверен выше); абзац дуа Сунны с отметкой data-sunna — только
    // совпадения с отмеченными аятами (список ДУА_СУННЫ, проверяет устаз); на страницах сур — перевод смыслов и сноски
    // QuranEnc (класс tr, fn: издание как есть, условие QuranEnc; группа 1) — считаются отдельно.
    {
      const сура_ = /^[a-z]{2}\/quran\//.test(ф);
      for (const к of [...тексты, { текст: титул, классы: [], сунна: null }, { текст: описание, классы: [], сунна: null }]) {
        if (к.классы.includes('ar')) continue;
        const ц = цитатыКорана(к.текст);
        if (!ц.length) continue;
        if (сура_ && (к.классы.includes('tr') || к.классы.includes('fn'))) {
          цитатыВПереводе++;
          continue;
        }
        const отмечено = к.сунна ? к.сунна.split(' ') : null;
        const чужие = ц.filter((ц1) => !отмечено || !ц1.аяты.some((а) => отмечено.includes(а)));
        if (чужие.length) ош(`цитата Корана вне блока аята (${чужие.map((ц1) => ц1.аяты.join(',')).join('; ')}): «${чужие[0].фрагмент}» — только span.ar с data-ref и видимой ссылкой`);
        else дуаСунны.add(ф);
      }
      if (/data-sunna="/.test(html)) {
        const разрешено = new Set(Object.values(ДУА_СУННЫ).flat());
        for (const м of html.matchAll(/data-sunna="([^"]*)"/g)) for (const а of м[1].split(' ')) if (!разрешено.has(а)) ош(`data-sunna «${а}» — нет в ДУА_СУННЫ`);
      }
    }
    // Видимая ссылка у каждого аята вне страниц сур: span.ar[data-ref="с:а…"] + <a class="qr" href="…#aА">…с:а…</a>.
    if (!/^[a-z]{2}\/quran\//.test(ф)) {
      for (const м of html.matchAll(/<span class="ar"[^>]*data-ref="(\d+):(\d+)[^"]*">[^<]*<\/span>( <a class="qr" href="([^"]*)">([^<]*)<\/a>)?/g)) {
        if (!м[3] || !м[4].endsWith(`#a${м[2]}`) || !м[4].includes(`/quran/${м[1]}-`) || !м[5].includes(`${м[1]}:${м[2]}`)) ош(`аят ${м[1]}:${м[2]} без видимой ссылки «${м[1]}:${м[2]}» на страницу суры`);
      }
    }
    // Ревью 03.12.2026 (правило 5): «недействителен», «invalid/void», «باطل/لا تصح» и т. п. — ошибка, кроме текста
    // источника (перевод хадиса hx, арабский hd) — такие страницы считаются для устаза (HANDOFF); title и description
    // хадиса — производные перевода: допустимо, если то же слово есть в hx страницы.
    {
      const источникФетва = [];
      for (const к of тексты) {
        if (к.классы.includes('ar')) continue; // текст Корана (сверен с Tanzil)
        const с = словоФетвы(к.текст);
        if (!с) continue;
        // tr, fn — перевод смыслов QuranEnc на страницах сур (издание как есть; «batıl», «باطل» там — «ложь», не постановление).
        if (['hx', 'hd', 'tr', 'fn'].some((кл) => к.классы.includes(кл))) источникФетва.push(с.toLowerCase());
        else ош(`фетва / «недействительно» в тексте страницы: «${с}» — «${к.текст.slice(0, 60)}» (правило 5)`);
      }
      for (const [что, т1] of [['title', титул], ['description', описание]]) {
        const с = словоФетвы(т1);
        if (с && !источникФетва.includes(с.toLowerCase())) ош(`фетва / «недействительно» в ${что}: «${с}» (правило 5)`);
      }
      if (источникФетва.length) фетваВИсточнике.push(ф);
    }
    // Ревью 03.12.2026: внутренний номер хадиса приложения — не номер сборника: «Хадис № n» и т. п. нигде на страницах
    // (кроме текста источника: перевод хадиса и сноски QuranEnc ссылаются на настоящие номера сборников).
    if (НОМЕР_ХАДИСА[язык]?.test([титул, описание, ...тексты.filter((с) => !['hd', 'hx', 'tr', 'fn'].some((кл) => с.классы.includes(кл))).map((с) => с.текст)].join('\n'))) ош('«Хадис № …» — внутренний номер приложения как номер сборника');
    // Ревью 03.12.2026, второй круг: у зикров, дуа и 99 имён внутренний номер приложения («№ 23») не показывается в title,
    // description, h1 и крошках; можно только настоящий номер с подписью источника (ат-Тирмизи № 3507, «Хисн аль-муслим»
    // № n, HadeethEnc № n).
    if (['dhikr', 'dua', 'names'].includes(раздел)) {
      const подписи = [титул, описание, ...тексты.filter((с) => с.теги.includes('h1') || с.классы.includes('bc')).map((с) => с.текст)];
      for (const п of подписи) {
        for (const м of п.matchAll(/(?:№|No\.|#)\s?\d+/g)) {
          const до = п.slice(Math.max(0, м.index - 40), м.index);
          if (!/Тирмизи|Tirmidhi|Termiziy|Хисн|Hisn|HadeethEnc/i.test(до)) ош(`внутренний номер «${м[0]}» в title/description/h1/крошках: «${п.slice(0, 60)}»`);
        }
      }
    }
    // «О проекте»: без строки о «допустимых вариантах чтения» (это о проверке голосом — в веб-версии её нет).
    if (ВАРИАНТЫ_ЧТЕНИЯ.test(весьТекст)) ош(`«${весьТекст.match(ВАРИАНТЫ_ЧТЕНИЯ)[0]}» — о проверке чтения голосом, её нет`);
    // Title: без ведущей пунктуации и огласовки, кавычки парные.
    if (/^[\sً-ٰٟ.,;:!?،؛…\-–—)\]»”’'"*]/u.test(титул)) ош(`<title> начинается со знака: «${титул.slice(0, 20)}»`);
    for (const [о, з] of [['«', '»'], ['“', '”']]) if (титул.split(о).length !== титул.split(з).length) ош(`<title>: непарные кавычки ${о}${з} — «${титул}»`);
    if ((титул.split('"').length - 1) % 2) ош(`<title>: непарная кавычка " — «${титул}»`);
    // Время намаза (ведущий 02.12.2026): в title/description — ни одного времени (страница не должна устаревать в выдаче);
    // хиджры нет (владелец 19.11.2026); данные на МЕСЯЦЕВ месяцев; таблица и карточка = данным; КЗ/УЗ — официальная
    // таблица ведомства (кэш сборки), каждый день = таблице.
    if (раздел === 'namaz') {
      if (/\d{1,2}:\d\d/.test(титул + ' ' + описание)) ош('время в title или description — устареет в выдаче');
      if (ХИДЖРА.test(весьТекст)) ош('хиджра на странице (владелец 19.11.2026: не показываем)');
    }
    const дСкрипт = скрипты.find((с) => с.атр.type === 'application/json' && с.атр.id === 'd');
    if (раздел === 'namaz' && ф.split('/').length === 3 && дСкрипт) {
      итогНамаза.страниц++;
      let D = null;
      try {
        D = JSON.parse(дСкрипт.текст);
      } catch {}
      if (D && Array.isArray(D.t)) {
        D.t = разжатьСтроки(D.t);
        if (Array.isArray(D.c)) D.c = разжатьСтроки(D.c);
        const дней = Array.isArray(D.t) ? D.t.length : 0;
        if (дней < 365 || !D.t.every((r) => Array.isArray(r) && r.length === 7 && r.every(Number.isInteger))) ош(`данные времени: ${дней} дней (нужно ≥ 365 — ${МЕСЯЦЕВ} месяцев)`);
        if (!Array.isArray(D.m) || D.m.length !== МЕСЯЦЕВ) ош('данные: нет заголовков на все месяцы');
        if ('h' in D || 'e' in D) ош('данные: поля хиджры');
        const чм = (в) => ((x) => `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`)(((в % 1440) + 1440) % 1440);
        // Даты в браузере — по шаблонам сборки (q, w, W, g), как их соберёт встроенный скрипт.
        const шаблоныЕсть = Array.isArray(D.q) && D.q.length === 2 && [D.w, D.W].every((x) => Array.isArray(x) && x.length === 7) && Array.isArray(D.g) && D.g.length === МЕСЯЦЕВ;
        if (!шаблоныЕсть) ош('данные: нет шаблонов дат (q, w, W, g)');
        if ('l' in D) ош('данные: локаль Intl (l) — даты в браузере только по шаблонам');
        const датаПоШаблону = (n, день) => {
          const д = new Date(Date.parse(день) + 43_200_000);
          const мi = (д.getUTCFullYear() - Number(D.s.slice(0, 4))) * 12 + д.getUTCMonth() - (Number(D.s.slice(5, 7)) - 1);
          return D.q[n].replace(/\{([wdmy])\}/g, (_, к) => ({ w: (n ? D.W : D.w)[д.getUTCDay()], d: д.getUTCDate(), m: D.g[мi], y: д.getUTCFullYear() })[к]);
        };
        const dg = html.match(/<span id="dg">([^<]*)<\/span>/);
        const сегодняСборки = html.match(/<tr id="r-(\d{4}-\d{2}-\d{2})" class="td">/);
        if (шаблоныЕсть && dg && сегодняСборки && датаПоШаблону(1, сегодняСборки[1]) !== разэкр(dg[1])) ош(`дата карточки «${dg[1]}» ≠ шаблону «${датаПоШаблону(1, сегодняСборки[1])}»`);
        // Статическая таблица = данным (строки месяца сборки).
        for (const м of html.matchAll(/<tr id="r-(\d{4}-\d{2}-\d{2})"[^>]*><td>([^<]*)<\/td>((?:<td>.*?<\/td>){6})<\/tr>/g)) {
          if (шаблоныЕсть && датаПоШаблону(0, м[1]) !== разэкр(м[2])) {
            ош(`таблица ${м[1]}: день «${м[2]}» ≠ шаблону «${датаПоШаблону(0, м[1])}»`);
            break;
          }
          м[2] = м[3];
          const i = Math.round((Date.parse(м[1]) - Date.parse(D.s)) / 86_400_000);
          const r = D.t?.[i];
          const ячейки = [...м[2].matchAll(/\d\d:\d\d/g)].map((x) => x[0]);
          const ждём = r ? [r[0], r[1], r[2], r[3], r[4], r[5], r[6]].map(чм) : [];
          if (ячейки.join() !== ждём.join()) {
            ош(`таблица ${м[1]}: ${ячейки.join(' ')} ≠ данным ${ждём.join(' ')}`);
            break;
          }
        }
        if (D.o) {
          итогНамаза.официальных++;
          D.o.годы.forEach((год, k) => {
            const файл = ФАЙЛ_КЭША(D.o.src, D.o.id, год);
            let т = null;
            try {
              т = JSON.parse(fs.readFileSync(файл, 'utf8'));
            } catch {}
            if (!т || т.sha !== D.o.sha[k] || т.year !== год || !Array.isArray(т.days)) return ош(`официальная таблица ${D.o.src}/${D.o.id}/${год}: нет в кэше сборки или другой sha`);
            const начало = Date.UTC(год, 0, 1);
            for (let i = 0; i < D.t.length; i++) {
              const мс = Date.parse(D.s) + i * 86_400_000;
              if (new Date(мс).getUTCFullYear() !== год) continue;
              const с = т.days[Math.round((мс - начало) / 86_400_000)];
              const r = D.t[i];
              const наш = [r[0], r[1], r[2], r[3], r[5], r[6]].map(чм);
              if (!с || наш.join() !== с.join()) {
                ош(`${new Date(мс).toISOString().slice(0, 10)}: время ${наш.join(' ')} ≠ официальной таблице ${с?.join(' ')}`);
                break;
              }
              итогНамаза.днейСверено++;
            }
          });
          if (!Array.isArray(D.c) || D.c.length !== D.t.length) ош('официальная таблица без расчёта для шафиитского асра (c)');
        } else if (['KZ', 'UZ'].includes(D.k)) безТаблицы.push(ф);
      } else ош('данные страницы (#d) не разбираются');
    }
    const сура = ф.match(/^[a-z]{2}\/quran\/(\d+)-[a-z0-9-]+\.html$/);
    if (сура) {
      const н = Number(сура[1]);
      const эталон = tanzil[н];
      const ар = [];
      let внутри = 0;
      let текущий = null;
      for (const с of события) {
        if (с.вид === 'открыт' && с.имя === 'span' && (с.атр.class ?? '').split(' ').includes('ar')) {
          внутри = 1;
          текущий = '';
        } else if (внутри && с.вид === 'открыт') внутри++;
        else if (внутри && с.вид === 'закрыт') {
          внутри--;
          if (!внутри) ар.push(текущий);
        } else if (внутри && с.вид === 'текст') текущий += с.текст;
      }
      const нужно = [...(эталон.бисмилла ? [эталон.бисмилла] : []), ...эталон.аяты];
      if (ар.length !== нужно.length) ош(`аятов (с басмалой) ${ар.length}, в Tanzil ${нужно.length}`);
      else
        нужно.forEach((текст, i) => {
          if (Buffer.compare(Buffer.from(ар[i], 'utf8'), Buffer.from(текст, 'utf8')) !== 0) ош(`${эталон.бисмилла && i === 0 ? 'басмала' : `аят ${i + (эталон.бисмилла ? 0 : 1)}`} ≠ Tanzil байт в байт`);
          else аятовСверено++;
        });
      if (!html.includes('Tanzil Quran Text (Uthmani, Version 1.1)') || !html.includes('PLEASE DO NOT REMOVE OR CHANGE THIS COPYRIGHT BLOCK')) ош('нет блока копирайта Tanzil');
      if (т.названияЧерновик && !плашки.has(т.названияЧерновик)) ош(`нет плашки «${т.названияЧерновик}»`);
      const перевод = тексты.some((с) => с.классы.includes('tr'));
      if (перевод && !плашки.has(т.переводЧерновик)) ош(`нет плашки «${т.переводЧерновик}»`);
      if (перевод && !html.includes('QuranEnc.com')) ош('перевод без подписи QuranEnc.com');
      if (['ru', 'kk', 'ar', 'bn', 'ky', 'tt', 'az', 'zh'].includes(язык) && перевод) ош('перевод на языке без изданного перевода (только en, tr, id, ur, uz)');
    }
  }

  if (безТаблицы.length) предупреждения.push(`КЗ/УЗ по расчёту — официальной таблицы нет: ${безТаблицы.length} стр. (${безТаблицы.slice(0, 6).join(', ')}${безТаблицы.length > 6 ? ', …' : ''})`);

  // hreflang взаимны: набор у всех страниц группы одинаковый.
  for (const [ф, альт] of альтСтраниц) {
    for (const [я, цель] of альт) {
      if (я === 'x-default') continue;
      const обратно = альтСтраниц.get(цель);
      if (!обратно) {
        ошибки.push(`${ф}: hreflang ${я} → ${цель} — не SEO-страница`);
        continue;
      }
      const а = [...альт].map(([к, в]) => к + '=' + в).sort().join();
      const б = [...обратно].map(([к, в]) => к + '=' + в).sort().join();
      if (а !== б) ошибки.push(`${ф} ↔ ${цель}: hreflang не взаимны`);
    }
  }

  // Корень (index.html — приложение): title, description, canonical, Open Graph, JSON-LD сайта.
  const корневой = fs.readFileSync(path.join(папка, 'index.html'), 'utf8');
  {
    const ош = (т) => ошибки.push(`index.html: ${т}`);
    const титул = разэкр(корневой.match(/<title>([^<]*)<\/title>/)?.[1] ?? '');
    const описание = разэкр(корневой.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? '');
    if (!титул.startsWith('AI Ustaz') || [...титул].length > ПРЕДЕЛ_ТИТУЛА) ош(`<title> «${титул}» — с «AI Ustaz», ≤ ${ПРЕДЕЛ_ТИТУЛА} знаков`);
    if (!описание || [...описание].length > ПРЕДЕЛ_ОПИСАНИЯ || /Прототип/i.test(описание)) ош(`description «${описание}» — ≤ ${ПРЕДЕЛ_ОПИСАНИЯ} знаков, без «Прототип»`);
    if (!корневой.includes(`<link rel="canonical" href="${ДОМЕН}/">`)) ош('нет canonical на корень');
    for (const св of ['og:title', 'og:description', 'og:url', 'og:image']) if (!new RegExp(`<meta property="${св}" content="[^"]+">`).test(корневой)) ош(`нет ${св}`);
    const типы = [];
    for (const м of корневой.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      try {
        const о = JSON.parse(м[1]);
        типы.push(о['@type']);
        for (const о2 of обязательные[о['@type']]?.(о, абсолютный) ?? [`неизвестный тип ${о['@type']}`]) ош(`JSON-LD ${о['@type']}: ${о2}`);
      } catch (е) {
        ош(`JSON-LD не разбирается: ${е.message}`);
      }
    }
    for (const т of ['Organization', 'WebSite', 'MobileApplication']) if (!типы.includes(т)) ош(`нет JSON-LD ${т}`);
  }

  // Достижимость от корня и от родителя.
  const блок = корневой.match(new RegExp(`<noscript data-${МЕТКА_ССЫЛОК}>([\\s\\S]*?)</noscript>`))?.[1];
  if (!блок) ошибки.push(`index.html: нет блока ссылок <noscript data-${МЕТКА_ССЫЛОК}> на хабы`);
  const очередь = [...(блок ?? '').matchAll(/href="([^"]+)"/g)].map((м) => файлАдреса(м[1])).filter(Boolean);
  const видно = new Set(очередь);
  while (очередь.length) {
    const ф = очередь.shift();
    for (const ц of ссылкиСтраниц.get(ф) ?? []) if (!видно.has(ц)) видно.add(ц), очередь.push(ц);
  }
  for (const ф of страницыSEO) {
    if (!видно.has(ф)) ошибки.push(`${ф}: сирота — не достижима по ссылкам от корня`);
    const р = родители.get(ф);
    if (р && !ссылкиСтраниц.get(р)?.has(ф)) ошибки.push(`${ф}: родитель ${р} (крошки) на неё не ссылается`);
  }

  // Карта сайта.
  const адресаКарты = [];
  const индекс = path.join(папка, КАРТЫ.индекс);
  if (!fs.existsSync(индекс)) ошибки.push('нет sitemap.xml');
  else {
    const xml = fs.readFileSync(индекс, 'utf8');
    for (const о of проверитьXML(xml)) ошибки.push(`sitemap.xml: ${о}`);
    if (!xml.includes('<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">')) ошибки.push('sitemap.xml: не индекс карт (sitemapindex 0.9)');
    const дети = [...xml.matchAll(/<sitemap><loc>([^<]+)<\/loc><lastmod>(\d{4}-\d{2}-\d{2})<\/lastmod><\/sitemap>/g)].map((м) => м[1]);
    if (дети.length !== (xml.match(/<sitemap>/g) ?? []).length) ошибки.push('sitemap.xml: у каждой карты — loc и lastmod');
    for (const д of дети) {
      const имя = д.slice(ДОМЕН.length + 1);
      if (!д.startsWith(ДОМЕН + '/') || !файлы.has(имя)) {
        ошибки.push(`sitemap.xml: нет карты ${д}`);
        continue;
      }
      const х = fs.readFileSync(path.join(папка, имя), 'utf8');
      for (const о of проверитьXML(х)) ошибки.push(`${имя}: ${о}`);
      if (!х.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">')) ошибки.push(`${имя}: не urlset 0.9`);
      const записи = [...х.matchAll(/<url><loc>([^<]+)<\/loc><lastmod>([^<]*)<\/lastmod><\/url>/g)];
      if (записи.length !== (х.match(/<url>/g) ?? []).length) ошибки.push(`${имя}: у каждого адреса — loc и lastmod`);
      if (записи.length > 50000) ошибки.push(`${имя}: больше 50 000 адресов`);
      for (const [, loc, lastmod] of записи) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(lastmod)) ошибки.push(`${имя}: lastmod «${lastmod}» у ${loc}`);
        if (/[?#]/.test(loc) || !абсолютный(loc)) ошибки.push(`${имя}: адрес не отдаётся (404): ${loc}`);
        адресаКарты.push(loc);
      }
    }
  }
  const вКарте = new Set(адресаКарты);
  if (вКарте.size !== адресаКарты.length) ошибки.push('карта сайта: адреса повторяются');
  for (const ф of страницыSEO) if (!вКарте.has(ДОМЕН + адресФайла(ф))) ошибки.push(`${ф}: нет в карте сайта`);
  const лишние = адресаКарты.filter((а) => !страницыSEO.includes(абсолютный(а) ?? '') && !['index.html', 'privacy.html', 'support.html', 'account-delete.html', 'contest.html'].includes(абсолютный(а) ?? ''));
  for (const а of лишние) ошибки.push(`карта сайта: ${а} — не страница сайта`);
  const роботы = fs.existsSync(path.join(папка, 'robots.txt')) ? fs.readFileSync(path.join(папка, 'robots.txt'), 'utf8') : '';
  if (!роботы.split('\n').some((с) => с.trim() === `Sitemap: ${ДОМЕН}/sitemap.xml`)) ошибки.push('robots.txt: нет «Sitemap: https://aiustaz.pro/sitemap.xml»');
  for (const с of роботы.split('\n')) {
    const м = с.trim().match(/^Disallow:\s*(\S*)/i);
    if (м && (м[1] === '/' || ЯЗЫКИ_SEO.some((я) => `/${я}/`.startsWith(м[1]) && м[1].length > 1))) ошибки.push(`robots.txt закрывает страницы: ${с.trim()}`);
  }

  const итог =
    `${страницыSEO.length} страниц (${Object.entries(поРазделам).map(([к, в]) => `${к} ${в}`).join(', ')}), адресов в карте ${адресаКарты.length}, ` +
    `аятов сверено с Tanzil ${аятовСверено} (вне сур ${аятовВнеСур}, все с видимой ссылкой), дуа Сунны с фразой аята (data-sunna, для устаза) — страниц ${дуаСунны.size}, слова «недействительно» в тексте источника (hx/hd, для устаза) — страниц ${фетваВИсточнике.length}, цитат в сносках QuranEnc на страницах сур ${цитатыВПереводе}, страниц намаза по официальной таблице ${итогНамаза.официальных} из ${итогНамаза.страниц} (дней сверено ${итогНамаза.днейСверено}), страниц с видео ${итогВидео.страниц} (VideoObject ${итогВидео.разметок}), с аудио «Хисн» ${итогАудио.страниц} (записей ${итогАудио.записей}), ${(байт / 1048576).toFixed(1)} МБ, адреса ${вид === 'html' ? '.html' : 'чистые'}`;
  return { ошибки, предупреждения, итог };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const папка = path.resolve(корень, process.argv[2] ?? 'dist');
  const { ошибки, предупреждения, итог } = проверитьSEO(папка);
  console.log(`SEO: ${итог}`);
  for (const п of предупреждения) console.log(`ПРЕДУПРЕЖДЕНИЕ: ${п}`);
  if (ошибки.length) {
    console.error(`\nОШИБКИ SEO (${ошибки.length}):`);
    for (const о of process.env.CHECK_SEO_ALL ? ошибки : ошибки.slice(0, 200)) console.error(`  ✗ ${о}`);
    if (ошибки.length > 200) console.error(`  … и ещё ${ошибки.length - 200}`);
    process.exit(1);
  }
  console.log('OK: SEO-страницы прошли проверку');
}
