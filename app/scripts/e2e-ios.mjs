#!/usr/bin/env node
/**
 * Сквозной тест сайта внутри iPhone-приложения (оболочка Capacitor, ios-app/) — Playwright, Chromium, без iPhone.
 * Владелец 30.11.2026: «оболочка + нативное». Страница https://aiustaz.pro/?source=ios с userAgent WKWebView + метка
 * «AIUstazIOS/1» и подменённым мостом Capacitor (window.Capacitor: isNativePlatform, getPlatform 'ios', Plugins,
 * nativePromise, addListener — как его вставляет оболочка); журнал вызовов — в sessionStorage (переживает перезагрузку).
 *   1. «Ещё»: <html class="aiustaz-ios">, нет «Установить приложение», есть «Поделиться AI Ustaz» → Share.share с
 *      https://aiustaz.pro/; на главной нет баннера установки;
 *   2. «Уведомления о намазе»: переключатель → сразу запрос разрешения iOS (без пояснения, владелец 30.11.2026)
 *      → кнопки под уведомлением → cancelAll → schedule ровно 64 (63 намаза + «обновите»), «Аср · 14:39»-формат,
 *      окно ≈ 12 суток → сразу «Уведомления включены» со следующим намазом; запросов к /api/push/ НЕТ; «Проверить» →
 *      одно уведомление через 5 с;
 *   3. новый запуск (перезагрузка) — расписание переставляется само, без окна разрешения и без сервера;
 *   4. нажатие на уведомление (событие localNotificationActionPerformed, кнопка «Кибла») → экран «Кибла»;
 *   5. выключение → cancelAll, итог «Уведомления выключены.»; отказ iOS — одна строка «Настройки» → «Уведомления» → AI Ustaz;
 *   6. счётчик зикров: нажатие → Haptics.impact LIGHT (вместо navigator.vibrate);
 *   7. «Аккаунт»: вход почтой есть, «Войти через Google» и «Войти через Apple» нет (даже если сервер дал client ID и
 *      apple_native — у сборки 1.0.1 нет модуля AiUstaz; окна Apple JS и Google в WKWebView не открываются);
 *   8. новая версия сайта (version.json) — полосы «Вышло обновление» нет (тихое обновление);
 *   9. сборка 1.0.2 (модуль AiUstaz, владелец 30.11.2026): при запуске — расписание виджета «Время намаза» на 30 дней
 *      (AiUstaz.writeWidget, и при выключенных уведомлениях), строка о виджете; выбор звука «Полный азан / Часть азана /
 *      Обычное уведомление / Без звука» — всегда (владелец 02.12.2026); записей нет — «На этом устройстве звучит
 *      стандартный сигнал» и обычный звук; с записями — без этой строки, выбор переставляет расписание; старая сборка (1–8)
 *      виджет и звуки не трогает.
 *  10. Вход через Apple в приложении (владелец 03.12.2026: «Можно заходить именно в приложение айфона?»; сборка 1.0.3,
 *      AiUstaz.appleSignIn): сервер без apple_native — только почта; с apple_native — «Войти через Apple» и «Войти по
 *      почте», Google нет; без «16+» — ни nonce, ни листа; нажали — nonce с сервера → appleSignIn({ nonce }) с тем же
 *      nonce; закрыли лист (canceled) — без ошибки на экране; ещё раз — id_token → POST /api/account/apple { native: true,
 *      nonce, id_token } → вошли; ни скрипта Apple JS, ни запросов к Apple; сборка 1.0.2 (AiUstaz без appleSignIn) —
 *      кнопки нет, хотя сервер разрешил.
 * И всё время: ни ошибок в консоли, ни запросов на другой адрес, ни нарушений CSP, ни горизонтальной прокрутки.
 * Запуск (из app/, после сборки): node scripts/e2e-ios.mjs; из scripts/e2e.mjs — айфонСквозной(браузер) (E2E_IOS=0 —
 * пропустить). Снимки — SHOTS_IOS=папка (или SCREENSHOTS).
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const САЙТ = 'https://aiustaz.pro';
const КЛЮЧ = 'aiustaz:progress.v1';
const ПРОГРЕСС = { версия: 1, язык: 'ru', предупреждениеПоказано: true, пояснениеМикрофонаПоказано: false, согласиеПроверкиГолосом: false, уроки: {}, дниЗанятий: [] };
const ТИПЫ = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.json': 'application/json', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.css': 'text/css', '.png': 'image/png' };
const UA_ПРИЛОЖЕНИЯ = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 AIUstazIOS/1';
const ТЕЛЕФОН = { viewport: { width: 393, height: 852 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, userAgent: UA_ПРИЛОЖЕНИЯ };
const СУТКИ = 86_400_000;

/** Мост Capacitor, как его вставляет оболочка iOS (native-bridge.js + заголовки модулей). Журнал — в sessionStorage. */
function подменаМоста({ разрешение, модули, звуки, методы, apple }) {
  const ss = window.sessionStorage;
  const читать = (к, д) => {
    try {
      return JSON.parse(ss.getItem('__мост_' + к)) ?? д;
    } catch {
      return д;
    }
  };
  const писать = (к, з) => ss.setItem('__мост_' + к, JSON.stringify(з));
  if (ss.getItem('__мост_разрешение') === null) писать('разрешение', 'prompt');
  if (ss.getItem('__мост_apple') === null) писать('apple', apple ?? []);
  const слушатели = [];
  window.__мост = { слушатели };
  const журнал = (запись) => писать('вызовы', [...читать('вызовы', []), запись]);
  const сериализовать = (з) =>
    JSON.parse(JSON.stringify(з, function (к, в) {
      const сырое = this[к];
      return сырое instanceof Date ? { __дата: сырое.getTime() } : в;
    }));
  // Как exportJS оболочки: у модуля — функции по его pluginMethods, в PluginHeaders — имена методов.
  const методыМодуля = (м) => методы?.[м] ?? [];
  window.Capacitor = {
    DEBUG: false,
    isLoggingEnabled: false,
    Plugins: Object.fromEntries(модули.map((м) => [м, Object.fromEntries(методыМодуля(м).map((и) => [и, (п) => window.Capacitor.nativePromise(м, и, п)]))])),
    PluginHeaders: модули.map((name) => ({ name, methods: методыМодуля(name).map((и) => ({ name: и, rtype: 'promise' })) })),
    isNativePlatform: () => true,
    getPlatform: () => 'ios',
    async nativePromise(модуль, метод, параметры) {
      журнал({ модуль, метод, параметры: сериализовать(параметры ?? {}), t: Date.now() });
      if (модуль === 'LocalNotifications' && метод === 'checkPermissions') return { display: читать('разрешение', 'prompt') };
      if (модуль === 'LocalNotifications' && метод === 'requestPermissions') {
        писать('разрешение', разрешение);
        return { display: разрешение };
      }
      if (модуль === 'LocalNotifications' && метод === 'schedule') return { notifications: (параметры.notifications ?? []).map((у) => ({ id: у.id })) };
      if (модуль === 'AiUstaz' && метод === 'sounds') return звуки;
      if (модуль === 'AiUstaz' && метод === 'writeWidget') return { ok: true };
      if (модуль === 'AiUstaz' && метод === 'appleSignIn') {
        // Лист Apple: по очереди из apple — 'отмена' (человек закрыл лист: код canceled) или 'ок' (токен с этим nonce).
        const [итог, ...дальше] = читать('apple', []);
        писать('apple', дальше);
        if (итог !== 'ок') throw Object.assign(new Error('canceled'), { code: 'canceled' });
        return { identityToken: 'e2e.' + btoa(JSON.stringify({ nonce: параметры.nonce })) + '.подпись', authorizationCode: 'c-e2e' };
      }
      return {};
    },
    addListener(модуль, событие, обработчик) {
      const з = { модуль, событие, обработчик };
      слушатели.push(з);
      return { remove: async () => слушатели.splice(слушатели.indexOf(з), 1) };
    },
  };
}

export async function айфонСквозной(браузер, { снимки = process.env.SHOTS_IOS ?? process.env.SCREENSHOTS ?? null, папка = process.env.DIST ?? path.join(корень, 'dist') } = {}) {
  let проверок = 0;
  if (снимки) fs.mkdirSync(снимки, { recursive: true });
  const проверить = (условие, что) => {
    проверок += 1;
    if (!условие) throw new Error('[iPhone] НЕ ВЫПОЛНЕНО: ' + что);
    console.log('  ✓ ' + что);
  };
  const коммит = (fs.readFileSync(path.join(папка, 'index.html'), 'utf8').match(/name="aiustaz-commit" content="([0-9a-f]+)"/) ?? [])[1] ?? '';

  const МОДУЛИ_1_0_1 = ['LocalNotifications', 'Haptics', 'Share'];
  const МЕТОДЫ_1_0_2 = { AiUstaz: ['writeWidget', 'sounds'] };
  const МЕТОДЫ_1_0_3 = { AiUstaz: ['writeWidget', 'sounds', 'appleSignIn'] };
  const ВОШЛИ = { email: 'brat@icloud.com', создан: 1764720000000, способы: ['email', 'apple'], роль: null, закят: false, скрытая: false };
  async function открыть({ путь = '#/', разрешение = 'granted', начальное = {}, модули = МОДУЛИ_1_0_1, звуки = { azan: '', takbir: '' }, методы = МЕТОДЫ_1_0_2, apple = [], appleНатив = true } = {}) {
    const контекст = await браузер.newContext({ ...ТЕЛЕФОН, locale: 'ru-RU', colorScheme: 'light' });
    await контекст.addInitScript(
      ({ ключ, значение, начальное }) => {
        window.__csp = [];
        document.addEventListener('securitypolicyviolation', (е) => window.__csp.push(е.blockedURI + ' ' + е.violatedDirective));
        try {
          if (!localStorage.getItem(ключ)) localStorage.setItem(ключ, JSON.stringify(значение));
          for (const [к, з] of Object.entries(начальное)) if (!localStorage.getItem(к)) localStorage.setItem(к, JSON.stringify(з));
        } catch {}
      },
      { ключ: КЛЮЧ, значение: ПРОГРЕСС, начальное },
    );
    await контекст.addInitScript(подменаМоста, { разрешение, модули, звуки, методы, apple });
    const api = [];
    const тела = [];
    const json = (маршрут, данные) => маршрут.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(данные) });
    await контекст.route(САЙТ + '/**', async (маршрут) => {
      const п = decodeURIComponent(new URL(маршрут.request().url()).pathname);
      if (п.startsWith('/api/')) {
        api.push(п);
        const метод = маршрут.request().method();
        if (метод !== 'GET') тела.push({ п, тело: маршрут.request().postDataJSON() });
        if (п === '/api/account/config') return json(маршрут, { google_client_id: 'e2e.apps.googleusercontent.com', apple_client_id: 'pro.aiustaz.web', apple_redirect: 'https://aiustaz.pro/', apple_native: appleНатив, код: 4 });
        if (п === '/api/account/apple/nonce') return json(маршрут, { nonce: 'e2eNonce' + 'x'.repeat(30) + тела.length });
        if (п === '/api/account/apple') return json(маршрут, { ок: true, я: ВОШЛИ });
        if (п === '/api/account/me') return json(маршрут, ВОШЛИ);
        if (п === '/api/account/sync' && метод === 'GET') return json(маршрут, { docs: {}, закят: false });
        if (п === '/api/account/sync') return json(маршрут, { docs: Object.fromEntries(Object.keys(маршрут.request().postDataJSON()?.docs ?? {}).map((к) => [к, { v: 1, at: 1764720000000 }])), conflicts: {} });
        return маршрут.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
      }
      // Новая версия сайта на сервере — у приложения полосы быть не должно (тихое обновление).
      if (п === '/version.json') api.push(п);
      if (п === '/version.json') return маршрут.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ commit: 'f'.repeat(40) }) });
      const ф = path.resolve(папка, '.' + п);
      if (ф.startsWith(path.resolve(папка) + path.sep) && fs.existsSync(ф) && fs.statSync(ф).isFile())
        return маршрут.fulfill({ status: 200, contentType: ТИПЫ[path.extname(ф)] ?? 'application/octet-stream', body: fs.readFileSync(ф) });
      return маршрут.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: fs.readFileSync(path.join(папка, 'index.html')) });
    });
    const стр = await контекст.newPage();
    const проблемы = [];
    стр.on('request', (з) => {
      const u = з.url();
      if (!u.startsWith(САЙТ + '/') && !u.startsWith('data:') && !u.startsWith('blob:')) проблемы.push('запрос на другой адрес: ' + u);
    });
    стр.on('console', (с) => {
      if (с.type() === 'error') проблемы.push('ошибка в консоли: ' + с.text());
    });
    стр.on('pageerror', (о) => проблемы.push('исключение на странице: ' + о.message));
    await стр.goto(САЙТ + '/?source=ios' + путь);
    return { контекст, стр, проблемы, api, тела };
  }
  const ждать = (стр, id, мс = 15000) => стр.getByTestId(id).first().waitFor({ state: 'visible', timeout: мс });
  const есть = async (стр, id) => (await стр.getByTestId(id).count()) > 0;
  const текст = (стр, id) => стр.getByTestId(id).first().innerText();
  const вызовы = (стр) => стр.evaluate(() => JSON.parse(sessionStorage.getItem('__мост_вызовы') || '[]'));
  const методы = async (стр, модуль) => (await вызовы(стр)).filter((в) => !модуль || в.модуль === модуль).map((в) => в.метод);
  const ждатьВызова = async (стр, метод, n = 1, мс = 8000) => {
    const до = Date.now() + мс;
    while ((await вызовы(стр)).filter((в) => в.метод === метод).length < n && Date.now() < до) await стр.waitForTimeout(100);
    return (await вызовы(стр)).filter((в) => в.метод === метод);
  };
  const снимок = async (стр, имя) => {
    if (!снимки) return;
    await стр.waitForTimeout(250);
    await стр.screenshot({ path: path.join(снимки, `iphone-${имя}.png`) });
  };
  const безПроблем = async (стр, проблемы, api, где) => {
    const csp = await стр.evaluate(() => window.__csp ?? []);
    for (const н of csp) проблемы.push('нарушение CSP: ' + н);
    const лишнее = await стр.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (лишнее > 1) проблемы.push(`горизонтальная прокрутка: ${лишнее} px`);
    const push = api.filter((п) => п.startsWith('/api/push/'));
    if (push.length) проблемы.push('запросы к серверу Web Push: ' + push.join(', '));
    проверить(проблемы.length === 0, где + ': без ошибок, чужих запросов, CSP, Web Push и горизонтальной прокрутки' + (проблемы.length ? ':\n      ' + проблемы.join('\n      ') : ''));
  };

  // ── 1. «Ещё»: класс оболочки, без «Установить приложение», «Поделиться» — системный лист ──
  console.log('1. iPhone-приложение: «Ещё» без «Установить», «Поделиться AI Ustaz» → лист iOS; главная без баннера');
  {
    const { контекст, стр, проблемы, api } = await открыть({ путь: '#/' });
    await ждать(стр, 'намаз-ряд', 20000);
    проверить(await стр.evaluate(() => document.documentElement.classList.contains('aiustaz-ios')), '<html class="aiustaz-ios"> — отступы под вырез и строку состояния');
    проверить((await стр.evaluate(() => getComputedStyle(document.body).boxSizing)) === 'border-box', 'body — border-box (отступ env(safe-area-inset-top) не раздувает экран)');
    проверить(!(await есть(стр, 'главная-установка')), 'на главной нет баннера «Установите приложение»');
    await стр.goto(САЙТ + '/?source=ios#/more');
    await ждать(стр, 'экран-ещё');
    проверить(!(await есть(стр, 'ещё-установка')), '«Ещё»: строки «Установить приложение» нет');
    await ждать(стр, 'ещё-поделиться');
    await стр.getByTestId('ещё-поделиться').first().click();
    const поделиться = await ждатьВызова(стр, 'share');
    проверить(поделиться.length === 1 && поделиться[0].модуль === 'Share' && поделиться[0].параметры.url === 'https://aiustaz.pro/', '«Поделиться AI Ustaz» → Share.share { url: https://aiustaz.pro/ }');
    проверить((await текст(стр, 'ещё-уведомления')).includes('Выключены'), '«Уведомления о намазе · Выключены» (в приложении — можно, не «только с экрана „Домой“»)');
    await снимок(стр, 'ещё');
    проверить(!(await методы(стр)).some((м) => м === 'writeWidget' || м === 'sounds'), 'сборка без модуля AiUstaz — виджет и звуки не трогаем');
    await безПроблем(стр, проблемы, api, '«Ещё» в приложении');
    await контекст.close();
  }

  // ── 2–5. Уведомления: локальные, без сервера ──
  console.log('2. Уведомления: нажатие → разрешение iOS → 64 локальных уведомления и сразу «Уведомления включены», без /api/push/');
  {
    const { контекст, стр, проблемы, api } = await открыть({ путь: '#/notifications' });
    await ждать(стр, 'экран-уведомления');
    проверить(!(await методы(стр, 'LocalNotifications')).includes('requestPermissions'), 'до нажатия — окна разрешения iOS нет');
    await стр.getByTestId('уведомления-переключатель').first().click();
    await ждать(стр, 'уведомления-итог');
    проверить(!(await есть(стр, 'уведомления-пояснение')) && (await текст(стр, 'уведомления-итог')).includes('Проверочное уведомление придёт'), 'нажатие — сразу окно iOS (без нашего пояснения), итог: «Включено. Проверочное уведомление придёт…»');
    const м = await методы(стр, 'LocalNotifications');
    const i = м.indexOf('requestPermissions');
    проверить(i >= 0 && м.filter((х) => х === 'requestPermissions').length === 1, 'запрос разрешения iOS — один, по нажатию');
    проверить(JSON.stringify(м.slice(i + 1, i + 4)) === JSON.stringify(['registerActionTypes', 'cancelAll', 'schedule']), 'дальше: кнопки под уведомлением → cancelAll → schedule');
    const [поставлено] = await ждатьВызова(стр, 'schedule');
    const у = поставлено.параметры.notifications;
    проверить(у.length === 64, `ровно 64 уведомления (предел iOS): ${у.length}`);
    const намазы = у.filter((х) => х.extra.kind === 'prayer');
    проверить(намазы.length === 63 && намазы.every((х) => /^(Фаджр|Зухр|Джума|Аср|Магриб|Иша) · \d\d:\d\d$/.test(х.title) && /^Далее: (Фаджр|Зухр|Джума|Аср|Магриб|Иша) \d\d:\d\d( \(завтра\))? · Астана$/.test(х.body) && х.sound === 'default' && х.actionTypeId === 'aiustaz-namaz'), '63 намаза: «Иша · 19:03», текст «Далее: Фаджр 06:14 (завтра) · Астана», обычный звук, кнопки «Время намаза»/«Кибла»');
    проверить(!у.some((х) => /Восход/.test(х.title)), 'восхода нет (выключен по умолчанию)');
    const обновить = у.filter((х) => х.extra.kind === 'refresh');
    проверить(обновить.length === 1 && обновить[0].body.includes('Откройте AI Ustaz') && !обновить[0].sound, 'одно тихое «Откройте AI Ustaz, чтобы обновить время намаза»');
    const моменты = у.map((х) => х.schedule.at.__дата);
    проверить(моменты.every((t) => Number.isFinite(t) && t > Date.now() - 60_000), 'schedule.at — Date (в WKWebView → NSDate), всё в будущем');
    const дней = (Math.max(...намазы.map((х) => х.schedule.at.__дата)) - Date.now()) / СУТКИ;
    проверить(дней > 11 && дней < 14, `окно ≈ 12 суток (${дней.toFixed(1)})`);
    проверить(!/51\.1|71\.4|lat|lon|широт|долгот/i.test(JSON.stringify(у)), 'в уведомлениях нет координат');
    const сразу = (await ждатьВызова(стр, 'schedule', 2)).at(-1).параметры.notifications;
    проверить(сразу.length === 1 && сразу[0].id === 9001 && сразу[0].title === 'Уведомления включены · AI Ustaz' && /^Следующий намаз: (Фаджр|Зухр|Джума|Аср|Магриб|Иша) · \d\d:\d\d · Астана$/.test(сразу[0].body),
      `сразу после включения — «Уведомления включены» со следующим намазом (${сразу[0]?.body})`);
    проверить(!(await есть(стр, 'уведомления-состояние')) && !(await есть(стр, 'уведомления-приватность')), 'без строки состояния и «Что хранится» (владелец 30.11.2026)');
    await стр.getByTestId('уведомления-проверить').first().click();
    await стр.getByText('Уведомление придёт через несколько секунд').first().waitFor({ timeout: 8000 });
    const пробное = (await ждатьВызова(стр, 'schedule', 3)).at(-1).параметры.notifications;
    проверить(пробное.length === 1 && пробное[0].id === 9001 && пробное[0].title === 'Уведомления включены · AI Ustaz' && пробное[0].body.endsWith('· Астана'), '«Проверить уведомление» — одно пробное через 5 с, без сервера');
    await снимок(стр, 'уведомления-включены');
    await безПроблем(стр, проблемы, api, 'уведомления в приложении');

    console.log('3. Новый запуск: расписание переставляется само (без окна разрешения и сервера)');
    await стр.evaluate(() => sessionStorage.setItem('__мост_вызовы', '[]'));
    await стр.goto(САЙТ + '/?source=ios#/');
    await ждать(стр, 'намаз-ряд', 20000);
    const снова = await ждатьВызова(стр, 'schedule', 1, 10000);
    проверить(снова.length === 1 && снова[0].параметры.notifications.length === 64, 'при запуске — новое окно из 64 уведомлений');
    проверить(!(await методы(стр, 'LocalNotifications')).includes('requestPermissions'), 'при запуске — без окна разрешения');

    console.log('4. Нажатие на уведомление → экран');
    const слушатель = await стр.evaluate(() => window.__мост.слушатели.filter((с) => с.событие === 'localNotificationActionPerformed').length);
    проверить(слушатель === 1, 'слушатель нажатий на уведомление — один');
    await стр.evaluate(() => window.__мост.слушатели.find((с) => с.событие === 'localNotificationActionPerformed').обработчик({ actionId: 'qibla', notification: { id: 3, extra: { v: 1, kind: 'prayer', url: '#/prayer' } } }));
    await ждать(стр, 'экран-кибла');
    проверить((await стр.evaluate(() => location.hash)) === '#/qibla', 'кнопка «Кибла» под уведомлением → #/qibla');
    await стр.evaluate(() => window.__мост.слушатели.find((с) => с.событие === 'localNotificationActionPerformed').обработчик({ actionId: 'tap', notification: { id: 1, extra: { v: 1, kind: 'prayer', url: '#/prayer' } } }));
    await стр.waitForFunction(() => location.hash === '#/prayer');
    проверить(true, 'нажатие на уведомление → #/prayer');

    console.log('5. Выключение — всё запланированное снято');
    await стр.goto(САЙТ + '/?source=ios#/notifications');
    await ждать(стр, 'экран-уведомления');
    await стр.evaluate(() => sessionStorage.setItem('__мост_вызовы', '[]'));
    await стр.getByTestId('уведомления-переключатель').first().click();
    await ждать(стр, 'уведомления-итог');
    проверить((await текст(стр, 'уведомления-итог')) === 'Уведомления выключены.', 'итог: «Уведомления выключены.»');
    проверить((await методы(стр, 'LocalNotifications')).includes('cancelAll'), 'выключение — cancelAll');
    await безПроблем(стр, проблемы, api, 'новый запуск, нажатие, выключение');
    await контекст.close();
  }
  {
    const { контекст, стр, проблемы, api } = await открыть({ путь: '#/notifications', разрешение: 'denied' });
    await ждать(стр, 'экран-уведомления');
    await стр.getByTestId('уведомления-переключатель').first().click();
    await ждать(стр, 'уведомления-отказ');
    const отказ = await текст(стр, 'уведомления-отказ');
    проверить(отказ === 'Уведомления запрещены. Включите: «Настройки» → «Уведомления» → AI Ustaz.', `отказ iOS: одна строка, как включить на iPhone (${отказ})`);
    проверить(!(await методы(стр, 'LocalNotifications')).includes('schedule'), 'при отказе — ничего не запланировано');
    await снимок(стр, 'уведомления-отказ');
    await безПроблем(стр, проблемы, api, 'отказ iOS');
    await контекст.close();
  }

  // ── 6–8. Отклик зикров, вход без Google, тихое обновление ──
  console.log('6–8. Отклик Taptic Engine на счётчике, вход без Google, без полосы обновления');
  {
    const { контекст, стр, проблемы, api } = await открыть({ путь: '#/dhikr/item?n=1' });
    await ждать(стр, 'зикр-нажать', 20000);
    await стр.getByTestId('зикр-нажать').first().click();
    const отклик = await ждатьВызова(стр, 'impact');
    проверить(отклик.length === 1 && отклик[0].модуль === 'Haptics' && отклик[0].параметры.style === 'LIGHT', 'нажатие на счётчик → Haptics.impact LIGHT');
    await стр.goto(САЙТ + '/?source=ios#/account');
    await ждать(стр, 'экран-аккаунт');
    await ждать(стр, 'аккаунт-почта');
    await стр.waitForTimeout(800); // /api/account/config уже ответил client ID
    проверить(api.includes('/api/account/config'), 'настройки входа получены (сервер дал client ID Google, Services ID Apple и apple_native)');
    // Окна appleid.apple.com и accounts.google.com в WKWebView не открываются (allowNavigation — только aiustaz.pro;
    // Google — disallowed_useragent); нативного входа Apple у сборки 1.0.1 нет (модуль AiUstaz — с 1.0.2, appleSignIn — с 1.0.3).
    проверить(!(await есть(стр, 'аккаунт-google')) && !(await есть(стр, 'аккаунт-apple')) && !(await есть(стр, 'аккаунт-способы')), 'старая сборка: ни «Войти через Apple», ни «Войти через Google»; почта + код — есть');
    if (коммит) {
      await стр.waitForTimeout(4000); // проверка версии — через 3 с после запуска
      проверить(api.includes('/version.json') && !(await есть(стр, 'обновление')), 'новая версия на сервере (version.json спрошен) — полосы «Вышло обновление» нет (тихое обновление)');
    }
    await безПроблем(стр, проблемы, api, 'зикры, аккаунт, обновление в приложении');
    await контекст.close();
  }

  // ── 9. Сборка 1.0.2: виджет «Время намаза» и выбор звука ──
  console.log('9. Сборка 1.0.2: расписание виджета на 30 дней при запуске (и без уведомлений), строка о виджете, звук');
  {
    const { контекст, стр, проблемы, api } = await открыть({ путь: '#/notifications', модули: [...МОДУЛИ_1_0_1, 'AiUstaz'] });
    await ждать(стр, 'экран-уведомления');
    const [запись] = await ждатьВызова(стр, 'writeWidget', 1, 10000);
    const д = запись ? JSON.parse(запись.параметры.json) : {};
    проверить(
      запись?.модуль === 'AiUstaz' && д.v === 1 && д.days?.length === 30 && д.city === 'Астана' && д.names?.asr === 'Аср' && д.labels?.title === 'Время намаза' && д.rtl === false &&
        д.days.every((х) => х.t.length === 6 && х.hm.length === 6 && х.t.every((t, i) => i === 0 || t > х.t[i - 1])),
      'уведомления выключены — расписание виджета всё равно записано: 30 дней × 6 времён, «Аср», «Астана», подписи по-русски',
    );
    проверить(!/51\.1|71\.4|lat|lon|широт|долгот/i.test(запись?.параметры.json ?? ''), 'в файле виджета нет координат');
    проверить(
      (await текст(стр, 'уведомления-виджет')) === 'Время намаза на экране блокировки: удерживайте экран блокировки → Настроить → добавьте виджет AI Ustaz.',
      'одна строка о виджете на экране блокировки',
    );
    await стр.waitForTimeout(500);
    проверить(await есть(стр, 'уведомления-звук'), 'выбор звука есть и без записей (владелец 02.12.2026: «полный азан, часть азана…»)');
    проверить((await стр.getByTestId('звук-азан').first().getAttribute('aria-checked')) === 'true', 'по умолчанию — «Полный азан» (владелец 02.12.2026)');
    await ждать(стр, 'звук-стандартный');
    проверить(!(await есть(стр, 'звук-30с')) && !(await есть(стр, 'звук-черновик')), 'записей азана в сборке нет — «На этом устройстве звучит стандартный сигнал», без строки «30 секунд» и плашки');
    проверить(/^iOS: sounds: azan="" takbir=""$/.test(await текст(стр, 'уведомления-звук-сводка')), 'служебная строка: что ответил модуль AiUstaz sounds() (пустые имена)');
    await стр.getByTestId('уведомления-переключатель').first().click();
    await ждать(стр, 'уведомления-итог');
    const [поставлено] = await ждатьВызова(стр, 'schedule');
    проверить(поставлено.параметры.notifications.filter((х) => х.extra.kind === 'prayer').every((х) => х.sound === 'default'), 'без записей — обычный звук iOS');
    await безПроблем(стр, проблемы, api, 'виджет (1.0.2, без записей азана)');
    await контекст.close();
  }
  {
    const { контекст, стр, проблемы, api } = await открыть({ путь: '#/notifications', модули: [...МОДУЛИ_1_0_1, 'AiUstaz'], звуки: { azan: 'namaz-azan.caf', takbir: 'namaz-takbir.caf' } });
    await ждать(стр, 'уведомления-звук');
    const звуки = await стр.locator('[role="radio"][data-testid^="звук-"]').evaluateAll((э) => э.map((х) => х.getAttribute('data-testid')));
    проверить(JSON.stringify(звуки) === JSON.stringify(['звук-азан', 'звук-такбир', 'звук-обычный', 'звук-тихо']), `с записями — «Полный азан», «Часть азана», «Обычное уведомление», «Без звука» (${JSON.stringify(звуки)})`);
    проверить((await стр.getByTestId('звук-азан').first().getAttribute('aria-checked')) === 'true', 'по умолчанию — «Полный азан» (владелец 02.12.2026: «Проба 6 мединский оставляй по умолчанию на азан время намаза»)');
    проверить(
      (await текст(стр, 'звук-30с')).includes('На iPhone звук уведомления — не дольше 30 секунд: звучит начало азана.') && !(await есть(стр, 'звук-стандартный')),
      'iPhone с записью: «Полный азан» — честно «не дольше 30 секунд: звучит начало азана» (предел iOS)',
    );
    проверить((await текст(стр, 'звук-черновик')).includes('черновик'), 'плашка «Запись азана — черновик, слушает устаз» (правило 11)');
    await стр.getByTestId('уведомления-переключатель').first().click();
    await ждать(стр, 'уведомления-итог');
    const сначала = await ждатьВызова(стр, 'schedule', 2);
    const намазыСначала = сначала.flatMap((в) => в.параметры.notifications ?? []).filter((х) => х.extra.kind === 'prayer');
    проверить(намазыСначала.length > 0 && намазыСначала.every((х) => х.sound === 'namaz-azan.caf'), 'включили — по умолчанию звук namaz-azan.caf («Полный азан», начало 29,5 с)');
    await стр.getByTestId('звук-такбир').first().click();
    const после = await ждатьВызова(стр, 'schedule', 3, 10000);
    const намазы = (после.at(-1)?.параметры.notifications ?? []).filter((х) => х.extra.kind === 'prayer');
    проверить(после.length >= 3 && намазы.length === 63 && намазы.every((х) => х.sound === 'namaz-takbir.caf'), '«Часть азана» — расписание переставлено само, звук namaz-takbir.caf');
    проверить(!(await есть(стр, 'звук-стандартный')) && !(await есть(стр, 'звук-30с')), 'с записью — без строки «стандартный сигнал»; у «Части азана» строки «30 секунд» нет');
    проверить(!(await есть(стр, 'уведомления-звук-сводка')), 'с записью — служебной строки нет');
    await стр.getByTestId('звук-тихо').first().click();
    const тихо = await ждатьВызова(стр, 'schedule', после.length + 1, 10000);
    проверить((тихо.at(-1)?.параметры.notifications ?? []).every((х) => !('sound' in х)), '«Тихо» — расписание без звука (поле sound не уходит)');
    await снимок(стр, 'уведомления-звук-виджет');
    await безПроблем(стр, проблемы, api, 'выбор звука (1.0.2, с записями)');
    await контекст.close();
  }

  // ── 10. Вход через Apple в приложении (сборка 1.0.3, AiUstaz.appleSignIn) ──
  console.log('10. Вход через Apple в приложении: nonce → appleSignIn → /api/account/apple { native: true }; отмена — без ошибки');
  const МОДУЛИ_1_0_3 = [...МОДУЛИ_1_0_1, 'AiUstaz'];
  {
    // Сервер без bundle ID приложения (apple_native: false) — кнопки нет, только почта.
    const { контекст, стр, проблемы, api } = await открыть({ путь: '#/account', модули: МОДУЛИ_1_0_3, методы: МЕТОДЫ_1_0_3, appleНатив: false });
    await ждать(стр, 'экран-аккаунт');
    await ждать(стр, 'аккаунт-почта');
    await стр.waitForTimeout(800);
    проверить(!(await есть(стр, 'аккаунт-apple')) && !(await есть(стр, 'аккаунт-способы')), 'сборка 1.0.3, сервер без apple_native — «Войти через Apple» нет, сразу почта');
    await безПроблем(стр, проблемы, api, 'аккаунт 1.0.3 без apple_native');
    await контекст.close();
  }
  {
    // Сборка 1.0.2 (AiUstaz без appleSignIn) — кнопки нет, даже если сервер разрешил.
    const { контекст, стр, проблемы, api } = await открыть({ путь: '#/account', модули: МОДУЛИ_1_0_3, методы: МЕТОДЫ_1_0_2 });
    await ждать(стр, 'экран-аккаунт');
    await ждать(стр, 'аккаунт-почта');
    await стр.waitForTimeout(800);
    проверить(!(await есть(стр, 'аккаунт-apple')) && !(await есть(стр, 'аккаунт-google')), 'сборка 1.0.2 (AiUstaz без appleSignIn) — «Войти через Apple» нет, хотя сервер разрешил');
    await безПроблем(стр, проблемы, api, 'аккаунт 1.0.2');
    await контекст.close();
  }
  {
    const { контекст, стр, проблемы, api, тела } = await открыть({ путь: '#/account', модули: МОДУЛИ_1_0_3, методы: МЕТОДЫ_1_0_3, apple: ['отмена', 'ок'] });
    await ждать(стр, 'экран-аккаунт');
    await ждать(стр, 'аккаунт-apple');
    проверить(await есть(стр, 'аккаунт-по-почте'), '«Войти через Apple» и «Войти по почте» — есть');
    проверить(!(await есть(стр, 'аккаунт-google')), 'Google в приложении нет (disallowed_useragent)');
    проверить((await текст(стр, 'аккаунт-apple')).includes('Войти через Apple'), 'надпись «Войти через Apple»');
    await снимок(стр, 'аккаунт-apple');
    await стр.getByTestId('аккаунт-apple').first().click();
    await ждать(стр, 'аккаунт-ошибка');
    проверить(!api.includes('/api/account/apple/nonce') && !(await методы(стр, 'AiUstaz')).includes('appleSignIn'), 'без «16+» — ни nonce, ни листа Apple');
    await стр.getByTestId('аккаунт-16').first().click();
    await стр.getByTestId('аккаунт-apple').first().click();
    const [отмена] = await ждатьВызова(стр, 'appleSignIn');
    await стр.waitForTimeout(500);
    const первый = тела.find((т) => т.п === '/api/account/apple/nonce');
    проверить(!!первый && api.indexOf('/api/account/apple/nonce') >= 0, 'нажали — nonce с сервера');
    проверить(отмена?.модуль === 'AiUstaz' && /^e2eNonce/.test(отмена.параметры.nonce ?? ''), 'appleSignIn({ nonce }) — nonce сервера как есть (sha256 считает iPhone)');
    проверить(!(await есть(стр, 'аккаунт-ошибка')) && !api.includes('/api/account/apple'), 'закрыли лист Apple (canceled) — без ошибки на экране и без входа');
    проверить(await стр.getByTestId('аккаунт-apple').first().isEnabled(), 'после отмены кнопку можно нажать снова');
    await стр.getByTestId('аккаунт-apple').first().click();
    await ждать(стр, 'аккаунт-почта-вошли');
    const [, вход] = await ждатьВызова(стр, 'appleSignIn', 2);
    const тело = тела.find((т) => т.п === '/api/account/apple')?.тело ?? {};
    проверить(тело.native === true && тело.age16 === true && тело.nonce === вход.параметры.nonce && /^e2e\./.test(тело.id_token ?? ''),
      'вход: POST /api/account/apple { id_token, nonce (тот же, что ушёл в лист), age16, native: true }');
    проверить(вход.параметры.nonce !== отмена.параметры.nonce, 'на каждое нажатие — новый nonce');
    проверить((await текст(стр, 'аккаунт-почта-вошли')).includes('brat@icloud.com'), 'вошли через Apple: почта аккаунта на экране');
    проверить(!(await стр.evaluate(() => [...document.scripts].some((с) => с.src.includes('apple')))), 'скрипт Sign in with Apple JS не загружался');
    await снимок(стр, 'аккаунт-apple-вошли');
    await безПроблем(стр, проблемы, api, 'вход через Apple в приложении');
    await контекст.close();
  }
  return проверок;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const браузер = await chromium.launch();
  try {
    const n = await айфонСквозной(браузер);
    console.log(`OK: iPhone-приложение — ${n} проверок`);
  } finally {
    await браузер.close();
  }
}
