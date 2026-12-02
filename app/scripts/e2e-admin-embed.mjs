#!/usr/bin/env node
/**
 * Сквозной тест «Админ-панели» внутри приложения (Playwright, сборка приложения app/dist + собранная админка
 * server/admin_static; сайт https://aiustaz.pro подменён page.route, API — подделка по контракту server/account.py и
 * admin.py). Владелец 30.11.2026: «Вот эту админку сделай в этом же сайте, а не отдельно, чтобы окошко открывалось… Пусть
 * нижнее меню ещё остаётся, просто админ-панель должна открыться как новые страницы здесь. Чтобы обратно можно
 * переключиться там без проблем.»
 *   1. Админ (/api/account/me — роль owner): «Ещё» → «Админ-панель» → #/admin: шапка «Назад · Админ-панель», нижнее меню
 *      видно, фрейм /admin/?embed=1&theme=light#/ между шапкой и меню, страница сама не прокручивается; сеанса админки нет
 *      (GET /api/admin/me 401) — один мост POST /api/account/admin; в фрейме нет своей шапки, «Выйти» — последней таблеткой.
 *      Админка сообщает раздел — адрес #/admin?p=stats; «Ошибки» → #/admin?p=feedback, «Коран» → сура → #/admin?n=1&p=quran —
 *      без новых записей истории (history.length тот же); один «Назад» → «Ещё». Снова — сеанс уже есть: моста нет.
 *      «Главная» в нижнем меню — сразу на главную. Глубокая ссылка #/admin?p=feedback — фрейм #/feedback, «Назад» → «Ещё».
 *   2. Сообщения: чужой источник (сама страница), неверный раздел, лишние поля — адрес не меняют (лишние поля не попадают).
 *   3. Тёмная тема приложения — theme=dark, в админке data-theme="dark" и тёмный фон.
 *   3б. Телефон 360 и 412 px: на каждом разделе (все таблетки) ни страница приложения, ни документ фрейма не шире экрана —
 *      scrollWidth ≤ clientWidth (владелец 02.12.2026, скриншот #/admin на Android 412 px: статистика шире экрана и сдвинута
 *      влево; причина — длинная UTM-ссылка в «Кампаниях» раздувала сетку). Полная статистика — только с MUGALIM_TEST_PG.
 *   3в. Группы (владелец 02.12.2026: «Оставь основные 4-5 блока и внутри них расположи все вот эти блоки, Коран, хадисы в
 *      один блок»): сверху 4 группы — Статистика · Содержимое · Люди · Настройки, по умолчанию «Статистика» без второго
 *      ряда; все 13 разделов — группа → вкладка (на 360 и 412 px, ряд групп без прокрутки); «Выйти» — последней вкладкой
 *      «Настроек»; ссылки #/admin?p=hadith, #/admin?n=2&p=quran — своя группа и вкладка; повторный вход в «Админ-панель» —
 *      последняя группа устройства. Снимки групп 412 px — SHOTS_ADMIN_GROUPS=папка (admin-embed-группа-*.png).
 *   4. Не админ (роль null): строки «Админ-панель» нет; #/admin — «Нет доступа», фрейма и запросов к /api/admin/ нет. Без
 *      входа — тоже «Нет доступа».
 * С MUGALIM_TEST_PG (временный PostgreSQL) /api/admin/* после моста отвечает настоящий admin/test_server.py (выдуманные
 * данные: статистика, «Ошибки») — для снимков; без него — подделка (me, число новых), остальное 404 (страница админки
 * пишет ошибку — проверки адреса и истории от этого не зависят).
 * SHOTS_ADMIN_EMBED=папка — снимки 390×844: admin-embed-stats.png, admin-embed-feedback.png, admin-embed-dark.png,
 * admin-embed-no-access.png, admin-embed-more.png.
 * Запуск (из app/, после сборки): node scripts/e2e-admin-embed.mjs; из e2e.mjs — админкаВПриложении(браузер) (E2E_ADMIN_EMBED=0).
 */
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const САЙТ = 'https://aiustaz.pro';
const ТИПЫ = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.json': 'application/json', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp' };
const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';
const ПРОГРЕСС = { версия: 1, язык: 'ru', предупреждениеПоказано: true, пояснениеМикрофонаПоказано: false, согласиеПроверкиГолосом: false, уроки: {}, дниЗанятий: [], онбордингПройден: true };
const ПОЧТА = 'owner@example.org';

/** Настоящий API админки на временной базе (admin/test_server.py) и cookie его сеанса — только с MUGALIM_TEST_PG. */
async function настоящийСервер() {
  if (!process.env.MUGALIM_TEST_PG) return null;
  const порт = 8000 + Math.floor(Math.random() * 900);
  const адрес = `http://127.0.0.1:${порт}`;
  const процесс = spawn('python3', [path.join(корень, '..', 'admin', 'test_server.py'), String(порт)], { stdio: ['ignore', 'inherit', 'inherit'], env: process.env });
  for (let i = 0; i < 240; i++) { // до 2 мин: заполнение временной базы на медленной машине — около минуты
    try {
      if ((await fetch(адрес + '/api/content/config')).ok) break;
    } catch {}
    await new Promise((р) => setTimeout(р, 500));
  }
  const заголовки = { 'Content-Type': 'application/json', 'X-Aiustaz-Admin': '1' };
  await fetch(адрес + '/api/admin/login/code', { method: 'POST', headers: заголовки, body: JSON.stringify({ email: ПОЧТА }) });
  const код = (await (await fetch(адрес + '/__test/code')).json()).code;
  const о = await fetch(адрес + '/api/admin/login/verify', { method: 'POST', headers: заголовки, body: JSON.stringify({ email: ПОЧТА, code: код }) });
  const кука = (о.headers.get('set-cookie') ?? '').split(';')[0];
  if (!о.ok || !кука.startsWith('aiustaz_admin=')) throw new Error('тестовый сервер админки: вход не удался');
  return { адрес, кука, стоп: () => процесс.kill('SIGINT') };
}

export async function админкаВПриложении(браузер, { папка = process.env.DIST ?? path.join(корень, 'dist'), снимки = process.env.SHOTS_ADMIN_EMBED ?? null } = {}) {
  let проверок = 0;
  const проверить = (условие, что) => {
    проверок += 1;
    if (!условие) throw new Error('[админка в приложении] НЕ ВЫПОЛНЕНО: ' + что);
    console.log('  ✓ ' + что);
  };
  if (снимки) fs.mkdirSync(снимки, { recursive: true });
  // Админка — из server/admin_static (вне git): нет сборки — собрать.
  const админка = path.join(корень, '..', 'server', 'admin_static');
  if (!fs.existsSync(path.join(админка, 'index.html'))) execFileSync('node', [path.join(корень, '..', 'admin', 'build.mjs')], { stdio: 'inherit' });
  const сервер = await настоящийСервер();

  /** Контекст и страница: подмена сайта, вход в аккаунт (роль — что отдаёт /api/account/me). */
  async function открыть({ путь = '#/more', роль = 'owner', вход = true, тема = 'light', ширина = 390 } = {}) {
    const состояние = { сеансАдминки: false, журнал: [] };
    const контекст = await браузер.newContext({ viewport: { width: ширина, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ru-RU', timezoneId: 'Asia/Almaty', userAgent: UA, colorScheme: тема });
    await контекст.addInitScript(({ прогресс, вход, роль, почта }) => {
      try {
        if (!localStorage.getItem('aiustaz:progress.v1')) {
          localStorage.setItem('aiustaz:progress.v1', JSON.stringify(прогресс));
          localStorage.setItem('aiustaz:stats-off.v1', '1');
          localStorage.setItem('aiustaz:quran-reciter-asked.v1', '1');
          localStorage.setItem('aiustaz:install-banner-off.v1', '1');
          if (вход) localStorage.setItem('aiustaz:account.v1', JSON.stringify({ email: почта, роль, закят: false, синхронизировано: Date.now() }));
        }
      } catch {}
    }, { прогресс: ПРОГРЕСС, вход, роль, почта: ПОЧТА });
    if (вход) await контекст.addCookies([{ name: 'aiustaz_account', value: 'e2e', domain: 'aiustaz.pro', path: '/api/account', secure: true, httpOnly: true, sameSite: 'Lax' }]);
    const json = (маршрут, данные, статус = 200) => маршрут.fulfill({ status: статус, contentType: 'application/json', headers: { 'Cache-Control': 'no-store' }, body: JSON.stringify(данные) });
    await контекст.route(САЙТ + '/**', async (маршрут) => {
      const з = маршрут.request();
      const u = new URL(з.url());
      const п = decodeURIComponent(u.pathname);
      if (п.startsWith('/api/')) {
        const куки = (await з.allHeaders()).cookie ?? '';
        состояние.журнал.push({ метод: з.method(), путь: п });
        if (п === '/api/account/me') return вход && /aiustaz_account=e2e/.test(куки) ? json(маршрут, { email: ПОЧТА, создан: 1, способы: ['email'], роль, закят: false }) : json(маршрут, { ошибка: 'login' }, 401);
        if (п === '/api/account/sync') return з.method() === 'GET' ? json(маршрут, { docs: {}, закят: false }) : json(маршрут, { docs: {}, conflicts: {} });
        if (п === '/api/account/admin' && з.method() === 'POST') {
          if (!роль || (await з.allHeaders())['x-aiustaz-account'] !== '1') return json(маршрут, { ошибка: 'role' }, 403);
          состояние.сеансАдминки = true;
          return json(маршрут, { ок: true, адрес: '/admin/' });
        }
        if (п.startsWith('/api/admin/')) {
          if (!состояние.сеансАдминки) return json(маршрут, { ошибка: 'login' }, 401);
          if (сервер) {
            const о = await fetch(сервер.адрес + п + u.search, { method: з.method(), headers: { cookie: сервер.кука, 'content-type': 'application/json', 'x-aiustaz-admin': '1' }, body: з.method() === 'GET' ? undefined : з.postData() ?? undefined });
            return маршрут.fulfill({ status: о.status, contentType: о.headers.get('content-type') ?? 'application/json', body: Buffer.from(await о.arrayBuffer()) });
          }
          if (п === '/api/admin/me') return json(маршрут, { email: ПОЧТА, имя: 'Эльдар', роль: 'owner' });
          if (п === '/api/admin/feedback/count') return json(маршрут, { новых: 3, всего: 5 });
          return json(маршрут, { ошибка: 'нет в подделке' }, 404);
        }
        return json(маршрут, {}, 404);
      }
      const ф = п.startsWith('/admin/') ? path.resolve(админка, '.' + (п === '/admin/' ? '/index.html' : п.slice('/admin'.length))) : path.resolve(папка, '.' + п);
      const база = п.startsWith('/admin/') ? админка : папка;
      if (ф.startsWith(path.resolve(база) + path.sep) && fs.existsSync(ф) && fs.statSync(ф).isFile())
        return маршрут.fulfill({ status: 200, contentType: ТИПЫ[path.extname(ф)] ?? 'application/octet-stream', body: fs.readFileSync(ф) });
      return маршрут.fulfill({ status: 404, contentType: 'text/plain', body: 'нет' });
    });
    const стр = await контекст.newPage();
    const проблемы = [];
    стр.on('request', (з) => {
      const адрес = з.url();
      if (!адрес.startsWith(САЙТ + '/') && !адрес.startsWith('data:') && !адрес.startsWith('blob:') && адрес !== 'about:blank') проблемы.push('запрос на другой адрес: ' + адрес);
    });
    стр.on('pageerror', (о) => проблемы.push('исключение: ' + о.message));
    await стр.goto(САЙТ + '/index.html' + путь);
    return { контекст, стр, проблемы, состояние };
  }

  const экран = async (стр, id) => {
    await стр.getByTestId(id).first().waitFor({ timeout: 20000 });
    await стр.waitForFunction(() => !document.querySelector('[data-testid="экран-заглушка"]') && !document.querySelector('[aria-busy="true"]'), null, { timeout: 15000 });
  };
  const безПроблем = async (стр, проблемы, где) => {
    const лишнее = await стр.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (лишнее > 1) проблемы.push(`горизонтальная прокрутка: ${лишнее} px`);
    проверить(проблемы.length === 0, где + ': без исключений, чужих запросов и горизонтальной прокрутки' + (проблемы.length ? ':\n      ' + проблемы.join('\n      ') : ''));
    проблемы.length = 0;
  };
  const хэш = (стр) => стр.evaluate(() => location.hash);
  const ждатьХэш = async (стр, нужный, что) => {
    const ок = await стр.waitForFunction((н) => location.hash === н, нужный, { timeout: 8000 }).then(() => true, () => false);
    проверить(ок, `${что}: адрес ${нужный}` + (ок ? '' : ` (сейчас ${await хэш(стр)})`));
  };
  const кадр = async (стр) => {
    await стр.getByTestId('админка-фрейм').waitFor({ timeout: 15000 });
    for (let i = 0; i < 100; i++) {
      const к = стр.frames().find((f) => f.url().includes('/admin/?embed=1'));
      if (к) {
        await к.locator('.меню a.группа').first().waitFor({ timeout: 15000 });
        return к;
      }
      await стр.waitForTimeout(100);
    }
    throw new Error('фрейм админки не загрузился');
  };
  // Группы меню админки (admin/src/groups.ts): раздел → группа; переход — кнопка группы, затем вкладка.
  const ГРУППА = {
    '#/': 'статистика',
    '#/quran': 'содержимое', '#/reciters': 'содержимое', '#/hadith': 'содержимое', '#/dhikr': 'содержимое', '#/namaz': 'содержимое',
    '#/feedback': 'люди', '#/game': 'люди', '#/notify': 'люди',
    '#/integrations': 'настройки', '#/admins': 'настройки', '#/audit': 'настройки', '#/sessions': 'настройки',
  };
  const вРаздел = async (к, адрес) => {
    await к.locator(`a.группа[data-группа="${ГРУППА[адрес]}"]`).click();
    if (ГРУППА[адрес] !== 'статистика') await к.locator(`.подразделы a.пункт[href="${адрес}"]`).click();
    await к.locator(`a.группа[data-группа="${ГРУППА[адрес]}"][aria-current="true"]`).waitFor({ timeout: 8000 });
    if (ГРУППА[адрес] !== 'статистика') await к.locator(`.подразделы a.пункт[href="${адрес}"][aria-current="page"]`).waitFor({ timeout: 8000 });
  };
  const снимок = async (стр, имя) => {
    if (!снимки) return;
    await стр.waitForTimeout(400);
    await стр.screenshot({ path: path.join(снимки, имя) });
  };

  try {
    // ── 1. Админ: «Ещё» → «Админ-панель» ──
    console.log('\n══ Админ-панель в приложении: «Ещё» → #/admin ══');
    {
      const { контекст, стр, проблемы, состояние } = await открыть();
      await экран(стр, 'экран-ещё');
      await стр.getByTestId('ещё-админка').waitFor({ timeout: 10000 });
      проверить((await стр.getByTestId('ещё-админка').innerText()).includes('Админ-панель'), '«Ещё»: строка «Админ-панель» у админа');
      await снимок(стр, 'admin-embed-more.png');
      const длина = await стр.evaluate(() => history.length);
      await стр.getByTestId('ещё-админка').click();
      await экран(стр, 'экран-админка');
      let к = await кадр(стр);
      проверить((await стр.evaluate(() => location.href)).startsWith(САЙТ + '/index.html#/admin'), 'переход внутри приложения — адрес #/admin, не /admin/');
      проверить(await стр.evaluate(() => history.length) === длина + 1, '«Админ-панель» — одна запись истории');
      const src = await стр.getByTestId('админка-фрейм').getAttribute('src');
      проверить(src === '/admin/?embed=1&theme=light#/', `фрейм: /admin/?embed=1&theme=light#/ (${src})`);
      проверить(состояние.журнал.filter((ж) => ж.путь === '/api/account/admin').length === 1, 'сеанса админки не было — один мост POST /api/account/admin (без второго кода)');
      await ждатьХэш(стр, '#/admin?p=stats', 'админка сообщила раздел «Статистика»');
      const место = await стр.evaluate(() => {
        const р = (id) => document.querySelector(`[data-testid="${id}"]`)?.getBoundingClientRect();
        const ф = р('админка-фрейм');
        const м = р('нижнее-меню');
        const н = document.querySelector('[data-testid="кнопка-назад"]')?.getBoundingClientRect();
        return { ф: ф && { top: ф.top, bottom: ф.bottom, height: ф.height, width: ф.width }, м: м && { top: м.top, видно: м.height > 0 }, н: н && { bottom: н.bottom }, прокрутка: document.scrollingElement.scrollHeight - innerHeight, ширина: innerWidth, заголовок: document.querySelector('h1')?.textContent };
      });
      проверить(место.м?.видно && место.н && место.заголовок?.includes('Админ-панель'), `шапка «Назад · Админ-панель» и нижнее меню видны (${место.заголовок})`);
      проверить(место.ф.top >= место.н.bottom - 1 && место.ф.bottom <= место.м.top + 1 && место.ф.height > 500 && Math.abs(место.ф.width - место.ширина) <= 1,
        `фрейм — на всю высоту между шапкой и меню (${Math.round(место.ф.top)}…${Math.round(место.ф.bottom)}, меню с ${Math.round(место.м.top)}, ширина ${место.ф.width})`);
      проверить(место.прокрутка <= 1, 'страница приложения не прокручивается — прокрутка только внутри фрейма (без двойной)');
      проверить(!(await к.locator('.шапка').isVisible()) && JSON.stringify(await к.locator('.группы a.группа .название-группы').allInnerTexts()) === JSON.stringify(['Статистика', 'Содержимое', 'Люди', 'Настройки']),
        'в фрейме — без своей шапки, сверху 4 группы: Статистика · Содержимое · Люди · Настройки');
      проверить((await к.locator('a.группа[aria-current="true"]').getAttribute('data-группа')) === 'статистика' && await к.locator('.подразделы').isHidden(),
        'по умолчанию — «Статистика», без второго ряда');
      проверить(await к.evaluate(() => document.documentElement.classList.contains('встроена') && document.documentElement.dataset.theme === 'light'), 'админка во встроенном режиме, тема light');
      if (сервер) await к.locator('.плитка').first().waitFor({ timeout: 20000 });
      await снимок(стр, 'admin-embed-stats.png');

      // Смена раздела внутри — адрес приложения, без новых записей истории.
      await вРаздел(к, '#/feedback');
      await ждатьХэш(стр, '#/admin?p=feedback', '«Люди» → «Ошибки» внутри фрейма');
      проверить(await к.evaluate(() => location.hash) === '#/feedback', 'в фрейме — #/feedback (replaceState)');
      проверить(await стр.evaluate(() => history.length) === длина + 1, '«Ошибки» — без новой записи истории (history.length тот же)');
      if (сервер) await к.locator('.ссылка-карты').first().waitFor({ timeout: 20000 });
      await снимок(стр, 'admin-embed-feedback.png');
      if (сервер) {
        const ид = (await к.locator('.ссылка-карты').first().getAttribute('href')).split('/').pop();
        await к.locator('.ссылка-карты').first().click();
        await ждатьХэш(стр, `#/admin?n=${ид}&p=feedback`, 'сообщение об ошибке — номер в адресе');
        await к.locator('a.назад').click();
        await ждатьХэш(стр, '#/admin?p=feedback', '«← Все сообщения»');
      }
      await вРаздел(к, '#/quran');
      await ждатьХэш(стр, '#/admin?p=quran', '«Содержимое» → «Коран»');
      await к.locator('a.сура-строка[href="#/quran/1"]').click({ timeout: 15000 });
      await ждатьХэш(стр, '#/admin?n=1&p=quran', 'сура 1 — номер в адресе');
      проверить(await стр.evaluate(() => history.length) === длина + 1, 'листание разделов и сур — история не растёт');
      await безПроблем(стр, проблемы, 'админка в приложении');

      // Один «Назад» — выход из админки в «Ещё».
      await стр.goBack();
      await экран(стр, 'экран-ещё');
      проверить(await хэш(стр) === '#/more' && (await стр.getByTestId('админка-фрейм').count()) === 0, 'один «Назад» → «Ещё», фрейма нет');

      // Снова — сеанс админки уже есть: моста нет; «Главная» в нижнем меню — сразу на главную.
      await стр.getByTestId('ещё-админка').click();
      к = await кадр(стр);
      // Память устройства: снова «Админ-панель» (#/admin без p=) — последняя группа «Содержимое», её раздел «Коран».
      await ждатьХэш(стр, '#/admin?p=quran', 'снова «Админ-панель» — последняя группа «Содержимое»');
      проверить((await к.locator('a.группа[aria-current="true"]').getAttribute('data-группа')) === 'содержимое', 'снова: выбрана группа «Содержимое»');
      проверить(состояние.журнал.filter((ж) => ж.путь === '/api/account/admin').length === 1, 'сеанс админки уже открыт — второго моста нет');
      await вРаздел(к, '#/game');
      await ждатьХэш(стр, '#/admin?p=game', '«Люди» → «Игры»');

      // Сообщения: чужой источник, неверный раздел, лишние поля.
      await стр.evaluate(() => window.postMessage({ тип: 'aiustaz-admin', раздел: 'hadith' }, location.origin));
      await к.evaluate(() => parent.postMessage({ тип: 'aiustaz-admin', раздел: 'x/../../evil' }, '*'));
      await к.evaluate(() => parent.postMessage({ тип: 'другое', раздел: 'hadith' }, '*'));
      await стр.waitForTimeout(400);
      проверить(await хэш(стр) === '#/admin?p=game', 'сообщение не из фрейма, неверный раздел, чужой тип — адрес не меняется');
      await к.evaluate(() => parent.postMessage({ тип: 'aiustaz-admin', раздел: 'reciters', номер: 'abc', лишнее: 'x' }, '*'));
      await ждатьХэш(стр, '#/admin?p=reciters', 'лишние поля и номер не цифрами — отброшены');
      await стр.getByTestId('меню-главная').click();
      await экран(стр, 'экран-главная');
      проверить(await хэш(стр) === '#/' && (await стр.getByTestId('админка-фрейм').count()) === 0, '«Главная» в нижнем меню — сразу на главную');
      await безПроблем(стр, проблемы, 'выход из админки');
      await контекст.close();
    }

    // ── 1б. Глубокая ссылка #/admin?p=feedback ──
    console.log('\n══ Админ-панель: ссылка #/admin?p=feedback ══');
    {
      const { контекст, стр, проблемы } = await открыть({ путь: '#/admin?p=feedback' });
      await экран(стр, 'экран-админка');
      const к = await кадр(стр);
      проверить((await стр.getByTestId('админка-фрейм').getAttribute('src')) === '/admin/?embed=1&theme=light#/feedback', 'фрейм открыт сразу на «Ошибках» (#/feedback)');
      проверить((await к.locator('a.группа[aria-current="true"]').getAttribute('data-группа')) === 'люди' && (await к.locator('a.пункт[aria-current="page"]').innerText()).includes('Ошибки'),
        'в фрейме выбрана группа «Люди», вкладка «Ошибки»');
      await ждатьХэш(стр, '#/admin?p=feedback', 'адрес тот же');
      await стр.goBack();
      await экран(стр, 'экран-ещё');
      проверить(await хэш(стр) === '#/more', 'ссылка: «Назад» → «Ещё»');
      await безПроблем(стр, проблемы, 'ссылка на раздел');
      await контекст.close();
    }
    for (const [путь, раздел, группа, вкладка] of [['#/admin?p=hadith', '#/hadith', 'содержимое', 'Хадисы'], ['#/admin?n=2&p=quran', '#/quran/2', 'содержимое', 'Коран'], ['#/admin?p=integrations', '#/integrations', 'настройки', 'Интеграции']]) {
      const { контекст, стр, проблемы } = await открыть({ путь });
      await экран(стр, 'экран-админка');
      const к = await кадр(стр);
      await к.locator(`a.группа[data-группа="${группа}"][aria-current="true"]`).waitFor({ timeout: 8000 });
      проверить((await стр.getByTestId('админка-фрейм').getAttribute('src')) === `/admin/?embed=1&theme=light${раздел}` && (await к.locator('a.пункт[aria-current="page"]').innerText()).trim() === вкладка,
        `ссылка ${путь} → группа «${группа}», вкладка «${вкладка}»`);
      await ждатьХэш(стр, путь, 'адрес тот же');
      await безПроблем(стр, проблемы, 'ссылка ' + путь);
      await контекст.close();
    }

    // ── 3. Тёмная тема ──
    console.log('\n══ Админ-панель: тёмная тема ══');
    {
      const { контекст, стр, проблемы } = await открыть({ путь: '#/admin', тема: 'dark' });
      await экран(стр, 'экран-админка');
      const к = await кадр(стр);
      проверить((await стр.getByTestId('админка-фрейм').getAttribute('src')) === '/admin/?embed=1&theme=dark#/', 'тёмная тема приложения — theme=dark');
      const фон = await к.evaluate(() => [document.documentElement.dataset.theme, getComputedStyle(document.body).backgroundColor]);
      проверить(фон[0] === 'dark' && фон[1] === 'rgb(18, 17, 14)', `админка — data-theme="dark", тёмный фон (${фон[1]})`);
      if (сервер) await к.locator('.плитка').first().waitFor({ timeout: 20000 });
      await снимок(стр, 'admin-embed-dark.png');
      await безПроблем(стр, проблемы, 'тёмная тема');
      await контекст.close();
    }

    // ── 3б. Телефон 360 и 412 px: ничего не шире экрана ни на одном разделе ──
    console.log('\n══ Админ-панель: ширина на телефоне ══');
    for (const ширина of [360, 412]) {
      const { контекст, стр, проблемы } = await открыть({ путь: '#/admin', ширина });
      await экран(стр, 'экран-админка');
      const к = await кадр(стр);
      const разделы = Object.keys(ГРУППА);
      const снимкиГрупп = ширина === 412 ? process.env.SHOTS_ADMIN_GROUPS ?? null : null;
      if (снимкиГрупп) fs.mkdirSync(снимкиГрупп, { recursive: true });
      // clientWidth, не innerWidth: на телефоне страница шире экрана отдаляется, и innerWidth растёт вместе с ней.
      const лишнее = (где) => где.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      const выступ = [];
      const снятые = new Set();
      for (const р of разделы) {
        await вРаздел(к, р);
        if (сервер) await к.waitForFunction(() => !document.querySelector('.содержимое .загрузка, .тело-статистики > .тихо:only-child'), null, { timeout: 20000 }).catch(() => undefined);
        await стр.waitForTimeout(сервер ? 600 : 200);
        const [в, с] = [await лишнее(к), await лишнее(стр)];
        const группы = await к.evaluate(() => {
          const г = document.querySelector('.группы');
          const подписи = [...document.querySelectorAll('.название-группы')].map((п) => п.scrollWidth - п.clientWidth);
          return г.scrollWidth - г.clientWidth + Math.max(0, ...подписи);
        });
        if (в > 1 || с > 1 || группы > 0) выступ.push(`${р}: фрейм +${в} px, страница +${с} px, группы +${группы} px`);
        if (ГРУППА[р] === 'настройки' && (await к.locator('.подразделы > :last-child').innerText()).trim() !== 'Выйти') выступ.push(`${р}: «Выйти» не последней вкладкой`);
        if (снимкиГрупп && !снятые.has(ГРУППА[р])) {
          снятые.add(ГРУППА[р]);
          await к.evaluate(() => window.scrollTo(0, 0));
          await стр.screenshot({ path: path.join(снимкиГрупп, `admin-embed-группа-${ГРУППА[р]}-412.png`) });
        }
      }
      проверить(выступ.length === 0, `${ширина} px: все ${разделы.length} разделов — через группу и вкладку; ряд групп без прокрутки; ни страница, ни фрейм не шире экрана (scrollWidth ≤ clientWidth); «Выйти» — последней вкладкой «Настроек»` + (выступ.length ? ':\n      ' + выступ.join('\n      ') : ''));
      await безПроблем(стр, проблемы, `${ширина} px`);
      await контекст.close();
    }

    // ── 4. Не админ и без входа ──
    console.log('\n══ Админ-панель: не админ ══');
    for (const [вход, что] of [[true, 'аккаунт без роли'], [false, 'без входа']]) {
      const { контекст, стр, проблемы, состояние } = await открыть({ роль: null, вход });
      await экран(стр, 'экран-ещё');
      await стр.waitForTimeout(500);
      проверить((await стр.getByTestId('ещё-админка').count()) === 0, `${что}: строки «Админ-панель» в «Ещё» нет`);
      await стр.evaluate(() => { location.hash = '#/admin'; });
      await экран(стр, 'экран-админка');
      await стр.getByTestId('админка-нет-доступа').waitFor({ timeout: 10000 });
      проверить((await стр.getByTestId('админка-нет-доступа').innerText()).includes('Нет доступа'), `${что}: #/admin — «Нет доступа»`);
      await стр.waitForTimeout(500);
      проверить((await стр.getByTestId('админка-фрейм').count()) === 0 && !состояние.журнал.some((ж) => ж.путь.startsWith('/api/admin/') || ж.путь === '/api/account/admin'),
        `${что}: ни фрейма, ни запросов к /api/admin/ и мосту`);
      проверить(await стр.getByTestId('нижнее-меню').isVisible(), `${что}: нижнее меню на месте`);
      if (вход) await снимок(стр, 'admin-embed-no-access.png');
      await безПроблем(стр, проблемы, что);
      await контекст.close();
    }
  } finally {
    сервер?.стоп();
  }
  return проверок;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { chromium } = require('playwright');
  const браузер = await chromium.launch();
  try {
    const n = await админкаВПриложении(браузер);
    console.log(`\nOK: админка в приложении — ${n} проверок`);
  } finally {
    await браузер.close();
  }
}
