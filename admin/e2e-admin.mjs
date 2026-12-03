#!/usr/bin/env node
/**
 * Сквозной тест админки (Playwright): admin/test_server.py — настоящий API на временной базе с выдуманными данными.
 * Проверяет: вход по коду; статистика (плитки, график, страницы, языки, удержание, часы); Коран (114 сур, аль-Фатиха с
 * цветами таджвида, текст = файлу сборки, легенда, «▶» у аята); чтецы (включить/выключить, по умолчанию — версия
 * растёт); хадисы (скрыть, проверено устазом, «ждут устаза»); «Ошибки» (значок новых на пункте меню, плитка недели на
 * статистике, список новыми сверху, фильтры, сообщение со ссылкой в приложение, статус и заметка → журнал; просмотр —
 * только читает и не видит контакт); «Игры» (владелец 29.11.2026: банк вопросов, лидеры викторины с почтой, скрыть ник,
 * призы и места конкурса приглашений → в приложении); админы (добавить, роль); журнал; мои входы; выход.
 * Снимки «Ошибок» 360×780 — SHOTS_FEEDBACK=папка (feedback-admin-list.png, feedback-admin-report.png).
 * Полная статистика (владелец 30.11.2026: «сколько людей зашли, сколько скачали приложение с сайта, сколько пользуются,
 * что смотрят… из каких городов, стран»): онлайн, сегодня/вчера, установки PWA и Google Play, как открывают, страны и
 * города с атрибуцией DB-IP, разделы, чат, проверки голосом, 8 языков, версии, D30, график по показателям, CSV.
 * Снимки статистики 1280×900 и 412×915 (светлая и тёмная) — SHOTS_STATS=папка (stats-*.png).
 * Владелец 29.11.2026 (вместо Google Analytics — «Ок делай 3 пункта»; «вчера, этот месяц и выбор периода»; «Важно сколько
 * зашло и сколько людей потом пользуются постоянно!»): периоды Сегодня · Вчера · 7 · 30 · Этот месяц · 90 · «Период…» (в
 * адресе, ссылка открывает тот же период), «вернувшихся» за 7 дней > 0, «Пришли и остались» (D1/D7/D30, «ещё рано»),
 * постоянные, DAU/WAU/MAU, когорты по неделям, «Откуда пришли», «Кампании (UTM)», iPhone в «как открывают»; «Интеграции»
 * (коды Google / Яндекс / Bing → файлы подтверждения, «Проверить», журнал). Снимки — SHOTS_INTEGR=папка
 * (admin-интеграции.png, admin-откуда-пришли.png, admin-пришли-остались.png, admin-период.png).
 * Владелец 02.12.2026: «можем ли сюда добавить установки с Apple и активные клиенты? Сколько активных людей, то есть
 * каждый день пользуется?» → плитки «Из App Store (iPhone)» и «Каждый день (7 из 7)» в главных; блок «Активные
 * пользователи» сразу под ними (активные сегодня, в среднем за день, неделя, месяц, 7 из 7, 4+ из 7, липкость, D1, D7,
 * столбики за 30 дней). Снимки 390 px — SHOTS_ACTIVE=папка (admin-главные-плитки-390.png, admin-активные-390.png).
 * Владелец 02.12.2026 («Реально 100 человек пользуются?» → «1) отсеять ботов и наши автоматические проверки; 2) показывать,
 * откуда открыли» — «Да»): строка «отсеяно автоматических заходов: N» под главными плитками, «Вернулись на 2-й день
 * (установленные)», блок «Откуда открыли» (браузер / мессенджер / значок / Google Play / App Store, сегодня и 7 дней,
 * приложения мессенджеров, подсказка про «новое устройство»). Снимки 390 px — SHOTS_ENTRY=папка
 * (admin-автоматы-390.png, admin-откуда-открыли-390.png, admin-активные-уст-390.png).
 * Встроенный режим (владелец 30.11.2026: админка во фрейме приложения #/admin): ?embed=1 во фрейме своего сайта — без своей
 * шапки, «Выйти» последней таблеткой, тема theme=dark, переходы — replaceState (история родителя не растёт), родителю —
 * postMessage только {тип, раздел, номер}; вне фрейма ?embed=1 не действует.
 * Меню — 4 группы и вкладки (владелец 02.12.2026: «Оставь основные 4-5 блока и внутри них расположи все вот эти блоки»):
 * по умолчанию «Статистика» без второго ряда; каждый из 13 разделов — группа → вкладка; на 360 и 412 px ряд групп без
 * прокрутки и ни один раздел не шире экрана; ссылки #/<раздел> выбирают свою группу и вкладку; #/ без параметров — последняя
 * группа устройства. Снимки групп — SHOTS_GROUPS=папка (admin-группа-*.png, 412 px и 1280 px).
 * И всё время: ни исключений, ни нарушений CSP, ни горизонтальной прокрутки на 390 px.
 * Снимки 390×844 — SHOTS_ADMIN=папка. Запуск (из корня mugalim, после node admin/build.mjs и сборки app/dist):
 *   MUGALIM_TEST_PG=postgresql://postgres@127.0.0.1:55432/postgres node admin/e2e-admin.mjs
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(path.join(корень, 'app', 'package.json'));
const { chromium } = require('playwright');
const ПОРТ = 8000 + Math.floor(Math.random() * 900);
const АДРЕС = `http://127.0.0.1:${ПОРТ}`;
const снимки = process.env.SHOTS_ADMIN ?? null;
if (снимки) fs.mkdirSync(снимки, { recursive: true });
const снимкиОшибок = process.env.SHOTS_FEEDBACK ?? null;
if (снимкиОшибок) fs.mkdirSync(снимкиОшибок, { recursive: true });

let проверок = 0;
const проверить = (условие, что) => {
  проверок += 1;
  if (!условие) throw new Error('[админка] НЕ ВЫПОЛНЕНО: ' + что);
  console.log('  ✓ ' + что);
};

const сервер = spawn('python3', [path.join(корень, 'admin', 'test_server.py'), String(ПОРТ)], { stdio: ['ignore', 'inherit', 'inherit'], env: process.env });
const стоп = () => сервер.kill('SIGINT');
process.on('exit', стоп);
for (let i = 0; i < 240; i++) { // до 2 мин: заполнение временной базы на медленной машине — около минуты
  try {
    if ((await fetch(АДРЕС + '/api/content/config')).ok) break;
  } catch {}
  await new Promise((р) => setTimeout(р, 500));
}

const браузер = await chromium.launch();
try {
  const контекст = await браузер.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ru-RU', colorScheme: 'light' });
  const стр = await контекст.newPage();
  const проблемы = [];
  стр.on('pageerror', (о) => проблемы.push('исключение: ' + о.message));
  стр.on('console', (с) => {
    if (с.type() === 'error' && !/Failed to load resource|editions\.json/.test(с.text())) проблемы.push('консоль: ' + с.text());
  });
  await стр.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', (е) => window.__csp.push(е.blockedURI + ' ' + е.violatedDirective));
  });
  const снимок = async (имя) => {
    if (!снимки) return;
    await стр.waitForTimeout(300);
    await стр.screenshot({ path: path.join(снимки, `admin-${имя}.png`), fullPage: false });
  };
  const безПроблем = async (где) => {
    for (const н of await стр.evaluate(() => window.__csp ?? [])) проблемы.push('CSP: ' + н);
    // С clientWidth, не innerWidth: на телефоне (isMobile) браузер отдаляет страницу шире экрана, и innerWidth растёт вместе с
    // ней — выступ был не виден (02.12.2026: пример UTM-ссылки раздувал «Кампании», во фрейме приложения — прокрутка вбок).
    const лишнее = await стр.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (лишнее > 1) проблемы.push(`горизонтальная прокрутка ${лишнее} px`);
    проверить(проблемы.length === 0, где + ': без исключений, CSP и горизонтальной прокрутки' + (проблемы.length ? ':\n      ' + проблемы.join('\n      ') : ''));
  };

  // Группы меню (admin/src/groups.ts): раздел → группа. Переход — как человек: кнопка группы, затем вкладка.
  const ГРУППА = {
    '#/': 'статистика',
    '#/quran': 'содержимое', '#/reciters': 'содержимое', '#/hadith': 'содержимое', '#/dhikr': 'содержимое', '#/namaz': 'содержимое',
    '#/devices': 'люди', '#/accounts': 'люди', '#/feedback': 'люди', '#/game': 'люди', '#/notify': 'люди',
    '#/integrations': 'настройки', '#/admins': 'настройки', '#/audit': 'настройки', '#/sessions': 'настройки',
  };
  const вРаздел = async (где, адрес) => {
    await где.locator(`a.группа[data-группа="${ГРУППА[адрес]}"]`).click();
    if (ГРУППА[адрес] !== 'статистика') await где.locator(`.подразделы a.пункт[href="${адрес}"]`).click();
    await где.locator(`a.группа[data-группа="${ГРУППА[адрес]}"][aria-current="true"]`).waitFor({ timeout: 8000 });
  };

  // Вход.
  await стр.goto(АДРЕС + '/admin/');
  await стр.locator('#почта').waitFor();
  await снимок('вход');
  await стр.fill('#почта', 'owner@example.org');
  await стр.click('button[type=submit]');
  await стр.locator('#код').waitFor({ state: 'visible' });
  await стр.getByText(/ушёл код/).waitFor();
  const код = (await (await fetch(АДРЕС + '/__test/code')).json()).code;
  проверить(/^\d{4}$/.test(код) && (await стр.locator('#код').getAttribute('maxlength')) === '4', 'код — 4 цифры (владелец 28.11.2026), поле на 4 цифры');
  // 4-я цифра — вход сам, без кнопки.
  await стр.fill('#код', '0000' === код ? '1111' : '0000');
  проверить(await стр.getByText(/Код неверный или устарел/).waitFor({ timeout: 5000 }).then(() => true, () => false), 'неверный код — понятная ошибка');
  await стр.fill('#код', код);
  await стр.locator('.плитка').first().waitFor({ timeout: 20000 });
  проверить(true, 'вход по коду из письма');

  // Статистика.
  await стр.locator('.график-по-дням .график .линия').waitFor();
  const плитки = await стр.locator('.плитка .значение').allInnerTexts();
  проверить(плитки.length >= 8 && Number(плитки[2].replace(/\s/g, '')) > 0, `плитки статистики: ${плитки.slice(0, 4).join(' / ')}`);
  проверить((await стр.locator('.полосы li').count()) > 10, 'страницы, языки, устройства, источники — полосами');
  проверить(await стр.getByText('Коран: сура').first().isVisible(), 'понятные имена страниц («Коран: сура»)');
  await снимок('статистика');
  проверить(await стр.getByTestId('плитка-ошибок').waitFor({ timeout: 5000 }).then(() => true, () => false), 'статистика: плитка «Сообщений об ошибках за 7 дней»');
  проверить(/^4$/.test((await стр.getByTestId('плитка-ошибок').locator('.значение').innerText()).trim()), 'плитка ошибок: 4 за неделю');
  // По умолчанию — «Статистика»: 4 группы, второго ряда нет (у группы один раздел).
  проверить(JSON.stringify(await стр.locator('.группы a.группа .название-группы').allInnerTexts()) === JSON.stringify(['Статистика', 'Содержимое', 'Люди', 'Настройки']),
    'меню: 4 группы — Статистика · Содержимое · Люди · Настройки');
  проверить((await стр.locator('a.группа[aria-current="true"]').getAttribute('data-группа')) === 'статистика' && await стр.locator('.подразделы').isHidden(),
    'по умолчанию — «Статистика», без второго ряда');
  проверить((await стр.locator('a.группа[data-группа="люди"] .число-новых').innerText()) === '4', 'группа «Люди»: значок 4 новых ошибок');
  await стр.locator('.график-по-дням .график').hover({ position: { x: 200, y: 80 } });
  проверить(await стр.locator('.график-по-дням .подсказка-графика').isVisible(), 'наведение на график — подсказка с числами');
  await стр.getByRole('button', { name: '7 дней' }).click();
  await стр.waitForTimeout(500);
  проверить((await стр.getByRole('button', { name: '7 дней' }).getAttribute('aria-pressed')) === 'true', 'период 7 дней');
  await стр.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await стр.waitForTimeout(200);
  if (снимки) await стр.screenshot({ path: path.join(снимки, 'admin-статистика-низ.png') });
  await безПроблем('статистика');

  // Полная статистика (30.11.2026).
  await стр.getByRole('button', { name: '30 дней' }).first().click();
  await стр.getByTestId('стат-онлайн').waitFor();
  проверить(Number((await стр.getByTestId('стат-онлайн').locator('.значение').innerText()).replace(/\s/g, '')) >= 1, 'сейчас онлайн — за 5 минут');
  проверить(Number((await стр.getByTestId('стат-вчера').locator('.значение').innerText()).replace(/\s/g, '')) > 0, 'плитка «Вчера»');
  проверить((await стр.getByTestId('стат-периоды').locator('tbody tr').count()) === 6, 'таблица периодов: устройства, новые, вернувшиеся, сеансы, время, просмотры');
  проверить(Number((await стр.getByTestId('стат-twa').locator('.значение').innerText()).replace(/\s/g, '')) > 0, 'установки из Google Play');
  проверить(Number((await стр.getByTestId('стат-pwa').locator('.значение').innerText()).replace(/\s/g, '')) > 0, 'установки с сайта (PWA)');
  проверить(Number((await стр.getByTestId('стат-ios').locator('.значение').innerText()).replace(/\s/g, '')) > 0, 'установки из App Store (iPhone)');
  проверить(Number((await стр.getByTestId('стат-каждый-день-главное').locator('.значение').innerText()).replace(/\s/g, '')) >= 5, 'главная плитка «Каждый день (7 из 7)»');
  for (const т of ['Сайт в браузере', 'Установлено с сайта (PWA)', 'Приложение из Google Play']) проверить(await стр.getByText(т, { exact: true }).first().isVisible(), 'как открывают: ' + т);
  проверить(await стр.getByText('🇰🇿 Казахстан').first().isVisible(), 'страны — по-русски, с флагом (Казахстан)');
  проверить(await стр.getByTestId('стат-города').getByText('Алматы').isVisible(), 'города: Алматы');
  проверить((await стр.getByTestId('атрибуция-dbip').locator('a').getAttribute('href')) === 'https://db-ip.com', 'атрибуция «IP Geolocation by DB-IP» со ссылкой (CC BY 4.0)');
  проверить((await стр.getByTestId('гео-нет').count()) === 0, 'база мест есть — без предупреждения');
  проверить(Number((await стр.getByTestId('стат-чат').locator('.значение').innerText()).replace(/\s/g, '')) === 34, 'вопросов чату — из журнала ответов (34)');
  проверить(Number((await стр.getByTestId('стат-проверки').locator('.значение').innerText()).replace(/\s/g, '')) > 0, 'проверки чтения голосом');
  проверить(await стр.getByText('Таджвид: уроки и махраджи').first().isVisible(), 'разделы: таджвид');
  for (const я_ of ['Арабский', 'Турецкий', 'Индонезийский', 'Урду']) проверить(await стр.getByText(я_, { exact: true }).first().isVisible(), 'язык ' + я_);
  проверить(await стр.getByText('fb8cceb', { exact: true }).first().isVisible(), 'версии приложения');
  проверить(await стр.getByTestId('стат-d1').isVisible() && await стр.getByText('Вернулись через месяц').isVisible(), 'удержание D1/D7/D30 — в «Пришли и остались»');
  await стр.getByRole('button', { name: 'Из Google Play' }).click();
  проверить((await стр.getByRole('button', { name: 'Из Google Play' }).getAttribute('aria-pressed')) === 'true', 'график по дням: показатель «Из Google Play»');
  проверить((await стр.locator('.график-по-дням .график').getAttribute('aria-label')).startsWith('Из Google Play по дням'), 'график подписан показателем');
  // fetch().text() сам снимает BOM — проверяем байты (BOM нужен Excel для кириллицы).
  const csv = await стр.evaluate(async () => {
    const б = new Uint8Array(await (await fetch('/api/admin/stats.csv?days=30&what=days', { credentials: 'same-origin' })).arrayBuffer());
    return { bom: б[0] === 0xef && б[1] === 0xbb && б[2] === 0xbf, текст: new TextDecoder().decode(б) };
  });
  проверить(csv.bom && csv.текст.startsWith('День;Устройств;') && csv.текст.trim().split('\r\n').length === 31, 'CSV по дням: BOM, 30 строк, по-русски');
  проверить((await стр.getByTestId('csv-все').getAttribute('href')).includes('what=full'), 'ссылка «CSV: все разрезы»');
  await стр.getByRole('button', { name: 'Устройства' }).click();
  await безПроблем('полная статистика');
  const снимкиСтат = process.env.SHOTS_STATS;
  if (снимкиСтат) {
    fs.mkdirSync(снимкиСтат, { recursive: true });
    for (const [ш, в, схема] of [[1280, 900, 'light'], [412, 915, 'light'], [412, 915, 'dark'], [1280, 900, 'dark']]) {
      const к = await браузер.newContext({ viewport: { width: ш, height: в }, deviceScaleFactor: ш > 1000 ? 1 : 2, isMobile: ш < 1000, hasTouch: ш < 1000, locale: 'ru-RU', colorScheme: схема });
      await к.addCookies((await контекст.cookies()).map((c) => ({ ...c })));
      const п = await к.newPage();
      await п.goto(АДРЕС + '/admin/');
      await п.getByTestId('стат-онлайн').waitFor({ timeout: 20000 });
      await п.getByTestId('плитка-ошибок').waitFor({ timeout: 5000 }).catch(() => undefined);
      await п.waitForTimeout(400);
      const имя = `stats-${ш}x${в}${схема === 'dark' ? '-тёмная' : ''}`;
      await п.screenshot({ path: path.join(снимкиСтат, имя + '.png') });
      if (схема === 'light') {
        await п.screenshot({ path: path.join(снимкиСтат, имя + '-вся.png'), fullPage: true });
        const лишнее = await п.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        проверить(лишнее <= 1, `снимок ${ш}×${в}: без горизонтальной прокрутки`);
      }
      await к.close();
    }
  }

  // Периоды, «Пришли и остались», «Откуда пришли», кампании (владелец 29.11.2026).
  const снимкиИнт = process.env.SHOTS_INTEGR ?? null;
  if (снимкиИнт) fs.mkdirSync(снимкиИнт, { recursive: true });
  const снимокИнт = async (имя, где = null) => {
    if (!снимкиИнт) return;
    await стр.waitForTimeout(300);
    if (где) await где.screenshot({ path: path.join(снимкиИнт, `admin-${имя}.png`) });
    else await стр.screenshot({ path: path.join(снимкиИнт, `admin-${имя}.png`) });
  };
  const кнопкиПериода = await стр.getByTestId('стат-периоды-кнопки').locator('button').allInnerTexts();
  проверить(JSON.stringify(кнопкиПериода) === JSON.stringify(['Сегодня', 'Вчера', '7 дней', '30 дней', 'Этот месяц', '90 дней', 'Период…']),
    'периоды: Сегодня · Вчера · 7 дней · 30 дней · Этот месяц · 90 дней · Период…');
  const ячейка = async (строка, столбец) => Number((await стр.getByTestId('стат-периоды').locator('tbody tr').nth(строка).locator('td').nth(столбец).innerText()).replace(/\s/g, ''));
  проверить(await ячейка(2, 2) > 0 && await ячейка(2, 3) > 0, `«Вернувшихся» за 7 и 30 дней — не 0 (${await ячейка(2, 2)} / ${await ячейка(2, 3)}; было 0)`);
  проверить(await стр.getByTestId('подсказка-вернувшихся').isVisible(), 'подсказка: кто такой «вернувшийся»');
  const ждатьСводку = (фильтр) => стр.waitForResponse((о) => о.url().includes('/api/admin/stats?') && фильтр(о.url()), { timeout: 15000 });
  let ответ = ждатьСводку((u) => /from=\d{4}-\d{2}-\d{2}&to=/.test(u));
  await стр.getByRole('button', { name: 'Вчера' }).click();
  const вчераАдрес = (await ответ).url();
  проверить(/from=(\d{4}-\d{2}-\d{2})&to=\1/.test(вчераАдрес) && (await стр.evaluate(() => location.hash)) === '#/?period=yesterday', 'Вчера: from = to = вчера; в адресе #/?period=yesterday');
  ответ = ждатьСводку((u) => /from=\d{4}-\d{2}-01&to=/.test(u));
  await стр.getByRole('button', { name: 'Этот месяц' }).click();
  проверить(/from=\d{4}-\d{2}-01&/.test((await ответ).url()) && (await стр.getByRole('button', { name: 'Этот месяц' }).getAttribute('aria-pressed')) === 'true', 'Этот месяц: с 1-го числа по сегодня');
  await стр.getByRole('button', { name: 'Период…' }).click();
  await стр.getByTestId('стат-свой-период').waitFor();
  const пределы = await стр.locator('#стат-с').evaluate((э) => [э.min, э.max]);
  проверить(/^\d{4}-\d{2}-\d{2}$/.test(пределы[0]) && пределы[0] < пределы[1], `«Период…»: даты от начала сбора (${пределы[0]}) до сегодня (${пределы[1]})`);
  const сДня = await стр.evaluate((сегодня) => new Date(Date.parse(сегодня + 'T00:00:00Z') - 13 * 86_400_000).toISOString().slice(0, 10), пределы[1]);
  const поДня = await стр.evaluate((сегодня) => new Date(Date.parse(сегодня + 'T00:00:00Z') - 3 * 86_400_000).toISOString().slice(0, 10), пределы[1]);
  await стр.fill('#стат-с', поДня);
  await стр.fill('#стат-по', сДня);
  await стр.getByTestId('стат-свой-период').getByRole('button', { name: 'Показать' }).click();
  проверить(await стр.getByText('«С» должно быть не позже «по».').isVisible(), '«Период…»: с > по — понятная ошибка, без запроса');
  await стр.fill('#стат-с', сДня);
  await стр.fill('#стат-по', поДня);
  ответ = ждатьСводку((u) => u.includes(`from=${сДня}&to=${поДня}`));
  await стр.getByTestId('стат-свой-период').getByRole('button', { name: 'Показать' }).click();
  const свой = await (await ответ).json();
  проверить(свой.дней === 11 && свой.ряд.length === 11, '«Период…»: 11 дней — ряд по дням за эти даты');
  проверить((await стр.evaluate(() => location.hash)) === `#/?from=${сДня}&to=${поДня}`, 'период — в адресе (#/?from=…&to=…)');
  проверить((await стр.getByTestId('стат-периоды').locator('thead th').count()) === 6, 'таблица «Сколько людей»: колонка выбранного периода');
  await снимокИнт('период');
  // Ссылка открывает тот же период.
  const п2 = await контекст.newPage();
  const первыйОтвет = п2.waitForResponse((о) => о.url().includes('/api/admin/stats?'), { timeout: 20000 });
  await п2.goto(АДРЕС + `/admin/#/?from=${сДня}&to=${поДня}`);
  проверить((await первыйОтвет).url().includes(`from=${сДня}&to=${поДня}`), 'ссылка с периодом открывает тот же период');
  await п2.close();
  await стр.getByRole('button', { name: '30 дней' }).first().click();
  await стр.getByTestId('стат-пришли-остались').waitFor();
  const главное = стр.getByTestId('стат-пришли-остались');
  const активные = стр.getByTestId('стат-активные');
  проверить(await активные.evaluate((э) => э.previousElementSibling?.getAttribute('aria-label') === 'Главное'), '«Активные пользователи» — сразу под главными плитками');
  проверить(await главное.evaluate((э) => э.previousElementSibling?.getAttribute('data-testid') === 'стат-активные'), '«Пришли и остались» — следом');
  проверить(Number((await стр.getByTestId('стат-пришло').locator('.значение').innerText()).replace(/\s/g, '')) > 0, 'пришло новых за период');
  проверить(/%$/.test(await стр.getByTestId('стат-d1').locator('.значение').innerText()), 'D1 — в процентах');
  проверить((await стр.getByTestId('стат-d30').locator('.значение').innerText()) === 'ещё рано', 'D30 за 30 дней данных — «ещё рано», а не 0');
  проверить(Number((await стр.getByTestId('стат-постоянные').locator('.значение').innerText()).replace(/\s/g, '')) >= 5, 'постоянные (4+ дня из 7)');
  for (const ид of ['стат-dau', 'стат-dau7', 'стат-wau', 'стат-mau', 'стат-каждый-день', 'стат-липкость', 'стат-акт-d1', 'стат-акт-d7'])
    проверить(await активные.getByTestId(ид).isVisible(), 'активные: плитка ' + ид);
  const числоПлитки = async (ид) => Number((await стр.getByTestId(ид).locator('.значение').innerText()).replace(/\s/g, '').replace(',', '.'));
  проверить(await числоПлитки('стат-каждый-день') >= 5 && await числоПлитки('стат-каждый-день') <= await числоПлитки('стат-постоянные'), '7 из 7 ≤ 4+ из 7');
  проверить(await числоПлитки('стат-dau') <= await числоПлитки('стат-wau') && await числоПлитки('стат-wau') <= await числоПлитки('стат-mau'), 'DAU ≤ WAU ≤ MAU');
  проверить(/^\d+%$/.test(await стр.getByTestId('стат-липкость').locator('.значение').innerText()), 'липкость — в процентах');
  проверить(/^(\d+%|—)$/.test(await стр.getByTestId('стат-акт-d1').locator('.значение').innerText()), 'вернулись на 2-й день — % (или «—», если новых вчера не было)');
  проверить((await стр.getByTestId('стат-когорты').locator('tbody tr').count()) === 8, 'когорты: 8 недель');
  проверить((await стр.getByTestId('стат-когорты').locator('td.тепло:not(.рано)').count()) > 0, 'когорты: тепловые ячейки с долей');
  проверить((await активные.locator('.график-столбики .столбец').count()) >= 29, 'активные по дням — столбики за 30 дней');
  // Наведение — с повтором: первое движение мыши иногда приходит до прокрутки блока в экран (редкий сбой теста, 03.12.2026).
  let подсказкаВидна = false;
  for (let i = 0; i < 3 && !подсказкаВидна; i++) {
    await активные.locator('.график-столбики').scrollIntoViewIfNeeded();
    await активные.locator('.график-столбики').hover({ position: { x: 300 - i * 20, y: 60 } });
    подсказкаВидна = await активные.locator('.подсказка-графика').waitFor({ timeout: 1500 }).then(() => true, () => false);
  }
  проверить(подсказкаВидна, 'столбики: наведение — подсказка с числом');
  const снимкиАкт = process.env.SHOTS_ACTIVE ?? null;
  if (снимкиАкт) {
    fs.mkdirSync(снимкиАкт, { recursive: true });
    // Снимок всей страницы, вырезка по блоку: липкая шапка не закрывает верх плиток.
    await стр.mouse.move(1, 1);
    await стр.evaluate(() => window.scrollTo(0, 0));
    await стр.waitForTimeout(300);
    const рамка = (сел) => стр.locator(сел).evaluate((э) => { const р = э.getBoundingClientRect(); return { x: 0, y: р.top + window.scrollY - 8, width: window.innerWidth, height: р.height + 16 }; });
    await стр.screenshot({ path: path.join(снимкиАкт, 'admin-главные-плитки-390.png'), fullPage: true, clip: await рамка('section[aria-label="Главное"]') });
    await стр.screenshot({ path: path.join(снимкиАкт, 'admin-активные-390.png'), fullPage: true, clip: await рамка('[data-testid="стат-активные"]') });
  }
  // Автоматы и «Откуда открыли» (владелец 02.12.2026: «Реально 100 человек пользуются?» → «Да»).
  const строкаАвт = await стр.getByTestId('стат-автоматы').innerText();
  const отсеяно = Number((/Отсеяно автоматических заходов: ([\d\s]+)/.exec(строкаАвт)?.[1] ?? '').replace(/\s/g, ''));
  проверить(отсеяно > 0 && /наши проверки/.test(строкаАвт) && /не входят/.test(строкаАвт), 'строка «отсеяно автоматических заходов: N за период»: ' + строкаАвт.slice(0, 120));
  проверить(await стр.getByTestId('стат-автоматы').evaluate((э) => э.closest('section')?.getAttribute('aria-label') === 'Главное'), 'строка автоматов — под главными плитками');
  проверить(/Отсев — с 2 декабря 2026/.test(строкаАвт), 'подсказка: отсев с 2 декабря 2026, прошлое пересчитать нельзя');
  проверить(await активные.getByTestId('стат-акт-d1-уст').isVisible()
    && /^(\d+%|—)$/.test(await активные.getByTestId('стат-акт-d1-уст').locator('.значение').innerText()), '«Вернулись на 2-й день (установленные)» — %');
  const входы = стр.getByTestId('стат-входы');
  проверить((await входы.locator('tbody tr[data-ключ]').evaluateAll((р) => р.map((э) => э.getAttribute('data-ключ')))).join('|') === 'browser|inapp|pwa|twa|ios',
    '«Откуда открыли»: браузер, мессенджер, значок, Google Play, App Store');
  const ячейкиМесс = await входы.locator('tbody tr[data-ключ="inapp"] td').allInnerTexts();
  проверить(Number(ячейкиМесс[2].replace(/\s/g, '')) > 0 && ячейкиМесс[2] === ячейкиМесс[3], 'мессенджеры за 7 дней: людей = новых (каждое открытие — новое устройство)');
  проверить(await входы.locator('tr.подстрока').getByText('Instagram').isVisible() && await входы.locator('tr.подстрока').getByText('WhatsApp').isVisible(), 'мессенджеры по приложениям: Instagram, WhatsApp');
  проверить(/новое устройство/.test(await стр.getByTestId('подсказка-мессенджеров').innerText()), 'подсказка: встроенный браузер мессенджера даёт «новое устройство»');
  const снимкиВход = process.env.SHOTS_ENTRY ?? null;
  if (снимкиВход) {
    fs.mkdirSync(снимкиВход, { recursive: true });
    await стр.mouse.move(1, 1);
    await стр.evaluate(() => window.scrollTo(0, 0));
    await стр.waitForTimeout(300);
    const рамка = (сел) => стр.locator(сел).evaluate((э) => { const р = э.getBoundingClientRect(); return { x: 0, y: р.top + window.scrollY - 8, width: window.innerWidth, height: р.height + 16 }; });
    await стр.screenshot({ path: path.join(снимкиВход, 'admin-автоматы-390.png'), fullPage: true, clip: await рамка('section[aria-label="Главное"]') });
    await стр.screenshot({ path: path.join(снимкиВход, 'admin-активные-уст-390.png'), fullPage: true, clip: await рамка('[data-testid="стат-активные"]') });
    await стр.screenshot({ path: path.join(снимкиВход, 'admin-откуда-открыли-390.png'), fullPage: true, clip: await рамка('[data-testid="стат-откуда-открыли"]') });
  }
  await снимокИнт('пришли-остались', главное);
  const откуда = стр.getByTestId('стат-откуда');
  проверить(await откуда.getByText('Instagram', { exact: true }).isVisible() && await откуда.getByText('Google', { exact: true }).isVisible()
    && await откуда.getByText('Прямой заход', { exact: true }).isVisible() && await откуда.getByText('nur.kz').isVisible(),
    '«Откуда пришли»: группы (Instagram, Google, прямой заход, домен другого сайта)');
  проверить((await откуда.locator('thead th').allInnerTexts()).join('|') === 'Источник|Посетители|Новые|Вернулись|Доля', '«Откуда пришли»: посетители / новые / вернулись');
  const кампании = стр.getByTestId('стат-кампании');
  проверить(await кампании.getByText('ramadan').isVisible() && await кампании.getByText('quiz').isVisible(), '«Кампании (UTM)»: ramadan, quiz');
  проверить(await стр.getByText('iPhone-приложение', { exact: true }).first().isVisible(), 'как открывают: iPhone-приложение');
  await откуда.evaluate((э) => { const к = э.closest('.карта'); window.scrollTo(0, window.scrollY + к.getBoundingClientRect().top - 130); });
  await снимокИнт('откуда-пришли');
  if (снимкиИнт) {
    const к = await браузер.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ru-RU' });
    await к.addCookies(await контекст.cookies());
    const ш = await к.newPage();
    await ш.goto(АДРЕС + '/admin/#/?period=30');
    const ш_откуда = ш.getByTestId('стат-откуда');
    await ш_откуда.waitFor({ timeout: 20000 });
    await ш_откуда.evaluate((э) => { const к_ = э.closest('.колонки'); window.scrollTo(0, window.scrollY + к_.getBoundingClientRect().top - 20); });
    await ш.waitForTimeout(300);
    await ш.screenshot({ path: path.join(снимкиИнт, 'admin-откуда-пришли-1280.png') });
    await ш.getByTestId('стат-пришли-остались').evaluate((э) => window.scrollTo(0, window.scrollY + э.getBoundingClientRect().top - 20));
    await ш.waitForTimeout(300);
    await ш.screenshot({ path: path.join(снимкиИнт, 'admin-пришли-остались-1280.png') });
    await к.close();
  }
  await безПроблем('периоды и «Пришли и остались»');

  // Интеграции (владелец 29.11.2026): коды подтверждения сайта — файлы без скриптов.
  await вРаздел(стр, '#/integrations');
  await стр.getByTestId('интеграция-google').waitFor();
  проверить((await стр.request.get(АДРЕС + '/google1a2b3c4d5e6f7a8b.html')).status() === 404, 'пока кода нет — файл Google 404');
  проверить(await стр.getByTestId('проверить-google').isHidden(), 'без кода — кнопки «Проверить» нет');
  await стр.fill('#код-google', '<meta name="google-site-verification" content="AbCdEf_123">');
  await стр.getByTestId('форма-google').getByRole('button', { name: 'Сохранить' }).click();
  проверить(await стр.getByText(/Не похоже на код Google/).waitFor({ timeout: 5000 }).then(() => true, () => false), 'мета-тег вместо файла — подсказка «способ HTML-файл»');
  await стр.fill('#код-google', 'google1a2b3c4d5e6f7a8b.html');
  await стр.getByTestId('форма-google').getByRole('button', { name: 'Сохранить' }).click();
  await стр.getByText(/Google Search Console: код сохранён/).waitFor();
  проверить((await стр.getByTestId('проверить-google').getAttribute('href')) === '/google1a2b3c4d5e6f7a8b.html', '«Проверить» → /google1a2b3c4d5e6f7a8b.html');
  const файлGoogle = await стр.request.get(АДРЕС + '/google1a2b3c4d5e6f7a8b.html');
  проверить(файлGoogle.status() === 200 && (await файлGoogle.text()) === 'google-site-verification: google1a2b3c4d5e6f7a8b.html', 'файл Google отдаётся с телом google-site-verification');
  await стр.fill('#код-yandex', 'yandex_0123456789abcdef.html');
  await стр.getByTestId('форма-yandex').getByRole('button', { name: 'Сохранить' }).click();
  await стр.getByText(/Яндекс Вебмастер: код сохранён/).waitFor();
  проверить((await (await стр.request.get(АДРЕС + '/yandex_0123456789abcdef.html')).text()).includes('Verification: 0123456789abcdef'), 'файл Яндекса: Verification: <код>');
  await стр.fill('#код-bing', '<?xml version="1.0"?><users><user>0123456789ABCDEF0123456789ABCDEF</user></users>');
  await стр.getByTestId('форма-bing').getByRole('button', { name: 'Сохранить' }).click();
  await стр.getByText(/Bing Webmaster: код сохранён/).waitFor();
  проверить((await (await стр.request.get(АДРЕС + '/BingSiteAuth.xml')).text()).includes('<user>0123456789ABCDEF0123456789ABCDEF</user>'), 'BingSiteAuth.xml с кодом');
  const [окно] = await Promise.all([стр.context().waitForEvent('page'), стр.getByTestId('проверить-google').click()]);
  await окно.waitForLoadState();
  проверить((await окно.content()).includes('google-site-verification: google1a2b3c4d5e6f7a8b.html'), '«Проверить» открывает файл подтверждения');
  await окно.close();
  проверить(await стр.getByTestId('интеграция-sitemap').getByText('sitemap.xml', { exact: true }).isVisible(), 'подсказка: «Файлы Sitemap» → sitemap.xml');
  await стр.evaluate(() => window.scrollTo(0, 0));
  await снимокИнт('интеграции');
  if (снимкиИнт) await стр.screenshot({ path: path.join(снимкиИнт, 'admin-интеграции-вся.png'), fullPage: true });
  await безПроблем('интеграции');

  // Коран.
  await вРаздел(стр, '#/quran');
  await стр.locator('.сура-строка').first().waitFor();
  проверить((await стр.locator('.сура-строка').count()) === 114, '114 сур');
  проверить(await стр.getByText('совпадает').isVisible(), 'сверка sha256 Tanzil — совпадает');
  await снимок('коран');
  await стр.click('a[href="#/quran/1"]');
  await стр.locator('.аят').first().waitFor();
  const индексКорана = JSON.parse(fs.readFileSync(path.join(корень, 'app', 'dist', 'quran', fs.readdirSync(path.join(корень, 'app', 'dist', 'quran')).find((ф) => /^index\./.test(ф))), 'utf8'));
  const фатиха = JSON.parse(fs.readFileSync(path.join(корень, 'app', 'dist', индексКорана.суры[0].файл), 'utf8'));
  const тексты = await стр.locator('.аят').evaluateAll((э) => э.map((а) => а.firstChild && [...а.childNodes].filter((у) => !(у instanceof HTMLElement && у.classList.contains('номер-аята'))).map((у) => у.textContent).join('')));
  const аяты = (фатиха.аяты ?? фатиха.ayahs ?? []).map((а) => (typeof а === 'string' ? а : а.текст ?? а.text));
  проверить(тексты.length === 7 && тексты.every((т, i) => т === аяты[i]), 'аль-Фатиха: текст на странице = файлу сборки (побайтно)');
  проверить((await стр.locator('.аят [class^="т-"]').count()) > 5, 'цвета таджвида в аятах');
  await стр.locator('.легенда summary').click();
  проверить((await стр.locator('.легенда li').count()) === 11, 'легенда: 11 правил таджвида');
  проверить((await стр.locator('button.играть').count()) === 7, '«▶» у каждого аята');
  await стр.locator('.легенда summary').click();
  await снимок('коран-сура');
  await безПроблем('Коран');

  // Чтецы.
  await вРаздел(стр, '#/reciters');
  await стр.locator('article.чтец').first().waitFor();
  проверить((await стр.locator('article.чтец').count()) >= 5, 'все чтецы из audio-sources.json');
  await снимок('чтецы');
  const версияДо = Number((await стр.locator('p.тихо').first().innerText()).match(/версия (\d+)/)[1]);
  await стр.locator('#вкл-suwayd').uncheck();
  await стр.getByText(/Сохранено\. Версия настроек/).waitFor();
  const конфиг = await (await fetch(АДРЕС + '/api/content/config')).json();
  проверить(!конфиг.чтецы.включены.includes('suwayd') && конфиг.версия === версияДо + 1, 'выключить чтеца — в настройках приложения, версия выросла');
  await безПроблем('чтецы');

  // Хадисы.
  await вРаздел(стр, '#/hadith');
  await стр.locator('li.хадис').first().waitFor({ timeout: 20000 });
  await снимок('хадисы');
  const первый = стр.locator('li.хадис').first();
  const номер = Number((await первый.locator('.хадис-шапка .тихо').innerText()).match(/\d+/)[0]);
  await первый.getByRole('button', { name: 'Скрыть' }).click();
  await стр.getByText(`Сохранено (№ ${номер})`).waitFor();
  проверить((await (await fetch(АДРЕС + '/api/content/config')).json()).хадисы.скрыты.includes(номер), `скрыть хадис ${номер} — в настройках приложения`);
  await стр.getByRole('tab', { name: /Ждут устаза/ }).click();
  await стр.locator('li.хадис').first().waitFor();
  стр.once('dialog', (д) => д.accept('Устаз Мурат'));
  await стр.locator('li.хадис').first().getByRole('button', { name: /Добавить/ }).click();
  await стр.getByText(/войдёт в следующую сборку/).first().waitFor();
  проверить(true, '«ждут устаза» → «Добавить: проверено устазом» — отметка для следующей сборки');
  await снимок('хадисы-ждут');
  await безПроблем('хадисы');

  // Ошибки (владелец 28.11.2026: «Любой человек увидел ошибку, нажал, он попадает к нам и обрабатывает»).
  await вРаздел(стр, '#/feedback');
  await стр.locator('li.сообщение-ошибки').first().waitFor();
  const номераОшибок = await стр.locator('li.сообщение-ошибки .хадис-шапка strong').allInnerTexts();
  проверить(номераОшибок.length === 4 && номераОшибок[0] === '№ 4' && номераОшибок[3] === '№ 1', 'список ошибок: 4, новые сверху');
  await стр.selectOption('#категория-ошибок', 'translation');
  await стр.waitForFunction(() => document.querySelectorAll('li.сообщение-ошибки').length === 1);
  проверить((await стр.locator('li.сообщение-ошибки').innerText()).includes('пропущено слово'), 'фильтр «Перевод» — одно сообщение');
  await стр.selectOption('#категория-ошибок', '');
  await стр.getByRole('button', { name: 'исправлено' }).click();
  await стр.getByText('Сообщений нет.').waitFor();
  await стр.getByRole('button', { name: 'Все', exact: true }).click();
  await стр.waitForFunction(() => document.querySelectorAll('li.сообщение-ошибки').length === 4);
  проверить(true, 'фильтр по статусу «исправлено» — пусто, «Все» — снова 4');
  if (снимкиОшибок) {
    await стр.setViewportSize({ width: 360, height: 780 });
    await стр.evaluate(() => document.querySelector('#категория-ошибок').scrollIntoView({ block: 'start' }));
    await стр.evaluate(() => window.scrollBy(0, -130)); // под липкой шапкой и меню
    await стр.waitForTimeout(300);
    await стр.screenshot({ path: path.join(снимкиОшибок, 'feedback-admin-list.png') });
  }
  await безПроблем('ошибки: список');
  await стр.locator('li.сообщение-ошибки', { hasText: 'муттасыль' }).locator('a').click();
  await стр.getByTestId('ошибка-текст').waitFor();
  проверить((await стр.getByTestId('ошибка-цитата').innerText()).includes('2 счёта'), 'сообщение: выделенный текст');
  проверить((await стр.getByTestId('ошибка-открыть').getAttribute('href')) === '/#/quran/sura?n=2&a=255', 'ссылка «Открыть это место в приложении» — /#/quran/sura?n=2&a=255');
  проверить((await стр.getByTestId('ошибка-контакт').innerText()).includes('@kari_test'), 'владелец видит контакт');
  проверить(await стр.getByText('сура 2, аят 255').first().isVisible(), 'место: «сура 2, аят 255»');
  if (снимкиОшибок) await стр.screenshot({ path: path.join(снимкиОшибок, 'feedback-admin-report.png'), fullPage: true });
  await стр.selectOption('#статус-ошибки', 'исправлено');
  await стр.fill('#заметка-ошибки', 'Исправили в таджвиде 2:255, проверил кари.');
  await стр.getByRole('button', { name: 'Сохранить' }).click();
  await стр.getByText('Сохранено. Изменение записано в журнал.').waitFor();
  await стр.waitForFunction(() => document.querySelector('a.пункт[href="#/feedback"] .число-новых')?.textContent === '3' &&
    document.querySelector('a.группа[data-группа="люди"] .число-новых')?.textContent === '3');
  проверить(true, 'статус «исправлено» и заметка сохранены, значок новых — 3 (вкладка «Ошибки» и группа «Люди»)');
  if (снимкиОшибок) await стр.setViewportSize({ width: 390, height: 844 });
  await безПроблем('ошибки: сообщение');

  // Админы.
  await вРаздел(стр, '#/admins');
  await стр.locator('article.админ').first().waitFor();
  проверить((await стр.locator('article.админ').count()) === 3, 'список админов');
  await стр.fill('#новая-почта', 'novyi@example.org');
  await стр.selectOption('#новая-роль', 'viewer');
  await стр.getByRole('button', { name: 'Добавить' }).click();
  await стр.getByText(/Добавлен novyi@example.org/).waitFor();
  проверить(await стр.waitForFunction(() => document.querySelectorAll('article.админ').length === 4, null, { timeout: 5000 }).then(() => true, () => false), 'добавить админа по почте');
  await снимок('админы');
  await безПроблем('админы');

  // Люди → Устройства и Аккаунты (владелец 03.12.2026: «кто пользовался, сколько пользовался, какие разделы смотрел…
  // которые много пользуются в день» → «Да, делай все три»). IP и номер устройства не показываем.
  await вРаздел(стр, '#/devices');
  await стр.getByTestId('люди-нагрузка').waitFor({ timeout: 20000 });
  await стр.getByTestId('люди-устройство').first().waitFor();
  {
    const текст = await стр.locator('#содержимое').innerText();
    const строкНагрузки = await стр.getByTestId('люди-нагрузка-таблица').locator('tbody tr').count();
    const карточек = await стр.getByTestId('люди-устройство').count();
    const первая = await стр.getByTestId('люди-устройство').first().innerText();
    проверить(строкНагрузки === 14 && /Сегодня 10\+ минут/.test(текст) && /Усердные/.test(текст), `«Устройства»: «Много пользуются» — 14 дней по минутам, плитки 10+ мин и «усердные» (${строкНагрузки})`);
    проверить(карточек > 10 && /^1\. Устройство [0-9a-f]{8}/.test(первая) && /Разделы: /.test(первая) && /впервые/.test(первая),
      `«Устройства»: самые активные — метка-хэш, разделы, впервые/был (${карточек})`);
    проверить(!/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/.test(текст) && !/IP-адрес/.test(текст), '«Устройства»: IP нигде нет');
    await стр.getByRole('button', { name: '7 дней' }).click();
    await стр.locator('button.чип[aria-pressed="true"]', { hasText: '7 дней' }).waitFor();
    проверить(/из 7 дн\./.test(await стр.getByTestId('люди-устройство').first().innerText()), '«Устройства»: период 7 дней');
  }
  await снимок('устройства');
  await безПроблем('устройства');
  await вРаздел(стр, '#/accounts');
  await стр.getByTestId('люди-аккаунт').first().waitFor({ timeout: 20000 });
  {
    const первый = await стр.getByTestId('люди-аккаунт').first().innerText();
    проверить(/brat1@example\.org/.test(первый) && /Google/.test(первый) && /Уроков пройдено: 2 · дней занятий: 3/.test(первый) && /Android · Chrome/.test(первый),
      '«Аккаунты»: почта, Google, уроки и дни занятий, устройство входа — недавний первым: ' + первый);
    await стр.fill('#поиск-аккаунта', 'brat_95');
    проверить((await стр.getByTestId('люди-аккаунт').count()) === 1 && /brat2@/.test(await стр.getByTestId('люди-аккаунт').first().innerText()), '«Аккаунты»: поиск по нику');
    await стр.fill('#поиск-аккаунта', '');
  }
  await снимок('аккаунты');
  await безПроблем('аккаунты');

  // Игры: викторина и конкурс приглашений (владелец 29.11.2026: «Должны быть соревнования… список лидеров… своя ссылка»).
  await вРаздел(стр, '#/game');
  await стр.getByRole('heading', { name: 'Банк вопросов' }).waitFor();
  await стр.locator('section.карта .таблица tbody tr').first().waitFor();
  const игры = await стр.locator('#содержимое').innerText();
  проверить(/В игре: 9\d\d вопросов, из них проверено 5\d\d/.test(игры) && /Ждут устаза: \d+/.test(игры), '«Игры»: банк — в игре 9xx вопросов (общий раунд), проверено 5xx, черновики ждут устаза');
  проверить(игры.includes('Абдулла') && игры.includes('Brat_95') && игры.includes('brat1@example.org') && игры.includes('без ника'), '«Игры»: лидеры викторины с почтой (для владельца) и «без ника»');
  проверить((await стр.locator('section.карта').nth(1).locator('tbody tr').first().innerText()).includes('Абдулла'), 'лидер недели — Абдулла (1840 очков)');
  await стр.locator('section.карта').nth(1).locator('tbody tr').first().getByRole('button', { name: 'Скрыть ник' }).click();
  await стр.getByText('Сохранено (в журнале действий).').waitFor();
  await стр.getByText('ник скрыт').first().waitFor();
  проверить(true, 'скрыть ник → метка «ник скрыт»');
  await стр.fill('#приз-ru', '1 место — книга «Муаллим сани»');
  await стр.selectOption('#конкурс-мест', '10');
  await стр.getByRole('button', { name: 'Сохранить настройки конкурса' }).click();
  await стр.getByText('Настройки конкурса сохранены (в журнале действий).').waitFor();
  проверить(await стр.getByText(/мест: 10/).first().waitFor({ timeout: 5000 }).then(() => true, () => false), 'конкурс: топ-10 сохранён');
  проверить((await (await стр.request.get(АДРЕС + '/api/account/ref/contest')).json()).конкурс.призы.ru === '1 место — книга «Муаллим сани»', 'призы по местам — в приложении (GET /api/account/ref/contest)');
  await снимок('игры');
  await безПроблем('игры');

  // Журнал и входы.
  await вРаздел(стр, '#/audit');
  await стр.getByRole('heading', { name: 'Журнал действий' }).waitFor(); // до него на «Играх» тоже были таблицы
  await стр.locator('.таблица tbody tr').first().waitFor();
  проверить(await стр.getByText('админ добавлен').first().isVisible(), 'журнал: «админ добавлен»');
  проверить(await стр.getByText('ошибка: статус').first().isVisible() && await стр.getByText('ошибка: заметка').first().isVisible(), 'журнал: «ошибка: статус», «ошибка: заметка»');
  проверить(await стр.getByText('игры: модерация').first().isVisible() && await стр.getByText('игры: конкурс').first().isVisible(), 'журнал: «игры: модерация», «игры: конкурс»');
  проверить(await стр.getByText('интеграции: коды подтверждения').first().isVisible(), 'журнал: «интеграции: коды подтверждения»');
  await снимок('журнал');
  await вРаздел(стр, '#/sessions');
  await стр.getByText('Этот вход').waitFor();
  проверить(true, 'мои входы: этот вход');
  await безПроблем('журнал и входы');

  // Группы (владелец 02.12.2026: «Оставь основные 4-5 блока и внутри них расположи все вот эти блоки»): каждый раздел —
  // группа → вкладка; на 360 и 412 px ряд групп без прокрутки, ни один раздел не шире экрана.
  {
    const снимкиГрупп = process.env.SHOTS_GROUPS ?? null;
    if (снимкиГрупп) fs.mkdirSync(снимкиГрупп, { recursive: true });
    for (const ширина of [360, 412]) {
      await стр.setViewportSize({ width: ширина, height: 800 });
      const выступ = [];
      for (const адрес of Object.keys(ГРУППА)) {
        await вРаздел(стр, адрес);
        if (адрес !== '#/') await стр.locator(`.подразделы a.пункт[href="${адрес}"][aria-current="page"]`).waitFor({ timeout: 8000 });
        await стр.locator('#содержимое h1').first().waitFor({ timeout: 20000 });
        await стр.waitForFunction(() => !document.querySelector('.содержимое .загрузка'), null, { timeout: 20000 }).catch(() => undefined);
        await стр.waitForTimeout(250);
        const м = await стр.evaluate(() => {
          const гр = document.querySelector('.группы');
          const кнопки = [...document.querySelectorAll('a.группа')].map((к) => к.getBoundingClientRect());
          const подписи = [...document.querySelectorAll('.название-группы')].map((п) => п.scrollWidth - п.clientWidth);
          return { лишнее: document.documentElement.scrollWidth - document.documentElement.clientWidth, группы: гр.scrollWidth - гр.clientWidth,
            вЭкране: кнопки.every((р) => р.left >= 0 && р.right <= innerWidth + 0.5), обрезано: Math.max(...подписи), хэш: location.hash };
        });
        if (м.лишнее > 1 || м.группы > 0 || !м.вЭкране || м.обрезано > 0) выступ.push(`${адрес}: ${JSON.stringify(м)}`);
        if (адрес !== '#/' && !м.хэш.startsWith(адрес)) выступ.push(`${адрес}: адрес ${м.хэш}`);
      }
      проверить(выступ.length === 0, `${ширина} px: все 15 разделов — через группу и вкладку; группы без прокрутки и без обрезанных подписей; ни один раздел не шире экрана` +
        (выступ.length ? ':\n      ' + выступ.join('\n      ') : ''));
    }
    await стр.setViewportSize({ width: 390, height: 844 });
    // Ссылки #/<раздел> (приложение #/admin?p=…, уведомления, закладки) выбирают свою группу и вкладку.
    for (const [адрес, группа, вкладка] of [['#/hadith', 'содержимое', 'Хадисы'], ['#/feedback/1', 'люди', 'Ошибки'], ['#/quran/2', 'содержимое', 'Коран'], ['#/audit', 'настройки', 'Журнал'], ['#/?period=7', 'статистика', null]]) {
      const п = await контекст.newPage();
      await п.goto(АДРЕС + '/admin/' + адрес);
      await п.locator(`a.группа[data-группа="${группа}"][aria-current="true"]`).waitFor({ timeout: 20000 });
      const текущая = вкладка ? (await п.locator('.подразделы a.пункт[aria-current="page"]').innerText()).trim() : null;
      проверить(текущая === вкладка && (вкладка !== null || await п.locator('.подразделы').isHidden()) && (await п.evaluate(() => location.hash)) === адрес,
        `ссылка ${адрес} → группа «${группа}»${вкладка ? `, вкладка «${вкладка}»` : ''}`);
      await п.close();
    }
    // Память устройства: #/ без параметров — последняя группа и её раздел; кнопка группы — её последний раздел.
    await вРаздел(стр, '#/game');
    const п = await контекст.newPage();
    await п.goto(АДРЕС + '/admin/#/');
    await п.locator('a.группа[data-группа="люди"][aria-current="true"]').waitFor({ timeout: 20000 });
    проверить((await п.evaluate(() => location.hash)) === '#/game' && (await п.locator('.подразделы a.пункт[aria-current="page"]').innerText()).trim() === 'Игры',
      'память: #/ без параметров — последняя группа «Люди», вкладка «Игры»');
    проверить((await п.locator('a.группа[data-группа="содержимое"]').getAttribute('href')) === '#/quran' && (await п.locator('a.группа[data-группа="настройки"]').getAttribute('href')) === '#/audit',
      'кнопка группы — её последний раздел (после ссылок выше: Содержимое → Коран, Настройки → Журнал)');
    await п.close();
    const битое = await контекст.newPage();
    await битое.addInitScript(() => { try { localStorage.setItem('aiustaz-admin:группа.v1', '{"группа":"чужое","разделы":{"люди":"../x"}}'); } catch {} });
    await битое.goto(АДРЕС + '/admin/#/');
    await битое.locator('.плитка').first().waitFor({ timeout: 20000 });
    проверить((await битое.locator('a.группа[aria-current="true"]').getAttribute('data-группа')) === 'статистика', 'битая память — «Статистика»');
    await битое.close();
    if (снимкиГрупп) {
      for (const [ш, в] of [[412, 915], [1280, 900]]) {
        const к = await браузер.newContext({ viewport: { width: ш, height: в }, deviceScaleFactor: ш > 1000 ? 1 : 2, isMobile: ш < 1000, hasTouch: ш < 1000, locale: 'ru-RU', colorScheme: 'light' });
        await к.addCookies(await контекст.cookies());
        const с = await к.newPage();
        for (const [адрес, имя] of [['#/', 'статистика'], ['#/quran', 'содержимое'], ['#/feedback', 'люди'], ['#/integrations', 'настройки']]) {
          await с.goto(АДРЕС + '/admin/' + адрес);
          await с.locator('#содержимое h1').first().waitFor({ timeout: 20000 });
          await с.waitForTimeout(600);
          await с.screenshot({ path: path.join(снимкиГрупп, `admin-группа-${имя}-${ш}.png`) });
        }
        await к.close();
      }
    }
    await вРаздел(стр, '#/sessions');
    await безПроблем('группы и вкладки');
  }

  // Тёмная тема — снимок статистики.
  if (снимки) {
    await стр.emulateMedia({ colorScheme: 'dark' });
    await вРаздел(стр, '#/');
    await стр.locator('.график-по-дням .график .линия').waitFor();
    await снимок('статистика-тёмная');
    await стр.emulateMedia({ colorScheme: 'light' });
  }

  // Встроенный режим (владелец 30.11.2026: «админку сделай в этом же сайте, а не отдельно… Пусть нижнее меню ещё
  // остаётся»): /admin/?embed=1 во фрейме своего сайта (экран приложения #/admin). Страница-родитель — подставная, тот же
  // origin; записывает сообщения. CSP тестового сервера — frame-ancestors 'self', как nginx.
  {
    await стр.route(АДРЕС + '/__embed.html', (м) => м.fulfill({
      status: 200,
      contentType: 'text/html; charset=utf-8',
      body: '<!doctype html><meta charset="utf-8"><body style="margin:0"><iframe id="ф" src="/admin/?embed=1&theme=dark#/feedback" style="width:390px;height:780px;border:0"></iframe>' +
        '<script>window.__с=[];addEventListener("message",function(е){__с.push({origin:е.origin,data:е.data,свой:е.source===document.getElementById("ф").contentWindow})})</script>',
    }));
    await стр.goto(АДРЕС + '/__embed.html');
    const ф = стр.frameLocator('#ф');
    await ф.locator('.меню a.группа').first().waitFor({ timeout: 20000 });
    const кадр = стр.frames().find((к) => к.url().includes('/admin/?embed=1'));
    const длина = await стр.evaluate(() => history.length);
    const последнее = () => стр.evaluate(() => window.__с[window.__с.length - 1] ?? null);
    const ждатьРаздел = async (раздел, номер) => {
      const ок = await стр.waitForFunction(([р, н]) => { const п = window.__с[window.__с.length - 1]; return п && п.data.раздел === р && (п.data.номер ?? null) === н; }, [раздел, номер ?? null], { timeout: 8000 })
        .then(() => true, () => false);
      return ок;
    };
    проверить(!(await ф.locator('.шапка').isVisible()) && (await ф.locator('.меню a.группа').count()) === 4, 'embed: своей шапки (логотип, «Выйти» сверху) нет, сверху — 4 группы');
    проверить((await ф.locator('a.группа[aria-current="true"]').getAttribute('data-группа')) === 'люди' && (await ф.locator('a.пункт[aria-current="page"]').innerText()).includes('Ошибки'),
      'embed: раздел из адреса фрейма (#/feedback) — группа «Люди», вкладка «Ошибки»');
    const тема = await кадр.evaluate(() => [document.documentElement.dataset.theme, getComputedStyle(document.body).backgroundColor, document.documentElement.classList.contains('встроена')]);
    проверить(тема[0] === 'dark' && тема[1] === 'rgb(18, 17, 14)' && тема[2], `embed: theme=dark → data-theme и тёмный фон (${тема[1]})`);
    await стр.waitForFunction(() => window.__с.length > 0, null, { timeout: 8000 });
    // Сообщения: только тип, раздел и номер; свой origin, от фрейма.
    проверить(await ждатьРаздел('feedback'), 'embed: при открытии — postMessage {тип: aiustaz-admin, раздел: feedback}');
    await ф.locator('.ссылка-карты').first().click();
    await ф.getByTestId('ошибка-контакт').waitFor();
    const ид = Number((await кадр.evaluate(() => location.hash)).split('/').pop());
    проверить(ид > 0 && await ждатьРаздел('feedback', ид), `embed: сообщение № ${ид} — раздел feedback и номер ${ид}`);
    await ф.locator('a.группа[data-группа="настройки"]').click();
    await ф.locator('a.пункт[href="#/sessions"][aria-current="page"]').waitFor({ timeout: 8000 });
    проверить((await ф.locator('.подразделы > :last-child').innerText()).trim() === 'Выйти' && (await ф.locator('.подразделы > :last-child').evaluate((э) => э.tagName)) === 'BUTTON',
      'embed: «Выйти» — последней вкладкой «Настроек»');
    await ф.locator('a.группа[data-группа="статистика"]').click();
    проверить(await ждатьРаздел('stats'), 'embed: «Статистика» — раздел stats');
    await вРаздел(ф, '#/quran');
    await ф.locator('a.сура-строка[href="#/quran/36"]').click();
    проверить(await ждатьРаздел('quran', 36), 'embed: сура 36 — раздел quran, номер 36');
    const п = await последнее();
    проверить(п.origin === АДРЕС && п.свой && JSON.stringify(Object.keys(п.data).sort()) === JSON.stringify(['номер', 'раздел', 'тип']) && п.data.тип === 'aiustaz-admin',
      'embed: сообщение — свой origin, от фрейма, только поля тип/раздел/номер');
    проверить(await кадр.evaluate(() => location.hash) === '#/quran/36' && await стр.evaluate(() => history.length) === длина,
      'embed: переходы внутри — replaceState, история родителя не растёт');
    await стр.goto(АДРЕС + '/admin/?embed=1#/');
    await стр.locator('.шапка').waitFor();
    проверить(await стр.locator('.шапка').isVisible() && !(await стр.evaluate(() => document.documentElement.classList.contains('встроена'))), 'embed=1 не во фрейме — обычная админка (ссылки и закладки как раньше)');
    // Память общая с фреймом (тот же сайт): #/ — последняя группа «Содержимое», раздел «Коран».
    await стр.goto(АДРЕС + '/admin/#/');
    await стр.locator('a.группа[data-группа="содержимое"][aria-current="true"]').waitFor({ timeout: 20000 });
    проверить((await стр.evaluate(() => location.hash)) === '#/quran', 'после фрейма: #/ — последняя группа «Содержимое» (#/quran)');
    await вРаздел(стр, '#/');
    await стр.locator('.плитка').first().waitFor({ timeout: 20000 });
  }

  // Выход.
  await стр.getByRole('button', { name: 'Выйти' }).click();
  await стр.locator('#почта').waitFor();
  проверить((await (await стр.request.get(АДРЕС + '/api/admin/me')).status()) === 401, 'выход — сеанс закрыт');

  // Просмотр (устаз): «Ошибки» читает, контакта не видит, менять не может.
  await стр.fill('#почта', 'ustaz@example.org');
  await стр.click('button[type=submit]');
  await стр.locator('#код').waitFor({ state: 'visible' });
  await стр.getByText(/ушёл код/).waitFor();
  await стр.fill('#код', (await (await fetch(АДРЕС + '/__test/code')).json()).code);
  await стр.getByText('просмотр', { exact: true }).waitFor({ timeout: 20000 });
  await стр.evaluate(() => { location.hash = '#/feedback/1'; });
  await стр.getByTestId('ошибка-контакт').waitFor();
  проверить((await стр.getByTestId('ошибка-контакт').innerText()).includes('видят админы') && !(await стр.getByTestId('ошибка-контакт').innerText()).includes('@kari'), 'просмотр: контакт скрыт');
  проверить(await стр.locator('#статус-ошибки').isDisabled() && await стр.getByRole('button', { name: 'Сохранить' }).isDisabled(), 'просмотр: статус и заметку менять нельзя');
  await безПроблем('ошибки: просмотр');
  // Просмотр: вкладки «Аккаунты» (почты) нет, API отвечает 403; «Устройства» (анонимно) — видны.
  await стр.evaluate(() => { location.hash = '#/devices'; });
  await стр.getByTestId('люди-устройство').first().waitFor({ timeout: 20000 });
  проверить((await стр.locator('.подразделы a.пункт[href="#/accounts"]').count()) === 0 && (await (await стр.request.get(АДРЕС + '/api/admin/accounts')).status()) === 403,
    'просмотр: «Устройства» видны, «Аккаунтов» нет (API 403)');
  console.log(`OK: админка — ${проверок} проверок`);
} finally {
  await браузер.close();
  стоп();
}
