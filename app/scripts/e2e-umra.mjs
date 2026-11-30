#!/usr/bin/env node
/**
 * Сквозной тест «Умра» — пошаговый гид (Playwright, Chromium): #/umra, #/umra/step?n=, #/umra/gps-test.
 * Решение владельца 29.11.2026 (Медина, перед умрой): «Все обряды умры, чтобы всё визуально было показано, где и что
 * делается. И эти дуа, которые нужно говорить, чтобы было удобно». Экран — screens/UmraScreen.tsx (ленивый чанк), данные —
 * dist/umra (tools/umra/build_umra.py).
 *
 * Сценарии (телефон 390×844, язык ru выбран, ИИ-предупреждение показано):
 *   1. вход с главной (широкая плитка «Умра») и из «Ещё», из «Учимся намазу»; список — все шаги, плашка «Черновик»;
 *   2. все шаги открываются по «Далее» (позиция «Шаг n из N», плашка черновика), арабский каждого дуа = данным побайтно,
 *      «Назад» и «Все шаги» на последнем;
 *   3. таваф: схема Каабы, счётчик 1→7 (номер круга, подсказка), «−1», «Сбросить» (с подтверждением), счёт после
 *      перезагрузки страницы сохраняется;
 *   4. са‘й: схема Сафа–Марва, подсказка «к Марве» / «к Сафе», счёт 7 — «са‘й завершён на Марве»;
 *   5. проба GPS #/umra/gps-test открывается, без нажатия геолокация НЕ запрашивается;
 *   6. без сети: после первого захода гид открывается в той же вкладке (данные в памяти) и после перезагрузки с
 *      service worker (флаг aiustaz:sw-test на 127.0.0.1, как e2e-offline.mjs);
 *   7. тёмная тема — карточка счётчика тёмная; 360×640 — без горизонтальной прокрутки;
 *   8. произношение (владелец 30.11.2026) — свой сервер с подделкой /aiustaz-audio/ (тоны): тальбия («Хисн» № 233) —
 *      «Слушать» и «Слушать и повторять», запрос /aiustaz-audio/hisn/233.mp3 своего домена; хадис у Чёрного камня
 *      (основание, № 234) — только «Слушать»; дуа на Сафе (часть записи «Хисн») — без кнопок; аят у Макама (2:125,
 *      слова 7–11 по разметке) — файл зеркала Хусари; уход со шага — тишина;
 * и всё время: нет ошибок в консоли, исключений, запросов на другие адреса, чужих ключей localStorage.
 * Снимки (E2E_SHOTS=<папка>): umra-list-<light|dark>.png, umra-tawaf-<…>.png, umra-sai-<…>.png — 390×844.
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

async function новаяСтраница(браузер, база, { ширина = 390, высота = 844, тёмная = false, sw = false } = {}) {
  const контекст = await браузер.newContext({
    viewport: { width: ширина, height: высота }, deviceScaleFactor: 1, isMobile: true, hasTouch: true,
    locale: 'ru-RU', timezoneId: 'Asia/Almaty', colorScheme: тёмная ? 'dark' : 'light', serviceWorkers: sw ? 'allow' : 'block',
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
    { прогресс: ПРОГРЕСС('ru'), тёмная, sw },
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

export async function умраСквозной(браузер, база) {
  const папка = process.env.DIST ? path.resolve(process.env.DIST) : path.join(корень, 'dist');
  const набор = наборУмры(папка);
  const N = набор.шаги.length;
  const дуа = Object.fromEntries(набор.дуа.map((д) => [д.id, д]));
  const таваф = набор.шаги.find((ш) => ш.счётчик === 'таваф').номер;
  const саи = набор.шаги.find((ш) => ш.счётчик === 'саи').номер;
  const адрес = (хэш) => база + '/index.html' + хэш;

  console.log('\n══ Умра: входы, шаги, дуа, счётчики (ru, 390×844) ══');
  {
    const { контекст, стр, проблемы } = await новаяСтраница(браузер, база);
    const п = помощники(стр, проблемы, 'ru');
    // 1. Входы
    await стр.goto(адрес('#/'));
    await п.э('главная-раздел-умра').waitFor({ timeout: 20000 });
    п.проверить((await п.текст('главная-раздел-умра')).includes('Умра') && !(await п.есть('главная-умра')), 'на главной — плитка «Умра» в сетке (широкой нет; владелец 30.11.2026)');
    await п.э('главная-раздел-умра').click();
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
    await п.экран('экран-умра', '#/umra');
    п.проверить(true, '«Учимся намазу» → «Умра» → #/umra');

    // 2. Все шаги по «Далее»; арабский — побайтно = данным.
    await п.э('умра-шаг-1').click();
    await п.экран('экран-шаг-умры', '#/umra/step?n=1');
    for (let н = 1; н <= N; н++) {
      await стр.waitForFunction((а) => location.hash === а, `#/umra/step?n=${н}`, { timeout: 5000 });
      await п.экран('экран-шаг-умры');
      п.проверить((await п.текст('шаг-позиция')) === `Шаг ${н} из ${N}` && (await п.есть('шаг-черновик')), `шаг ${н}: «Шаг ${н} из ${N}», плашка черновика`);
      const ш = набор.шаги[н - 1];
      for (const id of ш.части.flatMap((ч) => ч.дуа ?? [])) {
        const ar = await стр.evaluate((id) => [...document.querySelectorAll(`[data-testid="дуа-${id}-ar"] > *`)].map((е) => е.textContent), id);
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
    for (let к = 1; к <= 7; к++) await п.э('счётчик-таваф-плюс').click();
    п.проверить((await п.текст('счётчик-таваф-номер')) === 'Таваф: 7 из 7' && (await п.текст('счётчик-таваф-подсказка')).includes('Макаму Ибрахима'), 'таваф: 7 кругов — «Таваф: 7 из 7», дальше — Макам Ибрахим');
    п.проверить(await п.э('счётчик-таваф-плюс').isDisabled(), 'таваф: после 7 кнопка «Круг пройден» неактивна');
    await п.э('счётчик-таваф-минус').click();
    п.проверить((await п.текст('счётчик-таваф-номер')) === 'Круг 7 из 7', '«−1» — снова седьмой круг');
    await стр.reload();
    await п.экран('экран-шаг-умры');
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
    await п.безПроблем('тёмная: нет ошибок');
    await контекст.close();
  }
  {
    const { контекст, стр, проблемы } = await новаяСтраница(браузер, база, { ширина: 360, высота: 640 });
    const п = помощники(стр, проблемы, '360');
    for (const хэш of ['#/umra', ...набор.шаги.map((ш) => `#/umra/step?n=${ш.номер}`), '#/umra/gps-test']) {
      await стр.goto(адрес(хэш));
      await п.экран(хэш === '#/umra' ? 'экран-умра' : хэш.includes('gps') ? 'экран-умра-gps' : 'экран-шаг-умры');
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
