#!/usr/bin/env node
/**
 * Тест уведомлений iPhone-приложения (оболочка ios-app/, Capacitor) без iPhone, браузера и сети:
 *   node scripts/test-notify-ios.mjs  (входит в npm run test:notify)
 * Владелец 30.11.2026: «оболочка + нативное» — Web Push в WKWebView не работает, расписание ставит сам телефон
 * (модуль LocalNotifications). Мост Capacitor подменён объектом globalThis.Capacitor (как его вставляет оболочка:
 * isNativePlatform, getPlatform, Plugins, nativePromise, addListener) — проверяем, ЧТО уходит в нативный код.
 *   notify/localPlan.ts — план ≤ 64 (предел iOS): ближайшие 63 пункта + тихое «обновите» в последние сутки плана,
 *                         id 1…64, без координат; тексты = server/push.py уведомление() на всех 8 языках (python3);
 *                         джума по пятницам по поясу места; кнопки «Время намаза» / «Кибла»; адрес по нажатию.
 *   notify/local.ts     — включить (запрос разрешения iOS → кнопки → cancelAll → schedule с Date), отказ, обновить
 *                         без разрешения, выключить, пробное через 5 с, нажатие → location.hash.
 *   native/iosShell.ts  — мост только при isNativePlatform и платформе ios; Haptics и Share.
 *   install/platform.ts + notify/support.ts — метка userAgent / ?source=ios → оболочка, «установлено», поддержка.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { временаДня } = await import('../src/prayer/times.ts');
const р = await import('../src/notify/schedule.ts');
const план = await import('../src/notify/localPlan.ts');
const мост = await import('../src/native/iosShell.ts');
const местное = await import('../src/notify/local.ts');
const { поддержкаУведомлений } = await import('../src/notify/support.ts');
const { определитьСреду, сценарий } = await import('../src/install/platform.ts');

let проверок = 0;
async function тест(имя, тело) {
  await тело();
  проверок += 1;
  console.log('  ✓ ' + имя);
}

const мс = (строка) => Date.parse(строка);
const СУТКИ = 86_400_000;
const АЛМАТЫ = { широта: 43.25667, долгота: 76.92861 };
const времена = (день) => временаДня(АЛМАТЫ, день);
const пункты = (сейчас, намазы = р.НАМАЗЫ_ПО_УМОЛЧАНИЮ, заранее = 0) => р.собратьРасписание({ сейчас, времена, намазы, заранее });

/** Подмена моста Capacitor: журнал вызовов и ответы по методу. */
function подменитьМост({ платформа = 'ios', родной = true, модули = ['LocalNotifications', 'Haptics', 'Share'], ответы = {} } = {}) {
  const вызовы = [];
  const слушатели = [];
  globalThis.Capacitor = {
    isNativePlatform: () => родной,
    getPlatform: () => платформа,
    Plugins: Object.fromEntries(модули.map((м) => [м, {}])),
    nativePromise: async (модуль, метод, параметры) => {
      вызовы.push({ модуль, метод, параметры });
      const о = ответы[`${модуль}.${метод}`];
      if (typeof о === 'function') return о(параметры);
      return о ?? {};
    },
    addListener: (модуль, событие, обработчик) => {
      const з = { модуль, событие, обработчик, снят: false };
      слушатели.push(з);
      return { remove: async () => void (з.снят = true) };
    },
  };
  return { вызовы, слушатели, методы: () => вызовы.map((в) => `${в.модуль}.${в.метод}`) };
}
function снятьМост() {
  delete globalThis.Capacitor;
}

await тест('мост: только isNativePlatform() и платформа ios; без него нативные пути молчат', async () => {
  снятьМост();
  assert.equal(мост.мостIOS(), false);
  assert.equal(мост.естьМодуль('LocalNotifications'), false);
  assert.equal(местное.можноЛокально(), false);
  assert.equal(мост.отклик('нажатие'), false, 'без моста — navigator.vibrate как раньше');
  await assert.rejects(мост.вызвать('Haptics', 'impact'));
  подменитьМост({ платформа: 'android' });
  assert.equal(мост.мостIOS(), false, 'Android-оболочки у нас нет (там TWA) — не наш мост');
  подменитьМост({ родной: false });
  assert.equal(мост.мостIOS(), false, '@capacitor/core в обычном браузере — не мост');
  подменитьМост({ модули: ['Haptics'] });
  assert.equal(мост.мостIOS(), true);
  assert.equal(местное.можноЛокально(), false, 'старая сборка оболочки без LocalNotifications — Web Push-путь не включаем');
  снятьМост();
});

await тест('план iOS: 5 намазов × 30 сут → 63 ближайших + «обновите» (всего 64 — предел iOS), id 1…64, без координат', () => {
  const сейчас = мс('2026-11-20T09:00:00+05:00');
  const п = пункты(сейчас);
  assert.equal(п.length, 150);
  const у = план.планIOS({ пункты: п, язык: 'ru', город: 'Алматы' });
  assert.equal(у.length, план.ПРЕДЕЛ_IOS);
  assert.deepEqual([...у.map((х) => х.id)].sort((а, б) => а - б), Array.from({ length: 64 }, (_, i) => i + 1));
  assert.deepEqual(у.map((х) => х.at), [...у.map((х) => х.at)].sort((а, б) => а - б), 'по возрастанию');
  const намазы = у.filter((х) => х.kind === 'prayer');
  assert.equal(намазы.length, 63);
  assert.deepEqual(намазы.map((х) => х.at), п.slice(0, 63).map((х) => х.at), 'ближайшие 63, без пропусков');
  const обновить = у.filter((х) => х.kind === 'refresh');
  assert.equal(обновить.length, 1);
  const конец = п[62].at;
  assert.ok(обновить[0].at > конец - СУТКИ && обновить[0].at <= конец + 60_000, 'в последние сутки плана, до конца');
  assert.ok(п.slice(0, 63).some((х) => х.at + 60_000 === обновить[0].at), 'через минуту после обычного уведомления — не ночью');
  assert.equal(обновить[0].title, 'AI Ustaz');
  assert.equal(обновить[0].body, 'Откройте AI Ustaz, чтобы обновить время намаза');
  assert.equal(обновить[0].sound, undefined, 'тихое');
  assert.equal(обновить[0].url, '#/notifications');
  // Владелец 02.12.2026: нажатие — экран «Азан» (без звука «Полный азан» — без автозапуска).
  assert.ok(намазы.every((х) => х.sound === план.ЗВУК && х.actionTypeId === план.КАТЕГОРИЯ && /^#\/adhan\?p=(fajr|dhuhr|asr|maghrib|isha)$/.test(х.url)));
  const сАзаном = план.планIOS({ пункты: п, язык: 'ru', город: 'Алматы', звук: 'азан' }).filter((х) => х.kind === 'prayer');
  assert.ok(сАзаном.every((х, i) => х.url === `#/adhan?a=1&p=${п[i].key}`), '«Полный азан» — экран сразу играет (a=1)');
  assert.ok((конец - сейчас) / СУТКИ > 11, `5 намазов — ≈ 12 суток вперёд: ${((конец - сейчас) / СУТКИ).toFixed(1)}`);
  const json = JSON.stringify(у.map(план.параметрыМоста));
  assert.ok(!/43\.2|76\.9|широт|долгот|lat|lon/i.test(json), 'в плане нет координат');
});

await тест('план iOS: напоминание за 10 мин — тоже 64 (≈ 6 суток); один намаз — всё влезает (30 + «обновите»)', () => {
  const сейчас = мс('2026-11-20T09:00:00+05:00');
  const сНапоминанием = план.планIOS({ пункты: пункты(сейчас, р.НАМАЗЫ_ПО_УМОЛЧАНИЮ, 10), язык: 'ru', город: 'Алматы' });
  assert.equal(сНапоминанием.length, 64);
  const конец = Math.max(...сНапоминанием.filter((х) => х.kind !== 'refresh').map((х) => х.at));
  assert.ok((конец - сейчас) / СУТКИ > 5.5 && (конец - сейчас) / СУТКИ < 7.5);
  const напоминание = сНапоминанием.find((х) => х.kind === 'soon');
  assert.match(напоминание.title, /^Через 10 мин — (Зухр|Джума|Аср|Магриб|Иша|Фаджр) \d\d:\d\d$/);
  assert.equal(напоминание.body, 'Алматы');
  const один = план.планIOS({ пункты: пункты(сейчас, { fajr: false, sunrise: false, dhuhr: false, asr: false, maghrib: false, isha: true }), язык: 'ru', город: 'Алматы' });
  assert.equal(один.length, 31);
  assert.equal(один.at(-1).kind, 'refresh', 'единственный «обновите» — в конце');
  assert.deepEqual(план.планIOS({ пункты: [], язык: 'ru', город: 'Алматы' }), [], 'пусто — ничего, и «обновите» тоже');
});

await тест('тексты = server/push.py уведомление() на 8 языках (python3), джума по пятницам по поясу места', () => {
  const сейчас = мс('2026-11-19T23:00:00+05:00'); // четверг вечер → пятница 20.11
  const наборы = [
    { город: 'Алматы', п: пункты(сейчас, р.НАМАЗЫ_ПО_УМОЛЧАНИЮ, 15).slice(0, 40) },
    {
      город: 'New York',
      п: р
        .собратьРасписание({
          сейчас: мс('2026-10-29T12:00:00-04:00'),
          времена: (д) => временаДня({ широта: 40.71, долгота: -74.01 }, д, { страна: 'US', мазхаб: 'hanafi' }),
          намазы: р.НАМАЗЫ_ПО_УМОЛЧАНИЮ,
          заранее: 5,
          пояс: 'America/New_York',
        })
        .slice(0, 50),
    },
  ];
  const языки = ['ru', 'kk', 'uz', 'en', 'ar', 'tr', 'id', 'ur'];
  const задания = [];
  for (const { город, п } of наборы) for (const язык of языки) for (const пункт of п) задания.push({ язык, город, пункт });
  const код = [
    'import json, sys',
    'sys.path.insert(0, sys.argv[1])',
    'import push',
    'вход = json.load(sys.stdin)',
    'выход = []',
    'for з in вход:',
    '    п = push._пункт(з["пункт"])',
    '    у = push.уведомление(п, з["язык"], з["город"])',
    '    выход.append({"title": у["title"], "body": у["body"], "kind": у["kind"], "url": у["url"]})',
    'json.dump(выход, sys.stdout, ensure_ascii=False)',
  ].join('\n');
  const ответ = spawnSync('python3', ['-I', '-B', '-c', код, path.join(корень, '..', 'server')], { input: JSON.stringify(задания), encoding: 'utf8' });
  assert.equal(ответ.status, 0, ответ.stderr);
  const сервер = JSON.parse(ответ.stdout);
  let джума = 0;
  задания.forEach((з, i) => {
    const к = план.текстПункта(з.пункт, з.язык, з.город);
    assert.deepEqual(к, сервер[i], `${з.язык} ${з.пункт.key} ${з.пункт.before}`);
    if (з.язык === 'ru' && к.title.startsWith('Джума')) джума += 1;
  });
  assert.ok(джума >= 2, 'пятничный зухр — «Джума» (и в напоминании)');
});

await тест('«Уведомления включены» = server/push.py уведомление_проверка на 8 языках (следующий намаз, джума)', () => {
  const сейчас = мс('2026-11-20T09:00:00+05:00'); // пятница: следующий — зухр = «Джума»
  const п = пункты(сейчас);
  const языки = ['ru', 'kk', 'uz', 'en', 'ar', 'tr', 'id', 'ur'];
  const след = план.ближайшийНамаз(п, сейчас + 5000);
  const код = [
    'import json, sys',
    'sys.path.insert(0, sys.argv[1])',
    'import push',
    'вход = json.load(sys.stdin)',
    'п = push._пункт(вход["пункт"])',
    'json.dump([push.уведомление_проверка(я, "Алматы", 0, п) for я in вход["языки"]] + [push.уведомление_проверка("ru", "Алматы", 0)], sys.stdout, ensure_ascii=False)',
  ].join('\n');
  const ответ = spawnSync('python3', ['-I', '-B', '-c', код, path.join(корень, '..', 'server')], { input: JSON.stringify({ пункт: след, языки }), encoding: 'utf8' });
  assert.equal(ответ.status, 0, ответ.stderr);
  const сервер = JSON.parse(ответ.stdout);
  языки.forEach((я, i) => {
    const у = план.проверочноеIOS(я, 'Алматы', сейчас, п);
    assert.deepEqual([у.title, у.body], [сервер[i].title, сервер[i].body], я);
  });
  assert.equal(сервер[0].body, 'Следующий намаз: Джума · ' + след.time + ' · Алматы');
  assert.equal(план.проверочноеIOS('ru', 'Алматы', сейчас).body, сервер.at(-1).body, 'без расписания — только место');
});

await тест('кнопки под уведомлением и адрес по нажатию', () => {
  assert.deepEqual(план.категорииIOS('kk').types[0].actions.map((а) => [а.id, а.title]), [
    ['prayer', 'Намаз уақыты'],
    ['qibla', 'Құбыла'],
  ]);
  assert.equal(план.категорииIOS('xx').types[0].actions[0].title, 'Время намаза', 'неизвестный язык — ru');
  assert.equal(местное.адресДействия('qibla', null), '#/qibla');
  assert.equal(местное.адресДействия('prayer', { url: '#/notifications' }), '#/prayer');
  assert.equal(местное.адресДействия('tap', { url: '#/notifications' }), '#/notifications');
  assert.equal(местное.адресДействия('tap', { url: 'https://example.com' }), '#/prayer', 'чужой адрес — не ведём');
  assert.equal(местное.адресДействия('dismiss', { url: '#/prayer' }), null);
  assert.equal(местное.адресДействия('tap', { url: '#/adhan?a=1&p=maghrib' }), '#/adhan?a=1&p=maghrib', 'экран «Азан»');
  assert.equal(местное.адресДействия('tap', { url: '#/adhan?p=evil' }), '#/prayer');
});

const данные = (сейчас = Date.now()) => ({ язык: 'ru', город: 'Алматы', пункты: пункты(сейчас) });

await тест('включить: запрос разрешения iOS → кнопки → cancelAll → schedule (64, at — Date) → «включено»', async () => {
  const м = подменитьМост({
    ответы: {
      'LocalNotifications.checkPermissions': { display: 'prompt' },
      'LocalNotifications.requestPermissions': { display: 'granted' },
    },
  });
  const д = данные();
  assert.equal(await местное.включитьЛокально(д), 'включено');
  assert.deepEqual(м.методы(), [
    'LocalNotifications.checkPermissions',
    'LocalNotifications.requestPermissions',
    'LocalNotifications.registerActionTypes',
    'LocalNotifications.cancelAll',
    'LocalNotifications.schedule',
  ]);
  const у = м.вызовы.at(-1).параметры.notifications;
  assert.equal(у.length, 64);
  assert.ok(у.every((х) => х.schedule.at instanceof Date), 'Date: WKWebView передаёт её как NSDate (модуль ждёт NSDate)');
  assert.ok(у.every((х) => Number.isInteger(х.id) && х.threadIdentifier === план.НИТЬ));
  assert.equal(у[0].schedule.at.getTime(), д.пункты[0].at);
  assert.deepEqual(Object.keys(у[0]).sort(), ['actionTypeId', 'body', 'extra', 'id', 'schedule', 'sound', 'threadIdentifier', 'title']);
  assert.equal(местное.разрешениеЛокально(), 'granted');
});

await тест('отказ: уже запрещено — без запроса и без расписания; «Не разрешать» в окне iOS — «отказ»', async () => {
  let м = подменитьМост({ ответы: { 'LocalNotifications.checkPermissions': { display: 'denied' } } });
  assert.equal(await местное.включитьЛокально(данные()), 'отказ');
  assert.deepEqual(м.методы(), ['LocalNotifications.checkPermissions']);
  м = подменитьМост({ ответы: { 'LocalNotifications.checkPermissions': { display: 'prompt' }, 'LocalNotifications.requestPermissions': { display: 'denied' } } });
  assert.equal(await местное.включитьЛокально(данные()), 'отказ');
  assert.ok(!м.методы().includes('LocalNotifications.schedule'));
  assert.equal(местное.разрешениеЛокально(), 'denied');
});

await тест('обновить при запуске: без разрешения — ничего не ставит; с разрешением — переставляет окно', async () => {
  let м = подменитьМост({ ответы: { 'LocalNotifications.checkPermissions': { display: 'prompt' } } });
  assert.equal(await местное.обновитьЛокально(данные()), 'нет-разрешения');
  assert.deepEqual(м.методы(), ['LocalNotifications.checkPermissions'], 'окна разрешения при запуске нет');
  м = подменитьМост({ ответы: { 'LocalNotifications.checkPermissions': { display: 'granted' } } });
  assert.equal(await местное.обновитьЛокально(данные()), 'включено');
  assert.deepEqual(м.методы().slice(-2), ['LocalNotifications.cancelAll', 'LocalNotifications.schedule']);
  м = подменитьМост({
    ответы: {
      'LocalNotifications.checkPermissions': { display: 'granted' },
      'LocalNotifications.schedule': () => Promise.reject(new Error('scheduleFailed')),
    },
  });
  assert.equal(await местное.обновитьЛокально(данные()), 'ошибка');
});

await тест('выключить — снять всё запланированное; пробное — одно через 5 с; без разрешения — «нет-подписки»', async () => {
  let м = подменитьМост();
  assert.equal(await местное.выключитьЛокально(), 'выключено');
  assert.deepEqual(м.методы(), ['LocalNotifications.cancelAll']);
  м = подменитьМост({ ответы: { 'LocalNotifications.checkPermissions': { display: 'granted' } } });
  const до = Date.now();
  assert.equal(await местное.проверитьЛокально({ язык: 'en', город: 'Almaty' }), 'отправлено');
  const [у] = м.вызовы.at(-1).параметры.notifications;
  assert.equal(у.id, план.ID_ПРОВЕРКИ);
  assert.equal(у.title, 'Notifications are on · AI Ustaz');
  assert.equal(у.body, 'Almaty', 'без расписания — только место');
  // Владелец 30.11.2026: сразу после включения — «Уведомления включены» и следующий намаз (как server/push.py).
  const пп = пункты(до + 60_000);
  assert.equal(await местное.проверитьЛокально({ язык: 'ru', город: 'Алматы', пункты: пп }), 'отправлено');
  const [у2] = м.вызовы.at(-1).параметры.notifications;
  const след = план.ближайшийНамаз(пп, до + 5000);
  assert.ok(след && !след.before && след.key !== 'sunrise');
  assert.equal(у2.title, 'Уведомления включены · AI Ustaz');
  assert.equal(у2.body, `Следующий намаз: ${план.текстПункта(след, 'ru', 'Алматы').title} · Алматы`);
  assert.ok(у.schedule.at.getTime() - до >= 4900 && у.schedule.at.getTime() - до < 6000);
  подменитьМост({ ответы: { 'LocalNotifications.checkPermissions': { display: 'denied' } } });
  assert.equal(await местное.проверитьЛокально({ язык: 'ru', город: 'Алматы' }), 'нет-подписки');
});

await тест('нажатие на уведомление → #/prayer, «Кибла» → #/qibla, смахнули — никуда; отписка', async () => {
  globalThis.window = { location: { hash: '#/' } };
  const м = подменитьМост();
  const отписка = местное.слушатьНажатияЛокально();
  assert.equal(м.слушатели.length, 1);
  assert.deepEqual([м.слушатели[0].модуль, м.слушатели[0].событие], ['LocalNotifications', 'localNotificationActionPerformed']);
  const нажать = (д) => м.слушатели[0].обработчик(д);
  нажать({ actionId: 'tap', notification: { extra: { v: 1, kind: 'prayer', url: '#/prayer' } } });
  assert.equal(window.location.hash, '#/prayer');
  нажать({ actionId: 'qibla', notification: { extra: { url: '#/prayer' } } });
  assert.equal(window.location.hash, '#/qibla');
  нажать({ actionId: 'dismiss', notification: { extra: { url: '#/prayer' } } });
  assert.equal(window.location.hash, '#/qibla');
  нажать({ actionId: 'tap', notification: { extra: { url: '#/notifications' } } });
  assert.equal(window.location.hash, '#/notifications', '«обновите» ведёт к настройкам уведомлений');
  отписка();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(м.слушатели[0].снят, true);
  delete globalThis.window;
});

await тест('отклик Taptic Engine и «Поделиться» — через оболочку', async () => {
  let м = подменитьМост();
  assert.equal(мост.отклик('нажатие'), true);
  assert.equal(мост.отклик('готово'), true);
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(
    м.вызовы.map((в) => [в.метод, в.параметры]),
    [
      ['impact', { style: 'LIGHT' }],
      ['notification', { type: 'SUCCESS' }],
    ],
  );
  assert.equal(await мост.поделиться({ title: 'AI Ustaz', url: 'https://aiustaz.pro/' }), 'ок');
  assert.deepEqual(м.вызовы.at(-1), { модуль: 'Share', метод: 'share', параметры: { title: 'AI Ustaz', url: 'https://aiustaz.pro/', dialogTitle: 'AI Ustaz' } });
  м = подменитьМост({ ответы: { 'Share.share': () => Promise.reject(new Error('Share canceled')) } });
  assert.equal(await мост.поделиться({ url: 'https://aiustaz.pro/' }), 'отмена');
  подменитьМост({ модули: ['LocalNotifications'] });
  assert.equal(мост.отклик('нажатие'), false, 'сборка без Haptics — navigator.vibrate');
  снятьМост();
});

await тест('среда: метка userAgent / ?source=ios / мост → оболочка «ios», установлено; поддержка — по модулю', () => {
  const UA_WK = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 AIUstazIOS/1';
  const с = определитьСреду({ ua: UA_WK, хост: 'aiustaz.pro' });
  assert.equal(с.оболочка, 'ios');
  assert.equal(с.ос, 'ios');
  assert.equal(с.установлено, true);
  assert.equal(с.встроенный, null);
  assert.equal(сценарий(с, false), 'установлено', 'без «Установите приложение» и баннера');
  assert.equal(определитьСреду({ ua: 'x', источник: 'ios', хост: 'aiustaz.pro' }).оболочка, 'ios');
  assert.equal(определитьСреду({ ua: 'x', мостIOS: true }).оболочка, 'ios');
  const safari = определитьСреду({ ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1', хост: 'aiustaz.pro' });
  assert.equal(safari.оболочка, null);
  assert.equal(поддержкаУведомлений(с, { sw: true, push: false, уведомления: false, локальные: true }), 'можно');
  assert.equal(поддержкаУведомлений(с, { sw: true, push: false, уведомления: false, локальные: false }), 'нет-поддержки', 'метка без моста — не обещаем');
  assert.equal(поддержкаУведомлений(safari, { sw: true, push: false, уведомления: false, локальные: false }), 'ios-домой', 'Safari — как раньше');
});

снятьМост();
console.log(`OK: уведомления iPhone-приложения — ${проверок} проверок`);
