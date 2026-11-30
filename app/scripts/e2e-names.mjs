#!/usr/bin/env node
/**
 * Сквозной тест «99 имён Аллаха» (Playwright, Chromium): список #/names и экран имени #/names/item?n=.
 * Решение владельца 29.11.2026: «Нам нужно добавить 99 имён Аллаха … расположили где-то в удобное место». Экран —
 * screens/NamesScreen.tsx (ленивый чанк), данные — dist/names (tools/names/build_names.py, ат-Тирмизи № 3507).
 *
 * Сценарии (прогресс: язык выбран, ИИ-предупреждение показано; телефон 390×844):
 *   1. ru: «Ещё» → «99 имён Аллаха»: после снятия aria-busy — 99 строк; у каждой арабское имя и произношение = данным
 *      (арабское — побайтно), плашка «Черновик», «Список — по передаче ат-Тирмизи (№ 3507)», нижнее меню есть;
 *   2. поиск: «рахман» → № 2, «33» → № 33, «رحيم» без огласовок → № 3, «Милосердный» → № 3, бессмыслица — «Ничего не
 *      нашлось»; очистка — снова 99;
 *   3. имя: строка № 2 → #/names/item?n=2, арабское и значение = данным; › → n=3 без новой записи в истории («Назад» —
 *      к списку); ‹ на n=1 и › на n=99 недоступны; n=100 — «Такого имени нет»;
 *   4. «Поделиться»: navigator.share получает имя, произношение, значение и ссылку #/names/item?n=…; без navigator.share —
 *      текст в буфере обмена и «Скопировано»;
 *   5. из «Зикров»: строка «99 имён Аллаха» под списком → #/names;
 *   6. языки: kk, uz, en — заголовок и произношение на языке; ar — только арабские имена (без произношения), dir=rtl;
 *      tr — английские произношение и «Перевод на ваш язык готовится»; переключение языка в «Ещё» меняет заголовок;
 *   7. тёмная тема: фон строки тёмный, арабский текст светлый;
 *   8. 360×640: нет горизонтальной прокрутки (список и имя);
 * и всё время: нет ошибок в консоли, исключений, запросов на другие адреса, нарушений CSP, чужих ключей localStorage.
 * Снимки (E2E_SHOTS=<папка>): names-light.png, names-dark.png, name-light.png, name-dark.png — 390×844.
 *
 * Запуск (из app/, после npm run build:web): node scripts/e2e-names.mjs (сервер поднимается сам). Из e2e.mjs:
 * import { именаСквозной }.
 */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { запуститьСервер } from './serve-test.mjs';

const require = createRequire(import.meta.url);
const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ВРЕМЯ = '2026-11-29T15:13:00+05:00';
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
const ЗАГОЛОВКИ = { ru: '99 имён Аллаха', kk: 'Алланың 99 есімі', uz: 'Allohning 99 ismi', en: '99 Names of Allah', ar: 'أسماء الله الحسنى', tr: "Allah'ın 99 İsmi" };

/** Набор имён из сборки (dist/<файл из манифеста>). */
export function наборИмён(папка) {
  const манифест = fs.readFileSync(path.join(корень, 'src', 'names', 'manifest.generated.ts'), 'utf8');
  const файл = манифест.match(/файл: '([^']+)'/)[1];
  return JSON.parse(fs.readFileSync(path.join(папка, файл), 'utf8'));
}

let проверок = 0;

async function новаяСтраница(браузер, база, { ширина = 390, высота = 844, язык = 'ru', тёмная = false, безShare = false } = {}) {
  const контекст = await браузер.newContext({ ...ТЕЛЕФОН(ширина, высота), locale: 'ru-RU', timezoneId: 'Asia/Almaty', colorScheme: тёмная ? 'dark' : 'light' });
  if (безShare) await контекст.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: база });
  await контекст.addInitScript(
    ({ прогресс, тёмная, безShare }) => {
      window.__csp = [];
      document.addEventListener('securitypolicyviolation', (е) => window.__csp.push(е.blockedURI + ' ' + е.violatedDirective));
      if (location.protocol.startsWith('http') && !localStorage.getItem('aiustaz:progress.v1')) localStorage.setItem('aiustaz:progress.v1', JSON.stringify(прогресс));
      try {
        localStorage.setItem('aiustaz:quran-reciter-asked.v1', '1'); // лист первого выбора чтеца — свой тест (e2e-download.mjs)
        if (тёмная && !localStorage.getItem('aiustaz:theme.v1')) localStorage.setItem('aiustaz:theme.v1', JSON.stringify({ версия: 1, режим: 'тёмная' }));
      } catch {}
      // «Поделиться»: свой navigator.share запоминает данные (или его нет — тогда приложение копирует текст).
      window.__поделились = [];
      if (безShare) {
        try { Object.defineProperty(Navigator.prototype, 'share', { value: undefined, configurable: true }); } catch {}
      } else {
        Object.defineProperty(navigator, 'share', { configurable: true, value: async (д) => { window.__поделились.push(д); } });
      }
    },
    { прогресс: ПРОГРЕСС(язык), тёмная, безShare },
  );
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

function помощники(стр, проблемы, имя) {
  const э = (id) => стр.getByTestId(id).first();
  const есть = async (id) => (await стр.getByTestId(id).count()) > 0;
  const сырой = (id) => стр.evaluate((id) => document.querySelector(`[data-testid="${id}"]`)?.textContent ?? null, id);
  const проверить = (условие, что) => {
    проверок += 1;
    if (!условие) throw new Error(`[99 имён: ${имя}] НЕ ВЫПОЛНЕНО: ${что}`);
    console.log(`  ✓ ${что}`);
  };
  const экран = async (id, адрес) => {
    await э(id).waitFor({ timeout: 15000 });
    if (адрес) await стр.waitForFunction((а) => location.hash === а, адрес, { timeout: 5000 });
    // Экран открывается шапкой и заглушкой, содержимое и длинные списки — после кадра (владелец 30.11.2026): ждём,
    // пока заглушки и чанка нет и списки дорисованы (aria-busy снят).
    await стр.waitForFunction(() => !document.querySelector('[data-testid="экран-заглушка"], [data-testid="экран-загрузка-чанка"], [data-testid="имена-загрузка"], [aria-busy="true"]'), null, { timeout: 15000 });
  };
  const строк = () => стр.evaluate(() => [...document.querySelectorAll('[data-testid^="имена-строка-"]')].filter((е) => /^имена-строка-\d+$/.test(е.getAttribute('data-testid'))).length);
  const h1 = () => стр.evaluate(() => document.querySelector('[role="heading"][aria-level="1"], h1')?.textContent?.trim());
  const безПроблем = async (что) => {
    const csp = await стр.evaluate(() => window.__csp ?? []);
    for (const н of csp) проблемы.push('нарушение CSP: ' + н);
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
    await стр.mouse.move(1, 1); // без подсветки строки под курсором
    await стр.waitForTimeout(300);
    await стр.screenshot({ path: path.join(СНИМКИ, файл + '.png') });
  };
  const искать = async (запрос) => {
    await э('имена-поиск').fill(запрос);
    await стр.waitForFunction(() => !document.querySelector('[aria-busy="true"]'), null, { timeout: 15000 });
  };
  return { э, есть, сырой, проверить, экран, строк, h1, безПроблем, безГоризонтальнойПрокрутки, снимок, искать };
}

/** Яркость CSS-цвета rgb(a) (0 — чёрный, 1 — белый). */
function яркость(цвет) {
  const [r, g, b] = (цвет.match(/\d+(\.\d+)?/g) ?? ['0', '0', '0']).map(Number);
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

export async function именаСквозной(браузер, база) {
  const папка = process.env.DIST ? path.resolve(process.env.DIST) : path.join(корень, 'dist');
  const набор = наборИмён(папка);
  const имена = набор.имена;
  const адрес = (хэш) => база + '/index.html' + хэш;

  // ── 1–4. ru ──
  console.log('\n══ 99 имён Аллаха: список, поиск, имя, «Поделиться» (ru, 390×844) ══');
  {
    const { контекст, стр, проблемы } = await новаяСтраница(браузер, база);
    const п = помощники(стр, проблемы, 'ru');
    // Вход — плитка главной (владелец 30.11.2026: «Зикры, Дуа, 99 имён Аллаха» — первый ряд; в «Ещё» строки больше нет).
    await стр.goto(адрес('#/'));
    await п.э('главная-раздел-имена').waitFor({ timeout: 20000 });
    п.проверить((await п.сырой('главная-раздел-имена'))?.includes('99 имён Аллаха'), 'главная: плитка «99 имён Аллаха»');
    await п.э('главная-раздел-имена').click();
    await п.экран('экран-имена', '#/names');
    await п.э('имена-строка-99').waitFor({ timeout: 15000 });
    п.проверить(имена.length === 99 && набор.передача?.номер === 3507, 'в файле 99 имён, передача ат-Тирмизи № 3507');
    п.проверить((await п.строк()) === 99, 'после снятия aria-busy — 99 строк');
    п.проверить((await п.h1()) === ЗАГОЛОВКИ.ru, 'заголовок «99 имён Аллаха»');
    п.проверить(await п.есть('имена-черновик'), 'плашка «Черновик»');
    п.проверить((await п.сырой('имена-источник')) === 'Список — по передаче ат-Тирмизи (№ 3507)', '«Список — по передаче ат-Тирмизи (№ 3507)»');
    п.проверить(await п.есть('нижнее-меню'), 'нижнее меню есть');
    п.проверить(await стр.evaluate(() => document.title.startsWith('99 имён Аллаха')), 'document.title');
    const строки = await стр.evaluate(() =>
      [...Array(99)].map((_, i) => {
        const т = (s) => document.querySelector(`[data-testid="имена-строка-${i + 1}-${s}"]`)?.textContent ?? null;
        return [т('ar'), т('произношение'), т('значение')];
      }),
    );
    п.проверить(строки.every(([ar], i) => ar === имена[i].ar), 'арабские имена 1–99 = данным побайтно, по порядку');
    п.проверить(строки.every(([, пр, зн], i) => пр === имена[i].произношение.ru && зн === имена[i].значение.ru), 'произношение и значение 1–99 = данным (ru)');
    const буквы = (т) => т.replace(/[\u064b-\u0652\u0670]/g, '');
    п.проверить(буквы(имена[0].ar) === 'الله' && буквы(имена[98].ar) === 'الصبور' && /[\u064b-\u0652]/.test(имена[1].ar), 'первое — «Аллах», последнее — «ас-Сабур», огласовки есть');
    const атрибуты = await стр.evaluate(() => {
      const е = document.querySelector('[data-testid="имена-строка-2-ar"]');
      return [е?.getAttribute('lang'), е?.getAttribute('dir'), getComputedStyle(е).fontFamily];
    });
    п.проверить(атрибуты[0] === 'ar' && атрибуты[1] === 'rtl' && /Naskh|Geeza/.test(атрибуты[2]) && !/Amiri/.test(атрибуты[2]), `арабское — lang=ar, dir=rtl, обычный арабский шрифт (не Коран): ${атрибуты[2]}`);
    await п.снимок('names-light');

    // Поиск.
    await п.искать('рахман');
    п.проверить((await п.строк()) === 1 && (await п.есть('имена-строка-2')), 'поиск «рахман» → № 2 Ар-Рахман');
    await п.искать('33');
    п.проверить((await п.строк()) === 1 && (await п.есть('имена-строка-33')), 'поиск «33» → № 33');
    await п.искать('رحيم');
    п.проверить((await п.строк()) === 1 && (await п.есть('имена-строка-3')), 'поиск «رحيم» без огласовок → № 3');
    await п.искать('милосердный');
    п.проверить(await п.есть('имена-строка-3'), 'поиск по значению «милосердный» → № 3 есть');
    await п.искать('щщщ');
    п.проверить((await п.строк()) === 0 && (await п.есть('имена-ничего')), 'бессмыслица — «Ничего не нашлось»');
    await п.искать('');
    п.проверить((await п.строк()) === 99, 'очистка поиска — снова 99');

    // Имя.
    await п.э('имена-строка-2').click();
    await п.экран('экран-имя', '#/names/item?n=2');
    п.проверить((await п.сырой('имя-ar')) === имена[1].ar, 'n=2: арабское = данным');
    п.проверить((await п.сырой('имя-произношение')) === имена[1].произношение.ru && (await п.сырой('имя-значение')) === имена[1].значение.ru, 'n=2: произношение и значение = данным');
    п.проверить((await п.сырой('имя-позиция')) === '2 / 99', 'позиция «2 / 99»');
    п.проверить(await п.есть('имя-черновик'), 'n=2: плашка «Черновик»');
    п.проверить((await п.сырой('имя-источник')) === 'Список — по передаче ат-Тирмизи (№ 3507)', 'n=2: подпись передачи');
    await п.снимок('name-light');
    await п.э('имя-след').click();
    await стр.waitForFunction(() => location.hash === '#/names/item?n=3', null, { timeout: 5000 });
    п.проверить((await п.сырой('имя-ar')) === имена[2].ar, '› — следующее имя (n=3)');
    await стр.evaluate(() => document.activeElement?.blur()); // фокус не на кнопке — стрелки листают имена
    await стр.keyboard.press('ArrowLeft');
    await стр.waitForFunction(() => location.hash === '#/names/item?n=2', null, { timeout: 5000 });
    п.проверить(true, '← клавиатуры — предыдущее имя');

    // «Поделиться» (navigator.share есть).
    await п.э('имя-поделиться').click();
    await стр.waitForFunction(() => window.__поделились.length > 0, null, { timeout: 5000 });
    const д = await стр.evaluate(() => window.__поделились[0]);
    п.проверить(д.text.includes(имена[1].ar) && д.text.includes(имена[1].произношение.ru) && д.text.includes(имена[1].значение.ru), '«Поделиться»: в тексте имя, произношение и значение');
    п.проверить(/^https:\/\/aiustaz\.pro\/#\/names\/item\?n=2$/.test(д.url), `«Поделиться»: ссылка ${д.url}`);

    await п.э('кнопка-назад').click();
    await п.экран('экран-имена', '#/names');
    п.проверить(true, '«Назад» после › и ← — к списку (без новых записей в истории)');

    await стр.goto(адрес('#/names/item?n=1'));
    await п.экран('экран-имя', '#/names/item?n=1');
    п.проверить(await п.э('имя-пред').isDisabled(), 'n=1: ‹ недоступна');
    await стр.goto(адрес('#/names/item?n=99'));
    await п.экран('экран-имя', '#/names/item?n=99');
    п.проверить((await п.э('имя-след').isDisabled()) && (await п.сырой('имя-ar')) === имена[98].ar, 'n=99: › недоступна, имя № 99');
    await стр.goto(адрес('#/names/item?n=100'));
    await стр.waitForFunction(() => location.hash === '' || location.hash === '#/' || !!document.querySelector('[data-testid="экран-главная"]'), null, { timeout: 8000 }).catch(() => {});
    п.проверить(!(await п.есть('имя-ar')), 'n=100 — адрес не принимается (нет такого имени)');
    await п.безПроблем('ru: нет ошибок, чужих запросов и нарушений CSP');
    await контекст.close();
  }

  // ── 4б. «Поделиться» без navigator.share — копирование ──
  console.log('\n══ 99 имён Аллаха: «Поделиться» без navigator.share ══');
  {
    const { контекст, стр, проблемы } = await новаяСтраница(браузер, база, { безShare: true });
    const п = помощники(стр, проблемы, 'копирование');
    await стр.goto(адрес('#/names/item?n=5'));
    await п.экран('экран-имя', '#/names/item?n=5');
    await п.э('имя-поделиться').click();
    await п.э('имя-скопировано').waitFor({ timeout: 5000 });
    п.проверить((await п.сырой('имя-скопировано')).startsWith('Скопировано'), '«Скопировано»');
    const буфер = await стр.evaluate(() => navigator.clipboard.readText());
    п.проверить(буфер.includes(имена[4].ar) && буфер.includes('#/names/item?n=5'), 'в буфере — имя и ссылка');
    await п.безПроблем('копирование: нет ошибок');
    await контекст.close();
  }

  // ── 5. Из «Зикров» ──
  console.log('\n══ 99 имён Аллаха: вход из «Зикров» ══');
  {
    const { контекст, стр, проблемы } = await новаяСтраница(браузер, база);
    const п = помощники(стр, проблемы, 'зикры');
    await стр.goto(адрес('#/dhikr'));
    await п.экран('экран-зикры', '#/dhikr');
    await п.э('зикры-имена').waitFor({ timeout: 15000 });
    await п.э('зикры-имена').click();
    await п.экран('экран-имена', '#/names');
    п.проверить((await п.строк()) === 99, '«Зикры» → «99 имён Аллаха» → 99 строк');
    await стр.goto(адрес('#/dua'));
    await п.экран('экран-дуа', '#/dua');
    п.проверить(!(await п.есть('зикры-имена')), 'в «Дуа» строки имён нет');
    await п.безПроблем('зикры: нет ошибок');
    await контекст.close();
  }

  // ── 6. Языки ──
  for (const язык of ['kk', 'uz', 'en', 'ar', 'tr']) {
    console.log(`\n══ 99 имён Аллаха: ${язык} ══`);
    const { контекст, стр, проблемы } = await новаяСтраница(браузер, база, { язык });
    const п = помощники(стр, проблемы, язык);
    await стр.goto(адрес('#/names'));
    await п.экран('экран-имена', '#/names');
    await п.э('имена-строка-99').waitFor({ timeout: 15000 });
    п.проверить((await п.h1()) === ЗАГОЛОВКИ[язык], `${язык}: заголовок «${ЗАГОЛОВКИ[язык]}»`);
    п.проверить((await п.строк()) === 99 && (await п.сырой('имена-строка-2-ar')) === имена[1].ar, `${язык}: 99 строк, арабское = данным`);
    if (язык === 'ar') {
      п.проверить(!(await п.есть('имена-строка-2-произношение')) && !(await п.есть('имена-перевод-готовится')), 'ar: только арабские имена');
      п.проверить(await стр.evaluate(() => document.documentElement.dir === 'rtl'), 'ar: dir=rtl');
    } else {
      const я = язык === 'tr' ? 'en' : язык;
      п.проверить((await п.сырой('имена-строка-2-произношение')) === имена[1].произношение[я], `${язык}: произношение — ${я}`);
      п.проверить((await п.есть('имена-перевод-готовится')) === (язык === 'tr'), `${язык}: «Перевод готовится» ${язык === 'tr' ? 'есть' : 'не нужен'}`);
    }
    await п.безПроблем(`${язык}: нет ошибок, чужих запросов и нарушений CSP`);
    await контекст.close();
  }
  // Переключение языка в «Ещё»: заголовок экрана имён меняется (вход — плитка главной).
  {
    const { контекст, стр, проблемы } = await новаяСтраница(браузер, база);
    const п = помощники(стр, проблемы, 'смена языка');
    await стр.goto(адрес('#/more'));
    await п.экран('экран-ещё', '#/more');
    const кнопка = стр.locator('[data-testid="ещё-язык"]').getByText('English', { exact: true }).first();
    await кнопка.click();
    await стр.waitForFunction(() => document.documentElement.lang === 'en', null, { timeout: 8000 });
    п.проверить(!(await п.есть('ещё-имена')), '«Ещё»: строки «99 имён Аллаха» нет (она на главной)');
    await стр.getByTestId('меню-главная').first().click();
    await п.э('главная-раздел-имена').waitFor({ timeout: 20000 });
    п.проверить((await п.сырой('главная-раздел-имена'))?.includes('99 Names of Allah'), 'главная en: «99 Names of Allah»');
    await п.э('главная-раздел-имена').click();
    await п.экран('экран-имена', '#/names');
    п.проверить((await п.h1()) === ЗАГОЛОВКИ.en && (await п.сырой('имена-строка-2-произношение')) === имена[1].произношение.en, 'язык English в «Ещё» → экран имён на английском');
    await п.безПроблем('смена языка: нет ошибок');
    await контекст.close();
  }

  // ── 7. Тёмная тема ──
  console.log('\n══ 99 имён Аллаха: тёмная тема ══');
  {
    const { контекст, стр, проблемы } = await новаяСтраница(браузер, база, { тёмная: true });
    const п = помощники(стр, проблемы, 'тёмная');
    await стр.goto(адрес('#/names'));
    await п.экран('экран-имена', '#/names');
    await п.э('имена-строка-99').waitFor({ timeout: 15000 });
    const [фон, текст] = await стр.evaluate(() => [
      getComputedStyle(document.querySelector('[data-testid="имена-строка-2"]')).backgroundColor,
      getComputedStyle(document.querySelector('[data-testid="имена-строка-2-ar"]')).color,
    ]);
    п.проверить(яркость(фон) < 0.3 && яркость(текст) > 0.7, `тёмная: строка тёмная (${фон}), арабский светлый (${текст})`);
    await п.снимок('names-dark');
    await п.э('имена-строка-2').click();
    await п.экран('экран-имя', '#/names/item?n=2');
    await п.снимок('name-dark');
    await п.безПроблем('тёмная: нет ошибок');
    await контекст.close();
  }

  // ── 8. 360×640 ──
  console.log('\n══ 99 имён Аллаха: 360×640 — без горизонтальной прокрутки ══');
  {
    const { контекст, стр, проблемы } = await новаяСтраница(браузер, база, { ширина: 360, высота: 640 });
    const п = помощники(стр, проблемы, '360');
    await стр.goto(адрес('#/names'));
    await п.экран('экран-имена', '#/names');
    await п.э('имена-строка-99').waitFor({ timeout: 15000 });
    await п.безГоризонтальнойПрокрутки('#/names');
    await стр.goto(адрес('#/names/item?n=84'));
    await п.экран('экран-имя', '#/names/item?n=84');
    await п.безГоризонтальнойПрокрутки('имя № 84 (два слова)');
    await п.безПроблем('360: нет ошибок');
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
    const н = await именаСквозной(браузер, сервер.адрес);
    console.log(`\nOK: «99 имён Аллаха» — ${н} проверок`);
  } catch (е) {
    console.error('\n' + (е?.stack ?? е));
    process.exitCode = 1;
  } finally {
    await браузер.close();
    await сервер.закрыть();
  }
}
