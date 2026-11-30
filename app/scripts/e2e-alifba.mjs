#!/usr/bin/env node
/**
 * Сквозной тест «Әліппе» (Playwright, Chromium): путь по буквам #/alifba и шаг буквы #/alifba/letter?n=.
 * Решения владельца 01.12.2026: «Потом подключи Әліппе… обучение по алфавиту по арабскому языку. Это будет до Таджвида»;
 * плитка «Әліппе» — 4-й ряд сетки главной; «Взрослым и детям не будем разделять… видео в мультяшном стиле» — один путь,
 * у каждой буквы сверху — место под видеоурок. Экран — screens/AlifbaScreen.tsx (ленивый чанк), данные — alifba/data.ts.
 *
 * Сценарии (прогресс: язык выбран, ИИ-предупреждение показано; телефон 390×844):
 *   0. чистые функции alifba/data.ts: 28 букв «Муаллим сани» = content/letters.json, алфавитный порядок, варианты
 *      (4 разных, верная среди них, сначала того же начертания), формы, огласовки, видео (только свои файлы), прогресс;
 *   1. ru: плитка «Әліппе» на главной → #/alifba: заголовок «Әліппе», «Арабский алфавит», плашка «Черновик», «Пройдено 0
 *      из 28», 28 букв в порядке «Муаллим сани» (ا ر ز م …), «По алфавиту» — ا ب ت ث …; нижнее меню есть;
 *   2. «Начать» → алиф (n=1): «Буква 1 из 28», «Видеоурок скоро» (роликов нет — без <video>), 4 формы, «не соединяется»,
 *      у алифа вместо огласовок — пояснение;
 *   3. ба (n=8): буква и 4 формы = данным, огласовки بَ بِ بُ, буквы того же начертания; «Найдите букву „ба“» — неверный
 *      вариант → «Это „…“. Посмотрите ещё раз.», верный → «Машаллах! Верно.»; «Какой букве принадлежит эта форма?» — верный →
 *      «Буква пройдена.»; в localStorage aiustaz:alifba.v1 — «ba»; › → n=9;
 *   4. перезагрузка → путь: «Пройдено 1 из 28», у «ба» — отметка, кнопка «Продолжить: алиф»;
 *   5. n=28 → «Дальше — Таджвид» → #/course; n=29 — не маршрут (главная);
 *   6. языки: kk, en, ar — заголовок «Әліппе» и подпись на языке (en «Arabic alphabet»), ar — dir=rtl;
 *   7. 360×640: нет горизонтальной прокрутки (путь и буква);
 * и всё время: нет микрофона (getUserMedia не вызывался), нет запросов к /api/ и на другие адреса, нет ошибок в консоли,
 * исключений, нарушений CSP, чужих ключей localStorage.
 * Снимки (E2E_SHOTS=<папка>): alifba-home.png, alifba-path.png, alifba-letter.png, alifba-game.png — 390×844.
 *
 * Запуск (из app/, после npm run build:web): node scripts/e2e-alifba.mjs (сервер поднимается сам). Из e2e.mjs:
 * import { алифбаСквозной }.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { запуститьСервер } from './serve-test.mjs';

const require = createRequire(import.meta.url);
const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ВРЕМЯ = '2026-12-01T15:13:00+05:00';
const СНИМКИ = process.env.E2E_SHOTS || '';
const ПРОГРЕСС = (язык) => ({
  версия: 1,
  язык,
  предупреждениеПоказано: true,
  пояснениеМикрофонаПоказано: true,
  согласиеПроверкиГолосом: false,
  уроки: { 0: { пройден: true, лучший: 1, попыток: 1, последний: '2026-11-20' } },
  дниЗанятий: ['2026-11-20'],
});
const ТЕЛЕФОН = (ширина, высота) => ({
  viewport: { width: ширина, height: высота },
  deviceScaleFactor: 1,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
});
const ПОДПИСИ = { ru: 'Арабский алфавит', kk: 'Араб әліпбиі', en: 'Arabic alphabet', ar: 'الحروف العربية' };

let проверок = 0;

async function чистыеФункции() {
  const д = await import('../src/alifba/data.ts');
  const все = JSON.parse(fs.readFileSync(path.join(корень, '..', 'content', 'letters.json'), 'utf8'));
  const знаки = JSON.parse(fs.readFileSync(path.join(корень, '..', 'content', 'harakat.json'), 'utf8'));
  const проверить = (у, что) => {
    проверок += 1;
    assert.ok(у, что);
    console.log(`  ✓ ${что}`);
  };
  const буквы = д.буквыАлифбы(все);
  проверить(буквы.length === 28 && буквы.map((б) => б.порядок).join() === [...Array(28)].map((_, i) => i + 1).join(), '28 букв в порядке «Муаллим сани» (порядок 1…28)');
  проверить(буквы.slice(0, 4).map((б) => б.знак).join('') === 'ارزم', 'первые четыре — ا ر ز م');
  const алфавит = д.поАлфавиту(буквы);
  проверить(алфавит.map((б) => б.знак).join('') === 'ابتثجحخدذرزسشصضطظعغفقكلمنهوي', 'по алфавиту — ا ب ت ث … و ي');
  проверить(new Set(д.ПОРЯДОК_АЛФАВИТА).size === 28 && д.ПОРЯДОК_АЛФАВИТА.every((id) => буквы.some((б) => б.id === id)), 'ПОРЯДОК_АЛФАВИТА — те же 28 id');
  for (let н = 1; н <= 28; н++) {
    const в = д.вариантыУпражнения(буквы, н);
    const в2 = д.вариантыУпражнения(буквы, н, 2);
    assert.ok(в.length === 4 && new Set(в).size === 4 && в.includes(буквы[н - 1].id), `варианты n=${н}: 4 разных, верная есть`);
    assert.ok(new Set(в2).size === 4 && [...в2].sort().join() === [...в].sort().join(), `варианты формы n=${н}: тот же набор`);
    const ф = д.формаУпражнения(буквы[н - 1], н);
    assert.ok(ф.знак === буквы[н - 1].формы[ф.вид], `форма n=${н} — из данных`);
  }
  проверить(true, 'варианты 1–28: 4 разных, верная среди них; форма — из данных');
  const ба = буквы.find((б) => б.id === 'ba');
  проверить(д.вариантыУпражнения(буквы, буквы.indexOf(ба) + 1).every((id) => ['ba', 'ta', 'tha', 'nun', 'ya'].includes(id)), 'у «ба» варианты — того же начертания (ب ت ث ن ي)');
  проверить(д.слогиБуквы(ба, знаки).map((с) => с.запись).join(' ') === 'بَ بِ بُ', 'огласовки «ба»: بَ بِ بُ');
  проверить(д.слогиБуквы(буквы[0], знаки).length === 0, 'у алифа огласовок нет');
  const видео = д.проверитьВидео({
    alif: { src: '/aiustaz-media/alifba/alif.mp4', poster: '/aiustaz-media/alifba/alif.jpg', длительность: 40 },
    ba: { src: 'https://youtube.com/x.mp4' },
    ta: { src: '/aiustaz-media/../etc/passwd.mp4' },
    xx: { src: 'media/xx.mp4' },
    ra: { src: 'media/alifba/ra.webm', poster: 'javascript:alert(1)' },
  });
  проверить(
    JSON.stringify(видео) === JSON.stringify({ alif: { src: '/aiustaz-media/alifba/alif.mp4', poster: '/aiustaz-media/alifba/alif.jpg', длительность: 40 }, ra: { src: 'media/alifba/ra.webm', poster: null, длительность: null } }),
    'видео: только свои файлы mp4/webm, без «..», чужих хостов и неизвестных букв',
  );
  const видеоДанные = JSON.parse(fs.readFileSync(path.join(корень, '..', 'content', 'alifba', 'videos.json'), 'utf8'));
  проверить(Object.keys(видеоДанные).length === Object.keys(д.проверитьВидео(видеоДанные)).length, 'content/alifba/videos.json: все записи проходят проверку');
  const п = д.отметитьПройдено(д.отметитьПройдено(д.проверитьПрогресс({ пройдено: ['ra', 'чужое', 7] }), 'ba'), 'ba');
  проверить(п.пройдено.join() === 'ra,ba' && д.проверитьПрогресс(null).пройдено.length === 0, 'прогресс: только id букв, без повторов');
  проверить(д.названиеБуквы(ба, 'ar') === 'بَاء' && д.названиеБуквы(ба, 'tr') === 'ba' && д.названиеБуквы(ба, 'kk') === 'ба', 'названия: ar — арабское, tr — en, kk — своё');
}

async function новаяСтраница(браузер, база, { ширина = 390, высота = 844, язык = 'ru' } = {}) {
  const контекст = await браузер.newContext({ ...ТЕЛЕФОН(ширина, высота), locale: 'ru-RU', timezoneId: 'Asia/Almaty', colorScheme: 'light' });
  await контекст.addInitScript(
    ({ прогресс }) => {
      window.__csp = [];
      document.addEventListener('securitypolicyviolation', (е) => window.__csp.push(е.blockedURI + ' ' + е.violatedDirective));
      if (location.protocol.startsWith('http') && !localStorage.getItem('aiustaz:progress.v1')) localStorage.setItem('aiustaz:progress.v1', JSON.stringify(прогресс));
      try {
        localStorage.setItem('aiustaz:quran-reciter-asked.v1', '1');
      } catch {}
      // Микрофон: «Әліппе» его не трогает — считаем вызовы.
      window.__микрофон = 0;
      if (navigator.mediaDevices) {
        const исходный = navigator.mediaDevices.getUserMedia?.bind(navigator.mediaDevices);
        navigator.mediaDevices.getUserMedia = (...а) => {
          window.__микрофон += 1;
          return исходный ? исходный(...а) : Promise.reject(new Error('нет'));
        };
      }
    },
    { прогресс: ПРОГРЕСС(язык) },
  );
  const стр = await контекст.newPage();
  await стр.clock.setFixedTime(new Date(ВРЕМЯ));
  const проблемы = [];
  const api = [];
  стр.on('request', (з) => {
    const u = з.url();
    if (!u.startsWith(база + '/') && !u.startsWith('data:') && !u.startsWith('blob:')) проблемы.push('запрос на другой адрес: ' + u);
    if (u.startsWith(база + '/api/')) api.push(з.method() + ' ' + u.slice(база.length));
  });
  стр.on('console', (с) => {
    if (с.type() === 'error') проблемы.push('ошибка в консоли: ' + с.text());
  });
  стр.on('pageerror', (о) => проблемы.push('исключение на странице: ' + о.message));
  return { контекст, стр, проблемы, api };
}

function помощники(стр, проблемы, имя) {
  const э = (id) => стр.getByTestId(id).first();
  const есть = async (id) => (await стр.getByTestId(id).count()) > 0;
  const сырой = (id) => стр.evaluate((id) => document.querySelector(`[data-testid="${id}"]`)?.textContent ?? null, id);
  const проверить = (условие, что) => {
    проверок += 1;
    if (!условие) throw new Error(`[Әліппе: ${имя}] НЕ ВЫПОЛНЕНО: ${что}`);
    console.log(`  ✓ ${что}`);
  };
  const экран = async (id, адрес) => {
    await э(id).waitFor({ timeout: 15000 });
    if (адрес) await стр.waitForFunction((а) => location.hash === а, адрес, { timeout: 5000 });
    await стр.waitForFunction(() => !document.querySelector('[data-testid="экран-заглушка"], [data-testid="экран-загрузка-чанка"], [data-testid="алифба-загрузка"]'), null, { timeout: 15000 });
  };
  const h1 = () => стр.evaluate(() => document.querySelector('[role="heading"][aria-level="1"], h1')?.textContent?.trim());
  const безПроблем = async (что, api) => {
    const csp = await стр.evaluate(() => window.__csp ?? []);
    for (const н of csp) проблемы.push('нарушение CSP: ' + н);
    const ключи = await стр.evaluate(() => Object.keys(localStorage));
    for (const к of ключи) if (!к.startsWith('aiustaz:')) проблемы.push('чужой ключ в localStorage: ' + к);
    const микрофон = await стр.evaluate(() => window.__микрофон);
    if (микрофон) проблемы.push('getUserMedia вызывался: ' + микрофон);
    if (api?.length) проблемы.push('запросы к серверу: ' + api.join(', '));
    проверить(проблемы.length === 0, что + (проблемы.length ? ':\n      ' + проблемы.join('\n      ') : ''));
  };
  const безГоризонтальнойПрокрутки = async (где) => {
    const лишнее = await стр.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    проверить(лишнее <= 1, `${где}: нет горизонтальной прокрутки (лишние ${лишнее} px)`);
  };
  const снимок = async (файл, полный = false) => {
    if (!СНИМКИ) return;
    fs.mkdirSync(СНИМКИ, { recursive: true });
    await стр.evaluate(() => document.fonts?.ready);
    await стр.mouse.move(1, 1);
    await стр.waitForTimeout(300);
    await стр.screenshot({ path: path.join(СНИМКИ, файл + '.png'), fullPage: полный });
  };
  const буквыСетки = () => стр.evaluate(() => [...document.querySelectorAll('[data-testid="алифба-сетка"] [data-testid^="алифба-буква-"]')].map((е) => е.getAttribute('data-testid').replace('алифба-буква-', '')).filter((id) => !id.endsWith('-пройдена')));
  return { э, есть, сырой, проверить, экран, h1, безПроблем, безГоризонтальнойПрокрутки, снимок, буквыСетки };
}

export async function алифбаСквозной(браузер, база) {
  const адрес = (хэш) => база + '/index.html' + хэш;
  const все = JSON.parse(fs.readFileSync(path.join(корень, '..', 'content', 'letters.json'), 'utf8'));
  const буквы = все.filter((б) => б.вид === 'буква' && б.порядок >= 1).sort((а, б) => а.порядок - б.порядок);

  console.log('\n══ Әліппе: чистые функции (alifba/data.ts) ══');
  await чистыеФункции();

  // ── 1–4. ru ──
  console.log('\n══ Әліппе: путь, буква, «Проверь себя», прогресс (ru, 390×844) ══');
  {
    const { контекст, стр, проблемы, api } = await новаяСтраница(браузер, база);
    const п = помощники(стр, проблемы, 'ru');
    await стр.goto(адрес('#/'));
    await п.э('главная-раздел-алифба').waitFor({ timeout: 20000 });
    п.проверить((await п.сырой('главная-раздел-алифба'))?.includes('Әліппе'), 'главная: плитка «Әліппе»');
    await п.снимок('alifba-home');
    await п.э('главная-раздел-алифба').click();
    await п.экран('экран-алифба', '#/alifba');
    await п.э('алифба-буква-ya').waitFor({ timeout: 15000 });
    п.проверить((await п.h1()) === 'Әліппе', 'заголовок «Әліппе»');
    п.проверить((await п.сырой('алифба-подзаголовок')) === ПОДПИСИ.ru, 'подпись «Арабский алфавит»');
    п.проверить(await п.есть('алифба-черновик'), 'плашка «Черновик»');
    п.проверить((await п.сырой('алифба-пройдено')) === 'Пройдено 0 из 28', '«Пройдено 0 из 28»');
    п.проверить(await п.есть('нижнее-меню'), 'нижнее меню есть');
    п.проверить(!(await п.есть('алифба-трек-взрослым')) && !(await п.есть('алифба-трек-детям')), 'один путь — без выбора «Взрослым / Детям»');
    const муаллим = await п.буквыСетки();
    п.проверить(муаллим.join() === буквы.map((б) => б.id).join(), '28 букв в порядке «Муаллим сани» (= данным)');
    п.проверить((await п.сырой('алифба-буква-ra'))?.includes('ر') && (await п.сырой('алифба-буква-ra'))?.includes('ра'), 'плитка «ра»: буква и название');
    await п.снимок('alifba-path');
    await п.э('алифба-порядок-алфавит').click();
    const алфавит = await п.буквыСетки();
    п.проверить(алфавит.slice(0, 5).join() === 'alif,ba,ta,tha,jim' && алфавит.length === 28, '«По алфавиту»: ا ب ت ث ج …');
    await п.э('алифба-порядок-муаллим').click();

    // 2. Алиф.
    await п.э('алифба-начать').click();
    await п.экран('экран-буква-алифбы', '#/alifba/letter?n=1');
    п.проверить((await п.сырой('алифба-позиция')) === 'Буква 1 из 28', '«Буква 1 из 28»');
    п.проверить((await п.сырой('алифба-знак')) === 'ا' && (await п.сырой('алифба-название')) === 'алиф', 'алиф: знак и название');
    п.проверить((await п.сырой('алифба-видео-скоро')) === 'Видеоурок скоро' && (await стр.locator('video').count()) === 0, 'видео: «Видеоурок скоро», ролика нет');
    п.проверить(await п.есть('алифба-черновик'), 'шаг буквы: плашка «Черновик»');
    п.проверить(!(await п.есть('алифба-огласовка-fatha')) && (await п.есть('алифба-алиф')), 'у алифа вместо огласовок — пояснение');
    п.проверить((await п.сырой('алифба-соединение'))?.startsWith('Не соединяется'), 'алиф не соединяется со следующей');
    п.проверить(await п.есть('алифба-пред') && (await стр.getByTestId('алифба-пред').first().getAttribute('aria-disabled')) === 'true', '‹ на первой букве недоступна');

    // 3. Ба (n по «Муаллим сани»).
    const номерБа = буквы.findIndex((б) => б.id === 'ba') + 1;
    const ба = буквы[номерБа - 1];
    await стр.goto(адрес('#/alifba/letter?n=' + номерБа));
    await п.экран('экран-буква-алифбы', '#/alifba/letter?n=' + номерБа);
    await п.э('алифба-знак').waitFor({ timeout: 15000 });
    п.проверить((await п.сырой('алифба-знак')) === 'ب' && (await п.сырой('алифба-название')) === 'ба', `ба (n=${номерБа}): знак и название`);
    for (const вид of ['отдельная', 'начальная', 'срединная', 'конечная']) {
      п.проверить((await п.сырой('алифба-форма-' + вид))?.includes(ба.формы[вид]), `форма «${вид}» = данным (${ба.формы[вид]})`);
    }
    п.проверить((await п.сырой('алифба-огласовка-fatha'))?.includes('بَ') && (await п.сырой('алифба-огласовка-kasra'))?.includes('بِ') && (await п.сырой('алифба-огласовка-damma'))?.includes('بُ'), 'огласовки: بَ بِ بُ');
    const начертание = (await п.сырой('алифба-начертание')) ?? '';
    п.проверить(['ب', 'ت', 'ث', 'ن', 'ي'].every((з) => начертание.includes(з)), 'того же начертания: ب ت ث ن ي');
    п.проверить((await п.сырой('алифба-соединение'))?.startsWith('Соединяется'), '«ба» соединяется со следующей');
    п.проверить((await п.сырой('алифба-найди-вопрос')) === 'Найдите букву «ба»', '«Найдите букву „ба“»');
    const варианты = await стр.evaluate(() => [...document.querySelectorAll('[data-testid^="алифба-найди-"]')].map((е) => е.getAttribute('data-testid').replace('алифба-найди-', '')).filter((id) => /^[a-z]+$/.test(id)));
    п.проверить(варианты.length === 4 && варианты.includes('ba'), `4 варианта, верный среди них (${варианты.join(', ')})`);
    const неверный = варианты.find((id) => id !== 'ba');
    await п.э('алифба-найди-' + неверный).click();
    await п.э('алифба-найди-ещё').waitFor({ timeout: 5000 });
    const имяНеверного = все.find((б) => б.id === неверный).название.ru;
    п.проверить((await п.сырой('алифба-найди-ещё'))?.includes(имяНеверного) && (await п.сырой('алифба-найди-ещё'))?.includes('Посмотрите ещё раз'), `неверный (${неверный}) → «Это „…“. Посмотрите ещё раз.»`);
    п.проверить(!(await п.есть('алифба-шаг-пройден')), 'после неверного буква не пройдена');
    await п.э('алифба-найди-ba').click();
    await п.э('алифба-найди-верно').waitFor({ timeout: 5000 });
    п.проверить((await п.сырой('алифба-найди-верно')) === 'Машаллах! Верно.', 'верный → «Машаллах! Верно.»');
    п.проверить(!(await п.есть('алифба-шаг-пройден')), 'одно упражнение — буква ещё не пройдена');
    const форма = await п.сырой('алифба-форма-вопрос-знак');
    п.проверить(Object.values(ба.формы).includes(форма), `«Какой букве принадлежит эта форма?» — форма «ба» (${форма})`);
    await п.э('алифба-чья-ba').scrollIntoViewIfNeeded();
    await п.снимок('alifba-game');
    await п.э('алифба-чья-ba').click();
    await п.э('алифба-шаг-пройден').waitFor({ timeout: 5000 });
    п.проверить((await п.сырой('алифба-шаг-пройден')) === 'Буква пройдена.', 'оба упражнения → «Буква пройдена.»');
    await стр.waitForFunction(() => (localStorage.getItem('aiustaz:alifba.v1') ?? '').includes('"ba"'), null, { timeout: 5000 });
    п.проверить(JSON.parse(await стр.evaluate(() => localStorage.getItem('aiustaz:alifba.v1'))).пройдено.join() === 'ba', 'прогресс на устройстве: aiustaz:alifba.v1 = [ba]');
    await п.э('алифба-след').click();
    await стр.waitForFunction((н) => location.hash === '#/alifba/letter?n=' + н, номерБа + 1, { timeout: 5000 });
    await стр.waitForFunction((з) => document.querySelector('[data-testid="алифба-знак"]')?.textContent === з, буквы[номерБа].знак, { timeout: 5000 });
    п.проверить(!(await п.есть('алифба-найди-верно')) && !(await п.есть('алифба-шаг-пройден')), `› → n=${номерБа + 1} (${буквы[номерБа].знак}), упражнения с начала`);
    await стр.goto(адрес('#/alifba/letter?n=1'));
    await п.экран('экран-буква-алифбы', '#/alifba/letter?n=1');
    await п.э('алифба-знак').waitFor({ timeout: 15000 });
    await п.снимок('alifba-letter');
    await п.снимок('alifba-letter-full', true);

    // 4. Перезагрузка — прогресс на месте.
    await стр.goto(адрес('#/alifba'));
    await стр.reload();
    await п.экран('экран-алифба', '#/alifba');
    await п.э('алифба-буква-ya').waitFor({ timeout: 15000 });
    п.проверить((await п.сырой('алифба-пройдено')) === 'Пройдено 1 из 28', 'после перезагрузки — «Пройдено 1 из 28»');
    п.проверить(await п.есть('алифба-буква-ba-пройдена'), 'у «ба» — отметка «пройдена»');
    п.проверить((await п.сырой('алифба-начать')) === 'Продолжить: алиф', '«Продолжить: алиф» (первая непройденная)');

    // 5. Последняя буква → Таджвид; n=29 — не маршрут.
    await стр.goto(адрес('#/alifba/letter?n=28'));
    await п.экран('экран-буква-алифбы', '#/alifba/letter?n=28');
    await п.э('алифба-в-таджвид').waitFor({ timeout: 15000 });
    п.проверить(!(await п.есть('алифба-следующая')) && (await стр.getByTestId('алифба-след').first().getAttribute('aria-disabled')) === 'true', 'n=28: «Следующей буквы» нет, › недоступна');
    await п.э('алифба-в-таджвид').click();
    await п.экран('экран-карта-курса', '#/course').catch(async () => {
      await стр.waitForFunction(() => location.hash === '#/course', null, { timeout: 5000 });
    });
    п.проверить((await стр.evaluate(() => location.hash)) === '#/course', '«Дальше — Таджвид» → #/course');
    await стр.goto(адрес('#/alifba/letter?n=29'));
    await стр.waitForTimeout(500);
    п.проверить(!(await п.есть('экран-буква-алифбы')), 'n=29 — не маршрут');
    await п.безПроблем('ru: нет микрофона, запросов к серверу, ошибок, CSP', api);
    await контекст.close();
  }

  // ── 6. Языки ──
  console.log('\n══ Әліппе: kk, en, ar ══');
  for (const язык of ['kk', 'en', 'ar']) {
    const { контекст, стр, проблемы, api } = await новаяСтраница(браузер, база, { язык });
    const п = помощники(стр, проблемы, язык);
    await стр.goto(адрес('#/alifba'));
    await п.экран('экран-алифба', '#/alifba');
    await п.э('алифба-буква-ya').waitFor({ timeout: 15000 });
    п.проверить((await п.h1()) === 'Әліппе' && (await п.сырой('алифба-подзаголовок')) === ПОДПИСИ[язык], `${язык}: «Әліппе» и «${ПОДПИСИ[язык]}»`);
    if (язык === 'ar') п.проверить((await стр.evaluate(() => document.documentElement.dir)) === 'rtl', 'ar: dir=rtl');
    await стр.goto(адрес('#/alifba/letter?n=2'));
    await п.экран('экран-буква-алифбы', '#/alifba/letter?n=2');
    await п.э('алифба-название').waitFor({ timeout: 15000 });
    const ра = все.find((б) => б.id === 'ra');
    const название = язык === 'ar' ? 'رَاء' : ра.название[язык];
    п.проверить((await п.сырой('алифба-название')) === название, `${язык}: название «ра» — ${название}`);
    await п.безПроблем(`${язык}: нет ошибок`, api);
    await контекст.close();
  }

  // ── 7. 360×640 ──
  console.log('\n══ Әліппе: 360×640 — без горизонтальной прокрутки ══');
  {
    const { контекст, стр, проблемы, api } = await новаяСтраница(браузер, база, { ширина: 360, высота: 640 });
    const п = помощники(стр, проблемы, '360');
    await стр.goto(адрес('#/alifba'));
    await п.экран('экран-алифба', '#/alifba');
    await п.э('алифба-буква-ya').waitFor({ timeout: 15000 });
    await п.безГоризонтальнойПрокрутки('#/alifba');
    await стр.goto(адрес('#/alifba/letter?n=20'));
    await п.экран('экран-буква-алифбы', '#/alifba/letter?n=20');
    await п.э('алифба-знак').waitFor({ timeout: 15000 });
    await п.безГоризонтальнойПрокрутки('буква № 20');
    await п.безПроблем('360: нет ошибок', api);
    await контекст.close();
  }
  return проверок;
}

// Запуск напрямую.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { chromium } = require('playwright');
  const сервер = await запуститьСервер({ порт: 0 });
  const браузер = await chromium.launch();
  try {
    const н = await алифбаСквозной(браузер, сервер.адрес);
    console.log(`\nOK: «Әліппе» — ${н} проверок`);
  } catch (е) {
    console.error('\n' + (е?.stack ?? е));
    process.exitCode = 1;
  } finally {
    await браузер.close();
    await сервер.закрыть();
  }
}
