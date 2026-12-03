#!/usr/bin/env node
/**
 * Тест виджета «Время намаза» и звука уведомлений iPhone-приложения без iPhone, браузера и сети:
 *   node scripts/test-widget-ios.mjs  (входит в npm run test:notify)
 * Владелец 30.11.2026: «время намаза, чтобы постоянно на экране блокировки выходил, как Sajda» и «уведомление нужно,
 * чтобы пользователь выбрал: либо азан…» (уточнено: «Азан», «Такбир», «Обычный звук»).
 * Мост Capacitor подменён (как в test-notify-ios.mjs) — проверяем, ЧТО уходит в нативный модуль AiUstaz
 * (ios-app/ios/App/App/AiUstazPlugin.swift) и в LocalNotifications:
 *   notify/widget.ts    — JSON для виджета: 30 дней с сегодняшнего по поясу места, 6 времён (секунды UTC = расчёт),
 *                         местное время строкой, названия и подписи на языке приложения, rtl для ar/ur, без координат,
 *                         ключи — как читает PrayerWidgetData.swift; записатьВиджет → AiUstaz.writeWidget({ json }).
 *   notify/localPlan.ts — звукIOS: 'азан' / 'такбир' → запись сборки (только в само время намаза; напоминание заранее —
 *                         обычный звук), 'обычный' и нет записи — обычный звук iOS, 'тихо' — без звука (и напоминание);
 *                         файлыЗвуковIOS — AiUstaz.sounds().
 *   notify/local.ts     — записи из AiUstaz.sounds() попадают в расписание и в проверочное уведомление.
 *   notify/schedule.ts  — поле «звук» в настройках (одно для iPhone, Android и сайта): 'азан' | 'такбир' | 'обычный' |
 *                         'тихо' (по умолчанию и мусор — 'азан', владелец 02.12.2026; звукВыбран — выбор человека не
 *                         меняется; старое 'обычный' без отметки → 'азан'); ЗВУК_СЕРВЕРА; на экране — все 4 (SoundPicker).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { временаДня } = await import('../src/prayer/times.ts');
const { чч_мм, НАЗВАНИЯ } = await import('../src/prayer/day.ts');
await (await import('./node-tables.mjs')).установитьТаблицыЯзыков(); // названия ar/tr/id/ur/bn — из чанков языков
const р = await import('../src/notify/schedule.ts');
const план = await import('../src/notify/localPlan.ts');
const местное = await import('../src/notify/local.ts');
const виджет = await import('../src/notify/widget.ts');

let проверок = 0;
async function тест(имя, тело) {
  await тело();
  проверок += 1;
  console.log('  ✓ ' + имя);
}

const мс = (строка) => Date.parse(строка);
const АЛМАТЫ = { широта: 43.25667, долгота: 76.92861 };
const ПОЯС_АЛМАТЫ = 'Etc/GMT-5';
const времена = (день) => временаДня(АЛМАТЫ, день);

function подменитьМост({ модули = ['LocalNotifications', 'Haptics', 'Share', 'AiUstaz'], ответы = {} } = {}) {
  const вызовы = [];
  globalThis.Capacitor = {
    isNativePlatform: () => true,
    getPlatform: () => 'ios',
    Plugins: Object.fromEntries(модули.map((м) => [м, {}])),
    nativePromise: async (модуль, метод, параметры) => {
      вызовы.push({ модуль, метод, параметры });
      const о = ответы[`${модуль}.${метод}`];
      if (typeof о === 'function') return о(параметры);
      return о ?? {};
    },
    addListener: () => ({ remove: async () => undefined }),
  };
  return { вызовы };
}

await тест('виджет: 30 дней с сегодняшнего по поясу места, 6 времён = расчёт (секунды UTC), местное время строкой', () => {
  const сейчас = мс('2026-11-30T23:30:00+05:00'); // после иши — виджет сам покажет завтрашний день
  const д = виджет.данныеВиджета({ сейчас, времена, пояс: ПОЯС_АЛМАТЫ, язык: 'ru', город: 'Алматы' });
  assert.equal(д.v, 1);
  assert.equal(д.days.length, 30);
  assert.equal(д.days[0].d, '2026-11-30', 'первый день — сегодня по поясу места');
  assert.equal(д.days[29].d, '2026-12-29');
  for (const день of д.days) {
    const в = времена(день.d);
    assert.deepEqual(день.t, ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'].map((к) => Math.round(в[к] / 1000)), день.d);
    assert.deepEqual(день.hm, ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'].map((к) => чч_мм(в[к], ПОЯС_АЛМАТЫ)));
    assert.ok(день.hm.every((ч) => /^\d\d:\d\d$/.test(ч)));
    assert.deepEqual([...день.t].sort((а, б) => а - б), день.t, 'времена дня по возрастанию');
  }
  assert.deepEqual(Object.keys(д).sort(), ['city', 'days', 'labels', 'lang', 'names', 'rtl', 'v']);
  assert.deepEqual(Object.keys(д.labels).sort(), ['next', 'open', 'title']);
  assert.equal(д.city, 'Алматы');
  const json = JSON.stringify(д);
  assert.ok(json.length < 256_000 / 4, `JSON маленький: ${json.length} байт (предел модуля 256 КБ)`);
  assert.ok(!/43\.2|76\.9|lat|lon|широт|долгот/i.test(json), 'координат нет');
});

await тест('виджет: названия и подписи на языке приложения (8 языков), ar/ur — справа налево', () => {
  const сейчас = мс('2026-11-30T12:00:00+05:00');
  const ожидаемо = {
    ru: ['Время намаза', 'Следующий намаз', 'Аср'],
    kk: ['Намаз уақыты', 'Келесі намаз', 'Екінті'],
    uz: ['Namoz vaqti', 'Keyingi namoz', 'Asr'],
    en: ['Prayer times', 'Next prayer', 'Asr'],
    ar: ['مواقيت الصلاة', 'الصلاة القادمة', 'العصر'],
    tr: ['Namaz vakitleri', 'Sıradaki namaz', 'İkindi'],
    id: ['Waktu salat', 'Salat berikutnya', 'Asar'],
    ur: ['نماز کے اوقات', 'اگلی نماز', 'عصر'],
    bn: ['নামাজের সময়', 'পরবর্তী নামাজ', 'আসর'],
    // ky, tt, az, zh (владелец 03.12.2026) — названия намазов из таблиц их чанков.
    ky: ['Намаз убактысы', 'Кийинки намаз', 'Аср'],
    tt: ['Намаз вакытлары', 'Киләсе намаз', 'Икенде'],
    az: ['Namaz vaxtları', 'Növbəti namaz', 'Əsr'],
    zh: ['礼拜时间', '下一次礼拜', '晡礼'],
  };
  for (const [я, [заголовок, следующий, аср]] of Object.entries(ожидаемо)) {
    const д = виджет.данныеВиджета({ сейчас, времена, пояс: ПОЯС_АЛМАТЫ, язык: я, город: 'X', дней: 2 });
    assert.equal(д.lang, я);
    assert.equal(д.labels.title, заголовок, я);
    assert.equal(д.labels.next, следующий, я);
    assert.equal(д.labels.open, план.ТЕКСТЫ_УВЕДОМЛЕНИЙ[я].обновить, `${я}: «Откройте AI Ustaz…» — как тихое уведомление`);
    assert.equal(д.names.asr, аср, я);
    assert.deepEqual(д.names, Object.fromEntries(['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'].map((к) => [к, НАЗВАНИЯ[к][я]])), `${я}: как на экране намаза`);
    assert.equal(д.rtl, я === 'ar' || я === 'ur', я);
  }
  assert.equal(виджет.данныеВиджета({ сейчас, времена, пояс: ПОЯС_АЛМАТЫ, язык: 'xx', город: 'X', дней: 1 }).lang, 'ru', 'неизвестный язык — ru');
});

await тест('виджет: другой пояс (Нью-Йорк, летнее время), день без времени и ошибка расчёта — пропускаются', () => {
  const пояс = 'America/New_York';
  const нью = (день) => временаДня({ широта: 40.71, долгота: -74.01 }, день, { страна: 'US', мазхаб: 'hanafi' });
  const д = виджет.данныеВиджета({ сейчас: мс('2026-10-29T22:00:00-04:00'), времена: нью, пояс, язык: 'en', город: 'New York' });
  assert.equal(д.days[0].d, '2026-10-29');
  const ноябрь = д.days.find((х) => х.d === '2026-11-02');
  assert.equal(ноябрь.hm[2], чч_мм(нью('2026-11-02').dhuhr, пояс), 'после перехода на зимнее время — местное время места');
  const сДырами = виджет.данныеВиджета({
    сейчас: мс('2026-11-30T12:00:00+05:00'),
    времена: (день) => (день.endsWith('-02') ? null : день.endsWith('-03') ? (() => { throw new Error('нет таблицы'); })() : времена(день)),
    пояс: ПОЯС_АЛМАТЫ,
    язык: 'ru',
    город: 'Алматы',
    дней: 5,
  });
  assert.deepEqual(сДырами.days.map((х) => х.d), ['2026-11-30', '2026-12-01', '2026-12-04']);
});

await тест('записатьВиджет: AiUstaz.writeWidget({ json }) — та же строка; без модуля и при отказе — без исключений', async () => {
  const д = виджет.данныеВиджета({ сейчас: мс('2026-11-30T12:00:00+05:00'), времена, пояс: ПОЯС_АЛМАТЫ, язык: 'kk', город: 'Алматы' });
  delete globalThis.Capacitor;
  assert.equal(await виджет.записатьВиджет(д), 'нет-модуля', 'браузер');
  let м = подменитьМост({ модули: ['LocalNotifications'] });
  assert.equal(await виджет.записатьВиджет(д), 'нет-модуля', 'старая сборка 1.0.0/1.0.1 без AiUstaz');
  assert.equal(м.вызовы.length, 0);
  м = подменитьМост();
  assert.equal(await виджет.записатьВиджет(д), 'записано');
  assert.equal(м.вызовы.length, 1);
  assert.equal(м.вызовы[0].модуль, 'AiUstaz');
  assert.equal(м.вызовы[0].метод, 'writeWidget');
  assert.deepEqual(Object.keys(м.вызовы[0].параметры), ['json']);
  assert.deepEqual(JSON.parse(м.вызовы[0].параметры.json), д);
  assert.equal(JSON.parse(м.вызовы[0].параметры.json).names.fajr, 'Таң');
  подменитьМост({ ответы: { 'AiUstaz.writeWidget': () => Promise.reject(new Error('no-group')) } });
  assert.equal(await виджет.записатьВиджет(д), 'ошибка');
  assert.equal(await виджет.записатьВиджет({ ...д, days: [] }), 'ошибка', 'пустое расписание не пишем');
  delete globalThis.Capacitor;
});

await тест('файл виджета = то, что читает Swift (PrayerWidgetData.swift): ключи, версия, группа и имя файла', () => {
  const swift = fs.readFileSync(path.join(корень, '..', 'ios-app', 'ios', 'App', 'PrayerWidget', 'PrayerWidgetData.swift'), 'utf8');
  const модуль = fs.readFileSync(path.join(корень, '..', 'ios-app', 'ios', 'App', 'App', 'AiUstazPlugin.swift'), 'utf8');
  for (const ключ of ['v', 'lang', 'rtl', 'city', 'names', 'labels', 'days', 'title', 'next', 'open', 'd', 't', 'hm'])
    assert.match(swift, new RegExp(`let ${ключ}: `), `Swift читает «${ключ}»`);
  assert.match(swift, /static let ключи = \["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"\]/);
  assert.match(swift, /д\.v == 1/, 'версия 1');
  assert.equal(виджет.ВЕРСИЯ_ВИДЖЕТА, 1);
  assert.deepEqual(виджет.ПОРЯДОК_ВИДЖЕТА, ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha']);
  for (const т of [swift, модуль]) {
    assert.ok(т.includes('"group.pro.aiustaz.app"') && т.includes('"prayer-widget.v1.json"'));
  }
  assert.match(модуль, /пределБайт = 256_000/);
});

await тест('звук: «Азан» и «Такбир» — записи сборки, только в само время намаза; «Обычный звук» и нет записи — системный', () => {
  const файлы = { azan: 'namaz-azan.caf', takbir: 'namaz-takbir.caf' };
  assert.equal(план.звукIOS('азан', файлы), 'namaz-azan.caf');
  assert.equal(план.звукIOS('такбир', файлы), 'namaz-takbir.caf');
  assert.equal(план.звукIOS('обычный', файлы), план.ЗВУК);
  assert.equal(план.звукIOS('азан', { takbir: 'namaz-takbir.caf' }), план.ЗВУК, 'записи азана в сборке нет — обычный звук');
  assert.equal(план.звукIOS('такбир', {}), план.ЗВУК, 'старая сборка / записи нет — обычный звук');
  assert.equal(план.звукIOS(undefined), план.ЗВУК);
  assert.equal(план.звукIOS('тихо', файлы), '', '«Тихо» — без поля sound');
  const сейчас = мс('2026-11-20T09:00:00+05:00');
  const п = р.собратьРасписание({ сейчас, времена, намазы: р.НАМАЗЫ_ПО_УМОЛЧАНИЮ, заранее: 10 });
  for (const [звук, файл] of [['азан', 'namaz-azan.caf'], ['такбир', 'namaz-takbir.caf'], ['обычный', 'default'], ['тихо', '']]) {
    const у = план.планIOS({ пункты: п, язык: 'ru', город: 'Алматы', звук, файлы });
    assert.equal(у.length, 64);
    assert.ok(у.filter((х) => х.kind === 'prayer').every((х) => х.sound === файл), `${звук}: время намаза — ${файл}`);
    assert.ok(у.filter((х) => х.kind === 'soon').every((х) => х.sound === (звук === 'тихо' ? '' : 'default')), `${звук}: напоминание заранее — обычный звук (при «Тихо» — тихо)`);
    if (звук === 'тихо') assert.ok(у.every((х) => !('sound' in план.параметрыМоста(х))), '«Тихо»: в мост sound не уходит — iOS без звука');
    assert.equal(у.find((х) => х.kind === 'refresh').sound, undefined, '«обновите» — тихое');
    assert.equal(план.проверочноеIOS('ru', 'Алматы', сейчас, п, звук, файлы).sound, файл, `${звук}: проверочное — выбранным звуком`);
  }
});

await тест('звук: записи из AiUstaz.sounds() → schedule и проверочное; старая сборка и пустые записи — обычный звук', async () => {
  const сейчас = Date.now();
  const п = р.собратьРасписание({ сейчас, времена, намазы: р.НАМАЗЫ_ПО_УМОЛЧАНИЮ, заранее: 0 });
  const намазы = (вызов) => вызов.параметры.notifications.filter((у) => у.extra.kind === 'prayer');
  // Старая сборка без AiUstaz: «default» (как в 1.0.0/1.0.1), даже если выбран азан.
  let м = подменитьМост({ модули: ['LocalNotifications'], ответы: { 'LocalNotifications.checkPermissions': { display: 'granted' } } });
  assert.deepEqual(await план.файлыЗвуковIOS(), {});
  assert.equal(await местное.обновитьЛокально({ язык: 'ru', город: 'Алматы', пункты: п, звук: 'азан' }), 'включено');
  assert.ok(намазы(м.вызовы.find((в) => в.метод === 'schedule')).every((у) => у.sound === 'default'));
  // Сборка 1.0.2 с записями — ответ модуля кэшируется на запуск страницы.
  м = подменитьМост({ ответы: { 'LocalNotifications.checkPermissions': { display: 'granted' }, 'AiUstaz.sounds': { azan: 'namaz-azan.caf', takbir: 'namaz-takbir.caf' } } });
  assert.equal(await местное.обновитьЛокально({ язык: 'ru', город: 'Алматы', пункты: п, звук: 'такбир' }), 'включено');
  assert.ok(намазы(м.вызовы.find((в) => в.метод === 'schedule')).every((у) => у.sound === 'namaz-takbir.caf'), 'такбир');
  assert.equal(await местное.проверитьЛокально({ язык: 'ru', город: 'Алматы', пункты: п, звук: 'азан' }), 'отправлено');
  assert.equal(м.вызовы.filter((в) => в.метод === 'schedule').at(-1).параметры.notifications[0].sound, 'namaz-azan.caf');
  assert.equal(м.вызовы.filter((в) => в.метод === 'sounds').length, 1, 'sounds() — один раз за запуск');
  delete globalThis.Capacitor;
});

await тест('настройки: одно поле «звук» — по умолчанию «Полный азан» (не выбран), выбор человека не меняется; варианты и значение для сервера', () => {
  // Владелец 02.12.2026: «Проба 6 мединский оставляй по умолчанию на азан время намаза».
  assert.equal(р.ПО_УМОЛЧАНИЮ.звук, 'азан');
  assert.equal(р.ПО_УМОЛЧАНИЮ.звукВыбран, false);
  assert.equal(р.ЗВУК_ПО_УМОЛЧАНИЮ, 'азан');
  assert.deepEqual(р.ЗВУКИ, ['азан', 'такбир', 'обычный', 'тихо']);
  assert.deepEqual(р.разобратьНастройки(null), р.ПО_УМОЛЧАНИЮ, 'нет настроек — по умолчанию');
  const в = (о) => { const н = р.разобратьНастройки({ версия: 1, ...о }); return [н.звук, н.звукВыбран]; };
  assert.deepEqual(в({ включено: true }), ['азан', false], 'нет поля «звук» — «Полный азан», не выбран');
  for (const мусор of ['громко', 'телефон', 'phone', 3]) assert.deepEqual(в({ звук: мусор }), ['азан', false], `мусор ${мусор} → «Полный азан»`);
  // Миграция настроек до 02.12.2026 (без звукВыбран): 'обычный' писала каждая запись (прежнее значение по умолчанию) —
  // не выбор → «Полный азан»; 'такбир', 'тихо', 'азан' иначе не получить — выбор человека, как было.
  assert.deepEqual(в({ звук: 'обычный' }), ['азан', false], 'старое «обычный» без отметки — прежнее по умолчанию → азан');
  for (const з of ['азан', 'такбир', 'тихо']) assert.deepEqual(в({ звук: з }), [з, true], `старое «${з}» — выбор человека, не меняется`);
  // Новые настройки: выбор человека (звукВыбран: true) — любой из четырёх, «обычный» тоже — не меняется.
  for (const з of р.ЗВУКИ) assert.deepEqual(в({ звук: з, звукВыбран: true }), [з, true], `выбрано «${з}» — как есть`);
  assert.deepEqual(в({ звук: 'азан', звукВыбран: false }), ['азан', false]);
  assert.deepEqual(в({ звук: 'обычный', звукВыбран: false }), ['азан', false], 'не выбрано — по умолчанию');
  assert.deepEqual(в({ звук: 'мусор', звукВыбран: true }), ['азан', false], 'выбрано, но мусор — по умолчанию');
  assert.deepEqual(р.ЗВУК_СЕРВЕРА, { азан: 'adhan', такбир: 'takbir', обычный: 'phone', тихо: 'silent' }, 'как server/push.py ЗВУКИ');
  const сервер = fs.readFileSync(path.join(корень, '..', 'server', 'push.py'), 'utf8');
  assert.match(сервер, /ЗВУКИ = \('phone', 'silent', 'adhan', 'takbir'\)/);
});

await тест('экран уведомлений: один выбор звука (4 варианта везде; без записи — «стандартный сигнал») и строка о виджете', () => {
  const строки = fs.readFileSync(path.join(корень, 'src', 'notify', 'IosRows.tsx'), 'utf8');
  const экран = fs.readFileSync(path.join(корень, 'src', 'screens', 'NotificationsScreen.tsx'), 'utf8');
  assert.equal((экран.match(/<ВыборЗвука\s/g) ?? []).length, 1, 'один выбор звука');
  assert.match(экран, /<ВыборЗвука\s+заголовок\s+варианты=\{ЗВУКИ\}/, 'все 4 варианта (владелец 02.12.2026)');
  assert.match(экран, /приВыборе=\{\(з\) => void изменить\(\{ звук: з, звукВыбран: true \}\)\}/, 'нажатый вариант — выбор человека (звукВыбран)');
  assert.match(экран, /предел30=\{локально\}/, 'iPhone-приложение: строка «не дольше 30 секунд» у «Полного азана»');
  assert.match(экран, /const свойЗвук = настройки\.звук === 'такбир' \? \(локально \? !!записиIOS\.takbir : своиЗвуки\(\)\) : локально \? !!записиIOS\.azan : своиЗвуки\(\);/, 'свой звук — по записям iPhone или приложению Android со звуками');
  assert.match(экран, /<ПодсказкаВиджета \/>/);
  assert.doesNotMatch(строки, /ЗвукУведомленийIOS|Вкладки/, 'своей строки звука у iPhone больше нет');
  assert.match(строки, /if \(!естьМодуль\('AiUstaz'\)\) return null;/, 'подсказка — только в сборке с виджетом');
  assert.match(строки, /виджет: 'Время намаза на экране блокировки: удерживайте экран блокировки → Настроить → добавьте виджет AI Ustaz\.'/);
  assert.doesNotMatch(экран, /Мягкий сигнал/, '«Мягкий сигнал» не нужен (владелец 30.11.2026)');
});

console.log(`OK: виджет «Время намаза» и звук уведомлений iPhone-приложения — ${проверок} проверок`);
