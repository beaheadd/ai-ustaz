#!/usr/bin/env node
/**
 * Сквозной тест «Умра и хадж» (Playwright, Chromium): раздел #/hajj, гид «Умра» #/umra, #/umra/step?n=, #/umra/gps-test;
 * хадж по дням #/hajj?p=hajj, #/hajj?n=&p=hajj; Медина #/hajj?p=madina, #/hajj?n=&p=madina; избранные дуа #/hajj?p=duas.
 * Владелец 01–02.12.2026 (книга «Қажылық анықтамалығы»): раздел «Умра» → «Умра и хадж», хадж по дням со счётчиком камней.
 * Решение владельца 29.11.2026 (Медина, перед умрой): «Все обряды умры, чтобы всё визуально было показано, где и что
 * делается. И эти дуа, которые нужно говорить, чтобы было удобно». Экран — screens/UmraScreen.tsx (ленивый чанк), данные —
 * dist/umra (tools/umra/build_umra.py).
 *
 * Сценарии (телефон 390×844, язык ru выбран, ИИ-предупреждение показано):
 *   1. вход с главной (плитка «Умра и хадж» → раздел #/hajj, 4 карточки, источник — книга → «Умра») и из «Учимся
 *      намазу» (→ раздел); список — все шаги, плашка «Черновик»; у шага — страница книги;
 *   2. все шаги открываются по «Далее» (позиция «Шаг n из N», плашка черновика), арабский каждого дуа = данным побайтно,
 *      «Назад» и «Все шаги» на последнем;
 *   3. таваф: схема Каабы, счётчик 1→7 (номер круга, подсказка), «−1», «Сбросить» (с подтверждением), счёт после
 *      перезагрузки страницы сохраняется;
 *   4. са‘й: схема Сафа–Марва, подсказка «к Марве» / «к Сафе», счёт 7 — «са‘й завершён на Марве»;
 *   5. проба GPS #/umra/gps-test открывается, без нажатия геолокация НЕ запрашивается;
 *   5б. хадж: все шаги, выбор вида (role=radio; киран — своя часть 8-го), «Показать путь», арабский дуа = данным;
 *      счётчик камней: 10-го — большой столб × 7; 11-го — малый → средний (подсказка о дуа) → большой, 21; счёт после
 *      перезагрузки и раздельный по дням; таваф аль-ифада — свой счётчик; Медина — схема, дуа у могилы не показано,
 *      дуа кладбища по книге; избранные дуа по порядку, скрытые записи книги не показаны; #/hajj?p=zzz — «нет шага»;
 *   6. без сети: после первого захода гид открывается в той же вкладке (данные в памяти) и после перезагрузки с
 *      service worker (флаг aiustaz:sw-test на 127.0.0.1, как e2e-offline.mjs);
 *   7. тёмная тема — карточки счётчиков тавафа и камней тёмные; 360×640 — без горизонтальной прокрутки на всех экранах
 *      умры, хаджа, Медины и избранных дуа;
 *   8. произношение (владелец 30.11.2026) — свой сервер с подделкой /aiustaz-audio/ (тоны): тальбия («Хисн» № 233) —
 *      «Слушать» и «Слушать и повторять», запрос /aiustaz-audio/hisn/233.mp3 своего домена; хадис у Чёрного камня
 *      (основание, № 234) — только «Слушать»; дуа на Сафе (часть записи «Хисн») — без кнопок; аят у Макама (2:125,
 *      слова 7–11 по разметке) — файл зеркала Хусари; уход со шага — тишина;
 *   8б. две суры у Макама (владелец 02.12.2026: «вот второй Ихляс… не играет… выделяй, где читается»), 412×915 и 360:
 *      аяты — шрифтом Корана (U+06E0 109:4, U+06DF 2:125); «аль-Ихлас» во время «аль-Кафирун» — своя запись 112:1–4;
 *      подсветка аята и жёлтое слово идут за временем аудио, прокрутка к аяту; пауза/стоп — снята; «Подсветка слов» выкл.;
 *   9. знак ﷺ (02.12.2026: «квадратик» на снимке) — на всех экранах раздела ru и kk каждый знак в <span
 *      data-testid="знак-салавата"> со шрифтом Amiri Quran (document.fonts.check);
 * и всё время: нет ошибок в консоли, исключений, запросов на другие адреса, чужих ключей localStorage.
 * Снимки (E2E_SHOTS=<папка>): umra-list-<light|dark>.png, umra-tawaf-<…>.png, umra-sai-<…>.png, hajj-section-<…>.png,
 * hajj-day10-<…>.png, hajj-madina-light.png — 390×844; umra-ikhlas-word-412.png, umra-ikhlas-ayah2-412.png — 412×915.
 *
 * Запуск (из app/, после npm run export:web): node scripts/e2e-umra.mjs. Из e2e.mjs — import { умраСквозной }.
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import crypto from 'node:crypto';
import { тон } from './e2e-quran.mjs';
import { запуститьСервер } from './serve-test.mjs';

const require = createRequire(import.meta.url);
const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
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

export function наборУмры(папка) {
  const манифест = fs.readFileSync(path.join(корень, 'src', 'umra', 'manifest.generated.ts'), 'utf8');
  return JSON.parse(fs.readFileSync(path.join(папка, манифест.match(/файл: '([^']+)'/)[1]), 'utf8'));
}

let проверок = 0;

/**
 * Арабский карточки дуа по абзацам: textContent; куски, подстроенные для мединского шрифта (аяты рисует <ТекстАята>, как
 * чтение Корана), — исходным data-o (quran/originalText.ts, как e2e-quran).
 */
const арабскийДуа = (стр, id) =>
  стр.evaluate(
    (id) =>
      [...document.querySelectorAll(`[data-testid="дуа-${id}-ar"] > *`)].map((е) => {
        const к = е.cloneNode(true);
        к.querySelectorAll('[data-o]').forEach((х) => х.replaceWith(х.getAttribute('data-o')));
        return к.textContent;
      }),
    id,
  );

/**
 * Знак «ﷺ» (U+FDFA): в Inter и системных шрифтах его нет или он нечитаем (квадратик на снимке 02.12.2026) — каждый знак
 * на экране должен стоять в <span data-testid="знак-салавата"> со шрифтом Amiri Quran и реально им рисоваться.
 * Возвращает { всего, вСпане, шрифтОк, загружен }.
 */
async function знакиСалавата(стр) {
  return стр.evaluate(async () => {
    await document.fonts?.ready;
    const узлы = [];
    const обход = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (обход.nextNode()) if (обход.currentNode.nodeValue.includes('\uFDFA')) узлы.push(обход.currentNode);
    const вСпане = узлы.filter((у) => у.parentElement?.getAttribute('data-testid') === 'знак-салавата' && у.nodeValue === '\uFDFA');
    const шрифтОк = вСпане.every((у) => /AmiriQuran/.test(getComputedStyle(у.parentElement).fontFamily));
    const загружен = document.fonts ? document.fonts.check('16px AmiriQuran', '\uFDFA') : true;
    return { всего: узлы.length, вСпане: вСпане.length, шрифтОк, загружен };
  });
}

async function новаяСтраница(браузер, база, { ширина = 390, высота = 844, тёмная = false, sw = false, язык = 'ru' } = {}) {
  const контекст = await браузер.newContext({
    viewport: { width: ширина, height: высота }, deviceScaleFactor: 1, isMobile: true, hasTouch: true,
    locale: язык === 'kk' ? 'kk-KZ' : 'ru-RU', timezoneId: 'Asia/Almaty', colorScheme: тёмная ? 'dark' : 'light', serviceWorkers: sw ? 'allow' : 'block',
  });
  await контекст.addInitScript(
    ({ прогресс, тёмная, sw }) => {
      try {
        if (!localStorage.getItem('aiustaz:progress.v1')) localStorage.setItem('aiustaz:progress.v1', JSON.stringify(прогресс));
        localStorage.setItem('aiustaz:quran-reciter-asked.v1', '1');
        if (тёмная && !localStorage.getItem('aiustaz:theme.v1')) localStorage.setItem('aiustaz:theme.v1', JSON.stringify({ версия: 1, режим: 'тёмная' }));
        if (sw) localStorage.setItem('aiustaz:sw-test', '1');
      } catch {}
      // Геолокация: считаем вызовы (без нажатия «Начать запись» их быть не должно).
      window.__гео = 0;
      if (navigator.geolocation) {
        const г = navigator.geolocation;
        for (const м of ['getCurrentPosition', 'watchPosition']) {
          const исходный = г[м].bind(г);
          г[м] = (...а) => {
            window.__гео += 1;
            return исходный(...а);
          };
        }
      }
    },
    { прогресс: ПРОГРЕСС(язык), тёмная, sw },
  );
  const стр = await контекст.newPage();
  const проблемы = [];
  стр.on('request', (з) => {
    const u = з.url();
    if (!u.startsWith(база + '/') && !u.startsWith('data:') && !u.startsWith('blob:')) проблемы.push('запрос на другой адрес: ' + u);
  });
  стр.on('console', (с) => {
    if (с.type() === 'error' && !/net::ERR_INTERNET_DISCONNECTED|Failed to fetch/.test(с.text())) проблемы.push('ошибка в консоли: ' + с.text());
  });
  стр.on('pageerror', (о) => проблемы.push('исключение на странице: ' + о.message));
  return { контекст, стр, проблемы };
}

function помощники(стр, проблемы, имя) {
  const э = (id) => стр.getByTestId(id).first();
  const есть = async (id) => (await стр.getByTestId(id).count()) > 0;
  const текст = (id) => стр.evaluate((id) => document.querySelector(`[data-testid="${id}"]`)?.textContent ?? null, id);
  const проверить = (условие, что) => {
    проверок += 1;
    if (!условие) throw new Error(`[Умра: ${имя}] НЕ ВЫПОЛНЕНО: ${что}`);
    console.log(`  ✓ ${что}`);
  };
  const экран = async (id, хэш) => {
    await э(id).waitFor({ timeout: 20000 });
    if (хэш) await стр.waitForFunction((а) => location.hash === а, хэш, { timeout: 5000 });
    await стр.waitForFunction(() => !document.querySelector('[data-testid="экран-заглушка"], [data-testid="экран-загрузка-чанка"], [data-testid="умра-загрузка"], [aria-busy="true"]'), null, { timeout: 20000 });
  };
  const безПроблем = async (что) => {
    const ключи = await стр.evaluate(() => Object.keys(localStorage));
    for (const к of ключи) if (!к.startsWith('aiustaz:')) проблемы.push('чужой ключ в localStorage: ' + к);
    проверить(проблемы.length === 0, что + (проблемы.length ? ':\n      ' + проблемы.join('\n      ') : ''));
  };
  const безГоризонтальнойПрокрутки = async (где) => {
    const лишнее = await стр.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    проверить(лишнее <= 1, `${где}: нет горизонтальной прокрутки (лишние ${лишнее} px)`);
  };
  const снимок = async (файл) => {
    if (!СНИМКИ) return;
    fs.mkdirSync(СНИМКИ, { recursive: true });
    await стр.evaluate(() => document.fonts?.ready);
    await стр.waitForTimeout(300);
    await стр.screenshot({ path: path.join(СНИМКИ, файл + '.png') });
  };
  return { э, есть, текст, проверить, экран, безПроблем, безГоризонтальнойПрокрутки, снимок };
}

/** Пословные отрезки аята аль-Хусари (мс) из сборки dist/quran-words/ar.husary — как e2e-quran.mjs. */
function словаАята(папка, сура, аят) {
  const дс = path.join(папка, 'quran-words', 'ar.husary');
  const индекс = JSON.parse(fs.readFileSync(path.join(дс, fs.readdirSync(дс).find((ф) => /^index\.[0-9a-f]{20}\.json$/.test(ф))), 'utf8'));
  const п = JSON.parse(fs.readFileSync(path.join(папка, индекс.суры[String(сура)].файл), 'utf8')).аяты[аят - 1];
  const слова = [];
  for (let i = 0, к = 0; i + 1 < п.length; i += 2) {
    const н = i === 0 ? п[0] : к + п[i];
    к = н + п[i + 1];
    слова.push([н * 10, к * 10]);
  }
  return слова;
}
const серединаСлова = (слова, i) => (слова[i][0] + слова[i][1]) / 2000;

/**
 * 8б. Шаг у Макама: аят 2:125 (часть), «аль-Кафирун» и «аль-Ихлас» (владелец 02.12.2026: «Первая сура играет, вот второй
 * Ихляс и вторая сура не играет. Сделай, чтобы играла, и так же как на Коране, когда аудио играет, выделяй, где
 * читается»; на снимке над أَنَا в 109:4 — «0»). 412×915; время аудио подменено (window.__время, как e2e-quran), элементы
 * <audio> — window.__звуки (конец аята — событие ended). Проверки: аяты — шрифтом Корана (KFGQPCHafs, загружен):
 * U+06E0 в 109:4 и U+06DF в 2:125; «Слушать» второй суры во время первой — свой клип 6222…6225 (= 112:1–4), подсветка
 * аята (aria-current) и жёлтое слово по таймингам; следующий аят — и подсветка, и прокрутка к нему; часть аята (2:125,
 * слова 7–11) — слово со сдвигом; «Пауза», «Стоп» — подсветки нет; «Подсветка слов» выкл. — аят есть, слова нет;
 * 360 и 412 px — без горизонтальной прокрутки. Снимки (E2E_SHOTS): umra-ikhlas-word-412, umra-ikhlas-ayah2-412.
 */
async function дваСуры(браузер, б, { папка, шаг, ждатьЗапрос, отдано }) {
  console.log('\n══ Умра: две суры у Макама — своя запись у каждой, подсветка аята и слова ══');
  const { контекст, стр, проблемы } = await новаяСтраница(браузер, б, { ширина: 412, высота: 915 });
  try {
    await контекст.addInitScript(() => {
      try {
        localStorage.setItem('aiustaz:audio-mirror-test', '1');
      } catch {}
      const о = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'currentTime');
      Object.defineProperty(HTMLMediaElement.prototype, 'currentTime', {
        configurable: true,
        get() {
          return typeof window.__время === 'number' ? window.__время : о.get.call(this);
        },
        set(в) {
          о.set.call(this, в);
        },
      });
      const А = window.Audio;
      window.__звуки = [];
      window.Audio = function (...а) {
        const э = new А(...а);
        window.__звуки.push(э);
        return э;
      };
      window.Audio.prototype = А.prototype;
    });
    const п = помощники(стр, проблемы, 'две суры');
    const адрес = б + '/index.html' + `#/umra/step?n=${шаг}`;
    const звукКлипа = () => стр.evaluate(() => window.__звуки.filter((э) => /\/ar\.husary\//.test(э.src)).map((э) => ({ файл: э.src.split('/').pop(), играет: !э.paused }))[0] ?? null);
    const звучитАят = (id) => стр.evaluate((id) => document.querySelector(`[data-testid="дуа-${id}-ar"] [aria-current="true"]`)?.getAttribute('data-testid') ?? null, id);
    const ждатьАят = (id, i) => стр.waitForFunction(({ id, i }) => document.querySelector(`[data-testid="дуа-${id}-ar"] [aria-current="true"]`)?.getAttribute('data-testid') === `дуа-${id}-аят-${i}`, { id, i }, { timeout: 8000 });
    const ждатьСлово = (корень, i) =>
      стр.waitForFunction(
        ({ корень, i }) => {
          const г = [...document.querySelectorAll(`[data-testid="${корень}"] [data-group]`)];
          const с = document.querySelectorAll('[data-word-now]');
          return с.length === 1 && г.indexOf(с[0]) === i;
        },
        { корень, i },
        { timeout: 8000 },
      );
    const безПодсветки = (id) =>
      стр.waitForFunction((id) => !document.querySelector('[data-word-now]') && !document.querySelector(`[data-testid="дуа-${id}-ar"] [aria-current="true"]`), id, { timeout: 5000 }).then(
        () => true,
        () => false,
      );
    const готово = (id) =>
      стр.waitForFunction((id) => { const к = document.querySelector(`[data-testid="дуа-${id}-аудио-слушать"]`); return !!к && к.getAttribute('aria-disabled') !== 'true'; }, id, { timeout: 10000 });

    await стр.goto(адрес);
    await п.экран('экран-шаг-умры');
    await п.э('дуа-ikhlas-аудио-слушать').waitFor({ timeout: 10000 });

    // Шрифт: аяты — <ТекстАята>, как в чтении Корана; знак берётся шрифтом Корана, а не запасным системным.
    // Мединский шрифт грузится лениво (theme/quranFontLoader): до загрузки стоит запасной AmiriQuran — под нагрузкой общего
    // прогона ждём смены семейства, а не читаем первый кадр.
    await стр.waitForFunction(() => {
      const е = document.querySelector('[data-testid="дуа-kafirun-ar"] *');
      return !!е && /KFGQPCHafs/.test(getComputedStyle(е).fontFamily);
    }, null, { timeout: 15000 }).catch(() => {});
    const знаки = await стр.evaluate(async () => {
      await document.fonts.ready;
      const найти = (id, знак) => {
        for (const е of document.querySelectorAll(`[data-testid="дуа-${id}-ar"] *`)) {
          const свой = [...е.childNodes].some((у) => у.nodeType === 3 && у.nodeValue.includes(знак));
          if (свой || (е.getAttribute('data-o') ?? '').includes(знак)) {
            const семейство = getComputedStyle(е).fontFamily;
            const показ = е.textContent;
            return { семейство, загружен: document.fonts.check('32px ' + семейство.split(',')[0], показ), подстроен: е.hasAttribute('data-o') };
          }
        }
        return null;
      };
      return { e0: найти('kafirun', '۠'), df: найти('maqam', '۟') };
    });
    п.проверить(
      /^"?KFGQPCHafs/.test(знаки.e0?.семейство ?? '') && знаки.e0.загружен,
      `109:4 «أَنَا۠» (U+06E0, на снимке владельца — «0»): шрифт Корана ${знаки.e0?.семейство}, загружен — как в чтении`,
    );
    п.проверить(
      /^"?KFGQPCHafs/.test(знаки.df?.семейство ?? '') && знаки.df.загружен && знаки.df.подстроен,
      '2:125 U+06DF: шрифт Корана, подстройка показа мединского шрифта (исходный текст — в data-o)',
    );
    for (const id of ['maqam', 'kafirun', 'ikhlas']) {
      const р = await стр.evaluate((id) => [...document.querySelectorAll(`[data-testid^="дуа-${id}-аят-"]`)].map((е) => е.scrollWidth - е.clientWidth), id);
      п.проверить(р.length > 0 && р.every((х) => х <= 1), `${id}: аяты не шире карточки (412 px)`);
    }

    // Первая сура, затем вторая — пока первая ещё звучит.
    await стр.evaluate(() => (window.__время = 0));
    await готово('kafirun');
    await п.э('дуа-kafirun-аудио-слушать').click();
    п.проверить(await ждатьЗапрос('/aiustaz-audio/128/ar.husary/6208.mp3'), '«аль-Кафирун»: 109:1 — /aiustaz-audio/128/ar.husary/6208.mp3');
    await ждатьАят('kafirun', 0);
    await готово('ikhlas');
    await п.э('дуа-ikhlas-аудио-слушать').click();
    п.проверить(await ждатьЗапрос('/aiustaz-audio/128/ar.husary/6222.mp3'), '«аль-Ихлас» во время «аль-Кафирун»: запрос 112:1 — 6222.mp3');
    await ждатьАят('ikhlas', 0);
    await стр.waitForFunction(() => window.__звуки.some((э) => /\/6222\.mp3$/.test(э.src) && !э.paused), null, { timeout: 8000 });
    п.проверить(
      (await звукКлипа())?.файл === '6222.mp3' && (await п.есть('дуа-ikhlas-аудио-пауза')) && (await п.есть('дуа-kafirun-аудио-слушать')) && (await звучитАят('kafirun')) === null,
      '«аль-Ихлас» звучит своей записью (элемент играет 6222.mp3), у неё «Пауза/Стоп», у «аль-Кафирун» — снова «Слушать», подсветка ушла',
    );
    const с1 = словаАята(папка, 112, 1);
    await стр.evaluate((т) => (window.__время = т), серединаСлова(с1, 1));
    await ждатьСлово('дуа-ikhlas-аят-0', 1);
    await стр.evaluate((т) => (window.__время = т), серединаСлова(с1, 3));
    await ждатьСлово('дуа-ikhlas-аят-0', 3);
    п.проверить(true, '112:1 — аят подсвечен, жёлтым идёт слово за чтецом (2-е → 4-е, тайминги quran-align)');
    await п.снимок('umra-ikhlas-word-412');
    // Следующий аят: карточка прокручена так, что аята не видно, — после конца 112:1 экран едет к 112:2.
    await стр.evaluate(() => {
      let у = document.querySelector('[data-testid="дуа-ikhlas"]');
      while (у && !(у.scrollHeight > у.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(у).overflowY))) у = у.parentElement;
      (у ?? document.scrollingElement).scrollTop = 0;
    });
    п.проверить(await стр.evaluate(() => document.querySelector('[data-testid="дуа-ikhlas-аят-1"]').getBoundingClientRect().top > innerHeight), 'до перехода 112:2 за краем экрана');
    const с2 = словаАята(папка, 112, 2);
    await стр.evaluate((т) => {
      window.__время = т;
      window.__звуки.find((э) => /\/6222\.mp3$/.test(э.src)).dispatchEvent(new Event('ended'));
    }, серединаСлова(с2, 1));
    п.проверить(await ждатьЗапрос('/aiustaz-audio/128/ar.husary/6223.mp3'), 'конец 112:1 → 112:2 (6223.mp3)');
    await ждатьАят('ikhlas', 1);
    await ждатьСлово('дуа-ikhlas-аят-1', 1);
    await стр.waitForTimeout(700); // плавная прокрутка
    const р = await стр.evaluate(() => document.querySelector('[data-testid="дуа-ikhlas-аят-1"]').getBoundingClientRect());
    п.проверить(р.top >= 0 && р.bottom <= 915, `112:2 подсвечен, 2-е слово жёлтым, аят прокручен в экран (${Math.round(р.top)}…${Math.round(р.bottom)} px)`);
    await п.снимок('umra-ikhlas-ayah2-412');
    await п.безГоризонтальнойПрокрутки('412, «аль-Ихлас» звучит');
    // Пауза и стоп — подсветки нет.
    await п.э('дуа-ikhlas-аудио-пауза').click();
    п.проверить(await безПодсветки('ikhlas'), '«Пауза» — подсветка аята и слова снята');
    await п.э('дуа-ikhlas-аудио-пауза').click();
    await ждатьАят('ikhlas', 1);
    await стр.waitForFunction(() => window.__звуки.some((э) => /\/6223\.mp3$/.test(э.src) && !э.paused), null, { timeout: 8000 });
    await ждатьСлово('дуа-ikhlas-аят-1', 1);
    п.проверить(true, '«Продолжить» — тот же аят и слово снова подсвечены');
    await п.э('дуа-ikhlas-аудио-стоп').click();
    п.проверить(await безПодсветки('ikhlas'), '«Стоп» — подсветки нет');
    await п.э('дуа-ikhlas-аудио-слушать').waitFor({ timeout: 5000 });
    // Часть аята (2:125, слова 7–11): жёлтым — слово части со сдвигом.
    const с125 = словаАята(папка, 2, 125);
    await стр.evaluate((т) => (window.__время = т), серединаСлова(с125, 7));
    await п.э('дуа-maqam-аудио-слушать').click();
    await ждатьАят('maqam', 0);
    await ждатьСлово('дуа-maqam-аят-0', 1);
    п.проверить(true, '2:125, слова 7–11: 8-е слово аята — 2-е слово части жёлтым');
    await п.э('дуа-maqam-аудио-стоп').click();
    п.проверить(await безПодсветки('maqam'), '2:125: «Стоп» — подсветки нет');
    // «Подсветка слов» выключена (та же настройка, что в Коране) — аят подсвечен, слова нет.
    await стр.evaluate(() => localStorage.setItem('aiustaz:quran-words.v1', JSON.stringify({ версия: 1, вкл: false })));
    await стр.reload();
    await п.экран('экран-шаг-умры');
    await стр.evaluate((т) => (window.__время = т), серединаСлова(с1, 2));
    await готово('ikhlas');
    await п.э('дуа-ikhlas-аудио-слушать').click();
    await ждатьАят('ikhlas', 0);
    await стр.waitForTimeout(800);
    п.проверить((await стр.evaluate(() => document.querySelectorAll('[data-word-now]').length)) === 0, '«Подсветка слов» выкл. — аят подсвечен, жёлтого слова нет');
    await стр.setViewportSize({ width: 360, height: 780 });
    await стр.waitForTimeout(300);
    await п.безГоризонтальнойПрокрутки('360, «аль-Ихлас» звучит');
    const р360 = await стр.evaluate(() => [...document.querySelectorAll('[data-testid^="дуа-"][data-testid*="-аят-"]')].map((е) => е.scrollWidth - е.clientWidth));
    п.проверить(р360.every((х) => х <= 1), '360: аяты не шире карточек');
    await п.э('дуа-ikhlas-аудио-стоп').click();
    п.проверить(отдано.filter((а) => /\/ar\.husary\/62(0[89]|1\d|2[2-5])\.mp3$/.test(а)).length >= 3, 'только файлы чтеца своего зеркала (без синтеза)');
    await п.безПроблем('две суры: нет ошибок и запросов на другие адреса');
  } finally {
    await контекст.close().catch(() => undefined);
  }
}

export async function умраСквозной(браузер, база) {
  const папка = process.env.DIST ? path.resolve(process.env.DIST) : path.join(корень, 'dist');
  const данные = наборУмры(папка);
  // Формат 2 (02.12.2026): гиды «умра», «хадж», «медина»; дуа общие.
  const набор = { ...данные, шаги: данные.гиды.умра };
  const N = набор.шаги.length;
  const дуа = Object.fromEntries(набор.дуа.map((д) => [д.id, д]));
  const таваф = набор.шаги.find((ш) => ш.счётчик?.ключ === 'таваф').номер;
  const саи = набор.шаги.find((ш) => ш.счётчик?.ключ === 'саи').номер;
  const адрес = (хэш) => база + '/index.html' + хэш;

  console.log('\n══ Умра: входы, шаги, дуа, счётчики (ru, 390×844) ══');
  {
    const { контекст, стр, проблемы } = await новаяСтраница(браузер, база);
    const п = помощники(стр, проблемы, 'ru');
    // 1. Входы
    await стр.goto(адрес('#/'));
    await п.э('главная-раздел-умра').waitFor({ timeout: 20000 });
    п.проверить((await п.текст('главная-раздел-умра')).includes('Умра и хадж') && !(await п.есть('главная-умра')), 'на главной — плитка «Умра и хадж» в сетке (владелец 02.12.2026)');
    await п.э('главная-раздел-умра').click();
    await п.экран('экран-умра-и-хадж', '#/hajj');
    п.проверить(
      (await п.есть('раздел-черновик')) && (await стр.locator('[data-testid="раздел-карточки"] > [role="listitem"]').count()) === 4 && /Қажылық анықтамалығы/.test(await п.текст('раздел-книга')),
      'раздел «Умра и хадж»: плашка «Черновик», 4 карточки (Умра, Хадж, Посещение Медины, Избранные дуа), источник — книга',
    );
    await п.снимок('hajj-section-light');
    await п.э('раздел-умра').click();
    await п.экран('экран-умра', '#/umra');
    п.проверить(await п.есть('умра-черновик'), 'плашка «Черновик — проверяет устаз»');
    const шагов = await стр.locator('[data-testid^="умра-шаг-"]').count();
    п.проверить(шагов === N, `в списке все шаги (${шагов} из ${N})`);
    await п.снимок('umra-list-light');
    await стр.goto(адрес('#/more'));
    await п.э('ещё-махраджи').waitFor({ timeout: 20000 });
    п.проверить(!(await п.есть('ещё-умра')), '«Ещё»: строки «Умра» нет — она на главной (владелец 30.11.2026)');
    await стр.goto(адрес('#/namaz'));
    await п.э('намаз-умра').waitFor({ timeout: 20000 });
    await п.э('намаз-умра').click();
    await п.экран('экран-умра-и-хадж', '#/hajj');
    п.проверить(true, '«Учимся намазу» → «Умра и хадж» → #/hajj');
    await стр.goto(адрес('#/umra'));
    await п.экран('экран-умра', '#/umra');

    // 2. Все шаги по «Далее»; арабский — побайтно = данным.
    await п.э('умра-шаг-1').click();
    await п.экран('экран-шаг-умры', '#/umra/step?n=1');
    for (let н = 1; н <= N; н++) {
      await стр.waitForFunction((а) => location.hash === а, `#/umra/step?n=${н}`, { timeout: 5000 });
      await п.экран('экран-шаг-умры');
      п.проверить((await п.текст('шаг-позиция')) === `Шаг ${н} из ${N}` && (await п.есть('шаг-черновик')) && /^«Қажылық анықтамалығы», с\. \d+/.test(await п.текст('шаг-страница')), `шаг ${н}: «Шаг ${н} из ${N}», плашка черновика, страница книги`);
      const ш = набор.шаги[н - 1];
      for (const id of ш.части.flatMap((ч) => ч.дуа ?? [])) {
        const ar = await арабскийДуа(стр, id);
        п.проверить(JSON.stringify(ar) === JSON.stringify(дуа[id].ar), `шаг ${н}: дуа ${id} — арабский = источнику (${дуа[id].источник.коран ? 'Коран ' + дуа[id].источник.коран : '«Хисн» № ' + дуа[id].источник.хисн})`);
      }
      if (н < N) await п.э('шаг-далее').click();
    }
    п.проверить(await п.есть('шаг-к-списку'), 'на последнем шаге — «Все шаги»');
    await п.э('шаг-назад').click();
    await стр.waitForFunction((а) => location.hash === а, `#/umra/step?n=${N - 1}`, { timeout: 5000 });
    п.проверить(true, '«Назад» — предыдущий шаг');

    // 3. Таваф: схема и счётчик 1→7, −1, сброс, сохранение после перезагрузки.
    await стр.goto(адрес(`#/umra/step?n=${таваф}`));
    await п.экран('экран-шаг-умры');
    п.проверить((await п.есть('схема-каабы')) && (await стр.locator('[data-testid="схема-каабы"] svg').count()) === 1, 'таваф: схема Каабы нарисована');
    п.проверить((await п.текст('счётчик-таваф-номер')) === 'Круг 1 из 7' && (await п.текст('счётчик-таваф-подсказка')).includes('Чёрного камня'), 'таваф: «Круг 1 из 7», подсказка «Начните у Чёрного камня»');
    await п.снимок('umra-tawaf-light');
    {
      // Владелец 05.12.2026: «сделай что читать при тауафе» — часть «Что читать в кругах»: дуа книги (с. 61–84) на выбор.
      const ч = стр.locator('[data-testid="шаг-часть-3"]');
      const текстЧасти = await ч.innerText();
      const карт = await ч.locator('[data-testid^="дуа-"][data-testid$="-ar"]').count();
      п.проверить(текстЧасти.includes('Что читать в кругах') && текстЧасти.includes('Обязательного дуа для каждого круга нет') && карт === 13 && (await ч.locator('[data-testid="дуа-sayyid-istighfar"]').count()) === 1, `таваф: «Что читать в кругах» — 13 дуа книги на выбор (${карт})`);
    }
    for (let к = 1; к <= 7; к++) await п.э('счётчик-таваф-плюс').click();
    п.проверить((await п.текст('счётчик-таваф-номер')) === 'Таваф: 7 из 7' && (await п.текст('счётчик-таваф-подсказка')).includes('Макаму Ибрахима'), 'таваф: 7 кругов — «Таваф: 7 из 7», дальше — Макам Ибрахим');
    п.проверить(await п.э('счётчик-таваф-плюс').isDisabled(), 'таваф: после 7 кнопка «Круг пройден» неактивна');
    await п.э('счётчик-таваф-минус').click();
    п.проверить((await п.текст('счётчик-таваф-номер')) === 'Круг 7 из 7', '«−1» — снова седьмой круг');
    await стр.reload();
    await п.экран('экран-шаг-умры');
    // Шаг умры подгружается лениво: первый кадр может показать «Круг 1», пока счётчик не прочитан, — ждём, а не читаем сразу.
    await стр.waitForFunction(() => document.querySelector('[data-testid="счётчик-таваф-номер"]')?.textContent === 'Круг 7 из 7', null, { timeout: 5000 }).catch(() => {});
    п.проверить((await п.текст('счётчик-таваф-номер')) === 'Круг 7 из 7', 'после перезагрузки счёт сохранён (6 пройдено)');
    await п.э('счётчик-таваф-сброс').click();
    п.проверить((await п.текст('счётчик-таваф-номер')) === 'Круг 7 из 7' && (await п.текст('счётчик-таваф-сброс')).includes('Точно'), '«Сбросить» — сначала спрашивает');
    await п.э('счётчик-таваф-сброс').click();
    п.проверить((await п.текст('счётчик-таваф-номер')) === 'Круг 1 из 7', 'второе нажатие — счёт 0');
    for (let к = 1; к <= 3; к++) await п.э('счётчик-таваф-плюс').click();

    // 4. Са‘й.
    await стр.goto(адрес(`#/umra/step?n=${саи}`));
    await п.экран('экран-шаг-умры');
    п.проверить(await п.есть('схема-сафа-марва'), 'са‘й: схема Сафа — Марва');
    await п.э('счётчик-саи-плюс').click();
    п.проверить((await п.текст('счётчик-саи-номер')) === 'Проход 2 из 7' && (await п.текст('счётчик-саи-подсказка')).includes('к Сафе'), 'са‘й: после 1-го прохода — «Проход 2 из 7», «Идите к Сафе»');
    await п.э('счётчик-саи-плюс').click();
    п.проверить((await п.текст('счётчик-саи-подсказка')).includes('к Марве'), 'са‘й: третий проход — «Идите к Марве»');
    await п.снимок('umra-sai-light');
    for (let к = 3; к <= 7; к++) await п.э('счётчик-саи-плюс').click();
    п.проверить((await п.текст('счётчик-саи-номер')) === 'Са‘й: 7 из 7' && (await п.текст('счётчик-саи-подсказка')).includes('на Марве'), 'са‘й: 7 — «завершён на Марве»');
    await стр.goto(адрес(`#/umra/step?n=${таваф}`));
    await п.экран('экран-шаг-умры');
    п.проверить((await п.текст('счётчик-таваф-номер')) === 'Круг 4 из 7', 'счётчики тавафа и са‘я — раздельные');

    // 5. Проба GPS — без нажатия геолокации нет.
    await п.э('шаг-gps').click();
    await п.экран('экран-умра-gps', '#/umra/gps-test');
    await стр.waitForTimeout(500);
    п.проверить((await п.есть('gps-пояснение')) && (await стр.evaluate(() => window.__гео)) === 0, 'проба GPS открывается; без нажатия геолокация не запрашивается');
    await п.безПроблем('ru: нет ошибок, чужих запросов и ключей');
    await контекст.close();
  }

  // ── Хадж по дням, Медина, избранные дуа (владелец 01–02.12.2026, книга «Қажылық анықтамалығы») ──
  console.log('\n══ Хадж, Медина, избранные дуа (ru, 390×844) ══');
  {
    const хадж = данные.гиды.хадж;
    const медина = данные.гиды.медина;
    const день = (д, вид = 'камни') => хадж.find((ш) => ш.день === д && ш.счётчик?.вид === вид).номер;
    const { контекст, стр, проблемы } = await новаяСтраница(браузер, база);
    const п = помощники(стр, проблемы, 'хадж');
    await стр.goto(адрес('#/hajj'));
    await п.экран('экран-умра-и-хадж', '#/hajj');
    await п.э('раздел-хадж').click();
    await п.экран('экран-хадж', '#/hajj?p=hajj');
    п.проверить((await п.есть('хадж-черновик')) && (await стр.locator('[data-testid^="хадж-шаг-"]').count()) === хадж.length, `хадж: плашка «Черновик», все ${хадж.length} шагов`);
    // Выбор вида хаджа: переключатели (role=radio), что отличается.
    const радио = await стр.evaluate(() => [...document.querySelectorAll('[data-testid^="хадж-вид-"][role="radio"]')].map((е) => [е.getAttribute('data-testid'), е.getAttribute('aria-checked')]));
    п.проверить(радио.length === 3 && радио.find(([т]) => т === 'хадж-вид-таматту')?.[1] === 'true', 'вид хаджа: три переключателя (role=radio), по умолчанию таматту‘ (как в книге)');
    await п.э('хадж-вид-киран').click();
    п.проверить(/одном ихраме/.test(await п.текст('хадж-вид-кратко')), 'киран: «Умра и хадж — в одном ихраме»');
    // Путь по дням — «Показать путь» меняет этап сам.
    const этап0 = await п.текст('хадж-путь-этап');
    await п.э('хадж-путь-кнопка').click();
    await стр.waitForFunction(() => /Мина → Арафат/.test(document.querySelector('[data-testid="хадж-путь-этап"]')?.textContent ?? ''), null, { timeout: 6000 });
    п.проверить(этап0 !== (await п.текст('хадж-путь-этап')) && (await п.есть('схема-маршрута')), 'путь хаджа: схема и «Показать путь» — этапы по очереди (8-го → 9-го…)');
    await п.э('хадж-путь-кнопка').click();
    // Шаг 8-го: у кирана — «Вы в ихраме с миката»; у таматту‘ — новый ихрам.
    await п.э('хадж-шаг-2').click();
    await п.экран('экран-шаг-умры', '#/hajj?n=2&p=hajj');
    п.проверить((await п.текст('шаг-день')) === '8 зу-ль-хиджа' && /Киран/.test(await п.текст('шаг-вид')) && /в ихраме с миката/.test(await стр.innerText('[data-testid="экран-шаг-умры"]')), 'хадж, 8-го: день, «Ваш вид хаджа: Киран», часть для кирана');
    await стр.goto(адрес('#/hajj?p=hajj'));
    await п.экран('экран-хадж');
    await п.э('хадж-вид-таматту').click();
    await стр.goto(адрес('#/hajj?n=2&p=hajj'));
    await п.экран('экран-шаг-умры');
    п.проверить(/Аллахумма ляббайка хаджжан/.test(await стр.innerText('[data-testid="экран-шаг-умры"]')) && !/в ихраме с миката/.test(await стр.innerText('[data-testid="экран-шаг-умры"]')), 'таматту‘, 8-го: намерение хаджа, без части кирана');
    // Все шаги хаджа по «Далее»: позиция, страница книги, арабский дуа = данным.
    for (let н = 2; н <= хадж.length; н++) {
      await стр.waitForFunction((а) => location.hash === а, `#/hajj?n=${н}&p=hajj`, { timeout: 5000 });
      await п.экран('экран-шаг-умры');
      const ш = хадж[н - 1];
      п.проверить((await п.текст('шаг-позиция')) === `Шаг ${н} из ${хадж.length}` && /Қажылық анықтамалығы/.test(await п.текст('шаг-страница')), `хадж, шаг ${н} «${ш.название.ru}»: позиция и страница книги`);
      for (const id of ш.части.filter((ч) => !ч.виды || ч.виды.includes('таматту')).flatMap((ч) => ч.дуа ?? [])) {
        const ar = await арабскийДуа(стр, id);
        п.проверить(JSON.stringify(ar) === JSON.stringify(дуа[id].ar), `хадж, шаг ${н}: дуа ${id} — арабский = данным (${дуа[id].текст})`);
      }
      if (н < хадж.length) await п.э('шаг-далее').click();
    }
    // Счётчик камней: 10-го — только большой столб × 7.
    await стр.goto(адрес(`#/hajj?n=${день(10)}&p=hajj`));
    await п.экран('экран-шаг-умры');
    п.проверить((await п.текст('счётчик-камни-номер')) === 'Большой (Акаба): камень 1 из 7' && /Только большой столб/.test(await п.текст('счётчик-камни-подсказка')) && (await п.есть('схема-джамаратов')), '10-го: «Большой (Акаба): камень 1 из 7», только большой столб, схема джамаратов');
    for (let к = 1; к <= 3; к++) await п.э('счётчик-камни-плюс').click();
    await п.снимок('hajj-day10-light');
    for (let к = 4; к <= 7; к++) await п.э('счётчик-камни-плюс').click();
    п.проверить((await п.текст('счётчик-камни-номер')) === 'Камни: 7 из 7' && /жертва/.test(await п.текст('счётчик-камни-подсказка')) && (await п.э('счётчик-камни-плюс').isDisabled()), '10-го: 7 камней — «Камни: 7 из 7», дальше жертва, кнопка неактивна');
    // 11-го — три столба по 7: малый → средний → большой, дуа после малого и среднего.
    await стр.goto(адрес(`#/hajj?n=${день(11)}&p=hajj`));
    await п.экран('экран-шаг-умры');
    п.проверить((await п.текст('счётчик-камни-номер')) === 'Малый: камень 1 из 7', '11-го: начало — «Малый: камень 1 из 7»');
    for (let к = 1; к <= 7; к++) await п.э('счётчик-камни-плюс').click();
    п.проверить((await п.текст('счётчик-камни-номер')) === 'Средний: камень 1 из 7' && /лицом к кибле/.test(await п.текст('счётчик-камни-подсказка')), '11-го: после 7 в малый — «Средний: камень 1 из 7» и подсказка о дуа лицом к кибле');
    for (let к = 1; к <= 7; к++) await п.э('счётчик-камни-плюс').click();
    п.проверить((await п.текст('счётчик-камни-номер')) === 'Большой (Акаба): камень 1 из 7', '11-го: затем большой');
    await стр.reload();
    await п.экран('экран-шаг-умры');
    await стр.waitForFunction(() => document.querySelector('[data-testid="счётчик-камни-номер"]')?.textContent === 'Большой (Акаба): камень 1 из 7', null, { timeout: 5000 }).catch(() => {});
    п.проверить((await п.текст('счётчик-камни-номер')) === 'Большой (Акаба): камень 1 из 7', '11-го: после перезагрузки счёт сохранён (14)');
    for (let к = 1; к <= 7; к++) await п.э('счётчик-камни-плюс').click();
    п.проверить((await п.текст('счётчик-камни-номер')) === 'Камни: 21 из 21' && /дуа не делают/.test(await п.текст('счётчик-камни-подсказка')), '11-го: 21 камень — готово, после большого дуа не делают');
    await стр.goto(адрес(`#/hajj?n=${день(12)}&p=hajj`));
    await п.экран('экран-шаг-умры');
    п.проверить((await п.текст('счётчик-камни-номер')) === 'Малый: камень 1 из 7', '12-го — свой счёт (не 11-го)');
    await стр.goto(адрес(`#/hajj?n=${день(10)}&p=hajj`));
    await п.экран('экран-шаг-умры');
    п.проверить((await п.текст('счётчик-камни-номер')) === 'Камни: 7 из 7', '10-го — счёт сохранён отдельно');
    // Таваф аль-ифада — свой счётчик кругов (не умры).
    await стр.goto(адрес(`#/hajj?n=${хадж.find((ш) => ш.счётчик?.ключ === 'ифада').номер}&p=hajj`));
    await п.экран('экран-шаг-умры');
    п.проверить((await п.текст('счётчик-таваф-номер')) === 'Круг 1 из 7' && (await п.есть('схема-каабы')), 'таваф аль-ифада: свой счётчик (Круг 1 из 7), схема Каабы');
    // Медина.
    await стр.goto(адрес('#/hajj?p=madina'));
    await п.экран('экран-медина', '#/hajj?p=madina');
    п.проверить((await п.есть('схема-медины')) && (await стр.locator('[data-testid^="медина-шаг-"]').count()) === медина.length, `Медина: схема мест, ${медина.length} шагов`);
    await п.снимок('hajj-madina-light');
    {
      const з = await знакиСалавата(стр);
      п.проверить(з.всего > 0 && з.вСпане === з.всего && з.шрифтОк && з.загружен, `ﷺ на экране Медины: ${з.всего} знаков, все — Amiri Quran (${JSON.stringify(з)})`);
    }
    const салам = медина.findIndex((ш) => ш.id === 'salam') + 1;
    await стр.goto(адрес(`#/hajj?n=${салам}&p=madina`));
    await п.экран('экран-шаг-умры');
    п.проверить((await стр.locator('[data-testid^="дуа-"][data-testid$="-ar"]').count()) === 0 && /после проверки устазом/.test(await стр.innerText('[data-testid="экран-шаг-умры"]')), 'Медина, приветствие: дуа у могилы не показано (ждёт устаза), есть пометка');
    const баки = медина.findIndex((ш) => ш.id === 'baqi-uhud') + 1;
    await стр.goto(адрес(`#/hajj?n=${баки}&p=madina`));
    await п.экран('экран-шаг-умры');
    const arКладб = await арабскийДуа(стр, 'cemetery');
    п.проверить(JSON.stringify(arКладб) === JSON.stringify(дуа.cemetery.ar) && /набрано по странице книги/.test(await п.текст('дуа-cemetery-источник')), 'Медина, Баки‘: дуа кладбища — по странице книги (= данным), источник — книга');
    // Избранные дуа.
    await стр.goto(адрес('#/hajj?p=duas'));
    await п.экран('экран-дуа-паломника', '#/hajj?p=duas');
    const карточки = await стр.evaluate(() => [...document.querySelectorAll('[data-testid="дуа-паломника-список"] > [data-testid^="дуа-"]')].map((е) => е.getAttribute('data-testid').slice(4)));
    п.проверить(JSON.stringify(карточки) === JSON.stringify(данные.избранные.дуа), `избранные дуа: ${карточки.length} карточек по порядку книги`);
    for (const id of данные.избранные.дуа) {
      const ar = await арабскийДуа(стр, id);
      if (JSON.stringify(ar) !== JSON.stringify(дуа[id].ar)) п.проверить(false, `избранные: ${id} — арабский = данным`);
    }
    п.проверить(true, 'избранные: арабский каждого дуа = данным побайтно');
    п.проверить(!(await п.есть('дуа-hubbak')) && !(await п.есть('дуа-tasma')), 'дуа книги с подозрением на опечатку («показ»: false) — не показаны');
    // Неизвестный раздел — «Такого шага нет».
    await стр.goto(адрес('#/hajj?p=zzz'));
    await п.экран('экран-шаг-умры');
    п.проверить(await п.есть('шаг-нет'), '#/hajj?p=zzz — «Такого шага нет»');
    await п.безПроблем('хадж: нет ошибок, чужих запросов и ключей');
    await контекст.close();
  }

  console.log('\n══ Знак ﷺ — шрифт Amiri Quran во всём разделе (ru, kk) ══');
  for (const язык of ['ru', 'kk']) {
    const { контекст, стр, проблемы } = await новаяСтраница(браузер, база, { язык });
    const п = помощники(стр, проблемы, 'ﷺ ' + язык);
    const адреса = [
      '#/hajj', '#/umra', ...набор.шаги.map((ш) => `#/umra/step?n=${ш.номер}`), '#/hajj?p=hajj', ...данные.гиды.хадж.map((ш) => `#/hajj?n=${ш.номер}&p=hajj`),
      '#/hajj?p=madina', ...данные.гиды.медина.map((ш) => `#/hajj?n=${ш.номер}&p=madina`), '#/hajj?p=duas',
    ];
    let знаков = 0;
    const плохие = [];
    for (const хэш of адреса) {
      await стр.goto(адрес(хэш));
      await стр.waitForFunction(() => !!document.querySelector('[data-testid^="экран-"]') && !document.querySelector('[data-testid="умра-загрузка"], [data-testid="экран-загрузка-чанка"], [aria-busy="true"]'), null, { timeout: 20000 });
      const з = await знакиСалавата(стр);
      знаков += з.всего;
      if (з.вСпане !== з.всего || !з.шрифтОк || !з.загружен) плохие.push(`${хэш}: ${JSON.stringify(з)}`);
    }
    п.проверить(знаков > 0 && плохие.length === 0, `${язык}: ${знаков} знаков ﷺ на ${адреса.length} экранах — все в <span> со шрифтом Amiri Quran${плохие.length ? ': ' + плохие.join('; ') : ''}`);
    await п.безПроблем(`ﷺ ${язык}: нет ошибок`);
    await контекст.close();
  }

  console.log('\n══ Умра: без сети ══');
  {
    const { контекст, стр, проблемы } = await новаяСтраница(браузер, база, { sw: true });
    const п = помощники(стр, проблемы, 'офлайн');
    await стр.goto(адрес('#/umra'));
    await п.экран('экран-умра', '#/umra');
    await стр.waitForFunction(() => !!navigator.serviceWorker?.controller, null, { timeout: 30000 });
    // Файл умры — в группе «зикры» (докачивается сам) или уже в кэше worker'а после первого fetch.
    await стр.waitForFunction(async () => {
      const к = await caches.open('aiustaz-файлы-v1');
      return (await к.keys()).some((з) => /\/umra\/umra\.[0-9a-f]{20}\.json$/.test(з.url));
    }, null, { timeout: 30000 });
    await контекст.setOffline(true);
    await п.э('умра-шаг-3').click();
    await п.экран('экран-шаг-умры', '#/umra/step?n=3');
    п.проверить(await п.есть('счётчик-таваф'), 'без сети в той же вкладке: шаг тавафа со счётчиком');
    await стр.reload();
    await п.экран('экран-шаг-умры');
    п.проверить((await п.есть('счётчик-таваф')) && !(await п.есть('умра-нет-связи')), 'без сети после перезагрузки: гид открывается из кэша');
    await контекст.setOffline(false);
    await контекст.close();
  }

  console.log('\n══ Умра: тёмная тема, 360×640 ══');
  {
    const { контекст, стр, проблемы } = await новаяСтраница(браузер, база, { тёмная: true });
    const п = помощники(стр, проблемы, 'тёмная');
    await стр.goto(адрес('#/umra'));
    await п.экран('экран-умра', '#/umra');
    await п.снимок('umra-list-dark');
    await стр.goto(адрес(`#/umra/step?n=${таваф}`));
    await п.экран('экран-шаг-умры');
    const фон = await стр.evaluate(() => getComputedStyle(document.querySelector('[data-testid="счётчик-таваф"]')).backgroundColor);
    const [r, g, b] = фон.match(/\d+/g).map(Number);
    п.проверить((0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 < 0.3, `тёмная: карточка счётчика тёмная (${фон})`);
    await п.снимок('umra-tawaf-dark');
    await стр.goto(адрес(`#/umra/step?n=${саи}`));
    await п.экран('экран-шаг-умры');
    await п.снимок('umra-sai-dark');
    const день10 = данные.гиды.хадж.find((ш) => ш.день === 10 && ш.счётчик?.вид === 'камни').номер;
    await стр.goto(адрес(`#/hajj?n=${день10}&p=hajj`));
    await п.экран('экран-шаг-умры');
    const фонК = await стр.evaluate(() => getComputedStyle(document.querySelector('[data-testid="счётчик-камни"]')).backgroundColor);
    const [r2, g2, b2] = фонК.match(/\d+/g).map(Number);
    п.проверить((0.2126 * r2 + 0.7152 * g2 + 0.0722 * b2) / 255 < 0.3, `тёмная: счётчик камней тёмный (${фонК})`);
    await п.снимок('hajj-day10-dark');
    await стр.goto(адрес('#/hajj'));
    await п.экран('экран-умра-и-хадж');
    await п.снимок('hajj-section-dark');
    await п.безПроблем('тёмная: нет ошибок');
    await контекст.close();
  }
  {
    const { контекст, стр, проблемы } = await новаяСтраница(браузер, база, { ширина: 360, высота: 640 });
    const п = помощники(стр, проблемы, '360');
    const экранПо = (хэш) =>
      ({ '#/umra': 'экран-умра', '#/umra/gps-test': 'экран-умра-gps', '#/hajj': 'экран-умра-и-хадж', '#/hajj?p=hajj': 'экран-хадж', '#/hajj?p=madina': 'экран-медина', '#/hajj?p=duas': 'экран-дуа-паломника' })[хэш] ?? 'экран-шаг-умры';
    const адреса = [
      '#/umra', ...набор.шаги.map((ш) => `#/umra/step?n=${ш.номер}`), '#/umra/gps-test',
      '#/hajj', '#/hajj?p=hajj', ...данные.гиды.хадж.map((ш) => `#/hajj?n=${ш.номер}&p=hajj`),
      '#/hajj?p=madina', ...данные.гиды.медина.map((ш) => `#/hajj?n=${ш.номер}&p=madina`), '#/hajj?p=duas',
    ];
    for (const хэш of адреса) {
      await стр.goto(адрес(хэш));
      await п.экран(экранПо(хэш));
      await п.безГоризонтальнойПрокрутки(хэш);
    }
    await п.безПроблем('360: нет ошибок');
    await контекст.close();
  }

  // ── 8. Произношение (владелец 30.11.2026: «аудио… чтобы могли прослушать и за ним говорить») ──
  console.log('\n══ Умра: произношение дуа (свой сервер с подделкой аудио) ══');
  {
    const хисн = [...new Set(набор.дуа.filter((д) => д.аудио?.вид === 'хисн').map((д) => д.аудио.хисн))];
    const ТОН = тон(1.2, 520);
    const ТОН_АЯТА = тон(20, 300);
    const sha = crypto.createHash('sha256').update(ТОН).digest('hex');
    // Суммы из данных (content/dhikr/audio.json, 30.11.2026), если записаны: клиент сверяет список сервера с ними.
    const суммыДанных = new Map(набор.дуа.filter((д) => д.аудио?.вид === 'хисн' && д.аудио.sha256).map((д) => [д.аудио.хисн, { sha256: д.аудио.sha256, bytes: д.аудио.байт }]));
    const отдано = [];
    const сервер = await запуститьСервер({
      порт: 0,
      аудио: (путь) => {
        отдано.push(путь);
        if (путь === '/aiustaz-audio/hisn/index.json') return { тип: 'application/json', тело: Buffer.from(JSON.stringify({ version: 1, files: хисн.map((id) => ({ id, ...(суммыДанных.get(id) ?? { bytes: ТОН.length, sha256: sha }) })) })) };
        if (путь === '/aiustaz-audio/editions.json') return { тип: 'application/json', тело: Buffer.from(JSON.stringify({ version: 1, editions: [{ edition: 'ar.husary', bitrate: 128, count: 6236, bytes: 1, published: '2026-11-27T00:00:00Z' }] })) };
        if (/^\/aiustaz-audio\/hisn\/\d+\.mp3$/.test(путь)) return { тип: 'audio/wav', тело: ТОН };
        if (/^\/aiustaz-audio\/128\/ar\.husary\/\d+\.mp3$/.test(путь)) return { тип: 'audio/wav', тело: ТОН_АЯТА };
        return null;
      },
    });
    const б = сервер.адрес;
    const ждатьЗапрос = async (путь) => {
      for (let i = 0; i < 50 && !отдано.includes(путь); i++) await new Promise((р) => setTimeout(р, 100));
      return отдано.includes(путь);
    };
    const шагДуа = (id) => набор.шаги.find((ш) => ш.части.some((ч) => ч.дуа?.includes(id))).номер;
    let контекстА = null;
    try {
      const { контекст, стр, проблемы } = await новаяСтраница(браузер, б);
      контекстА = контекст;
      await контекст.addInitScript(() => {
        try {
          localStorage.setItem('aiustaz:audio-mirror-test', '1');
        } catch {}
      });
      const п = помощники(стр, проблемы, 'аудио');
      await стр.goto(б + '/index.html' + `#/umra/step?n=${шагДуа('talbiya')}`);
      await п.экран('экран-шаг-умры');
      await п.э('дуа-talbiya-аудио-слушать').waitFor({ timeout: 10000 });
      п.проверить(await п.есть('дуа-talbiya-аудио-повторять') && (await п.текст('дуа-talbiya-аудио-источник')) === 'Читает Хамад ад-Дурейхим · hisnmuslim.com', 'тальбия («Хисн» № 233): «Слушать», «Слушать и повторять», «Читает Хамад ад-Дурейхим · hisnmuslim.com»');
      await п.э('дуа-talbiya-аудио-повторять').click();
      п.проверить(await ждатьЗапрос('/aiustaz-audio/hisn/233.mp3'), 'запрос — свой домен /aiustaz-audio/hisn/233.mp3');
      await п.э('дуа-talbiya-аудио-очередь').waitFor({ timeout: 8000 });
      п.проверить((await п.текст('дуа-talbiya-аудио-очередь')) === 'Ваша очередь — повторите', 'тальбия: после записи — «Ваша очередь — повторите»');
      await п.э('дуа-talbiya-аудио-стоп').click();
      await п.э('дуа-talbiya-аудио-слушать').waitFor({ timeout: 5000 });

      await стр.goto(б + '/index.html' + `#/umra/step?n=${шагДуа('black-stone')}`);
      await п.экран('экран-шаг-умры');
      await п.э('дуа-black-stone-аудио-слушать').waitFor({ timeout: 10000 });
      п.проверить(!(await п.есть('дуа-black-stone-аудио-повторять')), 'хадис у Чёрного камня (основание, № 234): только «Слушать»');
      // Владелец 30.11.2026: «нужна транскрипция на языке устройства, так же как в дуа».
      п.проверить(/набиййу/.test(await п.э('дуа-black-stone-произношение').innerText()), 'хадис у Чёрного камня: транскрипция на языке интерфейса');
      const макам = дуа['maqam'];
      п.проверить(JSON.stringify(макам.аудио?.части?.[0]?.слова) === '[7,11]', 'аят у Макама: 2:125, слова 7–11 (по разметке)');
      await стр.goto(б + '/index.html' + `#/umra/step?n=${шагДуа('maqam')}`);
      await п.экран('экран-шаг-умры');
      await п.э('дуа-maqam-аудио-слушать').waitFor({ timeout: 10000 });
      await стр.waitForFunction(() => document.querySelector('[data-testid="дуа-maqam-аудио-слушать"]')?.getAttribute('aria-disabled') !== 'true', null, { timeout: 10000 });
      await п.э('дуа-maqam-аудио-слушать').click();
      п.проверить(await ждатьЗапрос('/aiustaz-audio/128/ar.husary/132.mp3'), 'аят у Макама — файл зеркала Хусари /aiustaz-audio/128/ar.husary/132.mp3');
      await п.э('дуа-maqam-аудио-стоп').waitFor({ timeout: 5000 });
      await стр.goto(б + '/index.html' + `#/umra/step?n=${шагДуа('safa-dua')}`);
      await п.экран('экран-шаг-умры');
      await п.э('дуа-safa-dua').waitFor({ timeout: 10000 });
      п.проверить(await стр.waitForFunction(() => navigator.mediaSession.playbackState !== 'playing', null, { timeout: 3000 }).then(() => true, () => false), 'уход со шага — звук остановлен');
      await стр.waitForTimeout(300);
      п.проверить(!(await п.есть('дуа-safa-dua-аудио-панель')), 'дуа на Сафе (часть записи «Хисн» № 236) — без кнопок аудио');
      await п.безПроблем('произношение: нет ошибок и запросов на другие адреса');
      await контекст.close();
      контекстА = null;
      await дваСуры(браузер, б, { папка, шаг: шагДуа('ikhlas'), ждатьЗапрос, отдано, помощники });
    } finally {
      if (контекстА) await контекстА.close().catch(() => undefined);
      await сервер.закрыть();
    }
  }
  return проверок;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { chromium } = require('playwright');
  const сервер = await запуститьСервер({ порт: 0 });
  const браузер = await chromium.launch();
  try {
    const н = await умраСквозной(браузер, сервер.адрес);
    console.log(`\nOK: «Умра» — ${н} проверок`);
  } catch (е) {
    console.error('\n' + (е?.stack ?? е));
    process.exitCode = 1;
  } finally {
    await браузер.close();
    await сервер.закрыть();
  }
}
