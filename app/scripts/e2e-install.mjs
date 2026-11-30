#!/usr/bin/env node
/**
 * Сквозной тест установки AI Ustaz на экран «Домой» (Playwright, Chromium, подмена userAgent).
 *   0. index.html: <link rel="manifest">, apple-touch-icon 180, apple-mobile-web-app-*, два theme-color; манифест —
 *      валидный JSON (scope/start_url/id в /, standalone), значки отдаются сервером и нужных размеров (PNG);
 *   1. Android Chrome на https://aiustaz.pro (страницы отдаёт page.route из папки сборки — без сети): на главной над
 *      временем намаза — баннер «Установите AI Ustaz на телефон» (владелец 26.11.2026); Chrome прислал
 *      beforeinstallprompt (событие подставляет тест) → в баннере «Установить» → системное окно → баннер уходит и не
 *      возвращается; «Ещё» — первая строка «Установить приложение» → кнопка → «Готово»; без события — в баннере
 *      «⋮ → Установить приложение», «×» убирает баннер навсегда, в «Ещё» установка остаётся; «Google Play — скоро»
 *      без ссылки; iPhone Safari на aiustaz.pro — в баннере три шага со значками (kk);
 *   2. iPhone Safari: сверху «Приложение для iPhone» (владелец 30.11.2026) — «Скачать через TestFlight» = <a
 *      href=https://testflight.apple.com/join/SWDbPsHk target=_blank rel=noopener…>, шаг 1 — TestFlight в App Store,
 *      «Принять» → «Установить», «Бета-версия»; в «Ещё» — «Приложение для iPhone»; ниже «Поделиться» → «На экран
 *      „Домой“» → «Добавить» — три шага, у каждого SVG-значок, растров нет; в баннере (kk) — TestFlight над шагами;
 *   2а. внутри iPhone-приложения (userAgent AIUstazIOS) — TestFlight нет; на Android — тоже нет;
 *      про отдельную память приложения на iPhone; баннера на главной нет на 127.0.0.1 (только aiustaz.pro и batr.kz);
 *   3. Instagram (Android): «Откройте ссылку в браузере», «Скопировать ссылку» → в буфере https://aiustaz.pro/#/install;
 *   4. компьютер 1280×800: «Откройте на телефоне», адрес aiustaz.pro; на главной баннера нет;
 *   5. https://batr.kz (эмуляция): «Ставьте с aiustaz.pro», ссылка на https://aiustaz.pro/#/install; в DOM нет
 *      <link rel="manifest"> (Chrome не предлагает ставить с batr.kz);
 *   6. запуск как приложение (?source=pwa) — «Приложение уже установлено», в «Ещё» — «Уже установлено»;
 *   7. казахский (черновик): заголовок «Қолданбаны орнату», шаги на казахском;
 * и всё время: ни ошибок в консоли, ни запросов на другой адрес, ни нарушений CSP, ни горизонтальной прокрутки.
 * Снимки 412×800 (ru и kk, светлая): Android, iPhone, Instagram — SHOTS_INSTALL=папка (или SCREENSHOTS).
 *
 * Запуск (из app/, после сборки): node scripts/e2e-install.mjs  (сервер serve-test.mjs на app/dist или DIST=папка)
 * Из scripts/e2e.mjs: установкаСквозной(браузер, адрес) (E2E_INSTALL=0 — пропустить).
 * Решение владельца 19.11.2026: «TWA приложение для загрузки из сайта и объяснение в APPLE, чтобы добавить на рабочий стол».
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ЗАГЛУШКА_BATR, запуститьСервер } from './serve-test.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const КЛЮЧ = 'aiustaz:progress.v1';
const АДРЕС = 'https://aiustaz.pro/#/install';
const TESTFLIGHT = 'https://testflight.apple.com/join/SWDbPsHk';
const TESTFLIGHT_APP_STORE = 'https://apps.apple.com/app/testflight/id899247664';
const прогресс = (язык) => ({ версия: 1, язык, предупреждениеПоказано: true, пояснениеМикрофонаПоказано: false, согласиеПроверкиГолосом: false, уроки: {}, дниЗанятий: [] });
const ТИПЫ = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.json': 'application/json', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.css': 'text/css', '.png': 'image/png' };

const UA = {
  android: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  iphoneApp: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 AIUstazIOS/1',
  instagram:
    'Mozilla/5.0 (Linux; Android 14; SM-A546B Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.39 Mobile Safari/537.36 Instagram 356.0.0.41.101 Android (34/14; 450dpi; 1080x2340; samsung; SM-A546B; a54x; s5e8835; ru_RU; 659203856)',
};
const ТЕЛЕФОН = { viewport: { width: 412, height: 800 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };

/**
 * @param браузер Chromium из Playwright
 * @param база адрес тестового сервера (http://127.0.0.1:порт)
 * @returns число пройденных проверок; бросает Error при первой неудаче
 */
export async function установкаСквозной(браузер, база, { снимки = process.env.SHOTS_INSTALL ?? process.env.SCREENSHOTS ?? null, папка = process.env.DIST ?? path.join(корень, 'dist') } = {}) {
  let проверок = 0;
  if (снимки) fs.mkdirSync(снимки, { recursive: true });
  const проверить = (условие, что) => {
    проверок += 1;
    if (!условие) throw new Error('[установка] НЕ ВЫПОЛНЕНО: ' + что);
    console.log('  ✓ ' + что);
  };

  /** Контекст: профиль, язык, адрес сайта (база теста, https://aiustaz.pro или https://batr.kz — через page.route). */
  async function открыть({ профиль, язык = 'ru', сайт = база, путь = '#/', событие = false, разрешения = [] }) {
    const контекст = await браузер.newContext({ ...профиль, locale: 'ru-RU', colorScheme: 'light', permissions: разрешения });
    await контекст.addInitScript(
      ({ ключ, значение, событие }) => {
        window.__csp = [];
        document.addEventListener('securitypolicyviolation', (е) => window.__csp.push(е.blockedURI + ' ' + е.violatedDirective));
        try {
          if (!localStorage.getItem(ключ)) localStorage.setItem(ключ, JSON.stringify(значение));
        } catch {}
        window.__окно = 0;
        if (событие) {
          // Как Chrome: beforeinstallprompt вскоре после загрузки; prompt() — системное окно, ответ «accepted».
          window.addEventListener('load', () =>
            setTimeout(() => {
              const е = new Event('beforeinstallprompt', { cancelable: true });
              е.prompt = async () => {
                window.__окно += 1;
              };
              е.userChoice = Promise.resolve({ outcome: 'accepted', platform: 'web' });
              window.dispatchEvent(е);
              window.__отменено = е.defaultPrevented;
            }, 50),
          );
        }
      },
      { ключ: КЛЮЧ, значение: прогресс(язык), событие },
    );
    if (сайт !== база) {
      await контекст.route(сайт + '/**', async (маршрут) => {
        const п = decodeURIComponent(new URL(маршрут.request().url()).pathname);
        const ф = п.startsWith('/') ? path.resolve(папка, '.' + п.slice(''.length)) : null;
        if (ф && ф.startsWith(path.resolve(папка) + path.sep) && fs.existsSync(ф) && fs.statSync(ф).isFile())
          return маршрут.fulfill({ status: 200, contentType: ТИПЫ[path.extname(ф)] ?? 'application/octet-stream', body: fs.readFileSync(ф) });
        return маршрут.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: ЗАГЛУШКА_BATR });
      });
    }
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
    await стр.goto(сайт + '/index.html' + путь);
    return { контекст, стр, проблемы };
  }
  const ждать = (стр, id, мс = 15000) => стр.getByTestId(id).first().waitFor({ state: 'visible', timeout: мс });
  const есть = async (стр, id) => (await стр.getByTestId(id).count()) > 0;
  const текст = (стр, id) => стр.getByTestId(id).first().innerText();
  const снимок = async (стр, имя) => {
    if (!снимки) return;
    await стр.waitForTimeout(250);
    await стр.screenshot({ path: path.join(снимки, `установка-${имя}.png`) });
  };
  const безПроблем = async (стр, проблемы, где) => {
    const csp = await стр.evaluate(() => window.__csp ?? []);
    for (const н of csp) проблемы.push('нарушение CSP: ' + н);
    const лишнее = await стр.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (лишнее > 1) проблемы.push(`горизонтальная прокрутка: ${лишнее} px`);
    const растры = await стр.evaluate(() => [...document.querySelectorAll('img')].map((и) => и.src).filter((s) => !s.startsWith('data:image/svg')));
    if (растры.length) проблемы.push('растровые картинки на экране: ' + растры.join(', '));
    проверить(проблемы.length === 0, где + ': без ошибок, чужих запросов, CSP, растров и горизонтальной прокрутки' + (проблемы.length ? ':\n      ' + проблемы.join('\n      ') : ''));
  };
  /** href/target/rel ссылки по testID (сам элемент или ближайший <a>). */
  const ссылкаПо = (стр, id) => стр.getByTestId(id).first().evaluate((э) => {
    const а = э.closest('a') ?? э;
    return { тег: а.tagName, href: а.getAttribute('href'), target: а.getAttribute('target'), rel: а.getAttribute('rel') ?? '' };
  });
  const проверитьTestFlight = async (стр, префикс, где) => {
    const к = await ссылкаПо(стр, префикс + '-testflight');
    проверить(к.тег === 'A' && к.href === TESTFLIGHT && к.target === '_blank' && /\bnoopener\b/.test(к.rel), `${где}: «Скачать через TestFlight» — <a href="${к.href}" target="${к.target}" rel="${к.rel}">`);
    const а = await ссылкаПо(стр, префикс + '-testflight-appstore');
    проверить(а.тег === 'A' && а.href === TESTFLIGHT_APP_STORE && а.target === '_blank' && /\bnoopener\b/.test(а.rel), `${где}: шаг 1 — TestFlight в App Store (${а.href}, _blank)`);
    проверить(await есть(стр, префикс + '-testflight-шаг-2') && (await есть(стр, префикс + '-testflight-подпись')), `${где}: шаг 2 и подпись «бета»`);
  };
  const вЕщё = async (стр) => {
    await стр.getByTestId('меню-ещё').first().click();
    await ждать(стр, 'экран-ещё');
    // Содержимое экрана — после первого кадра (владелец 30.11.2026: «Сайт не должен зависать вообще»): ждём без заглушки.
    await стр.waitForFunction(() => !document.querySelector('[data-testid="экран-заглушка"], [aria-busy="true"]'), null, { timeout: 15000 });
  };

  // ── 0. index.html, манифест, значки ──
  console.log('0. index.html: manifest, apple-touch-icon; манифест и значки');
  {
    const html = await (await fetch(база + '/index.html')).text();
    const манифестАдрес = html.match(/<link rel="manifest" href="([^"]+)"/)?.[1];
    const apple = html.match(/<link rel="apple-touch-icon" sizes="180x180" href="([^"]+)"/)?.[1];
    проверить(!!манифестАдрес && /^\/pwa\/manifest\.[0-9a-f]{32}\.json$/.test(манифестАдрес), `index.html: <link rel="manifest" href="${манифестАдрес}">`);
    проверить(!!apple && /^\/pwa\/apple-touch-icon-180\.[0-9a-f]{32}\.png$/.test(apple), 'index.html: apple-touch-icon 180×180 из pwa/');
    for (const м of ['<meta name="apple-mobile-web-app-capable" content="yes"', '<meta name="apple-mobile-web-app-title" content="AI Ustaz"', '<meta name="apple-mobile-web-app-status-bar-style" content="default"', '<meta name="theme-color" media="(prefers-color-scheme: light)" content="#F5EFE2"', '<meta name="theme-color" media="(prefers-color-scheme: dark)" content="#121715"'])
      проверить(html.includes(м), 'index.html: ' + м.replace('<meta ', ''));
    const ман = await (await fetch(база + манифестАдрес)).json();
    проверить(ман.scope === '/' && ман.id === '/aiustaz/' && ман.start_url === '/?source=pwa' && ман.display === 'standalone' && ман.name === 'AI Ustaz', 'манифест: scope «/», id прежний /aiustaz/ (то же установленное PWA), start_url /?source=pwa, standalone, «AI Ustaz»');
    const размерPNG = async (адрес) => {
      const о = await fetch(база + адрес);
      const б = Buffer.from(await о.arrayBuffer());
      return { тип: о.headers.get('content-type'), png: б.subarray(1, 4).toString() === 'PNG', ш: б.readUInt32BE(16), в: б.readUInt32BE(20) };
    };
    for (const и of ман.icons) {
      const р = await размерPNG(и.src);
      проверить(р.png && р.тип === 'image/png' && `${р.ш}x${р.в}` === и.sizes, `значок ${и.purpose} ${и.sizes}: PNG ${р.ш}×${р.в}`);
    }
    проверить(['any', 'maskable', 'monochrome'].every((п) => ман.icons.some((и) => и.purpose === п)) && ман.icons.some((и) => и.sizes === '192x192'), 'манифест: значки 192 и 512, any + maskable + monochrome');
    const а = await размерPNG(apple);
    проверить(а.png && а.ш === 180 && а.в === 180, 'apple-touch-icon: PNG 180×180');
    const политика = await fetch(база + '/privacy.html');
    проверить(политика.status === 200 && (await политика.text()).includes('Политика конфиденциальности AI Ustaz'), 'политика конфиденциальности: /privacy.html (постоянный адрес для Google Play)');
  }

  // ── 1. Android Chrome на aiustaz.pro ──
  console.log('1. Android Chrome, https://aiustaz.pro: баннер над временем намаза, «Ещё», кнопка «Установить»');
  {
    const сайт = 'https://aiustaz.pro';
    const { контекст, стр, проблемы } = await открыть({ профиль: { ...ТЕЛЕФОН, userAgent: UA.android }, сайт, событие: true });
    await ждать(стр, 'экран-главная');
    await ждать(стр, 'главная-установка-установить');
    проверить((await текст(стр, 'главная-установка')).includes('Установите AI Ustaz на телефон'), 'главная (aiustaz.pro, Android): баннер «Установите AI Ustaz на телефон»');
    проверить(await есть(стр, 'главная-установка-сценарий-кнопка'), 'Android + beforeinstallprompt → в баннере кнопка «Установить»');
    const [yБаннера, yНамаза] = await стр.evaluate(() => ['главная-установка', 'карточка-намаза'].map((id) => document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect().top ?? -1));
    проверить(yБаннера >= 0 && yНамаза > yБаннера, `баннер выше времени намаза (${Math.round(yБаннера)} < ${Math.round(yНамаза)})`);
    await стр.waitForFunction(() => window.__отменено !== undefined);
    проверить(await стр.evaluate(() => window.__отменено === true), 'beforeinstallprompt перехвачен (preventDefault — без всплывающей полоски Chrome)');
    await стр.getByTestId('главная-установка-установить').first().click();
    await стр.waitForFunction(() => window.__окно === 1);
    await стр.waitForTimeout(300);
    проверить(!(await есть(стр, 'главная-установка')), 'нажали «Установить» и согласились → баннер ушёл');
    await стр.reload();
    await ждать(стр, 'экран-главная');
    await стр.waitForTimeout(400);
    проверить(!(await есть(стр, 'главная-установка')), 'после установки баннер не возвращается');
    await безПроблем(стр, проблемы, 'Android, баннер');
    await контекст.close();
  }
  {
    const сайт = 'https://aiustaz.pro';
    const { контекст, стр, проблемы } = await открыть({ профиль: { ...ТЕЛЕФОН, userAgent: UA.android }, сайт, событие: true });
    await ждать(стр, 'экран-главная');
    await вЕщё(стр);
    const первая = await стр.evaluate(() => {
      const экран = document.querySelector('[data-testid="экран-ещё"]');
      // С 28.11.2026 выше — только строка аккаунта («Войти и сохранить прогресс», владелец: «создай вход»).
      return [...экран.querySelectorAll('[data-testid^="ещё-"]')].map((э) => э.getAttribute('data-testid')).filter((id) => !/^ещё-(вход|аккаунт|админка)$/.test(id))[0];
    });
    проверить(первая === 'ещё-установка', `«Ещё»: первая строка после входа — «Установить приложение» (${первая})`);
    await стр.getByTestId('ещё-установка').first().click();
    await ждать(стр, 'экран-установка');
    проверить((await стр.evaluate(() => location.hash)) === '#/install', 'адрес экрана — #/install');
    await ждать(стр, 'установка-установить');
    проверить(await есть(стр, 'установка-сценарий-кнопка'), 'Android + beforeinstallprompt → кнопка «Установить»');
    проверить(await есть(стр, 'установка-play'), '«Google Play — скоро»');
    проверить((await стр.locator('[data-testid="установка-play"] a').count()) === 0, 'Google Play — без ссылки');
    await снимок(стр, 'android-ru');
    await стр.getByTestId('установка-установить').first().click();
    await ждать(стр, 'установка-итог');
    проверить((await стр.evaluate(() => window.__окно)) === 1, 'нажатие «Установить» → системное окно Chrome (prompt) один раз');
    проверить((await текст(стр, 'установка-итог')).includes('Готово'), 'ответ «Установить» → «Готово: значок появится на экране»');
    await безПроблем(стр, проблемы, 'Android, установка');
    await контекст.close();
  }
  {
    const сайт = 'https://aiustaz.pro';
    const { контекст, стр, проблемы } = await открыть({ профиль: { ...ТЕЛЕФОН, userAgent: UA.android }, сайт });
    await ждать(стр, 'главная-установка');
    проверить(await есть(стр, 'главная-установка-сценарий-android-меню'), 'Android без beforeinstallprompt → в баннере «⋮ → Установить приложение» и «Как установить»');
    проверить((await текст(стр, 'главная-установка')).includes('⋮'), 'баннер: шаг через меню ⋮');
    await стр.getByTestId('главная-установка-скрыть').first().click();
    проверить(!(await есть(стр, 'главная-установка')), 'баннер: «×» убирает его');
    await стр.reload();
    await ждать(стр, 'экран-главная');
    await стр.waitForTimeout(400);
    проверить(!(await есть(стр, 'главная-установка')), 'закрытый баннер не возвращается после перезагрузки');
    await вЕщё(стр);
    проверить(await есть(стр, 'ещё-установка'), 'после «×» установка остаётся в «Ещё»');
    await стр.goto(сайт + '/index.html#/install');
    await ждать(стр, 'установка-android');
    проверить(await есть(стр, 'установка-сценарий-android-меню'), 'Android без beforeinstallprompt → шаги меню');
    проверить((await текст(стр, 'установка-шаги')).includes('⋮') && (await текст(стр, 'установка-шаги')).includes('Установить приложение'), 'шаги: ⋮ → «Установить приложение»');
    проверить((await стр.locator('[data-testid="установка-шаги"] svg').count()) >= 3, 'у каждого шага — SVG-значок');
    проверить(!(await есть(стр, 'установка-iphone')) && !(await есть(стр, 'установка-testflight')) && (await стр.locator('a[href*="testflight"]').count()) === 0, 'Android: «Приложения для iPhone» (TestFlight) нет');
    await безПроблем(стр, проблемы, 'Android, без события');
    await контекст.close();
  }
  {
    const { контекст, стр, проблемы } = await открыть({ профиль: { ...ТЕЛЕФОН, userAgent: UA.iphone }, сайт: 'https://aiustaz.pro', язык: 'kk' });
    await ждать(стр, 'главная-установка-шаги');
    проверить(await есть(стр, 'главная-установка-сценарий-ios-safari'), 'iPhone Safari (aiustaz.pro) → баннер с тремя шагами');
    const шаги = await текст(стр, 'главная-установка-шаги');
    проверить(шаги.includes('«Бөлісу»') && шаги.includes('«Қосу»'), 'kk: «Бөлісу» → «„Үй“ экранына» → «Қосу»');
    for (let i = 1; i <= 3; i++) проверить((await стр.locator(`[data-testid="главная-установка-шаг-${i}"] svg`).count()) === 1, `баннер, шаг ${i}: SVG-значок`);
    await ждать(стр, 'главная-установка-testflight');
    await проверитьTestFlight(стр, 'главная-установка', 'баннер iPhone (kk)');
    проверить((await текст(стр, 'главная-установка-iphone')).includes('iPhone-ға арналған қолданба') && (await текст(стр, 'главная-установка-testflight')).includes('TestFlight арқылы жүктеу'), 'баннер kk: «iPhone-ға арналған қолданба», «TestFlight арқылы жүктеу»');
    const [yТФ, yШагов] = await стр.evaluate(() => ['главная-установка-testflight', 'главная-установка-шаги'].map((id) => document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect().top ?? -1));
    проверить(yТФ >= 0 && yШагов > yТФ, `баннер: TestFlight сверху, «На экран „Домой“» ниже (${Math.round(yТФ)} < ${Math.round(yШагов)})`);
    await снимок(стр, 'banner-iphone-kk');
    await безПроблем(стр, проблемы, 'iPhone, баннер');
    await контекст.close();
  }

  // ── 2. iPhone Safari ──
  console.log('2. iPhone Safari: «Поделиться» → «На экран „Домой“» → «Добавить»');
  for (const язык of ['ru', 'kk']) {
    const { контекст, стр, проблемы } = await открыть({ профиль: { ...ТЕЛЕФОН, userAgent: UA.iphone }, язык, путь: '#/install' });
    await ждать(стр, 'установка-ios');
    проверить(await есть(стр, 'установка-сценарий-ios-safari'), `iPhone Safari (${язык}) → пошаговое объяснение`);
    const шаги = await текст(стр, 'установка-шаги');
    if (язык === 'ru') проверить(шаги.includes('«Поделиться»') && шаги.includes('На экран „Домой“') && шаги.includes('«Добавить»'), 'три шага: «Поделиться» → «На экран „Домой“» → «Добавить»');
    else проверить(шаги.includes('«Бөлісу»') && шаги.includes('«Қосу»') && (await стр.title()).includes('Қолданбаны орнату'), 'kk (черновик): «Бөлісу» → «„Үй“ экранына» → «Қосу», заголовок «Қолданбаны орнату»');
    for (let i = 1; i <= 3; i++) проверить((await стр.locator(`[data-testid="установка-шаг-${i}"] svg`).count()) === 1, `шаг ${i}: нарисованный SVG-значок (${язык})`);
    проверить(await есть(стр, 'установка-ios-хранилище'), 'про отдельную память приложения на iPhone');
    проверить(!(await есть(стр, 'установка-play')), 'на iPhone строки Google Play нет');
    await ждать(стр, 'установка-testflight');
    await проверитьTestFlight(стр, 'установка', `iPhone Safari (${язык})`);
    проверить(await стр.getByTestId('установка-testflight').first().isVisible(), `iPhone Safari (${язык}): кнопка TestFlight видна`);
    const тфТекст = await текст(стр, 'установка-iphone');
    if (язык === 'ru')
      проверить(тфТекст.includes('Приложение для iPhone') && тфТекст.includes('Скачать через TestFlight') && тфТекст.includes('«Принять» → «Установить»') && тфТекст.includes('Бета-версия; скоро — в App Store'), '«Приложение для iPhone»: «Скачать через TestFlight», «Принять» → «Установить», «Бета-версия; скоро — в App Store»');
    else проверить(тфТекст.includes('iPhone-ға арналған қолданба') && тфТекст.includes('App Store'), 'kk (черновик): «iPhone-ға арналған қолданба»');
    const [yКарточки, yДомой] = await стр.evaluate(() => ['установка-iphone-карточка', 'установка-ios'].map((id) => document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect().top ?? -1));
    проверить(yКарточки >= 0 && yДомой > yКарточки, `iPhone: «Приложение для iPhone» сверху, «На экран „Домой“» вторым (${Math.round(yКарточки)} < ${Math.round(yДомой)})`);
    if (язык === 'ru') {
      await вЕщё(стр);
      проверить((await текст(стр, 'ещё-установка')).includes('Приложение для iPhone'), '«Ещё» на iPhone: «Установить приложение» — «Приложение для iPhone — бета через TestFlight»');
      await стр.goto(база + '/index.html#/install');
      await ждать(стр, 'установка-testflight');
    }
    await снимок(стр, 'iphone-' + язык);
    await безПроблем(стр, проблемы, 'iPhone Safari ' + язык);
    if (язык === 'ru') {
      await стр.goto(база + '/index.html#/');
      await ждать(стр, 'экран-главная');
      await стр.waitForTimeout(400);
      проверить(!(await есть(стр, 'главная-установка')), 'на 127.0.0.1 (не aiustaz.pro) баннера на главной нет');
    }
    await контекст.close();
  }

  // ── 2а. Внутри iPhone-приложения (AIUstazIOS) — TestFlight не показываем ──
  console.log('2а. iPhone-приложение (userAgent AIUstazIOS): без TestFlight');
  {
    const { контекст, стр, проблемы } = await открыть({ профиль: { ...ТЕЛЕФОН, userAgent: UA.iphoneApp }, путь: '#/install' });
    await ждать(стр, 'установка-установлено');
    проверить(!(await есть(стр, 'установка-iphone')) && !(await есть(стр, 'установка-testflight')) && (await стр.locator('a[href*="testflight"]').count()) === 0, 'iPhone-приложение: «Установить» — «уже установлено», ссылки TestFlight нет');
    await стр.goto(база + '/index.html#/');
    await ждать(стр, 'экран-главная');
    await стр.waitForTimeout(400);
    проверить(!(await есть(стр, 'главная-установка-testflight')), 'iPhone-приложение: на главной TestFlight нет');
    await безПроблем(стр, проблемы, 'iPhone-приложение');
    await контекст.close();
  }

  // ── Снимки Android kk ──
  if (снимки) {
    const { контекст, стр } = await открыть({ профиль: { ...ТЕЛЕФОН, userAgent: UA.android }, язык: 'kk', путь: '#/install', событие: true });
    await ждать(стр, 'установка-установить');
    await снимок(стр, 'android-kk');
    await контекст.close();
  }

  // ── 3. Instagram ──
  console.log('3. Instagram (Android): открыть в браузере, скопировать ссылку');
  for (const язык of ['ru', 'kk']) {
    const { контекст, стр, проблемы } = await открыть({ профиль: { ...ТЕЛЕФОН, userAgent: UA.instagram }, язык, путь: '#/install', разрешения: ['clipboard-read', 'clipboard-write'] });
    await ждать(стр, 'установка-встроенный');
    const т = await текст(стр, 'установка-встроенный');
    проверить(т.includes('Instagram') && (язык === 'ru' ? т.includes('Chrome') && т.includes('Safari') : т.includes('Chrome')), `Instagram (${язык}): «откройте в Chrome/Safari»`);
    проверить((await текст(стр, 'установка-адрес')) === АДРЕС, 'адрес для копирования — ' + АДРЕС);
    await снимок(стр, 'instagram-' + язык);
    if (язык === 'ru') {
      await стр.getByTestId('установка-скопировать').first().click();
      await ждать(стр, 'установка-скопировано');
      проверить((await текст(стр, 'установка-скопировано')).includes('скопирована'), '«Скопировать ссылку» → «Ссылка скопирована»');
      проверить((await стр.evaluate(() => navigator.clipboard.readText())) === АДРЕС, 'в буфере обмена — ' + АДРЕС);
    }
    await безПроблем(стр, проблемы, 'Instagram ' + язык);
    await контекст.close();
  }

  // ── 4. Компьютер ──
  console.log('4. Компьютер: «Откройте на телефоне»');
  {
    const { контекст, стр, проблемы } = await открыть({ профиль: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 }, сайт: 'https://aiustaz.pro', путь: '#/install' });
    await ждать(стр, 'установка-компьютер');
    проверить((await текст(стр, 'установка-компьютер')).includes('на телефоне') && (await текст(стр, 'установка-адрес')).includes('aiustaz.pro'), 'компьютер: «Откройте на телефоне» и адрес aiustaz.pro');
    await стр.goto('https://aiustaz.pro/index.html#/');
    await ждать(стр, 'экран-главная');
    await стр.waitForTimeout(400);
    проверить(!(await есть(стр, 'главная-установка')), 'на компьютере баннера на главной нет');
    await безПроблем(стр, проблемы, 'компьютер');
    await контекст.close();
  }

  // ── 5. batr.kz ──
  console.log('5. https://batr.kz (эмуляция): ставить с aiustaz.pro');
  {
    const { контекст, стр, проблемы } = await открыть({ профиль: { ...ТЕЛЕФОН, userAgent: UA.android }, сайт: 'https://batr.kz', путь: '#/install', событие: true });
    await ждать(стр, 'установка-batr');
    проверить((await текст(стр, 'установка-batr')).includes('aiustaz.pro') && (await текст(стр, 'установка-batr')).includes('проверка голосом'), 'batr.kz: «Ставьте с aiustaz.pro — там проверка голосом»');
    const ссылка = await стр.getByTestId('установка-открыть-сайт').first().evaluate((э) => (э.closest('a') ?? э).getAttribute('href'));
    проверить(ссылка === АДРЕС, 'ссылка «Открыть aiustaz.pro» → ' + АДРЕС);
    проверить(!(await есть(стр, 'установка-установить')), 'на batr.kz кнопки «Установить» нет');
    проверить((await стр.locator('link[rel="manifest"]').count()) === 0, 'на batr.kz <link rel="manifest"> убран из страницы (Chrome не предложит установку)');
    await безПроблем(стр, проблемы, 'batr.kz');
    await контекст.close();
  }

  // ── 6. Уже установлено ──
  console.log('6. Запуск как приложение (?source=pwa)');
  {
    const { контекст, стр, проблемы } = await открыть({ профиль: { ...ТЕЛЕФОН, userAgent: UA.android }, путь: '?source=pwa#/install' });
    await ждать(стр, 'установка-установлено');
    проверить((await текст(стр, 'установка-установлено')).includes('Приложение уже установлено'), '?source=pwa → «Приложение уже установлено»');
    await вЕщё(стр);
    проверить((await текст(стр, 'ещё-установка')).includes('Уже установлено'), '«Ещё»: «Уже установлено на этом телефоне»');
    await безПроблем(стр, проблемы, 'установлено');
    await контекст.close();
  }
  return проверок;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const сервер = await запуститьСервер({ порт: 0 });
  const браузер = await chromium.launch();
  try {
    const n = await установкаСквозной(браузер, сервер.адрес);
    console.log(`OK: установка — ${n} проверок`);
  } catch (е) {
    console.error(е?.stack ?? е);
    process.exitCode = 1;
  } finally {
    await браузер.close();
    await сервер.закрыть();
  }
}
