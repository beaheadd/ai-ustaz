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
 *   6. языки: kk, uz, en, ar — заголовок экрана, document.title и плитка главной на языке (kk «Араб әліппесі», uz «Arab
 *      alifbosi» — владелец 01.12.2026: «Да, переименуй раздел тоже»), подпись (kk «28 әріп · Тәжуидке дейін», en «Arabic
 *      alphabet»), ar — dir=rtl;
 *   7. 360×640: нет горизонтальной прокрутки (путь, буква и тренажёр);
 *  7а. вертикальный видеоурок (владелец 01.12.2026: «Делай вертикальный блок видео на сайте»; список роликов —
 *      тестовый, alifba/video.ts КЛЮЧ_ТЕСТА_ВИДЕО, по умолчанию пустой — тест не зависит от content/alifba/videos.json):
 *      390×844 — 9:16 ± 2 %, не выше 70 % окна, по центру; постер на языке, длительность, ▶; до нажатия у <video> нет src
 *      и запросов к .mp4 нет; нажатие → play() (подделка) с 720p, controls, «На весь экран» → requestFullscreen; конец
 *      ролика → «Перейти к заданиям» (#/alifba/train?n=1) и aiustaz:alifba.video.v1 = [alif]; ролика на языке нет — у ru
 *      вертикальная заглушка ≈ 40 % окна; kk — свой ролик, нет kk — русский и «Бейне орыс тілінде»; en на 3g — 480p
 *      и «Video in Russian»; 1280×800 — 9:16, ≤ 70vh, по центру колонки; 360×640 — без горизонтальной прокрутки;
 *  7б. настоящие ролики content/alifba/videos.json (владелец 02.12.2026, финальные уроки 1 — алиф и 2 — ра и сукун: ru, kk,
 *      uz, en, tr, id, ur, bn) через облегчённую
 *      копию alifba/videos.generated.json: на каждом из 8 языков — свой постер и play() со своим 720p, без подписи
 *      «Видео на …»; ar (своего ролика нет) — русский ролик с подписью; конец ролика → «Перейти к заданиям» сразу под плеером; YouTube
 *      нигде (владелец 02.12.2026: «Нам не нужно людей отправлять наоборот на YouTube… Там не должно быть такой
 *      кнопки»): ни ссылок, ни iframe, ни слова «YouTube» на шаге алифа, ни запросов к youtube;
 *   8. тренажёр (владелец 01.12.2026: план 17, этап 1): шаг «ба» → блок «Задания» → «Перейти к заданиям» →
 *      #/alifba/train?n=8: фокусный экран «Задания» без меню (владелец 02.12.2026: «Жаттықтырғыш деген маған ұнап тұрған
 *      жоқ. Это не тренажер» — слов «Тренажёр» / «Жаттықтырғыш» на экранах раздела нет), «Черновик», «Задание 1 из N» (10–15), повтор знакомой буквы с меткой «Повторяем»; все задания проходятся
 *      (найди, сёстры, буква в слове, где стоит форма, собери слог, обведи, скажи вслух, чья форма); на первом «найди» —
 *      три неудачи: «Давай ещё раз вместе» → подсветка → ответ и «Дальше»; обводка: мимо — «Давай ещё раз вместе» и
 *      образец поверх, по букве — «Машаллах! Получилось»; «Скажи вслух»: запись и «Сказал» — без запросов к /api и без
 *      отправки (нет запросов кроме GET своих файлов), схема махраджа; буква в слове подсвечена, а соединение букв не
 *      порвано (ширина слова с подсветкой = без неё); слов «ошибка» и «неверно» на экране нет; итог («Что получилось»,
 *      «Что повторим: … — завтра»), «Карточка для родителя» (2 вопроса, «найди дома / из фасоли»), «Готово» → шаг буквы
 *      «пройдена»; на устройстве — aiustaz:alifba.trainer.v1 (ba: ступень 0, срок завтра), aiustaz:alifba.v1 — ba;
 *      шаг буквы: схема махраджа и «В словах» с подсвеченной буквой;
 *   9. «завтра» (подмена времени +1 день): путь — «На повтор сегодня: ب ба…» → «Повторить буквы» → #/alifba/train —
 *      только повтор (метка у каждого задания), всё верно → «ба — через 3 дн.», ступень 1; kk/en/ar — заголовок «Тапсырмалар» / «Tasks» /
 *      «المهام»; kk — шаг буквы: блок «Тапсырмалар» и кнопка «Тапсырмаларға өту»;
 *  10. короткие ссылки для описаний на YouTube (владелец 02.12.2026; scripts/short-links.mjs) — НОВЫЙ человек (пустой
 *      localStorage): /a/1/en.html → английский интерфейс, сразу «Tasks» буквы 1 (#/alifba/train?n=1), без онбординга,
 *      адрес без lang и utm, язык сохранён (прогресс en, отметка aiustaz:lang-link.v1); потом главная — онбординг (он был
 *      отложен); /a/2/kk.html → «Тапсырмалар» буквы 2; /a/1/bn.html → «কাজ»; /?lang=xx — язык не меняется (ru телефона),
 *      lang из адреса убран;
 * и всё время: нет запросов к /api/ и на другие адреса, нет ошибок в консоли, исключений, нарушений CSP, чужих ключей
 * localStorage; микрофон — только в «Скажи вслух» тренажёра (вне его getUserMedia не вызывается).
 * Снимки (E2E_SHOTS=<папка>): alifba-home.png, alifba-path.png, alifba-letter.png, alifba-game.png, video-390.png,
 * video-390-playing.png, video-390-ended.png, video-placeholder-390.png, video-1280.png (1280×800), alif-ru.png,
 * alif-kk.png (настоящие ролики, 390×844), trainer-*.png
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
// Владелец 01.12.2026: «Да, переименуй раздел тоже» — kk «Араб әліппесі» (было «Әліппе»), uz «Arab alifbosi» (было
// «Alifbo»); подпись kk/uz не повторяет название — «28 әріп · Тәжуидке дейін» / «28 ta harf · Tajviddan oldin».
const ЗАГОЛОВКИ = { ru: 'Алфавит', kk: 'Араб әліппесі', uz: 'Arab alifbosi', en: 'Alphabet', ar: 'الحروف' };
const ПОДПИСИ = { ru: 'Арабский алфавит', kk: '28 әріп · Тәжуидке дейін', uz: '28 ta harf · Tajviddan oldin', en: 'Arabic alphabet', ar: 'الحروف العربية' };

let проверок = 0;
const ПОСТЕР = fs.readFileSync(path.join(корень, 'scripts', 'fixtures', 'alifba-poster.jpg'));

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
  const в = await import('../src/alifba/video.ts');
  const А = '/aiustaz-media/alifba/';
  const видео = в.проверитьВидео({
    alif: { ru: { src: А + 'alif-ru.0123abcd.mp4', src480: А + 'alif-ru-480.4567cdef.mp4', poster: А + 'alif-ru.89abcdef.jpg', длительность: 135, sha256: 'x' }, kk: { src: 'https://youtube.com/x.mp4' }, xx: { src: А + 'alif-xx.mp4' } },
    ba: { kk: { src: А + 'ba-kk.mp4', src480: 'https://cdn.example/ba.mp4', poster: 'javascript:alert(1)', длительность: 99999 } },
    ta: { ru: { src: '/aiustaz-media/../etc/passwd.mp4' } },
    xx: { ru: { src: 'media/xx.mp4' } },
    ra: { src: 'media/alifba/ra.webm' },
  });
  проверить(
    JSON.stringify(видео) ===
      JSON.stringify({
        alif: { ru: { src: А + 'alif-ru.0123abcd.mp4', src480: А + 'alif-ru-480.4567cdef.mp4', poster: А + 'alif-ru.89abcdef.jpg', длительность: 135 } },
        ba: { kk: { src: А + 'ba-kk.mp4', src480: null, poster: null, длительность: null } },
      }),
    'видео: { буква: { язык: файл } } — только свои mp4/webm и постеры, без «..», чужих хостов, неизвестных букв и языков',
  );
  проверить(в.выбратьВидео(видео.alif, 'ru')?.язык === 'ru' && в.выбратьВидео(видео.alif, 'ru')?.другойЯзык === false, 'выбор: ru → ru');
  проверить(в.выбратьВидео(видео.alif, 'kk')?.язык === 'ru' && в.выбратьВидео(видео.alif, 'kk')?.другойЯзык === true, 'выбор: kk без дубляжа → русский оригинал с подписью');
  проверить(в.выбратьВидео(видео.ba, 'kk')?.язык === 'kk' && в.выбратьВидео(видео.ba, 'ru') === null && в.выбратьВидео(undefined, 'ru') === null, 'выбор: есть только kk — ru получает заглушку; нет роликов — заглушка');
  const ф = видео.alif.ru;
  проверить(
    в.адресВидео(ф, null) === ф.src && в.адресВидео(ф, { effectiveType: '4g' }) === ф.src && в.адресВидео(ф, { saveData: true, effectiveType: '4g' }) === ф.src480 &&
      ['slow-2g', '2g', '3g'].every((т) => в.адресВидео(ф, { effectiveType: т }) === ф.src480) && в.адресВидео(видео.ba.kk, { saveData: true }) === видео.ba.kk.src,
    'качество: 480p — только при saveData или 2g/3g и если файл есть, иначе 720p',
  );
  проверить(в.длительностьТекстом(135) === '2:15' && в.длительностьТекстом(59) === '0:59', 'длительность: 2:15');
  проверить(в.отметитьДосмотрено(в.проверитьДосмотрено(['ba', 'чужое', 'ba', 3]), 'alif').join() === 'ba,alif' && в.проверитьДосмотрено(null).length === 0, '«досмотрел»: только id букв, без повторов');
  const видеоДанные = JSON.parse(fs.readFileSync(path.join(корень, '..', 'content', 'alifba', 'videos.json'), 'utf8'));
  проверить(
    Object.entries(видеоДанные).every(([id, я]) => Object.keys(я).length === Object.keys(в.проверитьВидео(видеоДанные)[id] ?? {}).length),
    'content/alifba/videos.json: все записи проходят проверку',
  );
  {
    const копия = fs.readFileSync(path.join(корень, 'src', 'alifba', 'videos.generated.json'), 'utf8');
    const к = JSON.parse(копия);
    проверить(
      !/youtube|sha256|байт/i.test(копия) &&
        Object.entries(видеоДанные).every(([id, я]) => Object.entries(я).every(([язык, з]) => к[id]?.[язык]?.src === з.src && к[id][язык].poster === з.poster && к[id][язык].src480 === з.src480)),
      'alifba/videos.generated.json: те же src, src480, poster; без youtube, sha256 и «байт»',
    );
  }
  const п = д.отметитьПройдено(д.отметитьПройдено(д.проверитьПрогресс({ пройдено: ['ra', 'чужое', 7] }), 'ba'), 'ba');
  проверить(п.пройдено.join() === 'ra,ba' && д.проверитьПрогресс(null).пройдено.length === 0, 'прогресс: только id букв, без повторов');
  проверить(д.названиеБуквы(ба, 'ar') === 'بَاء' && д.названиеБуквы(ба, 'tr') === 'ba' && д.названиеБуквы(ба, 'kk') === 'бә', 'названия: ar — арабское, tr — en, kk — своё');
}

async function новаяСтраница(браузер, база, { ширина = 390, высота = 844, язык = 'ru', видео = {}, связь = null, компьютер = false, своиВидео = false } = {}) {
  const экран = компьютер ? { viewport: { width: ширина, height: высота }, deviceScaleFactor: 1 } : ТЕЛЕФОН(ширина, высота);
  const контекст = await браузер.newContext({ ...экран, locale: 'ru-RU', timezoneId: 'Asia/Almaty', colorScheme: 'light' });
  await контекст.addInitScript(
    ({ прогресс, видео, связь }) => {
      // Видеоуроки: список роликов — тестовый (только localhost, alifba/video.ts КЛЮЧ_ТЕСТА_ВИДЕО); play() и «на весь
      // экран» — подделка со счётчиком (файлов роликов в тесте нет); сеть — подделка navigator.connection.
      // видео = null — список не подменяется: настоящие ролики из сборки (alifba/videos.generated.json).
      window.__play = [];
      window.__полныйЭкран = 0;
      {
        if (видео && location.protocol.startsWith('http')) localStorage.setItem('aiustaz:alifba-videos-test', JSON.stringify(видео));
        HTMLMediaElement.prototype.play = function () {
          window.__play.push(this.getAttribute('src'));
          return Promise.resolve();
        };
        HTMLVideoElement.prototype.requestFullscreen = function () {
          window.__полныйЭкран += 1;
          return Promise.resolve();
        };
      }
      if (связь) Object.defineProperty(Navigator.prototype, 'connection', { configurable: true, get: () => связь });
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
    { прогресс: ПРОГРЕСС(язык), видео: своиВидео ? null : видео, связь },
  );
  const стр = await контекст.newPage();
  await стр.clock.setFixedTime(new Date(ВРЕМЯ));
  const проблемы = [];
  const api = [];
  const медиа = [];
  стр.on('request', (з) => {
    const u = з.url();
    if (!u.startsWith(база + '/') && !u.startsWith('data:') && !u.startsWith('blob:')) проблемы.push('запрос на другой адрес: ' + u);
    if (u.startsWith(база + '/api/')) api.push(з.method() + ' ' + u.slice(база.length));
    if (u.startsWith(база + '/aiustaz-media/')) медиа.push(u.slice(база.length));
  });
  // Свой /aiustaz-media/ (nginx aiustaz.pro): постер — тестовая картинка 9:16, ролик — пустой ответ (play() подделан).
  await стр.route(/\/aiustaz-media\//, (м) =>
    м.fulfill(/\.(jpg|webp)$/.test(м.request().url()) ? { status: 200, contentType: 'image/jpeg', body: ПОСТЕР } : { status: 200, contentType: 'video/mp4', body: Buffer.alloc(0) }),
  );
  стр.on('console', (с) => {
    if (с.type() === 'error') проблемы.push('ошибка в консоли: ' + с.text());
  });
  стр.on('pageerror', (о) => проблемы.push('исключение на странице: ' + о.message));
  return { контекст, стр, проблемы, api, медиа };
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
    // Владелец 04.12.2026: «буква 2 из 28… перенеси на верхнюю шапку с правой стороны».
    п.проверить(
      (await п.сырой('алифба-позиция')) === '1/28' &&
        (await стр.getByTestId('алифба-позиция').first().getAttribute('aria-label')) === 'Буква 1 из 28' &&
        (await стр.evaluate(() => !!document.querySelector('[role="banner"] [data-testid="алифба-позиция"]') && !!document.querySelector('[role="banner"] [data-testid="алифба-след"]'))),
      '«‹ 1/28 ›» — в шапке справа, диктору — «Буква 1 из 28»',
    );
    п.проверить((await п.сырой('алифба-знак')) === 'ا' && (await п.сырой('алифба-название')) === 'алиф', 'алиф: знак и название');
    п.проверить((await п.сырой('алифба-видео-скоро')) === 'Видеоурок скоро' && (await стр.locator('video').count()) === 0, 'видео: «Видеоурок скоро», ролика нет');
    {
      const з = await замерВидео(стр);
      п.проверить(з.в > з.ш * 1.6 && з.в <= з.окно * 0.45, `заглушка вертикальная, ≈ 40 % окна (${Math.round(з.ш)}×${Math.round(з.в)})`);
    }
    {
      // «Черновик» (правило 11) — мелкой строкой в самом низу; под видео — «Урок ниже ↓» (владелец 04.12.2026).
      const м = await стр.evaluate(() => {
        const ч = document.querySelector('[data-testid="алифба-черновик"]')?.getBoundingClientRect();
        const с = document.querySelector('[data-testid="алифба-к-списку"]')?.getBoundingClientRect();
        const в = document.querySelector('[data-testid="алифба-видео-рамка"]')?.getBoundingClientRect();
        const к = document.querySelector('[data-testid="алифба-к-уроку"]')?.getBoundingClientRect();
        return { ч: ч?.top ?? -1, с: с?.bottom ?? 1e9, в: в?.bottom ?? 1e9, к: к?.top ?? -1 };
      });
      п.проверить(м.ч >= м.с, 'шаг буквы: «Черновик» — в самом низу, под «Все буквы»');
      п.проверить(м.к >= м.в && м.к - м.в <= 120 && (await п.сырой('алифба-к-уроку'))?.trim() === 'Урок ниже ↓', 'под видео — «Урок ниже ↓»');
      await п.э('алифба-к-уроку').click();
      let верх = 1e9;
      for (let i = 0; i < 30 && !(верх >= -2 && верх <= 60); i++) {
        await стр.waitForTimeout(100);
        верх = await стр.evaluate(() => document.querySelector('[data-testid="алифба-урок"]').getBoundingClientRect().top - document.querySelector('[role="banner"]').getBoundingClientRect().bottom);
      }
      п.проверить(верх >= -2 && верх <= 60, `«Урок ниже ↓» — урок сразу под шапкой (${Math.round(верх)} px)`);
      await стр.evaluate(() => document.querySelectorAll('div').forEach((э) => { if (э.scrollTop > 0) э.scrollTop = 0; }));
    }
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
  console.log('\n══ Әліппе: kk, uz, en, ar ══');
  for (const язык of ['kk', 'uz', 'en', 'ar']) {
    const { контекст, стр, проблемы, api } = await новаяСтраница(браузер, база, { язык });
    const п = помощники(стр, проблемы, язык);
    await стр.goto(адрес('#/'));
    await п.э('главная-раздел-алифба').waitFor({ timeout: 20000 });
    const плитка = (await п.сырой('главная-раздел-алифба'))?.replace(/\s+/g, ' ').trim();
    п.проверить(плитка === ЗАГОЛОВКИ[язык], `${язык}: плитка главной «${плитка}» = заголовку экрана «${ЗАГОЛОВКИ[язык]}»`);
    await стр.goto(адрес('#/alifba'));
    await п.экран('экран-алифба', '#/alifba');
    await п.э('алифба-буква-ya').waitFor({ timeout: 15000 });
    п.проверить((await п.h1()) === ЗАГОЛОВКИ[язык] && (await п.сырой('алифба-подзаголовок')) === ПОДПИСИ[язык], `${язык}: «${ЗАГОЛОВКИ[язык]}» и «${ПОДПИСИ[язык]}»`);
    п.проверить((await стр.title()) === `${ЗАГОЛОВКИ[язык]} — AI Ustaz`, `${язык}: заголовок вкладки «${await стр.title()}»`);
    if (язык === 'kk' || язык === 'uz') await п.снимок(`alifba-${язык}-390`);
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

  await видеоСквозной(браузер, база, адрес, буквы);
  await короткиеСсылкиСквозной(браузер, база);
  проверок += await тренажёрСквозной(браузер, база, адрес, буквы);
  return проверок;
}

// ───────────────────────── 7а. Вертикальный видеоурок ─────────────────────────

const М = '/aiustaz-media/alifba/';
/** Тестовый список роликов (как пишет tools/alifba/publish_video.py): alif — ru (+480p) и kk, ba — только ru, ta — только kk. */
const ТЕСТ_ВИДЕО = {
  alif: {
    ru: { src: М + 'alif-ru.0a1b2c3d.mp4', src480: М + 'alif-ru-480.4e5f6a7b.mp4', poster: М + 'alif-ru.8c9d0e1f.jpg', длительность: 135 },
    kk: { src: М + 'alif-kk.1a2b3c4d.mp4', poster: М + 'alif-kk.5e6f7a8b.jpg', длительность: 133 },
  },
  ba: { ru: { src: М + 'ba-ru.9c0d1e2f.mp4', poster: М + 'ba-ru.3a4b5c6d.jpg', длительность: 128 } },
  ta: { kk: { src: М + 'ta-kk.7e8f9a0b.mp4', poster: М + 'ta-kk.1c2d3e4f.jpg' } },
};

/** Рамка видео: размеры, центр рамки и колонки, высота окна. */
async function замерВидео(стр) {
  return стр.evaluate(() => {
    const р = document.querySelector('[data-testid="алифба-видео-рамка"]').getBoundingClientRect();
    const к = document.querySelector('[data-testid="алифба-карточка"]').getBoundingClientRect();
    return { ш: р.width, в: р.height, центр: р.left + р.width / 2, центрКолонки: к.left + к.width / 2, ширинаКолонки: к.width, окно: window.innerHeight };
  });
}

async function видеоСквозной(браузер, база, адрес, буквы) {
  const номер = (id) => буквы.findIndex((б) => б.id === id) + 1;
  const ждать = async (п, н) => {
    await п.экран('экран-буква-алифбы', '#/alifba/letter?n=' + н);
    await п.э('алифба-видео').waitFor({ timeout: 15000 });
  };
  const вКадр = (стр) => стр.evaluate(() => document.querySelector('[data-testid="алифба-видео-рамка"]').scrollIntoView({ block: 'center' }));

  console.log('\n══ Әліппе: вертикальный видеоурок 9:16 (ru, 390×844) ══');
  {
    const { контекст, стр, проблемы, api, медиа } = await новаяСтраница(браузер, база, { видео: ТЕСТ_ВИДЕО });
    const п = помощники(стр, проблемы, 'видео ru');
    await стр.goto(адрес('#/alifba/letter?n=1'));
    await ждать(п, 1);
    await п.э('алифба-видео-файл').waitFor({ timeout: 10000 });
    const з = await замерВидео(стр);
    п.проверить(Math.abs(з.ш / з.в - 9 / 16) / (9 / 16) <= 0.02, `9:16 ± 2 % (${Math.round(з.ш)}×${Math.round(з.в)})`);
    п.проверить(з.в <= з.окно * 0.56 + 1, `не выше 56 % окна — снизу видно урок (${Math.round(з.в)} из ${з.окно})`);
    п.проверить(з.ш <= з.ширинаКолонки + 0.5 && Math.abs(з.центр - з.центрКолонки) <= 1.5, `по центру колонки (ширина ${Math.round(з.ш)} из ${Math.round(з.ширинаКолонки)})`);
    const атр = await стр.evaluate(() => {
      const в = document.querySelector('[data-testid="алифба-видео-файл"]');
      return { src: в.getAttribute('src'), poster: в.getAttribute('poster'), preload: в.getAttribute('preload'), playsinline: в.hasAttribute('playsinline'), controls: в.hasAttribute('controls') };
    });
    п.проверить(атр.poster === ТЕСТ_ВИДЕО.alif.ru.poster && атр.src === null && атр.preload === 'none' && атр.playsinline && !атр.controls, 'до нажатия: постер ru, src нет, preload=none, playsinline, без controls');
    п.проверить((await п.сырой('алифба-видео-длительность')) === '2:15' && !(await п.есть('алифба-видео-язык')), 'длительность «2:15»; подписи о языке нет (ролик на языке интерфейса)');
    п.проверить(await п.есть('алифба-видео-смотреть'), 'большая кнопка ▶ по центру');
    await стр.waitForTimeout(600);
    п.проверить(медиа.every((u) => !/\.mp4$/.test(u)) && медиа.includes(ТЕСТ_ВИДЕО.alif.ru.poster), `до нажатия ролик не грузится (запросы: ${медиа.join(', ') || 'нет'})`);
    await вКадр(стр);
    await п.снимок('video-390');
    await п.э('алифба-видео-смотреть').click();
    await стр.waitForFunction(() => window.__play.length > 0, null, { timeout: 5000 });
    п.проверить((await стр.evaluate(() => window.__play)).join() === ТЕСТ_ВИДЕО.alif.ru.src, 'нажатие → play() с 720p (src задан только сейчас)');
    п.проверить(
      (await стр.evaluate(() => document.querySelector('[data-testid="алифба-видео-файл"]').hasAttribute('controls'))) && !(await п.есть('алифба-видео-смотреть')) && (await п.есть('алифба-видео-весь-экран')),
      'после нажатия: controls, ▶ скрыта, есть «На весь экран»',
    );
    await п.э('алифба-видео-весь-экран').click();
    п.проверить((await стр.evaluate(() => window.__полныйЭкран)) === 1, '«На весь экран» → requestFullscreen у видео');
    await вКадр(стр);
    await п.снимок('video-390-playing');
    п.проверить(!(await п.есть('алифба-видео-к-тренажёру')), 'до конца ролика «Перейти к заданиям» нет');
    await стр.evaluate(() => document.querySelector('[data-testid="алифба-видео-файл"]').dispatchEvent(new Event('ended')));
    await п.э('алифба-видео-к-тренажёру').waitFor({ timeout: 5000 });
    п.проверить((await п.сырой('алифба-видео-к-тренажёру'))?.trim() === 'Перейти к заданиям', 'кнопка под видео — «Перейти к заданиям» (владелец 02.12.2026)');
    await стр.waitForFunction(() => (localStorage.getItem('aiustaz:alifba.video.v1') ?? '').includes('alif'), null, { timeout: 5000 });
    п.проверить(JSON.parse(await стр.evaluate(() => localStorage.getItem('aiustaz:alifba.video.v1'))).join() === 'alif', 'досмотрел → «Перейти к заданиям», отметка только на устройстве (aiustaz:alifba.video.v1 = [alif])');
    await стр.evaluate(() => document.querySelector('[data-testid="алифба-видео-к-тренажёру"]').scrollIntoView({ block: 'center' }));
    await п.снимок('video-390-ended');
    await п.э('алифба-видео-к-тренажёру').click();
    await п.экран('экран-тренажёр', '#/alifba/train?n=1');
    п.проверить(true, '«Перейти к заданиям» → #/alifba/train?n=1');

    // ba — ru есть; ta — только kk: у ru — вертикальная заглушка.
    await стр.goto(адрес('#/alifba/letter?n=' + номер('ba')));
    await ждать(п, номер('ba'));
    await п.э('алифба-видео-файл').waitFor({ timeout: 10000 });
    п.проверить((await стр.evaluate(() => document.querySelector('[data-testid="алифба-видео-файл"]').getAttribute('poster'))) === ТЕСТ_ВИДЕО.ba.ru.poster && !(await п.есть('алифба-видео-к-тренажёру')), 'ba: свой постер; «Перейти к заданиям» — только после своего ролика');
    await стр.goto(адрес('#/alifba/letter?n=' + номер('ta')));
    await ждать(п, номер('ta'));
    await п.э('алифба-видео-скоро').waitFor({ timeout: 10000 });
    const з2 = await замерВидео(стр);
    п.проверить(
      (await стр.locator('video').count()) === 0 && з2.в > з2.ш * 1.6 && з2.в <= з2.окно * 0.45 && Math.abs(з2.центр - з2.центрКолонки) <= 1.5,
      `ta (ролик только kk) у ru — вертикальная заглушка «Видеоурок скоро» (${Math.round(з2.ш)}×${Math.round(з2.в)}, ≈ 40 % окна, по центру)`,
    );
    await вКадр(стр);
    await п.снимок('video-placeholder-390');
    п.проверить(медиа.every((u) => !/\.mp4$/.test(u) || u === ТЕСТ_ВИДЕО.alif.ru.src), 'ролики других букв без нажатия не грузились');
    await п.безПроблем('видео ru: нет /api, ошибок, CSP, чужих адресов', api);
    await контекст.close();
  }

  console.log('\n══ Әліппе: видео по языку — kk свой, нет kk — русский с подписью; en на 3g — 480p ══');
  {
    const { контекст, стр, проблемы, api } = await новаяСтраница(браузер, база, { язык: 'kk', видео: ТЕСТ_ВИДЕО });
    const п = помощники(стр, проблемы, 'видео kk');
    await стр.goto(адрес('#/alifba/letter?n=1'));
    await ждать(п, 1);
    await п.э('алифба-видео-файл').waitFor({ timeout: 10000 });
    п.проверить((await стр.evaluate(() => document.querySelector('[data-testid="алифба-видео-файл"]').getAttribute('poster'))) === ТЕСТ_ВИДЕО.alif.kk.poster && !(await п.есть('алифба-видео-язык')), 'kk: alif — свой kk-ролик и постер, без подписи');
    await п.э('алифба-видео-смотреть').click();
    await стр.waitForFunction(() => window.__play.length > 0, null, { timeout: 5000 });
    п.проверить((await стр.evaluate(() => window.__play)).join() === ТЕСТ_ВИДЕО.alif.kk.src, 'kk: play() — kk-файл');
    await стр.goto(адрес('#/alifba/letter?n=' + номер('ba')));
    await ждать(п, номер('ba'));
    await п.э('алифба-видео-язык').waitFor({ timeout: 10000 });
    п.проверить((await п.сырой('алифба-видео-язык')) === 'Бейне орыс тілінде' && (await стр.evaluate(() => document.querySelector('[data-testid="алифба-видео-файл"]').getAttribute('poster'))) === ТЕСТ_ВИДЕО.ba.ru.poster, 'kk: ba без дубляжа → русский ролик и «Бейне орыс тілінде»');
    await стр.goto(адрес('#/alifba/letter?n=' + номер('ta')));
    await ждать(п, номер('ta'));
    await п.э('алифба-видео-файл').waitFor({ timeout: 10000 });
    п.проверить(!(await п.есть('алифба-видео-скоро')), 'kk: ta — kk-ролик есть (у ru там заглушка)');
    await п.безПроблем('видео kk: нет ошибок', api);
    await контекст.close();
  }
  {
    const { контекст, стр, проблемы, api } = await новаяСтраница(браузер, база, { язык: 'en', видео: ТЕСТ_ВИДЕО, связь: { effectiveType: '3g', saveData: false } });
    const п = помощники(стр, проблемы, 'видео en 3g');
    await стр.goto(адрес('#/alifba/letter?n=1'));
    await ждать(п, 1);
    await п.э('алифба-видео-язык').waitFor({ timeout: 10000 });
    п.проверить((await п.сырой('алифба-видео-язык')) === 'Video in Russian', 'en: нет дубляжа → «Video in Russian»');
    await п.э('алифба-видео-смотреть').click();
    await стр.waitForFunction(() => window.__play.length > 0, null, { timeout: 5000 });
    п.проверить((await стр.evaluate(() => window.__play)).join() === ТЕСТ_ВИДЕО.alif.ru.src480, 'медленная сеть (3g) → 480p');
    await п.безПроблем('видео en: нет ошибок', api);
    await контекст.close();
  }

  // ── 7б. Настоящие ролики; YouTube — нигде ──
  // Уроки 1 (alif) и 2 (ra, «Ра и сукун» — владелец 02.12.2026 одобрил, 8 языков).
  const всеРолики = JSON.parse(fs.readFileSync(path.join(корень, '..', 'content', 'alifba', 'videos.json'), 'utf8'));
  for (const [буква, номерБуквы] of [['alif', 1], ['ra', номер('ra')]]) {
    console.log(`\n══ Әліппе: настоящие ролики ${буква} (n=${номерБуквы}, content/alifba/videos.json) на 8 языках; YouTube на шаге нет ══`);
    const данные = всеРолики[буква];
    // ky, tt, az, zh (03.12.2026) — не нужны: роликов на этих языках нет (дубляж — по решению владельца).
    const языки = ['ru', 'kk', 'uz', 'en', 'tr', 'id', 'ur', 'bn'];
    if (языки.some((я) => !данные?.[я]?.src)) throw new Error(`content/alifba/videos.json: у ${буква} нет ролика на одном из 8 языков`);
    for (const язык of [...языки, 'ar']) {
      const свой = !!данные[язык];
      const з = данные[язык] ?? данные.ru;
      const { контекст, стр, проблемы, api } = await новаяСтраница(браузер, база, { язык, своиВидео: true });
      const п = помощники(стр, проблемы, `ролик ${буква} ${язык}`);
      await стр.goto(адрес('#/alifba/letter?n=' + номерБуквы));
      await ждать(п, номерБуквы);
      await п.э('алифба-видео-файл').waitFor({ timeout: 10000 });
      await п.э('алифба-карточка').waitFor({ timeout: 10000 });
      const постер = await стр.evaluate(() => document.querySelector('[data-testid="алифба-видео-файл"]').getAttribute('poster'));
      п.проверить(постер === з.poster && (await п.есть('алифба-видео-язык')) === !свой, `${буква} ${язык}: ${свой ? 'свой постер, без подписи «Видео на …»' : 'русский постер и подпись (своего ролика нет)'}`);
      const ютуб = () =>
        стр.evaluate(() => {
          const найдено = [...document.querySelectorAll('*')]
            .filter((е) => ['href', 'src', 'poster', 'data', 'action'].some((а) => /youtu/i.test(е.getAttribute(а) ?? '')) || е.tagName === 'IFRAME')
            .map((е) => е.outerHTML.slice(0, 120));
          if (/youtube|ютуб|یوٹیوب|يوتيوب/i.test(document.body.innerText)) найдено.push('текст: ' + document.body.innerText.match(/.{0,40}(youtube|ютуб|یوٹیوب|يوتيوب).{0,40}/i)[0]);
          return найдено;
        });
      п.проверить((await ютуб()).length === 0, `${буква} ${язык}: на шаге буквы нет YouTube — ни ссылок, ни iframe, ни слова «YouTube»`);
      if ((язык === 'kk' || язык === 'ru') && СНИМКИ) {
        await стр.evaluate(() => document.querySelector('[data-testid="алифба-видео-рамка"]').scrollIntoView({ block: 'start' }));
        await п.снимок(буква + '-' + язык);
      }
      await п.э('алифба-видео-смотреть').click();
      await стр.waitForFunction(() => window.__play.length > 0, null, { timeout: 5000 });
      п.проверить((await стр.evaluate(() => window.__play)).join() === з.src, `${буква} ${язык}: play() — свой файл ${з.src}`);
      await стр.evaluate(() => document.querySelector('[data-testid="алифба-видео-файл"]').dispatchEvent(new Event('ended')));
      await п.э('алифба-видео-к-тренажёру').waitFor({ timeout: 5000 });
      const зазор = await стр.evaluate(() => {
        const р = document.querySelector('[data-testid="алифба-видео-рамка"]').getBoundingClientRect();
        const к = document.querySelector('[data-testid="алифба-видео-к-тренажёру"]').getBoundingClientRect();
        return к.top - р.bottom;
      });
      п.проверить(зазор >= 0 && зазор <= 120, `${язык}: после ролика «${(await п.сырой('алифба-видео-к-тренажёру'))?.trim()}» — сразу под плеером (${Math.round(зазор)} px)`);
      п.проверить((await ютуб()).length === 0, `${язык}: и после ролика YouTube нигде нет`);
      await п.безПроблем(`ролик ${буква} ${язык}: нет запросов к youtube и другим адресам, ошибок, CSP`, api);
      await контекст.close();
    }
  }

  console.log('\n══ Әліппе: видео на компьютере 1280×800 и телефоне 360×640 ══');
  {
    const { контекст, стр, проблемы, api } = await новаяСтраница(браузер, база, { ширина: 1280, высота: 800, компьютер: true, видео: ТЕСТ_ВИДЕО });
    const п = помощники(стр, проблемы, 'видео 1280');
    await стр.goto(адрес('#/alifba/letter?n=1'));
    await ждать(п, 1);
    await п.э('алифба-видео-файл').waitFor({ timeout: 10000 });
    const з = await замерВидео(стр);
    п.проверить(Math.abs(з.ш / з.в - 9 / 16) / (9 / 16) <= 0.02 && з.в <= 800 * 0.56 + 1, `1280×800: 9:16 ± 2 %, высота ≤ 56vh (${Math.round(з.ш)}×${Math.round(з.в)})`);
    п.проверить(Math.abs(з.центр - з.центрКолонки) <= 1.5 && з.ш < з.ширинаКолонки, 'по центру колонки (уже колонки)');
    await вКадр(стр);
    await п.снимок('video-1280');
    await п.безПроблем('видео 1280: нет ошибок', api);
    await контекст.close();
  }
  {
    const { контекст, стр, проблемы, api } = await новаяСтраница(браузер, база, { ширина: 360, высота: 640, видео: ТЕСТ_ВИДЕО });
    const п = помощники(стр, проблемы, 'видео 360');
    await стр.goto(адрес('#/alifba/letter?n=1'));
    await ждать(п, 1);
    await п.э('алифба-видео-файл').waitFor({ timeout: 10000 });
    await п.безГоризонтальнойПрокрутки('видео 360×640 (постер)');
    await п.э('алифба-видео-смотреть').click();
    await стр.evaluate(() => document.querySelector('[data-testid="алифба-видео-файл"]').dispatchEvent(new Event('ended')));
    await п.э('алифба-видео-к-тренажёру').waitFor({ timeout: 5000 });
    await п.безГоризонтальнойПрокрутки('видео 360×640 (после ролика)');
    await п.безПроблем('видео 360: нет ошибок', api);
    await контекст.close();
  }
}

// ───────────────────────── 10. Короткие ссылки для описаний на YouTube ─────────────────────────

/** Новый человек: без прогресса и настроек в localStorage, телефон 390×844, язык телефона — ru. */
async function чистаяСтраница(браузер, база) {
  const контекст = await браузер.newContext({ ...ТЕЛЕФОН(390, 844), locale: 'ru-RU', timezoneId: 'Asia/Almaty', colorScheme: 'light' });
  await контекст.addInitScript(() => {
    window.__csp = [];
    document.addEventListener('securitypolicyviolation', (е) => window.__csp.push(е.blockedURI + ' ' + е.violatedDirective));
  });
  const стр = await контекст.newPage();
  await стр.clock.setFixedTime(new Date(ВРЕМЯ));
  const проблемы = [];
  стр.on('request', (з) => {
    const u = з.url();
    if (!u.startsWith(база + '/') && !u.startsWith('data:') && !u.startsWith('blob:')) проблемы.push('запрос на другой адрес: ' + u);
  });
  стр.on('console', (с) => {
    if (с.type() === 'error') проблемы.push('ошибка в консоли: ' + с.text());
  });
  стр.on('pageerror', (о) => проблемы.push('исключение на странице: ' + о.message));
  return { контекст, стр, проблемы };
}

async function короткиеСсылкиСквозной(браузер, база) {
  console.log('\n══ Әліппе: короткие ссылки с YouTube (a/<серия>/<язык>.html) — новый человек сразу в заданиях ══');
  const { короткиеСсылки } = await import('./short-links.mjs');
  const ссылки = короткиеСсылки();
  const случаи = [
    { путь: 'a/1/en.html', язык: 'en', n: 1, заголовок: 'Tasks', снимок: 'link-a1-en', главная: true },
    { путь: 'a/2/kk.html', язык: 'kk', n: 2, заголовок: 'Тапсырмалар' },
    { путь: 'a/1/bn.html', язык: 'bn', n: 1, заголовок: 'কাজ', снимок: 'link-a1-bn' },
    // ky, zh (03.12.2026): ссылка с YouTube на языке, которого нет в роликах, — интерфейс своего языка, «Задания» переведены.
    { путь: 'a/2/ky.html', язык: 'ky', n: 2, заголовок: 'Тапшырмалар' },
    { путь: 'a/1/zh.html', язык: 'zh', html: 'zh-Hans', n: 1, заголовок: '练习' },
  ];
  for (const с of случаи) {
    const л = ссылки.find((л) => л.путь === с.путь);
    if (!л) throw new Error('short-links.mjs: нет ссылки ' + с.путь);
    const { контекст, стр, проблемы } = await чистаяСтраница(браузер, база);
    const п = помощники(стр, проблемы, 'ссылка ' + с.путь);
    п.проверить(л.адрес === 'https://aiustaz.pro/' + с.путь && л.цель.includes('utm_source=youtube') && л.цель.endsWith('#/alifba/train?n=' + с.n), `${с.путь}: ${л.адрес} → ${л.цель}`);
    await стр.goto(база + '/' + с.путь);
    await п.экран('экран-тренажёр', '#/alifba/train?n=' + с.n);
    await п.э('тренажёр-вопрос').waitFor({ timeout: 15000 });
    const где = await стр.evaluate(() => ({ путь: location.pathname, поиск: location.search, хэш: location.hash, lang: document.documentElement.lang }));
    п.проверить(где.путь === '/' && где.поиск === '' && где.хэш === '#/alifba/train?n=' + с.n, `${с.путь}: открылись задания буквы ${с.n}, адрес без lang и utm (${где.путь}${где.поиск}${где.хэш})`);
    п.проверить(где.lang === (с.html ?? с.язык) && (await п.h1()) === с.заголовок, `${с.путь}: интерфейс ${с.язык} (<html lang="${где.lang}">), заголовок «${await п.h1()}»`);
    п.проверить(!(await п.есть('экран-онбординг')), `${с.путь}: без онбординга — сразу задания`);
    const хранилище = await стр.evaluate(() => ({ прогресс: JSON.parse(localStorage.getItem('aiustaz:progress.v1') ?? 'null'), ссылка: localStorage.getItem('aiustaz:lang-link.v1') }));
    п.проверить(хранилище.прогресс?.язык === с.язык && хранилище.ссылка === '1', `${с.путь}: язык ${с.язык} сохранён как выбор, отметка «язык по ссылке»`);
    if (с.снимок) {
      await стр.waitForTimeout(500);
      await п.снимок(с.снимок);
    }
    if (с.главная) {
      await стр.goto(база + '/index.html#/');
      await п.э('экран-онбординг').waitFor({ timeout: 15000 });
      п.проверить(true, `${с.путь}: на главной — онбординг (был отложен до главной)`);
      п.проверить((await стр.evaluate(() => document.documentElement.lang)) === с.язык, `${с.путь}: онбординг — на ${с.язык}`);
    }
    await п.безПроблем(`${с.путь}: нет /api, ошибок, CSP, чужих адресов`, []);
    await контекст.close();
  }
  {
    const { контекст, стр, проблемы } = await чистаяСтраница(браузер, база);
    const п = помощники(стр, проблемы, '?lang=xx');
    await стр.goto(база + '/?lang=xx#/alifba/train?n=1');
    await п.экран('экран-тренажёр', '#/alifba/train?n=1');
    await п.э('тренажёр-вопрос').waitFor({ timeout: 15000 });
    const где = await стр.evaluate(() => ({ поиск: location.search, lang: document.documentElement.lang, прогресс: JSON.parse(localStorage.getItem('aiustaz:progress.v1') ?? 'null'), ссылка: localStorage.getItem('aiustaz:lang-link.v1') }));
    п.проверить(где.lang === 'ru' && (await п.h1()) === 'Задания' && (где.прогресс?.язык ?? null) === null && где.ссылка === null && где.поиск === '', '?lang=xx: язык не меняется (ru телефона, не сохранён), lang из адреса убран');
    await п.безПроблем('?lang=xx: нет ошибок', []);
    await контекст.close();
  }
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

  // Шаг буквы: схема махраджа, слова с подсвеченной буквой, блок «Задания».
  await стр.goto(адрес('#/alifba/letter?n=' + номерБа));
  await п.экран('экран-буква-алифбы', '#/alifba/letter?n=' + номерБа);
  await п.э('алифба-тренажёр').waitFor({ timeout: 15000 });
  await п.э('алифба-махрадж-схема-рисунок').waitFor({ timeout: 15000 });
  проверить((await стр.getByTestId('алифба-махрадж-схема-рисунок').first().getAttribute('src'))?.startsWith('/makharij/mx-'), 'шаг буквы: схема махраджа «откуда звук» — готовая схема /makharij/');
  проверить((await п.сырой('алифба-махрадж'))?.includes('Откуда звук: махрадж №'), 'подпись «Откуда звук: махрадж № …»');
  проверить(await п.есть('алифба-слово-0-буква'), '«В словах»: буква подсвечена в слове');
  const соединение = await стр.evaluate(() =>
    [...document.querySelectorAll('[data-testid^="алифба-слово-"]')]
      .filter((е) => !е.getAttribute('data-testid').endsWith('-буква') && !е.getAttribute('data-testid').includes('-чтение-'))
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
  // Как читается слово (владелец 04.12.2026: «нужно написать ниже как читается на их языке») — транскрипция из уроков.
  const словаБа = JSON.parse(fs.readFileSync(path.join(корень, '..', 'content', 'alifba', 'words.json'), 'utf8')).слова.ba.slice(0, 3);
  const чтения = [];
  for (let i = 0; i < словаБа.length; i++) чтения.push((await п.сырой('алифба-слово-чтение-' + i))?.trim());
  проверить(чтения.length === 3 && чтения.every((ч, i) => ч && ч === словаБа[i].транскрипция), `«В словах»: под каждым словом — как читается (ru — учебная транскрипция уроков): ${чтения.join(', ')}`);
  await п.э('алифба-слова').scrollIntoViewIfNeeded();
  await п.снимок('trainer-letter-words');
  await п.э('алифба-в-тренажёр').scrollIntoViewIfNeeded();
  проверить((await п.сырой('алифба-тренажёр'))?.startsWith('Задания') && (await п.сырой('алифба-в-тренажёр'))?.trim() === 'Перейти к заданиям', 'блок «Задания» и кнопка «Перейти к заданиям» (владелец 02.12.2026)');
  проверить(!/тренажёр|тренажер/i.test(await стр.evaluate(() => document.body.innerText)), 'шаг буквы: слова «Тренажёр» на экране нет');
  await п.снимок('trainer-letter-block');
  await п.э('алифба-в-тренажёр').click();
  await п.экран('экран-тренажёр', '#/alifba/train?n=' + номерБа);
  await п.э('тренажёр-вопрос').waitFor({ timeout: 15000 });
  проверить(!(await п.есть('нижнее-меню')), 'тренажёр — фокусный экран, без нижнего меню');
  проверить(await п.есть('тренажёр-черновик'), 'плашка «Черновик»');
  проверить((await п.h1()) === 'Задания' && !/тренажёр|тренажер/i.test(await стр.evaluate(() => document.body.innerText)), 'заголовок «Задания», слова «Тренажёр» на экране нет');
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

  // Языки тренажёра (владелец 02.12.2026: «Это не тренажер» — «Задания»: kk «Тапсырмалар», en «Tasks», ar «المهام»).
  // ky, tt, az, zh (03.12.2026): «Задания» — Тапшырмалар, Биремнәр, Tapşırıqlar, 练习.
  for (const [язык, заголовок] of [['kk', 'Тапсырмалар'], ['en', 'Tasks'], ['ar', 'المهام'], ['ky', 'Тапшырмалар'], ['tt', 'Биремнәр'], ['az', 'Tapşırıqlar'], ['zh', '练习']]) {
    const { контекст, стр, проблемы, api } = await новаяСтраница(браузер, база, { язык });
    const п = помощники(стр, проблемы, 'тренажёр ' + язык);
    await стр.goto(адрес('#/alifba/train?n=2'));
    await п.экран('экран-тренажёр', '#/alifba/train?n=2');
    await п.э('тренажёр-вопрос').waitFor({ timeout: 15000 });
    проверить((await п.h1()) === заголовок, `${язык}: заголовок «${заголовок}»`);
    if (язык === 'kk') {
      проверить(!(await стр.evaluate(() => document.body.innerText)).includes('Жаттықтырғыш'), 'kk: на экране заданий нет «Жаттықтырғыш»');
      await стр.goto(адрес('#/alifba/letter?n=2'));
      await п.экран('экран-буква-алифбы', '#/alifba/letter?n=2');
      await п.э('алифба-в-тренажёр').waitFor({ timeout: 15000 });
      проверить(
        (await п.сырой('алифба-тренажёр'))?.startsWith('Тапсырмалар') && (await п.сырой('алифба-в-тренажёр'))?.trim() === 'Тапсырмаларға өту' && !(await стр.evaluate(() => document.body.innerText)).includes('Жаттықтырғыш'),
        'kk: шаг буквы — блок «Тапсырмалар», кнопка «Тапсырмаларға өту», «Жаттықтырғыш» нет',
      );
    }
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
