#!/usr/bin/env node
/**
 * Сквозной тест «40 парыз» (#/farz; Playwright, Chromium). Владелец 01.12.2026: «Вместо Хадиса подключи 40 парыз» —
 * была плитка главной; затем (по снимку главной) «Здесь 40 парыз убери. Әліппе перенеси вместо Таджвида. Таджвид поставь
 * справа Корана» — с главной убрана, раздел остался строкой «Ещё» (ещё-парыз). Экран — screens/FarzScreen.tsx (ленивый
 * чанк учёбы), данные — content/farz/farz40.json.
 *
 * Сценарии (телефон 390×844, ru; затем kk 360×780 и тёмная тема):
 *   1. на главной плитки «40 парыз» нет (второй ряд — Алфавит · Коран · Таджвид), «Хадисов» тоже; «Ещё» → строка
 *      «40 парыз» → #/farz;
 *   2. на экране: плашка «Черновик — текст проверяет устаз», 6 групп со счётчиками = данным (7, 5, 4, 3, 4, 12), всего
 *      35 пунктов = данным, тексты пунктов = данным (ru / kk), у «Намаза» две подгруппы по 6; внизу одна строка-сноска;
 *   3. «назад» → «Ещё»; глубокая ссылка #/farz и перезагрузка; без горизонтальной прокрутки;
 * и всё время: нет ошибок в консоли, исключений, запросов на другие адреса, чужих ключей localStorage.
 * Снимки (E2E_SHOTS=<папка>): farz-ru-390.png, farz-kk-360-тёмная.png.
 *
 * Запуск (из app/, после npm run export:web): node scripts/e2e-farz.mjs. Из e2e.mjs — import { парызСквозной }.
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { запуститьСервер } from './serve-test.mjs';

const require = createRequire(import.meta.url);
const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ДАННЫЕ = JSON.parse(fs.readFileSync(path.join(корень, '..', 'content', 'farz', 'farz40.json'), 'utf8'));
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

let проверок = 0;

async function новаяСтраница(браузер, база, { ширина = 390, высота = 844, язык = 'ru', тёмная = false } = {}) {
  const контекст = await браузер.newContext({
    viewport: { width: ширина, height: высота }, deviceScaleFactor: СНИМКИ ? 2 : 1, isMobile: true, hasTouch: true,
    locale: язык === 'kk' ? 'kk-KZ' : 'ru-RU', timezoneId: 'Asia/Almaty', colorScheme: тёмная ? 'dark' : 'light', serviceWorkers: 'block',
  });
  await контекст.addInitScript(
    ({ прогресс }) => {
      try {
        if (!localStorage.getItem('aiustaz:progress.v1')) localStorage.setItem('aiustaz:progress.v1', JSON.stringify(прогресс));
      } catch {}
    },
    { прогресс: ПРОГРЕСС(язык) },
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
    if (!условие) throw new Error(`[40 парыз: ${имя}] НЕ ВЫПОЛНЕНО: ${что}`);
    console.log(`  ✓ ${что}`);
  };
  const экран = async (id, хэш) => {
    await э(id).waitFor({ timeout: 20000 });
    if (хэш) await стр.waitForFunction((а) => location.hash === а, хэш, { timeout: 5000 });
    await стр.waitForFunction(() => !document.querySelector('[data-testid="экран-заглушка"], [data-testid="экран-загрузка-чанка"], [aria-busy="true"]'), null, { timeout: 20000 });
  };
  const безПроблем = async (что) => {
    const ключи = await стр.evaluate(() => Object.keys(localStorage));
    for (const к of ключи) if (!к.startsWith('aiustaz:')) проблемы.push('чужой ключ в localStorage: ' + к);
    проверить(проблемы.length === 0, что + (проблемы.length ? ':\n      ' + проблемы.join('\n      ') : ''));
  };
  const снимок = async (файл) => {
    if (!СНИМКИ) return;
    fs.mkdirSync(СНИМКИ, { recursive: true });
    await стр.evaluate(() => document.fonts?.ready);
    await стр.waitForTimeout(300);
    await стр.screenshot({ path: path.join(СНИМКИ, файл + '.png') });
  };
  return { э, есть, текст, проверить, экран, безПроблем, снимок };
}

/** Пункты группы по порядку (с подгруппами). */
const пунктыГруппы = (г) => [...(г.пункты ?? []), ...(г.подгруппы ?? []).flatMap((п) => п.пункты)];

async function проверитьЭкран(п, стр, язык) {
  const группы = ДАННЫЕ.группы;
  const всего = группы.reduce((с, г) => с + пунктыГруппы(г).length, 0);
  п.проверить(/Черновик — текст проверяет устаз|Жоба — мәтінді ұстаз тексеріп жатыр/.test((await п.текст('парыз-черновик')) ?? ''), `${язык}: плашка черновика (правило 11)`);
  const на = await стр.evaluate(() => ({
    группы: [...document.querySelectorAll('[data-testid^="парыз-группа-"]')].map((г) => г.getAttribute('data-testid').slice('парыз-группа-'.length)),
    счёт: [...document.querySelectorAll('[data-testid^="парыз-счёт-"]')].map((с) => с.textContent.trim()),
    пункты: [...document.querySelectorAll('[data-testid="парыз-пункт"]')].map((е) => е.textContent.trim()),
    подгруппы: [...document.querySelectorAll('[data-testid^="парыз-подгруппа-"]')].map((е) => е.getAttribute('data-testid')),
  }));
  п.проверить(на.группы.length === 6 && на.группы.join() === группы.map((г) => г.id).join(), `${язык}: 6 групп по порядку (${на.группы.join(', ')})`);
  п.проверить(на.счёт.join() === группы.map((г) => String(пунктыГруппы(г).length)).join() && на.счёт.join() === '7,5,4,3,4,12', `${язык}: счётчики групп ${на.счёт.join(' · ')}`);
  п.проверить(всего === 35 && на.пункты.length === 35, `${язык}: пунктов 35 (на экране ${на.пункты.length})`);
  const ждём = группы.flatMap(пунктыГруппы).map((т) => т[язык]);
  const несовпали = на.пункты.filter((т, i) => !т.endsWith(ждём[i]));
  п.проверить(несовпали.length === 0, `${язык}: тексты пунктов = данным content/farz/farz40.json` + (несовпали.length ? ': ' + несовпали.slice(0, 3).join(' | ') : ''));
  п.проверить(на.подгруппы.join() === 'парыз-подгруппа-шарты,парыз-подгруппа-рукны', `${язык}: у «Намаза» подгруппы «шарты» и «рукны»`);
  п.проверить(((await п.текст('парыз-сноска')) ?? '') === ДАННЫЕ.сноска[язык], `${язык}: внизу строка-сноска = данным («${ДАННЫЕ.сноска[язык].slice(0, 40)}…»)`);
  const лишнее = await стр.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  п.проверить(лишнее <= 1, `${язык}: нет горизонтальной прокрутки (лишние ${лишнее} px)`);
}

export async function парызСквозной(браузер, база) {
  const адрес = (хэш) => база + '/index.html' + хэш;

  console.log('\n══ 40 парыз: строка «Ещё», экран, данные (ru, 390×844) ══');
  {
    const { контекст, стр, проблемы } = await новаяСтраница(браузер, база);
    const п = помощники(стр, проблемы, 'ru');
    await стр.goto(адрес('#/'));
    await п.экран('экран-главная', '#/');
    const ряд2 = await стр.evaluate(() =>
      [...document.querySelectorAll('[data-testid="главная-разделы-ряд-2"] [data-testid^="главная-раздел-"]')].map((е) => [е.getAttribute('data-testid'), е.textContent.trim()]),
    );
    п.проверить(
      ряд2.map(([id]) => id).join() === 'главная-раздел-алифба,главная-раздел-коран,главная-раздел-таджвид' && ряд2[1][1] === 'Коран',
      `второй ряд сетки: ${ряд2.map(([, т]) => т).join(' · ')} (владелец 01.12.2026: «Әліппе перенеси вместо Таджвида. Таджвид поставь справа Корана»)`,
    );
    п.проверить(!(await п.есть('главная-раздел-хадисы')) && !(await п.есть('главная-раздел-парыз')), 'на главной нет ни «Хадисов», ни «40 парыз» (владелец 01.12.2026: «Здесь 40 парыз убери»)');
    await п.э('меню-ещё').click();
    await п.экран('экран-ещё', '#/more');
    п.проверить((await п.э('ещё-парыз').innerText()).includes('40 парыз'), '«Ещё»: строка «40 парыз»');
    await п.э('ещё-парыз').click();
    await п.экран('экран-парыз', '#/farz');
    п.проверить((await стр.title()) === '40 парыз — AI Ustaz', `заголовок вкладки «${await стр.title()}»`);
    await проверитьЭкран(п, стр, 'ru');
    await п.снимок('farz-ru-390');
    await стр.goBack();
    await п.экран('экран-ещё', '#/more');
    п.проверить(true, '«назад» → «Ещё»');
    await стр.goto(адрес('#/farz'));
    await п.экран('экран-парыз', '#/farz');
    await стр.reload();
    await п.экран('экран-парыз', '#/farz');
    п.проверить(JSON.stringify(await стр.evaluate(() => history.state?.aiustaz?.стек)) === '["#/","#/farz"]', 'глубокая ссылка #/farz и перезагрузка: стек [главная, 40 парыз]');
    await п.безПроблем('ru: без ошибок, чужих запросов и ключей');
    await контекст.close();
  }

  console.log('\n══ 40 парыз: kk, 360×780, тёмная ══');
  {
    const { контекст, стр, проблемы } = await новаяСтраница(браузер, база, { ширина: 360, высота: 780, язык: 'kk', тёмная: true });
    const п = помощники(стр, проблемы, 'kk');
    await стр.goto(адрес('#/more'));
    await п.экран('экран-ещё', '#/more');
    await п.э('ещё-парыз').click();
    await п.экран('экран-парыз', '#/farz');
    await проверитьЭкран(п, стр, 'kk');
    await п.снимок('farz-kk-360-тёмная');
    await п.безПроблем('kk: без ошибок');
    await контекст.close();
  }
  return проверок;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { chromium } = require('playwright');
  const сервер = await запуститьСервер({ порт: 0 });
  const браузер = await chromium.launch();
  try {
    await парызСквозной(браузер, сервер.адрес);
    console.log(`\nOK: 40 парыз — ${проверок} проверок`);
  } catch (е) {
    console.error('\n' + (е?.stack ?? е));
    process.exitCode = 1;
  } finally {
    await браузер.close();
    await сервер.закрыть();
  }
}
