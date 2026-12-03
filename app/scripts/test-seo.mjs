/**
 * Тест SEO-страниц (scripts/seo-pages.mjs) и их проверки (scripts/check-seo.mjs) — без браузера.
 * Владелец 02.12.2026: «всю работу делай тщательно без ошибок! СЕО хорошо проработай!».
 *   1. Сборка страниц в чистую временную папку (файлы верхнего уровня dist + шрифт Amiri) на зафиксированный момент —
 *      проверитьSEO() без ошибок; та же сборка дважды — байт в байт (страницы не зависят от часов и порядка обхода);
 *      оба вида адресов (чистые и .html).
 *   2. Независимая сверка Корана: суры 1, 2, 9, 112 на ru, ar, en — каждый аят и басмала = Tanzil (свой разбор XML, не
 *      тот, что в check-seo); у суры 9 басмалы нет.
 *   3. Время намаза: строка «сегодня» = карточке; времён нет в title, description и FAQ; Алматы = таблице ДУМК (из кэша).
 *   4. nginx (если установлен): tools/seo-nginx.conf на этой сборке — 200, 301 (.html, index.html, index, без слеша), 404.
 *   6. Ревью 02.12.2026: index.html после повторной сборки — байт в байт; нет официальной таблицы КЗ/УЗ (кэш старше 12 ч и
 *      сервер не отвечает, нет кэша в режиме cache) — сборка падает, расчёт — только MUGALIM_SEO_OFFICIAL=off; подписи
 *      без «вашей страны»; вступление и «Как считаем» — по статусу метода; Индонезия — не MUIS; Умм аль-Кура — Рамадан.
 *   5. Отрицательные: каждая порча копии (буква аята, титул-дубль, длинный титул, ссылка в никуда, чужой домен, hreflang
 *      без пары, сломанный JSON-LD, без плашки «черновик», «AI Устаз», заглушка, «коранный» арабский вне аятов,
 *      onclick, правка скрипта без CSP, два H1, страница без карты, сирота, Disallow, латиница в русском тексте) —
 *      check-seo находит именно её.
 *   7. Группа 3: разделы и языки (зикры, дуа, имена, намаз, умра — ru/kk/uz/en; хадисы — языки своего перевода; закят,
 *      кибла, када, «О проекте» — 9), аяты на страницах зикров — Tanzil по data-ref, аудио «Хисн» — только из списка
 *      сервера и preload="none", скрытый в админке хадис — без страницы, «Проверил устаз» — вместо плашки, када — без
 *      пункта о хиджре и без плашки, «О проекте» — без строк о проверке голосом; отрицательные — знак мусхафа в тексте
 *      источника, порча аята зикра, нет плашки, плашка у када, хадис без HadeethEnc, чужое аудио, preload, хиджра.
 *   8. Ревью 03.12.2026: детектор цитат Корана (без огласовок, ﴿﴾, формулы Сунны), хадисы с цитатой и с постановлением —
 *      без страниц и ссылок, без «Разъяснения» и «Хадис № n», блок хадиса с цитатой убран из зикра, data-sunna, видимая
 *      ссылка «сура:аят» у каждого аята, uz-хадисы — uz-Cyrl; отрицательные — цитата в хадисе и в зикре, аят без
 *      ссылки, чужой data-sunna, фетва в тексте и в title, «Хадис № n», строка о вариантах чтения, знак и кавычка в title;
 *      второй круг — короткая цитата в {…} после «نزلت», аят целиком в «…», «…» после «قرأ», номер зикра в title.
 * Запуск: npm run test:seo (сначала npm run export:web — нужен dist).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { записатьSEO, построитьSEO, ПАПКИ_SEO, КАРТЫ } from './seo-pages.mjs';
import { проверитьSEO } from './check-seo.mjs';
import { ЯЗЫКИ_SEO } from './seo-shell.mjs';
import { ФАЙЛ_КЭША, разжатьСтроки, загрузитьОфициальное } from './seo-prayer.mjs';
import { страницыХадисов } from './seo-hadith.mjs';
import { настройкиСодержимого, индексХисн, текстПоСсылке, цитатыКорана, словоФетвы, ДУА_СУННЫ } from './seo-sources.mjs';
import { словарьЭкрана } from './seo-dict.mjs';

const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(корень, 'dist');
if (!fs.existsSync(path.join(dist, 'index.html'))) {
  console.error('нет dist/index.html — сначала npm run export:web');
  process.exit(1);
}
// Зафиксированный момент: 2 декабря 2026, 11:00 по Алматы.
const СЕЙЧАС = Date.UTC(2026, 11, 2, 6, 0, 0);
// Официальные таблицы — только из кэша сборки (export:web их скачал): тест без сети и детерминирован.
process.env.MUGALIM_SEO_OFFICIAL ??= 'cache';

let проверок = 0;
async function тест(имя, ф) {
  await ф();
  проверок++;
  console.log('  ✓ ' + имя);
}

/** Временная сборка: файлы верхнего уровня dist (index.html с CSP, значки, robots.txt, страницы) + шрифт Amiri. */
function заготовка() {
  const п = fs.mkdtempSync(path.join(os.tmpdir(), 'aiustaz-seo-'));
  for (const и of fs.readdirSync(dist, { withFileTypes: true })) {
    if (и.isFile() && !Object.values(КАРТЫ).includes(и.name)) fs.copyFileSync(path.join(dist, и.name), path.join(п, и.name));
  }
  fs.mkdirSync(path.join(п, 'assets'));
  const шрифт = fs.readdirSync(path.join(dist, 'assets')).find((и) => /^AmiriQuran_400Regular\.[0-9a-f]+\.ttf$/.test(и));
  assert.ok(шрифт, 'в dist/assets нет шрифта Amiri');
  fs.copyFileSync(path.join(dist, 'assets', шрифт), path.join(п, 'assets', шрифт));
  // index.html из dist уже с блоком SEO — записатьSEO должен заменить его, а не дописать второй.
  return п;
}

const папка = заготовка();
const папкаHtml = заготовка();
const прочитать = (отн) => fs.readFileSync(path.join(папка, отн), 'utf8');

try {
  await тест('сборка: проверитьSEO без ошибок (чистые адреса)', async () => {
    const р = await записатьSEO(папка, { вид: 'чистые', сейчас: СЕЙЧАС });
    assert.ok(р.страниц > 7000, `страниц ${р.страниц}`);
    const { ошибки, итог } = проверитьSEO(папка);
    assert.deepEqual(ошибки.slice(0, 20), [], итог);
    console.log('    ' + итог);
  });

  await тест('index.html: блок SEO один, повторная сборка — тот же файл байт в байт (отступ не растёт)', async () => {
    const первый = прочитать('index.html');
    await записатьSEO(папка, { вид: 'чистые', сейчас: СЕЙЧАС });
    const html = прочитать('index.html');
    assert.ok(html === первый, 'index.html изменился при повторной сборке');
    assert.match(html, /\n([ \t]*)<!--aiustaz-seo-->[^\n]*<!--\/aiustaz-seo-->\n\1<\/head>/);
    assert.equal(html.split('<!--aiustaz-seo-->').length, 2);
    assert.equal(html.split('data-aiustaz-seo').length, 2);
    assert.deepEqual(проверитьSEO(папка).ошибки, []);
  });

  await тест('сборка .html-адресов: проверитьSEO без ошибок', async () => {
    await записатьSEO(папкаHtml, { вид: 'html', сейчас: СЕЙЧАС });
    const { ошибки, итог } = проверитьSEO(папкаHtml);
    assert.deepEqual(ошибки.slice(0, 20), [], итог);
    assert.match(fs.readFileSync(path.join(папкаHtml, 'ru/namaz/almaty.html'), 'utf8'), /<link rel="canonical" href="https:\/\/aiustaz\.pro\/ru\/namaz\/almaty\.html">/);
  });

  await тест('детерминизм: две сборки на один момент — одинаковые байты', async () => {
    const а = await построитьSEO({ папкаСборки: папка, вид: 'чистые', сейчас: СЕЙЧАС });
    const б = await построитьSEO({ папкаСборки: папка, вид: 'чистые', сейчас: СЕЙЧАС });
    assert.equal(а.страницы.length, б.страницы.length);
    for (let i = 0; i < а.страницы.length; i++) {
      assert.equal(а.страницы[i].путь, б.страницы[i].путь);
      assert.ok(а.страницы[i].html === б.страницы[i].html, а.страницы[i].путь);
    }
  });

  // Независимый разбор Tanzil: построчно, атрибуты — общим регулярным выражением.
  const tanzil = {};
  {
    let сура = 0;
    const xml = fs.readFileSync(path.join(корень, '..', 'content', 'quran', 'quran-uthmani-marks.xml'), 'utf8');
    for (const строка of xml.split('\n')) {
      const атр = Object.fromEntries([...строка.matchAll(/(\w+)="([^"]*)"/g)].map((м) => [м[1], м[2].replace(/&quot;/g, '"').replace(/&amp;/g, '&')]));
      if (/<sura /.test(строка)) tanzil[(сура = Number(атр.index))] = { аяты: [], бисмилла: null };
      else if (/<aya /.test(строка)) {
        tanzil[сура].аяты.push(атр.text);
        if (атр.bismillah) tanzil[сура].бисмилла = атр.bismillah;
      }
    }
    assert.equal(Object.keys(tanzil).length, 114);
  }
  const найтиСуру = (я, н) => fs.readdirSync(path.join(папка, я, 'quran')).find((и) => и.startsWith(`${н}-`));

  for (const н of [1, 2, 9, 112]) {
    await тест(`Коран, сура ${н}: каждый аят и басмала на ru, ar, en = Tanzil байт в байт`, () => {
      for (const я of ['ru', 'ar', 'en']) {
        const html = прочитать(`${я}/quran/${найтиСуру(я, н)}`);
        const список = html.slice(html.indexOf('<ol class="q"'), html.indexOf('</ol>', html.indexOf('<ol class="q"')));
        const аяты = [...список.matchAll(/<li id="a(\d+)"><span class="ar">([^<]*)<\/span>/g)];
        assert.equal(аяты.length, tanzil[н].аяты.length, `${я}: аятов`);
        аяты.forEach((а, i) => {
          assert.equal(Number(а[1]), i + 1);
          assert.ok(Buffer.from(а[2]).equals(Buffer.from(tanzil[н].аяты[i])), `${я} ${н}:${i + 1}`);
        });
        const бс = html.match(/<p class="bs"><span class="ar" lang="ar" dir="rtl">([^<]*)<\/span>/);
        if (tanzil[н].бисмилла) assert.ok(бс && Buffer.from(бс[1]).equals(Buffer.from(tanzil[н].бисмилла)), `${я} ${н}: басмала`);
        else assert.equal(бс, null, `${я} ${н}: басмалы быть не должно`);
        assert.match(html, /tanzil\.net/);
      }
    });
  }

  await тест('время намаза: карточка = строке «сегодня»; в title, description и FAQ — ни одного времени; хиджры нет', () => {
    const html = прочитать('kk/namaz/almaty.html');
    const строка = html.match(/<tr id="r-2026-12-02"[^>]*>([\s\S]*?)<\/tr>/);
    assert.ok(строка, 'нет строки 2026-12-02');
    const вТаблице = [...строка[1].matchAll(/\b(\d\d:\d\d)\b/g)].map((м) => м[1]);
    const карточка = html.slice(html.indexOf('class="t6"'), html.indexOf('</ul>', html.indexOf('class="t6"')));
    const вКарточке = [...карточка.matchAll(/\b(\d\d:\d\d)\b/g)].map((м) => м[1]);
    assert.equal(вКарточке.length, 7);
    assert.deepEqual(вКарточке, вТаблице);
    const титул = html.match(/<title>([^<]*)<\/title>/)[1];
    const описание = html.match(/<meta name="description" content="([^"]*)"/)[1];
    const faq = html.match(/"@type":"FAQPage"[\s\S]*?<\/script>/)[0];
    for (const т of [титул, описание, faq]) assert.doesNotMatch(т, /\d\d:\d\d/);
    assert.doesNotMatch(html, /umalqura|Һижра|ХЖ/);
    const D = JSON.parse(html.match(/<script type="application\/json" id="d">([^<]*)<\/script>/)[1]);
    assert.ok(разжатьСтроки(D.t).length >= 365, 'данных меньше года');
  });

  const кэшАлматы = ФАЙЛ_КЭША('dumk', 'almaty', 2026);
  if (fs.existsSync(кэшАлматы)) {
    await тест('Алматы — официальная таблица ДУМК: карточка 2 декабря = таблице, подпись как в приложении', () => {
      const html = прочитать('ru/namaz/almaty.html');
      const т = JSON.parse(fs.readFileSync(кэшАлматы, 'utf8'));
      const день = т.days[Math.round((Date.UTC(2026, 11, 2) - Date.UTC(2026, 0, 1)) / 864e5)];
      const ид = ['fajr', 'sunrise', 'dhuhr', 'asrH', 'maghrib', 'isha'];
      ид.forEach((к, i) => assert.equal(html.match(new RegExp(`id="t-${к}">(\\d\\d:\\d\\d)<`))[1], день[i], к));
      assert.match(html, /<span class="ah">По официальным данным страны · обновлено \d\d\.\d\d\.\d{4}<\/span><span class="as">Расчёт по методу, принятому в стране \(±1 мин\)<\/span>/);
      assert.match(html, /из официальной таблицы ДУМК на 2026–2027 годы /);
      // Расчёт ДУМК описан только под «Шафиитским» (при ханафитском всё время — из таблицы).
      assert.match(html, /<p class="as">Расчёт по методу ДУМК\. Фаджр — когда солнце на 15° под горизонтом/);
      assert.match(html, /Время — по официальным данным страны; подробности — в разделе «Как считаем» на этой странице\./);
      const D = JSON.parse(html.match(/<script type="application\/json" id="d">([^<]*)<\/script>/)[1]);
      assert.equal(D.o.src, 'dumk');
      assert.equal(разжатьСтроки(D.c).length, разжатьСтроки(D.t).length);
    });
  } else console.log('  – кэша официальных таблиц нет (сеть?) — сверка Алматы с ДУМК пропущена');

  await тест('подписи и тексты по статусу: без «вашей страны», ведомство — только в «Как считаем», Индонезия — не MUIS', () => {
    const все = fs.readdirSync(папка, { recursive: true }).filter((ф) => /^(?:ru|kk|uz|en|ar|tr|id|ur|bn|ky|tt|az|zh)\/namaz\/.+\.html$/.test(ф));
    assert.ok(все.length > 200);
    const ВАШ = /вашей страны|еліңіздің|mamlakatingiz|your country|في بلدك|ülkenizin|negara Anda|آپ کے ملک|আপনার দেশের|өлкөңүздүн|илегезнең|ölkənizin|您所在国家/i;
    for (const ф of все) assert.doesNotMatch(прочитать(ф), ВАШ, ф);
    // Карточка нейтральна: в ней нет имени ведомства.
    const карточка = (ф) => ((h) => h.slice(h.indexOf('id="c"'), h.indexOf('</section>', h.indexOf('id="c"'))))(прочитать(ф));
    assert.doesNotMatch(карточка('ru/namaz/almaty.html'), /ДУМК/);
    assert.doesNotMatch(карточка('tr/namaz/istanbul.html'), /Diyanet/);
    // Ведомство с шафиитским асром: «±1 мин, кроме асра» в карточке и в «Как считаем».
    const стамбул = прочитать('ru/namaz/istanbul.html');
    assert.match(карточка('ru/namaz/istanbul.html'), /<span class="ah">Расчёт по методу, принятому в стране \(±1 мин, кроме асра\)<\/span><span class="as">Расчёт по методу, принятому в стране \(±1 мин\)<\/span>/);
    assert.match(стамбул, /Сверено с таблицами ведомства \(±1 мин\), кроме асра: по умолчанию показан ханафитский; время ведомства — переключателем «Шафиитский»\./);
    assert.match(стамбул, /<p>Расчёт по методу Диянет \(Турция\)\. Фаджр — /);
    // Стандарт: не «принятый в стране».
    const лондон = прочитать('en/namaz/london.html');
    assert.match(лондон, /We have not found a single method of the country’s authority, so we calculate by the common standard; details/);
    assert.match(лондон, /<p class="m">Calculated by the common standard<\/p>/);
    assert.doesNotMatch(лондон, /accepted in the country/);
    // Индонезия: нейтральный стандарт 20°/18°, без MUIS и Сингапура.
    const джакарта = прочитать('id/namaz/jakarta.html');
    assert.doesNotMatch(джакарта, /MUIS|Singapura/);
    assert.match(джакарта, /Dihitung menurut standar 20°\/18°\. Subuh — saat matahari 20° di bawah ufuk/);
    // Мекка: иша 90 мин, в Рамадан — 120 (то же в данных: ночи Рамадана 1448).
    const мекка = прочитать('ru/namaz/mecca.html');
    assert.match(мекка, /иша — через 90 мин после магриба \(в Рамадан — через 120 мин\)/);
    const D = JSON.parse(мекка.match(/<script type="application\/json" id="d">([^<]*)<\/script>/)[1]);
    const t = разжатьСтроки(D.t);
    const и = (д) => Math.round((Date.parse(д) - Date.parse(D.s)) / 864e5);
    for (const [д, мин] of [['2027-02-06', 90], ['2027-02-07', 120], ['2027-03-07', 120], ['2027-03-08', 90]]) assert.equal(t[и(д)][6] - t[и(д)][5], мин, д);
    // Хаб: без «проверки чтения».
    for (const я of ['ru', 'kk', 'uz', 'en', 'ar', 'tr', 'id', 'ur', 'bn', 'ky', 'tt', 'az', 'zh'])
      assert.doesNotMatch(прочитать(`${я}/index.html`), /проверкой чтения|оқуды тексеретін|oʻqishni tekshiradigan|reading check|فحص التلاوة|okuma kontrollü|pemeriksaan bacaan|تلاوت کی جانچ|তিলাওয়াত যাচাই/, я);
    // Координаты и углы — один десятичный разделитель на странице.
    assert.match(прочитать('ru/namaz/almaty.html'), /Место: [^<]*— 43,\d\d° с\. ш\., 76,\d\d° в\. д\./);
    assert.match(прочитать('en/namaz/london.html'), /— 51\.\d\d° N, 0\.\d\d° W/);
    // og:locale — язык_ТЕРРИТОРИЯ.
    assert.match(прочитать('kk/namaz/almaty.html'), /<meta property="og:locale" content="kk_KZ">/);
    assert.match(прочитать('bn/index.html'), /<meta property="og:locale" content="bn_BD">/);
    // ky, tt, az, zh (этап 3, 03.12.2026): og:locale, lang, десятичный разделитель (az — запятая, zh — точка).
    for (const [я, og, lang] of [['ky', 'ky_KG', 'ky'], ['tt', 'tt_RU', 'tt'], ['az', 'az_AZ', 'az-Latn'], ['zh', 'zh_CN', 'zh-Hans']]) {
      const х = прочитать(`${я}/index.html`);
      assert.match(х, new RegExp(`<meta property="og:locale" content="${og}">`), я);
      assert.match(х, new RegExp(`<html lang="${lang}"`), я);
    }
    assert.match(прочитать('az/namaz/baku.html'), /— 40,\d\d° şm\. en\., 49,\d\d° ş\. u\./);
    assert.match(прочитать('zh/namaz/kashgar.html'), /地点：[^<]*，39\.\d\d° 北纬，75\.\d\d° 东经。/);
    assert.match(прочитать('zh/namaz/kashgar.html'), /<h1>喀什礼拜时间<\/h1>/);
    assert.match(прочитать('ky/namaz/bishkek.html'), /<h1>Бишкек — намаз убакыттары<\/h1>/);
    assert.match(прочитать('tt/namaz/kazan.html'), /<h1>Казань — намаз вакытлары<\/h1>/);
  });

  await тест('города (владелец 03.12.2026): все места РК и УЗ, крупные города мира, одноимённые, соседи, списки по странам', async () => {
    const { ГОРОДА_KZ, ГОРОДА_UZ, ГЛАВНЫЕ, ГОРОДА_ЯЗЫКА, БЕЗ_СТРАНИЦЫ } = await import('./seo-cities.mjs');
    const есть = (п) => fs.existsSync(path.join(папка, п + '.html'));
    for (const id of ГОРОДА_KZ) for (const я of ['kk', 'ru', 'en']) assert.ok(есть(`${я}/namaz/${id}`), `${я}/namaz/${id}`);
    for (const id of ГОРОДА_UZ) for (const я of ['uz', 'ru', 'en']) assert.ok(есть(`${я}/namaz/${id}`), `${я}/namaz/${id}`);
    assert.ok(ГОРОДА_KZ.length + Object.keys(БЕЗ_СТРАНИЦЫ).length >= 168 && ГОРОДА_UZ.length + Object.keys(БЕЗ_СТРАНИЦЫ).length >= 176);
    const всего = Object.values(ГОРОДА_ЯЗЫКА).reduce((с, x) => с + x.length, 0);
    assert.ok(всего >= 2000 && ГОРОДА_ЯЗЫКА.en.length >= 800, `страниц городов ${всего}, en ${ГОРОДА_ЯЗЫКА.en.length}`);
    for (const п of ['en/namaz/tokyo', 'en/namaz/sao-paulo', 'ar/namaz/casablanca', 'tr/namaz/van', 'id/namaz/kuala-lumpur', 'ur/namaz/quetta', 'bn/namaz/sylhet', 'ru/namaz/novosibirsk', 'ky/namaz/tokmok', 'tt/namaz/nizhnekamsk', 'az/namaz/sheki', 'zh/namaz/kashgar', 'zh/namaz/mecca']) assert.ok(есть(п), п);
    // Одноимённые: Suzhou (Цзянсу) и Suzhou (Аньхой) — разные записи данных мира и уточнение в h1.
    const место = (п) => прочитать(п + '.html').match(/<p class="m">Place: ([^<]*)/)[1];
    assert.match(прочитать('en/namaz/suzhou.html'), /<h1>Prayer times in Suzhou \(Jiangsu\)<\/h1>/);
    assert.match(прочитать('en/namaz/suzhou-anhui.html'), /<h1>Prayer times in Suzhou \(Anhui\)<\/h1>/);
    assert.notEqual(место('en/namaz/suzhou'), место('en/namaz/suzhou-anhui'));
    assert.match(прочитать('ru/namaz/yangibozor-05.html'), /<h1>Время намаза — Янгибазар \(Хорезмская область\)<\/h1>/);
    // «Другие города» — не больше 12 ближайших и ссылка на весь список.
    const другие = прочитать('kk/namaz/almaty.html').split('<section class="np"><h2>Басқа қалалар</h2>')[1].split('</section>')[0];
    assert.equal((другие.match(/<li>/g) ?? []).length, 12);
    assert.match(другие, /<a href="\/kk\/namaz\/konaev">/);
    assert.match(другие, /<p><a href="\/kk\/namaz\/">/);
    // Список городов: оглавление стран, РК — по областям; хаб языка — только главные города.
    const список = прочитать('ru/namaz/index.html');
    assert.match(список, /<nav class="cn" aria-label="[^"]*"><a href="#c-kz">Казахстан<\/a><a href="#c-uz">Узбекистан<\/a>/);
    assert.match(список, /<section id="c-kz"><h2>Казахстан<\/h2><h3>Города республиканского значения<\/h3>/);
    assert.match(прочитать('en/namaz/index.html'), /<h3>Cities of national significance<\/h3>/);
    for (const я of Object.keys(ГЛАВНЫЕ)) {
      const хаб = прочитать(`${я}/index.html`);
      const блок = хаб.slice(хаб.indexOf(`<h2><a href="/${я}/namaz/">`), хаб.indexOf('</section>', хаб.indexOf(`<h2><a href="/${я}/namaz/">`)));
      assert.equal((блок.match(/<li>/g) ?? []).length, ГЛАВНЫЕ[я].length, я);
    }
  });

  {
    const { НЕТ_У_ВЕДОМСТВА } = await import('./seo-prayer.mjs');
    if (fs.existsSync(ФАЙЛ_КЭША('dumk', 'shchuchinsk', 2026))) {
      await тест('у ведомства нет таблицы пункта (сервер: no_official) — страница по расчёту, как в приложении', async () => {
        assert.equal(await загрузитьОфициальное('dumk', 'shchuchinsk', 2026), НЕТ_У_ВЕДОМСТВА);
        const D = JSON.parse(прочитать('kk/namaz/shchuchinsk.html').match(/<script type="application\/json" id="d">([^<]*)<\/script>/)[1]);
        assert.equal(D.o, 0);
        assert.equal(D.k, 'KZ');
      });
    } else console.log('  – нет отметки no_official в кэше — проверка пропущена');
  }

  await тест('алфавит (группа 2): уроки 1–7 — видео на языке страницы и VideoObject, урок 8 — без видео; без YouTube', () => {
    const зай = прочитать('kk/alphabet/zay.html');
    const источники = [...зай.matchAll(/<source src="([^"]+)"/g)].map((м) => м[1]);
    // Сначала 480p, запасной — 720p; в VideoObject contentUrl — 720p.
    assert.equal(источники.length, 2);
    assert.match(источники[0], /^\/aiustaz-media\/alifba\/zay-kk-480\.[0-9a-f]+\.mp4$/);
    assert.match(источники[1], /^\/aiustaz-media\/alifba\/zay-kk\.[0-9a-f]+\.mp4$/);
    const видеоLd = JSON.parse(/<script type="application\/ld\+json">(\{"@context":"https:\/\/schema\.org","@type":"VideoObject"[\s\S]*?)<\/script>/.exec(зай)[1]);
    assert.equal(видеоLd.contentUrl, `https://aiustaz.pro${источники[1]}`);
    assert.match(видеоLd.uploadDate, /^\d{4}-\d{2}-\d{2}T00:00:00\+05:00$/);
    // Название буквы в name — как в H1 («Буква Зай»).
    const ruЗай = прочитать('ru/alphabet/zay.html');
    assert.match(ruЗай, /<h1>Буква Зай — /);
    assert.match(ruЗай, /"name":"Арабский алфавит, урок 3: буква Зай"/);
    assert.match(зай, /<video [^>]*preload="none"/);
    assert.doesNotMatch(зай, /autoplay/);
    assert.match(зай, /синтезделген дауыс/);
    assert.match(зай, /"@type":"VideoObject"/);
    assert.match(зай, /media-src 'self'/);
    // Уроки 6 (нун) и 7 (йә) — с роликами с 03.12.2026; урок 8 (бә) — пока без видео (снимается).
    assert.match(прочитать('kk/alphabet/nun.html'), /<source src="\/aiustaz-media\/alifba\/nun-kk-480\.[0-9a-f]+\.mp4"/);
    assert.match(прочитать('ru/alphabet/nun.html'), /"@type":"VideoObject"/);
    assert.match(прочитать('kk/alphabet/ya.html'), /<source src="\/aiustaz-media\/alifba\/ya-kk-480\.[0-9a-f]+\.mp4"/);
    assert.match(прочитать('bn/alphabet/ya.html'), /"@type":"VideoObject"/);
    for (const ф of ['ru/alphabet/ba.html']) {
      const h = прочитать(ф);
      assert.doesNotMatch(h, /<video|VideoObject|media-src/, ф);
      assert.match(h, /alifba\/train\?n=\d+/, ф);
    }
    const все = fs.readdirSync(папка, { recursive: true }).filter((ф) => /^[a-z]{2}\/(?:alphabet|tajweed)\/.+\.html$/.test(ф));
    assert.ok(все.length >= 290, `страниц алфавита и таджвида ${все.length}`);
    for (const ф of все) assert.doesNotMatch(прочитать(ф), /youtube\.com|youtu\.be/i, ф);
  });

  await тест('алфавит: махрадж каждой из 28 букв — по связи приложения (content/makharij.json → буквы[id].махрадж)', () => {
    const мх = JSON.parse(fs.readFileSync(path.join(корень, '..', 'content', 'makharij.json'), 'utf8'));
    const связи = Array.isArray(мх.буквы) ? Object.fromEntries(мх.буквы.map((з) => [з.id, з])) : мх.буквы;
    const файлы = fs.readdirSync(path.join(папка, 'ru', 'alphabet')).filter((ф) => ф !== 'index.html');
    assert.equal(файлы.length, 28);
    for (const я of ['ru', 'kk'])
      for (const ф of файлы) {
        const id = ф.replace(/\.html$/, '');
        const ссылки = [...прочитать(`${я}/alphabet/${ф}`).matchAll(/href="\/[a-z]{2}\/tajweed\/makharij\/([a-z-]+)(?:\.html)?"/g)].map((м) => м[1]);
        assert.deepEqual(ссылки, [связи[id].махрадж], `${я}/alphabet/${id}`);
      }
    // Ревью группы 2: و — губы (№ 16), ي — середина языка (№ 7), а не «полость» (№ 1).
    assert.match(прочитать('ru/alphabet/waw.html'), /махрадж № 16 — /);
    assert.match(прочитать('ru/alphabet/ya.html'), /махрадж № 7 — /);
  });

  await тест('группа 3: разделы на своих языках, число страниц, хабы и подвал ссылаются на разделы', () => {
    const есть = (отн) => fs.existsSync(path.join(папка, отн));
    const число = (отн) => (есть(отн) ? fs.readdirSync(path.join(папка, отн)).filter((и) => и.endsWith('.html')).length : 0);
    for (const я of ['ru', 'kk', 'uz', 'en']) {
      assert.equal(число(`${я}/names`), 100, `${я}/names: 99 имён + раздел`);
      assert.equal(число(`${я}/salah`), 8, `${я}/salah: 7 разделов + вход`);
      assert.equal(число(`${я}/umra`) + число(`${я}/umra/hajj`) + число(`${я}/umra/madina`), 24, `${я}/umra: 6 + 12 + 4 шагов, дуа, вход`);
      for (const п of ['dhikr/index.html', 'dua/index.html', 'dhikr/ayat-al-kursi.html']) assert.ok(есть(`${я}/${п}`), `${я}/${п}`);
    }
    for (const я of ['ar', 'tr', 'id', 'ur', 'bn', 'ky', 'tt', 'az', 'zh']) for (const р of ['dhikr', 'dua', 'names', 'salah', 'umra', 'tajweed']) assert.ok(!есть(`${я}/${р}`), `${я}/${р}: в приложении — чужой язык, страниц нет`);
    for (const я of ['kk', 'bn', 'ky', 'tt', 'az', 'zh']) assert.ok(!есть(`${я}/hadith`), `${я}/hadith: в приложении — чужой перевод, страниц нет`);
    for (const я of ['ru', 'en', 'ar', 'tr', 'id', 'ur']) assert.ok(число(`${я}/hadith`) > 700, `${я}/hadith: ${число(`${я}/hadith`)}`);
    for (const я of ['ru', 'kk', 'uz', 'en', 'ar', 'tr', 'id', 'ur', 'bn', 'ky', 'tt', 'az', 'zh']) {
      for (const п of ['zakat', 'qibla', 'qada', 'about']) assert.ok(есть(`${я}/${п}.html`), `${я}/${п}`);
      const хаб = прочитать(`${я}/index.html`);
      assert.match(хаб, new RegExp(`href="/${я}/zakat"`));
      assert.match(хаб, new RegExp(`<footer[\\s\\S]*href="/${я}/about"[\\s\\S]*href="/account-delete\\.html"`));
    }
    // Хаб ru: блоки в порядке разделов, группа 3 — после таджвида.
    const хабRu = прочитать('ru/index.html');
    const место = (п) => хабRu.indexOf(`<h2><a href="/ru/${п}`);
    assert.ok(место('tajweed/') < место('dhikr/') && место('dhikr/') < место('salah/') && место('salah/') < место('hadith/') && место('hadith/') < место('qada'), 'порядок блоков хаба');
  });

  await тест('группа 3: аяты зикров и дуа = Tanzil по data-ref, аудио «Хисн» — из списка сервера, preload="none"', async () => {
    const сервер = await индексХисн([]);
    let аятов = 0;
    let аудио = 0;
    for (const отн of ['ru/dhikr/ayat-al-kursi.html', 'kk/dhikr/falaq.html', 'en/salah/dva-rakaata.html', 'uz/umra/duas.html', 'ru/dhikr/before-sleep.html']) {
      const html = прочитать(отн);
      for (const м of html.matchAll(/<span class="ar" lang="ar" dir="rtl" data-ref="([^"]+)">([^<]+)<\/span>/g)) {
        const текст = м[2].replace(/&quot;/g, '"').replace(/&amp;/g, '&');
        assert.equal(текст, текстПоСсылке(м[1]), `${отн}: ${м[1]}`);
        аятов++;
      }
      for (const м of html.matchAll(/<audio([^>]*)>/g)) {
        assert.match(м[1], / preload="none"/);
        assert.doesNotMatch(м[1], /autoplay/);
        const н = Number(м[1].match(/src="\/aiustaz-audio\/hisn\/(\d+)\.mp3"/)?.[1]);
        assert.ok(сервер.has(н), `${отн}: аудио ${н} нет в списке сервера`);
        аудио++;
      }
    }
    assert.ok(аятов >= 4, `аятов ${аятов}`);
    assert.match(прочитать('ru/dhikr/ayat-al-kursi.html'), /data-ref="2:255"/);
    assert.ok(аудио >= 1 || сервер.size === 0, 'ни одной записи «Хисн» на образцах');
  });

  await тест('группа 3: хадис скрыт в админке — страницы нет; «Проверил устаз» — вместо плашки', async () => {
    const настройки = await настройкиСодержимого([]);
    const скрыт = { скрыты: new Set([...настройки.скрыты, 10575]), проверены: { ...настройки.проверены, 10566: ['Тестовый устаз', '01.12.2026'] } };
    const р = await страницыХадисов({ вид: 'чистые', настройки: скрыт });
    assert.ok(!р.страницы.some((с) => /\/hadith\/10575$/.test(с.путь)), 'страница скрытого хадиса');
    assert.ok(!р.страницы.some((с) => с.html.includes('/hadith/10575"')), 'ссылка на скрытый хадис');
    const проверен = р.страницы.find((с) => с.путь === 'ru/hadith/10566').html;
    assert.match(проверен, /Проверил устаз: Тестовый устаз, 01\.12\.2026/);
    assert.doesNotMatch(проверен, /<span class="pl">/);
    // Без отметок — плашка, источник: номер HadeethEnc, степень и кто передал.
    const обычный = прочитать('ru/hadith/10575.html');
    assert.match(обычный, /<span class="pl">Черновик — проверяет устаз<\/span>/);
    assert.match(обычный, /href="https:\/\/hadeethenc\.com\/ru\/browse\/hadith\/10575"/);
    assert.match(обычный, /HadeethEnc № 10575/);
    assert.match(обычный, /<b>Степень: <span class="hx" lang="ru">/);
  });

  await тест('ревью 03.12.2026: Коран в хадисах и зикрах, без «Разъяснения», без «Хадис № n», видимая ссылка, uz-Cyrl', () => {
    // Детектор: аят без огласовок и с другим письмом алифа — находится; формула Сунны и обычная фраза — нет.
    assert.ok(цитатыКорана('قل هو الله احد الله الصمد لم يلد ولم يولد').flatMap((ц) => ц.аяты).includes('112:1'), 'сура 112 без огласовок');
    assert.equal(цитатыКорана('﴿ قُلْ ﴾').length, 1, 'текст в ﴿﴾ — всегда цитата');
    assert.equal(цитатыКорана('لا إله إلا الله وحده لا شريك له، له الملك وله الحمد وهو على كل شيء قدير').length, 0, 'тахлиль — формула Сунны');
    assert.equal(цитатыКорана('قدم حذيفة على عثمان وكان يغازي أهل الشام').length, 0);
    assert.ok(словоФетвы('Ваш намаз недействителен'));
    assert.ok(словоФетвы('Your prayer is not valid'));
    assert.equal(словоФетвы('Время намаза в Алматы'), null);
    assert.ok(ДУА_СУННЫ['dhikr:amsayna']?.includes('23:97'));
    // Хадисы с цитатой Корана и с постановлением — без страниц и без ссылок; только в ur — страница есть на других языках.
    const есть = (отн) => fs.existsSync(path.join(папка, отн));
    for (const id of [2977, 6003, 5141, 5401]) for (const я of ['ru', 'en', 'ar', 'tr', 'id', 'ur']) assert.ok(!есть(`${я}/hadith/${id}.html`), `${я}/hadith/${id}`);
    // Второй круг ревью: короткая цитата в скобках и кавычках — 5204 «حتى نزلت ((وقوموا لله قانتين))» (2:238), 3070
    // «إذ انبعث أشقاها» (91:12, аят целиком), 11237 «قرأ لهم: «إذا السماء انشقت»» (84:1) — без страниц на всех языках.
    for (const id of [5204, 3070, 11237]) for (const я of ['ru', 'en', 'ar', 'tr', 'id', 'ur', 'uz']) assert.ok(!есть(`${я}/hadith/${id}.html`), `${я}/hadith/${id}`);
    for (const я of ['ru', 'ar']) {
      const т121 = прочитать(`${я}/hadith/topic-121.html`);
      for (const id of [5401, 5204, 11237]) assert.ok(!т121.includes(`/hadith/${id}"`), `${я}/hadith/topic-121: ссылка на исключённый ${id}`);
    }
    assert.ok(цитатыКорана('حتى نزلت {وقوموا لله قانتين}؛ فأمرنا بالسكوت').some((ц) => ц.аяты.includes('2:238')), '{…} после نزلت');
    assert.ok(цитатыКорана('فقال: «إذِ انبَعَثَ أشقاها: انبعث لها رجل عزيز»').some((ц) => ц.аяты.includes('91:12')), 'аят целиком в «…»');
    assert.ok(цитатыКорана('قرأ لهم: «إذا السماء انْشَقَّتْ» فسجد').some((ц) => ц.аяты.includes('84:1')), '«…» после قرأ');
    assert.equal(цитатыКорана('فقال: «الله أكبر»، ثم قال: «سبحان الله وبحمده»').length, 0, 'обычные слова в кавычках');
    // Зикры и имена: без внутреннего номера в title (дубль — уточнение источником: «Коран, с:а»).
    assert.doesNotMatch(прочитать('en/dhikr/dhun-nun.html'), /<title>[^<]*№/);
    assert.match(прочитать('ru/names/11-al-mutakabbir.html'), /<title>Аль-Мутакаббир — одно из 99 имён Аллаха \| AI Ustaz<\/title>/);
    // Страница хадиса: без «Разъяснения» и «Пользы», без внутреннего номера; заголовок источника — в крошках и у соседей.
    const х = прочитать('ru/hadith/10575.html');
    assert.doesNotMatch(х, /<h2>(Разъяснение|Польза|Выводы)/);
    assert.doesNotMatch(х, /Хадис № \d/);
    assert.match(х, /<li aria-current="page" class="hx">Хузайфа ибн аль-Яман/);
    assert.match(х, /<title>Хузайфа ибн аль-Яман/);
    assert.match(х, /дословно с HadeethEnc\.com/);
    if (есть('id/hadith/5452.html')) assert.match(прочитать('id/hadith/5452.html'), /<h1 class="hx" lang="id">Rasulullah/, 'id/5452: огласовка в начале заголовка');
    // Зикр: блок хадиса с цитатой убран, дуа Сунны с фразой аята — data-sunna; аят — с видимой ссылкой «сура:аят».
    const ам = прочитать('ru/dhikr/amsayna.html');
    assert.ok(!ам.includes('/hadith/3008'), 'amsayna: блок хадиса 3008');
    assert.match(ам, /data-sunna="23:97"/);
    // Аят целиком внутри дуа Сунны (113:2) — следом текст Tanzil с видимой ссылкой.
    assert.match(прочитать('ru/dhikr/audhu-bi-kalimat.html'), /<p data-sunna="113:2" class="hd"[^>]*>[^<]*<\/p><p class="qa"><span class="ar" lang="ar" dir="rtl" data-ref="113:2">[^<]+<\/span> <a class="qr" href="\/ru\/quran\/113-al-falaq#a2">Коран, 113:2<\/a><\/p>/);
    for (const отн of ['ru/dhikr/travel.html', 'uz/umra/duas.html', 'en/dua/travel.html']) {
      if (!есть(отн)) continue;
      const html = прочитать(отн);
      const аяты = [...html.matchAll(/<span class="ar"[^>]* data-ref="(\d+):(\d+)[^"]*">[^<]*<\/span> <a class="qr" href="\/[a-z]{2}\/quran\/(\d+)-[^"#]*#a(\d+)">[^<]*\1:\2<\/a>/g)];
      assert.ok(аяты.length >= 1 && аяты.length === (html.match(/data-ref="/g) ?? []).length, `${отн}: аят без видимой ссылки`);
      assert.ok(аяты.every((м) => м[1] === м[3] && м[2] === м[4]), `${отн}: ссылка не на свой аят`);
    }
    assert.match(прочитать('ru/dhikr/travel.html'), /<a class="qr" href="\/ru\/quran\/43-az-zukhruf#a13">Коран, 43:13<\/a>/);
    // uz: страница хадиса на кириллице — lang и hreflang uz-Cyrl; оболочка — uz-Latn.
    const uz = прочитать('uz/hadith/10036.html');
    assert.match(uz, /<html lang="uz-Cyrl"/);
    assert.match(uz, /<header class="h" lang="uz-Latn">/);
    assert.match(прочитать('ru/hadith/10036.html'), /<link rel="alternate" hreflang="uz-Cyrl" href="https:\/\/aiustaz\.pro\/uz\/hadith\/10036">/);
    // «О проекте»: без строки о допустимых вариантах чтения.
    for (const я of ['ru', 'kk', 'uz', 'en', 'ar', 'tr', 'id', 'ur', 'bn', 'ky', 'tt', 'az', 'zh']) assert.doesNotMatch(прочитать(`${я}/about.html`), /Допустимые варианты чтения|Acceptable recitation variants|Рұқсат етілген оқу нұсқаларын|Joiz qiroat|Caiz kıraat|Variasi bacaan yang sah|جائز قراءتوں|أوجه القراءة الجائزة|কিরাআতের গ্রহণযোগ্য/);
  });

  await тест('группа 3: када без хиджры и без плашки; умра без строки ведомства; «О проекте» без проверки голосом', () => {
    const КД = словарьЭкрана('src/qada/texts.ts', 'СЛОВАРЬ_КАДА');
    const ОП = словарьЭкрана('src/screens/AboutScreen.tsx', 'СЛОВАРЬ');
    const УХ = словарьЭкрана('src/umra/texts.ts', 'СЛОВАРЬ_ХАДЖА');
    const экр = (с) => с.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    for (const я of ['ru', 'kk', 'uz', 'en', 'ar', 'tr', 'id', 'ur', 'bn', 'ky', 'tt', 'az', 'zh']) {
      const када = прочитать(`${я}/qada.html`);
      assert.ok(!када.includes(экр(КД.языки[я].как2)), `${я}/qada: пункт о хиджре`);
      assert.ok(када.includes(экр(КД.языки[я].как1)), `${я}/qada: нет «как считаем»`);
      assert.doesNotMatch(када, /class="pl"/);
      const о = прочитать(`${я}/about.html`);
      for (const к of ['чтоЭтоТекст', 'линия4', 'приватность2', 'приватность4']) if (ОП.языки[я][к]) assert.ok(!о.includes(экр(ОП.языки[я][к])), `${я}/about: ${к}`);
      assert.ok(о.includes(экр(ОП.языки[я].разработано)), `${я}/about: «Разработано в Казахстане»`);
      assert.ok(!прочитать(`${я}/zakat.html`).includes(экр(ОП.языки[я].разработано)), `${я}/zakat: «Разработано…» — только в «О проекте»`);
    }
    for (const я of ['ru', 'kk', 'uz', 'en']) {
      for (const отн of [`${я}/umra/index.html`, `${я}/umra/hajj/day9.html`, `${я}/umra/duas.html`]) assert.ok(!прочитать(отн).includes(экр(УХ.языки[я].книга)), `${отн}: строка книги с ведомством`);
      assert.doesNotMatch(прочитать(`${я}/umra/hajj/day9.html`), /ДУМК|QMDB|муфтият/i);
    }
  });

  await тест('официальные таблицы КЗ/УЗ: без таблицы сборка падает; расчёт — только MUGALIM_SEO_OFFICIAL=off', async () => {
    const было = { режим: process.env.MUGALIM_SEO_OFFICIAL, адрес: process.env.MUGALIM_SEO_OFFICIAL_URL };
    const мёртвый = 'http://127.0.0.1:9';
    try {
      // cache: файла нет — ошибка (год, которого нет в кэше).
      process.env.MUGALIM_SEO_OFFICIAL = 'cache';
      await assert.rejects(загрузитьОфициальное('dumk', 'almaty', 2031), /нет в кэше[\s\S]*MUGALIM_SEO_OFFICIAL=off/);
      // on: нет кэша и сервер не отвечает — ошибка, а не расчёт.
      process.env.MUGALIM_SEO_OFFICIAL = 'on';
      process.env.MUGALIM_SEO_OFFICIAL_URL = мёртвый;
      await assert.rejects(загрузитьОфициальное('dumk', 'almaty', 2031), /сервер не ответил[\s\S]*не собираются/);
      // on: кэш старше 12 ч, сервер не отвечает — ошибка (устаревшую таблицу молча не берём); сборка тоже падает.
      if (fs.existsSync(кэшАлматы)) {
        const ст = fs.statSync(кэшАлматы);
        const старый = (Date.now() - 13 * 3_600_000) / 1000;
        fs.utimesSync(кэшАлматы, ст.atime, старый);
        try {
          await assert.rejects(загрузитьОфициальное('dumk', 'almaty', 2026), /кэш старше 12 ч — не берём/);
          await assert.rejects(построитьSEO({ папкаСборки: папка, вид: 'чистые', сейчас: СЕЙЧАС }), /официальная таблица/);
          // cache: та же таблица любой давности — берётся (тесты без сети).
          process.env.MUGALIM_SEO_OFFICIAL = 'cache';
          assert.ok(await загрузитьОфициальное('dumk', 'almaty', 2026));
        } finally {
          fs.utimesSync(кэшАлматы, ст.atime, ст.mtime);
        }
      }
      // off: явно — расчёт, с предупреждением; страница без «официальных данных».
      process.env.MUGALIM_SEO_OFFICIAL = 'off';
      assert.equal(await загрузитьОфициальное('dumk', 'almaty', 2026), null);
      const р = await построитьSEO({ папкаСборки: папка, вид: 'чистые', сейчас: СЕЙЧАС });
      const алматы = р.страницы.find((с) => с.путь === 'ru/namaz/almaty').html;
      assert.match(алматы, /"o":0/);
      assert.doesNotMatch(алматы, /официальным данным/);
      assert.match(алматы, /Расчёт по методу, принятому в стране \(±1 мин\)/);
      assert.ok(р.предупреждения.some((п) => /MUGALIM_SEO_OFFICIAL=off/.test(п)));
    } finally {
      for (const [к, в] of [['MUGALIM_SEO_OFFICIAL', было.режим], ['MUGALIM_SEO_OFFICIAL_URL', было.адрес]]) {
        if (в === undefined) delete process.env[к];
        else process.env[к] = в;
      }
    }
  });

  // Отрицательные: порча → ожидаемая ошибка → откат.
  function порча(имя, файл, замена, ожидание) {
    return тест(`отрицательный: ${имя}`, () => {
      const п = path.join(папка, файл);
      const было = fs.existsSync(п) ? fs.readFileSync(п, 'utf8') : null;
      try {
        const стало = замена(было ?? '');
        assert.notEqual(стало, было, `${имя}: замена ничего не изменила`);
        fs.writeFileSync(п, стало);
        const { ошибки } = проверитьSEO(папка);
        assert.ok(ошибки.some((о) => ожидание.test(о)), `${имя}: нет ошибки ${ожидание}; есть: ${ошибки.slice(0, 5).join(' | ')}`);
      } finally {
        if (было === null) fs.rmSync(п);
        else fs.writeFileSync(п, было);
      }
    });
  }
  const сура1 = `ru/quran/${найтиСуру('ru', 1)}`;
  const сура112 = `ar/quran/${найтиСуру('ar', 112)}`;
  const один = (с, что, на) => {
    assert.ok(с.includes(что), `нет «${что.slice(0, 40)}»`);
    return с.replace(что, на);
  };

  await порча('буква аята', сура1, (с) => один(с, 'ٱلْحَمْدُ', 'ٱلْحَمدُ'), /Tanzil|аят/);
  await порча('лишний аят', сура112, (с) => один(с, '</ol>', '<li id="a5"><span class="ar">ٱللَّهُ</span> <i>5</i></li></ol>'), /аятов/);
  await порча('титул как у другой страницы', 'ru/namaz/astana.html', (с) => с.replace(/<title>[^<]*<\/title>/, прочитать('ru/namaz/almaty.html').match(/<title>[^<]*<\/title>/)[0]), /<title> как у/);
  await порча('титул длиннее 60', 'en/namaz/almaty.html', (с) => с.replace(/<title>/, '<title>' + 'x'.repeat(61)), /<title> \d+ знаков/);
  await порча('описание длиннее 160', 'tr/namaz/istanbul.html', (с) => с.replace(/(<meta name="description" content=")/, '$1' + 'a '.repeat(90)), /description \d+ знаков/);
  await порча('ссылка в никуда', 'ru/namaz/almaty.html', (с) => один(с, '<main class="w">', '<main class="w"><a href="/ru/namaz/atlantida">x</a>'), /несуществующее/);
  await порча('чужой домен', 'ru/namaz/almaty.html', (с) => один(с, '<main class="w">', '<main class="w"><a href="https://example.com/">x</a>'), /не на свой домен/);
  await порча('hreflang без пары', 'kk/namaz/almaty.html', (с) => с.replace(/<link rel="alternate" hreflang="ru"[^>]*>/, ''), /не взаимны/);
  await порча('сломанный JSON-LD', 'ru/namaz/almaty.html', (с) => один(с, '"@type":"BreadcrumbList"', '"@type":"BreadcrumbList",,'), /JSON-LD не разбирается/);
  await порча('без плашки «черновик»', 'ru/namaz/almaty.html', (с) => с.split('Черновик').join('Чернови'), /нет плашки/);
  await порча('бренд «AI Устаз»', 'ru/namaz/almaty.html', (с) => один(с, '<main class="w">', '<main class="w"><p>AI Устаз</p>'), /бренд не/);
  await порча('заглушка {город}', 'ru/namaz/almaty.html', (с) => один(с, '<main class="w">', '<main class="w"><p>Время в {город}</p>'), /заглушка/);
  await порча('похожий на Коран арабский вне аятов', 'ar/namaz/mecca.html', (с) => один(с, '<main class="w">', '<main class="w"><p>ٱلْحَمْدُ لِلَّهِ</p>'), /знаками Корана/);
  await порча('onclick', 'ru/namaz/almaty.html', (с) => один(с, '<main class="w">', '<main class="w" onclick="x()">'), /обработчик/);
  await порча('скрипт изменён без CSP', 'ru/namaz/almaty.html', (с) => с.replace(/<script>/, '<script>;'), /sha256/);
  await порча('второй H1', сура1, (с) => один(с, '<main class="w">', '<main class="w"><h1>x</h1>'), /<h1>: 2/);
  await порча('латиница в русском тексте', 'ru/namaz/almaty.html', (с) => один(с, '<main class="w">', '<main class="w"><p>Время prayer сегодня</p>'), /смесь языков/);
  await порча('двойная точка', 'ru/namaz/almaty.html', (с) => один(с, '<main class="w">', '<main class="w"><p>Место: 43.2° в. д..</p>'), /опечатка/);
  await порча('время в title', 'ru/namaz/astana.html', (с) => с.replace(/<title>/, '<title>Фаджр 05:40 — '), /время в title/);
  if (fs.existsSync(кэшАлматы))
    await порча('время ≠ официальной таблице', 'ru/namaz/almaty.html', (с) => с.replace(/("t":\[)(\d+)/, (_, а, ч) => а + (Number(ч) + 1)), /официальной таблице/);
  await порча('день недели ≠ шаблону дат', 'kk/namaz/almaty.html', (с) => с.replace(/(<tr id="r-2026-12-0\d"[^>]*><td>)([^<]*)/, (_, а, д) => а + д + 'x'), /≠ шаблону/);
  await порча('статическая таблица ≠ данным', 'en/namaz/london.html', (с) => с.replace(/(<tr id="r-2026-12-0\d"[^>]*><td>[^<]*<\/td><td>)(\d\d):/, (_, а, ч) => а + String((Number(ч) + 1) % 24).padStart(2, '0') + ':'), /таблица 2026-12/);
  await порча('canonical не на себя', 'ru/namaz/almaty.html', (с) => с.replace(/(<link rel="canonical" href=")[^"]*/, '$1https://aiustaz.pro/ru/namaz/astana'), /canonical/);
  await порча('страница не в карте сайта', КАРТЫ.namaz, (с) => с.replace(/<url><loc>https:\/\/aiustaz\.pro\/ru\/namaz\/almaty<\/loc>[\s\S]*?<\/url>/, ''), /нет в карте сайта/);
  await порча('сирота', 'ru/namaz/zz-sirota.html', () => прочитать('ru/namaz/almaty.html').replace(/ru\/namaz\/almaty"/g, 'ru/namaz/zz-sirota"'), /сирота/);
  await порча('robots.txt закрывает /ru/', 'robots.txt', (с) => с + '\nUser-agent: *\nDisallow: /ru/\n', /robots\.txt закрывает/);
  await порча('карта сайта — не XML', КАРТЫ.quran, (с) => с.replace('</urlset>', ''), /sitemap-quran\.xml/);

  // Группа 3.
  await порча('знак мусхафа в тексте источника (hd)', 'ru/dhikr/subhanallah.html', (с) => с.replace(/(<p class="hd"[^>]*>)/, '$1ٱ'), /знаками Корана/);
  await порча('аят зикра ≠ Tanzil', 'ru/dhikr/ayat-al-kursi.html', (с) => один(с, 'data-ref="2:255">', 'data-ref="2:255">ا'), /2:255 ≠ Tanzil/);
  await порча('аят без ссылки на Tanzil', 'en/salah/dva-rakaata.html', (с) => с.replace(/ data-ref="[^"]+"/, ''), /без ссылки на Tanzil/);
  await порча('зикр без плашки', 'kk/dhikr/ayat-al-kursi.html', (с) => с.replace(/<span class="pl">[^<]*<\/span>/g, ''), /нет плашки/);
  await порча('умра без плашки', 'en/umra/ihram.html', (с) => с.replace(/<span class="pl">[^<]*<\/span>/g, ''), /нет плашки/);
  await порча('плашка у када', 'ru/qada.html', (с) => один(с, '<h1>', '<span class="pl">Черновик</span><h1>'), /плашка у када/);
  await порча('хадис без ссылки на HadeethEnc', 'en/hadith/10575.html', (с) => с.replace(/https:\/\/hadeethenc\.com\/en\/browse\/hadith\/10575/g, 'https://hadeethenc.com/en/'), /HadeethEnc/);
  // Ревью 03.12.2026.
  await порча('цитата Корана без ссылки в тексте хадиса', 'ru/hadith/10575.html', (с) => один(с, '<p class="hd" lang="ar" dir="rtl">', '<p class="hd" lang="ar" dir="rtl">قل هو الله أحد الله الصمد '), /цитата Корана вне блока аята \(112:1/);
  await порча('цитата Корана в переводе зикра', 'ru/dhikr/subhanallah.html', (с) => один(с, '<main class="w">', '<main class="w"><p>إن الله وملائكته يصلون على النبي</p>'), /цитата Корана вне блока аята \(33:56/);
  await порча('аят зикра без видимой ссылки', 'ru/dhikr/travel.html', (с) => с.replace(/ <a class="qr" href="[^"]*">[^<]*<\/a>/, ''), /без видимой ссылки/);
  await порча('data-sunna не из списка', 'ru/dhikr/amsayna.html', (с) => один(с, 'data-sunna="23:97"', 'data-sunna="23:98"'), /data-sunna «23:98»|цитата Корана/);
  await порча('фетва в тексте страницы', 'ru/salah/index.html', (с) => один(с, '<main class="w">', '<main class="w"><p>Такой намаз недействителен.</p>'), /фетва/);
  await порча('фетва в title', 'en/umra/ihram.html', (с) => с.replace(/<title>/, '<title>Prayer not valid — '), /фетва \/ «недействительно» в title/);
  await порча('цитата в {…} после «نزلت»', 'ru/hadith/10575.html', (с) => один(с, '<p class="hd" lang="ar" dir="rtl">', '<p class="hd" lang="ar" dir="rtl">حتى نزلت {وقوموا لله قانتين}؛ '), /цитата Корана вне блока аята \(2:238/);
  await порча('аят целиком в «…»', 'ru/hadith/10575.html', (с) => один(с, '<p class="hd" lang="ar" dir="rtl">', '<p class="hd" lang="ar" dir="rtl">فقال: «إذ انبعث أشقاها: انبعث لها رجل» '), /цитата Корана вне блока аята \(91:12/);
  await порча('«…» после «قرأ»', 'ru/hadith/10575.html', (с) => один(с, '<p class="hd" lang="ar" dir="rtl">', '<p class="hd" lang="ar" dir="rtl">قرأ لهم: «إذا السماء انشقت» فسجد '), /цитата Корана вне блока аята \(84:1/);
  await порча('внутренний номер зикра в title', 'en/dhikr/dhun-nun.html', (с) => с.replace(/<title>[^<|]*/, (т) => т + ' № 23 '), /внутренний номер «№ 23»/);
  await порча('«Хадис № n»', 'ru/hadith/10575.html', (с) => один(с, '<p class="m">HadeethEnc № 10575</p>', '<p class="m">Хадис № 12</p>'), /Хадис № …/);
  await порча('строка о вариантах чтения', 'ru/about.html', (с) => один(с, '<main class="w">', '<main class="w"><p>Допустимые варианты чтения не считаем ошибкой.</p>'), /о проверке чтения голосом/);
  await порча('title со знака препинания', 'ru/hadith/10566.html', (с) => с.replace(/<title>/, '<title>، '), /<title> начинается со знака/);
  await порча('title с непарной кавычкой', 'ru/hadith/10599.html', (с) => с.replace(/<title>/, '<title>«'), /непарные кавычки/);
  await порча('uz-хадис с lang uz-Latn', 'uz/hadith/10036.html', (с) => с.replace('<html lang="uz-Cyrl"', '<html lang="uz-Latn"'), /нужен uz-Cyrl/);
  await порча('аудио не из списка сервера', 'ru/dhikr/before-sleep.html', (с) => с.replace(/\/aiustaz-audio\/hisn\/\d+\.mp3/, '/aiustaz-audio/hisn/99999.mp3'), /аудио не из списка/);
  await порча('аудио с preload="auto"', 'ru/dhikr/before-sleep.html', (с) => с.replace('preload="none"', 'preload="auto"'), /preload="none"/);
  await порча('хиджра на странице закята', 'en/zakat.html', (с) => один(с, '<h1>', '<p>Hijri year</p><h1>'), /хиджра/);

  await порча('имя страницы не по правилу nginx', 'ru/namaz/Almaty_X.html', () => прочитать('ru/namaz/almaty.html'), /имя не по правилу/);

  // Языки в tools/seo-nginx.conf = ЯЗЫКИ_SEO (03.12.2026: ky/tt/az/zh выкатили, а в nginx их не было — 404 на проде).
  await тест('nginx: в каждом правиле tools/seo-nginx.conf — все языки SEO, и только они', () => {
    const сниппет = fs.readFileSync(path.join(корень, '..', 'tools', 'seo-nginx.conf'), 'utf8');
    const наборы = [...сниппет.matchAll(/\(\?:([a-z|]+)\)/g)].map((м) => [...new Set(м[1].split('|'))].sort().join(','));
    assert.ok(наборы.length >= 4, `правил с языками: ${наборы.length}`);
    const нужно = [...ЯЗЫКИ_SEO].sort().join(',');
    for (const н of наборы) assert.equal(н, нужно, `в правиле nginx языки «${н}», а SEO — «${нужно}»`);
  });

  // nginx (если установлен): tools/seo-nginx.conf на этой сборке — чистые адреса, 301 со .html и без слеша, 404.
  const nginx = ['/usr/sbin/nginx', '/usr/local/sbin/nginx', '/usr/bin/nginx'].find((п) => fs.existsSync(п));
  if (nginx) {
    await тест('nginx: tools/seo-nginx.conf — 200 на чистых адресах, 301 на .html, index.html и каталог без слеша, 404', async () => {
      const н = fs.mkdtempSync(path.join(os.tmpdir(), 'aiustaz-nginx-'));
      const порт = 20000 + Math.floor(Math.random() * 20000);
      const сниппет = fs.readFileSync(path.join(корень, '..', 'tools', 'seo-nginx.conf'), 'utf8').replaceAll('/opt/world/web/dist/aiustaz', папка);
      fs.writeFileSync(path.join(н, 'seo.conf'), сниппет);
      const врем = path.join(н, 'tmp');
      fs.mkdirSync(врем);
      fs.writeFileSync(
        path.join(н, 'nginx.conf'),
        `${process.getuid?.() === 0 ? 'user root; ' : ''}worker_processes 1; daemon off; pid ${н}/nginx.pid; error_log ${н}/error.log;\n` +
          `events {}\nhttp { include /etc/nginx/mime.types; access_log off; client_body_temp_path ${врем}; proxy_temp_path ${врем}; fastcgi_temp_path ${врем}; uwsgi_temp_path ${врем}; scgi_temp_path ${врем};\n` +
          `server { listen 127.0.0.1:${порт}; root ${папка}; index index.html; include ${н}/seo.conf; location / { try_files $uri =404; } } }\n`,
      );
      const { spawn, execFileSync } = await import('node:child_process');
      execFileSync(nginx, ['-t', '-q', '-c', path.join(н, 'nginx.conf'), '-p', н]);
      const процесс = spawn(nginx, ['-c', path.join(н, 'nginx.conf'), '-p', н], { stdio: 'ignore' });
      try {
        const база = `http://127.0.0.1:${порт}`;
        let готов = false;
        for (let i = 0; i < 50 && !готов; i++) {
          готов = await fetch(база + '/ru/').then(() => true, () => false);
          if (!готов) await new Promise((r) => setTimeout(r, 100));
        }
        const ждём = {
          '/ru/namaz/almaty': [200, 'ru/namaz/almaty.html'],
          '/ru/': [200, 'ru/index.html'],
          '/ar/quran/': [200, 'ar/quran/index.html'],
          [`/ar/quran/${найтиСуру('ar', 112).replace('.html', '')}`]: [200, `ar/quran/${найтиСуру('ar', 112)}`],
          '/ru': [301, '/ru/'],
          '/kk/namaz?x=1': [301, '/kk/namaz/?x=1'],
          '/ru/namaz/almaty.html': [301, '/ru/namaz/almaty'],
          '/ru/namaz/index.html': [301, '/ru/namaz/'],
          '/ru/index.html': [301, '/ru/'],
          '/ru/index': [301, '/ru/'],
          '/ru/namaz/index': [301, '/ru/namaz/'],
          '/ar/quran/index?x=1': [301, '/ar/quran/?x=1'],
          '/ru/namaz/index/': [404],
          '/ru/namaz/atlantida': [404],
          '/ru/namaz/almaty/': [404],
          '/rux': [404],
          '/sitemap.xml': [200, 'sitemap.xml'],
          '/ru/umra/hajj/day9': [200, 'ru/umra/hajj/day9.html'],
          '/ru/zakat': [200, 'ru/zakat.html'],
          '/ur/hadith/': [200, 'ur/hadith/index.html'],
          '/kk/salah': [301, '/kk/salah/'],
          '/ru/umra/hajj': [404],
          '/ru/zakat/': [404],
          '/sitemap-hadith.xml': [200, 'sitemap-hadith.xml'],
          '/index.html': [200, 'index.html'],
        };
        for (const [адрес, [код, что]] of Object.entries(ждём)) {
          const о = await fetch(база + адрес, { redirect: 'manual' });
          assert.equal(о.status, код, адрес);
          if (код === 200) assert.equal(await о.text(), прочитать(что), адрес);
          if (код === 301) assert.equal(new URL(о.headers.get('location'), база).href.replace(база, ''), что, адрес);
        }
      } finally {
        процесс.kill('SIGQUIT');
        await new Promise((r) => процесс.once('exit', r));
        fs.rmSync(н, { recursive: true, force: true });
      }
    });
  } else console.log('  – nginx не установлен: tools/seo-nginx.conf не проверен');

  await тест('после откатов — снова без ошибок', () => assert.deepEqual(проверитьSEO(папка).ошибки, []));
} finally {
  for (const п of [папка, папкаHtml]) fs.rmSync(п, { recursive: true, force: true });
}
console.log(`test-seo: ${проверок} проверок — OK (папки SEO: ${ПАПКИ_SEO.join(', ')})`);
