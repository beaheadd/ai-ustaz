#!/usr/bin/env node
/**
 * Сквозной тест уведомлений о времени намаза (Playwright, Chromium). Владелец 20.11.2026: «правильные, красивые
 * уведомления время намаза приходило к клиенту». docs/дизайн/07-уведомления.md.
 *   0. https://aiustaz.pro, первый вход (владелец 28.11.2026): онбординг → шаг 4 — Фаджр, Зухр, Аср, Магриб, Иша
 *      включены, восхода нет; до нажатия ни запроса разрешения, ни запросов к серверу; «Включить уведомления» →
 *      один системный запрос → подписка и расписание (5 намазов × 30 дней, без восхода) → сразу POST /api/push/test
 *      (проверочное «Уведомления включены») → «Готово» → главная;
 *   1. https://aiustaz.pro (страницы отдаёт page.route из папки сборки; сервер /api/push/ подменён; PushManager,
 *      Notification и service worker подменены — без сети и FCM), Android 412×800, ru:
 *      «Ещё» → «Уведомления о намазе» → переключатель → СРАЗУ один системный запрос разрешения (владелец 30.11.2026:
 *      без нашего пояснения и «Не сейчас»; на экране нет текстов о сервере и хранении) → worker /push-sw.js в
 *      области / → ключ GET /api/push/key → subscribe с этим ключом (userVisibleOnly) → POST /api/push/subscribe:
 *      только subscription, lang, city, items; город строкой, координат нет; 30 дней, восхода нет, время = момент по
 *      UTC+5 → СРАЗУ POST /api/push/test («Уведомления включены» со следующим намазом) → «Включены»; на 390×844
 *      «Проверить уведомление» видна без прокрутки; «Проверить уведомление» → POST /api/push/test;
 *      выключили Аср / «за 10 мин» — новое расписание; колокольчик на главной (включено) не меняет высоту карточки;
 *      открытие приложения заново — расписание отправляется снова; переезд на корень (29.11.2026): worker прежней
 *      сборки /aiustaz/ снят, его подписка отписана (браузер + POST /api/push/unsubscribe), новая — на «/»; выключение — отписка в браузере,
 *      POST /api/push/unsubscribe, worker остаётся (без сети, 27.11.2026);
 *   2. отказ в разрешении — одна строка, как включить в настройках; подписки и запросов на сервер нет;
 *   3. https://batr.kz — в «Ещё» вместо строки пояснение «уведомления — на aiustaz.pro», экран — ссылка на aiustaz.pro,
 *      колокольчика нет, worker не регистрируется, запросов к /api/push/ нет;
 *   4. iPhone Safari не с экрана «Домой» — объяснение и кнопка «Как добавить на экран „Домой“» → #/install;
 *   5. казахский (черновик): заголовок «Намаз хабарландырулары»;
 *   5б. экран «Азан» сам в момент намаза (владелец 02.12.2026): приложение открыто, звук «Полный азан» — #/adhan?a=1&p=dhuhr
 *      и запись играет; «Без звука» — только уведомление;
 *   6. настоящий service worker (полный Chromium, если есть): регистрация /push-sw.js под CSP сборки,
 *      push через DevTools → уведомление «Аср · 14:39» с эмблемой, монохромным значком, тегом и двумя кнопками.
 * И всё время: ни ошибок в консоли, ни запросов на другой адрес, ни нарушений CSP, ни горизонтальной прокрутки.
 * Снимки 412×800 (ru и kk) — SHOTS_NOTIFY=папка (или SCREENSHOTS).
 * Запуск (из app/, после сборки): node scripts/e2e-notify.mjs; из scripts/e2e.mjs — уведомленияСквозной(браузер)
 * (E2E_NOTIFY=0 — пропустить).
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ЗАГЛУШКА_BATR } from './serve-test.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const КЛЮЧ = 'aiustaz:progress.v1';
const прогресс = (язык) => ({ версия: 1, язык, предупреждениеПоказано: true, пояснениеМикрофонаПоказано: false, согласиеПроверкиГолосом: false, уроки: {}, дниЗанятий: [] });
const ТИПЫ = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.json': 'application/json', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.css': 'text/css', '.png': 'image/png' };
const UA = {
  android: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
};
const ТЕЛЕФОН = { viewport: { width: 412, height: 800 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };
/** Публичный VAPID-ключ для теста: несжатая точка (65 байт, 0x04…), base64url. */
const КЛЮЧ_VAPID = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 7)]).toString('base64url');
const ДЕНЬ = 86_400_000;

/** Подмена Notification, PushManager и service worker (состояние — в sessionStorage, переживает перезагрузку). */
function подменаPush({ ответ, сбой = null }) {
  const ss = window.sessionStorage;
  const читать = (к, д) => {
    try {
      return JSON.parse(ss.getItem('__e2e_' + к)) ?? д;
    } catch {
      return д;
    }
  };
  const писать = (к, з) => ss.setItem('__e2e_' + к, JSON.stringify(з));
  window.__push = { запросов: 0, регистраций: [], подписок: 0, отписок: 0, снятий: 0, снятоСтарых: 0, отписокСтарых: 0, ключ: null, userVisibleOnly: null };
  class Уведомление {
    static get permission() {
      return читать('разрешение', 'default');
    }
    static async requestPermission() {
      window.__push.запросов += 1;
      писать('разрешение', ответ);
      return ответ;
    }
  }
  window.Notification = Уведомление;
  window.PushManager = function PushManager() {};
  const сделатьПодписку = (адрес, ключ) => ({
    endpoint: адрес,
    options: { applicationServerKey: new Uint8Array(ключ).buffer },
    toJSON() {
      return { endpoint: адрес, expirationTime: null, keys: { p256dh: 'BPq' + 'x'.repeat(84), auth: 'a'.repeat(22) } };
    },
    async unsubscribe() {
      window.__push.отписок += 1;
      писать('подписка', null);
      return true;
    },
  });
  const pushManager = {
    async getSubscription() {
      const п = читать('подписка', null);
      return п ? сделатьПодписку(п.адрес, п.ключ) : null;
    },
    async subscribe(о) {
      window.__push.подписок += 1;
      // Владелец 01.12.2026 («сколько я включаю — не приходит»): push-сервис телефона отказывает (AbortError).
      if (сбой) throw new DOMException('Registration failed - push service error', сбой);
      const ключ = Array.from(new Uint8Array(о.applicationServerKey));
      window.__push.ключ = ключ;
      window.__push.userVisibleOnly = о.userVisibleOnly;
      const адрес = 'https://fcm.googleapis.com/fcm/send/e2e-' + Date.now();
      писать('подписка', { адрес, ключ });
      return сделатьПодписку(адрес, ключ);
    },
  };
  const регистрация = () =>
    читать('рег', null)
      ? {
          scope: location.origin + '/',
          active: { scriptURL: location.origin + '/push-sw.js' },
          pushManager,
          async unregister() {
            window.__push.снятий += 1;
            писать('рег', null);
            return true;
          },
        }
      : undefined;
  // Worker прежней сборки (/aiustaz/, до переезда на корень 29.11.2026) со своей подпиской — если тест его «поставил».
  const старая = () =>
    читать('старая', null)
      ? {
          scope: location.origin + '/aiustaz/',
          active: { scriptURL: location.origin + '/aiustaz/push-sw.js' },
          pushManager: {
            async getSubscription() {
              return {
                endpoint: 'https://fcm.googleapis.com/fcm/send/e2e-старая',
                async unsubscribe() {
                  window.__push.отписокСтарых += 1;
                  return true;
                },
              };
            },
          },
          async unregister() {
            window.__push.снятоСтарых += 1;
            писать('старая', null);
            return true;
          },
        }
      : undefined;
  const sw = {
    async getRegistrations() {
      return [регистрация(), старая()].filter(Boolean);
    },
    async register(адрес, о) {
      window.__push.регистраций.push([адрес, о?.scope ?? null]);
      писать('рег', true);
      return регистрация();
    },
    async getRegistration() {
      return регистрация();
    },
    get ready() {
      return new Promise((готово) => {
        const т = setInterval(() => {
          const р = регистрация();
          if (р) {
            clearInterval(т);
            готово(р);
          }
        }, 20);
      });
    },
    controller: null,
    addEventListener() {},
    removeEventListener() {},
  };
  Object.defineProperty(Navigator.prototype, 'serviceWorker', { configurable: true, get: () => sw });
}

/**
 * @returns число пройденных проверок; бросает Error при первой неудаче
 */
export async function уведомленияСквозной(браузер, { снимки = process.env.SHOTS_NOTIFY ?? process.env.SCREENSHOTS ?? null, папка = process.env.DIST ?? path.join(корень, 'dist') } = {}) {
  let проверок = 0;
  if (снимки) fs.mkdirSync(снимки, { recursive: true });
  const проверить = (условие, что) => {
    проверок += 1;
    if (!условие) throw new Error('[уведомления] НЕ ВЫПОЛНЕНО: ' + что);
    console.log('  ✓ ' + что);
  };

  async function открыть({ сайт, профиль = { ...ТЕЛЕФОН, userAgent: UA.android }, язык = 'ru', путь = '#/', ответ = 'granted', подменить = true, начальный = null, сбой = null, поиск = '' }) {
    const контекст = await браузер.newContext({ ...профиль, locale: 'ru-RU', colorScheme: 'light' });
    await контекст.addInitScript(
      ({ ключ, значение }) => {
        window.__csp = [];
        document.addEventListener('securitypolicyviolation', (е) => window.__csp.push(е.blockedURI + ' ' + е.violatedDirective));
        try {
          if (!localStorage.getItem(ключ)) localStorage.setItem(ключ, JSON.stringify(значение));
        } catch {}
      },
      { ключ: КЛЮЧ, значение: начальный ?? прогресс(язык) },
    );
    if (подменить) await контекст.addInitScript(подменаPush, { ответ, сбой });
    const api = [];
    await контекст.route(сайт + '/**', async (маршрут) => {
      const запрос = маршрут.request();
      const п = decodeURIComponent(new URL(запрос.url()).pathname);
      if (п.startsWith('/api/push/')) {
        let тело = null;
        try {
          тело = запрос.postData() ? JSON.parse(запрос.postData()) : null;
        } catch {
          тело = 'не JSON';
        }
        api.push({ путь: п, метод: запрос.method(), тело, заголовки: запрос.headers() });
        if (п === '/api/push/key') return маршрут.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ key: КЛЮЧ_VAPID }) });
        return маршрут.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ок: true }) });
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
    стр.on('console', (с) => {
      if (с.type() === 'error') проблемы.push('ошибка в консоли: ' + с.text());
    });
    стр.on('pageerror', (о) => проблемы.push('исключение на странице: ' + о.message));
    await стр.goto(сайт + '/index.html' + поиск + путь);
    return { контекст, стр, проблемы, api };
  }
  const ждать = (стр, id, мс = 15000) => стр.getByTestId(id).first().waitFor({ state: 'visible', timeout: мс });
  const есть = async (стр, id) => (await стр.getByTestId(id).count()) > 0;
  const текст = (стр, id) => стр.getByTestId(id).first().innerText();
  const снимок = async (стр, имя, весь = false) => {
    if (!снимки) return;
    await стр.waitForTimeout(250);
    await стр.screenshot({ path: path.join(снимки, `уведомления-${имя}.png`), fullPage: весь });
  };
  const безПроблем = async (стр, проблемы, где) => {
    const csp = await стр.evaluate(() => window.__csp ?? []);
    for (const н of csp) проблемы.push('нарушение CSP: ' + н);
    const лишнее = await стр.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (лишнее > 1) проблемы.push(`горизонтальная прокрутка: ${лишнее} px`);
    проверить(проблемы.length === 0, где + ': без ошибок, чужих запросов, CSP и горизонтальной прокрутки' + (проблемы.length ? ':\n      ' + проблемы.join('\n      ') : ''));
  };
  const push = (стр) => стр.evaluate(() => ({ ...window.__push }));
  const подписки = (api) => api.filter((з) => з.путь === '/api/push/subscribe');
  const ждатьЗапросов = async (стр, api, путь, n, мс = 8000) => {
    const до = Date.now() + мс;
    while (api.filter((з) => з.путь === путь).length < n && Date.now() < до) await стр.waitForTimeout(100);
    return api.filter((з) => з.путь === путь).length >= n;
  };
  const чч_мм = (мс) => new Date(мс + 5 * 3_600_000).toISOString().slice(11, 16);

  /** Проверка тела подписки: только нужные поля, без координат, правило времени сервера. */
  // звук: по умолчанию 'adhan' (владелец 02.12.2026: «Проба 6 мединский оставляй по умолчанию на азан время намаза» —
  // поле sound: 'adhan'); 'phone' — «Обычное уведомление», без поля sound (как у клиентов до 01.12.2026).
  function проверитьТело(тело, { город, язык, без = [], заранее = 0, звук = 'adhan' }, где) {
    const поля = ['city', 'device', 'items', 'lang', ...(звук === 'phone' ? [] : ['sound']), 'subscription'];
    проверить(JSON.stringify(Object.keys(тело).sort()) === JSON.stringify(поля), `${где}: в теле только ${поля.join(', ')} (${Object.keys(тело).sort().join(', ')})`);
    // Владелец 02.12.2026 (два одинаковых уведомления на одном телефоне): случайная метка установки — одна на браузер.
    проверить(/^[\w-]{22}$/.test(тело.device), `${где}: device — случайная метка установки (16 байт base64url)`);
    if (звук !== 'phone') проверить(тело.sound === звук, `${где}: sound = ${звук} (${тело.sound})`);
    проверить(тело.city === город && тело.lang === язык, `${где}: город строкой «${тело.city}», язык ${тело.lang}`);
    проверить(/^https:\/\/fcm\.googleapis\.com\//.test(тело.subscription.endpoint) && тело.subscription.keys?.p256dh && тело.subscription.keys?.auth, `${где}: подписка браузера (endpoint push-сервиса и ключи)`);
    const json = JSON.stringify(тело);
    проверить(!/51\.1|71\.4|43\.2|76\.9|lat|lon|широт|долгот|coord/i.test(json), `${где}: координат в теле нет`);
    const сейчас = Date.now();
    const п = тело.items;
    // off — смещение пояса места (владелец 20.11.2026: время намаза для любой страны); у мест РК — 300 (UTC+5).
    const плохие = п.filter((х) => Object.keys(х).some((к) => !['at', 'key', 'time', 'before', 'next', 'off'].includes(к)) || х.off !== 300 || х.time !== чч_мм(х.at + х.before * 60_000) || х.at <= сейчас - 120_000 || х.at > сейчас + 30 * ДЕНЬ + 60_000);
    проверить(плохие.length === 0, `${где}: ${п.length} пунктов — поля at/key/time/before/next/off, off = 300 и время = момент по UTC+5, только будущее и не дальше 30 дней` + (плохие.length ? ' — плохие: ' + JSON.stringify(плохие.slice(0, 2)) : ''));
    проверить(!п.some((х) => х.key === 'sunrise'), `${где}: восхода нет (выключен по умолчанию)`);
    for (const к of без) проверить(!п.some((х) => х.key === к), `${где}: ${к} выключен — его нет`);
    const напоминаний = п.filter((х) => х.before > 0);
    if (заранее) проверить(напоминаний.length > 0 && напоминаний.every((х) => х.before === заранее), `${где}: напоминания за ${заранее} мин (${напоминаний.length})`);
    else проверить(напоминаний.length === 0, `${где}: без напоминаний заранее`);
    const намазов = 5 - без.length;
    проверить(п.filter((х) => !х.before).length >= намазов * 29 && п.filter((х) => !х.before).length <= намазов * 30 + 1, `${где}: ${намазов} намазов × 30 дней (${п.filter((х) => !х.before).length})`);
  }

  // ── 0. Первый вход на aiustaz.pro: онбординг, шаг 4 «Уведомления о намазе» (владелец 28.11.2026) ──
  console.log('0. aiustaz.pro, первый вход: онбординг → шаг 4 → 5 намазов включены, восхода нет → «Включить уведомления»');
  {
    const первый = { версия: 1, язык: null, предупреждениеПоказано: false, пояснениеМикрофонаПоказано: false, согласиеПроверкиГолосом: false, уроки: {}, дниЗанятий: [] };
    const { контекст, стр, проблемы, api } = await открыть({ сайт: 'https://aiustaz.pro', путь: '#/', начальный: первый });
    await ждать(стр, 'онбординг-шаг-1', 20000);
    // Шаг 2 «Местоположение» — без «Далее» (владелец 30.11.2026): пропускаем.
    for (let n = 1; n <= 3; n++) await стр.getByTestId(n === 2 ? 'онбординг-пропустить' : 'онбординг-далее').first().click();
    await ждать(стр, 'онбординг-шаг-4');
    const намазы = await стр.locator('[data-testid^="онбординг-намаз-"]').evaluateAll((э) => э.map((х) => [х.getAttribute('data-testid').slice('онбординг-намаз-'.length), х.getAttribute('aria-checked')]));
    проверить(JSON.stringify(намазы) === JSON.stringify(['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'].map((к) => [к, 'true'])), `шаг 4: Фаджр, Зухр, Аср, Магриб, Иша — все включены, восхода нет (${JSON.stringify(намазы)})`);
    проверить(!(await есть(стр, 'онбординг-намаз-sunrise')) && !(await есть(стр, 'онбординг-уведомления-подсказка')), 'на aiustaz.pro — переключатели, восхода и подсказки нет');
    проверить((await push(стр)).запросов === 0 && api.length === 0, 'до нажатия — ни системного запроса, ни запросов к серверу');
    await снимок(стр, 'онбординг-шаг4-ru');
    await стр.getByTestId('онбординг-уведомления-включить').first().click();
    await ждать(стр, 'онбординг-уведомления-итог');
    проверить((await текст(стр, 'онбординг-уведомления-итог')).includes('Уведомления включены'), '«Включить уведомления» → «Уведомления включены.»');
    проверить((await push(стр)).запросов === 1, 'системный запрос разрешения — ровно один, из нажатия');
    const с0 = подписки(api);
    проверить(с0.length === 1, 'расписание — один POST /api/push/subscribe');
    проверитьТело(с0[0].тело, { город: 'Астана', язык: 'ru' }, 'онбординг');
    проверить(await ждатьЗапросов(стр, api, '/api/push/test', 1) && api.findIndex((з) => з.путь === '/api/push/test') > api.findIndex((з) => з.путь === '/api/push/subscribe'),
      'сразу после подписки — POST /api/push/test (проверочное «Уведомления включены», владелец 30.11.2026)');
    await стр.getByTestId('онбординг-готово').first().click();
    await ждать(стр, 'намаз-ряд');
    проверить((await стр.evaluate(() => location.hash)) === '#/', '«Готово» → главная');
    const н = await стр.evaluate(() => JSON.parse(localStorage.getItem('aiustaz:notify.v1') || 'null'));
    проверить(н?.включено === true && н.намазы?.sunrise === false && ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'].every((к) => н.намазы[к] === true), 'настройки (aiustaz:notify.v1): включено, 5 намазов да, восход нет');
    await безПроблем(стр, проблемы, 'aiustaz.pro, онбординг, уведомления');
    await контекст.close();
  }

  // ── 1. aiustaz.pro: включение, расписание, проверка, настройки, главная, повторное открытие, выключение ──
  console.log('1. aiustaz.pro, Android: нажатие → разрешение → подписка → проверочное → расписание без координат → выключение');
  {
    const сайт = 'https://aiustaz.pro';
    const { контекст, стр, проблемы, api } = await открыть({ сайт, путь: '#/more' });
    await ждать(стр, 'экран-ещё');
    await ждать(стр, 'ещё-уведомления');
    проверить((await текст(стр, 'ещё-уведомления')).includes('Уведомления о намазе') && (await текст(стр, 'ещё-уведомления')).includes('Выключены'), '«Ещё» → Настройки: строка «Уведомления о намазе · Выключены»');
    проверить(!(await есть(стр, 'ещё-уведомления-batr')), 'на aiustaz.pro нет пояснения «уведомления — на aiustaz.pro»');
    await стр.getByTestId('ещё-уведомления').first().click();
    await ждать(стр, 'экран-уведомления');
    проверить((await стр.evaluate(() => location.hash)) === '#/notifications', 'адрес экрана — #/notifications');
    проверить((await стр.title()).includes('Уведомления о намазе'), 'заголовок «Уведомления о намазе»');
    проверить((await стр.getByTestId('уведомления-переключатель').first().getAttribute('aria-checked')) === 'false', 'переключатель — role=switch, выключен');
    for (const к of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) проверить((await стр.getByTestId('уведомления-намаз-' + к).first().getAttribute('aria-checked')) === 'true', `«${к}» выбран по умолчанию`);
    проверить((await стр.getByTestId('уведомления-намаз-sunrise').first().getAttribute('aria-checked')) === 'false', 'восход по умолчанию выключен');
    await снимок(стр, 'выключено-ru', true);
    const весьТекст = await стр.getByTestId('экран-уведомления').first().innerText();
    проверить(!/сервер|Казахстан|удал|хран|30 дней|Координат|Прежде чем|Не сейчас|Разрешить уведомления/.test(весьТекст),
      'на экране нет текстов о сервере, хранении, удалении и карточки «Прежде чем браузер спросит» (владелец 30.11.2026)');
    проверить((await push(стр)).запросов === 0 && api.length === 0, 'до нажатия — ни системного запроса, ни запросов к серверу');
    await стр.getByTestId('уведомления-переключатель').first().click();
    await ждать(стр, 'уведомления-итог');
    проверить(!(await есть(стр, 'уведомления-пояснение')) && !(await есть(стр, 'уведомления-разрешить')), 'нажатие — сразу системный запрос: без нашего пояснения и второй кнопки');
    проверить((await текст(стр, 'уведомления-итог')).includes('Проверочное уведомление придёт'), `итог: «${await текст(стр, 'уведомления-итог')}»`);
    const п1 = await push(стр);
    проверить(п1.запросов === 1, 'системный запрос разрешения — ровно один, по нажатию переключателя');
    проверить(JSON.stringify(п1.регистраций) === JSON.stringify([['/push-sw.js', '/']]), `service worker: /push-sw.js, область / (${JSON.stringify(п1.регистраций)})`);
    проверить(api[0]?.путь === '/api/push/key' && api[0].метод === 'GET', 'публичный ключ — GET /api/push/key (свой домен)');
    проверить(Buffer.from(п1.ключ).toString('base64url') === КЛЮЧ_VAPID && п1.userVisibleOnly === true, 'PushManager.subscribe: ключ сервера, userVisibleOnly');
    const с1 = подписки(api);
    проверить(с1.length === 1 && с1[0].метод === 'POST', 'расписание — один POST /api/push/subscribe');
    проверить(!с1[0].заголовки.cookie && !с1[0].заголовки.referer, 'без cookie и Referer');
    проверитьТело(с1[0].тело, { город: 'Астана', язык: 'ru' }, 'подписка');
    const т0 = api.filter((з) => з.путь === '/api/push/test');
    проверить(т0.length === 1 && т0[0].тело.endpoint === с1[0].тело.subscription.endpoint && Object.keys(т0[0].тело).length === 1
      && api.indexOf(т0[0]) > api.indexOf(с1[0]), 'сразу после подписки — POST /api/push/test только с адресом: сервер шлёт «Уведомления включены» со следующим намазом');
    const пер = стр.getByTestId('уведомления-переключатель').first();
    проверить((await пер.getAttribute('aria-checked')) === 'true' && (await пер.innerText()).includes('Включены'), 'переключатель включён — «Включены»');
    const кн = await стр.getByTestId('уведомления-проверить').first().boundingBox();
    проверить(кн && кн.y + кн.height <= 800 - 64, `«Проверить уведомление» видна без прокрутки, над нижним меню (низ ${кн && Math.round(кн.y + кн.height)} px)`);
    await снимок(стр, 'включено-ru', true);
    await снимок(стр, 'включено-ru-экран');

    await стр.getByTestId('уведомления-проверить').first().click();
    await ждать(стр, 'уведомления-итог');
    await стр.waitForFunction(() => document.querySelector('[data-testid="уведомления-итог"]')?.textContent.includes('придёт через несколько секунд'));
    const тест = api.filter((з) => з.путь === '/api/push/test').slice(1);
    проверить(тест.length === 1 && тест[0].тело.endpoint === с1[0].тело.subscription.endpoint && Object.keys(тест[0].тело).length === 1, '«Проверить уведомление» → POST /api/push/test только с адресом подписки → «Уведомление придёт…»');

    await стр.getByTestId('уведомления-намаз-asr').first().click();
    проверить(await ждатьЗапросов(стр, api, '/api/push/subscribe', 2), 'выключили Аср — новое расписание отправлено само');
    проверитьТело(подписки(api)[1].тело, { город: 'Астана', язык: 'ru', без: ['asr'] }, 'без асра');
    проверить(подписки(api)[1].тело.device === с1[0].тело.device, 'та же установка — та же метка device (сервер держит одну подписку)');
    await стр.getByTestId('заранее-10').first().click();
    проверить(await ждатьЗапросов(стр, api, '/api/push/subscribe', 3), '«Напомнить за 10 мин» — новое расписание');
    проверитьТело(подписки(api)[2].тело, { город: 'Астана', язык: 'ru', без: ['asr'], заранее: 10 }, 'за 10 мин');
    await стр.getByTestId('уведомления-намаз-asr').first().click();
    await ждатьЗапросов(стр, api, '/api/push/subscribe', 4);
    await стр.getByTestId('заранее-0').first().click();
    await ждатьЗапросов(стр, api, '/api/push/subscribe', 5);
    // Владелец 02.12.2026: «полный азан, часть азана и простое уведомление» — 4 варианта везде; на сайте своего звука нет —
    // под выбором честно «На этом устройстве звучит стандартный сигнал». Значения на сервер — прежние (takbir = «Часть азана»).
    const ВАРИАНТЫ = '[role="radio"][data-testid^="звук-"]';
    const звуки = await стр.locator(ВАРИАНТЫ).evaluateAll((э) => э.map((х) => [х.getAttribute('data-testid'), х.innerText.split('\n')[0]]));
    проверить(JSON.stringify(звуки) === JSON.stringify([['звук-азан', 'Полный азан'], ['звук-такбир', 'Часть азана'], ['звук-обычный', 'Обычное уведомление'], ['звук-тихо', 'Без звука']]),
      `звук: «Полный азан», «Часть азана», «Обычное уведомление», «Без звука» (${JSON.stringify(звуки)})`);
    // По умолчанию — «Полный азан» (владелец 02.12.2026); на сайте своего звука нет — под выбором честная строка, плашки
    // «черновик» нет (запись здесь не звучит).
    проверить((await стр.getByTestId('звук-азан').first().getAttribute('aria-checked')) === 'true', 'по умолчанию — «Полный азан»');
    проверить((await есть(стр, 'звук-стандартный')) && !(await есть(стр, 'звук-черновик')) && !(await есть(стр, 'звук-30с')), 'сайт: «Полный азан» — строка «стандартный сигнал», без плашки «черновик» и строки iPhone');
    проверить((await стр.evaluate(() => JSON.parse(localStorage.getItem('aiustaz:notify.v1')).звукВыбран)) === false, 'звук по умолчанию — не выбор человека (звукВыбран: false)');
    await стр.getByTestId('звук-такбир').first().click();
    проверить(await ждатьЗапросов(стр, api, '/api/push/subscribe', 6), '«Часть азана» — новое расписание');
    проверить(подписки(api)[5].тело.sound === 'takbir', 'в подписке sound: takbir (прежнее значение — старые подписки работают)');
    await ждать(стр, 'звук-стандартный');
    проверить((await текст(стр, 'звук-стандартный')).includes('На этом устройстве звучит стандартный сигнал'), 'сайт без своих звуков: «На этом устройстве звучит стандартный сигнал»');
    проверить((await стр.evaluate(() => JSON.parse(localStorage.getItem('aiustaz:notify.v1')))).звук === 'такбир' && (await стр.evaluate(() => JSON.parse(localStorage.getItem('aiustaz:notify.v1')))).звукВыбран === true, 'выбор сохранён (aiustaz:notify.v1 звук = «такбир», звукВыбран: true)');
    await снимок(стр, 'звук-часть-ru', true);
    await стр.reload();
    await ждать(стр, 'звук-такбир');
    проверить((await стр.getByTestId('звук-такбир').first().getAttribute('aria-checked')) === 'true', 'после перезагрузки выбран «Часть азана»');
    await стр.waitForTimeout(2000);
    const после = подписки(api).length;
    await стр.getByTestId('звук-тихо').first().click();
    проверить(await ждатьЗапросов(стр, api, '/api/push/subscribe', после + 1), '«Без звука» — новое расписание');
    проверить(подписки(api)[после].тело.sound === 'silent', 'в подписке sound: silent');
    await стр.getByTestId('звук-обычный').first().click();
    проверить(await ждатьЗапросов(стр, api, '/api/push/subscribe', после + 2), '«Обычное уведомление» — новое расписание');
    проверитьТело(подписки(api)[после + 1].тело, { город: 'Астана', язык: 'ru', звук: 'phone' }, 'обычный звук (без поля sound — как у клиентов до 01.12)');
    проверить(!api.some((з) => з.путь === '/api/push/diag'), 'всё вышло — диагностика не отправлялась');
    await безПроблем(стр, проблемы, 'aiustaz.pro, включение');

    // Главная: колокольчик у следующего намаза (включено) — высоту карточки не меняет.
    await стр.goto(сайт + '/index.html#/');
    await стр.reload(); // новое открытие приложения (смена только hash — не перезагрузка)
    await ждать(стр, 'карточка-намаза');
    проверить(await ждатьЗапросов(стр, api, '/api/push/subscribe', после + 3), 'открытие приложения заново — расписание отправлено снова (обновление при каждом открытии)');
    проверитьТело(подписки(api)[после + 2].тело, { город: 'Астана', язык: 'ru', звук: 'phone' }, 'при открытии (выбрано «Обычное» — так и осталось)');
    // Переезд на корень (владелец 29.11.2026): у человека ещё стоит worker прежней сборки /aiustaz/ со своей подпиской.
    await стр.evaluate(() => sessionStorage.setItem('__e2e_старая', 'true'));
    await стр.reload();
    await ждать(стр, 'карточка-намаза');
    await стр.waitForFunction(() => window.__push.снятоСтарых === 1, null, { timeout: 15000 });
    const пС = await push(стр);
    const старыеОтписки = api.filter((з) => з.путь === '/api/push/unsubscribe' && з.тело?.endpoint === 'https://fcm.googleapis.com/fcm/send/e2e-старая');
    проверить(пС.снятоСтарых === 1 && пС.отписокСтарых === 1 && старыеОтписки.length === 1 && Object.keys(старыеОтписки[0].тело).length === 1,
      'переезд на корень: worker /aiustaz/ снят, его подписка отписана в браузере и POST /api/push/unsubscribe — без двойных уведомлений');
    проверить(await ждатьЗапросов(стр, api, '/api/push/subscribe', после + 4), 'переезд: подписка на worker\'е «/» отправлена сама (разрешение уже есть, окна нет)');
    проверить((await push(стр)).запросов === 0 && (await стр.evaluate(() => JSON.parse(localStorage.getItem('aiustaz:notify.v1') ?? 'null')?.включено)) === true, 'переезд: системного запроса нет, настройки уведомлений на месте (localStorage)');
    await ждать(стр, 'намаз-колокол');
    const колокол = стр.getByTestId('намаз-колокол').first();
    проверить(/включены/.test((await колокол.getAttribute('aria-label')) ?? ''), `колокольчик: «${await колокол.getAttribute('aria-label')}»`);
    const к = await колокол.boundingBox();
    проверить(к.width >= 48 && к.height >= 48, `цель касания колокольчика ${к.width}×${к.height} ≥ 48`);
    const высотаС = await стр.getByTestId('карточка-намаза').first().evaluate((э) => э.getBoundingClientRect().height);
    // Та же главная без колокольчика (свой адрес теста не aiustaz.pro): высота карточки — та же.
    const { контекст: к2, стр: с2 } = await открыть({ сайт: 'https://example.test', путь: '#/' });
    await ждать(с2, 'карточка-намаза');
    await с2.waitForTimeout(300);
    проверить(!(await есть(с2, 'намаз-колокол')), 'не на aiustaz.pro колокольчика нет');
    const высотаБез = await с2.getByTestId('карточка-намаза').first().evaluate((э) => э.getBoundingClientRect().height);
    await к2.close();
    проверить(Math.abs(высотаС - высотаБез) < 0.5, `колокольчик не меняет высоту карточки намаза (${высотаС.toFixed(1)} = ${высотаБез.toFixed(1)} px)`);
    const текстРяда = await стр.getByTestId('намаз-отсчёт').first().boundingBox();
    проверить(текстРяда.x + текстРяда.width <= к.x + 12 || текстРяда.y >= к.y + к.height - 8, 'колокольчик не наезжает на отсчёт');
    await снимок(стр, 'главная-колокол');
    await колокол.click();
    await ждать(стр, 'экран-уведомления');
    проверить(true, 'колокольчик ведёт на #/notifications');

    await стр.getByTestId('уведомления-переключатель').first().click();
    await ждать(стр, 'уведомления-итог');
    await стр.waitForFunction(() => document.querySelector('[data-testid="уведомления-итог"]')?.textContent.includes('выключены'));
    const п2 = await push(стр);
    const отписка = api.filter((з) => з.путь === '/api/push/unsubscribe' && з.тело?.endpoint !== 'https://fcm.googleapis.com/fcm/send/e2e-старая');
    проверить(п2.отписок === 1 && п2.снятий === 0, 'выключение: отписка в браузере; worker остаётся — он же работает без сети (27.11.2026)');
    проверить(отписка.length === 1 && отписка[0].тело.endpoint?.startsWith('https://fcm.googleapis.com/') && Object.keys(отписка[0].тело).length === 1, 'POST /api/push/unsubscribe — сервер удаляет подписку и расписание сразу');
    проверить((await текст(стр, 'уведомления-итог')) === 'Уведомления выключены.', 'итог: «Уведомления выключены.» — без слов о сервере');
    const всего = подписки(api).length;
    await стр.reload();
    await ждать(стр, 'экран-уведомления');
    await стр.waitForTimeout(2000);
    проверить(подписки(api).length === всего, 'выключено — при открытии расписание не отправляется');
    const хранилище = await стр.evaluate(() => Object.entries(localStorage).filter(([к]) => к.includes('notify')));
    проверить(хранилище.length === 1 && !/endpoint|fcm|51\.1|71\.4/.test(хранилище[0][1]), 'на устройстве — только настройки (aiustaz:notify.v1), без адреса подписки и координат');
    await безПроблем(стр, проблемы, 'aiustaz.pro, выключение');
    await контекст.close();
  }

  // ── 2. Отказ в разрешении ──
  console.log('2. Отказ в разрешении: инструкция, как включить; подписки нет');
  {
    const { контекст, стр, проблемы, api } = await открыть({ сайт: 'https://aiustaz.pro', путь: '#/notifications', ответ: 'denied' });
    await ждать(стр, 'уведомления-переключатель');
    await стр.getByTestId('уведомления-переключатель').first().click();
    await ждать(стр, 'уведомления-отказ');
    const т = await текст(стр, 'уведомления-отказ');
    проверить(т === 'Уведомления запрещены. Включите: значок слева от адреса → «Уведомления» → «Разрешить».', `отказ: одна строка, как включить (${т})`);
    проверить((await push(стр)).запросов === 1, 'отказ: системный запрос был один — по нажатию переключателя');
    const п = await push(стр);
    // Только анонимная диагностика «разрешение · denied» (владелец 01.12.2026: понять, почему не включается).
    проверить(п.подписок === 0 && api.length === 1 && api[0].путь === '/api/push/diag'
      && JSON.stringify(api[0].тело) === JSON.stringify({ step: 'разрешение', error: 'denied', browser: 'chrome-android', perm: 'denied' })
      && п.регистраций.every(([а, о]) => а === '/push-sw.js' && о === '/'), 'при отказе — ни подписки, ни расписания; на сервер — только диагностика «разрешение · denied» (worker — свой, для работы без сети)');
    await снимок(стр, 'отказ-ru');
    await стр.reload();
    await ждать(стр, 'уведомления-переключатель');
    await стр.getByTestId('уведомления-переключатель').first().click();
    await ждать(стр, 'уведомления-отказ');
    проверить((await push(стр)).запросов === 0 && (await стр.getByTestId('уведомления-переключатель').first().getAttribute('aria-checked')) === 'false', 'браузер уже запретил — сразу строка, без повторного запроса; переключатель «Выключены»');
    await безПроблем(стр, проблемы, 'отказ');
    await контекст.close();
  }

  // ── 2б. Не включилось (владелец 01.12.2026: «Сколько я включаю, уведомление не приходит»): причина и «ещё раз» ──
  console.log('2б. aiustaz.pro: push-сервис телефона отказал — строка с причиной, «Попробовать ещё раз», диагностика без адреса');
  {
    const { контекст, стр, проблемы, api } = await открыть({ сайт: 'https://aiustaz.pro', путь: '#/notifications', сбой: 'AbortError' });
    await ждать(стр, 'экран-уведомления');
    await стр.getByTestId('уведомления-переключатель').first().click();
    await ждать(стр, 'уведомления-сбой', 15000);
    const строка = await текст(стр, 'уведомления-сбой');
    проверить(строка.includes('Телефон не подключил уведомления') && строка.includes('Chrome') && строка.includes('subscribe · AbortError'), `сбой: «${строка.replace(/\s+/g, ' ')}»`);
    проверить((await push(стр)).подписок === 2, 'AbortError push-сервиса — вторая попытка подписки сама');
    проверить(await есть(стр, 'уведомления-ещё-раз'), 'кнопка «Попробовать ещё раз»');
    проверить((await стр.getByTestId('уведомления-переключатель').first().getAttribute('aria-checked')) === 'false', 'переключатель остался выключен — не обманываем «Включены»');
    const д = api.filter((з) => з.путь === '/api/push/diag');
    проверить(д.length === 1 && JSON.stringify(д[0].тело) === JSON.stringify({ step: 'subscribe', error: 'AbortError', browser: 'chrome-android', perm: 'granted' }),
      `диагностика: POST /api/push/diag ${JSON.stringify(д[0]?.тело)} — без адреса подписки и текста ошибки`);
    проверить(подписки(api).length === 0, 'до сервера подписка не дошла — POST /api/push/subscribe не было');
    await снимок(стр, 'сбой-ru', true);
    await стр.getByTestId('уведомления-ещё-раз').first().click();
    await стр.waitForFunction(() => window.__push.подписок === 4, null, { timeout: 15000 });
    проверить(api.filter((з) => з.путь === '/api/push/diag').length === 2, '«Попробовать ещё раз» — снова включение (и снова диагностика)');
    await безПроблем(стр, проблемы, 'aiustaz.pro, сбой подписки');
    await контекст.close();
  }
  // Android-приложение со звуками (?snd=1 — twa/ci/twa-ci.mjs манифест): те же 4 варианта, но без строки «стандартный сигнал».
  {
    const { контекст, стр, проблемы, api } = await открыть({ сайт: 'https://aiustaz.pro', путь: '#/notifications', поиск: '?source=twa&snd=1' });
    await ждать(стр, 'экран-уведомления');
    const звуки = await стр.locator('[role="radio"][data-testid^="звук-"]').evaluateAll((э) => э.map((х) => х.getAttribute('data-testid')));
    проверить(JSON.stringify(звуки) === JSON.stringify(['звук-азан', 'звук-такбир', 'звук-обычный', 'звук-тихо']), `приложение со звуками: 4 варианта (${JSON.stringify(звуки)})`);
    проверить((await стр.getByTestId('звук-азан').first().getAttribute('aria-checked')) === 'true', 'приложение со звуками: по умолчанию «Полный азан»');
    проверить(!(await есть(стр, 'звук-стандартный')) && !(await есть(стр, 'звук-30с')), 'приложение со звуками: «Полный азан» без строки «стандартный сигнал» (Android играет полный азан)');
    // Правило 11: запись слушает устаз — где она звучит, плашка «черновик».
    проверить((await текст(стр, 'звук-черновик')).includes('Запись азана — черновик, слушает устаз'), 'плашка «Запись азана — черновик, слушает устаз»');
    await стр.getByTestId('уведомления-переключатель').first().click();
    await ждать(стр, 'уведомления-итог');
    проверить(подписки(api).length === 1 && подписки(api)[0].тело.sound === 'adhan', 'включили (по умолчанию «Полный азан») — в подписке sound: adhan');
    проверить((await стр.evaluate(() => localStorage.getItem('aiustaz:twa-sounds'))) === '1', 'метка приложения со звуками запомнена (дальше страница бывает без ?snd=1)');
    await снимок(стр, 'звук-азан-ru', true);
    await безПроблем(стр, проблемы, 'приложение со звуками');
    await контекст.close();
  }

  // ── 3. batr.kz ──
  console.log('3. batr.kz: уведомления — на aiustaz.pro');
  {
    const { контекст, стр, проблемы, api } = await открыть({ сайт: 'https://batr.kz', путь: '#/more' });
    await ждать(стр, 'экран-ещё');
    await ждать(стр, 'ещё-уведомления-batr');
    проверить((await текст(стр, 'ещё-уведомления-batr')).includes('на aiustaz.pro') && !(await есть(стр, 'ещё-уведомления')), 'batr.kz: в «Ещё» пояснение «… — на aiustaz.pro», строки нет');
    await стр.goto('https://batr.kz/index.html#/notifications');
    await ждать(стр, 'уведомления-batr');
    проверить((await стр.getByTestId('уведомления-открыть-сайт').first().getAttribute('href')) === 'https://aiustaz.pro/#/notifications', 'экран на batr.kz: ссылка на aiustaz.pro');
    проверить(!(await есть(стр, 'уведомления-переключатель')), 'batr.kz: переключателя нет');
    await стр.goto('https://batr.kz/index.html#/');
    await ждать(стр, 'карточка-намаза');
    await стр.waitForTimeout(400);
    проверить(!(await есть(стр, 'намаз-колокол')), 'batr.kz: колокольчика на главной нет');
    const п = await push(стр);
    проверить(п.регистраций.length === 0 && api.length === 0, 'batr.kz: worker не регистрируется, запросов к /api/push/ нет');
    await безПроблем(стр, проблемы, 'batr.kz');
    await контекст.close();
  }

  // ── 4. iPhone не с экрана «Домой» ──
  console.log('4. iPhone Safari не с экрана «Домой»');
  {
    const { контекст, стр, проблемы } = await открыть({ сайт: 'https://aiustaz.pro', профиль: { ...ТЕЛЕФОН, userAgent: UA.iphone }, путь: '#/notifications' });
    await ждать(стр, 'уведомления-ios');
    проверить(/только приложению на экране «Домой»/.test(await текст(стр, 'уведомления-ios')), 'iPhone: «присылает уведомления сайтов только приложению на экране „Домой“»');
    await снимок(стр, 'iphone-ru');
    await стр.getByTestId('уведомления-ios-установка').first().click();
    await ждать(стр, 'экран-установка');
    проверить((await стр.evaluate(() => location.hash)) === '#/install', 'кнопка → #/install (как добавить на экран «Домой»)');
    await безПроблем(стр, проблемы, 'iPhone');
    await контекст.close();
  }

  // ── 5. Казахский ──
  console.log('5. Казахский (черновик)');
  {
    const { контекст, стр, проблемы, api } = await открыть({ сайт: 'https://aiustaz.pro', язык: 'kk', путь: '#/notifications' });
    await ждать(стр, 'уведомления-переключатель');
    проверить((await стр.title()).includes('Намаз хабарландырулары'), 'kk: «Намаз хабарландырулары»');
    await стр.getByTestId('уведомления-переключатель').first().click();
    await ждать(стр, 'уведомления-итог');
    проверитьТело(подписки(api)[0].тело, { город: 'Астана', язык: 'kk' }, 'kk');
    await снимок(стр, 'включено-kk', true);
    await снимок(стр, 'включено-kk-экран');
    await безПроблем(стр, проблемы, 'kk');
    await контекст.close();
  }

  // ── 5б. Экран «Азан» сам в момент намаза (владелец 02.12.2026): приложение открыто, «Полный азан» ──
  console.log('5б. aiustaz.pro, приложение открыто, уведомления со звуком «Полный азан»: в момент намаза — экран «Азан» сам');
  for (const звук of ['азан', 'тихо']) {
    const настройки = { версия: 1, включено: true, намазы: { fajr: true, sunrise: false, dhuhr: true, asr: true, maghrib: true, isha: true }, заранее: 0, звук, звукВыбран: true, отправлено: null, до: null };
    const { контекст, стр, проблемы } = await открыть({ сайт: 'https://aiustaz.pro', путь: '#/' });
    await стр.evaluate((н) => localStorage.setItem('aiustaz:notify.v1', JSON.stringify(н)), настройки);
    // Часы страницы — за полчаса до зухра (Астана, UTC+5); дальше — по минуте, пока не наступит время.
    await контекст.clock.install({ time: new Date('2026-12-02T11:45:00+05:00') });
    await стр.reload();
    await ждать(стр, 'экран-главная');
    let хэш = '#/';
    for (let мин = 0; мин < 60 && хэш === '#/'; мин++) {
      await стр.clock.runFor(60_000);
      хэш = await стр.evaluate(() => location.hash);
    }
    if (звук === 'азан') {
      await ждать(стр, 'экран-азан');
      await стр.waitForFunction(() => !document.getElementById('aiustaz-azan')?.paused, null, { timeout: 10000 });
      проверить(хэш === '#/adhan?a=1&p=dhuhr', `«Полный азан»: в момент зухра — ${хэш}, запись играет`);
    } else проверить(хэш === '#/', '«Без звука»: экран «Азан» сам не открывается (только уведомление)');
    await безПроблем(стр, проблемы, 'экран «Азан» сам, звук «' + звук + '»');
    await контекст.close();
  }

  // ── 6. Настоящий service worker и push через DevTools ──
  console.log('6. Настоящий service worker: push → уведомление');
  let полный = null;
  try {
    полный = await chromium.launch({ channel: 'chromium' });
  } catch {
    console.log('  – пропущено: нет полного Chromium (channel chromium) — headless shell не показывает уведомления');
  }
  if (полный) {
    try {
      const контекст = await полный.newContext({ ...ТЕЛЕФОН, userAgent: UA.android });
      await контекст.grantPermissions(['notifications'], { origin: 'https://aiustaz.pro' });
      await контекст.route('https://aiustaz.pro/**', async (маршрут) => {
        const п = decodeURIComponent(new URL(маршрут.request().url()).pathname);
        const ф = п.startsWith('/') ? path.resolve(папка, '.' + п.slice(''.length)) : null;
        if (ф && ф.startsWith(path.resolve(папка) + path.sep) && fs.existsSync(ф) && fs.statSync(ф).isFile())
          return маршрут.fulfill({ status: 200, contentType: ТИПЫ[path.extname(ф)] ?? 'application/octet-stream', body: fs.readFileSync(ф) });
        return маршрут.fulfill({ status: 404, body: '' });
      });
      const стр = await контекст.newPage();
      const ошибки = [];
      стр.on('pageerror', (о) => ошибки.push(о.message));
      await стр.addInitScript(() => {
        window.__csp = [];
        document.addEventListener('securitypolicyviolation', (е) => window.__csp.push(е.blockedURI + ' ' + е.violatedDirective));
      });
      await стр.goto('https://aiustaz.pro/index.html#/');
      const рег = await стр.evaluate(async () => {
        const р = await navigator.serviceWorker.register('/push-sw.js', { scope: '/', updateViaCache: 'none' });
        await navigator.serviceWorker.ready;
        return { область: р.scope, активен: !!р.active };
      });
      проверить(рег.активен && рег.область === 'https://aiustaz.pro/', 'настоящий worker /push-sw.js активен в области / под CSP сборки (worker-src self)');
      const cdp = await контекст.newCDPSession(стр);
      let ид = null;
      cdp.on('ServiceWorker.workerRegistrationUpdated', (е) => {
        for (const р of е.registrations) if (р.scopeURL === 'https://aiustaz.pro/' && !р.isDeleted) ид = р.registrationId;
      });
      await cdp.send('ServiceWorker.enable');
      for (let i = 0; i < 50 && ид === null; i++) await стр.waitForTimeout(50);
      // Владелец 30.11.2026: «одно живое уведомление» — напоминание, затем намаз: в шторке остаётся одно, последнее.
      const напоминание = { v: 2, kind: 'soon', title: 'Через 10 мин — Аср 14:39', body: 'Алматы', tag: 'aiustaz-soon-asr-2026-11-20', live: 'aiustaz-namaz', renotify: true, url: '#/prayer', actions: [], silent: false, sound: 'phone', lang: 'ru', ts: Date.now() };
      const нагрузка = { v: 2, kind: 'prayer', title: 'Аср · 14:39', body: 'Далее: Магриб 16:16 · Алматы', tag: 'aiustaz-asr-2026-11-20', live: 'aiustaz-namaz', renotify: true, url: '#/prayer', actions: [{ action: 'prayer', title: 'Время намаза' }, { action: 'qibla', title: 'Кибла' }], silent: false, sound: 'phone', lang: 'ru', ts: Date.now() };
      const уведомления = () =>
        стр.evaluate(async () => {
          const р = await navigator.serviceWorker.getRegistration('/');
          return (await р.getNotifications()).map((н) => ({ title: н.title, body: н.body, icon: н.icon, badge: н.badge, tag: н.tag, actions: н.actions.map((а) => а.title), silent: н.silent, renotify: н.renotify }));
        });
      let показано = [];
      for (const [i, д] of [напоминание, нагрузка].entries()) {
        await cdp.send('ServiceWorker.deliverPushMessage', { origin: 'https://aiustaz.pro', registrationId: String(ид), data: JSON.stringify(д) });
        for (let j = 0; j < 40; j++) {
          await стр.waitForTimeout(100);
          показано = await уведомления();
          if (показано.length && показано.at(-1).title === д.title) break;
        }
        if (i === 0) проверить(показано.length === 1 && показано[0].tag === 'aiustaz-namaz' && показано[0].renotify === true, `напоминание — под живым тегом aiustaz-namaz (${JSON.stringify(показано.map((х) => х.tag))})`);
      }
      const н = показано[0];
      проверить(показано.length === 1 && н.title === 'Аср · 14:39' && н.body === нагрузка.body && н.tag === 'aiustaz-namaz' && н.renotify === true,
        `намаз заменил напоминание: одно уведомление «${н?.title}» — «${н?.body}», тег ${н?.tag}, со звуком (renotify) — всего ${показано.length}`);
      проверить(/\/pwa\/icon-192\.[0-9a-f]{32}\.png$/.test(н.icon) && /\/pwa\/icon-mono-512\.[0-9a-f]{32}\.png$/.test(н.badge), 'значок — эмблема-фонарь (icon-192), badge — монохромный (icon-mono-512)');
      проверить(JSON.stringify(н.actions) === JSON.stringify(['Время намаза', 'Кибла']) && н.silent === false, 'кнопки «Время намаза» и «Кибла», звук — системный');
      // Владелец 02.12.2026 (Мекка, «Проверить уведомление» — два одинаковых): «включены» со звуком «Часть азана», затем со
      // «Полным азаном» и тот же push повторно — на шторке одно живое (метку звука сборка из Google Play не снимает).
      const проверка = { v: 2, kind: 'test', title: 'Уведомления включены · AI Ustaz', body: 'Следующий намаз: Магриб · 17:38 · Мекка', tag: 'aiustaz-test', live: 'aiustaz-namaz', renotify: true, url: '#/notifications', actions: [], silent: false, lang: 'ru' };
      const t0 = Date.now();
      for (const д of [{ ...проверка, sound: 'takbir', ts: t0 }, { ...проверка, sound: 'adhan', ts: t0 + 30_000 }, { ...проверка, sound: 'adhan', ts: t0 + 30_000 }]) {
        await cdp.send('ServiceWorker.deliverPushMessage', { origin: 'https://aiustaz.pro', registrationId: String(ид), data: JSON.stringify(д) });
        await стр.waitForTimeout(600);
      }
      показано = await уведомления();
      проверить(показано.length === 1 && показано[0].tag === 'aiustaz-namaz:adhan' && показано[0].body === проверка.body,
        `два «Проверить уведомление» с разным звуком и повтор push — одно уведомление (${JSON.stringify(показано.map((х) => х.tag))})`);
      const csp = await стр.evaluate(() => window.__csp);
      проверить(csp.length === 0 && ошибки.length === 0, 'настоящий worker: без нарушений CSP и ошибок');
      await контекст.close();
    } finally {
      await полный.close();
    }
  }
  return проверок;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const браузер = await chromium.launch();
  try {
    const n = await уведомленияСквозной(браузер);
    console.log(`OK: уведомления — ${n} проверок`);
  } finally {
    await браузер.close();
  }
}
