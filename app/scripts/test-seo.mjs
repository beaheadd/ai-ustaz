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
 * Запуск: npm run test:seo (сначала npm run export:web — нужен dist).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { записатьSEO, построитьSEO, ПАПКИ_SEO, КАРТЫ } from './seo-pages.mjs';
import { проверитьSEO } from './check-seo.mjs';
import { ФАЙЛ_КЭША, разжатьСтроки, загрузитьОфициальное } from './seo-prayer.mjs';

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
    assert.ok(р.страниц > 1200, `страниц ${р.страниц}`);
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
    const все = fs.readdirSync(папка, { recursive: true }).filter((ф) => /^(?:ru|kk|uz|en|ar|tr|id|ur|bn)\/namaz\/.+\.html$/.test(ф));
    assert.ok(все.length > 200);
    const ВАШ = /вашей страны|еліңіздің|mamlakatingiz|your country|في بلدك|ülkenizin|negara Anda|آپ کے ملک|আপনার দেশের/i;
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
    for (const я of ['ru', 'kk', 'uz', 'en', 'ar', 'tr', 'id', 'ur', 'bn'])
      assert.doesNotMatch(прочитать(`${я}/index.html`), /проверкой чтения|оқуды тексеретін|oʻqishni tekshiradigan|reading check|فحص التلاوة|okuma kontrollü|pemeriksaan bacaan|تلاوت کی جانچ|তিলাওয়াত যাচাই/, я);
    // Координаты и углы — один десятичный разделитель на странице.
    assert.match(прочитать('ru/namaz/almaty.html'), /Место: [^<]*— 43,\d\d° с\. ш\., 76,\d\d° в\. д\./);
    assert.match(прочитать('en/namaz/london.html'), /— 51\.\d\d° N, 0\.\d\d° W/);
    // og:locale — язык_ТЕРРИТОРИЯ.
    assert.match(прочитать('kk/namaz/almaty.html'), /<meta property="og:locale" content="kk_KZ">/);
    assert.match(прочитать('bn/index.html'), /<meta property="og:locale" content="bn_BD">/);
  });

  await тест('алфавит (группа 2): уроки 1–6 — видео на языке страницы и VideoObject, урок 7 — без видео; без YouTube', () => {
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
    // Урок 6 (нун) — с роликом с 03.12.2026; урок 7 (йа) — пока без видео (ждёт одобрения владельца).
    assert.match(прочитать('kk/alphabet/nun.html'), /<source src="\/aiustaz-media\/alifba\/nun-kk-480\.[0-9a-f]+\.mp4"/);
    assert.match(прочитать('ru/alphabet/nun.html'), /"@type":"VideoObject"/);
    for (const ф of ['ru/alphabet/ya.html']) {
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

  await порча('имя страницы не по правилу nginx', 'ru/namaz/Almaty_X.html', () => прочитать('ru/namaz/almaty.html'), /имя не по правилу/);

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
