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
 *   7. 360×640: нет горизонтальной прокрутки (путь, буква и тренажёр);
 *   8. тренажёр (владелец 01.12.2026: план 17, этап 1): шаг «ба» → «Тренажёр» → #/alifba/train?n=8: фокусный экран без
 *      меню, «Черновик», «Задание 1 из N» (10–15), повтор знакомой буквы с меткой «Повторяем»; все задания проходятся
 *      (найди, сёстры, буква в слове, где стоит форма, собери слог, обведи, скажи вслух, чья форма); на первом «найди» —
 *      три неудачи: «Давай ещё раз вместе» → подсветка → ответ и «Дальше»; обводка: мимо — «Давай ещё раз вместе» и
 *      образец поверх, по букве — «Машаллах! Получилось»; «Скажи вслух»: запись и «Сказал» — без запросов к /api и без
 *      отправки (нет запросов кроме GET своих файлов), схема махраджа; буква в слове подсвечена, а соединение букв не
 *      порвано (ширина слова с подсветкой = без неё); слов «ошибка» и «неверно» на экране нет; итог («Что получилось»,
 *      «Что повторим: … — завтра»), «Карточка для родителя» (2 вопроса, «найди дома / из фасоли»), «Готово» → шаг буквы
 *      «пройдена»; на устройстве — aiustaz:alifba.trainer.v1 (ba: ступень 0, срок завтра), aiustaz:alifba.v1 — ba;
 *      шаг буквы: схема махраджа и «В словах» с подсвеченной буквой;
 *   9. «завтра» (подмена времени +1 день): путь — «На повтор сегодня: ب ба…» → «Повторить буквы» → #/alifba/train —
 *      только повтор (метка у каждого задания), всё верно → «ба — через 3 дн.», ступень 1; kk/en/ar — заголовок тренажёра;
 * и всё время: нет запросов к /api/ и на другие адреса, нет ошибок в консоли, исключений, нарушений CSP, чужих ключей
 * localStorage; микрофон — только в «Скажи вслух» тренажёра (вне его getUserMedia не вызывается).
 * Снимки (E2E_SHOTS=<папка>): alifba-home.png, alifba-path.png, alifba-letter.png, alifba-game.png, trainer-*.png
 * (найди, сёстры, слово, форма, слог, обводка, скажи, итог, карточка родителю, повтор на пути) — 390×844.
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
const ЗАГОЛОВКИ = { ru: 'Алфавит', kk: 'Әліппе', en: 'Alphabet', ar: 'الحروف' };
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
    п.проверить((await п.сырой('главная-раздел-алифба'))?.includes('Алфавит'), 'главная: плитка «Алфавит» (ru; владелец 01.12.2026: на каждом языке своё название)');
    await п.снимок('alifba-home');
    await п.э('главная-раздел-алифба').click();
    await п.экран('экран-алифба', '#/alifba');
    await п.э('алифба-буква-ya').waitFor({ timeout: 15000 });
    п.проверить((await п.h1()) === 'Алфавит', 'заголовок «Алфавит»');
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
    п.проверить((await п.h1()) === ЗАГОЛОВКИ[язык] && (await п.сырой('алифба-подзаголовок')) === ПОДПИСИ[язык], `${язык}: «Әліппе» и «${ПОДПИСИ[язык]}»`);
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
    await стр.goto(адрес('#/alifba/train?n=20'));
    await п.экран('экран-тренажёр', '#/alifba/train?n=20');
    await п.э('тренажёр-вопрос').waitFor({ timeout: 15000 });
    await п.безГоризонтальнойПрокрутки('тренажёр № 20');
    await п.безПроблем('360: нет ошибок', api);
    await контекст.close();
  }

  проверок += await тренажёрСквозной(браузер, база, адрес, буквы);
  return проверок;
}

// ───────────────────────── 8–9. Тренажёр ─────────────────────────

const ЗАПРЕТНЫЕ = /ошибк|неверн/i;

/** Обвести букву на холсте: строки чернил бледной подложки (до первой линии) — короткими штрихами мыши. */
async function обвестиПоБукве(стр) {
  const холст = стр.getByTestId('обводка-холст').first();
  await холст.scrollIntoViewIfNeeded();
  await стр.waitForTimeout(300); // шрифт и подложка
  const { отрезки, рамка } = await стр.evaluate(() => {
    const к = document.querySelector('[data-testid="обводка-холст"]');
    const р = к.getBoundingClientRect();
    const м = к.width / р.width;
    const д = к.getContext('2d').getImageData(0, 0, к.width, к.height).data;
    const отрезки = [];
    for (let y = 2; y < р.height; y += 6) {
      let начало = null;
      let последний = null;
      for (let x = 0; x < р.width; x += 2) {
        const чернила = д[(Math.round(y * м) * к.width + Math.round(x * м)) * 4 + 3] > 20;
        if (чернила) {
          if (начало === null) начало = x;
          последний = x;
        } else if (начало !== null && x - последний > 6) {
          отрезки.push([начало, последний, y]);
          начало = null;
        }
      }
      if (начало !== null) отрезки.push([начало, последний, y]);
    }
    return { отрезки, рамка: { x: р.left, y: р.top } };
  });
  for (const [x1, x2, y] of отрезки) {
    await стр.mouse.move(рамка.x + x1, рамка.y + y);
    await стр.mouse.down();
    await стр.mouse.move(рамка.x + x2, рамка.y + y, { steps: Math.max(1, Math.round((x2 - x1) / 8)) });
    await стр.mouse.up();
  }
  return отрезки.length;
}

async function тренажёрСквозной(браузер, база, адрес, буквы) {
  let н = 0;
  console.log('\n══ Әліппе: тренажёр «ба» (ru, 390×844) ══');
  const { контекст, стр, проблемы, api } = await новаяСтраница(браузер, база);
  const п = помощники(стр, проблемы, 'тренажёр');
  const проверить = (у, что) => {
    н += 1;
    п.проверить(у, что);
    проверок -= 1; // считает п.проверить; здесь — свой счёт
  };
  const неGet = [];
  стр.on('request', (з) => {
    if (з.method() !== 'GET') неGet.push(з.method() + ' ' + з.url());
  });
  const безСловОшибки = async (где) => {
    const текст = await стр.evaluate(() => document.body.innerText);
    if (ЗАПРЕТНЫЕ.test(текст)) проблемы.push(`${где}: на экране «ошибка/неверно»: ${текст.match(ЗАПРЕТНЫЕ)[0]}`);
  };
  const номерБа = буквы.findIndex((б) => б.id === 'ba') + 1;
  // Знакомые буквы — для разминки и «вперемешку».
  await стр.goto(адрес('#/'));
  await стр.evaluate(() => localStorage.setItem('aiustaz:alifba.v1', JSON.stringify({ в: 1, пройдено: ['alif', 'ra', 'zay', 'mim'] })));

  // Шаг буквы: схема махраджа, слова с подсвеченной буквой, блок «Тренажёр».
  await стр.goto(адрес('#/alifba/letter?n=' + номерБа));
  await п.экран('экран-буква-алифбы', '#/alifba/letter?n=' + номерБа);
  await п.э('алифба-тренажёр').waitFor({ timeout: 15000 });
  await п.э('алифба-махрадж-схема-рисунок').waitFor({ timeout: 15000 });
  проверить((await стр.getByTestId('алифба-махрадж-схема-рисунок').first().getAttribute('src'))?.startsWith('/makharij/mx-'), 'шаг буквы: схема махраджа «откуда звук» — готовая схема /makharij/');
  проверить((await п.сырой('алифба-махрадж'))?.includes('Откуда звук: махрадж №'), 'подпись «Откуда звук: махрадж № …»');
  проверить(await п.есть('алифба-слово-0-буква'), '«В словах»: буква подсвечена в слове');
  const соединение = await стр.evaluate(() =>
    [...document.querySelectorAll('[data-testid^="алифба-слово-"]')]
      .filter((е) => !е.getAttribute('data-testid').endsWith('-буква'))
      .map((е) => {
        const копия = е.cloneNode(false);
        копия.textContent = е.textContent.replaceAll('\u200d', '');
        е.parentNode.appendChild(копия);
        const с = е.getBoundingClientRect().width;
        const без = копия.getBoundingClientRect().width;
        копия.remove();
        return [е.textContent.replaceAll('\u200d', ''), Math.round(с * 10) / 10, Math.round(без * 10) / 10];
      }),
  );
  проверить(соединение.length >= 2 && соединение.every(([, с, без]) => Math.abs(с - без) <= 1.5), `подсветка не рвёт соединение букв (ширина с подсветкой = без): ${соединение.map((с) => с.join(' ')).join('; ')}`);
  await п.э('алифба-слова').scrollIntoViewIfNeeded();
  await п.снимок('trainer-letter-words');
  await п.э('алифба-в-тренажёр').scrollIntoViewIfNeeded();
  await п.э('алифба-в-тренажёр').click();
  await п.экран('экран-тренажёр', '#/alifba/train?n=' + номерБа);
  await п.э('тренажёр-вопрос').waitFor({ timeout: 15000 });
  проверить(!(await п.есть('нижнее-меню')), 'тренажёр — фокусный экран, без нижнего меню');
  проверить(await п.есть('тренажёр-черновик'), 'плашка «Черновик»');
  const всего = Number((await п.сырой('тренажёр-позиция')).match(/из (\d+)/)[1]);
  проверить(всего >= 10 && всего <= 15 && (await п.сырой('тренажёр-позиция')) === `Задание 1 из ${всего}`, `«Задание 1 из ${всего}» (10–15)`);

  const виды = [];
  let неудачиПоказаны = false;
  let обводкаМимо = false;
  const снято = new Set();
  for (let i = 0; i < всего; i++) {
    await стр.waitForFunction((т) => document.querySelector('[data-testid="тренажёр-позиция"]')?.textContent === т, `Задание ${i + 1} из ${всего}`, { timeout: 10000 });
    const id = await стр.evaluate(() => document.querySelector('[data-testid^="тренажёр-задание:"]')?.getAttribute('data-testid'));
    const [, тип, буква, ответ] = id.split(':');
    const повтор = await п.есть('тренажёр-повтор-метка');
    виды.push(тип + (повтор ? '*' : '') + ':' + буква);
    await безСловОшибки(тип);
    const снять = async (имя) => {
      if (снято.has(имя)) return;
      снято.add(имя);
      await п.снимок(имя);
    };
    if ((тип === 'найди' || тип === 'сёстры' || тип === 'чья-форма' || тип === 'в-слове') && !неудачиПоказаны && тип === 'найди' && !повтор) {
      // Три неудачи подряд: «Давай ещё раз вместе» (что выбрано) → подсветка → ответ.
      неудачиПоказаны = true;
      const неверные = await стр.evaluate((б) => [...document.querySelectorAll('[data-testid^="тренажёр-вариант-"]')].map((е) => е.getAttribute('data-testid').replace('тренажёр-вариант-', '')).filter((х) => х !== б), буква);
      await п.э('тренажёр-вариант-' + неверные[0]).click();
      await п.э('тренажёр-отклик-вместе').waitFor({ timeout: 5000 });
      проверить((await п.сырой('тренажёр-отклик'))?.startsWith('Давай ещё раз вместе. Это «'), '1-я неудача: «Давай ещё раз вместе. Это „…“.»');
      проверить(!(await п.есть('тренажёр-дальше')) && (await п.есть('тренажёр-пропустить')), 'после 1-й — «Дальше» нет, «Пропустить» есть');
      await снять('trainer-again');
      await п.э('тренажёр-вариант-' + неверные[1]).click();
      await стр.waitForFunction(() => document.querySelector('[data-testid="тренажёр-отклик"]')?.textContent?.includes('подсвеченную'), null, { timeout: 5000 });
      проверить(true, '2-я неудача: «Посмотри на подсвеченную.»');
      await п.э('тренажёр-вариант-' + неверные[2]).click();
      await п.э('тренажёр-отклик-ответ').waitFor({ timeout: 5000 });
      проверить((await п.сырой('тренажёр-отклик'))?.startsWith('Вот она:') && (await п.есть('тренажёр-дальше')), '3-я неудача: ответ («Вот она: …») и «Дальше»');
      await безСловОшибки('после трёх неудач');
      await п.э('тренажёр-дальше').click();
      continue;
    }
    if (тип === 'найди' || тип === 'сёстры' || тип === 'чья-форма' || тип === 'в-слове') {
      if (тип === 'в-слове') {
        проверить(!(await п.есть('тренажёр-слово-буква')), '«буква в слове»: до ответа буква не подсвечена');
        await снять('trainer-word-task');
      } else await снять(тип === 'найди' ? 'trainer-find' : тип === 'сёстры' ? 'trainer-sisters' : 'trainer-whose-form');
      await п.э('тренажёр-вариант-' + буква).click();
      if (тип === 'в-слове') {
        await п.э('тренажёр-слово-буква').waitFor({ timeout: 5000 });
        const [с, без] = await стр.evaluate(() => {
          const е = document.querySelector('[data-testid="тренажёр-слово"]');
          const копия = е.cloneNode(false);
          копия.textContent = е.textContent.replaceAll('\u200d', '');
          е.parentNode.appendChild(копия);
          const р = [е.getBoundingClientRect().width, копия.getBoundingClientRect().width];
          копия.remove();
          return р;
        });
        проверить(Math.abs(с - без) <= 1.5, `«буква в слове»: после ответа буква подсвечена, соединение цело (${с.toFixed(1)} = ${без.toFixed(1)} px)`);
        await снять('trainer-word');
      }
    } else if (тип === 'какая-форма') {
      await снять('trainer-form');
      await п.э('тренажёр-место-' + ответ).click();
    } else if (тип === 'собери') {
      await снять('trainer-build');
      await п.э('тренажёр-огласовка-' + ответ).click();
      await п.э('тренажёр-отклик-получилось').waitFor({ timeout: 5000 });
      const знак = буквы.find((б) => б.id === буква).знак;
      проверить((await п.сырой('тренажёр-слог'))?.startsWith(знак), `«Собери слог»: на букве — огласовка (${await п.сырой('тренажёр-слог')})`);
      await снять('trainer-build-done');
    } else if (тип === 'обведи') {
      await п.э('обводка-холст').waitFor({ timeout: 5000 });
      проверить(!(await п.есть('обводка-готово')) || (await стр.getByTestId('обводка-готово').first().getAttribute('aria-disabled')) === 'true', 'обводка: «Готово» недоступна, пока нет линии');
      if (!обводкаМимо) {
        обводкаМимо = true;
        const р = await стр.getByTestId('обводка-холст').first().boundingBox();
        await стр.mouse.move(р.x + 8, р.y + 6);
        await стр.mouse.down();
        await стр.mouse.move(р.x + р.width - 8, р.y + 6, { steps: 20 });
        await стр.mouse.up();
        await п.э('обводка-готово').click();
        await п.э('тренажёр-отклик-вместе').waitFor({ timeout: 5000 });
        проверить((await п.сырой('тренажёр-отклик')) === 'Давай ещё раз вместе — смотри на образец.', 'обводка мимо буквы → «Давай ещё раз вместе — смотри на образец.» (образец поверх)');
        await снять('trainer-trace-together');
      }
      const штрихов = await обвестиПоБукве(стр);
      await снять('trainer-trace');
      await п.э('обводка-готово').click();
      await п.э('тренажёр-отклик-получилось').waitFor({ timeout: 5000 });
      проверить(true, `обводка по букве (${штрихов} штрихов) → «Машаллах! Получилось»`);
      await снять('trainer-trace-done');
    } else if (тип === 'скажи') {
      await п.э('тренажёр-махрадж-схема-рисунок').waitFor({ timeout: 10000 });
      проверить(true, '«Скажи вслух»: схема махраджа рядом');
      const доМикрофона = api.length;
      await п.э('запись-начать').click();
      await п.э('запись-стоп').waitFor({ timeout: 10000 });
      await стр.waitForTimeout(800);
      await п.э('запись-стоп').click();
      await п.э('запись-слушать').waitFor({ timeout: 10000 });
      await снять('trainer-say');
      проверить((await стр.evaluate(() => window.__микрофон)) >= 1, '«Скажи вслух»: запись себя (микрофон — по нажатию)');
      проверить(api.length === доМикрофона && неGet.length === 0, '«Скажи вслух»: запись никуда не отправлена (нет /api и нет запросов кроме GET)');
      проверить(!(await п.есть('проверка-голосом')) && !(await стр.getByText('Проверить', { exact: true }).count()), 'без проверки ИИ: кнопки «Проверить» нет');
      await стр.evaluate(() => (window.__микрофон = 0));
      await п.э('тренажёр-сказал').click();
      continue;
    }
    await п.э('тренажёр-отклик-получилось').waitFor({ timeout: 5000 });
    проверить((await п.сырой('тренажёр-отклик'))?.startsWith('Машаллах! Получилось'), `${тип}: «Машаллах! Получилось»`);
    await п.э('тренажёр-дальше').click();
  }
  console.log('    задания: ' + виды.join(' '));
  проверить(['найди', 'сёстры', 'в-слове', 'какая-форма', 'собери', 'обведи', 'скажи'].every((т) => виды.some((в) => в.startsWith(т))), 'типы: найди, сёстры, буква в слове, где форма, собери, обведи, скажи');
  проверить(виды.some((в) => в.includes('*')) && виды[0].includes('*'), 'первое — повтор знакомой буквы (метка «Повторяем»)');

  // Итог.
  await п.э('тренажёр-итог').waitFor({ timeout: 10000 });
  await безСловОшибки('итог');
  проверить(await п.есть('тренажёр-итог-ba'), 'итог: «Что получилось» — ба');
  проверить((await п.сырой('тренажёр-повторим-ba')) === 'ب ба — завтра', '«Что повторим: ب ба — завтра»');
  проверить(!(await стр.getByText(/следующ|ещё один уровень/i).count()), 'итог: без «следующий урок / ещё один уровень»');
  await п.снимок('trainer-result');
  await п.снимок('trainer-result-full', true);
  const тр = JSON.parse(await стр.evaluate(() => localStorage.getItem('aiustaz:alifba.trainer.v1')));
  проверить(тр.буквы.ba.ст === 0 && тр.буквы.ba.срок === Date.parse(ВРЕМЯ) + 18 * 3600e3, 'на устройстве: ba — ступень 0, срок завтра (+1 день − 6 ч)');
  проверить(JSON.parse(await стр.evaluate(() => localStorage.getItem('aiustaz:alifba.v1'))).пройдено.includes('ba'), '«ба» отмечена пройденной в «Әліппе»');
  await п.э('тренажёр-к-карточке').click();
  await п.э('тренажёр-карточка').waitFor({ timeout: 5000 });
  проверить((await п.сырой('тренажёр-карточка-вопрос-1'))?.includes('«Покажи мне букву „ба“'), 'карточка: вопрос 1 о букве');
  проверить((await п.сырой('тренажёр-карточка-вопрос-2'))?.includes('точки'), 'карточка: вопрос 2 — сёстры по точкам');
  проверить((await п.сырой('тренажёр-карточка-дома'))?.includes('фасоли'), 'карточка: «найди дома / выложи из фасоли»');
  await п.снимок('trainer-parent');
  await п.снимок('trainer-parent-full', true);
  await п.э('тренажёр-карточка-готово').click();
  await п.экран('экран-буква-алифбы', '#/alifba/letter?n=' + номерБа);
  await п.э('алифба-шаг-пройден').waitFor({ timeout: 5000 });
  проверить(true, '«Готово» → шаг буквы, «Буква пройдена.»');
  await п.безПроблем('тренажёр: нет /api, ошибок, CSP; микрофон — только в «Скажи вслух»', api);

  // 9. Завтра: повтор по расписанию.
  console.log('\n══ Әліппе: тренажёр — повтор на следующий день ══');
  await стр.clock.setFixedTime(new Date(Date.parse(ВРЕМЯ) + 24 * 3600e3));
  await стр.goto(адрес('#/alifba'));
  await стр.reload();
  await п.экран('экран-алифба', '#/alifba');
  await п.э('алифба-на-повтор').waitFor({ timeout: 15000 });
  проверить((await п.сырой('алифба-на-повтор-буквы'))?.startsWith('На повтор сегодня:') && (await п.сырой('алифба-на-повтор-буквы')).includes('ب ба'), `путь: «${await п.сырой('алифба-на-повтор-буквы')}»`);
  await п.снимок('trainer-review-path');
  await п.э('алифба-к-повтору').click();
  await п.экран('экран-тренажёр', '#/alifba/train');
  await п.э('тренажёр-вопрос').waitFor({ timeout: 15000 });
  const всегоП = Number((await п.сырой('тренажёр-позиция')).match(/из (\d+)/)[1]);
  for (let i = 0; i < всегоП; i++) {
    await стр.waitForFunction((т) => document.querySelector('[data-testid="тренажёр-позиция"]')?.textContent === т, `Задание ${i + 1} из ${всегоП}`, { timeout: 10000 });
    проверить(await п.есть('тренажёр-повтор-метка'), `повтор ${i + 1}/${всегоП}: метка «Повторяем»`);
    const [, тип, буква, ответ] = (await стр.evaluate(() => document.querySelector('[data-testid^="тренажёр-задание:"]').getAttribute('data-testid'))).split(':');
    if (тип === 'какая-форма') await п.э('тренажёр-место-' + ответ).click();
    else if (тип === 'собери') await п.э('тренажёр-огласовка-' + ответ).click();
    else await п.э('тренажёр-вариант-' + буква).click();
    await п.э('тренажёр-отклик-получилось').waitFor({ timeout: 5000 });
    await п.э('тренажёр-дальше').click();
  }
  await п.э('тренажёр-итог').waitFor({ timeout: 10000 });
  проверить((await п.сырой('тренажёр-повторим-ba')) === 'ب ба — через 3 дн.', '«ба» в срок без ошибок — «через 3 дн.»');
  const тр2 = JSON.parse(await стр.evaluate(() => localStorage.getItem('aiustaz:alifba.trainer.v1')));
  проверить(тр2.буквы.ba.ст === 1, 'на устройстве: ba — ступень 1');
  await п.безПроблем('повтор: нет /api, ошибок, CSP', api);
  проверить(неGet.length === 0, 'нет запросов, кроме GET своих файлов: ' + неGet.join(', '));
  await контекст.close();

  // Языки тренажёра.
  for (const [язык, заголовок] of [['kk', 'Жаттықтырғыш'], ['en', 'Practice'], ['ar', 'التمرين']]) {
    const { контекст, стр, проблемы, api } = await новаяСтраница(браузер, база, { язык });
    const п = помощники(стр, проблемы, 'тренажёр ' + язык);
    await стр.goto(адрес('#/alifba/train?n=2'));
    await п.экран('экран-тренажёр', '#/alifba/train?n=2');
    await п.э('тренажёр-вопрос').waitFor({ timeout: 15000 });
    проверить((await п.h1()) === заголовок, `${язык}: заголовок «${заголовок}»`);
    await п.безПроблем(`тренажёр ${язык}: нет ошибок`, api);
    await контекст.close();
  }
  return н;
}

// Запуск напрямую.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { chromium } = require('playwright');
  const сервер = await запуститьСервер({ порт: 0 });
  const браузер = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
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
