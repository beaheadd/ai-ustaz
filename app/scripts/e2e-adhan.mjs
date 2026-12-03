#!/usr/bin/env node
/**
 * Сквозной тест экрана «Азан» (#/adhan; Playwright, Chromium). Владелец 02.12.2026 (в Мекке, скрины Sajda): «…чтобы можно
 * было остановить и сразу на экране показывает, что говорит муэззин. Когда без звука стоит просто уведомление приходит.»
 * Экран — screens/AdhanScreen.tsx, слова — content/adhan/adhan.json, разметка — content/sounds/adhan-phrases.json, запись —
 * media/adhan.<хэш>.mp3 сборки (тестовый сервер отдаёт её по Range, как nginx).
 *
 * Сценарии:
 *   1. ru 412×860, #/adhan?p=maghrib: без нижнего меню; плашка «Черновик»; «Сейчас · <город>», «Магриб · ЧЧ:ММ»; без a=1 —
 *      тишина (кнопка ▶, aria-pressed=false); фраза 1 — такбир (арабский, транскрипция, перевод = данным); ▶ — играет,
 *      Media Session «Азан · Магриб ЧЧ:ММ» / AI Ustaz; ход записи (currentTime 40, 110, 180, 3) → шахада, «хаййа ‘аля-с-саля»,
 *      «ля иляха илляллах», такбир; ❚❚ — пауза, ▶ — снова; «Дуа после азана» → #/dhikr/item?n=<номер dua-after-adhan из базы
 *      зикров> с текстом «…الدَّعْوَةِ التَّامَّةِ…»; «Назад» — азан с того же места и играет дальше; × — тишина, запись
 *      снята, главная;
 *   2. #/adhan?a=1 (нажали на уведомление с «Полным азаном»): браузер разрешает — играет сам; запрещает (NotAllowedError) —
 *      большая ▶, без текста ошибки и ошибок в консоли;
 *   3. p=fajr — пометка «в записи нет „ас-саляту хайрун мина-н-наум“» (запись не для фаджра, не подделываем);
 *   4. 9 языков × 360 и 412 px: слова = данным (ar — только арабский), строки экрана не ключи, без горизонтальной прокрутки;
 *   5. «Уведомления» → «Послушать азан» → #/adhan без автозапуска.
 * И всё время: ни ошибок в консоли, ни запросов на другие адреса.
 * Снимки 412 px (E2E_SHOTS=<папка>): adhan-{kk,ru}-phrase1.png, adhan-{kk,ru}-phrase3.png — играет, строка 1 и 3.
 * Запуск (из app/, после npm run export:web): node scripts/e2e-adhan.mjs. Из e2e.mjs — import { азанСквозной }.
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { запуститьСервер } from './serve-test.mjs';

const require = createRequire(import.meta.url);
const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const СЛОВА = JSON.parse(fs.readFileSync(path.join(корень, '..', 'content', 'adhan', 'adhan.json'), 'utf8'));
const РАЗМЕТКА = JSON.parse(fs.readFileSync(path.join(корень, '..', 'content', 'sounds', 'adhan-phrases.json'), 'utf8'));
const СНИМКИ = process.env.E2E_SHOTS || '';
// ky, tt, az, zh (03.12.2026) — не проверяем: слова азана на них не переведены, экран показывает en (AdhanScreen своё()).
const ЯЗЫКИ = ['ru', 'kk', 'uz', 'en', 'ar', 'tr', 'id', 'ur', 'bn'];
const ПРОГРЕСС = (язык) => ({ версия: 1, язык, предупреждениеПоказано: true, пояснениеМикрофонаПоказано: true, согласиеПроверкиГолосом: false, уроки: {}, дниЗанятий: [] });

let проверок = 0;

/** Дуа после азана в собранной базе зикров (порядковый номер — адрес карточки). */
function дуаВБазе() {
  const папка = path.join(корень, 'dist', 'dhikr');
  const файл = fs.readdirSync(папка).find((ф) => /^dhikr\.[0-9a-f]+\.json$/.test(ф));
  return JSON.parse(fs.readFileSync(path.join(папка, файл), 'utf8')).зикры.find((з) => з.id === 'dua-after-adhan');
}

async function новаяСтраница(браузер, база, { ширина = 412, высота = 860, язык = 'ru', запретитьЗвук = false } = {}) {
  const контекст = await браузер.newContext({
    viewport: { width: ширина, height: высота }, deviceScaleFactor: СНИМКИ ? 2 : 1, isMobile: true, hasTouch: true,
    timezoneId: 'Asia/Almaty', serviceWorkers: 'block',
  });
  await контекст.addInitScript(
    ({ прогресс, запретитьЗвук }) => {
      try {
        if (!localStorage.getItem('aiustaz:progress.v1')) localStorage.setItem('aiustaz:progress.v1', JSON.stringify(прогресс));
      } catch {}
      // Браузер без нажатия играть не даёт (политика автозапуска) — как Chrome без жеста.
      if (запретитьЗвук) HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException('без жеста', 'NotAllowedError'));
    },
    { прогресс: ПРОГРЕСС(язык), запретитьЗвук },
  );
  const стр = await контекст.newPage();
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

function помощники(стр, проблемы, имя) {
  const э = (id) => стр.getByTestId(id).first();
  const есть = async (id) => (await стр.getByTestId(id).count()) > 0;
  const текст = (id) => стр.evaluate((id) => document.querySelector(`[data-testid="${id}"]`)?.textContent ?? null, id);
  const проверить = (условие, что) => {
    проверок += 1;
    if (!условие) throw new Error(`[Азан: ${имя}] НЕ ВЫПОЛНЕНО: ${что}`);
    console.log(`  ✓ ${что}`);
  };
  const экран = async (id, хэш) => {
    await э(id).waitFor({ timeout: 20000 });
    if (хэш) await стр.waitForFunction((а) => location.hash === а, хэш, { timeout: 5000 });
    await стр.waitForFunction(() => !document.querySelector('[data-testid="экран-заглушка"], [data-testid="экран-загрузка-чанка"], [aria-busy="true"]'), null, { timeout: 20000 });
  };
  const звук = () =>
    стр.evaluate(() => {
      const а = document.getElementById('aiustaz-azan');
      return а ? { есть: true, пауза: а.paused, время: а.currentTime, src: а.getAttribute('src') } : { есть: false };
    });
  const перемотать = async (с) => {
    await стр.evaluate((с) => {
      document.getElementById('aiustaz-azan').currentTime = с;
    }, с);
    await стр.waitForFunction((с) => Math.abs(document.getElementById('aiustaz-azan').currentTime - с) < 3, с);
    await стр.waitForTimeout(250);
  };
  const фраза = () =>
    стр.evaluate(() => ({
      ar: document.querySelector('[data-testid="азан-арабский"]')?.textContent ?? null,
      тр: document.querySelector('[data-testid="азан-транскрипция"]')?.textContent ?? null,
      пер: document.querySelector('[data-testid="азан-перевод"]')?.textContent ?? null,
    }));
  const безПрокрутки = async (что) => {
    const лишнее = await стр.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    проверить(лишнее <= 1, `${что}: без горизонтальной прокрутки (лишние ${лишнее} px)`);
  };
  const безПроблем = (что) => проверить(проблемы.length === 0, что + (проблемы.length ? ':\n      ' + проблемы.join('\n      ') : ''));
  const снимок = async (файл) => {
    if (!СНИМКИ) return;
    fs.mkdirSync(СНИМКИ, { recursive: true });
    await стр.evaluate(() => document.fonts?.ready);
    await стр.waitForTimeout(400);
    await стр.screenshot({ path: path.join(СНИМКИ, файл + '.png') });
  };
  return { э, есть, текст, проверить, экран, звук, перемотать, фраза, безПрокрутки, безПроблем, снимок };
}

/** Арабские буквы без огласовок и пробелов по краям (экран зикра упорядочивает знаки для шрифта — сверяем буквы). */
const буквы = (т) => т.replace(/[\u064B-\u0652\u0670]/g, '').replace(/\s+/g, ' ').trim();

/** Слова строки на языке: ar — только арабский. */
const ждём = (ключ, язык) => {
  const с = СЛОВА.строки[ключ];
  return { ar: с.ar, тр: язык === 'ar' ? null : с.транскрипция[язык], пер: язык === 'ar' ? null : с.перевод[язык] };
};

async function играетИФразы(п, стр, язык, снимокИмя) {
  await п.э('азан-играть').click();
  await стр.waitForFunction(() => !document.getElementById('aiustaz-azan').paused && document.getElementById('aiustaz-azan').currentTime > 0.2 && document.querySelector('[data-testid="азан-играть"]').getAttribute('aria-pressed') === 'true', null, { timeout: 15000 });
  п.проверить(true, `${язык}: ▶ — играет (aria-pressed=true)`);
  await п.перемотать(3);
  п.проверить(JSON.stringify(await п.фраза()) === JSON.stringify(ждём('такбир', язык)), `${язык}: 3 с — строка 1 «${СЛОВА.строки.такбир.ar}»`);
  await п.снимок(`${снимокИмя}-phrase1`);
  await п.перемотать(40);
  п.проверить(JSON.stringify(await п.фраза()) === JSON.stringify(ждём('шахада', язык)), `${язык}: 40 с — строка 3 «${СЛОВА.строки.шахада.ar}»`);
  await п.снимок(`${снимокИмя}-phrase3`);
}

export async function азанСквозной(браузер, база, браузерСоЗвуком = браузер) {
  const адрес = (хэш) => база + '/index.html' + хэш;
  const дуа = дуаВБазе();

  console.log('\n══ Азан: ru 412, #/adhan?p=maghrib — фразы, пауза, дуа, закрыть ══');
  {
    const { контекст, стр, проблемы } = await новаяСтраница(браузер, база);
    const п = помощники(стр, проблемы, 'ru');
    await стр.goto(адрес('#/adhan?p=maghrib'));
    await п.экран('экран-азан', '#/adhan?p=maghrib');
    п.проверить(!(await п.есть('меню-главная')), 'во весь экран: без нижнего меню');
    п.проверить(/^Черновик/.test((await п.текст('азан-черновик')) ?? ''), 'плашка «Черновик» (правило 11)');
    const сейчас = (await п.текст('азан-сейчас')) ?? '';
    const намаз = (await п.текст('азан-намаз')) ?? '';
    п.проверить(/^Сейчас · \S/.test(сейчас) && /^Магриб · \d\d:\d\d$/.test(намаз), `шапка: «${сейчас}», «${намаз}»`);
    п.проверить((await стр.title()) === `${намаз} — AI Ustaz`, `заголовок вкладки «${await стр.title()}»`);
    let з = await п.звук();
    п.проверить(з.есть && з.пауза && (await п.э('азан-играть').getAttribute('aria-pressed')) === 'false', 'без a=1 — тишина, кнопка ▶');
    п.проверить(JSON.stringify(await п.фраза()) === JSON.stringify(ждём('такбир', 'ru')), 'фраза 1 — такбир: арабский, транскрипция, перевод = content/adhan/adhan.json');
    await играетИФразы(п, стр, 'ru', 'adhan-ru');
    const сессия = await стр.evaluate(() => ({ title: navigator.mediaSession?.metadata?.title, artist: navigator.mediaSession?.metadata?.artist }));
    п.проверить(сессия.title === `Азан · ${намаз.replace(' · ', ' ')}` && сессия.artist === 'AI Ustaz', `Media Session: «${сессия.title}» / ${сессия.artist}`);
    for (const [с, ключ] of [[110, 'салят'], [180, 'тахлиль'], [150, 'фалях'], [80, 'расуль']]) {
      await п.перемотать(с);
      п.проверить((await п.фраза()).ar === СЛОВА.строки[ключ].ar, `${с} с — «${СЛОВА.строки[ключ].ar}» (${ключ})`);
    }
    // Кольцо хода: доля = 1 − stroke-dashoffset / длина окружности (r = 38).
    const ход = await стр.evaluate(() => {
      const к = document.querySelectorAll('[data-testid="азан-ход"] circle')[1];
      return Math.round((1 - Number(к.getAttribute('stroke-dashoffset')) / (2 * Math.PI * 38)) * 100);
    });
    п.проверить(ход >= 40 && ход <= 46, `кольцо хода: ${ход} % на 80 с из 186`);
    await п.э('азан-играть').click();
    await стр.waitForFunction(() => document.getElementById('aiustaz-azan').paused && document.querySelector('[data-testid="азан-играть"]').getAttribute('aria-pressed') === 'false');
    п.проверить(true, '❚❚ — пауза (aria-pressed=false)');
    await п.э('азан-играть').click();
    await стр.waitForFunction(() => !document.getElementById('aiustaz-azan').paused);
    п.проверить(true, '▶ — снова играет');
    await п.безПрокрутки('ru 412');

    // «Дуа после азана» — только из базы зикров; «Назад» — на то же место, играет дальше.
    п.проверить(!!дуа && ((await п.текст('азан-дуа')) ?? '') === 'Дуа после азана', `кнопка «Дуа после азана»: в базе зикров dua-after-adhan № ${дуа?.номер}`);
    await п.перемотать(50);
    await п.э('азан-дуа').click();
    await п.экран('экран-зикр', `#/dhikr/item?n=${дуа.номер}`);
    const текстДуа = await стр.evaluate(() => document.querySelector('[data-testid="зикр-арабский"]')?.textContent ?? '');
    п.проверить(буквы(текстДуа) === буквы(дуа.ar.join(' ')) && буквы(текстДуа).includes('اللهم رب هذه الدعوة التامة'), `«Дуа после азана» → карточка зикра из базы (аль-Бухари), текст = базе (${текстДуа.slice(0, 40)}…)`);
    з = await п.звук();
    п.проверить(з.пауза, 'на карточке дуа азан не звучит');
    await стр.goBack();
    await п.экран('экран-азан', '#/adhan?p=maghrib');
    await стр.waitForFunction(() => !document.getElementById('aiustaz-azan').paused, null, { timeout: 10000 });
    з = await п.звук();
    п.проверить(з.время >= 49 && з.время < 60 && (await п.фраза()).ar === СЛОВА.строки.шахада.ar, `«Назад» — азан с того же места (${з.время.toFixed(1)} с) и играет дальше`);
    await п.э('азан-закрыть').click();
    await п.экран('экран-главная', '#/');
    з = await п.звук();
    п.проверить(з.пауза && !з.src, '× — звук остановлен, запись снята, главная');
    const сессияПосле = await стр.evaluate(() => navigator.mediaSession?.metadata ?? null);
    п.проверить(сессияПосле === null, 'после экрана Media Session пуста');
    п.безПроблем('ru: без ошибок и чужих запросов');
    await контекст.close();
  }

  console.log('\n══ Азан: нажали на уведомление с «Полным азаном» (#/adhan?a=1) ══');
  {
    const { контекст, стр, проблемы } = await новаяСтраница(браузерСоЗвуком, база);
    const п = помощники(стр, проблемы, 'авто');
    await стр.goto(адрес('#/adhan?a=1'));
    await п.экран('экран-азан', '#/adhan?a=1');
    await стр.waitForFunction(() => !document.getElementById('aiustaz-azan')?.paused && document.querySelector('[data-testid="азан-играть"]').getAttribute('aria-pressed') === 'true', null, { timeout: 15000 });
    п.проверить(true, 'браузер разрешает — азан играет сам (aria-pressed=true)');
    п.безПроблем('авто: без ошибок');
    await контекст.close();
  }
  {
    const { контекст, стр, проблемы } = await новаяСтраница(браузер, база, { запретитьЗвук: true });
    const п = помощники(стр, проблемы, 'запрет');
    await стр.goto(адрес('#/adhan?a=1&p=isha'));
    await п.экран('экран-азан', '#/adhan?a=1&p=isha');
    await стр.waitForTimeout(800);
    const з = await п.звук();
    const текстЭкрана = await стр.evaluate(() => document.querySelector('[data-testid="экран-азан"]').innerText);
    п.проверить(з.пауза && (await п.э('азан-играть').getAttribute('aria-pressed')) === 'false' && (await п.э('азан-играть').isVisible()), 'браузер не дал играть — большая кнопка ▶');
    п.проверить(!/ошибк|error|NotAllowed|не удалось/i.test(текстЭкрана), 'без текста ошибки');
    п.безПроблем('запрет: без ошибок в консоли');
    await контекст.close();
  }

  console.log('\n══ Азан: фаджр — запись без «ас-саляту хайрун мина-н-наум» ══');
  {
    const { контекст, стр, проблемы } = await новаяСтраница(браузер, база);
    const п = помощники(стр, проблемы, 'фаджр');
    await стр.goto(адрес('#/adhan?p=fajr'));
    await п.экран('экран-азан', '#/adhan?p=fajr');
    п.проверить(((await п.текст('азан-фаджр')) ?? '') === СЛОВА.фаджр.ru, `пометка: «${СЛОВА.фаджр.ru}»`);
    await стр.goto(адрес('#/adhan?p=asr'));
    await п.экран('экран-азан', '#/adhan?p=asr');
    п.проверить(!(await п.есть('азан-фаджр')), 'у других намазов пометки нет');
    п.безПроблем('фаджр: без ошибок');
    await контекст.close();
  }

  console.log('\n══ Азан: 9 языков × 360 и 412 px ══');
  for (const язык of ЯЗЫКИ) {
    for (const ширина of [360, 412]) {
      const { контекст, стр, проблемы } = await новаяСтраница(браузер, база, { язык, ширина, высота: 780 });
      const п = помощники(стр, проблемы, язык + ' ' + ширина);
      await стр.goto(адрес('#/adhan?p=fajr'));
      await п.экран('экран-азан', '#/adhan?p=fajr');
      await стр.waitForFunction((я) => document.documentElement.lang.startsWith(я === 'uz' ? 'uz' : я), язык, { timeout: 10000 });
      await стр.waitForFunction(() => !!document.querySelector('[data-testid="азан-дуа"]'), null, { timeout: 10000 });
      const ф = await п.фраза();
      const строки = await стр.evaluate(() => ['азан-черновик', 'азан-сейчас', 'азан-намаз', 'азан-дуа', 'азан-фаджр'].map((id) => document.querySelector(`[data-testid="${id}"]`)?.textContent?.trim() ?? ''));
      const ключи = /^(черновик|сейчас|дуа|азан|играть|пауза|закрыть)$|undefined|null/;
      п.проверить(JSON.stringify(ф) === JSON.stringify(ждём('такбир', язык)) && строки.every((с) => с && !ключи.test(с)) && строки[4] === СЛОВА.фаджр[язык], `${язык} ${ширина}: слова = данным, строки экрана на месте (${строки[3]})`);
      const подпись = await п.э('азан-играть').getAttribute('aria-label');
      п.проверить(!!подпись && !ключи.test(подпись), `${язык} ${ширина}: подпись ▶ «${подпись}»`);
      await п.безПрокрутки(`${язык} ${ширина}`);
      п.безПроблем(`${язык} ${ширина}: без ошибок`);
      await контекст.close();
    }
  }

  console.log('\n══ Азан: kk 412, #/adhan?p=maghrib — играет, строки 1 и 3 ══');
  {
    const { контекст, стр, проблемы } = await новаяСтраница(браузер, база, { язык: 'kk' });
    const п = помощники(стр, проблемы, 'kk');
    await стр.goto(адрес('#/adhan?p=maghrib'));
    await п.экран('экран-азан', '#/adhan?p=maghrib');
    п.проверить(/^Ақшам · \d\d:\d\d$/.test((await п.текст('азан-намаз')) ?? '') && ((await п.текст('азан-дуа')) ?? '') === 'Азан дұғасы', 'kk: «Ақшам · ЧЧ:ММ», «Азан дұғасы»');
    await играетИФразы(п, стр, 'kk', 'adhan-kk');
    п.безПроблем('kk: без ошибок');
    await контекст.close();
  }

  console.log('\n══ Азан: «Уведомления» → «Послушать азан» ══');
  {
    const { контекст, стр, проблемы } = await новаяСтраница(браузер, база);
    const п = помощники(стр, проблемы, 'вход');
    await стр.goto(адрес('#/notifications'));
    await п.экран('экран-уведомления', '#/notifications');
    await п.э('уведомления-слушать-азан').click();
    await п.экран('экран-азан', '#/adhan');
    п.проверить(((await п.текст('азан-намаз')) ?? '') === 'Азан' && (await п.звук()).пауза, '«Послушать азан» → #/adhan: заголовок «Азан», без автозапуска');
    п.безПроблем('вход: без ошибок');
    await контекст.close();
  }
  return проверок;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { chromium } = require('playwright');
  const сервер = await запуститьСервер({ порт: 0 });
  const браузер = await chromium.launch({ args: ['--autoplay-policy=user-gesture-required'] });
  const соЗвуком = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  try {
    await азанСквозной(браузер, сервер.адрес, соЗвуком);
    console.log(`\nOK: экран «Азан» — ${проверок} проверок`);
  } catch (е) {
    console.error('\n' + (е?.stack ?? е));
    process.exitCode = 1;
  } finally {
    await браузер.close();
    await соЗвуком.close();
    await сервер.закрыть();
  }
}
