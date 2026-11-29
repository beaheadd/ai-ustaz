#!/usr/bin/env node
/**
 * Сквозной тест сайта внутри iPhone-приложения (оболочка Capacitor, ios-app/) — Playwright, Chromium, без iPhone.
 * Владелец 30.11.2026: «оболочка + нативное». Страница https://aiustaz.pro/?source=ios с userAgent WKWebView + метка
 * «AIUstazIOS/1» и подменённым мостом Capacitor (window.Capacitor: isNativePlatform, getPlatform 'ios', Plugins,
 * nativePromise, addListener — как его вставляет оболочка); журнал вызовов — в sessionStorage (переживает перезагрузку).
 *   1. «Ещё»: <html class="aiustaz-ios">, нет «Установить приложение», есть «Поделиться AI Ustaz» → Share.share с
 *      https://aiustaz.pro/; на главной нет баннера установки;
 *   2. «Уведомления о намазе»: пояснение для iPhone (на сервер ничего не уходит) → «Разрешить» → запрос разрешения iOS
 *      → кнопки под уведомлением → cancelAll → schedule ровно 64 (63 намаза + «обновите»), «Аср · 14:39»-формат,
 *      «до {дата}» ≈ 12 суток; запросов к /api/push/ НЕТ; «Проверить» → одно уведомление через 5 с; «Что хранится» — iPhone;
 *   3. новый запуск (перезагрузка) — расписание переставляется само, без окна разрешения и без сервера;
 *   4. нажатие на уведомление (событие localNotificationActionPerformed, кнопка «Кибла») → экран «Кибла»;
 *   5. выключение → cancelAll, итог «сняты с этого iPhone»; отказ iOS — инструкция «Настройки» → «Уведомления» → AI Ustaz;
 *   6. счётчик зикров: нажатие → Haptics.impact LIGHT (вместо navigator.vibrate);
 *   7. «Аккаунт»: вход почтой есть, «Войти через Google» нет (даже если сервер дал client ID — правило App Store 4.8);
 *   8. новая версия сайта (version.json) — полосы «Вышло обновление» нет (тихое обновление).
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
function подменаМоста({ разрешение }) {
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
  const слушатели = [];
  window.__мост = { слушатели };
  const журнал = (запись) => писать('вызовы', [...читать('вызовы', []), запись]);
  const сериализовать = (з) =>
    JSON.parse(JSON.stringify(з, function (к, в) {
      const сырое = this[к];
      return сырое instanceof Date ? { __дата: сырое.getTime() } : в;
    }));
  window.Capacitor = {
    DEBUG: false,
    isLoggingEnabled: false,
    Plugins: { LocalNotifications: {}, Haptics: {}, Share: {} },
    PluginHeaders: [{ name: 'LocalNotifications' }, { name: 'Haptics' }, { name: 'Share' }],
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

  async function открыть({ путь = '#/', разрешение = 'granted', начальное = {} } = {}) {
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
    await контекст.addInitScript(подменаМоста, { разрешение });
    const api = [];
    await контекст.route(САЙТ + '/**', async (маршрут) => {
      const п = decodeURIComponent(new URL(маршрут.request().url()).pathname);
      if (п.startsWith('/api/')) {
        api.push(п);
        if (п === '/api/account/config') return маршрут.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ google_client_id: 'e2e.apps.googleusercontent.com', apple_services_id: null, apple_redirect: null, код: 4 }) });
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
    return { контекст, стр, проблемы, api };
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
    await безПроблем(стр, проблемы, api, '«Ещё» в приложении');
    await контекст.close();
  }

  // ── 2–5. Уведомления: локальные, без сервера ──
  console.log('2. Уведомления: пояснение iPhone → разрешение iOS → 64 локальных уведомления, без /api/push/');
  {
    const { контекст, стр, проблемы, api } = await открыть({ путь: '#/notifications' });
    await ждать(стр, 'экран-уведомления');
    await стр.getByTestId('уведомления-переключатель').first().click();
    await ждать(стр, 'уведомления-пояснение');
    const пояснение = await текст(стр, 'уведомления-пояснение');
    проверить(/Прежде чем iPhone спросит/.test(пояснение) && /На сервер ничего не уходит/.test(пояснение) && /только в iPhone/.test(пояснение), 'пояснение для iPhone: время считает телефон, на сервер ничего не уходит, хранится только в iPhone');
    проверить(!(await методы(стр, 'LocalNotifications')).includes('requestPermissions'), 'до «Разрешить» — окна разрешения iOS нет');
    await снимок(стр, 'уведомления-пояснение');
    await стр.getByTestId('уведомления-разрешить').first().click();
    await ждать(стр, 'уведомления-итог');
    проверить((await текст(стр, 'уведомления-итог')).includes('Расписание поставлено на этом iPhone'), 'итог: «Уведомления включены. Расписание поставлено на этом iPhone.»');
    const м = await методы(стр, 'LocalNotifications');
    const i = м.indexOf('requestPermissions');
    проверить(i >= 0 && м.filter((х) => х === 'requestPermissions').length === 1, 'запрос разрешения iOS — один, по нажатию');
    проверить(JSON.stringify(м.slice(i + 1, i + 4)) === JSON.stringify(['registerActionTypes', 'cancelAll', 'schedule']), 'дальше: кнопки под уведомлением → cancelAll → schedule');
    const [поставлено] = await ждатьВызова(стр, 'schedule');
    const у = поставлено.параметры.notifications;
    проверить(у.length === 64, `ровно 64 уведомления (предел iOS): ${у.length}`);
    const намазы = у.filter((х) => х.extra.kind === 'prayer');
    проверить(намазы.length === 63 && намазы.every((х) => /^(Фаджр|Зухр|Джума|Аср|Магриб|Иша) · \d\d:\d\d$/.test(х.title) && х.body === 'Астана' && х.sound === 'default' && х.actionTypeId === 'aiustaz-namaz'), '63 намаза: «Иша · 19:03», текст — город, обычный звук, кнопки «Время намаза»/«Кибла»');
    проверить(!у.some((х) => /Восход/.test(х.title)), 'восхода нет (выключен по умолчанию)');
    const обновить = у.filter((х) => х.extra.kind === 'refresh');
    проверить(обновить.length === 1 && обновить[0].body.includes('Откройте AI Ustaz') && !обновить[0].sound, 'одно тихое «Откройте AI Ustaz, чтобы обновить время намаза»');
    const моменты = у.map((х) => х.schedule.at.__дата);
    проверить(моменты.every((t) => Number.isFinite(t) && t > Date.now() - 60_000), 'schedule.at — Date (в WKWebView → NSDate), всё в будущем');
    const дней = (Math.max(...намазы.map((х) => х.schedule.at.__дата)) - Date.now()) / СУТКИ;
    проверить(дней > 11 && дней < 14, `окно ≈ 12 суток (${дней.toFixed(1)})`);
    проверить(!/51\.1|71\.4|lat|lon|широт|долгот/i.test(JSON.stringify(у)), 'в уведомлениях нет координат');
    проверить(/^Уведомления запланированы до /.test(await текст(стр, 'уведомления-состояние')), 'состояние: «Уведомления запланированы до …»');
    проверить((await текст(стр, 'уведомления-приватность')).includes('Только на этом iPhone'), '«Что хранится»: только на этом iPhone, на сервер ничего');
    await стр.getByTestId('уведомления-проверить').first().click();
    await стр.getByText('Уведомление придёт через 5 секунд').first().waitFor({ timeout: 8000 });
    const пробное = (await ждатьВызова(стр, 'schedule', 2)).at(-1).параметры.notifications;
    проверить(пробное.length === 1 && пробное[0].id === 9001 && пробное[0].title === 'Проверка уведомлений · AI Ustaz' && пробное[0].body.endsWith('· Астана'), '«Проверить уведомление» — одно пробное через 5 с, без сервера');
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
    проверить((await текст(стр, 'уведомления-итог')).includes('сняты с этого iPhone'), 'итог: «Запланированные уведомления сняты с этого iPhone.»');
    проверить((await методы(стр, 'LocalNotifications')).includes('cancelAll'), 'выключение — cancelAll');
    await безПроблем(стр, проблемы, api, 'новый запуск, нажатие, выключение');
    await контекст.close();
  }
  {
    const { контекст, стр, проблемы, api } = await открыть({ путь: '#/notifications', разрешение: 'denied' });
    await ждать(стр, 'экран-уведомления');
    await стр.getByTestId('уведомления-переключатель').first().click();
    await ждать(стр, 'уведомления-пояснение');
    await стр.getByTestId('уведомления-разрешить').first().click();
    await ждать(стр, 'уведомления-отказ');
    const отказ = await текст(стр, 'уведомления-отказ');
    проверить(отказ.includes('iPhone запретил уведомления') && отказ.includes('«Настройки» → «Уведомления» → AI Ustaz') && !отказ.includes('Chrome'), 'отказ iOS: инструкция для iPhone, без Chrome и компьютера');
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
    проверить(api.includes('/api/account/config'), 'настройки входа получены (сервер дал client ID Google)');
    проверить(!(await есть(стр, 'аккаунт-google')), '«Войти через Google» в приложении нет (правило App Store 4.8), почта + код — есть');
    if (коммит) {
      await стр.waitForTimeout(4000); // проверка версии — через 3 с после запуска
      проверить(api.includes('/version.json') && !(await есть(стр, 'обновление')), 'новая версия на сервере (version.json спрошен) — полосы «Вышло обновление» нет (тихое обновление)');
    }
    await безПроблем(стр, проблемы, api, 'зикры, аккаунт, обновление в приложении');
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
