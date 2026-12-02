#!/usr/bin/env node
/**
 * Сквозной тест своей статистики и настроек содержимого из админки (Playwright, сборка приложения).
 *
 * Владелец 27.11.2026: «Создай админ панель… статистика… сколько человек зашло, какие страницы смотрели, сколько времени…
 * хадисы… добавляли, убирали, отключали». Клиент — src/stats/stats.ts, src/content/remoteConfig.ts; сервер подменён
 * page.route (server/stats.py, server/content_admin.py проверяются pytest).
 *   1. https://aiustaz.pro: при запуске GET /api/content/config (без cookie); POST /api/stats/e — только разрешённые поля
 *      (v, sid, sess, lang, dev, os, st, ref, ver, ev), без cookie, без строки браузера; sid — случайный, тот же после
 *      перезагрузки; события: открытие, экраны '' → quran → quran/sura n=2; через 30 с — пульс с секундами.
 *   1б. Как открыли (владелец 30.11.2026: «сколько скачали приложение с сайта, сколько пользуются»): вкладка — src web;
 *      Google Play (?source=twa) — twa, и после перезагрузки без метки тоже; установлено с сайта (display-mode standalone,
 *      ?source=pwa) — pwa; appinstalled → событие i; действие «aiustaz:действие» check → событие a; ver — коммит сборки.
 *   1в. Откуда пришли (владелец 29.11.2026: вместо Google Analytics — «Ок делай 3 пункта»): ссылка
 *      ?source=twa&utm_source=instagram&utm_campaign=test#/quran с реферером https://www.google.com/search?q=… — в первом
 *      событии только группа ref=google и метки utm {s, c}; ни адреса реферера, ни запроса; адрес очищен от utm_*, ?source=
 *      и #/quran на месте; в следующих событиях ref и utm уже нет; без реферера и меток — ref пустой, utm нет.
 *   2. Настройки из админки: скрытый хадис — «Такого хадиса в разделе нет»; проверенный устазом — «Проверил устаз: …»
 *      без плашки «Черновик».
 *   3. «Ещё» → «Анонимная статистика» — выключить: дальше запросов /api/stats/ нет (и после перезагрузки).
 *   4. «Не отслеживать» (globalPrivacyControl) — запросов /api/stats/ нет.
 *   5. https://batr.kz — ни /api/stats/, ни /api/content/.
 *   6. Автоматы (владелец 02.12.2026: «Реально 100 человек пользуются?» → отсеять ботов и наши проверки — «Да»): под
 *      Playwright navigator.webdriver === true — в пакете wd: 1 (сервер не считает человеком); у «человека» (webdriver
 *      false) поля wd нет.
 * И всё время: ни исключений, ни запросов на другие адреса, ни горизонтальной прокрутки.
 * Запуск (из app/, после сборки): node scripts/e2e-stats.mjs (DIST=папка сборки); из e2e.mjs — статистикаСквозной(браузер)
 * (E2E_STATS=0 — пропустить).
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ЗАГЛУШКА_BATR } from './serve-test.mjs';

// Владелец 01.12.2026: «Пока из сайта отключи эти 2 блока. AI Ustaz и Хадисы» (app/src/engine/features.ts).
const { ВКЛ_ХАДИСЫ } = await import('../src/engine/features.ts');
const require = createRequire(import.meta.url);
const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ТИПЫ = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.json': 'application/json', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.css': 'text/css', '.png': 'image/png' };
const ПРОГРЕСС = { версия: 1, язык: 'ru', предупреждениеПоказано: true, пояснениеМикрофонаПоказано: false, согласиеПроверкиГолосом: false, уроки: {}, дниЗанятий: [], онбордингПройден: true };
const ПОЛЯ = ['v', 'sid', 'sess', 'lang', 'dev', 'os', 'st', 'src', 'ref', 'ver', 'ev', 'utm', 'wd'];

export async function статистикаСквозной(браузер, { папка = process.env.DIST ?? path.join(корень, 'dist') } = {}) {
  let проверок = 0;
  const проверить = (условие, что) => {
    проверок += 1;
    if (!условие) throw new Error('[статистика] НЕ ВЫПОЛНЕНО: ' + что);
    console.log('  ✓ ' + что);
  };
  const индекс = JSON.parse(fs.readFileSync(path.join(папка, 'hadith', fs.readdirSync(path.join(папка, 'hadith')).find((ф) => /^index\.[0-9a-f]{20}\.json$/.test(ф))), 'utf8'));
  const свободные = индекс.хадисы.filter((х) => !индекс.одобрено[String(х.id)]);
  const скрытый = свободные[0].id;
  const проверенный = свободные[1].id;
  const НАСТРОЙКИ = { формат: 1, версия: 3, sha256: 'c'.repeat(64), чтецы: { включены: null, поУмолчанию: null }, хадисы: { скрыты: [скрытый], проверены: { [String(проверенный)]: ['Устаз Тест', '2026-11-27'] } } };

  async function открыть({ сайт = 'https://aiustaz.pro', путь = '', gpc = false, автономно = false, человек = false, контекст: готовый = null, реферер = undefined } = {}) {
    const контекст = готовый ?? (await браузер.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'ru-RU', userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36' }));
    const журнал = { статистика: [], настройки: [] };
    if (!готовый) {
      await контекст.addInitScript(({ прогресс, gpc, автономно, человек }) => {
        try {
          if (!localStorage.getItem('aiustaz:progress.v1')) localStorage.setItem('aiustaz:progress.v1', JSON.stringify(прогресс));
        } catch {}
        if (gpc) Object.defineProperty(Navigator.prototype, 'globalPrivacyControl', { get: () => true });
        if (человек) Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
        if (автономно) {
          const исходная = window.matchMedia.bind(window);
          window.matchMedia = (з) => (/display-mode:\s*standalone/.test(з) ? { matches: true, media: з, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } : исходная(з));
        }
      }, { прогресс: ПРОГРЕСС, gpc, автономно, человек });
    }
    await контекст.unroute('**/*').catch(() => undefined);
    await контекст.route(сайт + '/**', async (маршрут) => {
      const запрос = маршрут.request();
      const п = decodeURIComponent(new URL(запрос.url()).pathname);
      if (п === '/api/stats/e') {
        журнал.статистика.push({ тело: JSON.parse(запрос.postData() ?? 'null'), заголовки: await запрос.allHeaders(), метод: запрос.method() });
        return маршрут.fulfill({ status: 204, body: '' });
      }
      if (п === '/api/content/config') {
        журнал.настройки.push(await запрос.allHeaders());
        return маршрут.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(НАСТРОЙКИ) });
      }
      const ф = п.startsWith('/') ? path.resolve(папка, '.' + п.slice(''.length)) : null;
      if (ф && ф.startsWith(path.resolve(папка) + path.sep) && fs.existsSync(ф) && fs.statSync(ф).isFile())
        return маршрут.fulfill({ status: 200, contentType: ТИПЫ[path.extname(ф)] ?? 'application/octet-stream', body: fs.readFileSync(ф) });
      return маршрут.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: ЗАГЛУШКА_BATR });
    });
    const стр = await контекст.newPage();
    const проблемы = [];
    стр.on('request', (з) => {
      const u = з.url();
      if (!u.startsWith(сайт + '/') && !u.startsWith('data:') && !u.startsWith('blob:')) проблемы.push('запрос на другой адрес: ' + u);
    });
    стр.on('pageerror', (о) => проблемы.push('исключение: ' + о.message));
    await стр.clock.install({ time: new Date('2026-11-27T10:00:00+05:00') });
    await стр.goto(сайт + '/index.html' + путь, реферер ? { referer: реферер } : undefined);
    await стр.getByTestId('экран-главная').first().waitFor({ state: 'visible', timeout: 20000 }).catch(() => undefined);
    return { контекст, стр, журнал, проблемы };
  }
  const события = (ж) => ж.статистика.flatMap((з) => з.тело.ev);
  const подождать = async (стр, условие, мс = 6000) => {
    const до = Date.now() + мс;
    while (Date.now() < до) {
      if (условие()) return true;
      await стр.waitForTimeout(100);
    }
    return условие();
  };
  const безПроблем = async (стр, проблемы, где) => {
    const лишнее = await стр.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (лишнее > 1) проблемы.push(`горизонтальная прокрутка: ${лишнее} px`);
    проверить(проблемы.length === 0, где + ': без исключений, чужих запросов и горизонтальной прокрутки' + (проблемы.length ? ':\n      ' + проблемы.join('\n      ') : ''));
  };

  // 1. aiustaz.pro
  {
    const { контекст, стр, журнал, проблемы } = await открыть();
    проверить(await подождать(стр, () => журнал.настройки.length > 0), 'при запуске — GET /api/content/config');
    проверить(!журнал.настройки[0].cookie, 'настройки — без cookie');
    проверить(await подождать(стр, () => события(журнал).some((е) => е.t === 'v')), 'первый просмотр экрана отправлен');
    const первый = журнал.статистика[0];
    проверить(первый.метод === 'POST' && !первый.заголовки.cookie, 'POST /api/stats/e без cookie');
    проверить(Object.keys(первый.тело).every((к) => ПОЛЯ.includes(к)), 'только разрешённые поля: ' + Object.keys(первый.тело).join(', '));
    проверить(/^[A-Za-z0-9_-]{16,32}$/.test(первый.тело.sid) && /^[A-Za-z0-9_-]{16,32}$/.test(первый.тело.sess), 'id устройства и сеанса — случайные строки');
    проверить(первый.тело.lang === 'ru' && первый.тело.dev === 'phone' && первый.тело.os === 'android', 'язык ru, телефон, android — без строки браузера');
    проверить(!JSON.stringify(первый.тело).includes('Mozilla') && !JSON.stringify(первый.тело).includes('Pixel'), 'строки браузера в событиях нет');
    проверить(первый.тело.ev[0].t === 'o', 'первое событие — открытие');
    проверить(первый.тело.wd === 1 && журнал.статистика.every((з) => з.тело.wd === 1), 'Playwright (navigator.webdriver) — wd: 1 в каждом пакете: сервер не считает человеком');
    проверить(первый.тело.src === 'web' && первый.тело.st === 0, 'вкладка браузера — src web');
    const коммит = (await стр.evaluate(() => document.querySelector('meta[name="aiustaz-commit"]')?.getAttribute('content') ?? '')).slice(0, 7);
    проверить(первый.тело.ver === коммит, 'ver — коммит сборки: ' + (первый.тело.ver || '—'));
    await стр.evaluate(() => window.dispatchEvent(new CustomEvent('aiustaz:действие', { detail: 'check' })));
    await стр.evaluate(() => window.dispatchEvent(new CustomEvent('aiustaz:действие', { detail: 'чужое' })));
    await стр.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
    проверить(await подождать(стр, () => события(журнал).some((е) => е.t === 'a' && е.s === 'check')), 'действие check (проверка голосом) — событие a');
    проверить(!события(журнал).some((е) => е.t === 'a' && е.s !== 'check' && е.s !== 'pages'), 'чужие действия не уходят');
    проверить(await подождать(стр, () => события(журнал).some((е) => е.t === 'i')), 'appinstalled — событие i');
    await стр.evaluate(() => { location.hash = '#/quran'; });
    await стр.evaluate(() => { location.hash = '#/quran/sura?n=2'; });
    проверить(await подождать(стр, () => события(журнал).some((е) => е.t === 'v' && е.s === 'quran/sura' && е.n === 2)), 'экран quran/sura с номером 2');
    const до = журнал.статистика.length;
    await стр.clock.runFor(31_000);
    проверить(await подождать(стр, () => события(журнал).some((е) => е.t === 'b' && е.d >= 25 && е.d <= 60)), 'через 30 с — пульс с секундами');
    проверить(журнал.статистика.length > до, 'пульс ушёл отдельным запросом');
    const sid = первый.тело.sid;
    await стр.reload();
    await подождать(стр, () => журнал.статистика.some((з) => з.тело.sid === sid && з !== первый && з.тело.ev.some((е) => е.t === 'v' && е.s === 'quran/sura')));
    проверить(журнал.статистика.every((з) => з.тело.sid === sid), 'после перезагрузки — тот же анонимный id устройства');
    await безПроблем(стр, проблемы, 'aiustaz.pro');

    // 2. Настройки из админки: скрытый и проверенный хадисы.
    // Под нагрузкой полного прогона настройки после перезагрузки приходят позже — ждём их, а не время.
    await подождать(стр, () => журнал.настройки.length >= 2, 15000);
    // После перезагрузки на #/quran/sura?n=2 приложение восстанавливает стек глубокой ссылки (главная → Коран → сура,
    // по записи в истории на уровень). Сменить адрес раньше — гонка: восстановление возвращало суру, и «хадис 1751»
    // изредка не открывался (отладка 28.11.2026: адрес снова #/quran/sura?n=2). Ждём экран суры и тишину истории.
    await стр.getByTestId('экран-сура').first().waitFor({ state: 'visible', timeout: 20000 });
    await стр.waitForFunction(() => new Promise((готово) => { const д = history.length; setTimeout(() => готово(history.length === д), 700); }), null, { timeout: 15000 });
    // Раздел «Хадисы» выключен владельцем 01.12.2026 (app/src/engine/features.ts) — экраны хадисов не открываются, проверка
    // их отметок из админки пропускается (настройки при этом приходят — проверено выше).
    if (ВКЛ_ХАДИСЫ) {
    await стр.evaluate((id) => { location.hash = '#/hadith/item?n=' + id; }, скрытый);
    const нетХадиса = await стр.getByTestId('хадис-нет').first().waitFor({ state: 'visible', timeout: 20000 }).then(() => true, () => false);
    if (!нетХадиса) console.log('    отладка: ' + (await стр.evaluate(() => location.hash + ' | настройки: ' + (localStorage.getItem('aiustaz:content-config.v1') || '—').slice(0, 200) + ' | ' + document.body.innerText.slice(0, 300))));
    проверить(нетХадиса, `скрытый в админке хадис ${скрытый} — «Такого хадиса в разделе нет»`);
    await стр.evaluate((id) => { location.hash = '#/hadith/item?n=' + id; }, проверенный);
    const есть = await стр.getByTestId('хадис-одобрено').first().waitFor({ state: 'visible', timeout: 20000 }).then(() => true, () => false);
    if (!есть) console.log('    отладка: ' + (await стр.evaluate(() => location.hash + ' | ' + document.body.innerText.slice(0, 400))));
    проверить(есть, `проверенный устазом в админке хадис ${проверенный} — «Проверил устаз»`);
    проверить((await стр.getByTestId('хадис-одобрено').first().innerText()).includes('Устаз Тест'), 'имя устаза из админки');
    проверить((await стр.getByTestId('хадис-черновик').count()) === 0, 'у проверенного нет плашки «Черновик»');
    }

    // 3. Выключить статистику в «Ещё».
    await стр.evaluate(() => { location.hash = '#/more?p=ustaz'; }); // вкладка «AI Ustaz» (владелец 02.12.2026)
    await стр.getByTestId('ещё-статистика-вкл').first().waitFor({ state: 'visible', timeout: 20000 });
    await стр.getByTestId('ещё-статистика-вкл').first().click();
    проверить(await стр.getByTestId('ещё-статистика-выкл').first().isVisible(), '«Ещё» → «Анонимная статистика» выключена');
    const после = журнал.статистика.length;
    await стр.evaluate(() => { location.hash = '#/quran'; });
    await стр.clock.runFor(61_000);
    await стр.reload();
    await стр.waitForTimeout(1500);
    await стр.evaluate(() => { location.hash = '#/dhikr'; });
    await стр.waitForTimeout(800);
    проверить(журнал.статистика.length === после, 'после выключения (и перезагрузки) — запросов статистики нет');
    await контекст.close();
  }

  // 1в. Откуда пришли: группа источника и UTM-метки, адрес очищен.
  {
    const { контекст, стр, журнал, проблемы } = await открыть({
      путь: '?source=twa&utm_source=Instagram&utm_medium=&utm_campaign=test&fbclid=IwAR0секрет#/quran',
      реферер: 'https://www.google.com/search?q=%D1%81%D0%B5%D0%BA%D1%80%D0%B5%D1%82&client=x',
    });
    проверить(await подождать(стр, () => журнал.статистика.length > 0), 'с меткой ссылки: статистика отправлена');
    const первый = журнал.статистика[0].тело;
    проверить(первый.ref === 'google', 'реферер www.google.com/search?q=… → только группа «google»: ' + первый.ref);
    проверить(JSON.stringify(первый.utm) === JSON.stringify({ s: 'instagram', c: 'test' }), 'UTM: только utm_source и utm_campaign, нижний регистр: ' + JSON.stringify(первый.utm));
    const всё = JSON.stringify(журнал.статистика.map((з) => з.тело));
    проверить(!/search|q=|client|секрет|%D1|fbclid|IwAR|google\.com/.test(всё), 'ни адреса реферера, ни поискового запроса, ни fbclid в событиях');
    const адрес = await стр.evaluate(() => location.search + location.hash);
    проверить(!/utm_|fbclid/.test(адрес) && адрес.startsWith('?source=twa#/quran'), 'адрес очищен от utm_* и fbclid, ?source= и #/quran на месте: ' + адрес);
    await стр.evaluate(() => { location.hash = '#/dhikr'; });
    await подождать(стр, () => события(журнал).some((е) => е.s === 'dhikr'));
    проверить(журнал.статистика.slice(1).every((з) => !з.тело.ref && !('utm' in з.тело)), 'ref и utm — только в первом пакете');
    await безПроблем(стр, проблемы, 'откуда пришли');
    await контекст.close();
  }
  {
    const { контекст, стр, журнал } = await открыть({ реферер: 'https://aiustaz.pro/privacy.html', человек: true });
    проверить(await подождать(стр, () => журнал.статистика.length > 0), 'свой реферер: статистика отправлена');
    проверить(журнал.статистика[0].тело.ref === '' && !('utm' in журнал.статистика[0].тело), 'свой домен и без меток — прямой заход: ref пустой, utm нет');
    проверить(журнал.статистика.every((з) => !('wd' in з.тело)), 'человек (navigator.webdriver false) — поля wd нет');
    await контекст.close();
  }

  // 1б. Google Play (TWA) и установленное с сайта (PWA).
  {
    const { контекст, стр, журнал, проблемы } = await открыть({ путь: '?source=twa' });
    проверить(await подождать(стр, () => журнал.статистика.length > 0), 'TWA: статистика отправлена');
    проверить(журнал.статистика.every((з) => з.тело.src === 'twa'), 'Google Play (?source=twa) — src twa');
    await стр.goto('https://aiustaz.pro/index.html#/quran');
    await подождать(стр, () => журнал.статистика.some((з) => з.тело.ev.some((е) => е.s === 'quran')));
    проверить(журнал.статистика.at(-1).тело.src === 'twa', 'TWA: после перезагрузки без метки — всё ещё twa');
    await безПроблем(стр, проблемы, 'TWA');
    await контекст.close();
  }
  {
    const { контекст, стр, журнал } = await открыть({ путь: '?source=pwa', автономно: true });
    проверить(await подождать(стр, () => журнал.статистика.length > 0), 'PWA: статистика отправлена');
    проверить(журнал.статистика[0].тело.src === 'pwa' && журнал.статистика[0].тело.st === 1, 'установлено с сайта (standalone, ?source=pwa) — src pwa, st 1');
    await контекст.close();
  }
  {
    const { контекст, стр, журнал } = await открыть({ путь: '?source=pwa' });
    await подождать(стр, () => журнал.статистика.length > 0);
    проверить(журнал.статистика[0]?.тело.src === 'web', 'ссылка с ?source=pwa во вкладке браузера — всё равно web');
    await контекст.close();
  }

  // 4. «Не отслеживать».
  {
    const { контекст, стр, журнал } = await открыть({ gpc: true });
    await стр.evaluate(() => { location.hash = '#/quran'; });
    await стр.waitForTimeout(1500);
    проверить(журнал.статистика.length === 0, 'globalPrivacyControl — статистика не отправляется');
    await контекст.close();
  }

  // 5. batr.kz.
  {
    const { контекст, стр, журнал, проблемы } = await открыть({ сайт: 'https://batr.kz' });
    await стр.evaluate(() => { location.hash = '#/quran'; });
    await стр.waitForTimeout(1500);
    проверить(журнал.статистика.length === 0 && журнал.настройки.length === 0, 'batr.kz — ни статистики, ни настроек содержимого');
    await безПроблем(стр, проблемы, 'batr.kz');
    await контекст.close();
  }
  return проверок;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { chromium } = require('playwright');
  const браузер = await chromium.launch();
  try {
    const n = await статистикаСквозной(браузер);
    console.log(`OK: статистика — ${n} проверок`);
  } finally {
    await браузер.close();
  }
}
