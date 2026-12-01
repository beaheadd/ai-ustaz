#!/usr/bin/env node
/**
 * Сквозной тест каркаса главной до загрузки JS (Playwright, Chromium, Pixel 7). Владелец 29.11.2026 (скриншот: чёрный
 * экран «AI Ustaz загружается…»): «долго грузится, нужно ускорить, может отдавать по частям данные и догружать, подумай».
 *
 * Сценарии (JS приложения «не пришёл» — запросы /_expo/static/js/ обрываются page.route; часы — page.clock):
 *   1. первый визит, ru/kk/uz/en, светлая и тёмная: статичный каркас (#aiustaz-karkas) — подписи плиток, меню и намазов
 *      = подписям главной React на том же языке (сверка после загрузки JS), <html lang/dir>, цвет фона = теме;
 *      ar — подписей нет, dir=rtl; открыт не главный экран (#/quran) — только фон (k-pusto);
 *   2. снимок: после главной в localStorage «aiustaz:karkas.v1»; перезагрузка без JS — в #root снимок своей главной
 *      (data-karkas="снимок", inert, aria-hidden, без data-testid), время намаза = главной React; часы сдвинуты на
 *      после зухра и после иши — плитки и «через …» = главной React в тот же момент (вид плиток по цветам, ряд —
 *      завтра), дата шапки — сегодняшняя;
 *   3. снимок не подходит — другая тема, другая ширина окна, другой язык — статичный каркас;
 *   4. «без прыжка»: JS задержан на 1,5 с — рамки карточки намаза, разделов и меню в снимке = рамкам в React (±1 px);
 *      после монтирования стилей снимка (#aiustaz-karkas-css) и каркаса нет;
 *   6. чанк экрана не загрузился (нет связи, worker'а нет) — «Нет связи… Повторить», меню на месте; «Повторить» — экран;
 *   5. всё время: нет нарушений CSP (встроенный скрипт разрешён своим sha256), ошибок в консоли, запросов наружу.
 *
 * Запуск (из app/, после npm run export:web): node scripts/e2e-shell.mjs. SHELL_SHOTS=папка — снимки. Из e2e.mjs:
 * import { каркасСквозной }.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { запуститьСервер } from './serve-test.mjs';

const require = createRequire(import.meta.url);
const { devices } = require('playwright');

const ПРОГРЕСС = (язык) => ({ версия: 1, язык, онбордингПройден: true, предупреждениеПоказано: true, пояснениеМикрофонаПоказано: false, согласиеПроверкиГолосом: false, уроки: {}, дниЗанятий: [] });
// Сетка главной — владелец 30.11.2026: Зикры, Дуа, 99 имён / Таджвид, Коран, Хадисы / Намаз, Закят, Умра.
// Владелец 01.12.2026: «Пока из сайта отключи эти 2 блока. AI Ustaz и Хадисы», «Вместо Хадиса подключи 40 парыз» — флаги
// app/src/engine/features.ts. Каркас public/index.html статичный: включив раздел, вернуть и его плитку/пункт меню там.
const { ВКЛ_ХАДИСЫ, ВКЛ_УСТАЗ } = await import('../src/engine/features.ts');
// Владелец 01.12.2026: «Здесь 40 парыз убери. Әліппе перенеси вместо Таджвида. Таджвид поставь справа Корана. И Состязание
// сделай баннер побольше на всю ширину» — сетка 3×3 и баннер «Состязание» (testID главная-викторина; в каркасе — .k-shir,
// data-k «игра» и «игра-п»).
const ПЛИТКИ = ['зикры', 'дуа', 'имена', 'алифба', 'коран', 'таджвид', 'намаз', 'закят', 'умра'];
// Пункты меню с подписью в каркасе (у круга AI Ustaz своей data-k нет).
const МЕНЮ = ['главная', 'коран', ...(ВКЛ_УСТАЗ ? [] : ['таджвид']), ...(ВКЛ_ХАДИСЫ ? ['хадисы'] : []), 'ещё'];
const НАМАЗЫ = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
const ФОН = { light: 'rgb(245, 239, 226)', dark: 'rgb(18, 23, 21)' };
/** 30.11.2026 по Астане (UTC+5): 03:00 — до фаджра; 13:00 — после зухра; 19:30 — после иши. */
const В = (чч) => new Date(`2026-11-30T${чч}:00+05:00`);

let проверок = 0;
function проверить(условие, что) {
  assert.ok(условие, что);
  проверок += 1;
}

async function контекст(браузер, база, { язык = 'ru', схема = 'light', локаль = 'ru-RU', ширина = 412, хранилище = null } = {}) {
  const к = await браузер.newContext({ ...devices['Pixel 7'], viewport: { width: ширина, height: 839 }, colorScheme: схема, locale: локаль, timezoneId: 'Asia/Almaty', ...(хранилище ? { storageState: хранилище } : {}) });
  await к.addInitScript((прогресс) => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', (е) => window.__csp.push(е.blockedURI + ' ' + е.violatedDirective));
    try {
      if (!localStorage.getItem('aiustaz:progress.v1')) localStorage.setItem('aiustaz:progress.v1', JSON.stringify(прогресс));
      localStorage.setItem('aiustaz:quran-reciter-asked.v1', '1');
    } catch {}
  }, ПРОГРЕСС(язык));
  const проблемы = [];
  к.on('page', (стр) => {
    стр.on('console', (с) => {
      if (с.type() === 'error' && !/_expo\/static\/js|net::ERR_FAILED|Failed to load resource/.test(с.text())) проблемы.push('консоль: ' + с.text());
    });
    стр.on('pageerror', (е) => проблемы.push('ошибка страницы: ' + е));
    стр.on('request', (з) => {
      const u = з.url();
      if (!u.startsWith(база + '/') && !u.startsWith('data:') && !u.startsWith('blob:')) проблемы.push('запрос наружу: ' + u);
    });
  });
  return { к, проблемы };
}

/** Без JS приложения: обрываем бандл и чанки. */
const безJS = (стр) => стр.route(/\/_expo\/static\/js\//, (з) => з.abort());

async function чисто(стр, проблемы, что) {
  const csp = await стр.evaluate(() => window.__csp);
  проверить(csp.length === 0, `${что}: нарушения CSP: ${csp.join('; ')}`);
  проверить(проблемы.length === 0, `${что}: ${проблемы.join('; ')}`);
}

/** Подписи главной React: плитки, меню, названия намазов в ряду. */
function подписиReact(стр) {
  return стр.evaluate(
    ({ ПЛИТКИ, МЕНЮ, НАМАЗЫ }) => {
      const текст = (с) => document.querySelector(с)?.textContent.trim() ?? null;
      const итог = {};
      for (const п of ПЛИТКИ) итог[п] = (document.querySelector(`[data-testid="главная-раздел-${п}"]`)?.innerText ?? '').replace(/\s+/g, ' ').trim();
      for (const м of МЕНЮ) итог['меню-' + м] = (document.querySelector(`[data-testid="меню-${м}"]`)?.innerText ?? '').trim();
      for (const н of НАМАЗЫ) итог[н] = текст(`[data-testid="намаз-блок-${н}"] [dir]`);
      // «Состязание» — баннер под сеткой (владелец 01.12.2026): название и подпись.
      итог['игра'] = (document.querySelector('[data-testid="главная-викторина-заголовок"]')?.innerText ?? '').replace(/\s+/g, ' ').trim();
      итог['игра-п'] = (document.querySelector('[data-testid="главная-викторина-подпись"]')?.innerText ?? '').replace(/\s+/g, ' ').trim();
      return итог;
    },
    { ПЛИТКИ, МЕНЮ, НАМАЗЫ },
  );
}

function подписиКаркаса(стр) {
  return стр.evaluate(
    ({ ПЛИТКИ, МЕНЮ, НАМАЗЫ }) => {
      const к = document.getElementById('aiustaz-karkas');
      const текст = (с) => (к.querySelector(с)?.textContent ?? '').replace(/\s+/g, ' ').trim();
      const итог = {};
      for (const п of ПЛИТКИ) итог[п] = текст(`.k-r[data-k="${п}"]`);
      for (const м of МЕНЮ) итог['меню-' + м] = текст(`.k-m[data-k="м-${м}"]`);
      for (const н of НАМАЗЫ) итог[н] = текст(`[data-n="${н}"]`);
      итог['игра'] = текст('.k-shir [data-k="игра"]');
      итог['игра-п'] = текст('.k-shir [data-k="игра-п"]');
      return итог;
    },
    { ПЛИТКИ, МЕНЮ, НАМАЗЫ },
  );
}

/** Состояние ряда намазов: время и цвет фона плитки; отсчёт; название следующего. В снимке — data-k-id, в React — data-testid. */
function ряд(стр, атрибут) {
  return стр.evaluate(
    ({ НАМАЗЫ, а }) => {
      const э = (id) => document.querySelector(`[${а}="${id}"]`);
      const плитки = {};
      for (const н of НАМАЗЫ) {
        const б = э('намаз-блок-' + н);
        плитки[н] = б ? { время: э('намаз-время-' + н)?.textContent, фон: getComputedStyle(б).backgroundColor, рамка: getComputedStyle(б).borderTopColor, текст: getComputedStyle(б.querySelector('[dir]')).color } : null;
      }
      return { плитки, следующий: э('намаз-следующий-название')?.textContent, отсчёт: э('намаз-отсчёт')?.textContent, дата: э('главная-дата')?.textContent };
    },
    { НАМАЗЫ, а: атрибут },
  );
}

async function рамки(стр, атрибут) {
  return стр.evaluate((а) => {
    const итог = {};
    for (const id of ['карточка-намаза', 'главная-разделы', 'главная-разделы-ряд-3', 'нижнее-меню', 'главная-город', 'намаз-ряд', 'главная-викторина']) {
      const р = document.querySelector(`[${а}="${id}"]`)?.getBoundingClientRect();
      итог[id] = р ? [р.x, р.y, р.width, р.height].map((ч) => Math.round(ч)) : null;
    }
    return итог;
  }, атрибут);
}

export async function каркасСквозной(браузер, база, { папкаСнимков = process.env.SHELL_SHOTS } = {}) {
  проверок = 0;
  const снимок = async (стр, имя) => {
    if (папкаСнимков) {
      fs.mkdirSync(папкаСнимков, { recursive: true });
      await стр.screenshot({ path: path.join(папкаСнимков, имя + '.png') });
    }
  };

  // 1. Первый визит: статичный каркас на языке устройства / сохранённом, светлая и тёмная.
  for (const [язык, локаль, схема] of [
    ['ru', 'ru-RU', 'light'],
    ['kk', 'kk-KZ', 'dark'],
    ['uz', 'uz-UZ', 'light'],
    ['en', 'en-US', 'dark'],
  ]) {
    const { к, проблемы } = await контекст(браузер, база, { язык: null, схема, локаль });
    const стр = await к.newPage();
    await безJS(стр);
    await стр.goto(база + '/');
    await стр.waitForTimeout(300);
    const к1 = await стр.evaluate(() => ({ есть: !!document.getElementById('aiustaz-karkas'), lang: document.documentElement.lang, dir: document.documentElement.dir, тема: document.documentElement.getAttribute('data-karkas-tema'), фон: getComputedStyle(document.getElementById('aiustaz-karkas')).backgroundColor, inert: document.getElementById('aiustaz-karkas').hasAttribute('inert') }));
    проверить(к1.есть && к1.inert, `${язык}: статичный каркас на месте и inert`);
    проверить(к1.lang === (язык === 'uz' ? 'uz-Latn' : язык) && к1.dir === 'ltr', `${язык}: <html lang=${к1.lang} dir=${к1.dir}>`);
    проверить(к1.тема === схема && к1.фон === ФОН[схема], `${язык}: тема каркаса ${к1.тема}, фон ${к1.фон}`);
    const каркас = await подписиКаркаса(стр);
    // Третий ряд каркаса — над нижним меню и кругом AI Ustaz (владелец 30.11.2026), как у главной React (e2e-home 9а).
    // Без AI Ustaz (владелец 01.12.2026) круга нет: третий ряд — над линией меню; пунктов меню — столько же, сколько в React.
    const низ = await стр.evaluate(() => {
      const круг = document.querySelector('#aiustaz-karkas .k-m.k-ustaz');
      const рамка = (с) => {
        const р = document.querySelector('#aiustaz-karkas ' + с).getBoundingClientRect();
        return { left: Math.round(р.left), width: Math.round(р.width) };
      };
      return { ряд3: document.querySelector('#aiustaz-karkas .k-r:nth-child(9)').getBoundingClientRect().bottom, круг: круг ? круг.getBoundingClientRect().top - 24 : document.querySelector('#aiustaz-karkas .k-menyu').getBoundingClientRect().top, естьКруг: !!круг, пунктов: document.querySelectorAll('#aiustaz-karkas .k-m').length, плиток: document.querySelectorAll('#aiustaz-karkas .k-r').length, баннер: рамка('.k-shir'), первая: рамка('.k-r:nth-child(1)'), третья: рамка('.k-r:nth-child(3)') };
    });
    // Сетка 3×3 и баннер «Состязание» на всю ширину сетки (от левого края первой колонки до правого края третьей).
    проверить(низ.плиток === 9 && Math.abs(низ.баннер.left - низ.первая.left) <= 1 && Math.abs(низ.баннер.left + низ.баннер.width - (низ.третья.left + низ.третья.width)) <= 1 && низ.ряд3 <= низ.круг && низ.естьКруг === ВКЛ_УСТАЗ && низ.пунктов === МЕНЮ.length + (ВКЛ_УСТАЗ ? 1 : 0), `${язык}: каркас — 9 плиток и баннер «Состязание» на всю ширину сетки, ${низ.пунктов} пунктов меню${ВКЛ_УСТАЗ ? ', третий ряд над кругом AI Ustaz' : ' без круга AI Ustaz, третий ряд над меню'} (${JSON.stringify(низ)})`);
    await снимок(стр, `static-${язык}-${схема}`);
    await чисто(стр, проблемы, `${язык}: статичный каркас`);
    // Те же подписи, что у главной React.
    await стр.unroute(/\/_expo\/static\/js\//);
    await стр.reload();
    await стр.waitForSelector('[data-testid="главная-разделы"]');
    const react = await подписиReact(стр);
    for (const [ключ, слово] of Object.entries(каркас)) проверить(слово === react[ключ], `${язык}: подпись «${ключ}» каркаса «${слово}» ≠ главной «${react[ключ]}»`);
    проверить(await стр.evaluate(() => !document.getElementById('aiustaz-karkas') && !document.getElementById('aiustaz-karkas-css')), `${язык}: после монтирования каркаса нет`);
    await к.close();
  }
  {
    // ar: подписей нет (только формы), справа налево.
    const { к, проблемы } = await контекст(браузер, база, { язык: 'ar', локаль: 'ar-SA' });
    const стр = await к.newPage();
    await безJS(стр);
    await стр.goto(база + '/');
    const р = await стр.evaluate(() => ({ dir: document.documentElement.dir, lang: document.documentElement.lang, текст: document.querySelector('.k-setka').textContent.trim() + document.querySelector('.k-shir').textContent.trim() }));
    проверить(р.dir === 'rtl' && р.lang === 'ar' && р.текст === '', `ar: dir=rtl, подписей нет (${JSON.stringify(р)})`);
    // Не главный экран — только фон.
    await стр.goto(база + '/index.html#/quran'); // другой путь — новый документ (смена только hash не перезагружает)
    проверить(await стр.evaluate(() => document.getElementById('aiustaz-karkas').className === 'k-pusto'), '#/quran — каркас главной скрыт');
    await чисто(стр, проблемы, 'ar и #/quran');
    await к.close();
  }

  // 2–4. Снимок своей главной.
  for (const схема of ['light', 'dark']) {
    const { к, проблемы } = await контекст(браузер, база, { язык: 'ru', схема, ширина: 390 });
    const стр = await к.newPage();
    await стр.clock.setFixedTime(В('03:00'));
    await стр.goto(база + '/');
    await стр.waitForSelector('[data-testid="главная-разделы"]');
    await стр.waitForFunction(() => !!localStorage.getItem('aiustaz:karkas.v1'), null, { timeout: 20000 });
    const сохранён = await стр.evaluate(() => JSON.parse(localStorage.getItem('aiustaz:karkas.v1')));
    проверить(сохранён.в === 4 && сохранён.схема === схема && сохранён.язык === 'ru' && сохранён.ширина === 390 && сохранён.дни.length === 8, `${схема}: снимок записан (${сохранён.схема}, ${сохранён.ширина}, дней ${сохранён.дни.length})`);
    проверить(!/data-testid=/.test(сохранён.html) && /data-k-id="намаз-время-fajr"/.test(сохранён.html), `${схема}: в снимке нет data-testid`);
    проверить(!/data-k-id="(обновление|мини-плеер|ошибка-чип|намаз-замер)"/.test(сохранён.html), `${схема}: в снимке нет полосы, плеера, чипа и замера`);
    const хранилище = await к.storageState();
    for (const [время, что] of [
      ['03:00', 'до фаджра'],
      ['13:00', 'после зухра'],
      ['19:30', 'после иши'],
    ]) {
      // React в этот момент — образец.
      await стр.clock.setFixedTime(В(время));
      await стр.reload();
      await стр.waitForSelector('[data-testid="главная-разделы"]');
      await стр.waitForTimeout(300);
      const образец = await ряд(стр, 'data-testid');
      // Без JS — снимок, снятый в 03:00 (уход со страницы пишет новый — возвращаем тот: проверяем перекраску).
      const с3 = await к.newPage();
      await с3.clock.setFixedTime(В(время));
      await с3.addInitScript((снимок) => localStorage.setItem('aiustaz:karkas.v1', снимок), JSON.stringify(сохранён));
      await безJS(с3);
      await с3.goto(база + '/');
      await с3.waitForTimeout(300);
      const с = await с3.evaluate(() => {
        const в = document.getElementById('aiustaz-karkas');
        return { снимок: в?.getAttribute('data-karkas'), inert: в?.hasAttribute('inert'), скрыт: в?.getAttribute('aria-hidden'), testid: document.querySelectorAll('[data-testid]').length, стиль: !!document.getElementById('aiustaz-karkas-css') };
      });
      проверить(с.снимок === 'снимок' && с.inert && с.скрыт === 'true' && с.testid === 0 && с.стиль, `${схема} ${что}: снимок в #root (${JSON.stringify(с)})`);
      const у = await ряд(с3, 'data-k-id');
      for (const н of НАМАЗЫ) {
        проверить(у.плитки[н]?.время === образец.плитки[н]?.время, `${схема} ${что}: время ${н} снимка ${у.плитки[н]?.время} ≠ ${образец.плитки[н]?.время}`);
        for (const св of ['фон', 'рамка', 'текст']) проверить(у.плитки[н]?.[св] === образец.плитки[н]?.[св], `${схема} ${что}: ${св} плитки ${н} снимка ${у.плитки[н]?.[св]} ≠ ${образец.плитки[н]?.[св]}`);
      }
      проверить(у.следующий === образец.следующий, `${схема} ${что}: следующий «${у.следующий}» ≠ «${образец.следующий}»`);
      проверить(у.отсчёт === образец.отсчёт, `${схема} ${что}: отсчёт ${у.отсчёт} ≠ ${образец.отсчёт}`);
      проверить(у.дата === образец.дата, `${схема} ${что}: дата ${у.дата} ≠ ${образец.дата}`);
      await снимок(с3, `snapshot-${схема}-${время.replace(':', '')}`);
      await с3.close();
    }
    await чисто(стр, проблемы, `${схема}: снимок`);

    // 3. Снимок не подходит: другая тема, ширина, язык — статичный каркас.
    for (const [что, опции] of [
      ['другая тема', { схема: схема === 'light' ? 'dark' : 'light', ширина: 390 }],
      ['другая ширина', { схема, ширина: 412 }],
    ]) {
      const { к: к2, проблемы: п2 } = await контекст(браузер, база, { язык: 'ru', хранилище, ...опции });
      const с2 = await к2.newPage();
      await безJS(с2);
      await с2.goto(база + '/');
      проверить(await с2.evaluate(() => document.getElementById('aiustaz-karkas')?.getAttribute('data-karkas') === null && !!document.querySelector('.k-setka')), `${схема}: ${что} — статичный каркас`);
      await чисто(с2, п2, `${схема}: ${что}`);
      await к2.close();
    }
    {
      const язык = { ...хранилище, origins: хранилище.origins.map((о) => ({ ...о, localStorage: о.localStorage.map((з) => (з.name === 'aiustaz:progress.v1' ? { ...з, value: JSON.stringify(ПРОГРЕСС('kk')) } : з)) })) };
      const { к: к2 } = await контекст(браузер, база, { язык: 'kk', схема, ширина: 390, хранилище: язык });
      const с2 = await к2.newPage();
      await безJS(с2);
      await с2.goto(база + '/');
      проверить(await с2.evaluate(() => document.getElementById('aiustaz-karkas')?.getAttribute('data-karkas') === null && document.querySelector('.k-r[data-k="зикры"]').textContent === 'Зікірлер'), `${схема}: другой язык — статичный каркас на kk`);
      await к2.close();
    }

    // 4. Без прыжка: JS задержан — рамки снимка = рамкам React.
    await стр.clock.setFixedTime(В('13:00'));
    await стр.route(/\/_expo\/static\/js\/web\/index-/, async (з) => {
      await new Promise((г) => setTimeout(г, 1500));
      await з.continue();
    });
    await стр.reload({ waitUntil: 'commit' });
    await стр.waitForSelector('[data-karkas="снимок"]');
    const до = await рамки(стр, 'data-k-id');
    await стр.waitForSelector('[data-testid="главная-разделы"]');
    await стр.waitForTimeout(300);
    const после = await рамки(стр, 'data-testid');
    for (const [id, р] of Object.entries(до)) проверить(р && после[id] && р.every((ч, i) => Math.abs(ч - после[id][i]) <= 1), `${схема}: рамка ${id} снимка ${JSON.stringify(р)} ≠ React ${JSON.stringify(после[id])}`);
    проверить(await стр.evaluate(() => !document.getElementById('aiustaz-karkas') && !document.getElementById('aiustaz-karkas-css')), `${схема}: после монтирования снимка и его стилей нет`);
    await чисто(стр, проблемы, `${схема}: без прыжка`);
    await к.close();
  }
  // 6. Чанк экрана не загрузился (нет связи, worker'а нет) — «Нет связи… Повторить», приложение живо; «Повторить» — экран.
  {
    const { к, проблемы } = await контекст(браузер, база, { язык: 'ru' });
    const стр = await к.newPage();
    // С хадисами — чанк хадисов (пункт меню); без них (владелец 01.12.2026) — чанк «Таджвида» (пункт меню на месте AI Ustaz).
    const [имяЧанка, пункт, экранЧанка, что] = ВКЛ_ХАДИСЫ ? ['scr-hadith', 'меню-хадисы', 'экран-хадисы', 'хадисов'] : ['scr-course', 'меню-таджвид', 'экран-карта', '«Таджвида»'];
    const чанк = new RegExp(`/_expo/static/js/web/${имяЧанка}-[0-9a-f]+\\.js$`);
    await стр.route(чанк, (з) => з.abort('internetdisconnected'));
    await стр.goto(база + '/');
    await стр.waitForSelector('[data-testid="главная-разделы"]');
    await стр.getByTestId(пункт).click();
    await стр.getByTestId('экран-чанк-нет-связи').waitFor({ timeout: 15000 });
    проверить(/Нет связи/.test(await стр.getByTestId('экран-чанк-нет-связи').innerText()) && (await стр.getByTestId('нижнее-меню').count()) === 1, 'чанк не загрузился: «Нет связи», меню на месте');
    await стр.unroute(чанк);
    await стр.getByTestId('экран-чанк-повторить').click();
    await стр.getByTestId(экранЧанка).first().waitFor({ timeout: 15000 });
    проверить(true, `«Повторить» — экран ${что} открылся`);
    проблемы.splice(0, проблемы.length, ...проблемы.filter((п) => !п.includes(имяЧанка) && !/ERR_INTERNET_DISCONNECTED/.test(п)));
    await чисто(стр, проблемы, 'чанк без связи');
    await к.close();
  }
  return проверок;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { chromium } = require('playwright');
  const сервер = await запуститьСервер({ порт: 0 });
  const браузер = await chromium.launch();
  try {
    await каркасСквозной(браузер, сервер.адрес);
    console.log(`\nOK: каркас главной — ${проверок} проверок`);
  } catch (е) {
    console.error('\n' + (е?.stack ?? е));
    process.exitCode = 1;
  } finally {
    await браузер.close();
    await сервер.закрыть();
  }
}
