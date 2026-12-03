/**
 * SEO-страницы «Время намаза» по городам: /<язык>/namaz/<город> и список городов /<язык>/namaz/ (scripts/seo-pages.mjs).
 *
 * Владелец 02.12.2026: «Да, начинай SEO с намаза и сур»; образец — sajda.com / azan.kz: карточка «сегодня» с отсчётом до
 * следующего намаза, кибла (градусы и расстояние), H1 и короткое вступление, выбор асра (ханафитский / шафиитский),
 * таблица на месяц с печатью и подсветкой сегодняшнего дня, полоса «Открыть в AI Ustaz — бесплатно, без рекламы», FAQ.
 *
 * Ведущий 02.12.2026 (перед выкладкой):
 *  - КЗ/УЗ — официальные таблицы ДУМК/УМУз, как в приложении (src/prayer/official.ts, тот же GET /api/prayer/official
 *    по id пункта — пунктОфициальный): ответы кэшируются в app/.seo-cache/prayer-official/ (не в git), проверяются
 *    разобратьТаблицу; «Как считаем» — тексты экрана PrayerTimesScreen официальноТаблица/официальноПравило.
 *    Шафиитский аср — как в приложении: весь день — свой расчёт (данные «c»).
 *    Ревью 02.12.2026: таблица КЗ/УЗ не подменяется расчётом молча — нет таблицы, не разобралась или кэш старше 12 ч и
 *    сервер не ответил — ОШИБКА СБОРКИ. MUGALIM_SEO_OFFICIAL=on (по умолчанию) — кэш свежее 12 ч или сервер; cache —
 *    только кэш любой давности (тесты без сети), нет — ошибка; off — явно без таблиц, КЗ/УЗ по расчёту.
 *    MUGALIM_SEO_OFFICIAL_URL — другой сервер.
 *  - Подписи на странице (ревью 02.12.2026) — свои, без «вашей страны»: карточка нейтральна (картаОф/Св/Ов/Ст —
 *    «По официальным данным страны», «Расчёт по методу, принятому в стране (±1 мин)», «…по общепринятому стандарту»);
 *    вступление и FAQ — по статусу метода (методОф/Страна/Стандарт); ведомство — только в «Как считаем». Ведомство
 *    считает аср по-шафиитски (Диянет, Умм аль-Кура, Египет, JAKIM) — «±1 мин, кроме асра»: по умолчанию ханафитский.
 *  - Отсчёт — по абсолютным моментам (UTC): ночь перевода часов не сдвигает его на час (ревью 02.12.2026).
 *  - За пределами 13 месяцев данных — ни времени, ни таблицы: только плашка «устарело» и кнопка приложения.
 *  - Не зависеть от ежедневной пересборки: в title, description и FAQ — ни одного сегодняшнего времени; на странице —
 *    13 месяцев времени с месяца сборки, встроенный скрипт сам берёт «сегодня» и строит таблицу текущего месяца; плашка
 *    «устарело» — только за пределами этих 13 месяцев.
 *  - Хиджры нет: решение владельца 19.11.2026 (src/prayer/day.ts) — «хиджру не показываем (до дат ДУМК)».
 *
 * Расчёт — тот же код, что приложение (src/prayer/times.ts временаДня, методы стран — src/prayer/methods.ts). Места —
 * только свои данные приложения: РК и УЗ — src/prayer/places-*.json, мир — public/prayer (GeoNames). Кибла —
 * src/qibla/qibla.ts. Аср по умолчанию — ханафитский (линия проекта, как в приложении); шафиитский — переключателем.
 * Блок «Как считаем» — с плашкой «Черновик — проверяет устаз», как в приложении (правило 11); ведомство названо только
 * там (владелец 28.11.2026).
 *
 * Встроенный скрипт — один на все страницы (одинаковый sha256 в CSP): данные — <script type="application/json" id="d">.
 * Без запросов в сеть и без хранения.
 *
 * Контракт: страницыНамаза({ вид, сейчас }) → { страницы, блокХаба(язык), предупреждения, города } (города — для таблицы
 *   киблы группы 3: [{ язык, slug, имя, путь, страна, кибла: { г, румб, км } | null }]);
 *   загрузитьОфициальное(src, id, год) → сырой ответ сервера (проверенный); null — только при MUGALIM_SEO_OFFICIAL=off;
 *     нет таблицы — бросает ошибку; ФАЙЛ_КЭША(src, id, год);
 *   МЕСЯЦЕВ = 13; КОЛОНКИ.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ТЕКСТЫ, подставить } from './seo-texts.mjs';
import { ГОРОДА_ЯЗЫКА, ИМЕНА_KZ_UZ, МИР } from './seo-cities.mjs';
import { адрес, экр, оболочка, ссылкаПриложения, jsonВHtml } from './seo-shell.mjs';
import { установитьТаблицыЯзыков } from './node-tables.mjs';

const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Intl: цифры — западные во всех языках (как src/i18n/languages.ts ЛОКАЛЬ_INTL). */
const ЛОКАЛЬ = { ru: 'ru', kk: 'kk', uz: 'uz-Latn', en: 'en', ar: 'ar-u-nu-latn', tr: 'tr', id: 'id', ur: 'ur-u-nu-latn', bn: 'bn-u-nu-latn' };
const ИМЕНА_ПОПРАВОК = {
  ru: { fajr: 'фаджр', sunrise: 'восход', dhuhr: 'зухр', asr: 'аср', maghrib: 'магриб', isha: 'иша' },
  kk: { fajr: 'таң', sunrise: 'күн шығуы', dhuhr: 'бесін', asr: 'екінті', maghrib: 'ақшам', isha: 'құптан' },
  uz: { fajr: 'bomdod', sunrise: 'quyosh chiqishi', dhuhr: 'peshin', asr: 'asr', maghrib: 'shom', isha: 'xufton' },
  en: { fajr: 'Fajr', sunrise: 'sunrise', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' },
  ar: { fajr: 'الفجر', sunrise: 'الشروق', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' },
  tr: { fajr: 'imsak', sunrise: 'güneş', dhuhr: 'öğle', asr: 'ikindi', maghrib: 'akşam', isha: 'yatsı' },
  id: { fajr: 'Subuh', sunrise: 'terbit', dhuhr: 'Zuhur', asr: 'Asar', maghrib: 'Magrib', isha: 'Isya' },
  ur: { fajr: 'فجر', sunrise: 'طلوع آفتاب', dhuhr: 'ظہر', asr: 'عصر', maghrib: 'مغرب', isha: 'عشاء' },
};
/** Колонки данных: минуты от местной полуночи (иша после полуночи — больше 1440). */
export const КОЛОНКИ = ['fajr', 'sunrise', 'dhuhr', 'asrH', 'asrS', 'maghrib', 'isha'];
/** Сколько месяцев времени на странице, начиная с месяца сборки. */
export const МЕСЯЦЕВ = 13;
const КЭШ_ОФИЦИАЛЬНЫХ = path.join(корень, '.seo-cache', 'prayer-official');
export const ФАЙЛ_КЭША = (src, id, год) => path.join(КЭШ_ОФИЦИАЛЬНЫХ, `${src}-${id}-${год}.json`);
const СВЕЖЕСТЬ_ЧАСОВ = 12;
let последнийЗапрос = 0;

/**
 * Годовая таблица ведомства — как телефон (prayer/officialStore.ts): GET /api/prayer/official?src&place&year, проверка
 * разобратьТаблицу. Кэш свежее 12 ч — без запроса; старше — запрос, сервер не ответил или ответ не прошёл проверку —
 * ошибка (ревью 02.12.2026: устаревшую таблицу молча не берём). MUGALIM_SEO_OFFICIAL=cache — кэш любой давности, без
 * сети; off — null (страница по расчёту).
 */
export async function загрузитьОфициальное(src, id, год) {
  const { разобратьТаблицу } = await import('../src/prayer/official.ts');
  const режим = (process.env.MUGALIM_SEO_OFFICIAL ?? 'on').trim();
  if (!['on', 'cache', 'off'].includes(режим)) throw new Error(`MUGALIM_SEO_OFFICIAL: on, cache или off, а не «${режим}»`);
  if (режим === 'off') return null;
  const файл = ФАЙЛ_КЭША(src, id, год);
  let сырые = null;
  try {
    сырые = JSON.parse(fs.readFileSync(файл, 'utf8'));
    if (!разобратьТаблицу(сырые, src, id, год)) сырые = null;
  } catch {
    сырые = null;
  }
  const свежий = сырые && Date.now() - fs.statSync(файл).mtimeMs < СВЕЖЕСТЬ_ЧАСОВ * 3_600_000;
  const отказ = (почему) =>
    new Error(
      `официальная таблица ${src}/${id}/${год}: ${почему}. Страницы КЗ/УЗ без таблицы ведомства не собираются; ` +
        'расчёт вместо таблицы — только явно: MUGALIM_SEO_OFFICIAL=off',
    );
  if (свежий) return сырые;
  if (режим === 'cache') {
    if (сырые) return сырые;
    throw отказ('нет в кэше app/.seo-cache (MUGALIM_SEO_OFFICIAL=cache)');
  }
  const база = (process.env.MUGALIM_SEO_OFFICIAL_URL ?? 'https://aiustaz.pro').replace(/\/$/, '');
  let причина;
  try {
    // Сервер пускает 60 запросов в минуту с адреса (server/prayer.py): не чаще раза в 1,1 с; 429 — ждём и повторяем.
    let о;
    for (let попытка = 0; ; попытка++) {
      const ждать = последнийЗапрос + 1100 - Date.now();
      if (ждать > 0) await new Promise((r) => setTimeout(r, ждать));
      последнийЗапрос = Date.now();
      о = await fetch(`${база}/api/prayer/official?src=${src}&place=${encodeURIComponent(id)}&year=${год}`, { signal: AbortSignal.timeout(20_000), headers: { accept: 'application/json' } });
      if (о.status !== 429 || попытка >= 3) break;
      const сек = Math.min(Number(о.headers.get('retry-after')) || 30, 65);
      await new Promise((r) => setTimeout(r, сек * 1000));
    }
    const д = о.ok ? await о.json().catch(() => null) : null;
    if (д && разобратьТаблицу(д, src, id, год)) {
      fs.mkdirSync(КЭШ_ОФИЦИАЛЬНЫХ, { recursive: true });
      fs.writeFileSync(файл, JSON.stringify(д));
      return д;
    }
    причина = о.ok ? 'ответ сервера не прошёл разобратьТаблицу' : `HTTP ${о.status}`;
  } catch (е) {
    причина = `сервер не ответил (${е.cause?.code ?? е.message})`;
  }
  throw отказ(`${причина}${сырые ? '; кэш старше 12 ч — не берём' : ''}`);
}

/** Тексты «Как считаем» для официальной таблицы — дословно из приложения (ru, kk, uz, en — PrayerTimesScreen.tsx; ar, tr,
 * id, ur, bn — словари lang-*.json «screens/PrayerTimesScreen»). */
function текстыОфициального() {
  const исх = fs.readFileSync(path.join(корень, 'src/screens/PrayerTimesScreen.tsx'), 'utf8');
  const итог = {};
  for (const ключ of ['официальноТаблица', 'официальноПравило']) {
    const найдено = [...исх.matchAll(new RegExp(`\\n\\s+${ключ}:\\s*\\n?\\s*(?:'((?:[^'\\\\]|\\\\.)*)'|"((?:[^"\\\\]|\\\\.)*)")`, 'g'))].map((м) => (м[1] ?? м[2]).replace(/\\(.)/g, '$1'));
    if (найдено.length !== 4) throw new Error(`seo-prayer: ${ключ} в PrayerTimesScreen.tsx — ${найдено.length} вместо 4 (ru, kk, uz, en)`);
    ['ru', 'kk', 'uz', 'en'].forEach((я, i) => ((итог[я] ??= {})[ключ] = найдено[i]));
    for (const я of ['ar', 'tr', 'id', 'ur', 'bn']) {
      const с = JSON.parse(fs.readFileSync(path.join(корень, `src/i18n/locales/lang-${я}.json`), 'utf8')).словари?.['screens/PrayerTimesScreen']?.[ключ];
      if (typeof с !== 'string') throw new Error(`seo-prayer: нет ${ключ} в lang-${я}.json`);
      (итог[я] ??= {})[ключ] = с;
    }
  }
  // Проверка, что языки не перепутаны: в каждом — имя ведомства на своём языке (как ВЕДОМСТВО_ОФИЦИАЛЬНОЕ).
  const метки = { ru: 'ДУМК', kk: 'ҚМДБ', uz: 'QMDB', en: 'SAMK' };
  for (const [я, м] of Object.entries(метки)) if (!итог[я].официальноТаблица.includes(м)) throw new Error(`seo-prayer: официальноТаблица ${я} без «${м}» — порядок языков в PrayerTimesScreen.tsx?`);
  return итог;
}

/**
 * Встроенный скрипт страниц намаза — ОДИН текст на все страницы (хэш в CSP). Данные — #d: z пояс, s первый день данных,
 * t строки [КОЛОНКИ] (официальная таблица или расчёт; сжаты: сжатьСтроки — разности с предыдущим днём подряд), c — расчёт целиком (только у официальных: шафиитский аср — весь
 * день расчётом, как в приложении) или 0, q/w/W/g шаблоны дат (шаблоныДат — без Intl с локалью в браузере), n имена 6 времён, x шаблоны отсчёта [строка, ч+м, м],
 * m заголовки таблицы по месяцам (МЕСЯЦЕВ), o — официальная таблица { src, id, годы, sha } или 0, k страна.
 * Каждые 30 с: «сегодня» в поясе города → карточка, дата, отсчёт; таблица текущего месяца (перестраивается при смене
 * месяца и асра), подсветка строки; нет строки на сегодня — класс old на body: карточка и таблица (.dz) скрыты, видна
 * плашка «устарело» и кнопка приложения. Отсчёт — по моментам UTC: I(полночь UTC дня, минуты) = момент времени, со
 * смещением пояса на 12:00 UTC этого дня (так же считаны минуты в данных), поэтому ночь перевода часов его не сдвигает.
 */
export const СКРИПТ = `(function(){var e=document.getElementById('d');if(!e)return;var D=JSON.parse(e.textContent),B=document.body,C=['fajr','sunrise','dhuhr','asrH','asrS','maghrib','isha'],K='';
function X(a){if(!a)return 0;var r=[],p=[0,0,0,0,0,0,0];for(var i=0;i+7<=a.length;i+=7){p=p.map(function(v,j){return v+a[i+j]});r.push(p)}return r}D.t=X(D.t);D.c=X(D.c);
function P(x){var o={};new Intl.DateTimeFormat('en-US',{timeZone:D.z,hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).formatToParts(new Date(x)).forEach(function(p){o[p.type]=p.value});return o}
function U(d){var a=d.split('-');return Date.UTC(+a[0],a[1]-1,+a[2])}
function I(x,v){var n=x+432e5,o=P(n);return x+v*6e4-(Date.UTC(+o.year,o.month-1,+o.day,+o.hour%24,+o.minute)-Math.floor(n/6e4)*6e4)}
function Y(x){return new Date(x).toISOString().slice(0,10)}
function M(m){m=((m%1440)+1440)%1440;var h=Math.floor(m/60),n=m%60;return(h<10?'0':'')+h+':'+(n<10?'0':'')+n}
function F(t,v){return t.replace(/\\{([^{}]+)\\}/g,function(_,k){return v[k]})}
function Q(n,x){var d=new Date(x),y=d.getUTCFullYear();return F(D.q[n],{w:(n?D.W:D.w)[d.getUTCDay()],d:d.getUTCDate(),m:D.g[(y-+D.s.slice(0,4))*12+d.getUTCMonth()-(+D.s.slice(5,7)-1)],y:y})}
function S(i,t){var x=document.getElementById(i);if(x)x.textContent=t}
function E(n,c,t){var x=document.createElement(n);if(c)x.className=c;if(t!=null)x.textContent=t;return x}
function R(sh,i0){var tb=document.getElementById('tb');if(!tb)return;var ym=Y(U(D.s)+i0*864e5).slice(0,7),k=ym+(sh?'s':'h');if(k===K)return;K=k;
S('mh',D.m[(+ym.slice(0,4)-+D.s.slice(0,4))*12+(+ym.slice(5,7))-(+D.s.slice(5,7))]||'');var A=sh&&D.c?D.c:D.t;
while(tb.firstChild)tb.removeChild(tb.firstChild);
for(var x=U(ym+'-01');Y(x).slice(0,7)===ym;x+=864e5){var r=A[Math.round((x-U(D.s))/864e5)];if(!r)continue;var tr=E('tr');tr.id='r-'+Y(x);tr.appendChild(E('td','',Q(0,x)));
[0,1,2,3,5,6].forEach(function(j){var td=E('td');if(j===3){td.appendChild(E('span','ah',M(r[3])));td.appendChild(E('span','as',M(r[4])))}else td.textContent=M(r[j]);tr.appendChild(td)});tb.appendChild(tr)}}
function T(){var t=Date.now(),o=P(t),day=o.year+'-'+o.month+'-'+o.day,x=U(day),i=Math.round((x-U(D.s))/864e5),sh=B.classList.contains('sh'),A=sh&&D.c?D.c:D.t,r=A[i],st=document.getElementById('st'),nx=document.getElementById('nx');
B.classList.toggle('old',!r);if(st)st.hidden=!!r;if(!r){if(nx)nx.hidden=true;return}
C.forEach(function(k,j){S('t-'+k,M(r[j]))});S('oS',M(r[4]));S('oH',M(r[3]));
S('dg',Q(1,U(day)));
R(sh,i);var q=document.querySelectorAll('tr.td');for(var j=0;j<q.length;j++)q[j].className='';var w=document.getElementById('r-'+day);if(w)w.className='td';
var L=[[0,0],[2,2],[3,sh?4:3],[4,5],[5,6]],k=-1,m=0;
for(j=0;j<L.length;j++){var y=I(x,r[L[j][1]]);if(y>t){k=L[j][0];m=Math.ceil((y-t)/6e4);break}}
if(k<0){var r2=A[i+1];if(!r2){if(nx)nx.hidden=true;return}k=0;m=Math.ceil((I(x+864e5,r2[0])-t)/6e4)}
var h=Math.floor(m/60),mm=m%60;S('nx',F(D.x[0],{'намаз':D.n[k],'через':h?F(D.x[1],{'ч':h,'м':mm}):F(D.x[2],{'м':mm})}));if(nx)nx.hidden=false}
function A(s){B.classList.toggle('sh',s);var a=document.getElementById('ah'),b=document.getElementById('as');if(a)a.setAttribute('aria-pressed',String(!s));if(b)b.setAttribute('aria-pressed',String(s));T()}
var a=document.getElementById('ah'),b=document.getElementById('as'),p=document.getElementById('pr');if(a)a.onclick=function(){A(false)};if(b)b.onclick=function(){A(true)};if(p)p.onclick=function(){window.print()};
T();setInterval(T,30000)})()`;

/** Десятичный разделитель языка — один на странице (углы, координаты): запятая — ru, kk, uz, tr, id; точка — остальные. */
export const дробь = (ч, я) => (['ru', 'kk', 'uz', 'tr', 'id'].includes(я) ? String(ч).replace('.', ',') : String(ч));

/** Официальный текст на два года (диапазон 13 месяцев): ru «на 2026–2027 годы», uz «2026–2027-yillar», tr «yılları». */
export function годыВТексте(шаблон, я, лет) {
  if (лет < 2) return шаблон;
  const замена = { ru: ['{год} год', '{год} годы'], uz: ['{год}-yil', '{год}-yillar'], tr: ['{год} yılı', '{год} yılları'] }[я];
  return замена ? шаблон.replace(замена[0], замена[1]) : шаблон;
}

/** Строки по 7 минут → плоский список разностей с предыдущей строкой (первая — от нуля): ≈ вдвое короче JSON. */
export const сжатьСтроки = (строки) => строки.flatMap((r, i) => r.map((в, j) => в - (i ? строки[i - 1][j] : 0)));
export const разжатьСтроки = (плоско) => {
  const итог = [];
  for (let i = 0; i + 7 <= плоско.length; i += 7) итог.push(плоско.slice(i, i + 7).map((в, j) => в + (итог.length ? итог[итог.length - 1][j] : 0)));
  return итог;
};

const мин = (с) => {
  const [ч, м] = с.split(':').map(Number);
  return ч * 60 + м;
};

export async function страницыНамаза({ вид, сейчас }) {
  await установитьТаблицыЯзыков();
  const { временаДня } = await import('../src/prayer/times.ts');
  const { методСтраны, поправкиМетода, подписьМетода } = await import('../src/prayer/methods.ts');
  const режимТаблиц = (process.env.MUGALIM_SEO_OFFICIAL ?? 'on').trim();
  const { деньРК, чч_мм, смещениеПояса, подписьСмещения, сдвигДня, НАЗВАНИЯ } = await import('../src/prayer/day.ts');
  const { пунктОфициальный, разобратьТаблицу } = await import('../src/prayer/official.ts');
  const ОФИЦИАЛЬНО = текстыОфициального();
  const предупреждения = [];
  const { разобратьМеста, названиеМеста } = await import('../src/prayer/places.ts');
  const { разобратьИндекс, разобратьШард, найтиВМире, названиеСтраны } = await import('../src/prayer/world.ts');
  const { ФАЙЛЫ_МЕСТ } = await import('../src/prayer/world.generated.ts');
  const { направлениеКиблы, расстояниеДоКаабыКм, румб } = await import('../src/qibla/qibla.ts');

  // ── места ──
  const чит = (ф) => JSON.parse(fs.readFileSync(ф, 'utf8'));
  const свои = [...разобратьМеста(чит(path.join(корень, 'src/prayer/places-kz.json'))), ...разобратьМеста(чит(path.join(корень, 'src/prayer/places-uz.json')))];
  const индекс = разобратьИндекс(чит(path.join(корень, 'public', ФАЙЛЫ_МЕСТ.мир)));
  if (!индекс) throw new Error('seo-prayer: индекс мира не разобран');
  const шарды = {};
  const шард = (п) => (шарды[п] ??= индекс.шарды[п] ? разобратьШард(индекс, п, чит(path.join(корень, 'public/prayer', индекс.шарды[п]))) : null);
  const места = {};
  const место = (slug) => {
    if (места[slug]) return места[slug];
    let м = свои.find((с) => с.id === slug);
    if (!м) {
      const мир = МИР[slug];
      if (!мир) throw new Error(`seo-prayer: город «${slug}» — нет ни в списках РК/УЗ, ни в МИР (seo-cities.mjs)`);
      const найдено = найтиВМире(индекс, мир.en, шард, 50).места.filter((x) => x.страна === мир.страна && x.en === мир.en);
      if (!найдено.length) throw new Error(`seo-prayer: «${мир.en}» (${мир.страна}) нет в данных мира`);
      м = найдено.sort((а, б) => (б.население ?? 0) - (а.население ?? 0))[0];
    }
    return (места[slug] = м);
  };
  const имяГорода = (slug, я) => {
    const мир = МИР[slug];
    if (мир) {
      const и = мир.имена[я];
      if (!и) throw new Error(`seo-prayer: нет названия «${slug}» на ${я} (seo-cities.mjs МИР)`);
      return и;
    }
    if (ИМЕНА_KZ_UZ[slug]?.[я]) return ИМЕНА_KZ_UZ[slug][я];
    if (!['ru', 'kk', 'uz'].includes(я)) throw new Error(`seo-prayer: нет названия «${slug}» на ${я} (seo-cities.mjs ИМЕНА_KZ_UZ)`);
    return названиеМеста(место(slug), я);
  };

  // ── время: МЕСЯЦЕВ месяцев с месяца сборки; КЗ/УЗ — официальная таблица (оба года), иначе расчёт ──
  const расчёты = {};
  const мин_ = (в) => мин(в);
  const рассчитать = async (slug) => {
    if (расчёты[slug]) return расчёты[slug];
    const м = место(slug);
    const точка = { широта: м.широта, долгота: м.долгота };
    const сегодня = деньРК(сейчас, м.пояс);
    const [г, мес] = сегодня.split('-').map(Number);
    const первый = `${г}-${String(мес).padStart(2, '0')}-01`;
    const конец = new Date(Date.UTC(г, мес - 1 + МЕСЯЦЕВ, 0)).toISOString().slice(0, 10);
    // Официальная таблица: пункт — как в приложении (свои места РК/УЗ — по id), годы — все годы диапазона.
    const свой = свои.some((с) => с.id === м.id);
    const пункт = свой ? пунктОфициальный({ id: м.id, вид: 'место', страна: м.страна }) : null;
    let официальная = null;
    if (пункт) {
      const годы = [...new Set([первый.slice(0, 4), конец.slice(0, 4)])].map(Number);
      const таблицы = [];
      for (const год of годы) {
        const сырые = await загрузитьОфициальное(пункт.src, пункт.id, год);
        const т = сырые && разобратьТаблицу(сырые, пункт.src, пункт.id, год);
        if (!т) {
          // Без таблицы — только явное MUGALIM_SEO_OFFICIAL=off (загрузитьОфициальное иначе уже бросило ошибку).
          if (режимТаблиц !== 'off') throw new Error(`seo-prayer: ${slug} — нет официальной таблицы ${пункт.src}/${пункт.id}/${год}`);
          таблицы.length = 0;
          предупреждения.push(`${slug}: MUGALIM_SEO_OFFICIAL=off — страница КЗ/УЗ по расчёту, без таблицы ведомства`);
          break;
        }
        таблицы.push(т);
      }
      if (таблицы.length === годы.length) официальная = { src: пункт.src, id: пункт.id, таблицы };
    }
    const строкаТаблицы = (д) => {
      const т = официальная.таблицы.find((x) => x.год === Number(д.slice(0, 4)));
      const н = Math.round((Date.parse(д) - Date.UTC(т.год, 0, 1)) / 86_400_000);
      const с = т.дни[н];
      const м6 = с.map(мин_);
      if (м6[5] < м6[4]) м6[5] += 1440; // иша после полуночи (как временаИзТаблицы)
      return { м6, с };
    };
    const дни = [];
    for (let д = первый; д <= конец; д = сдвигДня(д, 1)) {
      const х = временаДня(точка, д, { страна: м.страна, мазхаб: 'hanafi' });
      const ш = временаДня(точка, д, { страна: м.страна, мазхаб: 'shafi' });
      const [y, mo, da] = д.split('-').map(Number);
      const полночь = Date.UTC(y, mo - 1, da) - смещениеПояса(м.пояс, Date.UTC(y, mo - 1, da, 12)) * 60_000;
      const м_ = (мс) => Math.round((мс - полночь) / 60_000);
      const расчёт = [м_(х.fajr), м_(х.sunrise), м_(х.dhuhr), м_(х.asr), м_(ш.asr), м_(х.maghrib), м_(х.isha)];
      const текстРасчёта = [х.fajr, х.sunrise, х.dhuhr, х.asr, ш.asr, х.maghrib, х.isha].map((мс) => чч_мм(мс, м.пояс));
      // Сверка: минуты в данных скрипта дают то же время, что приложение (чч_мм).
      расчёт.forEach((в, i) => {
        if (((в % 1440) + 1440) % 1440 !== мин(текстРасчёта[i])) throw new Error(`seo-prayer: ${slug} ${д} ${КОЛОНКИ[i]}: ${в} ≠ ${текстРасчёта[i]}`);
      });
      let строка = расчёт;
      if (официальная) {
        const { м6 } = строкаТаблицы(д);
        строка = [м6[0], м6[1], м6[2], м6[3], расчёт[4], м6[4], м6[5]];
      }
      дни.push({ день: д, строка, расчёт });
    }
    return (расчёты[slug] = { м, сегодня, первый, дни, официальная });
  };

  const датаГ = (день, я) => new Intl.DateTimeFormat(ЛОКАЛЬ[я], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.parse(день) + 43_200_000));
  // Месяц внутри фразы: в ru, kk, uz — со строчной (Intl даёт kk «Желтоқсан», uz «Dekabr»); uz с годом — «2026-yil
  // dekabr» (Intl даёт «dekabr, 2026», а «dekabr, 2026 oyi» по-узбекски не читается).
  const месяц = (день, я, сГодом) => {
    const д = new Date(Date.parse(день) + 43_200_000);
    const ф = (о) => new Intl.DateTimeFormat(ЛОКАЛЬ[я], { ...о, timeZone: 'UTC' }).format(д);
    if (я === 'uz' && сГодом) return `${ф({ year: 'numeric' }).replace(/\D/g, '')}-yil ${ф({ month: 'long' }).toLocaleLowerCase('uz')}`;
    const с = ф({ month: 'long', ...(сГодом ? { year: 'numeric' } : {}) });
    return ['ru', 'kk', 'uz'].includes(я) ? с.toLocaleLowerCase(ЛОКАЛЬ[я]) : с;
  };
  /** «в. д..», «daq..» — сокращение в конце фразы уже с точкой: вторую не ставим. */
  const однаТочка = (с) => с.replace(/(?<!\.)\.\.(?!\.)/g, '.');
  const деньТаблицы = (день, я) => new Intl.DateTimeFormat(ЛОКАЛЬ[я], { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(Date.parse(день) + 43_200_000));
  const имяВремени = (к, я) => НАЗВАНИЯ[к][я];

  /**
   * Даты в браузере — по шаблонам сборки, без Intl с локалью: в браузере может не быть данных локали (Chromium без
   * полного ICU даёт для kk «2026 M12 3, Thu»). Шаблон — части Intl сборки: {w} день недели, {d} число, {m} месяц,
   * {y} год. Сверяется со строкой Intl на каждый день данных — расхождение останавливает сборку.
   */
  const шаблоныДат = (я, дни) => {
    const полн = { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' };
    const кор = { weekday: 'short', day: 'numeric', timeZone: 'UTC' };
    const ЗАМЕНА = { weekday: '{w}', day: '{d}', month: '{m}', year: '{y}' };
    const части = (о, д) => new Intl.DateTimeFormat(ЛОКАЛЬ[я], о).formatToParts(д);
    // Шаблон строится по строке format() (её же видит статика), а части — из formatToParts: в node format() и
    // formatToParts расходятся в пробелах (kk: «2026 ж.» — U+202F против обычного пробела).
    const шаблон = (о, д) => {
      const строка = new Intl.DateTimeFormat(ЛОКАЛЬ[я], о).format(д);
      let итог = '';
      let поз = 0;
      for (const ч of части(о, д)) {
        if (ч.type === 'literal') continue;
        if (!ЗАМЕНА[ч.type]) throw new Error(`seo-prayer: часть даты ${ч.type} (${я})`);
        const где = строка.indexOf(ч.value, поз);
        if (где < 0) throw new Error(`seo-prayer: «${ч.value}» нет в «${строка}» (${я})`);
        итог += строка.slice(поз, где) + ЗАМЕНА[ч.type];
        поз = где + ч.value.length;
      }
      итог += строка.slice(поз);
      if (/[{}]/.test(итог.replace(/\{[wdmy]\}/g, ''))) throw new Error(`seo-prayer: фигурная скобка в дате ${я}`);
      return итог;
    };
    const образец = new Date(Date.parse(дни[0]) + 43_200_000);
    const q = [шаблон(кор, образец), шаблон(полн, образец)];
    const неделя = (о) => Array.from({ length: 7 }, (_, k) => части(о, new Date(Date.UTC(2026, 10, 1 + k, 12))).find((ч) => ч.type === 'weekday').value); // 01.11.2026 — воскресенье (getUTCDay 0)
    const w = неделя(кор);
    const W = неделя(полн);
    const [г0, м0] = дни[0].split('-').map(Number);
    const g = Array.from({ length: МЕСЯЦЕВ }, (_, k) => части(полн, new Date(Date.UTC(г0, м0 - 1 + k, 15, 12))).find((ч) => ч.type === 'month').value);
    const собрать = (n, день) => {
      const д = new Date(Date.parse(день) + 43_200_000);
      const мi = (д.getUTCFullYear() - г0) * 12 + д.getUTCMonth() - (м0 - 1);
      return q[n].replace(/\{([wdmy])\}/g, (_, к) => ({ w: (n ? W : w)[д.getUTCDay()], d: д.getUTCDate(), m: g[мi], y: д.getUTCFullYear() })[к]);
    };
    for (const день of дни) {
      if (собрать(0, день) !== деньТаблицы(день, я)) throw new Error(`seo-prayer: шаблон дня таблицы ${я} ${день}: «${собрать(0, день)}» ≠ «${деньТаблицы(день, я)}»`);
      if (собрать(1, день) !== датаГ(день, я)) throw new Error(`seo-prayer: шаблон даты ${я} ${день}: ${JSON.stringify(собрать(1, день))} ≠ ${JSON.stringify(датаГ(день, я))}`);
    }
    return { q, w, W, g };
  };

  /** «Как считаем»: «{подпись}. Фаджр — …» — подпись как в приложении (подписьМетода без хвоста точности: имя ведомства
   * в нужном падеже), аср — переданный (ханафитский; на официальных — шафиитский, под переключателем). */
  function описаниеМетода(метод, я, широта, аср) {
    const т = ТЕКСТЫ[я];
    const п = поправкиМетода(метод, широта);
    const имена = ИМЕНА_ПОПРАВОК[я] ?? Object.fromEntries(Object.keys(НАЗВАНИЯ).map((к) => [к, имяВремени(к, я)]));
    const список = Object.entries(п)
      .filter(([, м]) => м !== 0)
      .map(([к, м]) => `${имена[к]} ${м > 0 ? '+' : '−'}${Math.abs(м)} ${т.мин}`)
      .join(', ');
    const иша =
      (typeof метод.иша === 'number' ? подставить(т.ишаУгол, { угол: дробь(метод.иша, я) }) : подставить(т.ишаМинуты, { минут: метод.иша.минут })) +
      (метод.ишаРамадан ? подставить(т.ишаРамадан, { минут: метод.ишаРамадан.минут }) : '');
    return подставить(т.метод, {
      подпись: подписьМетода({ ...метод, статус: 'стандарт' }, я),
      фаджр: дробь(метод.фаджр, я),
      иша,
      аср,
      поправки: список ? однаТочка(подставить(т.поправки, { список })) : '',
    });
  }

  const страницы = [];
  const блоки = {};
  // Кибла городов (группа 3, страница /<я>/qibla — таблица со ссылками на страницы городов): то же, что строка киблы здесь.
  const города = [];
  for (const [я, slugs] of Object.entries(ГОРОДА_ЯЗЫКА)) {
    const т = ТЕКСТЫ[я];
    const хаб = `${я}/namaz/`;
    const ссылкиГородов = slugs.map((s) => ({ s, имя: имяГорода(s, я), путь: `${я}/namaz/${s}` }));
    for (const { s: slug, имя: город, путь } of ссылкиГородов) {
      const р = await рассчитать(slug);
      const м = р.м;
      const метод = методСтраны(м.страна);
      const страна = названиеСтраны(м.страна, я);
      const иСегодня = р.дни.findIndex((д) => д.день === р.сегодня);
      const р0 = р.дни[иСегодня].строка;
      const чм = (в) => ((x) => `${String(Math.floor(x / 60)).padStart(2, '0')}:${String(x % 60).padStart(2, '0')}`)(((в % 1440) + 1440) % 1440);
      // Пояс: смещение на весь диапазон; если меняется (летнее время) — оба: «UTC+1 / UTC+2».
      const смещения = [...new Set(р.дни.map((д) => подписьСмещения(смещениеПояса(м.пояс, Date.parse(д.день) + 43_200_000))))];
      const смещение = смещения.join(' / ');
      const км = Math.round(расстояниеДоКаабыКм(м.широта, м.долгота));
      const кибла = км >= 50 ? { г: Math.round(направлениеКиблы(м.широта, м.долгота)), румб: румб(направлениеКиблы(м.широта, м.долгота), я), км: км.toLocaleString(ЛОКАЛЬ[я]) } : null;
      города.push({ язык: я, slug, имя: город, путь, страна, кибла });
      const методТекст = описаниеМетода(метод, я, м.широта, т.асрПоХ);
      const точность = метод.точность ?? 1;
      // Ведомство считает аср по-шафиитски, а по умолчанию показан ханафитский: «±1 мин» — кроме асра (ревью 02.12.2026).
      const асрВедомстваИной = метод.мазхаб === 'shafi';
      const статус =
        метод.статус === 'сверено'
          ? подставить(асрВедомстваИной ? т.свереноКромеАсра : т.сверено, { мин: точность, шафии: т.асрШ })
          : метод.статус === 'оценка' ? т.оценка : т.стандарт;
      const оф = р.официальная;
      const обновлено = оф ? оф.таблицы.map((x) => x.обновлено).sort().at(-1) : null;
      const датаОбновления = обновлено ? обновлено.split('-').reverse().join('.') : null;
      // Карточка — нейтрально, без ведомства и без «вашей страны» (ревью 02.12.2026; владелец 28.11.2026).
      const подписьРасчёта =
        метод.статус === 'сверено'
          ? асрВедомстваИной
            ? `<span class="ah">${экр(подставить(т.картаСвКромеАсра, { мин: точность }))}</span><span class="as">${экр(подставить(т.картаСв, { мин: точность }))}</span>`
            : экр(подставить(т.картаСв, { мин: точность }))
          : экр(метод.статус === 'оценка' ? т.картаОц : т.картаСт);
      if (оф && асрВедомстваИной) throw new Error(`seo-prayer: ${slug} — официальная таблица у ведомства с шафиитским асром: подписи не рассчитаны на это`);
      const подпись = оф ? `<span class="ah">${экр(подставить(т.картаОф, { дата: датаОбновления }))}</span><span class="as">${подписьРасчёта}</span>` : подписьРасчёта;
      // Вступление и FAQ — по статусу: официальные данные / метод, принятый в стране / стандарт (ревью 02.12.2026).
      const методФраза = оф ? т.методОф : метод.статус === 'стандарт' ? т.методСтандарт : т.методСтрана;
      const приложение = ссылкаПриложения(я, 'prayer', `namaz-${slug}`);
      const ячейка = (к) => (к === 'asr'
        ? `<span class="ah" id="t-asrH">${чм(р0[3])}</span><span class="as" id="t-asrS">${чм(р0[4])}</span>`
        : `<span id="t-${к}">${чм(р0[КОЛОНКИ.indexOf(к)])}</span>`);
      const сВременем = (шаблон, id, в) => {
        const [до, после] = шаблон.split('{время}');
        if (после === undefined) throw new Error(`seo-prayer: в «${шаблон}» нет {время}`);
        return `${экр(до)}<span id="${id}">${чм(в)}</span>${экр(после)}`;
      };
      const карточка =
        `<p class="k" id="st" hidden>${экр(т.устарело)}</p>` +
        `<section class="k ka dz" id="c"><p class="m"><b>${экр(т.сегодня)}</b> · <span id="dg">${экр(датаГ(р.сегодня, я))}</span></p><ul class="t6">` +
        ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'].map((к) => `<li${к === 'sunrise' ? ' class="sr"' : ''}><span>${экр(имяВремени(к, я))}</span><b>${ячейка(к)}</b></li>`).join('') +
        `</ul><p class="nx" id="nx" hidden></p>` +
        `<p class="m">${подпись}</p>` +
        (кибла ? `<p class="m">${экр(подставить(т.кибла, кибла))}</p>` : '') +
        `<div class="np ab" role="group" aria-label="${экр(т.асрВыбор)}"><span class="m">${экр(т.асрВыбор)}:</span>` +
        `<button type="button" class="btn btn2" id="ah" aria-pressed="true">${экр(т.асрХ)}</button><button type="button" class="btn btn2" id="as" aria-pressed="false">${экр(т.асрШ)}</button></div>` +
        `<p class="m"><span class="ah">${сВременем(т.асрДругой, 'oS', р0[4])}</span><span class="as">${сВременем(т.асрДругойХ, 'oH', р0[3])}</span></p>` +
        `</section>`;
      // Заголовки таблицы на все месяцы данных (скрипт берёт текущий).
      const заголовки = [];
      for (let i = 0; i < МЕСЯЦЕВ; i++) {
        const д = new Date(Date.UTC(Number(р.первый.slice(0, 4)), Number(р.первый.slice(5, 7)) - 1 + i, 1)).toISOString().slice(0, 10);
        заголовки.push(подставить(т.месяцH2, { месяц: месяц(д, я, true) }));
      }
      const месяцСборки = р.дни.filter((д) => д.день.slice(0, 7) === р.сегодня.slice(0, 7));
      const таблица =
        `<div class="dz"><h2 id="mh">${экр(заголовки[0])}</h2>` +
        `<p class="np"><button type="button" class="btn btn2" id="pr">${экр(т.печать)}</button></p>` +
        `<div class="tw"><table><thead><tr><th>${экр(т.дата)}</th>` +
        ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'].map((к) => `<th>${экр(имяВремени(к, я))}</th>`).join('') +
        `</tr></thead><tbody id="tb">` +
        месяцСборки
          .map(({ день, строка: с }) =>
            `<tr id="r-${день}"${день === р.сегодня ? ' class="td"' : ''}><td>${экр(деньТаблицы(день, я))}</td><td>${чм(с[0])}</td><td>${чм(с[1])}</td><td>${чм(с[2])}</td>` +
            `<td><span class="ah">${чм(с[3])}</span><span class="as">${чм(с[4])}</span></td><td>${чм(с[5])}</td><td>${чм(с[6])}</td></tr>`,
          )
          .join('') +
        `</tbody></table></div><p class="m">${экр(подставить(т.пояс, { смещение }))}</p></div>`;
      const сш = м.широта >= 0 ? т.с : т.ю;
      const вд = м.долгота >= 0 ? т.в : т.з;
      const годыТаблиц = оф ? [...new Set(оф.таблицы.map((x) => x.год))] : [];
      const как =
        `<section class="k"><h2>${экр(т.какH2)}</h2><span class="pl">${экр(т.черновик)}</span>` +
        (оф
          ? `<p>${экр(подставить(годыВТексте(ОФИЦИАЛЬНО[я][оф.таблицы[0].метод === 'rule' ? 'официальноПравило' : 'официальноТаблица'], я, годыТаблиц.length), {
              год: годыТаблиц.join('–'),
              пункт: '\u0000',
              дата: датаОбновления,
            })).replace('\u0000', `<span lang="${оф.src === 'umuz' ? 'uz-Cyrl' : 'kk'}">${экр(оф.таблицы[0].точка.name)}</span>`)}</p>` +
            // Расчёт — только при «Шафиитском» (ревью 02.12.2026): при ханафитском всё время — из таблицы ведомства.
            `<p>${экр(подставить(т.асрШРасчёт, { шафии: т.асрШ }))}</p><p class="as">${экр(описаниеМетода(метод, я, м.широта, т.асрПоШ))}</p>`
          : `<p>${экр(методТекст)}</p><p>${экр(статус)}</p><p>${экр(т.неТаблица)}</p>` + (['KZ', 'UZ'].includes(м.страна) ? `<p>${экр(т.официально)}</p>` : '')) +
        (Math.abs(м.широта) >= 45 ? `<p>${экр(т.высокие)}</p>` : '') +
        `<p class="m">${экр(однаТочка(подставить(т.место, { место: город, широта: дробь(Math.abs(м.широта).toFixed(2), я), сш, долгота: дробь(Math.abs(м.долгота).toFixed(2), я), вд })))} ${экр(т.источники)}</p></section>`;
      const вопросы = [
        // Без сегодняшних времён (ведущий 02.12.2026): ответ верен в любой день.
        [подставить(т.faq1В, { город }), т.faq1О],
        [подставить(т.faq2В, { город }), т.faq2О],
        ...(кибла ? [[подставить(т.faq3В, { город }), подставить(т.faq3О, кибла)]] : []),
        // Ответ нейтральный (владелец 28.11.2026: ведомство — только в «Как считаем»).
        [т.faq4В, подставить(т.faq4О, { метод: методФраза })],
      ];
      const faq =
        `<section><h2>${экр(т.faqH2)}</h2>` +
        вопросы.map(([в, о]) => `<details><summary>${экр(в)}</summary><p>${экр(о)}</p></details>`).join('') +
        `</section>`;
      const другие =
        `<section class="np"><h2>${экр(т.другиеГорода)}</h2><ul class="l">` +
        ссылкиГородов.filter((x) => x.s !== slug).map((x) => `<li><a href="${адрес(x.путь, вид)}">${экр(x.имя)}</a></li>`).join('') +
        `</ul></section>`;
      const тело =
        `<h1>${экр(подставить(т.нH1, { город }))}</h1>` +
        `<p>${экр(подставить(т.нВступление, { город, страна, метод: методФраза }))}</p>` +
        карточка +
        `<p class="np"><a class="btn" href="${экр(приложение)}">${экр(т.открыть)}</a></p>` +
        таблица + как + faq + другие;
      const данные = {
        z: м.пояс,
        s: р.первый,
        t: сжатьСтроки(р.дни.map((д) => д.строка)),
        c: оф ? сжатьСтроки(р.дни.map((д) => д.расчёт)) : 0,
        ...шаблоныДат(я, р.дни.map((д) => д.день)),
        n: ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'].map((к) => имяВремени(к, я)),
        x: [т.следующий, т.черезЧМ, т.черезМ],
        m: заголовки,
        o: оф ? { src: оф.src, id: оф.id, годы: оф.таблицы.map((x) => x.год), sha: оф.таблицы.map((x) => x.sha) } : 0,
        k: м.страна,
      };
      const альтернативы = Object.entries(ГОРОДА_ЯЗЫКА).filter(([, с]) => с.includes(slug)).map(([яз]) => ({ язык: яз, путь: `${яз}/namaz/${slug}` }));
      страницы.push({
        путь,
        язык: я,
        группа: `namaz/${slug}`,
        раздел: 'namaz',
        html: оболочка({
          язык: я, путь, вид,
          // Длинное название города (Усть-Каменогорск) — без « | AI Ustaz» (бренд — в description): title ≤ 60.
          титул: ((т_) => ([...т_].length > 60 ? т_.replace(/ \| AI Ustaz$/, '') : т_))(подставить(т.нТитул, { город })),
          описание: подставить(т.нОписание, { город }),
          крошки: [{ имя: 'AI Ustaz', путь: `${я}/` }, { имя: т.разделНамаз, путь: хаб }, { имя: город, путь }],
          тело,
          ld: [{
            '@context': 'https://schema.org',
            '@type': 'FAQPage',
            mainEntity: вопросы.map(([в, о]) => ({ '@type': 'Question', name: в, acceptedAnswer: { '@type': 'Answer', text: о } })),
          }],
          альтернативы,
          скрипт: СКРИПТ,
          данные: `<script type="application/json" id="d">${jsonВHtml(данные)}</script>`,
          стиль: СТИЛЬ_НАМАЗА,
          приложение,
        }),
      });
    }
    // Список городов языка /<я>/namaz/: по странам, в порядке списка.
    const поСтранам = new Map();
    for (const x of ссылкиГородов) {
      const к = место(x.s).страна;
      if (!поСтранам.has(к)) поСтранам.set(к, []);
      поСтранам.get(к).push(x);
    }
    const список = [...поСтранам].map(([к, гор]) =>
      `<h3>${экр(названиеСтраны(к, я))}</h3><ul class="l">` + гор.map((x) => `<li><a href="${адрес(x.путь, вид)}">${экр(x.имя)}</a></li>`).join('') + `</ul>`,
    ).join('');
    const описаниеСписка = подставить(т.нСписокОписание, { число: slugs.length });
    страницы.push({
      путь: хаб,
      язык: я,
      группа: 'namaz',
      раздел: 'namaz',
      html: оболочка({
        язык: я, путь: хаб, вид,
        титул: т.нСписокТитул,
        описание: описаниеСписка,
        крошки: [{ имя: 'AI Ustaz', путь: `${я}/` }, { имя: т.разделНамаз, путь: хаб }],
        тело: `<h1>${экр(т.хабГорода)}</h1><p>${экр(описаниеСписка)}</p><p class="np"><a class="btn" href="${экр(ссылкаПриложения(я, 'prayer', 'namaz'))}">${экр(т.открыть)}</a></p>${список}`,
        альтернативы: Object.keys(ГОРОДА_ЯЗЫКА).map((яз) => ({ язык: яз, путь: `${яз}/namaz/` })),
        приложение: ссылкаПриложения(я, 'prayer', 'namaz'),
      }),
    });
    блоки[я] = {
      хаб,
      заголовок: т.хабГорода,
      html: `<ul class="l">` + ссылкиГородов.map((x) => `<li><a href="${адрес(x.путь, вид)}">${экр(x.имя)}</a></li>`).join('') + `</ul>`,
    };
  }
  return { страницы, блокХаба: (я) => блоки[я] ?? null, предупреждения: [...new Set(предупреждения)], города };
}

const СТИЛЬ_НАМАЗА = `.old .dz{display:none}#st{font-weight:700}
.t6{list-style:none;margin:8px 0;padding:0;display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.t6 li{background:var(--п);border-radius:12px;padding:8px 10px;display:flex;flex-direction:column}.t6 li>span{font-size:.85rem;color:var(--т2)}.t6 li b{font-size:1.35rem;font-variant-numeric:tabular-nums}
.t6 .sr b{font-weight:500}.nx{background:var(--с);color:var(--ст);border-radius:10px;padding:8px 12px;font-weight:700;margin:8px 0}
.ab{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:10px 0 4px}.ab .btn{padding:6px 12px;font-size:.9rem}.ab .btn[aria-pressed=true]{background:var(--а);color:var(--ат)}
.as{display:none}.sh .ah{display:none}.sh .as{display:inline}.sh p.as{display:block}
.tw{overflow-x:auto}table{width:100%;border-collapse:collapse;font-size:.85rem;font-variant-numeric:tabular-nums;overflow-wrap:normal}td{white-space:nowrap}th,td{padding:5px 3px;text-align:center;border-bottom:1px solid var(--г)}th{font-weight:600;font-size:.75rem;color:var(--т2)}
td:first-child{text-align:start;white-space:nowrap}tr.td{background:var(--с);color:var(--ст);font-weight:700}
@media print{.tw{overflow:visible}tr.td{background:none}table{font-size:10pt}}`;
