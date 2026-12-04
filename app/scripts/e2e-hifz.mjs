#!/usr/bin/env node
/**
 * Сквозной тест слежения за чтением прямо на экране суры (владелец 03.12.2026: «где мы читаем Коран, там же есть кнопка
 * записи… Нажимаешь, говоришь, он выделяет. Глазок… нажимаешь, аят исчезает, ты читаешь, он появляется. Точно так же,
 * как в Тартиле… не выходя из этого меню»; quran/readAlong.ts, screens/quran/ReadAlongSheet.tsx, speech/sled.ts,
 * speech/stream.web.ts). Одна сборка, имя хоста решает (speech/flag.ts):
 *   1. aiustaz.pro, сура 112 (день — вид «по аятам», ночь — «сплошной»): у плавающих кнопок — 🎤 (сура-записать) и глазок
 *      (сура-глаз). Первое 🎤 → лист: только «Как это работает» (без сервера и ИИ-предупреждения — владелец
 *      04.12.2026); «Не сейчас» — запросов нет; «Понятно, начать» → 🎤 красная, окошко записи (время м:сс, «Читайте —
 *      я слушаю», потом читаемое слово — слово Tanzil по номеру и «Аят N»), микрофон (фальшивый: «голос» с паузами) открыт непрерывно → куски на
 *      POST /api/speech/v1/sled (подменён): sura, aya, word, final, to_aya, search (пока место не найдено) + audio Ogg Opus
 *      (сжатие перед отправкой, 04.12.2026); слово, до которого дошли, — на
 *      подложке (data-sled-now); повторное 🎤 — микрофон закрыт, кусков больше нет. Глазок — текст скрыт (data-sled-hide:
 *      прозрачный, в DOM побайтно Tanzil — ничего не «исправляем»), перевод скрытого аята скрыт; читаешь — слова
 *      проявляются; перескок — проявляется всё до места чтения, без «Ошибка»; глазок ещё раз — всё видно; конец суры —
 *      микрофон закрывается сам; согласие помнится (v2); другая сура — отметок нет; старый адрес #/quran/hifz → сура;
 *   1б. «Я читаю отсюда» (владелец 04.12.2026): долгое нажатие на слово 112:2:2 → меню слова → «Я читаю отсюда» (согласие
 *      уже дано) → микрофон сразу, первый кусок aya=2, word=2 без search (место задано, поиск выключен);
 *   2. batr.kz: глазка нет, в меню слова — только «Кари читает отсюда», 🎤 открывает лист записи (как раньше), запросов
 *      к сервису нет;
 * и всё время: без исключений, ошибок консоли, нарушений CSP, чужих адресов и чужих ключей localStorage, без
 * горизонтальной прокрутки (412 и 360 px).
 * HIFZ_SHOTS=папка — снимки 412×800 (deviceScaleFactor 2), светлая и тёмная тема: sled-<что>-<тема>.png.
 * Запуск (из app/, после сборки): node scripts/e2e-hifz.mjs (DIST=папка сборки); из e2e.mjs — слежениеСквозной()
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
  const файл = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'sled-')), 'golos.wav');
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
    if (м[1] === 'audio') {
      const б = Buffer.from(м[2], 'latin1');
      // Сжатие перед отправкой (владелец 04.12.2026): Ogg Opus, моно, вход 16 кГц (OpusHead — на первой странице с 28-го байта).
      const ogg = б.subarray(0, 4).toString('latin1') === 'OggS' && б.subarray(28, 36).toString('latin1') === 'OpusHead' && б[37] === 1 && б.readUInt32LE(40) === 16000;
      аудио = { байт: б.length, wav: б.subarray(0, 4).toString('latin1') === 'RIFF' && б.subarray(8, 12).toString('latin1') === 'WAVE', ogg, тип: /Content-Type: ([^\r\n]+)/i.exec(кусок)?.[1] ?? '' };
    }
    else поля[м[1]] = Buffer.from(м[2], 'latin1').toString('utf8');
  }
  return { поля, аудио };
}

export async function слежениеСквозной({ папка = process.env.DIST ? path.resolve(process.env.DIST) : path.join(корень, 'dist'), папкаСнимков = process.env.HIFZ_SHOTS || null } = {}) {
  if (папкаСнимков) fs.mkdirSync(папкаСнимков, { recursive: true });
  const данные = данныеКорана(папка);
  const текстАята = (а) => данные.сура(112).аяты[а - 1].текст;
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

  async function новаяСтраница(хост, { схема = 'light', снимки = false, ширина = 412, режим = null } = {}) {
    const база = `http://${хост}:${порт}`;
    const контекст = await браузер.newContext({ ...ТЕЛЕФОН(снимки), viewport: { width: ширина, height: 800 }, colorScheme: схема, locale: 'ru-RU', timezoneId: 'Asia/Almaty' });
    await контекст.addInitScript(
      ({ прогресс, тёмная, режим }) => {
        window.__csp = [];
        document.addEventListener('securitypolicyviolation', (е) => window.__csp.push(е.blockedURI + ' ' + е.violatedDirective));
        try {
          if (!localStorage.getItem('aiustaz:progress.v1')) localStorage.setItem('aiustaz:progress.v1', JSON.stringify(прогресс));
          localStorage.setItem('aiustaz:quran-reciter-asked.v1', '1');
          if (тёмная && !localStorage.getItem('aiustaz:theme.v1')) localStorage.setItem('aiustaz:theme.v1', JSON.stringify({ версия: 1, режим: 'тёмная' }));
          if (режим && !localStorage.getItem('aiustaz:quran-view.v1')) localStorage.setItem('aiustaz:quran-view.v1', JSON.stringify({ версия: 2, вид: 'обычный', тема: 'авто', таджвид: 'безЦвета', режим }));
        } catch {}
      },
      { прогресс: ПРОГРЕСС, тёмная: схема === 'dark', режим },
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
      if (!условие) throw new Error(`[слежение: ${имя}] НЕ ВЫПОЛНЕНО: ${что}`);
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
    /** Слова аята 112:а на экране (группы data-group): «с» — скрыто, «в» — видно; «*» — подложка читаемого слова. */
    const состояния = (а) =>
      стр.evaluate((а) => {
        const узел = document.querySelector(`[data-testid="коран-аят-112-${а}-текст"]`) ?? document.querySelector(`[data-ayah="112:${а}"]`);
        if (!узел) return '';
        return [...узел.querySelectorAll('[data-group]')]
          .map((г) => {
            const скрыто = г.hasAttribute('data-sled-hide');
            const цвет = getComputedStyle(г).color;
            // Скрытое — по-настоящему не видно (прозрачный цвет), видное — с цветом.
            if (скрыто !== (цвет === 'rgba(0, 0, 0, 0)')) return '?';
            return (скрыто ? 'с' : 'в') + (г.hasAttribute('data-sled-now') ? '*' : '');
          })
          .join('');
      }, а);
    /** Текст аята в DOM (знаки и все группы) — побайтно копия Tanzil для показа: скрытие текст не трогает. */
    const текстВDOM = (а) =>
      стр.evaluate((а) => {
        const узел = document.querySelector(`[data-testid="коран-аят-112-${а}-текст"]`) ?? document.querySelector(`[data-ayah="112:${а}"]`);
        if (!узел) return null;
        // Показ подменяет отдельные знаки (quran/displayKfgqpc.ts) — исходный Tanzil в data-o.
        return [...узел.querySelectorAll('[data-group]')]
          .map((г) => {
            const к = г.cloneNode(true);
            к.querySelectorAll('[data-o]').forEach((х) => х.replaceWith(х.getAttribute('data-o')));
            к.querySelectorAll('[data-end]').forEach((х) => х.remove());
            return к.textContent.trim();
          })
          .join(' ');
      }, а);
    const отметок = () => стр.evaluate(() => document.querySelectorAll('[data-sled-hide], [data-sled-now], [data-sled-hide-block]').length);
    const нажата = async (id) => (await э(id).getAttribute('aria-pressed')) === 'true';
    const снимок = async (файл) => {
      if (!папкаСнимков) return;
      await стр.evaluate(() => document.fonts.ready);
      await стр.waitForTimeout(400);
      await стр.screenshot({ path: path.join(папкаСнимков, файл + '.png') });
    };
    return { э, есть, текстЭ, проверить, безПроблем, безГоризонтальнойПрокрутки, состояния, текстВDOM, отметок, нажата, снимок };
  };

  const ок = (слова, позиция, конец = false) => ({ статус: 'ок', слова, позиция, конец, длительность_сек: 2, время_мс: 400 });
  /** Ждать, пока очередь ответов опустеет (сервис их отдал) и экран обновится. */
  async function дождатьсяОтветов(с, п, что) {
    for (let i = 0; i < 150 && с.ответы.length > 0; i++) await с.стр.waitForTimeout(100);
    п.проверить(с.ответы.length === 0, `${что}: куски записи ушли на /api/speech/v1/sled, ответы получены`);
    await с.стр.waitForTimeout(400);
  }
  /** Сравнить слова аятов 112 с ожиданием: { 1: 'вв*сс', … }. */
  async function слова(п, ждём, что) {
    const есть = {};
    for (const а of Object.keys(ждём)) есть[а] = await п.состояния(Number(а));
    п.проверить(Object.keys(ждём).every((а) => есть[а] === ждём[а]), `${что} (${JSON.stringify(есть)})`);
  }
  async function текстНетронут(п, где) {
    const плохие = [];
    for (const а of [1, 2, 3, 4]) {
      const т = await п.текстВDOM(а);
      const слова_ = (х) => х.split(/\s+/).filter((с) => с && !ЗНАК.test(с)).join(' ');
      if (т !== null && слова_(т) !== слова_(текстАята(а))) плохие.push(`${а}: «${т}» ≠ «${текстАята(а)}»`);
    }
    п.проверить(плохие.length === 0, `${где}: текст аятов в DOM побайтно = копия Tanzil для показа${плохие.length ? ' — ' + плохие.join('; ') : ''}`);
  }

  try {
    // ── 1. aiustaz.pro: день — «по аятам», ночь — «сплошной» ──
    for (const [схема, режим] of [['light', 'аяты'], ['dark', 'сплошной']]) {
      const главная = схема === 'light';
      console.log(`\n══ Слежение на экране суры (Whisper): aiustaz.pro, ${главная ? 'день' : 'ночь'}, «${режим}» ══`);
      const с = await новаяСтраница('aiustaz.pro', { схема, снимки: !!папкаСнимков, режим });
      const { стр } = с;
      const п = помощники(стр, с.проблемы, схема);
      await стр.goto(с.база + '/index.html#/quran/sura?n=112');
      await п.э('сура-записать').waitFor({ timeout: 15000 });
      await стр.waitForFunction(() => document.querySelector('[data-testid="коран-аят-112-4-текст"], [data-ayah="112:4"]'), null, { timeout: 15000 });
      п.проверить((await п.есть('сура-глаз')) && (await п.нажата('сура-глаз')) === false && (await п.нажата('сура-записать')) === false, 'у кнопок суры — глазок и 🎤 (не нажаты), отдельного экрана нет');
      await слова(п, { 1: 'вввв', 2: 'вв', 4: 'ввввв' }, 'до включения — весь текст виден, подложки нет');
      await текстНетронут(п, 'до включения');
      п.проверить(/по памяти/.test(await п.э('сура-глаз').getAttribute('aria-label')) && /микрофон/.test(await п.э('сура-записать').getAttribute('aria-label')), 'подписи: «Скрыть текст — читать по памяти», «Читать вслух — микрофон следит за словами»');
      await п.безГоризонтальнойПрокрутки(`кнопки суры, 412 px`);

      // Первое 🎤 — ИИ-предупреждение QML и согласие; «Не сейчас» — ничего не уходит.
      await п.э('сура-записать').click();
      await п.э('сура-лист-слежения').waitFor({ timeout: 5000 });
      const лист = await п.текстЭ('сура-лист-слежения');
      п.проверить(/Как это работает/.test(лист) && /слово подсвечивается/.test(лист) && /аяты открываются/.test(лист) && !/Казахстан|сервер|ИИ-предупреждение|ошибаться/.test(лист) && !(await п.есть('сура-слежение-предупреждение')), 'первый раз — только «Как это работает»: читаете — подсвечивается, закрыли — открывается; без сервера и предупреждения');
      await п.снимок(`sled-согласие-${схема}`);
      await п.э('сура-слежение-нет').click();
      await стр.waitForTimeout(1500);
      п.проверить(!(await п.есть('сура-лист-слежения')) && с.кСервису.length === 0 && (await п.нажата('сура-записать')) === false, '«Не сейчас»: лист закрыт, микрофон не включён, запросов нет');

      await п.э('сура-записать').click();
      await п.э('сура-лист-слежения').waitFor({ timeout: 5000 });
      с.ответы.push(ок([[1, 1], [1, 2]], { аят: 1, слово: 3 }));
      // Пошаговая подсветка (владелец 04.12.2026: «как тартиль… по частям, поэтапно, а не сразу полный аят»):
      // запоминаем, какие слова по очереди были на подложке.
      await стр.evaluate(() => {
        window.__подложки = [];
        new MutationObserver(() => {
          const э = document.querySelector('[data-sled-now]');
          const т = э?.textContent ?? null;
          if (т && window.__подложки[window.__подложки.length - 1] !== т) window.__подложки.push(т);
        }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-sled-now'] });
      });
      await п.э('сура-слежение-да').click();
      await стр.waitForFunction(() => document.querySelector('[data-testid="сура-записать"]')?.getAttribute('aria-pressed') === 'true', null, { timeout: 10000 });
      const фонКнопки = await стр.evaluate(() => getComputedStyle(document.querySelector('[data-testid="сура-записать"]')).backgroundColor);
      п.проверить(!(await п.есть('сура-лист-слежения')) && фонКнопки === 'rgb(217, 48, 37)', `🎤 нажата и горит красным (${фонКнопки})`);
      п.проверить((await п.есть('сура-окошко-записи')) && /^0:0\d$/.test(await п.текстЭ('сура-окошко-время')), `окошко записи: время ${await п.текстЭ('сура-окошко-время')}`);
      await дождатьсяОтветов(с, п, 'первые слова');
      const з1 = с.запросы[0];
      п.проверить(
        з1 && з1.поля.sura === '112' && з1.поля.aya === '1' && з1.поля.word === '1' && /^[01]$/.test(з1.поля.final) && з1.поля.to_aya === '4' && з1.поля.search === '1' && Object.keys(з1.поля).length === 6,
        `запрос: sura=112, aya=1, word=1, final, to_aya=4, search=1 — место ещё ищем (${JSON.stringify(з1?.поля)})`,
      );
      // Chromium умеет WebCodecs — кусок сжат в Ogg Opus 24 кбит/с (≈ 3 КБ/с вместо 32 КБ/с у WAV), тип audio/ogg.
      п.проверить(з1?.аудио?.ogg && з1.аудио.тип === 'audio/ogg' && з1.аудио.байт > 200 && з1.аудио.байт < 13 * 4000, `audio — Ogg Opus 16 кГц моно, кусок ≤ 13 с сжат (${з1?.аудио?.байт} байт, ${з1?.аудио?.тип})`);
      await слова(п, { 1: 'вв*вв', 2: 'вв' }, 'текст открыт: слово 1:2, до которого дошли, — на подложке, ничего не скрыто');
      const подложки = await стр.evaluate(() => window.__подложки);
      п.проверить(подложки.length >= 2, `подсветка шагает по словам, а не прыгает (${подложки.length} шага)`);
      await стр.waitForFunction(() => document.querySelector('[data-testid="сура-окошко-слово"]'), null, { timeout: 5000 }).catch(() => {});
      const вОкошке = await стр.evaluate(() => {
        const э = document.querySelector('[data-testid="сура-окошко-слово"]')?.cloneNode(true);
        if (!э) return null;
        for (const о of э.querySelectorAll('[data-o]')) о.replaceWith(о.getAttribute('data-o'));
        return э.textContent.trim();
      });
      const слово2 = текстАята(1).split(/\s+/).filter((с) => с && !ЗНАК.test(с))[1];
      п.проверить(вОкошке === слово2 && /Аят 1/.test(await п.текстЭ('сура-окошко-записи')), `окошко: читаемое слово — слово Tanzil 112:1:2 по номеру (${вОкошке}) и «Аят 1»`);
      await стр.waitForTimeout(1100);
      п.проверить(/^0:0[1-9]$/.test(await п.текстЭ('сура-окошко-время')), `окошко: время идёт (${await п.текстЭ('сура-окошко-время')})`);
      const подложка = await стр.evaluate(() => getComputedStyle(document.querySelector('[data-sled-now]')).backgroundColor);
      п.проверить(подложка !== 'rgba(0, 0, 0, 0)', `подложка читаемого слова — цветом (${подложка})`);
      await п.снимок(`sled-подсветка-${схема}`);
      с.ответы.push(ок([[1, 3], [1, 4], [2, 1]], { аят: 2, слово: 2 }));
      await дождатьсяОтветов(с, п, 'продолжение');
      for (let i = 0; i < 80 && !с.запросы.some((з) => з.поля.aya === '2' && з.поля.word === '2'); i++) await стр.waitForTimeout(100);
      п.проверить(с.запросы.some((з) => з.поля.aya === '2' && з.поля.word === '2' && !('search' in з.поля)), 'следующий кусок — с места после узнанного (aya=2, word=2), место найдено — без search');
      await слова(п, { 1: 'вввв', 2: 'в*в' }, 'подложка переехала на 2:1');

      // Повторное 🎤 — микрофон закрыт, кусков больше нет, подложка снята.
      await п.э('сура-записать').click();
      await стр.waitForFunction(() => document.querySelector('[data-testid="сура-записать"]')?.getAttribute('aria-pressed') === 'false', null, { timeout: 10000 });
      await стр.waitForTimeout(1200);
      const послеСтопа = с.запросы.length;
      await стр.waitForTimeout(3000);
      п.проверить(с.запросы.length === послеСтопа, 'повторное 🎤: микрофон закрыт, кусков больше нет');
      п.проверить(!(await п.есть('сура-окошко-записи')), 'окошко записи закрыто');
      п.проверить((await п.отметок()) === 0, 'после выключения отметок на тексте нет');

      // Глазок — текст скрыт (по-настоящему: прозрачный), в DOM — тот же Tanzil; перевод скрыт.
      await п.э('сура-глаз').click();
      await стр.waitForTimeout(300);
      п.проверить((await п.нажата('сура-глаз')) && /Текст скрыт/.test(await п.текстЭ('сура-сообщение-слежения')), 'глазок нажат: «Текст скрыт. Нажмите микрофон и читайте по памяти…»');
      await слова(п, { 1: 'сссс', 2: 'сс', 3: 'сссс', 4: 'ссссс' }, 'все слова суры скрыты');
      await текстНетронут(п, 'скрытый текст');
      const номера = await стр.evaluate(() => [...document.querySelectorAll('[data-sled-hide] [data-end]')].map((э) => getComputedStyle(э).webkitTextFillColor));
      if (режим === 'сплошной') п.проверить(номера.length === 4 && номера.every((ц) => ц !== 'rgba(0, 0, 0, 0)'), `скрытый текст: знаки конца аята ۝ с номером видны (${номера.join(', ')})`);
      const переводы = await стр.evaluate(() => [...document.querySelectorAll('[data-testid^="коран-аят-112-"][data-testid$="-перевод"]')].map((э) => getComputedStyle(э).visibility));
      п.проверить(переводы.every((в) => в === 'hidden'), `перевод смыслов скрытых аятов скрыт, если есть (ru — изданий пока нет; ${переводы.length}: ${переводы.join(',')})`);
      await п.безГоризонтальнойПрокрутки('скрытый текст');
      await п.снимок(`sled-скрыто-${схема}`);

      // 🎤 при скрытом тексте: согласие помнится; читаешь — слова проявляются.
      с.ответы.push(ок([[1, 1], [1, 2]], { аят: 1, слово: 3 }));
      await п.э('сура-записать').click();
      await стр.waitForFunction(() => document.querySelector('[data-testid="сура-записать"]')?.getAttribute('aria-pressed') === 'true', null, { timeout: 10000 });
      п.проверить(!(await п.есть('сура-лист-слежения')) && /по памяти|Аят 1/.test(await п.текстЭ('сура-окошко-записи')), 'второй раз листа нет (aiustaz:hifz-consent.v2); окошко: «Читайте по памяти — я слушаю» (или уже узнанное слово)');
      await дождатьсяОтветов(с, п, 'по памяти');
      await слова(п, { 1: 'вв*сс', 2: 'сс' }, 'слова 1:1–1:2 проявились, остальное скрыто');
      await п.снимок(`sled-проявились-${схема}`);
      с.ответы.push(ок([[1, 3], [1, 4], [2, 1]], { аят: 2, слово: 2 }));
      await дождатьсяОтветов(с, п, 'по памяти дальше');
      await слова(п, { 1: 'вввв', 2: 'в*с', 3: 'сссс' }, 'аят 1 открыт целиком, 2:1 проявилось');
      // Перескок — проявляется всё до места чтения (назад не прячем), без «Ошибка».
      с.ответы.push(ок([[4, 1]], { аят: 4, слово: 2 }));
      await дождатьсяОтветов(с, п, 'перескок');
      await слова(п, { 2: 'вв', 3: 'вввв', 4: 'в*сссс' }, 'перескок к 4:1: всё до места чтения проявилось');
      п.проверить(!/Ошибка/.test(await стр.evaluate(() => document.body.innerText)), 'нигде нет «Ошибка» (правило 7)');
      await текстНетронут(п, 'по памяти');

      // Глазок во время чтения: показать всё — и снова скрыть с места чтения.
      await п.э('сура-глаз').click();
      await стр.waitForTimeout(300);
      await слова(п, { 3: 'вввв', 4: 'в*вввв' }, 'глазок отжат: весь текст виден, подложка осталась');
      await п.э('сура-глаз').click();
      await стр.waitForTimeout(300);
      await слова(п, { 1: 'вввв', 3: 'вввв', 4: 'в*сссс' }, 'глазок снова: скрыто с места чтения (4:2), прочитанное видно');

      // Конец суры — микрофон закрывается сам, всё проявилось.
      с.ответы.push(ок([[4, 2], [4, 3], [4, 4], [4, 5]], { аят: 4, слово: 6 }, true));
      await дождатьсяОтветов(с, п, 'конец суры');
      await стр.waitForFunction(() => document.querySelector('[data-testid="сура-записать"]')?.getAttribute('aria-pressed') === 'false', null, { timeout: 10000 });
      п.проверить(/Сура прочитана до конца/.test(await п.текстЭ('сура-сообщение-слежения')), 'конец суры: «Сура прочитана до конца», микрофон закрыт');
      await слова(п, { 1: 'вввв', 2: 'вв', 3: 'вввв', 4: 'ввввв' }, 'конец суры: весь текст проявился');
      const ключи = await стр.evaluate(() => Object.keys(localStorage).join(','));
      п.проверить(!/audio|запис|wav|blob/i.test(ключи), `в localStorage нет записи голоса (${ключи})`);
      п.проверить(с.запросы.every((з) => з.аудио?.ogg && з.поля.sura === '112'), 'все куски — Ogg Opus этой суры');
      if (главная) {
        await стр.setViewportSize({ width: 360, height: 760 });
        await п.безГоризонтальнойПрокрутки('кнопки суры, 360 px');
        await стр.setViewportSize({ width: 412, height: 800 });
      }

      // Другая сура — отметок нет, глазок не нажат.
      await п.э('сура-глаз').click();
      await стр.goto(с.база + '/index.html#/quran/sura?n=113');
      await стр.waitForFunction(() => document.querySelector('[data-testid="коран-аят-113-1-текст"], [data-ayah="113:1"]'), null, { timeout: 15000 });
      await стр.waitForTimeout(400);
      п.проверить((await п.отметок()) === 0 && (await п.нажата('сура-глаз')) === false, 'другая сура: текст виден, глазок не нажат');
      // Старый адрес «По памяти» ведёт на суру.
      await стр.goto(с.база + '/index.html#/quran/hifz?n=112');
      await стр.waitForFunction(() => location.hash.startsWith('#/quran/sura?n=112'), null, { timeout: 10000 });
      await п.э('сура-записать').waitFor({ timeout: 15000 });
      п.проверить(true, 'старый адрес #/quran/hifz?n=112 → экран суры 112');
      await п.безПроблем(`aiustaz.pro (${схема}): без ошибок`);
      await с.контекст.close();
    }

    // ── 1б. «Я читаю отсюда» (владелец 04.12.2026): долгое нажатие на слово → меню → слежение с этого слова ──
    console.log('\n══ Слежение: «Я читаю отсюда» — долгое нажатие на слово ══');
    {
      const с = await новаяСтраница('aiustaz.pro', { снимки: !!папкаСнимков });
      const { стр } = с;
      const п = помощники(стр, с.проблемы, 'читаю отсюда');
      await с.контекст.addInitScript(() => {
        try {
          localStorage.setItem('aiustaz:hifz-consent.v2', '1');
        } catch {}
      });
      await стр.goto(с.база + '/index.html#/quran/sura?n=112');
      await п.э('сура-записать').waitFor({ timeout: 15000 });
      const слово = стр.locator('[data-testid="коран-аят-112-2-текст"], [data-ayah="112:2"]').first().locator('[data-group]').nth(1);
      await слово.waitFor({ timeout: 15000 });
      const р = await слово.boundingBox();
      await стр.mouse.move(р.x + р.width / 2, р.y + р.height / 2);
      await стр.mouse.down();
      await стр.waitForTimeout(700);
      await стр.mouse.up();
      await п.э('слово-меню').waitFor({ timeout: 5000 });
      п.проверить(/2 · .*112:2/.test(await п.текстЭ('слово-заголовок')) && (await п.есть('слово-я')) && (await п.есть('слово-кари')), `долгое нажатие на слово 2 аята 112:2 → меню слова: «${await п.текстЭ('слово-заголовок')}», «Кари читает отсюда» и «Я читаю отсюда»`);
      await п.снимок('sled-читаю-отсюда-light');
      с.ответы.push(ок([[2, 2]], { аят: 3, слово: 1 }));
      await п.э('слово-я').click();
      await стр.waitForFunction(() => document.querySelector('[data-testid="сура-записать"]')?.getAttribute('aria-pressed') === 'true', null, { timeout: 10000 });
      п.проверить(!(await п.есть('слово-меню')) && !(await п.есть('сура-лист-слежения')), '«Я читаю отсюда»: меню закрыто, согласие уже было — микрофон включён сразу');
      await дождатьсяОтветов(с, п, 'с выбранного слова');
      const з1 = с.запросы[0];
      п.проверить(
        з1 && з1.поля.sura === '112' && з1.поля.aya === '2' && з1.поля.word === '2' && з1.поля.to_aya === '4' && !('search' in з1.поля),
        `первый кусок — с выбранного места (aya=2, word=2), поиск места выключен (${JSON.stringify(з1?.поля)})`,
      );
      await текстНетронут(п, '«Я читаю отсюда»');
      await п.э('сура-записать').click();
      await стр.waitForTimeout(600);
      await п.безПроблем('«Я читаю отсюда»: без ошибок');
      await с.контекст.close();
    }

    // ── 2. batr.kz — глазка нет, 🎤 — лист записи ──
    console.log('\n══ Слежение: batr.kz — нет (QML) ══');
    {
      const с = await новаяСтраница('batr.kz');
      const п = помощники(с.стр, с.проблемы, 'batr.kz');
      await с.стр.goto(с.база + '/index.html#/quran/sura?n=112');
      await п.э('сура-записать').waitFor({ timeout: 15000 });
      п.проверить(!(await п.есть('сура-глаз')), 'batr.kz: глазка нет');
      {
        const слово = с.стр.locator('[data-testid="коран-аят-112-2-текст"], [data-ayah="112:2"]').first().locator('[data-group]').nth(1);
        await слово.waitFor({ timeout: 15000 });
        const р = await слово.boundingBox();
        await с.стр.mouse.move(р.x + р.width / 2, р.y + р.height / 2);
        await с.стр.mouse.down();
        await с.стр.waitForTimeout(700);
        await с.стр.mouse.up();
        await п.э('слово-меню').waitFor({ timeout: 5000 });
        п.проверить((await п.есть('слово-кари')) && !(await п.есть('слово-я')), 'batr.kz: меню слова — только «Кари читает отсюда», «Я читаю отсюда» нет (слежения нет)');
        await п.э('слово-закрыть').click();
        await с.стр.waitForTimeout(300);
      }
      await п.э('сура-записать').click();
      await п.э('сура-лист-записи').waitFor({ timeout: 5000 });
      п.проверить(!(await п.есть('сура-лист-слежения')), 'batr.kz: 🎤 открывает лист записи аята, как раньше');
      await с.стр.waitForTimeout(800);
      п.проверить(с.кСервису.length === 0, 'batr.kz: запросов к сервису нет');
      await п.безПроблем('batr.kz: без ошибок');
      await с.контекст.close();
    }
  } finally {
    await браузер.close();
    await сервер.закрыть();
  }
  console.log(`\nСлежение на экране суры: ${проверок} проверок пройдено.`);
  return проверок;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  слежениеСквозной().catch((е) => {
    console.error(е?.stack ?? е);
    process.exit(1);
  });
}
