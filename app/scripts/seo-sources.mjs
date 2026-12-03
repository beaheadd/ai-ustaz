/**
 * Общее для SEO-страниц группы 3 (зикры и дуа, 99 имён, намаз, умра и хадж, хадисы, закят, кибла, када, «О приложении»):
 * данные приложения со сверкой sha256, Коран — сверка с Tanzil, арабский текст источников, подпись источника, ссылки,
 * отметки админки (скрытые и проверенные хадисы) и список записей «Хисн аль-муслим» на сервере.
 *
 * Правила CLAUDE.md:
 *   1 — Коран только дословно из Tanzil Uthmani v1.1 по ссылке «сура:аят»: каждый абзац-аят на странице — <span class="ar"
 *       data-ref="с:а" | "с:а:от-до"> (слова аята через пробел, как tools/dhikr/build_dhikr.py слова_аята); сборка находит
 *       абзац в Tanzil (байт в байт) или падает; check-seo сверяет data-ref ещё раз;
 *   2 — хадисы только из проверенной базы (HadeethEnc: сборник, номер, степень и кто её дал) — текст как есть, класс hd
 *       (арабский) и hx (перевод и разъяснение HadeethEnc — текст издания, не наш);
 *   11 — плашки «черновик» там же, где в приложении.
 * Данные — те же файлы, что грузит приложение (app/public/…), и сверка sha256 с манифестом бандла (manifest.generated.ts):
 * текст на странице = текст приложения.
 *
 * Отметки админки (content/remoteConfig.ts: /api/content/config — хадисы, скрытые в админке, и «проверено устазом») и
 * список готовых аудио «Хисн аль-муслим» (/aiustaz-audio/hisn/index.json) — при сборке с aiustaz.pro, кэш
 * app/.seo-cache/remote/ (свежий 12 ч), режим — как у официальных таблиц намаза: MUGALIM_SEO_OFFICIAL=on (по умолчанию:
 * кэш свежее 12 ч или сервер; нет ответа — ОШИБКА СБОРКИ: иначе на странице оказался бы хадис, скрытый в админке) |
 * cache (кэш любой давности; нет — ошибка) | off (явно: отметок нет, аудио нет — с предупреждением).
 *
 * Контракт:
 *   данныеМанифеста(файлTs, имя) → { манифест, данные(ключ = 'файл', ключSha = 'sha256') } — файл app/public/<манифест.файл>,
 *     sha256 = манифесту, иначе ошибка;
 *   tanzil() → Map 'с:а' → текст; найтиВTanzil(абзац, подсказка?) → 'с:а' | 'с:а:от-до' (нет — ошибка);
 *   текстПоСсылке(ссылка) → текст Tanzil по 'с:а' | 'с:а:от-до' | null;
 *   ссылкаНаАят(язык, сура, аят, вид) → адрес SEO-страницы суры с якорем #a<аят>;
 *   коранHtml(абзац, подсказка) → <span class="ar" data-ref>; хадисHtml(текст, тег = 'p') → арабский класс hd;
 *   настройкиСодержимого() → { скрыты: Set<id>, проверены: { id: [кто, когда] } }; индексХисн() → Map<n, sha256>;
 *   ЗНАКИ_МУСХАФА — знаки, которых нет в арабском вне Корана (check-seo);
 *   титул60(основа, хвост, занятые) — заголовок ≤ 60 знаков, уникальный; описание160(текст) — ≤ 160;
 *   ШРИФТ_КОРАНА(папкаСборки) → @font-face Amiri (свой файл сборки), СТИЛЬ_ИСТОЧНИКОВ — общие классы.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { экр, адрес } from './seo-shell.mjs';
import { SHA256_ИСТОЧНИКА, slugСуры } from './seo-quran.mjs';

const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sha = (б) => crypto.createHash('sha256').update(б).digest('hex');
const разэкр = (с) => с.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

/** Знаки мусхафа (алиф васла, знаки остановки, малые буквы) — только в тексте Корана; как ПОХОЖЕ_НА_КОРАН в check-seo. */
export const ЗНАКИ_МУСХАФА = /[ٱۖ-ۭ]/;

export async function данныеМанифеста(файлTs, имя) {
  const модуль = await import(path.join(корень, файлTs));
  const манифест = модуль[имя];
  if (!манифест) throw new Error(`seo-sources: нет ${имя} в ${файлTs}`);
  return {
    манифест,
    данные(ключ = 'файл', ключSha = 'sha256', объект = манифест) {
      const байты = fs.readFileSync(path.join(корень, 'public', объект[ключ]));
      if (sha(байты) !== объект[ключSha]) throw new Error(`seo-sources: ${объект[ключ]} — sha256 не совпал с ${файлTs} (${имя})`);
      return JSON.parse(байты.toString('utf8'));
    },
  };
}

let таблица = null;
let поСурам = null;
export function tanzil() {
  if (таблица) return таблица;
  const байты = fs.readFileSync(path.join(корень, '..', 'content', 'quran', 'quran-uthmani-marks.xml'));
  if (sha(байты) !== SHA256_ИСТОЧНИКА) throw new Error('seo-sources: Tanzil — sha256 не тот (content/quran/quran-uthmani-marks.xml)');
  таблица = new Map();
  поСурам = new Map();
  for (const с of байты.toString('utf8').matchAll(/<sura index="(\d+)"[^>]*>([\s\S]*?)<\/sura>/g)) {
    const н = Number(с[1]);
    const список = [];
    for (const а of с[2].matchAll(/<aya index="(\d+)" text="([^"]*)"/g)) {
      const т = разэкр(а[2]);
      таблица.set(`${н}:${а[1]}`, т);
      список.push(т);
    }
    поСурам.set(н, список);
  }
  if (таблица.size !== 6236) throw new Error(`seo-sources: Tanzil — ${таблица.size} аятов, а не 6236`);
  return таблица;
}

/** Текст Tanzil по ссылке 'с:а' или 'с:а:от-до' (слова через пробел, как build_dhikr слова_аята). */
export function текстПоСсылке(ссылка) {
  const м = /^(\d{1,3}):(\d{1,3})(?::(\d{1,3})-(\d{1,3}))?$/.exec(ссылка);
  if (!м) return null;
  const т = tanzil().get(`${м[1]}:${м[2]}`);
  if (!т || !м[3]) return т ?? null;
  const слова = т.split(' ');
  const от = Number(м[3]);
  const до = Number(м[4]);
  if (от < 1 || до < от || до > слова.length) return null;
  return слова.slice(от - 1, до).join(' ');
}

/**
 * Абзац → ссылка на Tanzil: весь аят ('с:а') или слова одного аята ('с:а:от-до'). Подсказка — ссылка данных ('2:255',
 * '1:2-7', '43:13') — сначала ищем в ней; не нашли нигде — ошибка сборки (Коран не набираем и не исправляем).
 */
export function найтиВTanzil(абзац, подсказка = '') {
  const т = tanzil();
  const кандидаты = [];
  const п = /^(\d{1,3}):(\d{1,3})(?:-(\d{1,3}))?/.exec(подсказка);
  if (п) for (let а = Number(п[2]); а <= Number(п[3] ?? п[2]); а++) кандидаты.push(`${п[1]}:${а}`);
  const поиск = (ключ) => {
    const аят = т.get(ключ);
    if (!аят) return null;
    if (аят === абзац) return ключ;
    if (!аят.includes(абзац)) return null;
    const слова = аят.split(' ');
    const к = абзац.split(' ').length;
    for (let i = 0; i + к <= слова.length; i++) if (слова.slice(i, i + к).join(' ') === абзац) return `${ключ}:${i + 1}-${i + к}`;
    return null;
  };
  for (const к of кандидаты) {
    const р = поиск(к);
    if (р) return р;
  }
  for (const к of т.keys()) {
    const р = поиск(к);
    if (р) return р;
  }
  throw new Error(`seo-sources: абзац «${абзац.slice(0, 40)}…» не найден в Tanzil байт в байт (подсказка ${подсказка || '—'})`);
}

let сурыИндекса = null;
/** Адрес SEO-страницы суры (группа 1) с якорем аята. */
export function ссылкаНаАят(язык, сура, аят, вид) {
  if (!сурыИндекса) {
    const папка = path.join(корень, 'public', 'quran');
    const ф = fs.readdirSync(папка).find((и) => /^index\.[0-9a-f]+\.json$/.test(и));
    сурыИндекса = JSON.parse(fs.readFileSync(path.join(папка, ф), 'utf8')).суры;
  }
  const з = сурыИндекса[сура - 1];
  if (!з || з.сура !== сура) throw new Error(`seo-sources: нет суры ${сура}`);
  return `${адрес(`${язык}/quran/${сура}-${slugСуры(з)}`, вид)}${аят ? `#a${аят}` : ''}`;
}

/** Абзац Корана: span.ar с data-ref (check-seo сверяет с Tanzil). */
export function коранHtml(абзац, подсказка) {
  const ссылка = найтиВTanzil(абзац, подсказка);
  if (текстПоСсылке(ссылка) !== абзац) throw new Error(`seo-sources: ${ссылка} ≠ абзацу`);
  return `<span class="ar" lang="ar" dir="rtl" data-ref="${ссылка}">${экр(абзац)}</span>`;
}

/** Арабский текст источника (хадис, «Хисн аль-муслим», дуа книги, имена) — класс hd; знаков мусхафа быть не должно. */
export function хадисHtml(текст, тег = 'p', класс = '') {
  if (ЗНАКИ_МУСХАФА.test(текст)) throw new Error(`seo-sources: в арабском тексте источника знак мусхафа — «${текст.slice(0, 40)}…» (Коран — только через коранHtml)`);
  return `<${тег} class="hd${класс ? ' ' + класс : ''}" lang="ar" dir="rtl">${экр(текст)}</${тег}>`;
}

// ───────────────────────── отметки админки и аудио «Хисн» ─────────────────────────

const КЭШ = path.join(корень, '.seo-cache', 'remote');
const СВЕЖЕСТЬ_ЧАСОВ = 12;
const режим = () => {
  const р = (process.env.MUGALIM_SEO_OFFICIAL ?? 'on').trim();
  if (!['on', 'cache', 'off'].includes(р)) throw new Error(`MUGALIM_SEO_OFFICIAL: on, cache или off, а не «${р}»`);
  return р;
};

async function удалённый(имя, путьАдреса, проверка) {
  const р = режим();
  if (р === 'off') return null;
  const файл = path.join(КЭШ, имя);
  let сырые = null;
  try {
    сырые = JSON.parse(fs.readFileSync(файл, 'utf8'));
    if (!проверка(сырые)) сырые = null;
  } catch {
    сырые = null;
  }
  if (сырые && (р === 'cache' || Date.now() - fs.statSync(файл).mtimeMs < СВЕЖЕСТЬ_ЧАСОВ * 3_600_000)) return сырые;
  const отказ = (почему) => new Error(`${путьАдреса}: ${почему}. Без отметок админки SEO-страницы не собираются; явно без них — MUGALIM_SEO_OFFICIAL=off`);
  if (р === 'cache') throw отказ('нет в кэше app/.seo-cache/remote (MUGALIM_SEO_OFFICIAL=cache)');
  const база = (process.env.MUGALIM_SEO_OFFICIAL_URL ?? 'https://aiustaz.pro').replace(/\/$/, '');
  let причина;
  try {
    const о = await fetch(база + путьАдреса, { signal: AbortSignal.timeout(20_000), headers: { accept: 'application/json' } });
    const д = о.ok ? await о.json().catch(() => null) : null;
    if (д && проверка(д)) {
      fs.mkdirSync(КЭШ, { recursive: true });
      fs.writeFileSync(файл, JSON.stringify(д));
      return д;
    }
    причина = о.ok ? 'ответ не прошёл проверку' : `HTTP ${о.status}`;
  } catch (е) {
    причина = `сервер не ответил (${е.cause?.code ?? е.message})`;
  }
  throw отказ(`${причина}${сырые ? '; кэш старше 12 ч — не берём' : ''}`);
}

const целое = (з) => Number.isInteger(з) && з > 0;
/** Как content/remoteConfig.ts: хадисы.скрыты — номера HadeethEnc; проверены — { id: [кто, когда] }. */
export async function настройкиСодержимого(предупреждения = []) {
  const д = await удалённый('content-config.json', '/api/content/config', (о) =>
    о && о.формат === 1 && Array.isArray(о.хадисы?.скрыты) && о.хадисы.скрыты.every(целое) && о.хадисы.проверены && typeof о.хадисы.проверены === 'object' &&
    Object.values(о.хадисы.проверены).every((в) => Array.isArray(в) && в.length === 2 && в.every((с) => typeof с === 'string' && с.trim())),
  );
  if (!д) {
    предупреждения.push('MUGALIM_SEO_OFFICIAL=off — без отметок админки: скрытые в админке хадисы не исключены, «проверено устазом» не учтено');
    return { скрыты: new Set(), проверены: {} };
  }
  return { скрыты: new Set(д.хадисы.скрыты), проверены: д.хадисы.проверены };
}

/** Готовые записи «Хисн аль-муслим» на сервере (как dhikr/audio.ts: кнопка — только если номер в списке и sha256 совпал). */
export async function индексХисн(предупреждения = []) {
  const д = await удалённый('hisn-index.json', '/aiustaz-audio/hisn/index.json', (о) => о && о.version === 1 && Array.isArray(о.files));
  const итог = new Map();
  if (!д) {
    предупреждения.push('MUGALIM_SEO_OFFICIAL=off — без списка аудио «Хисн аль-муслим»: страницы без записей чтеца');
    return итог;
  }
  for (const ф of д.files) if (ф && целое(ф.id) && typeof ф.sha256 === 'string' && /^[0-9a-f]{64}$/.test(ф.sha256)) итог.set(ф.id, ф.sha256);
  return итог;
}

/** Запись чтеца «Хисн» (поле «аудио» зикра или дуа умры): есть на сервере и sha256 совпал → <audio preload="none">. */
export function аудиоХисн(аудио, индекс, подпись) {
  if (!аудио || аудио.вид !== 'хисн' || аудио.файл !== `hisn/${аудио.хисн}.mp3`) return '';
  const наСервере = индекс.get(аудио.хисн);
  if (!наСервере || (аудио.sha256 && аудио.sha256 !== наСервере)) return '';
  return `<p class="au"><audio controls preload="none" src="/aiustaz-audio/hisn/${аудио.хисн}.mp3" aria-label="${экр(подпись)}"></audio></p>`;
}

// ───────────────────────── заголовки и описания ─────────────────────────

const длина = (с) => [...с].length;
/**
 * title и description — производные (текст страницы не меняется): пробелы схлопнуты, без пробела перед знаком
 * препинания и без «..» — в тексте источника они бывают («وہ کہتے ہیں :», «متفق عليه..»).
 */
const чисто = (с) => с.replace(/\s+/g, ' ').replace(/ ([,.;:!?،۔])/g, '$1').replace(/(?<!\.)\.\.(?!\.)/g, '.').trim();
function обрезать(с, предел) {
  if (длина(с) <= предел) return с;
  const до = [...с].slice(0, предел - 1).join('');
  const пробел = до.lastIndexOf(' ');
  return (пробел > предел / 2 ? до.slice(0, пробел) : до).replace(/[\s,;:—–«“"(.-]+$/, '') + '…';
}

/**
 * Заголовок ≤ 60 знаков: «основа{хвост}» (хвост — « | AI Ustaz»: бренд — в каждом title, check-seo); длинная основа
 * обрезана по слову с «…» перед хвостом; основа — строка или [полная, краткая…]. занятые — Set уже выданных: повтор — к основе добавляется уточнение (номер).
 */
export function титул60(основа, хвост, занятые, уточнение = '') {
  // основа — строка или варианты от полного к краткому: берётся первый, что помещается с хвостом.
  const варианты = [основа].flat().map(чисто);
  основа = варианты.find((о) => длина(о + хвост) <= 60) ?? варианты[варианты.length - 1];
  const вар = (о) => (длина(о + хвост) <= 60 ? о + хвост : обрезать(о, 60 - длина(хвост)) + хвост);
  let т = вар(основа);
  if (занятые?.has(т) && уточнение) {
    const у = ` ${уточнение}`;
    т = обрезать(основа, 60 - длина(хвост) - длина(у)) + у + хвост;
  }
  if (занятые?.has(т)) throw new Error(`seo-sources: заголовок повторяется — «${т}»`);
  занятые?.add(т);
  return т;
}

/** Описание ≤ 160 знаков: до конца предложения, иначе по слову с «…». */
export function описание160(текст, предел = 158) {
  const т = чисто(текст);
  if (длина(т) <= предел) return т;
  const до = [...т].slice(0, предел).join('');
  const точка = Math.max(до.lastIndexOf('. '), до.lastIndexOf('। '), до.lastIndexOf('۔ '));
  if (точка > предел / 2) return до.slice(0, точка + 1);
  return обрезать(т, предел);
}

const ШРИФТ = /^AmiriQuran_400Regular\.[0-9a-f]{32}\.ttf$/;
/** @font-face шрифта Корана приложения (Amiri Quran, свой файл сборки — как на страницах сур). */
export function ШРИФТ_КОРАНА(папкаСборки) {
  const ф = fs.readdirSync(path.join(папкаСборки, 'assets')).find((и) => ШРИФТ.test(и));
  if (!ф) throw new Error('seo-sources: в сборке нет assets/AmiriQuran_400Regular.<md5>.ttf');
  return `@font-face{font-family:AQ;src:url(/assets/${ф}) format("truetype");font-display:swap}`;
}

/** Общие классы группы 3: Коран (ar), арабский источника (hd), перевод издания (hx), карточки, список, соседи. */
export const СТИЛЬ_ИСТОЧНИКОВ = `.ar{font-family:AQ,"Amiri Quran","Amiri",serif;font-size:1.6rem;line-height:2.2}
p.qa{text-align:center;margin:6px 0}.hd{font-family:"Noto Naskh Arabic","Amiri","Geeza Pro","Segoe UI","Noto Sans Arabic",serif;font-size:1.45rem;line-height:2;text-align:center;margin:6px 0}
.hx[lang=ur]{font-size:1.1rem;line-height:2}.src{font-size:.9rem;color:var(--т2)}.src a{overflow-wrap:anywhere}
.ps{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:18px 0}
ul.ln{list-style:none;padding:0;margin:0}ul.ln li{padding:8px 0;border-bottom:1px solid var(--г)}ul.ln a{text-decoration:none;font-weight:600}ul.ln small{display:block;color:var(--т2)}
.au audio{width:100%;max-width:420px}.pr{font-style:italic}
.hd.sm{font-size:1.15rem;line-height:1.9;margin:2px 0}span.hd,dt.hd,dd.hd{display:inline}ul.ln .hd.sm{margin-inline-start:6px}
dl.wm dt{display:block;font-weight:700;text-align:start}dl.wm dd{display:block;margin:0 0 8px;text-align:start}p.hd.sm{text-align:start}
h1.hh{font-size:1.4rem;text-align:start}.nm{font-size:2.6rem;line-height:1.6}`;
