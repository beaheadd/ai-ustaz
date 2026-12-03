#!/usr/bin/env node
/**
 * Сквозной тест чтения со слежением голосом — «По памяти» и «С подсветкой» (#/quran/hifz; владелец 03.12.2026: «как в
 * Тартиле… в Коране подключи обычный Whisper»; screens/HifzScreen.tsx, speech/sled.ts, speech/stream.web.ts). Одна
 * сборка, имя хоста решает (speech/flag.ts):
 *   1. aiustaz.pro: меню вида суры 112 → «Читать по памяти» и «Читать с подсветкой»; текст скрыт — у скрытых слов нет
 *      текста в DOM, видны рамки и номера аятов; «Читать» → ИИ-предупреждение QML + согласие режима (кусками, удаляется
 *      сразу) → микрофон (фальшивый: файл с «голосом» и паузами) открыт непрерывно → куски уходят на
 *      POST /api/speech/v1/sled (подменён): sura, aya, word, final, to_aya + audio WAV; узнанные слова проявляются
 *      (побайтно = копия Tanzil для показа), последнее — data-cursor; якорь следующего куска — место после узнанного;
 *      длинный пропуск — «открыто» (нейтрально, без «Ошибка»); «Стоп» — запросов больше нет; «Подсмотреть аят»;
 *      сура открыта → «Следующая сура»; вид «Мусхаф» — те же состояния; «Начать заново»; согласие помнится (v2);
 *   2. «С подсветкой» (o=1): весь текст на месте (Tanzil), слово, до которого дошли, — на подложке, кнопок «Подсмотреть»
 *      нет; конец суры — микрофон закрывается сам;
 *   3. batr.kz: в меню вида пунктов нет; прямой адрес — «работает на aiustaz.pro», запросов к сервису нет;
 * и всё время: без исключений, ошибок консоли, нарушений CSP, чужих адресов и чужих ключей localStorage, без
 * горизонтальной прокрутки (412 и 360 px).
 * HIFZ_SHOTS=папка — снимки 412×800 (deviceScaleFactor 2), светлая и тёмная тема: hifz-<что>-<тема>.png.
 * Запуск (из app/, после сборки): node scripts/e2e-hifz.mjs (DIST=папка сборки); из e2e.mjs — поПамятиСквозной()
 * (E2E_HIFZ=0 — пропустить).
 */
import fs from 'node:fs';
import os from 'node:os';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { запуститьСервер } from './serve-test.mjs';
import { данныеКорана } from './e2e-quran.mjs';

const require = createRequire(import.meta.url);
const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ВРЕМЯ = '2026-12-03T17:33:00+05:00';
const АРАБСКИЙ = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/;
const ЗНАК = /^[ۖ-ۜ۞۩]$/;
const ФЛАГИ = ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'];

/** «Голос» для фальшивого микрофона: 1,6 с тона и 1 с тишины по кругу (Chrome крутит файл) — паузы режут куски. */
function файлГолоса() {
  const ч = 16000;
  const отсчёты = [];
  for (let круг = 0; круг < 4; круг++) {
    for (let i = 0; i < 1.6 * ч; i++) отсчёты.push(Math.round(9000 * Math.sin((2 * Math.PI * 220 * i) / ч)));
    for (let i = 0; i < 1.0 * ч; i++) отсчёты.push(0);
  }
  const б = Buffer.alloc(44 + отсчёты.length * 2);
  б.write('RIFF', 0); б.writeUInt32LE(36 + отсчёты.length * 2, 4); б.write('WAVE', 8); б.write('fmt ', 12);
  б.writeUInt32LE(16, 16); б.writeUInt16LE(1, 20); б.writeUInt16LE(1, 22); б.writeUInt32LE(ч, 24); б.writeUInt32LE(ч * 2, 28);
  б.writeUInt16LE(2, 32); б.writeUInt16LE(16, 34); б.write('data', 36); б.writeUInt32LE(отсчёты.length * 2, 40);
  отсчёты.forEach((х, i) => б.writeInt16LE(х, 44 + i * 2));
  const файл = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'hifz-')), 'golos.wav');
  fs.writeFileSync(файл, б);
  return файл;
}
const ПРОГРЕСС = { версия: 1, язык: 'ru', предупреждениеПоказано: false, пояснениеМикрофонаПоказано: true, согласиеПроверкиГолосом: false, уроки: {}, дниЗанятий: [], онбордингПройден: true };
const ТЕЛЕФОН = (снимки) => ({
  viewport: { width: 412, height: 800 },
  deviceScaleFactor: снимки ? 2 : 1,
  isMobile: true,
  hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
});

/** Поля multipart-запроса (без audio) и тип/размер audio. */
function разобратьФорму(запрос) {
  const тело = запрос.postDataBuffer() ?? Buffer.alloc(0);
  const тип = запрос.headers()['content-type'] ?? '';
  const граница = тип.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
  const поля = {};
  let аудио = null;
  for (const кусок of тело.toString('latin1').split('--' + (граница?.[1] ?? граница?.[2]))) {
    const м = /name="([^"]+)"[^]*?\r\n\r\n([^]*)\r\n$/.exec(кусок);
    if (!м) continue;
    if (м[1] === 'audio') аудио = { байт: м[2].length, wav: м[2].startsWith('RIFF') && м[2].slice(8, 12) === 'WAVE', тип: /Content-Type: ([^\r\n]+)/i.exec(кусок)?.[1] ?? '' };
    else поля[м[1]] = Buffer.from(м[2], 'latin1').toString('utf8');
  }
  return { поля, аудио };
}

export async function поПамятиСквозной({ папка = process.env.DIST ? path.resolve(process.env.DIST) : path.join(корень, 'dist'), папкаСнимков = process.env.HIFZ_SHOTS || null } = {}) {
  if (папкаСнимков) fs.mkdirSync(папкаСнимков, { recursive: true });
  const данные = данныеКорана(папка);
  const словаПоказа = (а) => данные.сура(112).аяты[а - 1].текст.split(' ').filter((т) => !ЗНАК.test(т));
  const сервер = await запуститьСервер({ порт: 0, папка });
  const порт = new URL(сервер.адрес).port;
  const { chromium } = require('playwright');
  // Микрофон — только в защищённом контексте: http://aiustaz.pro:порт в тесте считаем им (на проде — HTTPS). Флаг
  // --unsafely-treat-insecure-origin-as-secure понимает только полный Chromium (channel 'chromium'), не headless shell.
  const браузер = await chromium.launch({
    channel: 'chromium',
    args: [...ФЛАГИ, `--use-file-for-fake-audio-capture=${файлГолоса()}`, `--host-resolver-rules=MAP aiustaz.pro 127.0.0.1, MAP batr.kz 127.0.0.1`, `--unsafely-treat-insecure-origin-as-secure=http://aiustaz.pro:${порт}`],
  });
  let проверок = 0;

  async function новаяСтраница(хост, { схема = 'light', снимки = false, ширина = 412 } = {}) {
    const база = `http://${хост}:${порт}`;
    const контекст = await браузер.newContext({ ...ТЕЛЕФОН(снимки), viewport: { width: ширина, height: 800 }, colorScheme: схема, locale: 'ru-RU', timezoneId: 'Asia/Almaty' });
    await контекст.addInitScript(
      ({ прогресс, тёмная }) => {
        window.__csp = [];
        document.addEventListener('securitypolicyviolation', (е) => window.__csp.push(е.blockedURI + ' ' + е.violatedDirective));
        try {
          if (!localStorage.getItem('aiustaz:progress.v1')) localStorage.setItem('aiustaz:progress.v1', JSON.stringify(прогресс));
          localStorage.setItem('aiustaz:quran-reciter-asked.v1', '1');
          if (тёмная && !localStorage.getItem('aiustaz:theme.v1')) localStorage.setItem('aiustaz:theme.v1', JSON.stringify({ версия: 1, режим: 'тёмная' }));
        } catch {}
      },
      { прогресс: ПРОГРЕСС, тёмная: схема === 'dark' },
    );
    const стр = await контекст.newPage();
    await стр.clock.setFixedTime(new Date(ВРЕМЯ));
    const проблемы = [];
    const кСервису = [];
    стр.on('request', (з) => {
      const u = з.url();
      if (u.includes('/api/speech')) кСервису.push(u);
      if (!u.startsWith(база + '/') && !u.startsWith('data:') && !u.startsWith('blob:')) проблемы.push('запрос на другой адрес: ' + u);
    });
    стр.on('console', (с) => {
      if (с.type() === 'error') проблемы.push('ошибка в консоли: ' + с.text());
    });
    стр.on('pageerror', (о) => проблемы.push('исключение на странице: ' + о.message));
    // Подменённый сервис слежения: очередь ответов (кончилась — «тишина»); запросы — разобранные поля.
    const запросы = [];
    const ответы = [];
    await стр.route('**/api/speech/v1/sled', async (маршрут) => {
      запросы.push(разобратьФорму(маршрут.request()));
      const о = ответы.shift() ?? { статус: 'тишина', слова: [], позиция: null, конец: false, длительность_сек: 1 };
      await маршрут.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(о) });
    });
    return { база, контекст, стр, проблемы, кСервису, запросы, ответы };
  }

  const помощники = (стр, проблемы, имя) => {
    const э = (id) => стр.getByTestId(id).first();
    const есть = async (id) => (await стр.getByTestId(id).count()) > 0;
    const текстЭ = async (id) => (await э(id).innerText()).trim();
    const проверить = (условие, что) => {
      проверок += 1;
      if (!условие) throw new Error(`[по памяти: ${имя}] НЕ ВЫПОЛНЕНО: ${что}`);
      console.log(`  ✓ ${что}`);
    };
    const безПроблем = async (что) => {
      for (const н of await стр.evaluate(() => window.__csp ?? [])) проблемы.push('нарушение CSP: ' + н);
      for (const к of await стр.evaluate(() => Object.keys(localStorage))) if (!к.startsWith('aiustaz:')) проблемы.push('чужой ключ в localStorage: ' + к);
      проверить(проблемы.length === 0, что + (проблемы.length ? ':\n      ' + проблемы.join('\n      ') : ''));
    };
    const безГоризонтальнойПрокрутки = async (где) => {
      const лишнее = await стр.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      проверить(лишнее <= 1, `${где}: нет горизонтальной прокрутки (лишние ${лишнее} px)`);
    };
    /** Слова аята на экране: [{ номер, состояние, текст (исходный Tanzil — data-o раскрыты) }]. */
    const слова = (а) =>
      стр.evaluate((а) => {
        return [...document.querySelectorAll(`[data-testid^="по-памяти-слово-${а}-"]`)].map((е) => {
          const к = е.cloneNode(true);
          к.querySelectorAll('[data-o]').forEach((х) => х.replaceWith(х.getAttribute('data-o')));
          return { номер: Number(е.getAttribute('data-testid').split('-').pop()), состояние: е.getAttribute('data-state'), текст: к.textContent };
        });
      }, а);
    const состояния = async (а) => (await слова(а)).map((с) => с.состояние).join(',');
    /** Открытые слова = слова копии для показа (без знаков остановки внутри группы). */
    const сверитьСТанзил = async (а, где) => {
      const ждём = словаПоказа(а);
      const плохие = (await слова(а)).filter((с) => с.состояние !== 'скрыто' && с.текст.split(' ').filter((т) => !ЗНАК.test(т)).join(' ') !== ждём[с.номер - 1]);
      const скрытыеСТекстом = (await слова(а)).filter((с) => с.состояние === 'скрыто' && с.текст.length > 0);
      проверить(плохие.length === 0 && скрытыеСТекстом.length === 0, `${где}: открытые слова аята 112:${а} побайтно = Tanzil, у скрытых текста в DOM нет`);
    };
    const снимок = async (файл) => {
      if (!папкаСнимков) return;
      await стр.evaluate(() => document.fonts.ready);
      await стр.waitForTimeout(400);
      await стр.screenshot({ path: path.join(папкаСнимков, файл + '.png') });
    };
    return { э, есть, текстЭ, проверить, безПроблем, безГоризонтальнойПрокрутки, слова, состояния, сверитьСТанзил, снимок };
  };

  const ок = (слова, позиция, конец = false) => ({ статус: 'ок', слова, позиция, конец, длительность_сек: 2, время_мс: 400 });
  /** Ждать, пока очередь ответов опустеет (сервис их отдал) и экран обновится. */
  async function дождатьсяОтветов(с, п, что) {
    for (let i = 0; i < 150 && с.ответы.length > 0; i++) await с.стр.waitForTimeout(100);
    п.проверить(с.ответы.length === 0, `${что}: куски записи ушли на /api/speech/v1/sled, ответы получены`);
    await с.стр.waitForTimeout(300);
  }

  try {
    // ── 1. aiustaz.pro, светлая и тёмная тема ──
    for (const схема of ['light', 'dark']) {
      const главная = схема === 'light';
      console.log(`\n══ «По памяти» (Whisper): aiustaz.pro, ${главная ? 'день' : 'ночь'} ══`);
      const с = await новаяСтраница('aiustaz.pro', { схема, снимки: !!папкаСнимков });
      const { стр } = с;
      const п = помощники(стр, с.проблемы, схема);
      await стр.goto(с.база + '/index.html#/quran/sura?n=112');
      await п.э('сура-вид').waitFor({ timeout: 15000 });
      await п.э('сура-вид').click();
      await п.э('вид-по-памяти').waitFor({ timeout: 5000 });
      п.проверить(/Читать по памяти/.test(await п.текстЭ('вид-по-памяти')) && /Читать с подсветкой/.test(await п.текстЭ('вид-подсветка')), 'меню вида суры: «Читать по памяти» и «Читать с подсветкой» (только на своём домене)');
      await п.э('вид-по-памяти').click();
      await п.э('экран-по-памяти').waitFor({ timeout: 15000 });
      await стр.waitForFunction(() => location.hash.startsWith('#/quran/hifz?n=112'), null, { timeout: 5000 });
      await п.э('по-памяти-аят-1').waitFor({ timeout: 15000 });
      п.проверить(true, 'экран «По памяти» открыт: #/quran/hifz?n=112');
      if (главная) await п.э('по-памяти-вид-обычный').click();
      for (const а of [1, 2, 3]) п.проверить((await п.состояния(а)).split(',').every((х) => х === 'скрыто'), `аят ${а}: все слова скрыты (рамки)`);
      const арабскийВСкрытых = await стр.evaluate((re) => [...document.querySelectorAll('[data-testid^="по-памяти-аят-"]')].some((е) => new RegExp(re).test(е.textContent.replace(/[٠-٩]/g, ''))), АРАБСКИЙ.source);
      п.проверить(!арабскийВСкрытых, 'в скрытых аятах нет арабского текста в DOM (только номера)');
      п.проверить(/Аятов открыто: 0 из 4/.test(await п.текстЭ('по-памяти-счёт')), 'счётчик: «Аятов открыто: 0 из 4 · 00:00»');
      await п.безГоризонтальнойПрокрутки('скрытый текст, 412 px');
      await п.снимок(`hifz-скрыто-${схема}`);

      // Первое «Читать» — ИИ-предупреждение QML и согласие режима.
      await п.э('по-памяти-читать').click();
      await п.э('по-памяти-согласие').waitFor({ timeout: 5000 });
      // Предупреждение само грузит lesson0.json — ждём его, а не смотрим мгновенно.
      const предупреждение = await п.э('предупреждение-ии-по-памяти').waitFor({ timeout: 10000 }).then(() => true, () => false);
      п.проверить(предупреждение, 'перед первым чтением — ИИ-предупреждение QML (ещё не показано)');
      п.проверить(/кусочками/.test(await п.текстЭ('по-памяти-согласие')) && /удаляется сразу после распознавания/.test(await п.текстЭ('по-памяти-согласие')), 'согласие режима: запись уходит кусками и удаляется сразу');
      п.проверить(с.кСервису.length === 0, 'до согласия запросов к сервису нет');
      await п.снимок(`hifz-согласие-${схема}`);
      с.ответы.push(ок([[1, 1], [1, 2]], { аят: 1, слово: 3 }));
      await п.э('по-памяти-согласие-да').click();
      await п.э('по-памяти-стоп').waitFor({ timeout: 10000 });
      п.проверить(/Слушаю/.test(await п.текстЭ('по-памяти-сообщение')), 'микрофон открыт: «Слушаю… Читайте — слова проявляются»');
      await дождатьсяОтветов(с, п, 'первые слова');
      const з1 = с.запросы[0];
      п.проверить(
        з1 && з1.поля.sura === '112' && з1.поля.aya === '1' && з1.поля.word === '1' && /^[01]$/.test(з1.поля.final) && з1.поля.to_aya === '4' && Object.keys(з1.поля).length === 5,
        `запрос: sura=112, aya=1, word=1, final, to_aya=4 (${JSON.stringify(з1?.поля)})`,
      );
      п.проверить(з1?.аудио?.wav && з1.аудио.байт > 44 && з1.аудио.байт < 16000 * 2 * 13 + 100, `audio — WAV 16 кГц, кусок ≤ 13 с (${з1?.аудио?.байт} байт)`);
      п.проверить((await п.состояния(1)) === 'прочитано,прочитано,скрыто,скрыто', 'аят 1: слова 1, 2 проявились, 3–4 скрыты');
      п.проверить((await стр.getAttribute('[data-testid="по-памяти-слово-1-2"]', 'data-cursor')) === '1', 'последнее узнанное слово (1:2) — курсор, цветом');
      await п.сверитьСТанзил(1, 'после ответа');
      await п.снимок(`hifz-слова-${схема}`);

      // Дальше: 1:3, 1:4, 2:1 → якорь следующего куска — 2:2.
      с.ответы.push(ок([[1, 3], [1, 4], [2, 1]], { аят: 2, слово: 2 }));
      await дождатьсяОтветов(с, п, 'продолжение');
      п.проверить((await п.состояния(1)) === 'прочитано,прочитано,прочитано,прочитано' && (await п.состояния(2)) === 'прочитано,скрыто', 'аят 1 открыт целиком, 2:1 проявилось');
      п.проверить(/Аятов открыто: 1 из 4/.test(await п.текстЭ('по-памяти-счёт')), 'счётчик: 1 из 4');
      for (let i = 0; i < 80 && !с.запросы.some((з) => з.поля.aya === '2' && з.поля.word === '2'); i++) await стр.waitForTimeout(100);
      п.проверить(с.запросы.some((з) => з.поля.aya === '2' && з.поля.word === '2'), 'следующий кусок — с места после узнанного (aya=2, word=2)');
      п.проверить(с.запросы.every((з) => з.аудио?.wav), 'все куски — WAV');

      // Пропуск больше двух слов — «открыто» (нейтрально), без «Ошибка».
      с.ответы.push(ок([[4, 1]], { аят: 4, слово: 2 }));
      await дождатьсяОтветов(с, п, 'перескок');
      п.проверить((await п.состояния(2)) === 'прочитано,открыто' && (await п.состояния(3)).split(',').every((х) => х === 'открыто'), 'пропуск 2:2–3:4 — «открыто» (бледнее), не «ошибка»');
      await п.сверитьСТанзил(3, 'открыто');
      п.проверить(!/Ошибка/.test(await стр.evaluate(() => document.body.innerText)), 'нигде нет «Ошибка»');

      // «Стоп» — микрофон закрыт, запросов больше нет.
      await п.э('по-памяти-стоп').click();
      await п.э('по-памяти-читать').waitFor({ timeout: 10000 });
      await стр.waitForTimeout(800);
      const послеСтопа = с.запросы.length;
      await стр.waitForTimeout(3000);
      п.проверить(с.запросы.length === послеСтопа, '«Стоп»: микрофон закрыт, кусков больше нет');
      п.проверить(/Продолжить с аята 4/.test(await п.текстЭ('по-памяти-читать')), 'кнопка — «Продолжить с аята 4»');

      // «Подсмотреть аят» — остаток аята 4 «с помощью»; сура открыта.
      await п.э('по-памяти-подсмотреть-аят').click();
      п.проверить((await п.состояния(4)) === 'прочитано,подсмотрено,подсмотрено,подсмотрено,подсмотрено', '«Подсмотреть аят»: остаток аята 4 открыт «с помощью»');
      await п.сверитьСТанзил(4, 'подсмотрено');
      п.проверить(/Аятов открыто: 4 из 4/.test(await п.текстЭ('по-памяти-счёт')) && (await п.есть('по-памяти-следующая')), 'сура открыта: 4 из 4, «Следующая сура»');
      п.проверить(/\d\d:\d\d$/.test(await п.текстЭ('по-памяти-счёт')), 'время сессии — мм:сс (личный счётчик)');

      // Вид «Мусхаф» — те же состояния, текст = Tanzil.
      await п.э('по-памяти-вид-мусхаф').click();
      await стр.waitForTimeout(300);
      п.проверить((await п.состояния(1)) === 'прочитано,прочитано,прочитано,прочитано' && (await п.состояния(2)) === 'прочитано,открыто', '«Мусхаф»: те же состояния слов');
      for (const а of [1, 2, 3, 4]) await п.сверитьСТанзил(а, '«Мусхаф»');
      await п.безГоризонтальнойПрокрутки('«Мусхаф»');
      await п.снимок(`hifz-мусхаф-${схема}`);
      if (главная) {
        await стр.setViewportSize({ width: 360, height: 760 });
        await п.безГоризонтальнойПрокрутки('«Мусхаф», 360 px');
        await п.э('по-памяти-вид-обычный').click();
        await п.безГоризонтальнойПрокрутки('«Обычный», 360 px');
        await стр.setViewportSize({ width: 412, height: 800 });
      }

      // Начать заново — всё скрыто; согласие помнится; конец суры — микрофон закрывается сам.
      await п.э('по-памяти-заново').click();
      п.проверить((await п.состояния(1)).split(',').every((х) => х === 'скрыто') && /Аятов открыто: 0 из 4/.test(await п.текстЭ('по-памяти-счёт')), '«Начать заново»: всё скрыто, 0 из 4');
      с.ответы.push(ок([1, 2, 3, 4].map((н) => [1, н]).concat([[2, 1], [2, 2], [3, 1], [3, 2], [3, 3], [3, 4], [4, 1], [4, 2], [4, 3], [4, 4], [4, 5]]), { аят: 4, слово: 6 }, true));
      await п.э('по-памяти-читать').click();
      п.проверить(!(await п.есть('по-памяти-согласие')), 'второй раз согласия нет (aiustaz:hifz-consent.v2)');
      await дождатьсяОтветов(с, п, 'вся сура');
      await п.э('по-памяти-следующая').waitFor({ timeout: 5000 });
      п.проверить(/Сура открыта до конца/.test(await п.текстЭ('по-памяти-сообщение')) && !(await п.есть('по-памяти-стоп')), 'конец суры: «Сура открыта до конца», микрофон закрыт');
      п.проверить(JSON.parse(await стр.evaluate(() => localStorage.getItem('aiustaz:progress.v1'))).предупреждениеПоказано === true, 'ИИ-предупреждение отмечено показанным');
      const ключи = await стр.evaluate(() => Object.keys(localStorage).join(','));
      п.проверить(!/audio|запис|wav|blob/i.test(ключи), `в localStorage нет записи голоса (${ключи})`);

      // ── 2. «С подсветкой»: текст открыт, курсор на подложке ──
      await стр.goto(с.база + '/index.html#/quran/hifz?n=112&o=1');
      await п.э('по-памяти-аят-1').waitFor({ timeout: 15000 });
      п.проверить(/С подсветкой/.test(await стр.evaluate(() => document.body.innerText)), '«С подсветкой»: заголовок');
      for (const а of [1, 2, 3, 4]) {
        const сл = await п.слова(а);
        п.проверить(сл.length > 0 && сл.every((х, i) => х.текст.split(' ').filter((т) => !ЗНАК.test(т)).join(' ') === словаПоказа(а)[i]), `«С подсветкой»: аят ${а} — весь текст на месте, побайтно Tanzil`);
      }
      п.проверить(!(await п.есть('по-памяти-подсмотреть')) && !(await п.есть('по-памяти-подсмотреть-аят')), '«С подсветкой»: кнопок «Подсмотреть» нет');
      с.ответы.push(ок([[1, 1], [1, 2]], { аят: 1, слово: 3 }));
      await п.э('по-памяти-читать').click();
      await дождатьсяОтветов(с, п, '«С подсветкой»');
      const подложка = await стр.evaluate(() => {
        const ф = (id) => getComputedStyle(document.querySelector(`[data-testid="${id}"]`)).backgroundColor;
        return { курсор: ф('по-памяти-слово-1-2'), другое: ф('по-памяти-слово-1-1') };
      });
      п.проверить((await стр.getAttribute('[data-testid="по-памяти-слово-1-2"]', 'data-cursor')) === '1' && подложка.курсор !== подложка.другое && подложка.курсор !== 'rgba(0, 0, 0, 0)', `слово, до которого дошли, — на подложке (${подложка.курсор})`);
      await п.снимок(`hifz-подсветка-${схема}`);
      await п.э('по-памяти-стоп').click();
      await п.э('по-памяти-читать').waitFor({ timeout: 10000 });
      await п.безГоризонтальнойПрокрутки('«С подсветкой»');
      await п.безПроблем(`aiustaz.pro (${схема}): без ошибок`);
      await с.контекст.close();
    }

    // ── 4. batr.kz — режима нет ──
    console.log('\n══ «По памяти»: batr.kz — нет (QML) ══');
    {
      const с = await новаяСтраница('batr.kz');
      const п = помощники(с.стр, с.проблемы, 'batr.kz');
      await с.стр.goto(с.база + '/index.html#/quran/sura?n=112');
      await п.э('сура-вид').waitFor({ timeout: 15000 });
      await п.э('сура-вид').click();
      await п.э('сура-меню').waitFor({ timeout: 5000 });
      п.проверить(!(await п.есть('вид-по-памяти')) && !(await п.есть('вид-подсветка')), 'batr.kz: в меню вида нет «Читать по памяти» и «Читать с подсветкой»');
      await с.стр.keyboard.press('Escape');
      await с.стр.goto(с.база + '/index.html#/quran/hifz?n=112');
      await п.э('по-памяти-недоступно').waitFor({ timeout: 15000 });
      п.проверить(/aiustaz\.pro/.test(await п.текстЭ('по-памяти-недоступно')) && !(await п.есть('по-памяти-читать')), 'batr.kz, прямой адрес: «…работает на нашем сайте aiustaz.pro», кнопки «Читать» нет');
      п.проверить(с.кСервису.length === 0, 'batr.kz: запросов к сервису нет');
      await п.безПроблем('batr.kz: без ошибок');
      await с.контекст.close();
    }
  } finally {
    await браузер.close();
    await сервер.закрыть();
  }
  console.log(`\n«По памяти» и «С подсветкой»: ${проверок} проверок пройдено.`);
  return проверок;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  поПамятиСквозной().catch((е) => {
    console.error(е?.stack ?? е);
    process.exit(1);
  });
}
