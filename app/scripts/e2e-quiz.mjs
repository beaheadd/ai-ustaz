#!/usr/bin/env node
/**
 * Сквозной тест викторины «Вопросы по исламу» и списков лидеров (Playwright, сборка приложения; сервер подменён —
 * scripts/e2e-game-mock.mjs по контракту server/quiz.py, сам сервер проверяют pytest на временной базе).
 * Владелец 29.11.2026: «Должны быть соревнования. Например, вопросы по исламу. Кто отвечает быстро и на большее
 * количество вопросов, он набирает очки. И такой будет список лидеров»; в списке — ник аккаунта 16+; без аккаунта
 * играть можно, но без места.
 *   1. Главная (390×844): «Состязание» — широкий баннер под сеткой на всю её ширину (владелец 01.12.2026: «И Состязание
 *      сделай баннер побольше на всю ширину»): название и подпись, без очков и счётчиков; нажали → #/quiz.
 *   2. Без входа: «очки не попадают в список лидеров» + «Войти»; «Начать» → вопрос 1 из 10, 4 варианта, полоса времени,
 *      арабское имя суры (lang="ar") где оно есть; ответ верный — «Верно! +N», вариант отмечен; «Дальше» — следующий
 *      вопрос только по нажатию (POST …/next); один вопрос — «время вышло» (часы +16 с): сам уходит «−1», показан верный;
 *      после 10-го — итог: очки = сумме сервера, верных N из 10, «не идут в список лидеров», «Ещё раунд», «Позвать друга
 *      сразиться» → navigator.share с адресом сайта (без кода — аккаунта нет); в запросах — только lang и dev (случайный).
 *   3. С аккаунтом и ником: «идут в список лидеров под ником»; итог — «Место за неделю: 3»; «Позвать друга» — ссылка
 *      https://aiustaz.pro/?r=abc234; «Список лидеров» — неделя (свой ник выделен, «Ваше место»), «Всё время» —
 *      запрос period=all; «Играть» — назад к викторине. Без ника — «Задать ник» → #/account (поле ника, сохранить).
 *   3б. Гибкие очки и компактный экран (владелец 29.11.2026): метка уровня, «цена» убывает, «+N (база × скорость ×
 *      серия)», серия ×1,1, вопрос 8 — «Сложный», 20 с; итог по уровням; на 360×740 и 412×915 «Дальше» в закреплённой
 *      панели видна целиком и не под меню, на 412×915 все 4 варианта видны без прокрутки, вариант ≈ 56 px.
 *   4. Лимит в сутки — «На сегодня раунды закончились», «Повторить» нет.
 *   5. kk, ar (rtl), tr, ur, bn — свои тексты; 360 px — без горизонтальной прокрутки; тёмная тема.
 *   6. batr.kz — «Викторина работает на aiustaz.pro», запросов /api/account/ нет.
 *   2б. Общий раунд (владелец 01.12.2026, экран «Состязание»: «Здесь темы выбирать не нужно, должна быть общая тема, то
 *      есть мы должны задавать вопросы из разных тем»): во вступлении выбора темы нет (ни переключателей, ни «Все темы», ни
 *      плашки «Тренировка»), quiz/topics не запрашивается, в запросе раунда нет topic; раунд — вопросы ≥ 4 тем, не больше 2
 *      одной темы (вопросы — настоящие, из банка); у вопроса-черновика — плашка «Черновик — вопрос проверяет устаз», у
 *      проверенного — нет; 4 варианта, не обрезаны; верный ответ — «Верно!» и «Источник: …»; «Дальше» видна; итог — 10 из
 *      10, без «Тренировки», без входа — «Войти».
 * И всё время: ни исключений, ни запросов на другие адреса.
 * SHOTS_GAME=папка — снимки 390×844 (светлая и тёмная): quiz-home-tile-light.png, quiz-intro-light.png, quiz-round-*.png, quiz-answer-*.png, quiz-result-*.png,
 * quiz-leaders-*.png. Запуск (из app/, после сборки): node scripts/e2e-quiz.mjs; из e2e.mjs — викторинаСквозной(браузер)
 * (E2E_QUIZ=0 — пропустить).
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ЗАГЛУШКА_BATR } from './serve-test.mjs';
import { ВЕРНЫЙ, ВОПРОСЫ, игровойСервер } from './e2e-game-mock.mjs';

const require = createRequire(import.meta.url);
const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ТИПЫ = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.json': 'application/json', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.css': 'text/css', '.png': 'image/png' };
const ПРОГРЕСС = (язык = 'ru') => ({ версия: 1, язык, предупреждениеПоказано: true, пояснениеМикрофонаПоказано: false, согласиеПроверкиГолосом: false, уроки: {}, дниЗанятий: [], онбордингПройден: true });
const UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';

/** Общее для e2e-quiz и e2e-invite: контекст телефона, свой домен из сборки, подставной сервер игр, журнал проблем. */
export async function открытьИгру(браузер, { папка, сервер, сайт = 'https://aiustaz.pro', путь = '#/', ширина = 390, высота = 844, язык = 'ru', тема = 'light', вход = null, локальное = true, часы = '2026-11-29T10:00:00+05:00', контекст: готовый = null, поиск = '' } = {}) {
  const контекст = готовый ?? (await браузер.newContext({ viewport: { width: ширина, height: высота }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ru-RU', timezoneId: 'Asia/Almaty', userAgent: UA, colorScheme: тема }));
  if (!готовый) {
    await контекст.addInitScript(({ прогресс, вход, локальное }) => {
      try {
        if (локальное && !localStorage.getItem('aiustaz:progress.v1')) {
          localStorage.setItem('aiustaz:progress.v1', JSON.stringify(прогресс));
          localStorage.setItem('aiustaz:stats-off.v1', '1');
          localStorage.setItem('aiustaz:quran-reciter-asked.v1', '1');
          localStorage.setItem('aiustaz:install-banner-off.v1', '1');
          if (вход) localStorage.setItem('aiustaz:account.v1', JSON.stringify({ email: вход.email, роль: null, закят: false, синхронизировано: Date.now() }));
        }
      } catch {}
      window.__поделились = [];
      Object.defineProperty(Navigator.prototype, 'share', { configurable: true, value: async (д) => { window.__поделились.push(д); } });
      Object.defineProperty(Navigator.prototype, 'clipboard', { configurable: true, get: () => ({ writeText: async (т) => { window.__скопировано = т; } }) });
    }, { прогресс: ПРОГРЕСС(язык), вход, локальное });
    if (вход) await контекст.addCookies([{ name: 'aiustaz_account', value: 'e2e', domain: new URL(сайт).hostname, path: '/api/account', secure: true, httpOnly: true, sameSite: 'Lax' }]);
    await контекст.route(сайт + '/**', async (маршрут) => {
      if (сайт === 'https://aiustaz.pro' && (await сервер.обработать(маршрут))) return;
      const п = decodeURIComponent(new URL(маршрут.request().url()).pathname);
      if (п.startsWith('/api/')) return маршрут.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
      const ф = п.startsWith('/') ? path.resolve(папка, '.' + п) : null;
      if (ф && ф.startsWith(path.resolve(папка) + path.sep) && fs.existsSync(ф) && fs.statSync(ф).isFile())
        return маршрут.fulfill({ status: 200, contentType: ТИПЫ[path.extname(ф)] ?? 'application/octet-stream', body: fs.readFileSync(ф) });
      return маршрут.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: ЗАГЛУШКА_BATR });
    });
  }
  const стр = await контекст.newPage();
  const проблемы = [];
  стр.on('request', (з) => {
    const u = з.url();
    if (!u.startsWith(сайт + '/') && !u.startsWith('data:') && !u.startsWith('blob:')) проблемы.push('запрос на другой адрес: ' + u);
  });
  стр.on('pageerror', (о) => проблемы.push('исключение: ' + о.message));
  await стр.clock.install({ time: new Date(часы) });
  await стр.goto(сайт + '/index.html' + поиск + путь);
  return { контекст, стр, проблемы };
}

export function помощникиПроверок(имя) {
  let проверок = 0;
  const проверить = (условие, что) => {
    проверок += 1;
    if (!условие) throw new Error(`[${имя}] НЕ ВЫПОЛНЕНО: ` + что);
    console.log('  ✓ ' + что);
  };
  const безПроблем = async (стр, проблемы, где) => {
    const лишнее = await стр.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (лишнее > 1) проблемы.push(`горизонтальная прокрутка: ${лишнее} px`);
    проверить(проблемы.length === 0, где + ': без исключений, чужих запросов и горизонтальной прокрутки' + (проблемы.length ? ':\n      ' + проблемы.join('\n      ') : ''));
    проблемы.length = 0;
  };
  const экран = async (стр, id) => {
    await стр.getByTestId(id).first().waitFor({ timeout: 20000 });
    await стр.waitForFunction(() => !document.querySelector('[data-testid="экран-заглушка"]') && !document.querySelector('[aria-busy="true"]'), null, { timeout: 15000 });
  };
  return { проверить, безПроблем, экран, всего: () => проверок };
}

export async function викторинаСквозной(браузер, { папка = process.env.DIST ?? path.join(корень, 'dist'), снимки = process.env.SHOTS_GAME ?? null } = {}) {
  const { проверить, безПроблем, экран, всего } = помощникиПроверок('викторина');
  if (снимки) fs.mkdirSync(снимки, { recursive: true });
  const э = (стр, id) => стр.getByTestId(id).first();
  const текст = async (стр, id) => (await э(стр, id).innerText()).trim();
  const цифры = (с) => Number(String(с).replace(/\D/g, ''));
  const снимок = async (стр, имя) => {
    if (!снимки) return;
    await стр.waitForTimeout(250);
    await стр.screenshot({ path: path.join(снимки, имя) });
  };

  /** «Дальше» целиком в окне и выше нижнего меню (владелец 29.11.2026: «Кнопка не должна уходить вниз… всегда виден»). */
  const кнопкаВидна = (стр) => стр.evaluate(() => {
    const к = document.querySelector('[data-testid="викторина-дальше"]')?.getBoundingClientRect();
    const м = document.querySelector('[data-testid="нижнее-меню"]')?.getBoundingClientRect();
    const круг = document.querySelector('[data-testid="круг-устаза"]')?.getBoundingClientRect(); // выступает над меню
    if (!к || к.height === 0) return false;
    return к.top >= 0 && к.bottom <= Math.min(window.innerHeight, м ? м.top + 1 : Infinity, круг ? круг.top + 1 : Infinity) && document.elementFromPoint(к.left + к.width / 2, к.top + к.height / 2)?.closest('[data-testid="викторина-дальше"]') !== null;
  });

  /** Сыграть раунд: верных — сколько ответить верно; таймаут — номер вопроса, где ждём «время вышло». */
  async function раунд(стр, сервер, { верных = 10, таймаут = -1, снимок: имя = null } = {}) {
    await э(стр, 'викторина-начать').click();
    let счёт = 0;
    for (let i = 0; i < 10; i += 1) {
      await э(стр, 'викторина-вопрос').waitFor({ timeout: 10000 });
      await стр.waitForFunction((н) => document.querySelector('[data-testid="викторина-номер"]')?.textContent?.includes(`${н} из 10`), i + 1, { timeout: 10000 });
      if (i === 0) {
        проверить((await стр.locator('[data-testid^="викторина-вариант-"]').count()) === 4, 'вопрос 1 из 10: 4 варианта');
        проверить(await э(стр, 'викторина-таймер').isVisible() && /\b(10|9)\b/.test(await текст(стр, 'викторина-осталось')), 'лёгкий вопрос — полоса времени и «Осталось 10 с»');
        проверить((await текст(стр, 'викторина-уровень')).replace(/\s+/g, ' ').includes('● Лёгкий'), 'метка уровня «● Лёгкий»');
        const цена1 = цифры(await текст(стр, 'викторина-цена'));
        await стр.clock.fastForward(3000);
        await стр.waitForTimeout(300);
        const цена2 = цифры(await текст(стр, 'викторина-цена'));
        // Часы страницы идут и в реальном времени: под нагрузкой (03.12.2026: 39 при трёх рендерах видео) между чтениями проходит больше 3 с.
        проверить(цена1 === 50 && цена2 < цена1 && цена2 >= 30, `«цена» ответа убывает: ${цена1} → ${цена2} (лёгкий 50 × скорость)`);
        проверить((await стр.locator('[data-testid="викторина-ar"]').getAttribute('lang')) === 'ar', 'имя суры арабским (lang="ar") — из Tanzil');
        if (имя) await снимок(стр, имя + '-round-' + (await стр.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light') + '.png');
      }
      if (i === 7) проверить((await текст(стр, 'викторина-уровень')).includes('Сложный') && /20|19/.test(await текст(стр, 'викторина-осталось')), 'вопрос 8 — «●●● Сложный», 20 с (раунд от лёгких к сложным)');
      if (i === таймаут) {
        const до = сервер.журнал.length;
        await стр.clock.fastForward(16_000);
        await э(стр, 'викторина-разбор').waitFor({ timeout: 8000 });
        const з = сервер.журнал.slice(до).find((ж) => ж.путь === '/api/account/quiz/answer');
        проверить(з?.тело?.выбор === -1, 'время вышло — сам ушёл ответ «−1»');
        проверить((await текст(стр, 'викторина-разбор')).includes('Время вышло'), '«Время вышло»');
        проверить((await э(стр, 'викторина-вариант-' + ВЕРНЫЙ()).innerText()).includes('✓'), 'показан верный вариант');
      } else {
        const верно = i < верных;
        await э(стр, 'викторина-вариант-' + (верно ? ВЕРНЫЙ() : (ВЕРНЫЙ() + 1) % 4)).click();
        await э(стр, 'викторина-разбор').waitFor({ timeout: 8000 });
        const р = await текст(стр, 'викторина-разбор');
        if (i === 0) проверить(верно ? /^Верно! \+\d+ \(50 × [\d,]+ × 1,0\)$/.test(р) : р === 'Неверно', `ответ ${верно ? 'верный — «Верно! +N (база × скорость × серия)»' : 'неверный — «Неверно»'} (${р})`);
        if (i === 1 && верно) проверить(/× 1,1\)$/.test(р), `второй верный подряд — серия ×1,1 (${р})`);
        if (i === 0) проверить(await кнопкаВидна(стр), '«Дальше» — в закреплённой панели, видна целиком, не под меню');
        if (i === 0 && имя) await снимок(стр, имя + '-answer-' + (await стр.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light') + '.png');
      }
      if (i === 0) {
        const до = сервер.журнал.length;
        await стр.waitForTimeout(300);
        проверить(!сервер.журнал.slice(до).some((ж) => ж.путь === '/api/account/quiz/next'), 'следующий вопрос — только по «Дальше» (время разбора не идёт)');
      }
      const последний = сервер.журнал.filter((ж) => ж.путь === '/api/account/quiz/answer').length;
      void последний;
      await э(стр, 'викторина-дальше').click();
    }
    await э(стр, 'викторина-итог').waitFor({ timeout: 10000 });
    счёт = цифры(await текст(стр, 'викторина-итог-очки'));
    return счёт;
  }

  // ── 1–2. Главная → викторина без входа ──
  console.log('\n══ Состязание: плитка на главной, раунд без входа (390×844) ══');
  {
    const сервер = игровойСервер({ корень });
    const { контекст, стр, проблемы } = await открытьИгру(браузер, { папка, сервер });
    await экран(стр, 'экран-главная');
    const плитка = э(стр, 'главная-викторина');
    await плитка.scrollIntoViewIfNeeded();
    const т = await плитка.innerText();
    // Владелец 01.12.2026: «И Состязание сделай баннер побольше на всю ширину» — название и подпись.
    проверить(т.replace(/\s+/g, ' ').trim() === 'Состязание Вопросы о Коране, намазе, 99 именах — список лидеров', `главная: баннер «Состязание» с подписью («${т.replace(/\s+/g, ' ').trim()}»)`);
    проверить(!/викторин/i.test(await стр.evaluate(() => document.body.innerText)), 'главная: слова «викторина» нет (владелец 29.11.2026: «не викторина»)');
    проверить(!/\d/.test(т.replace('99 именах', '')) && !/очк/i.test(т), 'на баннере — ни очков, ни счётчиков (число только в «99 именах»)');
    const место = await стр.evaluate(() => {
      const р = document.querySelector('[data-testid="главная-разделы-ряд-3"]')?.getBoundingClientRect();
      const п = document.querySelector('[data-testid="главная-викторина"]')?.getBoundingClientRect();
      const с = document.querySelector('[data-testid="главная-разделы"]')?.getBoundingClientRect();
      return р && п && с ? { подСеткой: п.top >= р.bottom, вовсюШирину: Math.abs(п.left - с.left) <= 1 && Math.abs(п.right - с.right) <= 1, ряда4: !!document.querySelector('[data-testid="главная-разделы-ряд-4"]') } : null;
    });
    проверить(место?.подСеткой && место.вовсюШирину && !место.ряда4, `баннер — под сеткой на всю её ширину, 4-го ряда нет (${JSON.stringify(место)})`);
    await снимок(стр, 'quiz-home-tile-light.png');
    await плитка.click();
    await экран(стр, 'экран-викторина');
    проверить(await э(стр, 'викторина-без-входа').isVisible(), 'без входа: «очки не попадают в список лидеров» и «Войти»');
    const вступление = await стр.evaluate(() => document.body.innerText);
    проверить(вступление.includes('Состязание в знаниях') && !/викторин/i.test(вступление), 'экран: «Состязание в знаниях», без «викторины» (владелец 01.12.2026: понятное название на каждом языке)');
    проверить(/50 очков[\s\S]*100[\s\S]*200/.test(await текст(стр, 'викторина-правила')) && (await текст(стр, 'викторина-правила')).split('\n').length === 2, 'правила — 2 строки: база 50 / 100 / 200, скорость и серия');
    проверить((await текст(стр, 'викторина-источник')).includes('Tanzil') && (await текст(стр, 'викторина-источник')).includes('не придумывает ИИ'), 'источник вопросов: Tanzil, «не придумывает ИИ»');
    await безПроблем(стр, проблемы, 'вступление');
    const счёт = await раунд(стр, сервер, { верных: 7, таймаут: 2, снимок: 'quiz' });
    const ответы = сервер.журнал.filter((ж) => ж.путь === '/api/account/quiz/answer');
    проверить(ответы.length === 10, '10 ответов — по одному на вопрос');
    const сумма = (await стр.evaluate(() => 0)) + 0;
    void сумма;
    const начало = сервер.журнал.find((ж) => ж.путь === '/api/account/quiz/start');
    проверить(Object.keys(начало.тело).sort().join(',') === 'dev,lang' && /^[A-Za-z0-9_-]{16,40}$/.test(начало.тело.dev) && начало.тело.lang === 'ru', 'в запросе раунда — только язык и случайный номер устройства');
    проверить(!начало.cookie.includes('aiustaz_account'), 'без входа — без cookie аккаунта');
    const сервернаяСумма = сервер.состояние.раунды.get('r' + '1'.padStart(23, 'x')).счёт;
    проверить(счёт === сервернаяСумма && счёт > 0, `итог: ${счёт} очков = сумме сервера`);
    проверить((await текст(стр, 'викторина-итог-верных')).includes('6 из 10'), 'верных 6 из 10 (7 верных − «время вышло» на 3-м)');
    const уровни = await текст(стр, 'викторина-итог-уровни');
    проверить(/Лёгкий[\s\S]*2 из 3[\s\S]*Средний[\s\S]*4 из 4[\s\S]*Сложный[\s\S]*0 из 3/.test(уровни), 'итог по уровням: лёгкие 2 из 3, средние 4 из 4, сложные 0 из 3');
    проверить(await э(стр, 'викторина-итог-вход').isVisible(), 'итог без входа: «не идут в список лидеров: войдите»');
    проверить(await э(стр, 'викторина-ещё').isVisible(), '«Ещё раунд»');
    await снимок(стр, 'quiz-result-light.png');
    await э(стр, 'викторина-позвать').click();
    await стр.waitForFunction(() => window.__поделились.length > 0, null, { timeout: 5000 });
    const поделились = await стр.evaluate(() => window.__поделились[0]);
    проверить(поделились.url === 'https://aiustaz.pro/' && /очков/.test(поделились.text) && /Состязани/.test(поделились.text) && !/викторин/i.test(поделились.text), '«Позвать друга сразиться» — адрес сайта (без кода: аккаунта нет), очки, «Состязание»');
    await безПроблем(стр, проблемы, 'раунд без входа');
    await контекст.close();
  }

  // ── 2б. Общий раунд: вопросы разных тем, выбора темы нет ──
  console.log('\n══ Состязание: общий раунд — вопросы разных тем (владелец 01.12.2026: «темы выбирать не нужно») ══');
  {
    const сервер = игровойСервер({ корень });
    const банк = JSON.parse(fs.readFileSync(path.join(корень, '..', 'server', 'quiz_bank.json'), 'utf8'));
    const поИд = Object.fromEntries(банк.вопросы.map((в) => [в.id, в]));
    const ИСТ = { names: /99 имён Аллаха/, mosques: /Wikipedia|UNESCO|Britannica|awqaf|akorda|muftyat|szgmc|Lonely Planet|EBSCO/, namaz: /Учимся намазу/, farz: /40 парыз/, umra: /Умра/, zakat: /Закят/, alphabet: /Әліппе/ };
    const { контекст, стр, проблемы } = await открытьИгру(браузер, { папка, сервер, путь: '#/quiz' });
    await экран(стр, 'экран-викторина');
    await э(стр, 'викторина-начать').waitFor({ timeout: 10000 });
    await стр.waitForTimeout(500);
    проверить((await стр.locator('[role="radiogroup"], [data-testid^="викторина-тем"], [data-testid="викторина-тренировка"]').count()) === 0, 'вступление: выбора темы нет — ни переключателей, ни плашки «Тренировка»');
    проверить(!/Все темы|Тренировка/.test(await стр.evaluate(() => document.body.innerText)), 'вступление: ни «Все темы», ни «Тренировка»');
    проверить(!сервер.журнал.some((ж) => ж.путь.startsWith('/api/account/quiz/topics')), 'список тем (quiz/topics) не запрашивается');
    await снимок(стр, 'quiz-intro-light.png');
    const до = сервер.журнал.length;
    await э(стр, 'викторина-начать').click();
    const темы = {};
    let черновиков = 0;
    for (let i = 0; i < 10; i += 1) {
      await стр.waitForFunction((н) => document.querySelector('[data-testid="викторина-номер"]')?.textContent?.includes(`${н} из 10`), i + 1, { timeout: 10000 });
      const в = поИд[ВОПРОСЫ[i]];
      темы[в.тема] = (темы[в.тема] ?? 0) + 1;
      const плашка = await стр.getByTestId('викторина-черновик').count();
      if (в.черновик) {
        черновиков += 1;
        проверить(плашка === 1 && (await текст(стр, 'викторина-черновик')).includes('Черновик — вопрос проверяет устаз'), `вопрос ${i + 1} (${в.тема}, черновик): плашка «Черновик — вопрос проверяет устаз»`);
      } else проверить(плашка === 0, `вопрос ${i + 1} (${в.тема}, проверенный): без плашки «Черновик»`);
      проверить((await стр.locator('[data-testid^="викторина-вариант-"]').count()) === 4 && (await текст(стр, 'викторина-текст')) === в.т.ru.q, `вопрос ${i + 1}: из банка, 4 варианта («${в.т.ru.q.slice(0, 60)}»)`);
      if (в.т.ru.ar) проверить((await стр.locator('[data-testid="викторина-ar"]').getAttribute('lang')) === 'ar', `вопрос ${i + 1} (${в.тема}): арабское — lang="ar"`);
      const полностью = await стр.evaluate(() => [0, 1, 2, 3].every((к) => {
        const т = document.querySelector(`[data-testid="викторина-вариант-${к}"]`);
        return т && [...т.querySelectorAll('*')].every((д) => ['none', ''].includes(getComputedStyle(д).webkitLineClamp ?? 'none') || д.scrollHeight <= д.clientHeight + 1);
      }));
      проверить(полностью, `вопрос ${i + 1}: варианты не обрезаны (до 3 строк)`);
      await э(стр, 'викторина-вариант-' + ВЕРНЫЙ()).click();
      await э(стр, 'викторина-разбор').waitFor({ timeout: 8000 });
      проверить((await текст(стр, 'викторина-разбор')).startsWith('Верно!'), `вопрос ${i + 1}: верный ответ — «Верно!»`);
      if (в.ист) {
        const ист = await текст(стр, 'викторина-источник-вопроса');
        проверить(ист.startsWith('Источник:') && ИСТ[в.тема].test(ист), `вопрос ${i + 1} (${в.тема}): «${ист.slice(0, 80)}…»`);
      }
      проверить(await кнопкаВидна(стр), `вопрос ${i + 1}: «Дальше» видна целиком`);
      if (i === 1) await снимок(стр, 'quiz-mixed-mosques-answer-light.png');
      if (i === 2) await снимок(стр, 'quiz-mixed-names-answer-light.png');
      await э(стр, 'викторина-дальше').click();
    }
    await э(стр, 'викторина-итог').waitFor({ timeout: 10000 });
    const старт = сервер.журнал.slice(до).find((ж) => ж.путь === '/api/account/quiz/start');
    проверить(Object.keys(старт.тело).sort().join(',') === 'dev,lang', 'в запросе раунда нет topic — раунд общий');
    проверить(Object.keys(темы).length >= 4 && Math.max(...Object.values(темы)) <= 2, `общий раунд — ${Object.keys(темы).length} тем, не больше 2 одной (${JSON.stringify(темы)})`);
    проверить(черновиков > 0 && черновиков < 10, `черновики (${черновиков}) — вперемешку с проверенными, у каждого плашка`);
    проверить((await текст(стр, 'викторина-итог-верных')).includes('10 из 10'), 'итог: 10 из 10');
    проверить((await стр.getByTestId('викторина-итог-тренировка').count()) === 0 && (await э(стр, 'викторина-итог-вход').isVisible()), 'итог: без «Тренировки»; без входа — «не идут в список лидеров: войдите»');
    await безПроблем(стр, проблемы, 'общий раунд');
    await контекст.close();
  }

  // ── 3. С аккаунтом и ником ──
  console.log('\n══ Состязание: с аккаунтом и ником, списки лидеров ══');
  for (const тема of ['light', 'dark']) {
    const сервер = игровойСервер({ корень, вход: { email: 'brat@example.org', ник: 'Абдулла' } });
    const { контекст, стр, проблемы } = await открытьИгру(браузер, { папка, сервер, путь: '#/quiz', вход: { email: 'brat@example.org' }, тема });
    await экран(стр, 'экран-викторина');
    await э(стр, 'викторина-в-рейтинге').waitFor({ timeout: 8000 });
    if (тема === 'light') проверить((await текст(стр, 'викторина-в-рейтинге')).includes('«Абдулла»'), 'с аккаунтом: «очки идут в список лидеров под ником «Абдулла»»');
    if (тема === 'dark') await раунд(стр, сервер, { верных: 9, снимок: 'quiz' });
    else await раунд(стр, сервер, { верных: 10 });
    if (тема === 'light') {
      проверить((await текст(стр, 'викторина-место')).includes('Место за неделю: 3'), 'итог: «Место за неделю: 3»');
      проверить(сервер.журнал.find((ж) => ж.путь === '/api/account/quiz/start').cookie.includes('aiustaz_account=e2e'), 'раунд — с cookie аккаунта (в рейтинге)');
      await э(стр, 'викторина-позвать').click();
      await стр.waitForFunction(() => window.__поделились.length > 0, null, { timeout: 5000 });
      проверить((await стр.evaluate(() => window.__поделились[0].url)) === 'https://aiustaz.pro/?r=abc234', '«Позвать друга» — своя ссылка-приглашение ?r=');
    } else {
      await снимок(стр, 'quiz-result-dark.png');
    }
    await э(стр, 'викторина-лидеры').click();
    await экран(стр, 'экран-лидеры-викторины');
    await э(стр, 'лидеры-строка-1').waitFor({ timeout: 8000 });
    if (тема === 'light') {
      проверить((await текст(стр, 'лидеры-строка-1')).includes('Нурлан') && (await текст(стр, 'лидеры-строка-3')).includes('Абдулла (вы)'), 'лидеры недели: топ, своя строка — «Абдулла (вы)»');
      проверить((await текст(стр, 'лидеры-я')).includes('Ваше место: 3'), '«Ваше место: 3»');
      проверить((await текст(стр, 'лидеры-период')).includes('2026') || /\d/.test(await текст(стр, 'лидеры-период')), 'период недели подписью');
      проверить((await текст(стр, 'лидеры-только-ник')).includes('только ник'), '«В списке — только ник аккаунта (16+)»');
      const список = await стр.evaluate(() => document.querySelector('[data-testid="лидеры-список"]')?.textContent ?? '');
      проверить(!список.includes('@'), 'в списке нет почты');
    }
    await снимок(стр, `quiz-leaders-${тема}.png`);
    if (тема === 'light') {
      await э(стр, 'лидеры-всё').click();
      проверить(await стр.waitForFunction(() => true).then(async () => {
        for (let и = 0; и < 40; и += 1) {
          if (сервер.журнал.some((ж) => ж.путь === '/api/account/quiz/leaders?period=all')) return true;
          await стр.waitForTimeout(100);
        }
        return false;
      }), '«Всё время» — запрос period=all');
      await э(стр, 'лидеры-играть').click();
      await экран(стр, 'экран-викторина');
      проверить(await стр.evaluate(() => location.hash === '#/quiz'), '«Играть» — назад к викторине (без второго экрана в стеке)');
    }
    await безПроблем(стр, проблемы, 'с аккаунтом (' + тема + ')');
    await контекст.close();
  }
  {
    // Без ника → «Задать ник» → аккаунт → поле ника.
    const сервер = игровойСервер({ корень, вход: { email: 'brat@example.org', ник: null } });
    const { контекст, стр, проблемы } = await открытьИгру(браузер, { папка, сервер, путь: '#/quiz', вход: { email: 'brat@example.org' } });
    await экран(стр, 'экран-викторина');
    await э(стр, 'викторина-ник').waitFor({ timeout: 8000 });
    проверить(true, 'с аккаунтом без ника: «Задать ник»');
    await э(стр, 'викторина-ник').click();
    await экран(стр, 'экран-аккаунт');
    await э(стр, 'аккаунт-ник-поле').waitFor({ timeout: 15000 });
    await э(стр, 'аккаунт-ник-поле').fill('сука');
    await э(стр, 'аккаунт-ник-сохранить').click();
    await э(стр, 'аккаунт-ник-ошибка').waitFor({ timeout: 5000 });
    проверить((await текст(стр, 'аккаунт-ник-ошибка')).includes('нельзя'), 'грубый ник — «Такой ник нельзя»');
    await э(стр, 'аккаунт-ник-поле').fill('Brat_95');
    await э(стр, 'аккаунт-ник-сохранить').click();
    await э(стр, 'аккаунт-ник-сохранён').waitFor({ timeout: 5000 });
    проверить(сервер.состояние.ник === 'Brat_95', 'ник сохранён на сервере');
    await безПроблем(стр, проблемы, 'ник');
    await контекст.close();
  }

  // ── 3б. Компактно: кнопка всегда видна (владелец 29.11.2026: «Кнопка не должна уходить вниз… Лучше вопрос и ответ уменьшить»)
  console.log('\n══ Состязание: «Дальше» всегда видна (360×740, 412×915) ══');
  for (const [ширина, высота] of [[360, 740], [412, 915]]) {
    const сервер = игровойСервер({ корень });
    const { контекст, стр, проблемы } = await открытьИгру(браузер, { папка, сервер, путь: '#/quiz', ширина, высота });
    await экран(стр, 'экран-викторина');
    await э(стр, 'викторина-начать').click();
    for (let i = 0; i < 8; i += 1) {
      await стр.waitForFunction((н) => document.querySelector('[data-testid="викторина-номер"]')?.textContent?.includes(`${н} из 10`), i + 1, { timeout: 10000 });
      if (ширина === 412 && (i === 0 || i === 6)) {
        const видны = await стр.evaluate(() => {
          const п = document.querySelector('[data-testid="викторина-панель"]')?.getBoundingClientRect();
          return [0, 1, 2, 3].every((к) => {
            const р = document.querySelector(`[data-testid="викторина-вариант-${к}"]`)?.getBoundingClientRect();
            return р && р.top >= 0 && р.bottom <= (п ? п.top + 1 : window.innerHeight);
          });
        });
        проверить(видны, `412×915, вопрос ${i + 1}: все 4 варианта видны без прокрутки`);
      }
      const выс = await стр.evaluate(() => document.querySelector('[data-testid="викторина-вариант-0"]')?.getBoundingClientRect().height ?? 0);
      if (i === 6) проверить(выс >= 48 && выс <= 64, `вариант — одной строкой, высота ${Math.round(выс)} px (≈ 56)`);
      await э(стр, 'викторина-вариант-' + (i % 2 ? ВЕРНЫЙ() : (ВЕРНЫЙ() + 1) % 4)).click();
      await э(стр, 'викторина-дальше').waitFor({ timeout: 8000 });
      if (i === 0 || i === 6) проверить(await кнопкаВидна(стр), `${ширина}×${высота}, вопрос ${i + 1}: «Дальше» видна целиком и не перекрыта меню`);
      if (i === 6 && снимки && ширина === 412) await снимок(стр, 'quiz-answer-412x915.png');
      await э(стр, 'викторина-дальше').click();
    }
    await безПроблем(стр, проблемы, `${ширина}×${высота}`);
    await контекст.close();
  }

  // ── 4. Лимит в сутки ──
  console.log('\n══ Состязание: лимит раундов в сутки ══');
  {
    const сервер = игровойСервер({ корень, предел: 0 });
    const { контекст, стр, проблемы } = await открытьИгру(браузер, { папка, сервер, путь: '#/quiz' });
    await экран(стр, 'экран-викторина');
    await э(стр, 'викторина-начать').click();
    await э(стр, 'викторина-ошибка').waitFor({ timeout: 8000 });
    проверить((await текст(стр, 'викторина-ошибка')).includes('На сегодня раунды закончились'), '«На сегодня раунды закончились… Приходите завтра»');
    проверить((await стр.getByTestId('викторина-повторить').count()) === 0, 'без «Повторить» при лимите');
    await безПроблем(стр, проблемы, 'лимит');
    await контекст.close();
  }

  // ── 5. Языки, 360 px ──
  console.log('\n══ Состязание: языки и 360 px ══');
  for (const [язык, ждём, rtl] of [['kk', 'Бастау', false], ['ar', 'ابدأ', true], ['tr', 'Başla', false], ['ur', 'شروع کریں', true], ['uz', 'Boshlash', false], ['id', 'Mulai', false], ['en', 'Start', false], ['bn', 'শুরু করুন', false], ['ky', 'Start', false], ['zh', 'Start', false]]) {
    // ky, zh (03.12.2026): тексты Состязания на ky/tt/az/zh ещё не переведены — en; проверяем 360 px и запасной язык.
    const сервер = игровойСервер({ корень });
    const { контекст, стр, проблемы } = await открытьИгру(браузер, { папка, сервер, путь: '#/quiz', язык, ширина: 360, высота: 780 });
    await экран(стр, 'экран-викторина');
    проверить((await текст(стр, 'викторина-начать')).includes(ждём), `${язык}: «${ждём}»`);
    if (rtl) проверить(await стр.evaluate(() => document.documentElement.dir === 'rtl'), `${язык}: письмо справа налево`);
    if (язык === 'kk') {
      await э(стр, 'викторина-начать').click();
      await э(стр, 'викторина-вопрос').waitFor({ timeout: 8000 });
      проверить((await текст(стр, 'викторина-номер')).includes('10 сұрақтың 1-сі'), 'kk: «10 сұрақтың 1-сі»; вопрос на kk');
      проверить(сервер.журнал.find((ж) => ж.путь === '/api/account/quiz/start').тело.lang === 'kk', 'kk: раунд запрошен на kk');
    }
    await безПроблем(стр, проблемы, язык + ', 360 px');
    await контекст.close();
  }

  // ── 6. batr.kz ──
  console.log('\n══ Состязание: batr.kz ══');
  {
    const сервер = игровойСервер({ корень });
    const { контекст, стр, проблемы } = await открытьИгру(браузер, { папка, сервер, сайт: 'https://batr.kz', путь: '#/quiz' });
    await экран(стр, 'экран-викторина');
    проверить((await текст(стр, 'викторина-только-сайт')).includes('aiustaz.pro'), 'batr.kz: «Викторина… работают на aiustaz.pro»');
    проверить(сервер.журнал.length === 0, 'batr.kz: запросов /api/account/ нет');
    await безПроблем(стр, проблемы, 'batr.kz');
    await контекст.close();
  }
  return всего();
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { chromium } = require('playwright');
  const браузер = await chromium.launch();
  try {
    const n = await викторинаСквозной(браузер);
    console.log(`\nOK: Состязание (викторина) — ${n} проверок`);
  } finally {
    await браузер.close();
  }
}
