/**
 * Браузерная проверка SEO-страниц (scripts/seo-pages.mjs) на ширине телефона 390 px — после npm run export:web.
 * Владелец 02.12.2026: «всю работу делай тщательно без ошибок! СЕО хорошо проработай!» (через ведущего: снимки 390 px,
 * Lighthouse ≥ 95 по SEO и доступности, без блокирующего отрисовку JS).
 *   1. Образцы (kk Алматы, ru Москва и Ташкент, tr Стамбул, ar Мекка, ru сура 1, ar сура 112, ur сура 36, хабы):
 *      200; без ошибок консоли; ни одного запроса на чужой адрес; нет горизонтальной прокрутки (scrollWidth ≤ 390);
 *      lang/dir как у языка (ar, ur — rtl); мельче 12 px текста нет; у картинок есть alt; у ссылок — текст.
 *   2. Время намаза (часы браузера подменены): отсчёт до следующего намаза верный (имя и минуты из данных страницы);
 *      между асром шафиитов и ханафитов переключатель «Аср» меняет и время в карточке, и следующий намаз; строка
 *      «сегодня» в таблице подсвечена одна; через 70 дней — плашка «устарело», отсчёт скрыт.
 *   3. Коран: шрифт Amiri (семейство AQ) загружен (document.fonts), аятов на странице = Tanzil.
 *   4. Lighthouse (если задан LIGHTHOUSE=путь к CLI lighthouse — в зависимости проекта его нет): 3 страницы,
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
];
const ДАННЫЕ = (отн) => JSON.parse(fs.readFileSync(path.join(dist, отн + '.html'), 'utf8').match(/<script type="application\/json" id="d">([^<]*)<\/script>/)[1]);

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
    const стр = await контекст.newPage();
    const ошибки = [];
    const чужие = [];
    стр.on('console', (м) => м.type() === 'error' && ошибки.push(м.text()));
    стр.on('pageerror', (е) => ошибки.push(е.message));
    стр.on('request', (з) => !з.url().startsWith(сервер.адрес) && чужие.push(з.url()));
    if (время !== undefined) await стр.clock.install({ time: время });
    const ответ = await стр.goto(`${сервер.адрес}/${отн}`, { waitUntil: 'load' });
    return { контекст, стр, ответ, ошибки, чужие };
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
      assert.equal(и.lang, язык === 'uz' ? 'uz-Latn' : язык);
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
      const день = D.b;
      const i = Math.round((Date.parse(день) - Date.parse(D.s)) / 864e5);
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
      // 3) Через 70 дней данных нет — «устарело», отсчёт скрыт.
      ({ контекст, стр, ошибки } = await открыть(отн, { время: местноеВUTC(деньПлюс(D.s, 70), 600, D.z) }));
      assert.equal(await стр.isVisible('#st'), true, 'плашка «устарело»');
      assert.equal(await стр.isVisible('#nx'), false, 'отсчёт скрыт');
      assert.deepEqual(ошибки, []);
      await контекст.close();
    });
  }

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

  const LH = process.env.LIGHTHOUSE;
  if (LH) {
    for (const отн of ['kk/namaz/almaty', 'ar/quran/112-al-ikhlas', 'ru/quran/']) {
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
