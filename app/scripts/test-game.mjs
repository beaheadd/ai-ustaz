#!/usr/bin/env node
/**
 * Викторина и конкурс приглашений — чистые функции приложения (без браузера): node scripts/test-game.mjs (npm run test:game)
 *   game/refLogic.ts — учёт приглашения на устройстве приглашённого: новое устройство + код → визит; токен → ждём другого
 *     дня по Алматы → «вернулся»; засчитано или окончательный отказ — больше не шлём; нет сети — повтор; same_day/day_cap — ждём;
 *   game/core.ts — полоса времени, секунды, вариант (строка или {t, ar}), призы на языке, период подписью, ссылка ?r=,
 *     ник локально (длина и знаки; остальное — server/nick.py).
 * Владелец 29.11.2026: «Должны быть соревнования… вопросы по исламу… список лидеров… у каждого будет своя ссылка».
 * Серверная часть (очки, раунд, лимиты, засчитывание, фильтр ников) — server/tests/test_quiz.py, test_referral.py.
 */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const р = await import('../src/game/refLogic.ts');
const к = await import('../src/game/core.ts');

const await_fs = (await import('node:fs')).default;
let проверок = 0;
function тест(имя, ф) {
  ф();
  проверок += 1;
  console.log('  ✓ ' + имя);
}

console.log('приглашение на устройстве приглашённого');
тест('день по Алматы (UTC+5): 29.11 19:30 UTC — уже 30.11', () => {
  assert.equal(р.деньАлматы(Date.UTC(2026, 10, 29, 18, 59)), '2026-11-29');
  assert.equal(р.деньАлматы(Date.UTC(2026, 10, 29, 19, 0)), '2026-11-30');
});
тест('учёт начинается только на новом устройстве с кодом', () => {
  assert.deepEqual(р.начатьУчёт(null, { код: 'abc234', новое: true }, '2026-11-29'), { к: 'abc234', д: '2026-11-29' });
  assert.equal(р.начатьУчёт(null, { код: 'abc234', новое: false }, '2026-11-29'), null, 'устройство уже открывало AI Ustaz');
  assert.equal(р.начатьУчёт(null, { код: null, новое: true }, '2026-11-29'), null, 'без кода');
  const был = { к: 'abc234', д: '2026-11-20', т: 'x'.repeat(32) };
  assert.equal(р.начатьУчёт(был, { код: 'zzz999', новое: true }, '2026-11-29'), был, 'чужая вторая ссылка не перебивает первую');
});
тест('шаги: визит → (тот же день — ничего) → возврат на другой день → готово', () => {
  const у = { к: 'abc234', д: '2026-11-29' };
  assert.equal(р.шагУчёта(у, '2026-11-29'), 'визит');
  const после = р.послеВизита(у, { ок: true, токен: 'T'.repeat(32) }, '2026-11-29');
  assert.deepEqual(после, { к: 'abc234', д: '2026-11-29', т: 'T'.repeat(32) });
  assert.equal(р.шагУчёта(после, '2026-11-29'), 'ничего', 'в тот же день не засчитываем');
  assert.equal(р.шагУчёта(после, '2026-11-30'), 'возврат');
  const готово = р.послеВозврата(после, { ок: true, засчитано: true });
  assert.equal(готово.готово, true);
  assert.equal(р.шагУчёта(готово, '2026-12-05'), 'ничего');
});
тест('отказы визита (seen, code, self, banned) — больше не шлём; нет сети — повторим', () => {
  const у = { к: 'abc234', д: '2026-11-29' };
  for (const причина of ['seen', 'code', 'self', 'banned']) assert.equal(р.послеВизита(у, { ок: false, причина }, '2026-11-29').готово, true, причина);
  assert.equal(р.послеВизита(у, null, '2026-11-29'), у);
  assert.equal(р.шагУчёта(у, '2026-11-30'), 'визит', 'визит не дошёл — шлём при следующем открытии');
});
тест('возврат: same_day и day_cap — ждём; already, unknown, late, self — готово; нет сети — повтор', () => {
  const у = { к: 'abc234', д: '2026-11-29', т: 'T'.repeat(32) };
  assert.equal(р.послеВозврата(у, { ок: true, засчитано: false, причина: 'same_day' }), у);
  assert.equal(р.послеВозврата(у, { ок: true, засчитано: false, причина: 'day_cap' }), у);
  for (const причина of ['already', 'unknown', 'late', 'self']) assert.equal(р.послеВозврата(у, { ок: true, засчитано: false, причина }).готово, true, причина);
  assert.equal(р.послеВозврата(у, null), у);
});

console.log('экраны: чистые функции');
тест('полоса времени и секунды', () => {
  assert.equal(к.доляВремени(0, 15), 1);
  assert.equal(к.доляВремени(7500, 15), 0.5);
  assert.equal(к.доляВремени(20000, 15), 0);
  assert.equal(к.секундОсталось(0, 15), 15);
  assert.equal(к.секундОсталось(14001, 15), 1);
  assert.equal(к.секундОсталось(15000, 15), 0);
});
тест('вариант: число строкой и имя суры {t, ar}', () => {
  assert.deepEqual(к.текстВарианта('286'), { текст: '286', арабский: null });
  assert.deepEqual(к.текстВарианта({ t: 'аль-Бакара', ar: 'البقرة' }), { текст: 'аль-Бакара', арабский: 'البقرة' });
  assert.deepEqual(к.текстВарианта({ ar: 'البقرة' }), { текст: null, арабский: 'البقرة' });
});
тест('призы на языке: свой → ru → en → любой; пусто — null', () => {
  assert.equal(к.призыНаЯзыке({ ru: 'Книга', kk: 'Кітап' }, 'kk'), 'Кітап');
  assert.equal(к.призыНаЯзыке({ ru: 'Книга' }, 'tr'), 'Книга');
  assert.equal(к.призыНаЯзыке({ en: 'Book' }, 'kk'), 'Book');
  assert.equal(к.призыНаЯзыке({ ur: 'کتاب' }, 'kk'), 'کتاب');
  assert.equal(к.призыНаЯзыке({}, 'ru'), null);
  assert.equal(к.призыНаЯзыке({ ru: '  ' }, 'ru'), null);
});
тест('период подписью: месяц и переход года', () => {
  const м = к.периодПодписью('2026-11-01', '2026-11-30', 'ru-RU');
  assert.ok(/1/.test(м) && /30/.test(м) && /2026/.test(м), м);
  const г = к.периодПодписью('2026-12-15', '2027-01-15', 'en-US');
  assert.ok(/2026/.test(г) && /2027/.test(г), г);
});
тест('ссылка ?r= — только своя форма, иначе адрес сайта', () => {
  assert.equal(к.ссылкаСКодом('https://aiustaz.pro/?r=abc234'), 'https://aiustaz.pro/?r=abc234');
  assert.equal(к.ссылкаСКодом('https://evil.example/?r=abc234'), 'https://aiustaz.pro/');
  assert.equal(к.ссылкаСКодом('https://aiustaz.pro/?r=ABC'), 'https://aiustaz.pro/');
  assert.equal(к.ссылкаСКодом(null), 'https://aiustaz.pro/');
});
тест('ник локально: длина и знаки (грубые слова — на сервере)', () => {
  assert.equal(к.никЛокально('Абдулла'), null);
  assert.equal(к.никЛокально('Brat_95'), null);
  assert.equal(к.никЛокально('Нұрлан 2026'), null);
  assert.equal(к.никЛокально('ab'), 'nick_len');
  assert.equal(к.никЛокально('x'.repeat(21)), 'nick_len');
  assert.equal(к.никЛокально('a@b.kz'), 'nick_chars');
  assert.equal(к.никЛокально('12345'), 'nick_chars');
});

тест('цена ответа (показ; считает сервер): база × скорость × серия, ×1,0 в первую секунду → ×0,3 к концу', () => {
  assert.equal(к.ценаОтвета(50, 0, 10, 1), 50);
  assert.equal(к.ценаОтвета(100, 1000, 15, 1), 100);
  assert.equal(к.ценаОтвета(100, 8000, 15, 1), 65);
  assert.equal(к.ценаОтвета(200, 20000, 20, 1), 60);
  assert.equal(к.ценаОтвета(100, 500, 15, 1.5), 150);
  assert.equal(к.ценаОтвета(50, 3000, 10, 1.1), 46);
  for (let мс = 0; мс < 20000; мс += 250) assert.ok(к.ценаОтвета(200, мс, 20, 1) >= к.ценаОтвета(200, мс + 250, 20, 1));
});
тест('множитель подписью: «1,0», «0,85», «1,2» (ru), «0.85» (en)', () => {
  assert.equal(к.множитель(1, 'ru'), '1,0');
  assert.equal(к.множитель(0.85, 'ru'), '0,85');
  assert.equal(к.множитель(1.2, 'kk'), '1,2');
  assert.equal(к.множитель(0.85, 'en'), '0.85');
});

console.log('название: «Состязание», не «викторина»');
тест('страж: «викторин…» нет в видимых строках ru (src, public/*.html) — владелец 29.11.2026: «не викторина… как будто не по-мусульмански»', () => {
  const fs = await_fs;
  const найдено = [];
  // Строковые литералы (разбор компилятором TypeScript): видимая строка — с пробелом или с заглавной буквы; ключи,
  // маршруты и testID — одним словом со строчной ('викторина', 'лидерыВикторины', 'главная-викторина') — их не меняем.
  const ts = createRequire(import.meta.url)('typescript');
  const обойти = (папка) => {
    for (const и of fs.readdirSync(папка, { withFileTypes: true })) {
      const п = папка + '/' + и.name;
      if (и.isDirectory()) обойти(п);
      else if (/\.tsx?$/.test(и.name)) {
        const ф = ts.createSourceFile(п, fs.readFileSync(п, 'utf8'), ts.ScriptTarget.Latest, true, п.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
        const посетить = (у) => {
          if ((ts.isStringLiteral(у) || ts.isNoSubstitutionTemplateLiteral(у) || ts.isJsxText(у)) && /(^|[^а-яё])[Вв]икторин/.test(у.text)
            && (/\s/.test(у.text.trim()) || /^[А-ЯЁ]/.test(у.text.trim()))) найдено.push(п + ': ' + у.text);
          ts.forEachChild(у, посетить);
        };
        посетить(ф);
      }
    }
  };
  обойти(new URL('../src', import.meta.url).pathname);
  for (const имя of ['privacy.html', 'contest.html']) {
    const html = fs.readFileSync(new URL('../public/' + имя, import.meta.url), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
    if (/[Вв]икторин/.test(html)) найдено.push('public/' + имя);
  }
  assert.deepEqual(найдено, []);
});

console.log(`\nВсего проверок: ${проверок} — всё прошло.`);
