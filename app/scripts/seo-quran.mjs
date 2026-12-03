/**
 * SEO-страницы Корана: 114 сур на каждом языке (/<язык>/quran/<n>-<имя>) и список сур (/<язык>/quran/)
 * (scripts/seo-pages.mjs).
 *
 * Правило 1 (CLAUDE.md): текст Корана — ТОЛЬКО дословно из копии для показа Tanzil Uthmani v1.1 со знаками (та же, что
 * в приложении: public/quran/NNN.<хэш>.json из content/quran/quran-uthmani-marks.xml, sha256 источника — ниже). Ничего
 * не генерируем и не нормализуем: строки аятов и басмалы вставляются байт в байт (экранирование HTML для арабского
 * текста ничего не меняет — check-dist и test-seo сверяют). Перед сборкой — сверка sha256 каждого файла суры с индексом.
 * Уведомление Tanzil — целиком на каждой странице суры (их условие: блок копирайта без изменений).
 * Шрифт — «Классический» шрифт приложения Amiri Quran (свой файл сборки dist/assets/AmiriQuran_400Regular.<md5>.ttf,
 * OFL; грузится только на страницах сур): ему не нужны подстановки знаков, как KFGQPC (src/quran/displayKfgqpc.ts),
 * поэтому текст страницы остаётся байт в байт равным Tanzil.
 *
 * Перевод смыслов — только изданные в приложении издания QuranEnc (владелец 28.11.2026: en, tr, id, ur, uz; ru, kk, ar,
 * bn — без перевода), тексты и сноски как есть, с подписью «Перевод смыслов: переводчик · QuranEnc.com, версия» и
 * ссылкой на страницу издания (условия QuranEnc), плашка «черновик» (одобрено = null, правило 11), «не сам Коран».
 * Сверка sha256 файлов перевода с их индексом. Названия сур — как в приложении (src/screens/quran/common.ts
 * названиеСуры), плашка «названия — черновик» там же, где в приложении (не ar, ur).
 *
 * Контракт: страницыКорана({ папкаСборки, вид }) → { страницы, блокХаба(язык) }; slugСуры(запись) → 'al-fatihah';
 *   SHA256_ИСТОЧНИКА; ДАТА_ШАБЛОНА — lastmod страниц сур в карте сайта (страницы не меняются от сборки к сборке —
 *   поменяли шаблон или данные, поменяйте дату).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ТЕКСТЫ, подставить } from './seo-texts.mjs';
import { ЯЗЫКИ_SEO, адрес, экр, оболочка, ссылкаПриложения } from './seo-shell.mjs';

const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export const SHA256_ИСТОЧНИКА = 'af9311c521b5dadab01ea1ef259c281ffa83cf224bad24ee89469ce1c3c72916';
export const ДАТА_ШАБЛОНА = '2026-12-02';
const ШРИФТ = /^AmiriQuran_400Regular\.[0-9a-f]{32}\.ttf$/;

export function slugСуры(запись) {
  return запись.синонимы[0].toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

const чит = (ф) => fs.readFileSync(ф);
const sha = (б) => crypto.createHash('sha256').update(б).digest('hex');
function индексПапки(папка) {
  const ф = fs.readdirSync(папка).find((и) => /^index\.[0-9a-f]+\.json$/.test(и));
  if (!ф) throw new Error(`seo-quran: нет индекса в ${папка}`);
  return JSON.parse(чит(path.join(папка, ф)).toString('utf8'));
}

/**
 * Как src/screens/quran/common.ts названиеСуры (kk без транслитерации — номер и арабское имя Tanzil). bn, ky, tt, az, zh —
 * английская транслитерация Tanzil в шаблоне языка (таблица quran/common чанка lang-<я>.json; тк — эти таблицы).
 */
function названиеСуры(з, н, я, тк) {
  const т = з.транслит;
  if (тк[я]) return подставить(тк[я].сура.replace('{т}', '{t}').replace('{н}', '{n}'), { t: т.en, n: н });
  switch (я) {
    case 'ar': return `سورة ${з.имя} (${н})`;
    case 'ur': return `سورۃ ${з.имя} (${н})`;
    case 'tr': return `${т.en} Suresi (${н})`;
    case 'id': return `Surah ${т.en} (${н})`;
    case 'kk': return т.kk ? `${т.kk} сүресі (${н})` : `${н}-сүре (${з.имя})`;
    case 'uz': return `${т.uz} surasi (${н})`;
    case 'en': return `Surah ${т.en} (${н})`;
    default: return `Сура ${т.ru} (${н})`;
  }
}
function словоАятов(н, я, тк) {
  if (тк[я]) return подставить(тк[я].аятов.replace('{н}', '{n}'), { n: н });
  if (я === 'kk') return `${н} аят`;
  if (я === 'uz') return `${н} oyat`;
  if (я === 'en') return `${н} ${н === 1 ? 'ayah' : 'ayahs'}`;
  if (я === 'ar') {
    const с = н % 100;
    return `${н} ${н === 2 ? 'آيتان' : с >= 3 && с <= 10 ? 'آيات' : 'آية'}`;
  }
  if (я === 'tr') return `${н} ayet`;
  if (я === 'id') return `${н} ayat`;
  if (я === 'ur') return `${н} ${н === 1 ? 'آیت' : 'آیات'}`;
  const д = н % 100;
  const е = н % 10;
  return `${н} ${д >= 11 && д <= 14 ? 'аятов' : е === 1 ? 'аят' : е >= 2 && е <= 4 ? 'аята' : 'аятов'}`;
}

export async function страницыКорана({ папкаСборки, вид }) {
  const папкаКорана = path.join(корень, 'public', 'quran');
  const индекс = индексПапки(папкаКорана);
  if (индекс.sha256Источника !== SHA256_ИСТОЧНИКА || индекс.копия !== 'показ' || индекс.суры.length !== 114)
    throw new Error('seo-quran: индекс Корана — не копия для показа Tanzil Uthmani v1.1 (sha256 источника не тот)');
  const тк = Object.fromEntries(
    ['bn', 'ky', 'tt', 'az', 'zh'].map((я) => [я, JSON.parse(fs.readFileSync(path.join(корень, `src/i18n/locales/lang-${я}.json`), 'utf8')).таблицы['quran/common']]),
  );
  const шрифт = fs.readdirSync(path.join(папкаСборки, 'assets')).find((и) => ШРИФТ.test(и));
  if (!шрифт) throw new Error('seo-quran: в сборке нет assets/AmiriQuran_400Regular.<md5>.ttf (шрифт «Классический» приложения)');

  // Суры: файл, сверка sha256 с индексом.
  const суры = индекс.суры.map((з) => {
    const байты = чит(path.join(корень, 'public', з.файл));
    if (sha(байты) !== з.sha256) throw new Error(`seo-quran: сура ${з.сура} — sha256 не совпал с индексом`);
    const с = JSON.parse(байты.toString('utf8'));
    if (с.сура !== з.сура || с.аяты.length !== з.аятов) throw new Error(`seo-quran: сура ${з.сура} — не та сура или число аятов`);
    return { з, с, slug: slugСуры(з) };
  });
  if (new Set(суры.map((х) => х.slug)).size !== 114) throw new Error('seo-quran: имена адресов сур повторяются');

  // Переводы смыслов: язык → { индекс, ключ, суры[n] }.
  const переводы = {};
  const папкаПереводов = path.join(корень, 'public', 'quran-trans');
  for (const ключ of fs.readdirSync(папкаПереводов)) {
    const и = индексПапки(path.join(папкаПереводов, ключ));
    if (и.вид !== 'перевод' || !ЯЗЫКИ_SEO.includes(и.язык)) continue;
    if (переводы[и.язык]) throw new Error(`seo-quran: два перевода на ${и.язык}`);
    переводы[и.язык] = {
      и,
      сура: (н) => {
        const з = и.суры[н - 1];
        const байты = чит(path.join(корень, 'public', з.файл));
        if (sha(байты) !== з.sha256) throw new Error(`seo-quran: перевод ${ключ} сура ${н} — sha256 не совпал`);
        const т = JSON.parse(байты.toString('utf8'));
        if (т.аяты.length !== и.аятов[н - 1]) throw new Error(`seo-quran: перевод ${ключ} сура ${н} — число аятов`);
        return т.аяты;
      },
    };
  }

  const шрифты = `@font-face{font-family:AQ;src:url(/assets/${шрифт}) format("truetype");font-display:swap}`;
  const путьСуры = (я, х) => `${я}/quran/${х.з.сура}-${х.slug}`;
  const копирайт = индекс.копирайт.trim();
  const страницы = [];
  const блоки = {};
  for (const я of ЯЗЫКИ_SEO) {
    const т = ТЕКСТЫ[я];
    const хаб = `${я}/quran/`;
    const перевод = переводы[я];
    const место = (з) => (з.тип === 'Meccan' ? т.мекканская : т.мединская);
    for (const [i, х] of суры.entries()) {
      const { з, с } = х;
      const н = з.сура;
      const путь = путьСуры(я, х);
      const название = названиеСуры(з, н, я, тк);
      const аятов = словоАятов(з.аятов, я, тк);
      const автор = перевод?.и.автор;
      const аятыПеревода = перевод?.сура(н);
      const языкПеревода = перевод ? (перевод.и.ключ === 'uzbek_mansour' ? 'uz-Cyrl' : перевод.и.язык) : '';
      const dirПеревода = перевод && ['ar', 'ur'].includes(перевод.и.язык) ? 'rtl' : 'ltr';
      const приложение = ссылкаПриложения(я, `quran/sura?n=${н}`, `quran-${н}`);
      const аяты = с.аяты
        .map((а, к) => {
          let тр = '';
          if (аятыПеревода) {
            const [текст, сноски] = аятыПеревода[к];
            тр =
              `<p class="tr" lang="${языкПеревода}" dir="${dirПеревода}">${экр(текст)}</p>` +
              (сноски ? `<details class="fn" lang="${языкПеревода}" dir="${dirПеревода}"><summary>${экр(т.сноски)}</summary><p>${экр(сноски).replace(/\n/g, '<br>')}</p></details>` : '');
          }
          return `<li id="a${а.аят}"><span class="ar">${экр(а.текст)}</span> <i>${а.аят}</i>${тр}</li>`;
        })
        .join('');
      const подписьПеревода = перевод
        ? `<div class="k"><p class="m">${экр(подставить(т.переводПодпись, { автор, источник: перевод.и.источник, версия: перевод.и.версия }))} · ` +
          `<a href="https://${экр(перевод.и.ссылка)}" rel="noopener">${экр(подставить(т.открытьИсточник, { источник: перевод.и.источник }))}</a></p>` +
          `<span class="pl">${экр(т.переводЧерновик)}</span><p class="m">${экр(т.неКоран)}</p></div>`
        : '';
      const соседи =
        `<nav class="ps np">` +
        (i > 0 ? `<a rel="prev" href="${адрес(путьСуры(я, суры[i - 1]), вид)}">${экр(т.пред)} · ${экр(названиеСуры(суры[i - 1].з, н - 1, я, тк))}</a>` : '<span></span>') +
        (i < 113 ? `<a rel="next" href="${адрес(путьСуры(я, суры[i + 1]), вид)}">${экр(названиеСуры(суры[i + 1].з, н + 1, я, тк))} · ${экр(т.след)}</a>` : '') +
        `</nav>`;
      const тело =
        `<h1>${экр(название)}</h1>` +
        (я === 'ar' || я === 'ur' ? '' : `<p class="ni" lang="ar" dir="rtl">سورة ${экр(з.имя)}</p>`) +
        `<p class="m">${экр(подставить(т.кМета, { аятов, место: место(з), джуз: з.джуз, страница: з.страница }))}</p>` +
        (т.названияЧерновик ? `<span class="pl">${экр(т.названияЧерновик)}</span>` : '') +
        `<p>${экр(подставить(т.кВступление, { название, номер: н, место: место(з), аятов, перевод: перевод ? подставить(т.кВступлениеПеревод, { автор }) : '' }))}</p>` +
        `<p class="np"><a class="btn" href="${экр(приложение)}">${экр(т.слушать)}</a></p>` +
        подписьПеревода +
        (с.бисмилла ? `<p class="bs"><span class="ar" lang="ar" dir="rtl">${экр(с.бисмилла)}</span></p>` : '') +
        `<ol class="q" lang="ar" dir="rtl">${аяты}</ol>` +
        соседи +
        `<section class="k"><p class="m">${экр(т.кИсточник)} <a href="https://tanzil.net/" rel="noopener">tanzil.net</a> · CC BY 3.0</p>` +
        `<details><summary>${экр(т.кУсловия)}</summary><pre lang="en" dir="ltr">${экр(копирайт)}</pre></details></section>`;
      const описаниеПеревод = перевод ? подставить(т.кОписаниеПеревод, { автор }) : '';
      страницы.push({
        путь,
        язык: я,
        группа: `quran/${н}`,
        раздел: 'quran',
        lastmod: ДАТА_ШАБЛОНА,
        html: оболочка({
          язык: я, путь, вид,
          титул: подставить(т.кТитул, { название, перевод: перевод ? т.кСПереводом : '' }),
          описание: подставить(т.кОписание, { название, место: место(з), аятов, перевод: описаниеПеревод }),
          крошки: [{ имя: 'AI Ustaz', путь: `${я}/` }, { имя: т.разделКоран, путь: хаб }, { имя: название, путь }],
          тело,
          альтернативы: ЯЗЫКИ_SEO.map((яз) => ({ язык: яз, путь: путьСуры(яз, х) })),
          шрифты,
          стиль: СТИЛЬ_КОРАНА,
          приложение,
          предзагрузка: '',
        }),
      });
    }
    const список =
      `<ol class="sl">` +
      суры.map((х) => `<li><a href="${адрес(путьСуры(я, х), вид)}">${экр(названиеСуры(х.з, х.з.сура, я, тк))}</a> <small>${экр(словоАятов(х.з.аятов, я, тк))} · ${экр(место(х.з))}</small></li>`).join('') +
      `</ol>`;
    const описаниеСписка = подставить(т.кСписокОписание, { перевод: перевод ? т.кСписокПеревод : '' });
    страницы.push({
      путь: хаб,
      язык: я,
      группа: 'quran',
      раздел: 'quran',
      lastmod: ДАТА_ШАБЛОНА,
      html: оболочка({
        язык: я, путь: хаб, вид,
        титул: т.кСписокТитул,
        описание: описаниеСписка,
        крошки: [{ имя: 'AI Ustaz', путь: `${я}/` }, { имя: т.разделКоран, путь: хаб }],
        тело:
          `<h1>${экр(т.кСписокH1)}</h1><p>${экр(описаниеСписка)}</p>` +
          (т.названияЧерновик ? `<span class="pl">${экр(т.названияЧерновик)}</span>` : '') +
          `<p class="np"><a class="btn" href="${экр(ссылкаПриложения(я, 'quran', 'quran'))}">${экр(т.слушать)}</a></p>${список}`,
        альтернативы: ЯЗЫКИ_SEO.map((яз) => ({ язык: яз, путь: `${яз}/quran/` })),
        стиль: СТИЛЬ_КОРАНА,
        приложение: ссылкаПриложения(я, 'quran', 'quran'),
      }),
    });
    блоки[я] = {
      хаб,
      заголовок: т.хабСуры,
      html:
        `<ol class="sl">` + суры.map((х) => `<li><a href="${адрес(путьСуры(я, х), вид)}">${экр(названиеСуры(х.з, х.з.сура, я, тк))}</a></li>`).join('') + `</ol>`,
    };
  }
  return { страницы, блокХаба: (я) => блоки[я] ?? null };
}

const СТИЛЬ_КОРАНА = `.ar{font-family:AQ,"Amiri Quran","Amiri",serif;font-size:1.65rem;line-height:2.25}
.ni{font-family:AQ,"Amiri Quran","Amiri",serif;font-size:1.4rem;margin:0;color:var(--т2)}
.bs{text-align:center;margin:18px 0 4px}
ol.q{list-style:none;margin:0;padding:0}ol.q li{border-bottom:1px solid var(--г);padding:10px 0}
ol.q i{font-style:normal;display:inline-block;min-width:1.9em;padding:0 .3em;border:1px solid var(--а);border-radius:999px;color:var(--а);font-size:.8rem;text-align:center;line-height:1.7;font-family:system-ui,sans-serif;vertical-align:middle}
.tr,.fn{text-align:start}.tr{margin:6px 0 0;color:var(--т)}.tr[lang=ur]{font-size:1.1rem;line-height:2}.fn{font-size:.88rem;color:var(--т2);margin-top:4px}
.ps{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:18px 0}
ol.sl{padding-inline-start:1.6em;columns:2 220px;column-gap:24px}ol.sl li{break-inside:avoid;margin:2px 0}ol.sl small{color:var(--т2)}
pre{white-space:pre-wrap;font-size:.75rem;overflow-wrap:anywhere}`;
