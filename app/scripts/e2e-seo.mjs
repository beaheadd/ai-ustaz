/**
 * Браузерная проверка SEO-страниц (scripts/seo-pages.mjs) на ширине телефона 390 px — после npm run export:web.
 * Владелец 02.12.2026: «всю работу делай тщательно без ошибок! СЕО хорошо проработай!» (через ведущего: снимки 390 px,
 * Lighthouse ≥ 95 по SEO и доступности, без блокирующего отрисовку JS).
 *   1. Образцы (kk Алматы, ru Москва и Ташкент, tr Стамбул, ar Мекка, ru сура 1, ar сура 112, ur сура 36, хабы):
 *      200; без ошибок консоли; ни одного запроса на чужой адрес; нет горизонтальной прокрутки (scrollWidth ≤ 390);
 *      lang/dir как у языка (ar, ur — rtl); мельче 12 px текста нет; у картинок есть alt; у ссылок — текст.
 *   2. Время намаза (часы браузера подменены): отсчёт до следующего намаза верный (имя и минуты из данных страницы);
 *      между асром шафиитов и ханафитов переключатель «Аср» меняет и время в карточке, и следующий намаз; строка
 *      через 40 дней после сборки (страница не пересобиралась) — карточка и таблица месяца этого дня, подсвечена одна
 *      строка «сегодня»; за пределами 13 месяцев данных — плашка «устарело», отсчёт, карточка и таблица скрыты.
 *   Ночь перевода часов (Нью-Йорк, 14.03.2027 01:30 EST): отсчёт до фаджра — по моментам UTC (ревью 02.12.2026).
 *   3. Коран: шрифт Amiri (семейство AQ) загружен (document.fonts), аятов на странице = Tanzil.
 *   3а. Группа 3 (зикры, дуа, 99 имён, намаз, умра, хадисы, закят, кибла, када, «О проекте»): образцы — как в п. 1; на
 *      странице зикра аят — шрифтом Amiri, аудио «Хисн» — <audio preload="none"> без запроса до нажатия.
 *   4. Lighthouse (если задан LIGHTHOUSE=путь к CLI lighthouse — в зависимости проекта его нет): 7 страниц групп 1–3,
 *      мобильный профиль, SEO и доступность ≥ 0,95, блокирующих отрисовку ресурсов нет.
 * Снимки: SEO_SHOTS=папка (390 × 844, по экрану и целиком).
 * Запуск: npm run test:seo (вместе с test-seo.mjs) или node scripts/e2e-seo.mjs.
 */
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { запуститьСервер } from './serve-test.mjs';
import { разжатьСтроки } from './seo-prayer.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(корень, 'dist');
if (!fs.existsSync(path.join(dist, 'ru', 'namaz', 'almaty.html'))) {
  console.error('нет SEO-страниц в dist — сначала npm run export:web');
  process.exit(1);
}
const СНИМКИ = process.env.SEO_SHOTS ? path.resolve(process.env.SEO_SHOTS) : null;
if (СНИМКИ) fs.mkdirSync(СНИМКИ, { recursive: true });

const ОБРАЗЦЫ = [
  'kk/namaz/almaty',
  'ru/namaz/moscow',
  'ru/namaz/toshkent',
  'tr/namaz/istanbul',
  'ar/namaz/mecca',
  'ru/quran/1-al-fatihah',
  'ar/quran/112-al-ikhlas',
  'ur/quran/36-ya-sin',
  'ru/',
  'kk/namaz/',
  'ar/quran/',
  'kk/alphabet/zay',
  'ar/alphabet/nun',
  'bn/alphabet/ra',
  'ru/alphabet/',
  'ru/tajweed/',
  'kk/tajweed/makharij/',
  'ru/tajweed/makharij/jawf',
  // Группа 3.
  'ru/dhikr/ayat-al-kursi',
  'kk/dhikr/',
  'ru/dhikr/travel', // ревью 03.12.2026: аяты с видимой ссылкой «Коран, с:а»
  'en/dua/',
  'uz/names/11-al-mutakabbir',
  'ru/salah/dva-rakaata',
  'en/umra/hajj/day9',
  'ar/hadith/10575',
  'ur/hadith/10011',
  'uz/hadith/topic-12',
  'ru/zakat',
  'ar/qibla',
  'bn/qada',
  'ru/about',
  // ky, tt, az, zh (этап 3, 03.12.2026).
  'ky/namaz/bishkek',
  'zh/namaz/kashgar',
  'tt/quran/1-al-fatihah',
  'az/zakat',
  'zh/alphabet/ba',
];
const ДАННЫЕ = (отн) => {
  const D = JSON.parse(fs.readFileSync(path.join(dist, отн + '.html'), 'utf8').match(/<script type="application\/json" id="d">([^<]*)<\/script>/)[1]);
  return { ...D, t: разжатьСтроки(D.t), c: D.c ? разжатьСтроки(D.c) : 0 };
};

/** Местные «день, минуты от полуночи» в поясе tz → момент UTC (мс). */
function местноеВUTC(день, минуты, tz) {
  const [г, м, д] = день.split('-').map(Number);
  const догадка = Date.UTC(г, м - 1, д) + минуты * 60000;
  const ч = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      .formatToParts(new Date(догадка))
      .map((п) => [п.type, п.value]),
  );
  const сдвиг = Date.UTC(+ч.year, +ч.month - 1, +ч.day, +ч.hour % 24, +ч.minute) - догадка;
  return догадка - сдвиг;
}
const деньПлюс = (день, н) => new Date(Date.parse(день + 'T00:00:00Z') + н * 864e5).toISOString().slice(0, 10);

let проверок = 0;
async function тест(имя, ф) {
  await ф();
  проверок++;
  console.log('  ✓ ' + имя);
}

const сервер = await запуститьСервер({ порт: 0, папка: dist });
const браузер = await chromium.launch();
try {
  async function открыть(отн, { время } = {}) {
    const контекст = await браузер.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: СНИМКИ ? 2 : 1 });
    // Ролики и постеры /aiustaz-media/… в сборке нет (их отдаёт nginx aiustaz.pro): постер — свой значок, ролик — 204.
    await контекст.route('**/aiustaz-media/**', (з) =>
      /\.(jpg|png|webp)$/.test(new URL(з.request().url()).pathname)
        ? з.fulfill({ status: 200, contentType: 'image/png', body: fs.readFileSync(path.join(dist, 'favicon-192x192.png')) })
        : з.fulfill({ status: 204 }),
    );
    // Записи «Хисн» /aiustaz-audio/… в сборке нет (их отдаёт nginx): тишина 204; запросы считаются.
    const аудио = [];
    await контекст.route('**/aiustaz-audio/**', (з) => (аудио.push(з.request().url()), з.fulfill({ status: 204 })));
    const стр = await контекст.newPage();
    const ошибки = [];
    const чужие = [];
    стр.on('console', (м) => м.type() === 'error' && ошибки.push(м.text()));
    стр.on('pageerror', (е) => ошибки.push(е.message));
    стр.on('request', (з) => !з.url().startsWith(сервер.адрес) && чужие.push(з.url()));
    if (время !== undefined) await стр.clock.install({ time: время });
    const ответ = await стр.goto(`${сервер.адрес}/${отн}`, { waitUntil: 'load' });
    return { контекст, стр, ответ, ошибки, чужие, аудио };
  }

  for (const отн of ОБРАЗЦЫ) {
    await тест(`${отн}: 200, без ошибок и чужих запросов, 390 px без прокрутки вбок, lang/dir, шрифт ≥ 12 px, alt`, async () => {
      const { контекст, стр, ответ, ошибки, чужие } = await открыть(отн);
      assert.equal(ответ.status(), 200);
      await стр.evaluate(() => document.fonts.ready);
      const и = await стр.evaluate(() => {
        const мелкие = [];
        for (const э of document.body.querySelectorAll('*')) {
          if (!э.offsetParent && getComputedStyle(э).position !== 'fixed') continue;
          const текст = [...э.childNodes].some((у) => у.nodeType === 3 && у.textContent.trim());
          if (текст && parseFloat(getComputedStyle(э).fontSize) < 12) мелкие.push(э.tagName + ':' + э.textContent.trim().slice(0, 20));
        }
        return {
          ширина: document.documentElement.scrollWidth,
          окно: innerWidth,
          lang: document.documentElement.lang,
          dir: document.documentElement.dir || 'ltr',
          мелкие,
          безAlt: [...document.images].filter((к) => !к.hasAttribute('alt')).length,
          пустыеСсылки: [...document.links].filter((с) => !с.textContent.trim() && !с.getAttribute('aria-label')).map((с) => с.href),
          h1: document.querySelectorAll('h1').length,
        };
      });
      assert.ok(и.ширина <= и.окно, `ширина ${и.ширина} > ${и.окно}`);
      const язык = отн.split('/')[0];
      // uz: хадисы и их разделы — кириллица HadeethEnc (uz-Cyrl, ревью 03.12.2026), остальное — латиница.
      // az, zh — письмо в теге (az-Latn, zh-Hans), как seo-shell ЯЗЫК_HTML (03.12.2026).
      assert.equal(и.lang, язык === 'uz' ? (/^uz\/hadith\/(\d+|topic-\d+)$/.test(отн) ? 'uz-Cyrl' : 'uz-Latn') : ({ az: 'az-Latn', zh: 'zh-Hans' }[язык] ?? язык));
      assert.equal(и.dir, ['ar', 'ur'].includes(язык) ? 'rtl' : 'ltr');
      assert.deepEqual(и.мелкие, []);
      assert.equal(и.безAlt, 0);
      assert.deepEqual(и.пустыеСсылки, []);
      assert.equal(и.h1, 1);
      assert.deepEqual(ошибки, []);
      assert.deepEqual(чужие, []);
      if (СНИМКИ) {
        const имя = отн.replace(/\/$/, '/index').replace(/\//g, '_');
        await стр.screenshot({ path: path.join(СНИМКИ, `${имя}.png`) });
        await стр.screenshot({ path: path.join(СНИМКИ, `${имя}-full.png`), fullPage: true });
      }
      await контекст.close();
    });
  }

  for (const отн of ['kk/namaz/almaty', 'tr/namaz/istanbul', 'ar/namaz/mecca']) {
    await тест(`${отн}: отсчёт, переключатель «Аср», подсветка «сегодня», «устарело»`, async () => {
      const D = ДАННЫЕ(отн);
      // Без ежедневной пересборки: открываем через 40 дней после первого дня данных — другой месяц, чем в статике.
      const i = 40;
      const день = деньПлюс(D.s, i);
      assert.ok(D.t.length >= 365 && D.m.length === 13, `данных ${D.t.length} дней, месяцев ${D.m.length}`);
      const [фаджр, , зухр, асрХ, асрШ, магриб] = D.t[i];
      assert.ok(асрШ < асрХ, 'аср шафиитов раньше ханафитского');
      // 1) Между фаджром и зухром: следующий — зухр.
      const сейчас1 = Math.floor((фаджр + зухр) / 2);
      let { контекст, стр, ошибки } = await открыть(отн, { время: местноеВUTC(день, сейчас1, D.z) });
      const отсчёт = await стр.textContent('#nx');
      assert.ok(отсчёт.includes(D.n[2]), `«${отсчёт}» — нужен ${D.n[2]}`);
      const м = зухр - сейчас1;
      assert.ok(отсчёт.includes(String(Math.floor(м / 60))) && отсчёт.includes(String(м % 60)), `«${отсчёт}»: через ${м} мин`);
      assert.deepEqual(await стр.$$eval('tr.td', (с) => с.map((э) => э.id)), [`r-${день}`]);
      const чм = (м) => `${String(Math.floor(м / 60) % 24).padStart(2, '0')}:${String(м % 60).padStart(2, '0')}`;
      assert.equal(await стр.textContent('#t-fajr'), чм(фаджр), 'карточка — время этого дня');
      assert.equal(await стр.textContent('#mh'), D.m[1], 'заголовок таблицы — месяц этого дня');
      // Дата — на языке страницы и в браузере без данных локали (Chromium без полного ICU: kk → «2026 M12 3, Thu»).
      const ЯЗЫК = { kk: 'kk', tr: 'tr', ar: 'ar-u-nu-latn' }[отн.split('/')[0]];
      const полдень = new Date(Date.parse(день) + 432e5);
      const ждёмДату = new Intl.DateTimeFormat(ЯЗЫК, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(полдень);
      const ждёмДень = new Intl.DateTimeFormat(ЯЗЫК, { weekday: 'short', day: 'numeric', timeZone: 'UTC' }).format(полдень);
      assert.equal(await стр.textContent('#dg'), ждёмДату, 'дата карточки');
      assert.equal(await стр.textContent('tr.td td'), ждёмДень, 'день в таблице');
      await контекст.close();
      // 2) Между асрами: ханафитский — следующий аср; шафиитский — магриб.
      const сейчас2 = Math.floor((асрШ + асрХ) / 2);
      ({ контекст, стр, ошибки } = await открыть(отн, { время: местноеВUTC(день, сейчас2, D.z) }));
      assert.ok((await стр.textContent('#nx')).includes(D.n[3]), 'ханафитский: следующий — аср');
      const видимыйАср = () => стр.evaluate(() => [...document.querySelectorAll('#t-asrH, #t-asrS')].filter((э) => э.offsetParent).map((э) => э.id));
      assert.deepEqual(await видимыйАср(), ['t-asrH']);
      await стр.click('#as');
      assert.ok((await стр.textContent('#nx')).includes(D.n[4]), 'шафиитский: следующий — магриб');
      assert.deepEqual(await видимыйАср(), ['t-asrS']);
      assert.equal(await стр.getAttribute('#as', 'aria-pressed'), 'true');
      await стр.click('#ah');
      assert.deepEqual(await видимыйАср(), ['t-asrH']);
      assert.ok(магриб > асрХ);
      assert.deepEqual(ошибки, []);
      await контекст.close();
      // 3) Последний день данных — ещё без плашки; на следующий день данных нет — «устарело», отсчёт скрыт.
      ({ контекст, стр, ошибки } = await открыть(отн, { время: местноеВUTC(деньПлюс(D.s, D.t.length - 1), 600, D.z) }));
      assert.equal(await стр.isVisible('#st'), false, 'последний день данных — не устарело');
      assert.equal(await стр.isVisible('#c'), true, 'последний день данных — карточка видна');
      await контекст.close();
      ({ контекст, стр, ошибки } = await открыть(отн, { время: местноеВUTC(деньПлюс(D.s, D.t.length), 600, D.z) }));
      assert.equal(await стр.isVisible('#st'), true, 'плашка «устарело»');
      assert.equal(await стр.isVisible('#nx'), false, 'отсчёт скрыт');
      // Ревью 02.12.2026: за пределами данных — ни времени, ни таблицы; только плашка и кнопка приложения.
      for (const с of ['#c', '#t-fajr', '#mh', '#tb', '#pr']) assert.equal(await стр.isVisible(с), false, `${с} скрыт`);
      assert.equal(await стр.isVisible('main p.np a.btn'), true, 'кнопка «Открыть в AI Ustaz»');
      assert.deepEqual(ошибки, []);
      await контекст.close();
    });
  }

  await тест('en/namaz/new-york: ночь перевода часов (14.03.2027, 01:30 EST) — отсчёт до фаджра по моментам UTC, без сдвига на час', async () => {
    const отн = 'en/namaz/new-york';
    const D = ДАННЫЕ(отн);
    const день = '2027-03-14';
    const i = Math.round((Date.parse(день) - Date.parse(D.s)) / 864e5);
    const фаджр = D.t[i][0];
    // Минуты в данных — от полуночи со смещением пояса на 12:00 UTC дня (в этот день — EDT, UTC−4).
    const момент = Date.UTC(2027, 2, 14) + 240 * 60000 + фаджр * 60000;
    const стена = new Intl.DateTimeFormat('en-US', { timeZone: D.z, hourCycle: 'h23', hour: '2-digit', minute: '2-digit' }).format(new Date(момент));
    const чм = (м) => `${String(Math.floor(м / 60) % 24).padStart(2, '0')}:${String(м % 60).padStart(2, '0')}`;
    assert.equal(стена, чм(фаджр), 'момент фаджра = времени на карточке по часам Нью-Йорка');
    const сейчас = Date.UTC(2027, 2, 14, 6, 30); // 01:30 EST — до перевода часов (02:00 → 03:00)
    const м = Math.ceil((момент - сейчас) / 60000);
    assert.ok(м >= 180 && м <= 260, `до фаджра ${м} мин`);
    const { контекст, стр, ошибки } = await открыть(отн, { время: сейчас });
    const ждём = (мин) => D.x[0].replace('{намаз}', D.n[0]).replace('{через}', D.x[1].replace('{ч}', String(Math.floor(мин / 60))).replace('{м}', String(мин % 60)));
    const отсчёт = await стр.textContent('#nx');
    assert.equal(отсчёт, ждём(м), `«${отсчёт}»`);
    assert.notEqual(отсчёт, ждём(м + 60), 'не по стенным часам (на час больше)');
    assert.equal(await стр.textContent('#t-fajr'), чм(фаджр));
    assert.deepEqual(ошибки, []);
    await контекст.close();
    console.log(`    Нью-Йорк ${день} 01:30 EST: фаджр ${чм(фаджр)} EDT, «${отсчёт}»`);
  });

  await тест('kk/alphabet/zay: видеоурок на казахском (свой файл, без автозапуска), постер, задания буквы 3', async () => {
    const { контекст, стр, ошибки } = await открыть('kk/alphabet/zay');
    const в = await стр.evaluate(() => {
      const v = document.querySelector('video');
      return { src: v.querySelector('source').getAttribute('src'), запасной: v.querySelectorAll('source')[1]?.getAttribute('src'), poster: v.getAttribute('poster'), autoplay: v.autoplay, preload: v.preload, ширина: v.getBoundingClientRect().width };
    });
    // Сначала облегчённый 480p, запасной — 720p (он же contentUrl в VideoObject).
    assert.match(в.src, /^\/aiustaz-media\/alifba\/zay-kk-480\.[0-9a-f]{8}\.mp4$/);
    assert.match(в.запасной, /^\/aiustaz-media\/alifba\/zay-kk\.[0-9a-f]{8}\.mp4$/);
    assert.match(в.poster, /^\/aiustaz-media\/alifba\/zay-kk\.[0-9a-f]{8}\.jpg$/);
    assert.equal(в.autoplay, false);
    assert.equal(в.preload, 'none');
    assert.ok(в.ширина > 200 && в.ширина <= 360, `ширина видео ${в.ширина}`);
    const задания = await стр.getAttribute('a.btn[href*="alifba/train"]', 'href');
    assert.match(задания, /lang=kk&.*utm_campaign=alifba-s03#\/alifba\/train\?n=3$/);
    assert.deepEqual(ошибки, []);
    await контекст.close();
  });

  for (const [отн, аятов] of [['ru/quran/1-al-fatihah', 7], ['ar/quran/112-al-ikhlas', 4], ['ur/quran/36-ya-sin', 83]]) {
    await тест(`${отн}: шрифт Amiri загружен, аятов ${аятов}`, async () => {
      const { контекст, стр } = await открыть(отн);
      await стр.evaluate(() => document.fonts.ready);
      const и = await стр.evaluate(() => ({
        шрифт: [...document.fonts].some((ш) => ш.status === 'loaded' && ш.family.replace(/"/g, '') === 'AQ'),
        аятов: document.querySelectorAll('ol.q > li').length,
        dir: getComputedStyle(document.querySelector('ol.q')).direction,
      }));
      assert.ok(и.шрифт, 'Amiri не загружен');
      assert.equal(и.аятов, аятов);
      assert.equal(и.dir, 'rtl');
      await контекст.close();
    });
  }

  await тест('ru/dhikr/before-sleep и ayat-al-kursi: аят шрифтом Amiri = data-ref 2:255, аудио «Хисн» без запроса до нажатия', async () => {
    {
      const { контекст, стр, ошибки } = await открыть('ru/dhikr/ayat-al-kursi');
      await стр.evaluate(() => document.fonts.ready);
      const и = await стр.evaluate(() => ({
        шрифт: [...document.fonts].some((ш) => ш.status === 'loaded' && ш.family.replace(/"/g, '') === 'AQ'),
        ссылка: document.querySelector('span.ar')?.dataset.ref,
        плашка: document.querySelector('.pl')?.textContent,
      }));
      assert.ok(и.шрифт, 'Amiri не загружен');
      assert.equal(и.ссылка, '2:255');
      assert.ok(и.плашка, 'нет плашки «черновик»');
      assert.deepEqual(ошибки, []);
      await контекст.close();
    }
    const { контекст, стр, ошибки, аудио } = await открыть('ru/dhikr/before-sleep');
    const а = await стр.evaluate(() => [...document.querySelectorAll('audio')].map((э) => ({ preload: э.preload, autoplay: э.autoplay, src: э.getAttribute('src'), подпись: э.getAttribute('aria-label') })));
    assert.ok(а.length >= 1, 'нет <audio>');
    for (const з of а) {
      assert.equal(з.preload, 'none');
      assert.equal(з.autoplay, false);
      assert.match(з.src, /^\/aiustaz-audio\/hisn\/\d+\.mp3$/);
      assert.ok(з.подпись);
    }
    await стр.waitForTimeout(300);
    assert.deepEqual(аудио, [], 'запрос записи до нажатия');
    assert.deepEqual(ошибки, []);
    await контекст.close();
  });

  const LH = process.env.LIGHTHOUSE;
  if (LH) {
    for (const отн of ['kk/namaz/almaty', 'ar/quran/112-al-ikhlas', 'ru/quran/', 'kk/alphabet/zay', 'ru/dhikr/ayat-al-kursi', 'ar/hadith/10575', 'en/umra/hajj/day9']) {
      await тест(`Lighthouse ${отн}: SEO и доступность ≥ 0,95, блокирующих отрисовку ресурсов нет`, async () => {
        const файл = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'aiustaz-lh-')), 'отчёт.json');
        // Асинхронно: сервер страниц живёт в этом же процессе и должен отвечать, пока идёт Lighthouse.
        await promisify(execFile)(LH, [`${сервер.адрес}/${отн}`, '--only-categories=seo,accessibility,performance,best-practices', '--form-factor=mobile', '--chrome-flags=--headless=new --no-sandbox', '--output=json', `--output-path=${файл}`, '--quiet'], {
          env: { ...process.env, CHROME_PATH: process.env.CHROME_PATH ?? chromium.executablePath() },
          timeout: 180000,
        });
        const о = JSON.parse(fs.readFileSync(файл, 'utf8'));
        fs.rmSync(path.dirname(файл), { recursive: true, force: true });
        const баллы = Object.fromEntries(Object.entries(о.categories).map(([к, в]) => [к, в.score]));
        console.log(`    ${отн}: ${Object.entries(баллы).map(([к, в]) => `${к} ${Math.round(в * 100)}`).join(', ')}`);
        assert.ok(баллы.seo >= 0.95, `SEO ${баллы.seo}`);
        assert.ok(баллы.accessibility >= 0.95, `доступность ${баллы.accessibility}`);
        for (const а of ['render-blocking-resources', 'render-blocking-insight']) {
          const р = о.audits[а];
          if (р && р.scoreDisplayMode !== 'notApplicable') assert.equal(р.details?.items?.length ?? 0, 0, `${а}: ${JSON.stringify(р.details?.items)}`);
        }
      });
    }
  } else console.log('  – Lighthouse пропущен: задайте LIGHTHOUSE=путь к CLI lighthouse (не зависимость проекта)');
} finally {
  await браузер.close();
  await сервер.закрыть();
}
console.log(`e2e-seo: ${проверок} проверок — OK${СНИМКИ ? `, снимки — ${СНИМКИ}` : ''}`);
