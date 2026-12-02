#!/usr/bin/env node
/**
 * Сквозной тест сайта на iPad-размерах (Playwright, Chromium) — владелец 30.11.2026: «для айпад не адаптируется
 * приложение, сделай чтобы приложение было и для айпада» (iOS-оболочка 1.0.1 — iPhone и iPad, ios-app/README.md).
 *
 * Что сделано на сайте: колонка по центру на планшете — 640 px вместо 480 (theme/tokens.ts ШИРИНА_КОЛОНКИ: сенсорный
 * экран и обе стороны окна при запуске ≥ 744; каркас главной public/index.html — тот же порог в @media); «Страницами» на
 * планшете в альбомной — лист целиком (книжная раскладка; «лист во всю ширину, крупно, прокрутка» — только у телефона на
 * боку, MushafPages ВЫСОТА_АЛЬБОМА_ДО).
 *
 * Сценарии (userAgent iPad + «AIUstazIOS/1», как WKWebView оболочки; язык ru, ИИ-предупреждение показано):
 *   1. iPad Pro 13" (1032×1376, 1376×1032) и iPad 10" (820×1180, 1180×820), светлая и тёмная: главная, Коран, сура,
 *      «Страницами», Мусабака, Умра, Ещё — нет горизонтальной прокрутки; главная: колонка 640 по центру (сетка
 *      разделов = 640 − 2·16), 11 плиток не растянуты (ширина ≤ 220, ширина/высота ≤ 2,2), меню по центру;
 *   2. «Страницами» на iPad в альбомной — data-orientation = portrait, лист целиком на экране (низ текста ≤ низа окна);
 *      в книжной — тоже целиком;
 *   3. каркас главной до JS (скрипты /_expo/static/js/ задержаны): .k-kol = 640 на iPad, сетка каркаса = сетке React (±1);
 *   4. Split View: окно сузили до 507 и 320 — колонка во всю ширину, без горизонтальной прокрутки;
 *   5. не сломали телефон и компьютер: 390×844 — колонка 358 (во всю ширину), каркас .k-kol 390; телефон на боку
 *      (844×390) — «Страницами» = landscape (лист во всю ширину, прокрутка); десктоп 1280×800 (мышь) — колонка 480;
 * и всё время: нет ошибок в консоли, исключений, запросов на другие адреса.
 * Снимки (E2E_SHOTS=<папка>): tablet-<размер>-<тема>-<экран>.png.
 *
 * Запуск (из app/, после npm run export:web): node scripts/e2e-tablet.mjs. Из e2e.mjs — import { планшетСквозной }
 * (E2E_TABLET=0 — пропустить).
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { запуститьСервер } from './serve-test.mjs';

const require = createRequire(import.meta.url);
const СНИМКИ = process.env.E2E_SHOTS || '';
const UA_IPAD = 'Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 AIUstazIOS/1';
const UA_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 AIUstazIOS/1';
const ПРОГРЕСС = {
  версия: 1,
  язык: 'ru',
  онбордингПройден: true,
  предупреждениеПоказано: true,
  пояснениеМикрофонаПоказано: true,
  согласиеПроверкиГолосом: false,
  уроки: { 0: { пройден: true, лучший: 1, попыток: 1, последний: '2026-11-29' } },
  дниЗанятий: ['2026-11-29'],
};
const ВИД_СТРАНИЦЫ = { версия: 2, вид: 'мусхаф', тема: 'день', таджвид: 'традиционные', режим: 'страницы' };
const КОЛОНКА_ПЛАНШЕТА = 640;
const ПОЛЕ = 16;
const ЭКРАНЫ = [
  ['главная', '#/', 'экран-главная'],
  ['коран', '#/quran', 'экран-коран'],
  ['сура', '#/quran/sura?n=2', 'экран-сура'],
  ['мусабака', '#/quiz', 'экран-викторина'],
  ['умра', '#/umra', 'экран-умра'],
  ['умра и хадж', '#/hajj', 'экран-умра-и-хадж'],
  ['хадж, день 10', '#/hajj?n=5&p=hajj', 'экран-шаг-умры'],
  ['ещё', '#/more', 'экран-ещё'],
];
const IPAD = [
  ['13-книжная', 1032, 1376],
  ['13-альбом', 1376, 1032],
  ['10-книжная', 820, 1180],
  ['10-альбом', 1180, 820],
];

let проверок = 0;

async function новаяСтраница(браузер, база, { ширина, высота, тёмная = false, ua = UA_IPAD, касание = true, ключи = {} }) {
  const контекст = await браузер.newContext({
    viewport: { width: ширина, height: высота }, deviceScaleFactor: 1, isMobile: касание, hasTouch: касание, userAgent: касание ? ua : undefined,
    locale: 'ru-RU', timezoneId: 'Asia/Almaty', colorScheme: тёмная ? 'dark' : 'light', serviceWorkers: 'block',
  });
  await контекст.addInitScript(
    (ключи) => {
      try {
        for (const [к, з] of Object.entries(ключи)) if (localStorage.getItem(к) == null) localStorage.setItem(к, typeof з === 'string' ? з : JSON.stringify(з));
      } catch {}
    },
    { 'aiustaz:progress.v1': ПРОГРЕСС, 'aiustaz:quran-reciter-asked.v1': '1', 'aiustaz:install-banner.v1': { версия: 1, закрыт: true }, ...ключи },
  );
  const стр = await контекст.newPage();
  const проблемы = [];
  стр.on('request', (з) => {
    const u = з.url();
    if (!u.startsWith(база + '/') && !u.startsWith('data:') && !u.startsWith('blob:')) проблемы.push('запрос на другой адрес: ' + u);
  });
  стр.on('console', (с) => {
    if (с.type() === 'error') проблемы.push('ошибка в консоли: ' + с.text());
  });
  стр.on('pageerror', (о) => проблемы.push('исключение на странице: ' + о.message));
  return { контекст, стр, проблемы };
}

function помощники(стр, проблемы, имя) {
  const рамка = (id) => стр.evaluate((id) => {
    const э = document.querySelector(`[data-testid="${id}"]`);
    if (!э) return null;
    const р = э.getBoundingClientRect();
    return { x: р.x, y: р.y, w: р.width, h: р.height };
  }, id);
  const проверить = (условие, что) => {
    проверок += 1;
    if (!условие) throw new Error(`[Планшет: ${имя}] НЕ ВЫПОЛНЕНО: ${что}`);
    console.log(`  ✓ ${что}`);
  };
  const экран = async (id) => {
    await стр.getByTestId(id).first().waitFor({ timeout: 20000 });
    await стр.waitForFunction(() => !document.querySelector('[data-testid="экран-заглушка"], [data-testid="экран-загрузка-чанка"], [aria-busy="true"]'), null, { timeout: 20000 });
    await стр.evaluate(() => document.fonts?.ready);
  };
  const безГоризонтальнойПрокрутки = async (где) => {
    const лишнее = await стр.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    проверить(лишнее <= 1, `${где}: нет горизонтальной прокрутки (лишние ${лишнее} px)`);
  };
  const безПроблем = (что) => проверить(проблемы.length === 0, что + (проблемы.length ? ':\n      ' + проблемы.join('\n      ') : ''));
  const снимок = async (файл) => {
    if (!СНИМКИ) return;
    fs.mkdirSync(СНИМКИ, { recursive: true });
    await стр.waitForTimeout(300);
    await стр.screenshot({ path: path.join(СНИМКИ, файл + '.png') });
  };
  return { рамка, проверить, экран, безГоризонтальнойПрокрутки, безПроблем, снимок };
}

/** Главная: сетка разделов шириной колонка − 2·ПОЛЕ по центру, плитки не растянуты, меню по центру. */
async function главнаяГеометрия(стр, п, ширинаОкна, колонка, где) {
  const сетка = await п.рамка('главная-разделы');
  const ожидается = Math.min(ширинаОкна, колонка) - 2 * ПОЛЕ;
  п.проверить(!!сетка && Math.abs(сетка.w - ожидается) <= 1, `${где}: сетка разделов ${ожидается} px (колонка ${Math.min(ширинаОкна, колонка)}; есть ${сетка?.w.toFixed(1)})`);
  п.проверить(!!сетка && Math.abs(сетка.x - (ширинаОкна - сетка.x - сетка.w)) <= 1.5, `${где}: колонка по центру (слева ${сетка?.x.toFixed(1)}, справа ${(ширинаОкна - (сетка?.x ?? 0) - (сетка?.w ?? 0)).toFixed(1)})`);
  const плитки = await стр.evaluate(() =>
    [...document.querySelectorAll('[data-testid^="главная-раздел-"]')].filter((э) => !/ряд|рисунок/.test(э.dataset.testid)).map((э) => {
      const р = э.getBoundingClientRect();
      return { id: э.dataset.testid, w: р.width, h: р.height };
    }),
  );
  // Владелец 01.12.2026: сетка 3×3 («Здесь 40 парыз убери…»), «Состязание» — баннер под сеткой на всю её ширину.
  п.проверить(плитки.length === 9, `${где}: 9 плиток разделов (${плитки.length})`);
  const баннер = await п.рамка('главная-викторина');
  п.проверить(!!баннер && !!сетка && Math.abs(баннер.x - сетка.x) <= 1 && Math.abs(баннер.w - сетка.w) <= 1, `${где}: баннер «Состязание» на всю ширину сетки (${баннер?.w.toFixed(1)} = ${сетка?.w.toFixed(1)})`);
  п.проверить(плитки.every((т) => т.w <= 220 && т.h >= 90 && т.w / т.h <= 2.2), `${где}: плитки не растянуты (ширина ≤ 220, ширина/высота ≤ 2,2: ${плитки.map((т) => `${т.w.toFixed(0)}×${т.h.toFixed(0)}`).slice(0, 3).join(', ')}…)`);
  const меню = await стр.evaluate(() => {
    const пункты = [...document.querySelectorAll('[role="tablist"] [role="tab"], nav [role="link"], [data-testid^="меню-"]')].map((э) => э.getBoundingClientRect()).filter((р) => р.width > 0);
    if (!пункты.length) return null;
    return { лево: Math.min(...пункты.map((р) => р.left)), право: Math.max(...пункты.map((р) => р.right)) };
  });
  if (меню) п.проверить(меню.лево >= -1 && меню.право <= ширинаОкна + 1 && Math.abs(меню.лево - (ширинаОкна - меню.право)) <= 2, `${где}: нижнее меню по центру (${меню.лево.toFixed(0)}–${меню.право.toFixed(0)})`);
}

/** «Страницами»: вид листа и низ текста относительно окна. */
async function лист(стр) {
  return стр.evaluate(() => {
    const т = document.querySelector('[data-testid="мусхаф-страница-текст"][data-orientation]') ?? document.querySelector('[data-orientation]');
    if (!т) return null;
    const р = т.getBoundingClientRect();
    // Прокрутка листа: сам узел или ближайший предок с вертикальной прокруткой.
    let лишнее = 0;
    for (let у = т; у && у !== document.body; у = у.parentElement) лишнее = Math.max(лишнее, у.scrollHeight - у.clientHeight);
    return { вид: т.getAttribute('data-orientation'), низ: р.bottom, верх: р.top, лево: р.left, право: р.right, текст: (т.textContent ?? '').length, лишнее };
  });
}

export async function планшетСквозной(браузер, база) {
  const адрес = (хэш) => база + '/index.html' + хэш;

  // ── 1–2. iPad: экраны, главная, «Страницами» ──
  for (const [имя, ш, в] of IPAD) {
    for (const тёмная of [false, true]) {
      const тема = тёмная ? 'тёмная' : 'светлая';
      console.log(`\n══ iPad ${имя} ${ш}×${в}, ${тема} ══`);
      const { контекст, стр, проблемы } = await новаяСтраница(браузер, база, { ширина: ш, высота: в, тёмная });
      const п = помощники(стр, проблемы, `${имя} ${тема}`);
      for (const [экран, хэш, id] of ЭКРАНЫ) {
        await стр.goto(адрес(хэш));
        await п.экран(id);
        await п.безГоризонтальнойПрокрутки(экран);
        if (экран === 'главная') {
          await главнаяГеометрия(стр, п, ш, КОЛОНКА_ПЛАНШЕТА, 'главная');
          п.проверить(await стр.evaluate(() => document.documentElement.classList.contains('aiustaz-ios')), 'в приложении — класс aiustaz-ios (отступ под строку состояния)');
        }
        await п.снимок(`tablet-${имя}-${тёмная ? 'dark' : 'light'}-${экран}`);
      }
      // «Страницами» — отдельный контекст с видом чтения «страницы».
      const к2 = await новаяСтраница(браузер, база, { ширина: ш, высота: в, тёмная, ключи: { 'aiustaz:quran-view.v1': ВИД_СТРАНИЦЫ } });
      const п2 = помощники(к2.стр, к2.проблемы, `${имя} ${тема} «Страницами»`);
      await к2.стр.goto(адрес('#/quran/sura?n=2&a=6'));
      await п2.экран('мусхаф-страница');
      await к2.стр.waitForFunction(() => (document.querySelector('[data-orientation]')?.textContent ?? '').length > 200, null, { timeout: 20000 });
      await к2.стр.waitForTimeout(500);
      const л = await лист(к2.стр);
      п2.проверить(л?.вид === 'portrait', `«Страницами»: книжная раскладка листа на iPad (${л?.вид})`);
      п2.проверить(!!л && л.низ <= в + 1 && л.верх >= 0 && л.лишнее <= 2, `«Страницами»: лист целиком в окне, без прокрутки (текст ${л?.верх.toFixed(0)}–${л?.низ.toFixed(0)} из ${в}, скрыто ${л?.лишнее} px)`);
      п2.проверить(!!л && л.лево >= 0 && л.право <= ш + 1, '«Страницами»: лист по ширине в окне');
      await п2.безГоризонтальнойПрокрутки('«Страницами»');
      await п2.снимок(`tablet-${имя}-${тёмная ? 'dark' : 'light'}-страницами`);
      п2.безПроблем('«Страницами»: без ошибок и чужих запросов');
      await к2.контекст.close();
      п.безПроблем('без ошибок и чужих запросов');
      await контекст.close();
    }
  }

  // ── 3. Каркас главной до JS на iPad и на телефоне ──
  for (const [где, ш, в, ua, колонка] of [['iPad 13"', 1032, 1376, UA_IPAD, КОЛОНКА_ПЛАНШЕТА], ['телефон 390', 390, 844, UA_IPHONE, 390]]) {
    console.log(`\n══ Каркас главной до JS: ${где} ══`);
    const { контекст, стр, проблемы } = await новаяСтраница(браузер, база, { ширина: ш, высота: в, ua });
    const п = помощники(стр, проблемы, `каркас ${где}`);
    let отпустить;
    const задержка = new Promise((р) => (отпустить = р));
    await стр.route('**/_expo/static/js/**', async (м) => {
      await задержка;
      await м.continue();
    });
    await стр.goto(адрес('#/'), { waitUntil: 'commit' });
    await стр.waitForSelector('#aiustaz-karkas .k-kol', { timeout: 10000 });
    const каркас = await стр.evaluate(() => {
      const к = document.querySelector('#aiustaz-karkas .k-telo')?.getBoundingClientRect();
      const с = document.querySelector('#aiustaz-karkas .k-setka')?.getBoundingClientRect();
      return { колонка: к?.width ?? 0, сетка: с ? { x: с.x, w: с.width } : null };
    });
    п.проверить(Math.abs(каркас.колонка - колонка) <= 1, `${где}: колонка каркаса ${колонка} px (есть ${каркас.колонка})`);
    отпустить();
    await п.экран('экран-главная');
    await стр.waitForFunction(() => !document.getElementById('aiustaz-karkas'), null, { timeout: 20000 });
    const сетка = await п.рамка('главная-разделы');
    п.проверить(!!каркас.сетка && !!сетка && Math.abs(каркас.сетка.w - сетка.w) <= 1 && Math.abs(каркас.сетка.x - сетка.x) <= 1, `${где}: сетка каркаса = сетке главной (±1 px: ${каркас.сетка?.x.toFixed(1)}/${каркас.сетка?.w.toFixed(1)} и ${сетка?.x.toFixed(1)}/${сетка?.w.toFixed(1)})`);
    п.безПроблем(`${где}: без ошибок`);
    await контекст.close();
  }

  // ── 4. Split View / Slide Over: окно сузили после запуска ──
  console.log('\n══ iPad: Split View 507 и Slide Over 320 ══');
  {
    const { контекст, стр, проблемы } = await новаяСтраница(браузер, база, { ширина: 1032, высота: 1376 });
    const п = помощники(стр, проблемы, 'Split View');
    await стр.goto(адрес('#/'));
    await п.экран('экран-главная');
    for (const ш of [507, 320]) {
      await стр.setViewportSize({ width: ш, height: 1180 });
      await стр.waitForTimeout(400);
      await п.безГоризонтальнойПрокрутки(`главная ${ш}`);
      const сетка = await п.рамка('главная-разделы');
      п.проверить(!!сетка && Math.abs(сетка.w - (ш - 2 * ПОЛЕ)) <= 1, `${ш}: колонка во всю ширину окна (сетка ${сетка?.w.toFixed(0)} = ${ш} − 32)`);
      await п.снимок(`tablet-split-${ш}-главная`);
    }
    for (const [экран, хэш, id] of ЭКРАНЫ.slice(1)) {
      await стр.goto(адрес(хэш));
      await п.экран(id);
      await п.безГоризонтальнойПрокрутки(`320: ${экран}`);
    }
    п.безПроблем('Split View: без ошибок');
    await контекст.close();
  }

  // ── 5. Телефон и компьютер — как было ──
  console.log('\n══ Телефон и компьютер — без изменений ══');
  {
    const { контекст, стр, проблемы } = await новаяСтраница(браузер, база, { ширина: 390, высота: 844, ua: UA_IPHONE });
    const п = помощники(стр, проблемы, 'телефон');
    await стр.goto(адрес('#/'));
    await п.экран('экран-главная');
    await главнаяГеометрия(стр, п, 390, 480, 'телефон 390');
    п.безПроблем('телефон: без ошибок');
    await контекст.close();
  }
  {
    const { контекст, стр, проблемы } = await новаяСтраница(браузер, база, { ширина: 844, высота: 390, ua: UA_IPHONE, ключи: { 'aiustaz:quran-view.v1': ВИД_СТРАНИЦЫ } });
    const п = помощники(стр, проблемы, 'телефон на боку');
    await стр.goto(адрес('#/quran/sura?n=2&a=6'));
    await п.экран('мусхаф-страница');
    await стр.waitForFunction(() => (document.querySelector('[data-orientation]')?.textContent ?? '').length > 200, null, { timeout: 20000 });
    const л = await лист(стр);
    п.проверить(л?.вид === 'landscape' && л.лишнее > 100, `телефон на боку: «Страницами» — лист во всю ширину, крупно, с прокруткой (${л?.вид}, под экраном ${л?.лишнее} px)`);
    await п.безГоризонтальнойПрокрутки('телефон на боку');
    п.безПроблем('телефон на боку: без ошибок');
    await контекст.close();
  }
  {
    const { контекст, стр, проблемы } = await новаяСтраница(браузер, база, { ширина: 1280, высота: 800, касание: false });
    const п = помощники(стр, проблемы, 'компьютер');
    await стр.goto(адрес('#/'));
    await п.экран('экран-главная');
    await главнаяГеометрия(стр, п, 1280, 480, 'компьютер 1280 (мышь)');
    п.безПроблем('компьютер: без ошибок');
    await контекст.close();
  }
  return проверок;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { chromium } = require('playwright');
  const сервер = await запуститьСервер({ порт: 0 });
  const браузер = await chromium.launch();
  try {
    const н = await планшетСквозной(браузер, сервер.адрес);
    console.log(`\nOK: iPad — ${н} проверок`);
  } catch (е) {
    console.error('\n' + (е?.stack ?? е));
    process.exitCode = 1;
  } finally {
    await браузер.close();
    await сервер.закрыть();
  }
}
