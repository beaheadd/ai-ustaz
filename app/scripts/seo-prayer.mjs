/**
 * SEO-страницы «Время намаза» по городам: /<язык>/namaz/<город> и список городов /<язык>/namaz/ (scripts/seo-pages.mjs).
 *
 * Владелец 02.12.2026: «Да, начинай SEO с намаза и сур»; образец — sajda.com / azan.kz: карточка «сегодня» с отсчётом до
 * следующего намаза, кибла (градусы и расстояние), дата по григорианскому календарю и по хиджре, H1 и короткое
 * вступление, выбор асра (ханафитский / шафиитский), таблица на месяц с печатью и подсветкой сегодняшнего дня, время
 * сегодня в meta description, полоса «Открыть в AI Ustaz — бесплатно, без рекламы», FAQ (FAQPage).
 *
 * Время считает тот же код, что приложение (src/prayer/times.ts временаДня, методы стран — src/prayer/methods.ts),
 * при сборке, на текущий и следующий месяц. Места — только свои данные приложения: РК и УЗ — src/prayer/places-*.json,
 * мир — public/prayer (GeoNames). Кибла — src/qibla/qibla.ts. Официальные таблицы КЗ/УЗ (src/prayer/official.ts — с
 * сервера во время работы) при сборке недоступны: здесь свой расчёт, его точность названа в «Как считаем».
 * Аср по умолчанию — ханафитский (линия проекта, как в приложении); шафиитский — переключателем на странице.
 * Хиджра — Intl (календарь Умм аль-Кура) с оговоркой «может отличаться на день»; в приложении её пока нет
 * (src/prayer/day.ts: «хиджру не показываем»), поэтому — ПОКАЗАТЬ_ХИДЖРУ, выключается одной строкой.
 * Блок «Как считаем» — с плашкой «Черновик — проверяет устаз», как в приложении (правило 11).
 *
 * Встроенный скрипт — один на все страницы (одинаковый sha256 в CSP): берёт данные из <script type="application/json"
 * id="d">, находит «сегодня» в поясе города (страница могла быть собрана вчера), обновляет карточку, подсветку строки,
 * отсчёт и переключатель асра. Без запросов в сеть и без хранения.
 *
 * Контракт: страницыНамаза({ папкаСборки, вид, сейчас }) → { страницы, блокХаба(язык) }.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ТЕКСТЫ, подставить } from './seo-texts.mjs';
import { ГОРОДА_ЯЗЫКА, ИМЕНА_KZ_UZ, МИР } from './seo-cities.mjs';
import { адрес, экр, оболочка, ссылкаПриложения, jsonВHtml } from './seo-shell.mjs';
import { установитьТаблицыЯзыков } from './node-tables.mjs';

const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const ПОКАЗАТЬ_ХИДЖРУ = true;
/** Intl: цифры — западные во всех языках (как src/i18n/languages.ts ЛОКАЛЬ_INTL). */
const ЛОКАЛЬ = { ru: 'ru', kk: 'kk', uz: 'uz-Latn', en: 'en', ar: 'ar-u-nu-latn', tr: 'tr', id: 'id', ur: 'ur-u-nu-latn', bn: 'bn-u-nu-latn' };
const ЛОКАЛЬ_ХИДЖРЫ = (я) => (ЛОКАЛЬ[я].includes('-u-') ? ЛОКАЛЬ[я] + '-ca-islamic-umalqura' : ЛОКАЛЬ[я] + '-u-ca-islamic-umalqura');
/** Эра хиджры, где Intl даёт неудачную подпись (ru «AH», bn «যুগ»). */
const ЭРА = { ru: 'г. х.', bn: 'হিজরি' };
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
/** Колонки данных: минуты от местной полуночи. */
const КОЛОНКИ = ['fajr', 'sunrise', 'dhuhr', 'asrH', 'asrS', 'maghrib', 'isha'];

/**
 * Встроенный скрипт страниц намаза — ОДИН текст на все страницы (хэш в CSP). Данные — #d: z пояс, s первый день,
 * b день сборки, t строки [КОЛОНКИ], l локаль, h локаль хиджры (или ''), e эра (или ''), n имена 6 времён, x шаблоны
 * отсчёта [строка, ч+м, м].
 */
export const СКРИПТ = `(function(){var e=document.getElementById('d');if(!e)return;var D=JSON.parse(e.textContent),B=document.body,C=['fajr','sunrise','dhuhr','asrH','asrS','maghrib','isha'];
function P(){var o={};new Intl.DateTimeFormat('en-US',{timeZone:D.z,hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}).formatToParts(new Date()).forEach(function(p){o[p.type]=p.value});return o}
function U(d){var a=d.split('-');return Date.UTC(+a[0],a[1]-1,+a[2])}
function M(m){m=((m%1440)+1440)%1440;var h=Math.floor(m/60),n=m%60;return(h<10?'0':'')+h+':'+(n<10?'0':'')+n}
function F(t,v){return t.replace(/\\{([^{}]+)\\}/g,function(_,k){return v[k]})}
function G(d,l,o,er){var s='';new Intl.DateTimeFormat(l,o).formatToParts(new Date(U(d)+432e5)).forEach(function(p){s+=p.type==='era'&&er?er:p.value});return s}
function S(i,t){var x=document.getElementById(i);if(x)x.textContent=t}
function T(){var o=P(),day=o.year+'-'+o.month+'-'+o.day,now=(+o.hour%24)*60+ +o.minute,i=Math.round((U(day)-U(D.s))/864e5),r=D.t[i],st=document.getElementById('st'),nx=document.getElementById('nx');
if(!r){if(st)st.hidden=false;if(nx)nx.hidden=true;return}
if(day!==D.b){C.forEach(function(k,j){S('t-'+k,M(r[j]))});S('dg',G(day,D.l,{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}));if(D.h)S('dh',G(day,D.h,{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'},D.e))}
var q=document.querySelectorAll('tr.td');for(var j=0;j<q.length;j++)q[j].className='';var tr=document.getElementById('r-'+day);if(tr)tr.className='td';
var sh=B.classList.contains('sh'),L=[[0,0],[2,2],[3,sh?4:3],[4,5],[5,6]],k=-1,m=0;
for(j=0;j<L.length;j++)if(r[L[j][1]]>now){k=L[j][0];m=r[L[j][1]]-now;break}
if(k<0){var r2=D.t[i+1];if(!r2){if(nx)nx.hidden=true;return}k=0;m=r2[0]+1440-now}
var h=Math.floor(m/60),mm=m%60;S('nx',F(D.x[0],{'намаз':D.n[k],'через':h?F(D.x[1],{'ч':h,'м':mm}):F(D.x[2],{'м':mm})}));if(nx)nx.hidden=false}
function A(s){B.classList.toggle('sh',s);var a=document.getElementById('ah'),b=document.getElementById('as');if(a)a.setAttribute('aria-pressed',String(!s));if(b)b.setAttribute('aria-pressed',String(s));T()}
var a=document.getElementById('ah'),b=document.getElementById('as'),p=document.getElementById('pr');if(a)a.onclick=function(){A(false)};if(b)b.onclick=function(){A(true)};if(p)p.onclick=function(){window.print()};
T();setInterval(T,30000)})()`;

const мин = (с) => {
  const [ч, м] = с.split(':').map(Number);
  return ч * 60 + м;
};

export async function страницыНамаза({ вид, сейчас }) {
  await установитьТаблицыЯзыков();
  const { временаДня } = await import('../src/prayer/times.ts');
  const { методСтраны, поправкиМетода } = await import('../src/prayer/methods.ts');
  const { деньРК, чч_мм, смещениеПояса, подписьСмещения, сдвигДня, НАЗВАНИЯ, датаДня } = await import('../src/prayer/day.ts');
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

  // ── расчёт: месяц сборки + следующий; кэш по городу ──
  const расчёты = {};
  const рассчитать = (slug) => {
    if (расчёты[slug]) return расчёты[slug];
    const м = место(slug);
    const точка = { широта: м.широта, долгота: м.долгота };
    const сегодня = деньРК(сейчас, м.пояс);
    const [г, мес] = сегодня.split('-').map(Number);
    const первый = `${г}-${String(мес).padStart(2, '0')}-01`;
    const конец = new Date(Date.UTC(г, мес + 1, 0)).toISOString().slice(0, 10); // последний день следующего месяца
    const дни = [];
    for (let д = первый; д <= конец; д = сдвигДня(д, 1)) {
      const х = временаДня(точка, д, { страна: м.страна, мазхаб: 'hanafi' });
      const ш = временаДня(точка, д, { страна: м.страна, мазхаб: 'shafi' });
      const [y, mo, da] = д.split('-').map(Number);
      const полночь = Date.UTC(y, mo - 1, da) - смещениеПояса(м.пояс, Date.UTC(y, mo - 1, da, 12)) * 60_000;
      const м_ = (мс) => Math.round((мс - полночь) / 60_000);
      const строка = [м_(х.fajr), м_(х.sunrise), м_(х.dhuhr), м_(х.asr), м_(ш.asr), м_(х.maghrib), м_(х.isha)];
      const текст = { fajr: чч_мм(х.fajr, м.пояс), sunrise: чч_мм(х.sunrise, м.пояс), dhuhr: чч_мм(х.dhuhr, м.пояс), asrH: чч_мм(х.asr, м.пояс), asrS: чч_мм(ш.asr, м.пояс), maghrib: чч_мм(х.maghrib, м.пояс), isha: чч_мм(х.isha, м.пояс) };
      // Сверка: минуты в данных скрипта дают то же время, что текст страницы.
      КОЛОНКИ.forEach((к, i) => {
        if (((строка[i] % 1440) + 1440) % 1440 !== мин(текст[к])) throw new Error(`seo-prayer: ${slug} ${д} ${к}: ${строка[i]} ≠ ${текст[к]}`);
      });
      дни.push({ день: д, строка, текст });
    }
    return (расчёты[slug] = { м, сегодня, первый, дни, месяц: дни.filter((д) => д.день.slice(0, 7) === сегодня.slice(0, 7)) });
  };

  const датаГ = (день, я) => new Intl.DateTimeFormat(ЛОКАЛЬ[я], { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.parse(день) + 43_200_000));
  const датаХ = (день, я) =>
    new Intl.DateTimeFormat(ЛОКАЛЬ_ХИДЖРЫ(я), { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
      .formatToParts(new Date(Date.parse(день) + 43_200_000))
      .map((ч) => (ч.type === 'era' && ЭРА[я] ? ЭРА[я] : ч.value))
      .join('');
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

  function описаниеМетода(метод, страна, я, широта) {
    const т = ТЕКСТЫ[я];
    const п = поправкиМетода(метод, широта);
    const имена = ИМЕНА_ПОПРАВОК[я] ?? Object.fromEntries(Object.keys(НАЗВАНИЯ).map((к) => [к, имяВремени(к, я)]));
    const список = Object.entries(п)
      .filter(([, м]) => м !== 0)
      .map(([к, м]) => `${имена[к]} ${м > 0 ? '+' : '−'}${Math.abs(м)} ${т.мин}`)
      .join(', ');
    const дробь = (ч) => (['ru', 'kk', 'uz', 'tr', 'id'].includes(я) ? String(ч).replace('.', ',') : String(ч));
    const иша = typeof метод.иша === 'number' ? подставить(т.ишаУгол, { угол: дробь(метод.иша) }) : подставить(т.ишаМинуты, { минут: метод.иша.минут });
    return подставить(т.метод, {
      страна: названиеСтраны(страна, я),
      ведомство: метод.ведомство[я],
      фаджр: дробь(метод.фаджр),
      иша,
      аср: т.асрПоХ,
      поправки: список ? однаТочка(подставить(т.поправки, { список })) : '',
    });
  }

  const страницы = [];
  const блоки = {};
  for (const [я, slugs] of Object.entries(ГОРОДА_ЯЗЫКА)) {
    const т = ТЕКСТЫ[я];
    const хаб = `${я}/namaz/`;
    const ссылкиГородов = slugs.map((s) => ({ s, имя: имяГорода(s, я), путь: `${я}/namaz/${s}` }));
    for (const { s: slug, имя: город, путь } of ссылкиГородов) {
      const р = рассчитать(slug);
      const м = р.м;
      const метод = методСтраны(м.страна);
      const страна = названиеСтраны(м.страна, я);
      const сегодня = р.дни.find((д) => д.день === р.сегодня);
      const т0 = сегодня.текст;
      const дата = датаДня(р.сегодня, я);
      const смещение = подписьСмещения(смещениеПояса(м.пояс, сейчас));
      // В описании — пять намазов (без восхода): description ≤ 160 знаков (check-seo).
      const времена = ['fajr', 'dhuhr', 'asrH', 'maghrib', 'isha'].map((к) => `${имяВремени(к === 'asrH' ? 'asr' : к, я)} ${т0[к]}`).join(я === 'ar' || я === 'ur' ? '، ' : ', ');
      const км = Math.round(расстояниеДоКаабыКм(м.широта, м.долгота));
      const кибла = км >= 50 ? { г: Math.round(направлениеКиблы(м.широта, м.долгота)), румб: румб(направлениеКиблы(м.широта, м.долгота), я), км: км.toLocaleString(ЛОКАЛЬ[я]) } : null;
      const методТекст = описаниеМетода(метод, м.страна, я, м.широта);
      const статус =
        метод.статус === 'сверено' ? подставить(т.сверено, { мин: метод.точность ?? 1 }) : метод.статус === 'оценка' ? т.оценка : т.стандарт;
      const приложение = ссылкаПриложения(я, 'prayer', `namaz-${slug}`);
      const ячейка = (к) => (к === 'asr'
        ? `<span class="ah" id="t-asrH">${т0.asrH}</span><span class="as" id="t-asrS">${т0.asrS}</span>`
        : `<span id="t-${к}">${т0[к]}</span>`);
      const карточка =
        `<section class="k ka" id="c"><p class="m"><b>${экр(т.сегодня)}</b> · <span id="dg">${экр(датаГ(р.сегодня, я))}</span>` +
        (ПОКАЗАТЬ_ХИДЖРУ ? ` · <span id="dh">${экр(датаХ(р.сегодня, я))}</span>` : '') +
        `</p><ul class="t6">` +
        ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'].map((к) => `<li${к === 'sunrise' ? ' class="sr"' : ''}><span>${экр(имяВремени(к, я))}</span><b>${ячейка(к)}</b></li>`).join('') +
        `</ul><p class="nx" id="nx" hidden></p><p class="m" id="st" hidden>${экр(т.устарело)}</p>` +
        (кибла ? `<p class="m">${экр(подставить(т.кибла, кибла))}</p>` : '') +
        `<div class="np ab" role="group" aria-label="${экр(т.асрВыбор)}"><span class="m">${экр(т.асрВыбор)}:</span>` +
        `<button type="button" class="btn btn2" id="ah" aria-pressed="true">${экр(т.асрХ)}</button><button type="button" class="btn btn2" id="as" aria-pressed="false">${экр(т.асрШ)}</button></div>` +
        `<p class="m"><span class="ah">${экр(подставить(т.асрДругой, { время: т0.asrS }))}</span><span class="as">${экр(подставить(т.асрДругойХ, { время: т0.asrH }))}</span></p>` +
        (ПОКАЗАТЬ_ХИДЖРУ ? `<p class="m">${экр(т.хиджраПрим)}</p>` : '') +
        `</section>`;
      const таблица =
        `<h2>${экр(подставить(т.месяцH2, { месяц: месяц(р.сегодня, я, true) }))}</h2>` +
        `<p class="np"><button type="button" class="btn btn2" id="pr">${экр(т.печать)}</button></p>` +
        `<div class="tw"><table><thead><tr><th>${экр(т.дата)}</th>` +
        ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'].map((к) => `<th>${экр(имяВремени(к, я))}</th>`).join('') +
        `</tr></thead><tbody>` +
        р.месяц
          .map((д) =>
            `<tr id="r-${д.день}"${д.день === р.сегодня ? ' class="td"' : ''}><td>${экр(деньТаблицы(д.день, я))}</td><td>${д.текст.fajr}</td><td>${д.текст.sunrise}</td><td>${д.текст.dhuhr}</td>` +
            `<td><span class="ah">${д.текст.asrH}</span><span class="as">${д.текст.asrS}</span></td><td>${д.текст.maghrib}</td><td>${д.текст.isha}</td></tr>`,
          )
          .join('') +
        `</tbody></table></div><p class="m">${экр(подставить(т.пояс, { смещение }))}</p>`;
      const сш = м.широта >= 0 ? т.с : т.ю;
      const вд = м.долгота >= 0 ? т.в : т.з;
      const как =
        `<section class="k"><h2>${экр(т.какH2)}</h2><span class="pl">${экр(т.черновик)}</span>` +
        `<p>${экр(методТекст)}</p><p>${экр(статус)}</p><p>${экр(т.неТаблица)}</p>` +
        (['KZ', 'UZ'].includes(м.страна) ? `<p>${экр(т.официально)}</p>` : '') +
        (Math.abs(м.широта) >= 45 ? `<p>${экр(т.высокие)}</p>` : '') +
        `<p class="m">${экр(однаТочка(подставить(т.место, { место: город, широта: Math.abs(м.широта).toFixed(2), сш, долгота: Math.abs(м.долгота).toFixed(2), вд })))} ${экр(т.источники)}</p></section>`;
      const вопросы = [
        [подставить(т.faq1В, { город }), подставить(т.faq1О, { дата, фаджр: т0.fajr, восход: т0.sunrise })],
        [подставить(т.faq2В, { город }), подставить(т.faq2О, { магриб: т0.maghrib, иша: т0.isha })],
        ...(кибла ? [[подставить(т.faq3В, { город }), подставить(т.faq3О, кибла)]] : []),
        // Ответ нейтральный (владелец 28.11.2026: ведомство — только в «Как считаем»).
        [т.faq4В, подставить(т.faq4О, { метод: т.faq4М, асрХ: т0.asrH, асрШ: т0.asrS })],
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
        `<p>${экр(подставить(т.нВступление, { город, страна, месяц: месяц(р.сегодня, я, false) }))}</p>` +
        карточка +
        `<p class="np"><a class="btn" href="${экр(приложение)}">${экр(т.открыть)}</a></p>` +
        таблица + как + faq + другие;
      const данные = {
        z: м.пояс,
        s: р.первый,
        b: р.сегодня,
        t: р.дни.map((д) => д.строка),
        l: ЛОКАЛЬ[я],
        h: ПОКАЗАТЬ_ХИДЖРУ ? ЛОКАЛЬ_ХИДЖРЫ(я) : '',
        e: ЭРА[я] ?? '',
        n: ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'].map((к) => имяВремени(к, я)),
        x: [т.следующий, т.черезЧМ, т.черезМ],
      };
      const альтернативы = Object.entries(ГОРОДА_ЯЗЫКА).filter(([, с]) => с.includes(slug)).map(([яз]) => ({ язык: яз, путь: `${яз}/namaz/${slug}` }));
      страницы.push({
        путь,
        язык: я,
        группа: `namaz/${slug}`,
        раздел: 'namaz',
        html: оболочка({
          язык: я, путь, вид,
          титул: подставить(т.нТитул, { город, дата }),
          описание: подставить(т.нОписание, { город, дата, времена }),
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
  return { страницы, блокХаба: (я) => блоки[я] ?? null };
}

const СТИЛЬ_НАМАЗА = `.t6{list-style:none;margin:8px 0;padding:0;display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.t6 li{background:var(--п);border-radius:12px;padding:8px 10px;display:flex;flex-direction:column}.t6 li>span{font-size:.85rem;color:var(--т2)}.t6 li b{font-size:1.35rem;font-variant-numeric:tabular-nums}
.t6 .sr b{font-weight:500}.nx{background:var(--с);color:var(--ст);border-radius:10px;padding:8px 12px;font-weight:700;margin:8px 0}
.ab{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin:10px 0 4px}.ab .btn{padding:6px 12px;font-size:.9rem}.ab .btn[aria-pressed=true]{background:var(--а);color:var(--ат)}
.as{display:none}.sh .ah{display:none}.sh .as{display:inline}
.tw{overflow-x:auto}table{width:100%;border-collapse:collapse;font-size:.85rem;font-variant-numeric:tabular-nums}th,td{padding:5px 3px;text-align:center;border-bottom:1px solid var(--г)}th{font-weight:600;font-size:.75rem;color:var(--т2)}
td:first-child{text-align:start;white-space:nowrap}tr.td{background:var(--с);color:var(--ст);font-weight:700}
@media print{.tw{overflow:visible}tr.td{background:none}table{font-size:10pt}}`;
