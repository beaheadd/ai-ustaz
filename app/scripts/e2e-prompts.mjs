#!/usr/bin/env node
/**
 * Сквозной тест мягких приглашений на главной (Playwright, Chromium; notify/PromptLayer.tsx, правила — notify/prompts.ts).
 *
 * Владелец 02.12.2026: «Уведомление ты должен предложить в начале захода в приложение… Мы должны предложить ему
 * автоматически. А потом, если не разрешил, ещё раз предложить. Тем, кто уже зашёл и не подписан на уведомления,
 * отправляй мягкий запрос»; мягко — «Установить приложение»; «iPhone Safari — зачем „Домой“? Им предлагай установить
 * приложение» (App Store); «Пока предлагай андроидам установку, пока не выйдет на Play Market»; «полный азан, часть азана и
 * простое уведомление».
 *   A. Android Chrome, https://aiustaz.pro (страницы — из папки сборки через route, /api/push/ подменён; Notification,
 *      PushManager и service worker подменены, состояние — в localStorage): первый заход → лист «Напоминать о времени
 *      намаза?» через 2–4,5 с после главной, role=dialog, aria-modal, фокус на заголовке, пример «<намаз> · чч:мм · Астана»,
 *      3 варианта звука (по умолчанию «Обычное уведомление»), до нажатия — ни системного запроса, ни запросов к серверу;
 *      Escape — «Не сейчас». Часы подменены (clock.setFixedTime), каждый визит — новая вкладка: 2-й визит через час —
 *      «Установить приложение» (Android без beforeinstallprompt — «⋮ → Установить приложение»), через 2 дня — ничего, через
 *      3 дня — снова уведомления, через 5 дней — установка (2-й и последний раз), через 10 дней — уведомления 3-й раз,
 *      через 30 дней — больше ничего (лимиты 3 и 2);
 *   B. «Включить» с «Часть азана» → один системный запрос → подписка (sound: takbir) → POST /api/push/test → «Уведомления
 *      включены»; под выбором — «На этом устройстве звучит стандартный сигнал»; настройки: включено, звук «такбир»;
 *      следующий визит через 4 дня (подписка есть) — листа нет; «включено» в настройках, а подписки нет — лист есть;
 *   C. разрешение 'denied' — листа нет, строка «Уведомления выключены в браузере — как включить» → шаги для Android
 *      Chrome; в тот же день следующий визит — строки нет, через 14 дней — снова; «×» — скрыть;
 *   D. iPhone Safari не с экрана «Домой» — лист с App Store (<a href=https://apps.apple.com/app/id6840612263 target=_blank>)
 *      и мелкой ссылкой «или добавить сайт на экран „Домой“» → #/install, без «Включить»;
 *   E. Android с beforeinstallprompt (уведомления уже предлагали 3 раза) — лист «Установить AI Ustaz?» → «Установить» →
 *      системное окно Chrome → лист уходит; Google Play нет (ПЛЕЙ_ОПУБЛИКОВАН = false);
 *   F. внутри приложений (TWA ?source=twa, iPhone-приложение AIUstazIOS) и на batr.kz — про установку ничего;
 *   G. 360 px, тёмная тема, Escape и Tab — без горизонтальной прокрутки, ошибок консоли, чужих запросов и нарушений CSP.
 * Снимки 390×844 (ru, kk; светлая и тёмная) — SHOTS_PROMPTS=папка (или SCREENSHOTS).
 * Запуск (из app/, после сборки): node scripts/e2e-prompts.mjs; из scripts/e2e.mjs — мягкиеПриглашенияСквозной(браузер)
 * (E2E_PROMPTS=0 — пропустить).
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ЗАГЛУШКА_BATR } from './serve-test.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ПРОГРЕСС = 'aiustaz:progress.v1';
const ПРИГЛАШЕНИЯ = 'aiustaz:prompts.v1';
const прогресс = (язык) => ({ версия: 1, язык, предупреждениеПоказано: true, пояснениеМикрофонаПоказано: false, согласиеПроверкиГолосом: false, уроки: {}, дниЗанятий: [] });
const ТИПЫ = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.json': 'application/json', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.css': 'text/css', '.png': 'image/png' };
const UA = {
  android: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  iphoneApp: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 AIUstazIOS/1',
};
const ТЕЛЕФОН = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };
const КЛЮЧ_VAPID = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 7)]).toString('base64url');
const ЧАС = 3_600_000;
const ДЕНЬ = 86_400_000;
const T0 = Date.parse('2026-12-02T10:00:00+05:00');
const APP_STORE = 'https://apps.apple.com/app/id6840612263';

/** Подмена Notification, PushManager и service worker; состояние — в localStorage (переживает новые вкладки = визиты). */
function подменаPush({ ответ, начальное }) {
  const ls = window.localStorage;
  const читать = (к, д) => {
    try {
      return JSON.parse(ls.getItem('__e2e_' + к)) ?? д;
    } catch {
      return д;
    }
  };
  const писать = (к, з) => ls.setItem('__e2e_' + к, JSON.stringify(з));
  if (начальное && ls.getItem('__e2e_разрешение') === null) писать('разрешение', начальное);
  window.__push = { запросов: 0, подписок: 0 };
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
  const сделать = (адрес, ключ) => ({
    endpoint: адрес,
    options: { applicationServerKey: new Uint8Array(ключ).buffer },
    toJSON: () => ({ endpoint: адрес, expirationTime: null, keys: { p256dh: 'BPq' + 'x'.repeat(84), auth: 'a'.repeat(22) } }),
    async unsubscribe() {
      писать('подписка', null);
      return true;
    },
  });
  const pushManager = {
    async getSubscription() {
      const п = читать('подписка', null);
      return п ? сделать(п.адрес, п.ключ) : null;
    },
    async subscribe(о) {
      window.__push.подписок += 1;
      const ключ = Array.from(new Uint8Array(о.applicationServerKey));
      const адрес = 'https://fcm.googleapis.com/fcm/send/e2e-' + Date.now();
      писать('подписка', { адрес, ключ });
      return сделать(адрес, ключ);
    },
  };
  const рег = () => (читать('рег', null) ? { scope: location.origin + '/', active: { scriptURL: location.origin + '/push-sw.js' }, pushManager, unregister: async () => true } : undefined);
  const sw = {
    getRegistrations: async () => [рег()].filter(Boolean),
    async register() {
      писать('рег', true);
      return рег();
    },
    getRegistration: async () => рег(),
    get ready() {
      return new Promise((готово) => {
        const т = setInterval(() => {
          if (рег()) {
            clearInterval(т);
            готово(рег());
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

export async function мягкиеПриглашенияСквозной(браузер, { снимки = process.env.SHOTS_PROMPTS ?? process.env.SCREENSHOTS ?? null, папка = process.env.DIST ?? path.join(корень, 'dist') } = {}) {
  let проверок = 0;
  if (снимки) fs.mkdirSync(снимки, { recursive: true });
  const проверить = (условие, что) => {
    проверок += 1;
    if (!условие) throw new Error('[приглашения] НЕ ВЫПОЛНЕНО: ' + что);
    console.log('  ✓ ' + что);
  };

  /** Контекст (одно «устройство»): язык, профиль, ответ на системный запрос, начальное разрешение, состояние приглашений. */
  async function устройство({ профиль = { ...ТЕЛЕФОН, userAgent: UA.android }, язык = 'ru', ответ = 'granted', разрешение = null, приглашения = null, тема = 'light', сайт = 'https://aiustaz.pro', событие = false, настройки = null }) {
    const контекст = await браузер.newContext({ ...профиль, locale: 'ru-RU', colorScheme: тема });
    await контекст.addInitScript(
      ({ ПРОГРЕСС, значение, ПРИГЛАШЕНИЯ, приглашения, настройки, событие }) => {
        window.__csp = [];
        document.addEventListener('securitypolicyviolation', (е) => window.__csp.push(е.blockedURI + ' ' + е.violatedDirective));
        try {
          if (!localStorage.getItem(ПРОГРЕСС)) localStorage.setItem(ПРОГРЕСС, JSON.stringify(значение));
          if (приглашения && !localStorage.getItem(ПРИГЛАШЕНИЯ)) localStorage.setItem(ПРИГЛАШЕНИЯ, JSON.stringify(приглашения));
          if (настройки && !localStorage.getItem('aiustaz:notify.v1')) localStorage.setItem('aiustaz:notify.v1', JSON.stringify(настройки));
        } catch {}
        window.__окно = 0;
        if (событие)
          window.addEventListener('load', () =>
            setTimeout(() => {
              const е = new Event('beforeinstallprompt', { cancelable: true });
              е.prompt = async () => {
                window.__окно += 1;
              };
              е.userChoice = Promise.resolve({ outcome: 'accepted', platform: 'web' });
              window.dispatchEvent(е);
            }, 50),
          );
      },
      { ПРОГРЕСС, значение: прогресс(язык), ПРИГЛАШЕНИЯ, приглашения, настройки, событие },
    );
    await контекст.addInitScript(подменаPush, { ответ, начальное: разрешение });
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
        api.push({ путь: п, тело });
        if (п === '/api/push/key') return маршрут.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ key: КЛЮЧ_VAPID }) });
        return маршрут.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ок: true }) });
      }
      const ф = п.startsWith('/') ? path.resolve(папка, '.' + п) : null;
      if (ф && ф.startsWith(path.resolve(папка) + path.sep) && fs.existsSync(ф) && fs.statSync(ф).isFile())
        return маршрут.fulfill({ status: 200, contentType: ТИПЫ[path.extname(ф)] ?? 'application/octet-stream', body: fs.readFileSync(ф) });
      return маршрут.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: ЗАГЛУШКА_BATR });
    });
    const проблемы = [];
    /** Визит — новая вкладка (новый sessionStorage) в момент время. */
    async function визит(время, { путь = '#/', поиск = '' } = {}) {
      const стр = await контекст.newPage();
      await стр.clock.setFixedTime(new Date(время));
      стр.on('request', (з) => {
        const u = з.url();
        if (!u.startsWith(сайт + '/') && !u.startsWith('data:') && !u.startsWith('blob:')) проблемы.push('запрос на другой адрес: ' + u);
      });
      стр.on('console', (с) => {
        if (с.type() === 'error') проблемы.push('ошибка в консоли: ' + с.text());
      });
      стр.on('pageerror', (о) => проблемы.push('исключение на странице: ' + о.message));
      await стр.goto(сайт + '/index.html' + поиск + путь);
      return стр;
    }
    return { контекст, визит, api, проблемы };
  }
  const ждать = (стр, id, мс = 15000) => стр.getByTestId(id).first().waitFor({ state: 'visible', timeout: мс });
  const есть = async (стр, id) => (await стр.getByTestId(id).count()) > 0;
  const текст = (стр, id) => стр.getByTestId(id).first().innerText();
  const вид = (стр) => стр.getByTestId('приглашение-лист').first().getAttribute('data-prompt');
  const состояние = (стр) => стр.evaluate((к) => JSON.parse(localStorage.getItem(к) || 'null'), ПРИГЛАШЕНИЯ);
  /** Главная показана, ждём дольше задержки: лист есть — его вид, нет — null. */
  async function чтоПоказано(стр, мс = 5000) {
    await ждать(стр, 'карточка-намаза', 20000);
    try {
      await стр.getByTestId('приглашение-лист').first().waitFor({ state: 'visible', timeout: мс });
      await стр.waitForTimeout(350); // выезд (260 мс)
      return await вид(стр);
    } catch {
      return null;
    }
  }
  const снимок = async (стр, имя) => {
    if (!снимки) return;
    await стр.waitForTimeout(400);
    await стр.screenshot({ path: path.join(снимки, `${имя}.png`) });
  };
  const безПроблем = async (стр, проблемы, где) => {
    const csp = await стр.evaluate(() => window.__csp ?? []);
    for (const н of csp) проблемы.push('нарушение CSP: ' + н);
    const лишнее = await стр.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (лишнее > 1) проблемы.push(`горизонтальная прокрутка: ${лишнее} px`);
    проверить(проблемы.length === 0, где + ': без ошибок, чужих запросов, CSP и горизонтальной прокрутки' + (проблемы.length ? ':\n      ' + проблемы.join('\n      ') : ''));
  };
  const неСейчас = async (стр) => {
    await стр.getByTestId('приглашение-не-сейчас').first().click();
    await стр.getByTestId('приглашение-лист').first().waitFor({ state: 'detached', timeout: 5000 });
  };

  // ── A. Первый заход и повторы по визитам и дням ──
  console.log('A. Android Chrome: первый заход → лист через 2–3 с; «Не сейчас» → 3 дня → 7 дней; установка — в другой визит; лимиты');
  {
    const у = await устройство({});
    const стр = await у.визит(T0);
    await ждать(стр, 'карточка-намаза', 20000);
    const начало = Date.now();
    await стр.getByTestId('приглашение-лист').first().waitFor({ state: 'visible', timeout: 8000 });
    const через = Date.now() - начало;
    проверить(через >= 1800 && через <= 4500, `первый заход: лист выехал через ${через} мс после главной (2–3 с)`);
    проверить((await вид(стр)) === 'уведомления', 'вид — «уведомления»');
    const лист = стр.getByTestId('приглашение-лист').first();
    проверить((await лист.getAttribute('role')) === 'dialog' && (await лист.getAttribute('aria-modal')) === 'true' && (await лист.getAttribute('aria-labelledby')) === 'приглашение-заголовок', 'role=dialog, aria-modal, подпись — заголовок');
    проверить((await текст(стр, 'приглашение-заголовок')) === 'Напоминать о времени намаза?', 'заголовок «Напоминать о времени намаза?»');
    await стр.waitForTimeout(200);
    проверить((await стр.evaluate(() => document.activeElement?.id)) === 'приглашение-заголовок', 'фокус — на заголовке листа');
    const пример = await текст(стр, 'приглашение-пример');
    проверить(/^(Фаджр|Зухр|Аср|Магриб|Иша) · \d{2}:\d{2} · Астана$/.test(пример.trim()), `пример по городу: «${пример.trim()}»`);
    const варианты = await стр.locator('[data-testid="приглашение-лист"] [role="radio"]').evaluateAll((э) => э.map((х) => [х.getAttribute('data-testid'), х.getAttribute('aria-checked')]));
    // Владелец 02.12.2026: «Проба 6 мединский оставляй по умолчанию на азан время намаза» — отмечен «Полный азан».
    проверить(JSON.stringify(варианты) === JSON.stringify([['звук-азан', 'true'], ['звук-такбир', 'false'], ['звук-обычный', 'false']]), `3 варианта звука, по умолчанию «Полный азан» (${JSON.stringify(варианты)})`);
    проверить(!(await есть(стр, 'звук-тихо')), '«Без звука» — только в настройках, не в листе');
    const ткст = await лист.innerText();
    проверить(!/обязательно/i.test(ткст) && ткст.includes('Не сейчас') && ткст.includes('Включить'), 'без «обязательно»; «Включить» и «Не сейчас»');
    проверить((await стр.evaluate(() => window.__push.запросов)) === 0 && у.api.length === 0, 'до нажатия — ни системного запроса, ни запросов к серверу');
    let с = await состояние(стр);
    проверить(с?.визит === 1 && с.уведомления.показов === 1 && с.листВизит === 1, 'показ записан: визит 1, уведомления 1 (localStorage aiustaz:prompts.v1)');
    await стр.keyboard.press('Escape');
    await стр.getByTestId('приглашение-лист').first().waitFor({ state: 'detached', timeout: 3000 });
    проверить(true, 'Escape — «Не сейчас»: лист закрыт');
    await стр.reload();
    проверить((await чтоПоказано(стр, 4500)) === null, 'перезагрузка — тот же визит: листа нет');
    await безПроблем(стр, у.проблемы, 'A, первый визит');
    await стр.close();

    const в2 = await у.визит(T0 + ЧАС);
    проверить((await чтоПоказано(в2)) === 'установка', '2-й визит (через час): «Установить приложение», не уведомления (их — через 3 дня)');
    проверить((await текст(в2, 'приглашение-заголовок')) === 'Установить AI Ustaz?' && (await есть(в2, 'приглашение-меню')) && (await текст(в2, 'приглашение-меню')).includes('⋮'), 'Android без beforeinstallprompt: «⋮ → Установить приложение»');
    проверить(!(await есть(в2, 'приглашение-play')) && (await в2.locator('a[href*="play.google.com"]').count()) === 0, 'Google Play ещё не опубликован — кнопки нет');
    await неСейчас(в2);
    await в2.close();

    const в3 = await у.визит(T0 + 2 * ДЕНЬ);
    проверить((await чтоПоказано(в3)) === null, 'через 2 дня — ничего (рано)');
    await в3.close();
    const в4 = await у.визит(T0 + 3 * ДЕНЬ + ЧАС);
    проверить((await чтоПоказано(в4)) === 'уведомления', 'через 3 дня — уведомления снова (2-й раз)');
    await неСейчас(в4);
    await в4.close();
    const в5 = await у.визит(T0 + 5 * ДЕНЬ);
    проверить((await чтоПоказано(в5)) === 'установка', 'через 5 дней — установка 2-й (последний) раз');
    await неСейчас(в5);
    await в5.close();
    const в6 = await у.визит(T0 + 9 * ДЕНЬ);
    проверить((await чтоПоказано(в6)) === null, 'через 9 дней — ничего: 3-й показ уведомлений — не раньше 7 дней после 2-го');
    await в6.close();
    const в7 = await у.визит(T0 + 10 * ДЕНЬ + 2 * ЧАС);
    проверить((await чтоПоказано(в7)) === 'уведомления', 'через 10 дней — уведомления 3-й раз');
    await неСейчас(в7);
    с = await состояние(в7);
    проверить(с.уведомления.показов === 3 && с.установка.показов === 2, 'счётчики: уведомления 3, установка 2');
    await в7.close();
    const в8 = await у.визит(T0 + 30 * ДЕНЬ);
    проверить((await чтоПоказано(в8)) === null, 'через 30 дней — больше ничего (лимит: уведомления 3, установка 2)');
    await безПроблем(в8, у.проблемы, 'A, визиты');
    await у.контекст.close();
  }

  // ── B. «Включить» с «Часть азана» ──
  console.log('B. «Включить»: системный запрос → подписка (sound: takbir) → «Уведомления включены»; подписан — больше не предлагаем');
  for (const язык of ['ru', 'kk']) {
    const у = await устройство({ язык });
    const стр = await у.визит(T0);
    проверить((await чтоПоказано(стр)) === 'уведомления', `${язык}: лист уведомлений`);
    await стр.getByTestId('звук-такбир').first().click();
    await ждать(стр, 'звук-стандартный');
    if (язык === 'ru') проверить((await текст(стр, 'звук-стандартный')).includes('На этом устройстве звучит стандартный сигнал'), '«Часть азана» в браузере — «На этом устройстве звучит стандартный сигнал»');
    await снимок(стр, `приглашение-уведомления-${язык}-390`);
    if (язык === 'kk') {
      проверить((await текст(стр, 'приглашение-заголовок')).includes('Намаз уақытын'), 'kk (черновик): «Намаз уақытын еске салайық па?»');
      await безПроблем(стр, у.проблемы, 'B, kk');
      await у.контекст.close();
      continue;
    }
    await стр.getByTestId('приглашение-включить').first().click();
    await ждать(стр, 'приглашение-итог');
    проверить((await текст(стр, 'приглашение-итог')).includes('Уведомления включены'), '«Уведомления включены. Проверочное придёт через несколько секунд.»');
    проверить((await стр.evaluate(() => window.__push.запросов)) === 1, 'системный запрос — ровно один, по нажатию');
    const подп = у.api.filter((з) => з.путь === '/api/push/subscribe');
    проверить(подп.length === 1 && подп[0].тело.sound === 'takbir' && подп[0].тело.city === 'Астана', 'подписка тем же кодом: POST /api/push/subscribe, sound: takbir («Часть азана»)');
    проверить(у.api.some((з) => з.путь === '/api/push/test'), 'сразу POST /api/push/test — «Уведомления включены» со следующим намазом');
    const н = await стр.evaluate(() => JSON.parse(localStorage.getItem('aiustaz:notify.v1')));
    проверить(н.включено === true && н.звук === 'такбир' && н.звукВыбран === true, 'настройки: включено, звук «такбир» («Часть азана») — выбор человека (звукВыбран)');
    await стр.getByTestId('приглашение-готово').first().click();
    await безПроблем(стр, у.проблемы, 'B, включение');
    await стр.close();
    const в2 = await у.визит(T0 + 4 * ДЕНЬ);
    проверить((await чтоПоказано(в2)) !== 'уведомления', 'подписан (PushManager.getSubscription) — через 4 дня лист уведомлений не показываем');
    await у.контекст.close();
  }
  {
    // В настройках «включено», а реальной подписки нет (разрешение не дано) — флагу не верим, приглашаем.
    const у = await устройство({ настройки: { версия: 1, включено: true, намазы: { fajr: true, sunrise: false, dhuhr: true, asr: true, maghrib: true, isha: true }, заранее: 0, звук: 'обычный', отправлено: null, до: null } });
    const стр = await у.визит(T0);
    проверить((await чтоПоказано(стр)) === 'уведомления', '«включено» в настройках без подписки — лист показываем (проверяем подписку, не флаг)');
    // Настройки до 02.12.2026: «обычный» без отметки звукВыбран — прежнее значение по умолчанию, не выбор → «Полный азан».
    проверить((await стр.getByTestId('звук-азан').first().getAttribute('aria-checked')) === 'true', 'старое «обычный» без отметки — отмечен «Полный азан» (новое по умолчанию)');
    await у.контекст.close();
  }
  {
    // Выбор человека не меняем: «Обычное уведомление», выбранное в новой версии (звукВыбран: true), остаётся.
    const у = await устройство({ настройки: { версия: 1, включено: false, намазы: { fajr: true, sunrise: false, dhuhr: true, asr: true, maghrib: true, isha: true }, заранее: 0, звук: 'обычный', звукВыбран: true, отправлено: null, до: null } });
    const стр = await у.визит(T0);
    проверить((await чтоПоказано(стр)) === 'уведомления', 'выбрано «Обычное»: лист уведомлений');
    проверить((await стр.getByTestId('звук-обычный').first().getAttribute('aria-checked')) === 'true', 'выбранное человеком «Обычное уведомление» — отмечено, не азан');
    await стр.getByTestId('приглашение-включить').first().click();
    await ждать(стр, 'приглашение-итог');
    const подп = у.api.filter((з) => з.путь === '/api/push/subscribe');
    проверить(подп.length === 1 && !('sound' in подп[0].тело), 'выбор «Обычное» сохранён: подписка без поля sound (phone)');
    await у.контекст.close();
  }
  {
    // Не трогали выбор в листе — «Включить» с «Полным азаном» по умолчанию; в настройках это не выбор человека.
    const у = await устройство({});
    const стр = await у.визит(T0);
    проверить((await чтоПоказано(стр)) === 'уведомления', 'по умолчанию: лист уведомлений');
    await стр.getByTestId('приглашение-включить').first().click();
    await ждать(стр, 'приглашение-итог');
    const подп = у.api.filter((з) => з.путь === '/api/push/subscribe');
    проверить(подп.length === 1 && подп[0].тело.sound === 'adhan', 'не трогали — подписка с sound: adhan («Полный азан»)');
    const н = await стр.evaluate(() => JSON.parse(localStorage.getItem('aiustaz:notify.v1')));
    проверить(н.звук === 'азан' && н.звукВыбран === false, 'настройки: звук «азан» по умолчанию, звукВыбран: false');
    await у.контекст.close();
  }

  // ── C. Запрещено в браузере ──
  console.log('C. denied: листа нет, строка «как включить» раз в 14 дней');
  for (const язык of ['ru', 'kk']) {
    // Установку уже предлагали дважды — чтобы её лист не закрывал строку (лист и строка вместе не показываются).
    const у = await устройство({ язык, разрешение: 'denied', ответ: 'denied', приглашения: { версия: 1, визит: 0, первый: T0 - ДЕНЬ, уведомления: { показов: 0, последний: null }, установка: { показов: 2, последний: T0 - ДЕНЬ }, листВизит: null, строка: null } });
    const стр = await у.визит(T0);
    проверить((await чтоПоказано(стр)) === null, `${язык}: denied — листа уведомлений нет`);
    await ждать(стр, 'приглашение-строка', 5000);
    if (язык === 'ru') проверить((await текст(стр, 'приглашение-строка-как')).includes('Уведомления выключены в браузере — как включить'), 'строка «Уведомления выключены в браузере — как включить»');
    await стр.getByTestId('приглашение-строка-как').first().click();
    await ждать(стр, 'приглашение-строка-шаги');
    if (язык === 'ru') проверить((await текст(стр, 'приглашение-строка-шаги')).includes('«Разрешения»') && (await стр.getByTestId('приглашение-строка-как').first().getAttribute('aria-expanded')) === 'true', 'шаги для Android Chrome; aria-expanded');
    await снимок(стр, `приглашение-строка-${язык}-390`);
    if (язык === 'ru') {
      await стр.getByTestId('приглашение-строка-скрыть').first().click();
      проверить(!(await есть(стр, 'приглашение-строка')), '«×» — строка скрыта');
      await стр.close();
      const в2 = await у.визит(T0 + 2 * ЧАС);
      await ждать(в2, 'карточка-намаза', 20000);
      await в2.waitForTimeout(4000);
      проверить(!(await есть(в2, 'приглашение-строка')), 'в тот же день — строки нет');
      await в2.close();
      const в3 = await у.визит(T0 + 14 * ДЕНЬ + ЧАС);
      await ждать(в3, 'приглашение-строка', 20000);
      проверить(true, 'через 14 дней — строка снова');
      await безПроблем(в3, у.проблемы, 'C, denied');
    }
    await у.контекст.close();
  }

  // ── D. iPhone Safari не с экрана «Домой» — App Store ──
  console.log('D. iPhone Safari: лист с App Store вместо «Включить»');
  for (const язык of ['ru', 'kk']) {
    const у = await устройство({ язык, профиль: { ...ТЕЛЕФОН, userAgent: UA.iphone } });
    const стр = await у.визит(T0);
    проверить((await чтоПоказано(стр)) === 'уведомления-ios', `${язык}: iPhone Safari — лист «уведомления-ios»`);
    проверить(!(await есть(стр, 'приглашение-включить')), 'без «Включить» (Safari не даёт уведомления сайту не с экрана «Домой»)');
    const а = await стр.getByTestId('приглашение-appstore').first().evaluate((э) => {
      const а = э.closest('a') ?? э;
      return { тег: а.tagName, href: а.getAttribute('href'), target: а.getAttribute('target'), rel: а.getAttribute('rel') ?? '' };
    });
    проверить(а.тег === 'A' && а.href === APP_STORE && а.target === '_blank' && /noopener/.test(а.rel), `«Скачать в App Store» — <a href="${а.href}" target=_blank>`);
    if (язык === 'ru') проверить((await стр.getByTestId('приглашение-лист').first().innerText()).includes('Напоминания о намазе работают в приложении AI Ustaz для iPhone'), 'текст «Напоминания о намазе работают в приложении AI Ustaz для iPhone»');
    await снимок(стр, `приглашение-iphone-${язык}-390`);
    if (язык === 'ru') {
      await стр.getByTestId('приглашение-iphone-сайт').first().click();
      await ждать(стр, 'экран-установка');
      проверить((await стр.evaluate(() => location.hash)) === '#/install' && !(await есть(стр, 'приглашение-лист')), 'мелкая ссылка «или добавить сайт на экран „Домой“» → #/install, лист закрыт');
      await безПроблем(стр, у.проблемы, 'D, iPhone');
    }
    await у.контекст.close();
  }

  // ── E. Установка: beforeinstallprompt ──
  console.log('E. Android с beforeinstallprompt: «Установить» → системное окно Chrome');
  const ужеПредлагали = { версия: 1, визит: 1, первый: T0 - 2 * ДЕНЬ, уведомления: { показов: 3, последний: T0 - 2 * ДЕНЬ }, установка: { показов: 0, последний: null }, листВизит: 1, строка: null };
  for (const [язык, тема] of [['ru', 'light'], ['kk', 'light'], ['ru', 'dark']]) {
    const у = await устройство({ язык, тема, событие: true, приглашения: ужеПредлагали });
    const стр = await у.визит(T0);
    проверить((await чтоПоказано(стр)) === 'установка', `${язык}, ${тема}: лист «Установить AI Ustaz?»`);
    await ждать(стр, 'приглашение-установить');
    проверить(!(await есть(стр, 'приглашение-меню')) && !(await есть(стр, 'приглашение-play')), 'есть beforeinstallprompt — кнопка «Установить», без шагов меню и Google Play');
    await снимок(стр, `приглашение-установка-${язык}-${тема}-390`);
    if (язык === 'ru' && тема === 'light') {
      await стр.getByTestId('приглашение-установить').first().click();
      await стр.getByTestId('приглашение-лист').first().waitFor({ state: 'detached', timeout: 5000 });
      проверить((await стр.evaluate(() => window.__окно)) === 1, '«Установить» → системное окно Chrome (prompt), лист ушёл');
      await безПроблем(стр, у.проблемы, 'E, установка');
    }
    await у.контекст.close();
  }

  // ── F. Внутри приложений и на batr.kz — про установку ничего ──
  console.log('F. TWA, iPhone-приложение, batr.kz: без приглашений установки');
  for (const [где, опции, поиск] of [
    ['TWA (?source=twa)', { событие: true }, '?source=twa'],
    ['iPhone-приложение (AIUstazIOS)', { профиль: { ...ТЕЛЕФОН, userAgent: UA.iphoneApp } }, ''],
    ['batr.kz', { сайт: 'https://batr.kz' }, ''],
  ]) {
    const у = await устройство({ ...опции, приглашения: ужеПредлагали });
    const стр = await у.визит(T0, { поиск });
    проверить((await чтоПоказано(стр)) === null, `${где}: «Установить приложение» не предлагаем`);
    await у.контекст.close();
  }

  // ── G. 360 px, тёмная тема, клавиатура ──
  console.log('G. 360 px, тёмная тема: лист помещается, Tab по вариантам звука, Escape');
  {
    const у = await устройство({ тема: 'dark', профиль: { ...ТЕЛЕФОН, viewport: { width: 360, height: 740 }, userAgent: UA.android } });
    const стр = await у.визит(T0);
    проверить((await чтоПоказано(стр)) === 'уведомления', '360 px, тёмная: лист уведомлений');
    const р = await стр.getByTestId('приглашение-лист').first().boundingBox();
    const к = await стр.getByTestId('приглашение-включить').first().boundingBox();
    проверить(р && р.x >= 0 && р.x + р.width <= 360.5 && к && к.y + к.height <= 740, `лист в экране, «Включить» видна без прокрутки (низ ${Math.round((к?.y ?? 0) + (к?.height ?? 0))} ≤ 740)`);
    await стр.getByTestId('звук-обычный').first().focus();
    await стр.keyboard.press('ArrowUp');
    await стр.waitForTimeout(100);
    проверить((await стр.getByTestId('звук-такбир').first().getAttribute('aria-checked')) === 'true' && (await стр.evaluate(() => document.activeElement?.getAttribute('data-testid'))) === 'звук-такбир', 'стрелка ↑ — соседний вариант выбран и в фокусе');
    await снимок(стр, 'приглашение-уведомления-ru-dark-360');
    await стр.keyboard.press('Escape');
    await стр.getByTestId('приглашение-лист').first().waitFor({ state: 'detached', timeout: 3000 });
    await безПроблем(стр, у.проблемы, 'G, 360 тёмная');
    await у.контекст.close();
  }
  return проверок;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const браузер = await chromium.launch();
  try {
    const n = await мягкиеПриглашенияСквозной(браузер);
    console.log(`OK: приглашения — ${n} проверок`);
  } finally {
    await браузер.close();
  }
}
