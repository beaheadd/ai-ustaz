#!/usr/bin/env node
/**
 * Тест таблицы времени намаза на месяц (без браузера и без сети): node scripts/test-prayer-month.mjs (входит в
 * npm run test:prayer). Владелец 02.12.2026: «Да делай месячную таблицу!».
 *   prayer/month.ts  — месяцы из 28/29/30/31 дня (и 2000, 2100), сдвиг через год, разбор n=ГГГГММ адреса;
 *   месяцНамаза      — время каждой строки = prayer/official.ts временаМеста (та же функция, что у карточки и недели —
 *                      prayer/hooks.ts; здесь же проверяется, что hooks.ts и экран месяца берут время только через неё);
 *                      официальная таблица ДУМК: строки = таблица минута в минуту, границы месяцев (1 января — день 0,
 *                      31 декабря — день 364), декабрь → январь: таблицы следующего года нет — расчёт и подпись «Расчёт
 *                      по методу ДУМК (±1 мин)», есть — снова таблица; шафиитский аср — расчёт (как у экрана дня);
 *                      пояса без летнего времени (Алматы Etc/GMT-5, Ташкент) — смещение 300 во всех днях, фаджр в своём
 *                      дне; пояс с летним временем (Нью-Йорк, март) — чч_мм по смещению момента; полярный день — «—»;
 *                      результат не зависит от пояса телефона (дочерние процессы с TZ=…);
 *   хиджры нет       — решение владельца (prayer/day.ts: «хиджру не показываем (до дат ДУМК)»; ведущий 02.12.2026):
 *                      month.ts и экран не берут qada/hijri.ts и не пишут «хиджра»;
 *   названия месяцев — «Декабрь 2026», «Aralık 2026» и др.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
await (await import('./node-tables.mjs')).установитьТаблицыЯзыков();
const month = await import('../src/prayer/month.ts');
const { временаДня, КЛЮЧИ_ВРЕМЁН } = await import('../src/prayer/times.ts');
const { чч_мм, деньРК, смещениеПояса } = await import('../src/prayer/day.ts');
const official = await import('../src/prayer/official.ts');
const { методСтраны, подписьМетода } = await import('../src/prayer/methods.ts');
const places = await import('../src/prayer/places.ts');

const МЕСТА = [
  ...places.разобратьМеста(JSON.parse(fs.readFileSync(path.join(корень, 'src', 'prayer', 'places-kz.json'), 'utf8'))),
  ...places.разобратьМеста(JSON.parse(fs.readFileSync(path.join(корень, 'src', 'prayer', 'places-uz.json'), 'utf8'))),
];
const место = (id) => МЕСТА.find((м) => м.id === id);
const ТАБЛИЦЫ = JSON.parse(fs.readFileSync(path.join(корень, 'scripts', 'fixtures', 'prayer-official-tables.json'), 'utf8'));
/** Ответ сервера (server/prayer.py) из сжатой фикстуры; год — можно подменить (таблица «следующего года»). */
function ответСервера(src, id, год = ТАБЛИЦЫ.год) {
  const запись = (src === 'dumk' ? ТАБЛИЦЫ.kz : ТАБЛИЦЫ.uz)[id];
  const дни = запись.дни.split(' ').map((д) => [0, 4, 8, 12, 16, 20].map((i) => д.slice(i, i + 2) + ':' + д.slice(i + 2, i + 4)));
  return { src, place: id, year: год, start: `${год}-01-01`, offset: 300, days: дни, point: запись.точка, method: запись.метод, updated: '2026-11-20', checked: '2026-11-20', sha: 'c'.repeat(64) };
}
/** «Телефон»: какие таблицы уже лежат (как officialStore.ts таблицаОфициальная — без запросов). */
function телефон(...таблицы) {
  const запросы = [];
  const взять = (src, id, год) => {
    запросы.push(`${src}:${id}:${год}`);
    return таблицы.find((т) => т.src === src && т.id === id && т.год === год) ?? null;
  };
  return { взять, запросы };
}
const almaty2026 = official.разобратьТаблицу(ответСервера('dumk', 'almaty'), 'dumk', 'almaty', 2026);
const almaty2027 = official.разобратьТаблицу(ответСервера('dumk', 'almaty', 2027), 'dumk', 'almaty', 2027);
const toshkent2026 = official.разобратьТаблицу(ответСервера('umuz', 'toshkent'), 'umuz', 'toshkent', 2026);
assert.ok(almaty2026 && almaty2027 && toshkent2026, 'фикстуры таблиц разобрались');

// Дочерний режим: месяц как JSON (проверка независимости от пояса телефона).
if (process.argv[2] === '--вывод') {
  const { взять } = телефон(almaty2026);
  const итог = ['2026-02', '2026-03', '2026-12', '2027-01'].map((м) => [
    month.месяцНамаза(место('almaty'), м, 'hanafi', взять),
    month.месяцНамаза({ ...место('almaty'), id: undefined }, м, 'hanafi', взять),
    month.месяцНамаза({ широта: 40.7128, долгота: -74.006, страна: 'US' }, м, 'hanafi', взять),
  ]);
  process.stdout.write(JSON.stringify(итог));
  process.exit(0);
}

let проверок = 0;
function тест(имя, ф) {
  ф();
  проверок += 1;
  console.log('  ✓ ' + имя);
}
const равныВремена = (а, б) => а && б && а.день === б.день && КЛЮЧИ_ВРЕМЁН.every((к) => а[к] === б[к]);

console.log('month — дни месяца и адрес');
тест('28/29/30/31 день: 2026-02 → 28, 2028-02 → 29, 2000-02 → 29, 2100-02 → 28, апрель и ноябрь → 30, декабрь → 31', () => {
  const ждём = { '2026-02': 28, '2028-02': 29, '2000-02': 29, '2100-02': 28, '2026-04': 30, '2026-11': 30, '2026-12': 31, '2027-01': 31 };
  for (const [м, н] of Object.entries(ждём)) {
    assert.equal(month.днейВМесяце(м), н, м);
    const дни = month.дниМесяца(м);
    assert.equal(дни.length, н, м);
    assert.equal(дни[0], `${м}-01`);
    assert.equal(дни[н - 1], `${м}-${String(н).padStart(2, '0')}`);
    assert.equal(new Set(дни).size, н);
  }
});
тест('сдвиг месяца через год: 2026-12 +1 → 2027-01, 2027-01 −1 → 2026-12, 2026-12 −12 → 2025-12, +25 → 2029-01', () => {
  assert.equal(month.сдвигМесяца('2026-12', 1), '2027-01');
  assert.equal(month.сдвигМесяца('2027-01', -1), '2026-12');
  assert.equal(month.сдвигМесяца('2026-12', -12), '2025-12');
  assert.equal(month.сдвигМесяца('2026-12', 25), '2029-01');
  assert.throws(() => month.сдвигМесяца('2026-13', 1));
});
тест('n адреса: 202612 → 2026-12 и обратно; 202613, 202600, 199912, 210101, дробь, строка — null', () => {
  assert.equal(month.месяцИзЧисла(202612), '2026-12');
  assert.equal(month.месяцИзЧисла(200001), '2000-01');
  assert.equal(month.месяцИзЧисла(210012), '2100-12');
  assert.equal(month.числоМесяца('2027-01'), 202701);
  for (const н of [202613, 202600, 199912, 210101, 2026.5, undefined, null, '202612']) assert.equal(month.месяцИзЧисла(н), null, String(н));
});

console.log('месяцНамаза — то же время, что у экрана дня');
тест('Алматы, декабрь 2026, таблица ДУМК на телефоне: 31 строка, все из таблицы, = временаМеста и = строки таблицы ЧЧ:ММ', () => {
  const т = телефон(almaty2026);
  const м = month.месяцНамаза(место('almaty'), '2026-12', 'hanafi', т.взять);
  assert.equal(м.строки.length, 31);
  assert.equal(м.расчётом, 0);
  assert.deepEqual(м.официальный, { src: 'dumk', обновлено: '2026-11-20', точка: almaty2026.точка, метод: 'table' });
  const ответ = ответСервера('dumk', 'almaty');
  for (const с of м.строки) {
    const день = official.временаМеста(место('almaty'), с.день, 'hanafi', т.взять);
    assert.ok(равныВремена(с.времена, день.времена), с.день);
    assert.deepEqual(с.источник, день.источник);
    const номер = Math.round((Date.parse(с.день) - Date.parse('2026-01-01')) / 86_400_000);
    assert.deepEqual(КЛЮЧИ_ВРЕМЁН.map((к) => чч_мм(с.времена[к], место('almaty').пояс)), ответ.days[номер], с.день);
  }
  assert.ok(т.запросы.every((з) => з === 'dumk:almaty:2026'), 'спрашивали только таблицу 2026 года (с телефона)');
});
тест('границы года в таблице: 1 января — день 0, 28 февраля 2026 — последний день февраля, 31 декабря — день 364', () => {
  const т = телефон(almaty2026);
  const ответ = ответСервера('dumk', 'almaty');
  const янв = month.месяцНамаза(место('almaty'), '2026-01', 'hanafi', т.взять);
  const фев = month.месяцНамаза(место('almaty'), '2026-02', 'hanafi', т.взять);
  const дек = month.месяцНамаза(место('almaty'), '2026-12', 'hanafi', т.взять);
  const чм = (с) => КЛЮЧИ_ВРЕМЁН.map((к) => чч_мм(с.времена[к], 'Etc/GMT-5'));
  assert.deepEqual(чм(янв.строки[0]), ответ.days[0]);
  assert.equal(фев.строки.length, 28);
  assert.deepEqual(чм(фев.строки[27]), ответ.days[58]);
  assert.deepEqual(чм(дек.строки[30]), ответ.days[364]);
  assert.ok(фев.строки.every((с) => с.источник?.src === 'dumk'));
});
тест('декабрь → январь: таблицы 2027 на телефоне нет — весь январь расчётом, подпись «Расчёт по методу ДУМК (±1 мин)»', () => {
  const т = телефон(almaty2026);
  const м = month.месяцНамаза(место('almaty'), '2027-01', 'hanafi', т.взять);
  assert.equal(м.строки.length, 31);
  assert.equal(м.официальный, null);
  assert.equal(м.расчётом, 31);
  for (const с of м.строки) {
    assert.equal(с.источник, null);
    assert.ok(равныВремена(с.времена, временаДня(место('almaty'), с.день, { страна: 'KZ', мазхаб: 'hanafi' })), с.день);
  }
  assert.equal(подписьМетода(методСтраны('KZ'), 'ru'), 'Расчёт по методу ДУМК (±1 мин)');
  assert.deepEqual([...new Set(т.запросы)], ['dumk:almaty:2027'], 'спросили только у телефона таблицу 2027 (сети нет в модуле вовсе)');
});
тест('декабрь → январь: таблица 2027 уже на телефоне — январь из неё', () => {
  const т = телефон(almaty2026, almaty2027);
  const м = month.месяцНамаза(место('almaty'), '2027-01', 'hanafi', т.взять);
  assert.equal(м.расчётом, 0);
  assert.equal(м.официальный?.src, 'dumk');
  assert.ok(м.строки.every((с) => равныВремена(с.времена, official.временаИзТаблицы(almaty2027, с.день))));
});
тест('шафиитский аср — расчёт (таблицы ведомств ханафитские), как у экрана дня; аср раньше ханафитского', () => {
  const т = телефон(almaty2026);
  const ш = month.месяцНамаза(место('almaty'), '2026-12', 'shafi', т.взять);
  const х = month.месяцНамаза(место('almaty'), '2026-12', 'hanafi', т.взять);
  assert.equal(ш.официальный, null);
  assert.equal(ш.расчётом, 31);
  assert.ok(ш.строки.every((с, i) => с.времена.asr < х.строки[i].времена.asr));
  assert.ok(ш.строки.every((с) => равныВремена(с.времена, временаДня(место('almaty'), с.день, { страна: 'KZ', мазхаб: 'shafi' }))));
});
тест('пояса без летнего времени: Алматы (Etc/GMT-5) и Ташкент (Asia/Tashkent, таблица УМУз) — смещение 300 каждый день, фаджр в своём дне', () => {
  for (const [id, т, src] of [['almaty', almaty2026, 'dumk'], ['toshkent', toshkent2026, 'umuz']]) {
    const м0 = место(id);
    for (const мес of ['2026-03', '2026-06', '2026-10', '2026-12']) {
      const м = month.месяцНамаза(м0, мес, 'hanafi', телефон(т).взять);
      assert.ok(м.строки.every((с) => с.источник?.src === src), `${id} ${мес}: из таблицы`);
      for (const с of м.строки) {
        for (const к of КЛЮЧИ_ВРЕМЁН) assert.equal(смещениеПояса(м0.пояс, с.времена[к]), 300, `${id} ${с.день} ${к}`);
        assert.equal(деньРК(с.времена.fajr, м0.пояс), с.день, `${id} ${с.день}: фаджр в своём дне`);
        assert.equal(с.времена.fajr % 60_000, 0, 'ровно на минуте');
      }
    }
  }
});
тест('пояс с летним временем (Нью-Йорк, март 2026): строки = расчёт; после 8 марта магриб по часам места на ≈ час позже', () => {
  const нй = { широта: 40.7128, долгота: -74.006, страна: 'US', пояс: 'America/New_York' };
  const м = month.месяцНамаза(нй, '2026-03', 'hanafi', телефон().взять);
  assert.equal(м.строки.length, 31);
  assert.ok(м.строки.every((с) => равныВремена(с.времена, временаДня(нй, с.день, { страна: 'US', мазхаб: 'hanafi' }))));
  const минуты = (с) => { const [ч, мм] = чч_мм(с.времена.maghrib, нй.пояс).split(':').map(Number); return ч * 60 + мм; };
  const до = минуты(м.строки[6]); // 7 марта, EST
  const после = минуты(м.строки[7]); // 8 марта, EDT
  assert.ok(после - до >= 55 && после - до <= 65, `магриб 7→8 марта: ${до} → ${после}`);
  assert.equal(смещениеПояса(нй.пояс, м.строки[6].времена.maghrib), -300);
  assert.equal(смещениеПояса(нй.пояс, м.строки[7].времена.maghrib), -240);
});
тест('полярный день (Тромсё, июнь): строки без времени (null — «—»), месяц не падает', () => {
  const тромсё = { широта: 69.6492, долгота: 18.9553, страна: 'NO', пояс: 'Europe/Oslo' };
  const м = month.месяцНамаза(тромсё, '2026-06', 'hanafi', телефон().взять);
  assert.equal(м.строки.length, 30);
  assert.ok(м.строки.some((с) => с.времена === null), 'есть дни без времени');
});
тест('результат не зависит от пояса телефона (TZ=Pacific/Kiritimati, America/Los_Angeles, Asia/Almaty)', () => {
  const снимки = ['Pacific/Kiritimati', 'America/Los_Angeles', 'Asia/Almaty'].map((tz) =>
    execFileSync(process.execPath, ['--disable-warning=MODULE_TYPELESS_PACKAGE_JSON', fileURLToPath(import.meta.url), '--вывод'], { env: { ...process.env, TZ: tz }, maxBuffer: 64 * 1024 * 1024 }).toString(),
  );
  assert.equal(снимки[0], снимки[1]);
  assert.equal(снимки[0], снимки[2]);
});
тест('экран дня и экран месяца берут время одной функцией (hooks.ts и PrayerMonthScreen → official.ts временаМеста)', () => {
  const hooks = fs.readFileSync(path.join(корень, 'src', 'prayer', 'hooks.ts'), 'utf8');
  const экран = fs.readFileSync(path.join(корень, 'src', 'screens', 'PrayerMonthScreen.tsx'), 'utf8');
  const мес = fs.readFileSync(path.join(корень, 'src', 'prayer', 'month.ts'), 'utf8');
  assert.match(hooks, /return временаМеста\(место, день, мазхаб, таблицаОфициальная, расчётКэш\)\?\.времена \?\? null;/);
  assert.match(мес, /const в = временаМеста\(место, день, мазхаб, взять\);/);
  assert.match(экран, /месяцНамаза\(место, месяц, мазхаб, таблицаОфициальная\)/);
  assert.doesNotMatch(экран, /подготовитьОфициальное|fetch\(/, 'экран месяца не ходит на сервер');
  assert.doesNotMatch(мес, /fetch\(|from '\.\/officialStore/, 'month.ts без сети и без хранилища');
});

console.log('хиджры нет и названия');
тест('хиджры нет (владелец, prayer/day.ts: «хиджру не показываем (до дат ДУМК)»): ни в month.ts, ни на экране, ни в строке', () => {
  const экран = fs.readFileSync(path.join(корень, 'src', 'screens', 'PrayerMonthScreen.tsx'), 'utf8');
  const мес = fs.readFileSync(path.join(корень, 'src', 'prayer', 'month.ts'), 'utf8');
  for (const [имя, код] of [['month.ts', мес], ['PrayerMonthScreen.tsx', экран]]) {
    assert.doesNotMatch(код, /from '[^']*qada\/hijri/, `${имя} не берёт qada/hijri.ts`);
    assert.doesNotMatch(код.replace(/\/\*[\s\S]*?\*\//g, ''), /хиджр|hijri|islamic/i, `${имя}: хиджры нет (вне комментариев)`);
  }
  const дек = month.месяцНамаза(место('almaty'), '2026-12', 'hanafi', телефон().взять);
  assert.ok(дек.строки.every((с) => !('хиджра' in с)) && !('хиджра' in дек), 'в данных месяца нет хиджры');
});
тест('название месяца: «Декабрь 2026», «Желтоқсан 2026», «Dekabr 2026», «December 2026», «ديسمبر 2026», «Aralık 2026»', () => {
  assert.equal(month.названиеМесяца('2026-12', 'ru'), 'Декабрь 2026');
  assert.equal(month.названиеМесяца('2026-12', 'kk'), 'Желтоқсан 2026');
  assert.equal(month.названиеМесяца('2026-12', 'uz'), 'Dekabr 2026');
  assert.equal(month.названиеМесяца('2026-12', 'en'), 'December 2026');
  assert.equal(month.названиеМесяца('2026-12', 'ar'), 'ديسمبر 2026');
  assert.equal(month.названиеМесяца('2026-12', 'tr'), 'Aralık 2026');
  assert.equal(month.названиеМесяца('2027-01', 'ur'), 'جنوری 2027');
  assert.equal(month.названиеМесяца('2027-01', 'bn'), 'জানুয়ারি 2027');
  // 03.12.2026: ky, tt, az — «Январь 2027», «Гыйнвар 2027», «Yanvar 2027»; zh — шаблон «{год}年{месяц}».
  assert.equal(month.названиеМесяца('2027-01', 'ky'), 'Январь 2027');
  assert.equal(month.названиеМесяца('2027-01', 'tt'), 'Гыйнвар 2027');
  assert.equal(month.названиеМесяца('2027-01', 'az'), 'Yanvar 2027');
  assert.equal(month.названиеМесяца('2026-12', 'zh'), '2026年12月');
});

console.log(`OK: таблица на месяц — ${проверок} проверок`);
