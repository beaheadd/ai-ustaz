#!/usr/bin/env node
/**
 * Тест уведомлений о времени намаза (без браузера и сети): node scripts/test-notify.mjs  (npm run test:notify)
 * Владелец 20.11.2026: «правильные, красивые уведомления время намаза приходило к клиенту».
 *   notify/schedule.ts — расписание на 30 дней тем же расчётом ДУМК (prayer/times.ts): окно (сейчас; +30 сут], смена суток
 *                        по Алматы (UTC+5, не по поясу телефона), пятница и суббота, восход выключен по умолчанию,
 *                        напоминание за N мин (время в пункте — время намаза), «следующий» (после иши — фаджр завтра,
 *                        восход следующим не бывает), не больше 12 пунктов в сутки, правило сервера time = at + before
 *                        (server/push.py), в данных нет координат; сохранённые настройки (кривое — по умолчанию).
 *   notify/support.ts  — где можно включить: aiustaz.pro, batr.kz, iPhone не с экрана «Домой», iOS < 16.4, Instagram.
 *   public/push-sw.js  — service worker в песочнице node:vm: push → showNotification (значки, tag, кнопки, тихое), одно
 *                        живое на шторке при смене метки звука и повторе push (владелец 02.12.2026),
 *                        мусор не показывает; нажатие → окно /index.html#/prayer|#/qibla; fetch — только свои файлы (без сети, 27.11.2026).
 *   Тексты примера на экране = формат сервера (server/push.py ТЕКСТЫ).
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { временаДня } = await import('../src/prayer/times.ts');
const р = await import('../src/notify/schedule.ts');
const { поддержкаУведомлений } = await import('../src/notify/support.ts');
const { определитьСреду } = await import('../src/install/platform.ts');

let проверок = 0;
function тест(имя, тело) {
  тело();
  проверок += 1;
  console.log('  ✓ ' + имя);
}

const АЛМАТЫ = { широта: 43.25667, долгота: 76.92861 };
const времена = (день) => временаДня(АЛМАТЫ, день);
const мс = (строка) => Date.parse(строка); // '2026-11-20T09:00:00+05:00'
const ДЕНЬ = 86_400_000;

тест('30 дней: окно (сейчас; +30 сут], по возрастанию, ровно на минуте, без координат', () => {
  const сейчас = мс('2026-11-20T09:00:00+05:00'); // пятница, после фаджра и восхода
  const п = р.собратьРасписание({ сейчас, времена, намазы: р.НАМАЗЫ_ПО_УМОЛЧАНИЮ, заранее: 0 });
  assert.ok(п.every((х) => х.at > сейчас && х.at <= сейчас + 30 * ДЕНЬ && х.at % 60_000 === 0));
  assert.deepEqual(п.map((х) => х.at), [...п.map((х) => х.at)].sort((а, б) => а - б));
  assert.equal(п.length, 5 * 30, `5 намазов × 30 суток (сегодня: зухр…иша, через 30 сут — фаджр): ${п.length}`);
  assert.equal(п[0].key, 'dhuhr');
  assert.ok(!п.some((х) => х.key === 'sunrise'), 'восход по умолчанию выключен');
  const json = JSON.stringify(п);
  assert.ok(!/43\.2|76\.9|широт|долгот|lat|lon/i.test(json), 'в данных нет координат');
  assert.ok(json.length < 64 * 1024 * 0.6, `размер ${json.length} байт — далеко от предела сервера 64 КБ`);
});

тест('время = расчёт ДУМК по Алматы (UTC+5), правило сервера time = at + before', () => {
  const сейчас = мс('2026-11-20T00:30:00+05:00');
  const сегодня = времена('2026-11-20');
  const п = р.собратьРасписание({ сейчас, времена, намазы: { ...р.НАМАЗЫ_ПО_УМОЛЧАНИЮ, sunrise: true }, заранее: 10 });
  const первые = п.filter((х) => р.деньРК(х.at + х.before * 60_000) === '2026-11-20');
  assert.equal(первые.length, 12, 'в сутки: 6 времён × (в момент + напоминание)');
  for (const х of п) assert.equal(х.time, р.чч_мм(х.at + х.before * 60_000));
  const аср = первые.find((х) => х.key === 'asr' && х.before === 0);
  assert.equal(аср.at, сегодня.asr);
  assert.deepEqual(аср.next, { key: 'maghrib', time: р.чч_мм(сегодня.maghrib) });
  const напоминание = первые.find((х) => х.key === 'asr' && х.before === 10);
  assert.equal(напоминание.at, сегодня.asr - 10 * 60_000);
  assert.equal(напоминание.next, undefined);
  // после фаджра следующий — зухр (восход не «следующий намаз»), после восхода — тоже зухр
  assert.equal(первые.find((х) => х.key === 'fajr' && !х.before).next.key, 'dhuhr');
  assert.equal(первые.find((х) => х.key === 'sunrise' && !х.before).next.key, 'dhuhr');
  // после иши — фаджр завтра
  assert.deepEqual(первые.find((х) => х.key === 'isha' && !х.before).next, { key: 'fajr', time: р.чч_мм(времена('2026-11-21').fajr) });
  for (const [д, n] of Object.entries(п.reduce((а, х) => ({ ...а, [р.деньРК(х.at + х.before * 60_000)]: (а[р.деньРК(х.at + х.before * 60_000)] ?? 0) + 1 }), {})))
    assert.ok(n <= 12, `${д}: ${n} пунктов`);
});

тест('пояс места (владелец 20.11.2026, мир): Нью-Йорк — летнее время в расписании, off у каждого пункта; РК — off 300', () => {
  const НЬЮ_ЙОРК = { широта: 40.71, долгота: -74.01 };
  const сейчас = мс('2026-10-25T12:00:00-04:00'); // за неделю до перехода на зимнее время (1.11.2026)
  const п = р.собратьРасписание({
    сейчас,
    времена: (д) => временаДня(НЬЮ_ЙОРК, д, { страна: 'US', мазхаб: 'hanafi' }),
    намазы: р.НАМАЗЫ_ПО_УМОЛЧАНИЮ,
    заранее: 0,
    пояс: 'America/New_York',
  });
  const смещения = new Set(п.map((х) => х.off));
  assert.deepEqual([...смещения].sort(), [-240, -300]);
  for (const х of п) {
    const местное = new Date(х.at + х.off * 60_000).toISOString().slice(11, 16);
    assert.equal(х.time, местное, 'time = at + off (правило сервера)');
    assert.equal(х.time, р.чч_мм(х.at, 'America/New_York'));
  }
  const зухр = п.filter((х) => х.key === 'dhuhr').map((х) => х.time);
  assert.ok(зухр.every((т) => т >= '11:30' && т <= '13:30'), 'зухр около полудня и до, и после перехода: ' + зухр.join(' '));
  const рк = р.собратьРасписание({ сейчас: мс('2026-11-20T00:30:00+05:00'), времена, намазы: р.НАМАЗЫ_ПО_УМОЛЧАНИЮ, заранее: 0 });
  assert.ok(рк.every((х) => х.off === 300));
});

тест('сутки — по Алматы, а не по поясу телефона: 23:50 по UTC+5 — ещё «сегодня»', () => {
  const сейчас = мс('2026-11-20T23:50:00+05:00'); // = 18:50 UTC
  assert.equal(р.деньРК(сейчас), '2026-11-20');
  const п = р.собратьРасписание({ сейчас, времена, намазы: р.НАМАЗЫ_ПО_УМОЛЧАНИЮ, заранее: 0, дней: 1 });
  assert.equal(п[0].key, 'fajr');
  assert.equal(р.деньРК(п[0].at), '2026-11-21');
  assert.equal(п[0].at, времена('2026-11-21').fajr);
});

тест('пятница и суббота: зухр пятницы и субботы в расписании (текст «Джума» добавляет сервер по дню)', () => {
  const сейчас = мс('2026-11-20T06:00:00+05:00');
  const п = р.собратьРасписание({ сейчас, времена, намазы: { fajr: false, sunrise: false, dhuhr: true, asr: false, maghrib: false, isha: false }, заранее: 0, дней: 2 });
  const дни = п.map((х) => new Date(х.at + 5 * 3_600_000).getUTCDay());
  assert.deepEqual(дни, [5, 6], 'пятница (5) и суббота (6)');
  assert.ok(п.every((х) => х.key === 'dhuhr'));
});

тест('напоминание за 5/15/30 мин и выбор времён', () => {
  const сейчас = мс('2026-11-20T09:00:00+05:00');
  for (const n of [5, 15, 30]) {
    const п = р.собратьРасписание({ сейчас, времена, намазы: { fajr: false, sunrise: false, dhuhr: false, asr: true, maghrib: false, isha: false }, заранее: n, дней: 1 });
    const сегодня = времена('2026-11-20');
    assert.deepEqual(п.slice(0, 2).map((х) => [х.at, х.before]), [[сегодня.asr - n * 60_000, n], [сегодня.asr, 0]]);
  }
  // напоминание, которое уже прошло, не шлём, а сам намаз — шлём
  const сегодня = времена('2026-11-20');
  const п = р.собратьРасписание({ сейчас: сегодня.asr - 5 * 60_000, времена, намазы: { fajr: false, sunrise: false, dhuhr: false, asr: true, maghrib: false, isha: false }, заранее: 10, дней: 1 });
  assert.deepEqual([п[0].at, п[0].before], [сегодня.asr, 0]);
  assert.equal(р.концаРасписания([]), null);
  assert.equal(р.концаРасписания(п), Math.max(...п.map((х) => х.at)));
});

тест('сохранённые настройки: по умолчанию выключено, восход выключен, мусор → по умолчанию', () => {
  assert.equal(р.ПО_УМОЛЧАНИЮ.включено, false);
  assert.equal(р.ПО_УМОЛЧАНИЮ.намазы.sunrise, false);
  assert.deepEqual(р.разобратьНастройки(null), р.ПО_УМОЛЧАНИЮ);
  assert.deepEqual(р.разобратьНастройки({ версия: 2, включено: true }), р.ПО_УМОЛЧАНИЮ);
  const н = р.разобратьНастройки({ версия: 1, включено: true, намазы: { asr: false, sunrise: 'да' }, заранее: 7, отправлено: 'x', до: 5 });
  assert.equal(н.включено, true);
  assert.equal(н.намазы.asr, false);
  assert.equal(н.намазы.sunrise, false);
  assert.equal(н.заранее, 0);
  assert.equal(н.отправлено, null);
  assert.equal(н.до, 5);
});

const UA = {
  android: 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  iphone16: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.3 Mobile/15E148 Safari/604.1',
  instagram: 'Mozilla/5.0 (Linux; Android 14; SM-A546B; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 Instagram 356.0.0.41.101 Android',
  компьютер: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
};
const ВСЁ = { sw: true, push: true, уведомления: true };

тест('где можно: aiustaz.pro — да; batr.kz и localhost — пояснение «на aiustaz.pro»', () => {
  assert.equal(поддержкаУведомлений(определитьСреду({ ua: UA.android, хост: 'aiustaz.pro' }), ВСЁ), 'можно');
  assert.equal(поддержкаУведомлений(определитьСреду({ ua: UA.компьютер, хост: 'www.aiustaz.pro' }), ВСЁ), 'можно');
  assert.equal(поддержкаУведомлений(определитьСреду({ ua: UA.android, хост: 'batr.kz' }), ВСЁ), 'batr');
  assert.equal(поддержкаУведомлений(определитьСреду({ ua: UA.android, хост: 'analytics.batr.kz' }), ВСЁ), 'batr');
  assert.equal(поддержкаУведомлений(определитьСреду({ ua: UA.android, хост: '127.0.0.1' }), ВСЁ), 'batr');
  assert.equal(поддержкаУведомлений(определитьСреду({ ua: UA.android, хост: 'aiustaz.pro' }), { ...ВСЁ, push: false }), 'нет-поддержки');
});

тест('iPhone: не с экрана «Домой» — объяснить; с экрана «Домой» — можно; iOS 16.3 — нельзя; Instagram — нельзя', () => {
  assert.equal(поддержкаУведомлений(определитьСреду({ ua: UA.iphone, хост: 'aiustaz.pro', касаний: 5 }), { sw: true, push: false, уведомления: false }), 'ios-домой');
  assert.equal(поддержкаУведомлений(определитьСреду({ ua: UA.iphone, хост: 'aiustaz.pro', автономно: true }), ВСЁ), 'можно');
  assert.equal(поддержкаУведомлений(определитьСреду({ ua: UA.iphone16, хост: 'aiustaz.pro', автономно: true }), ВСЁ), 'ios-старый');
  assert.equal(поддержкаУведомлений(определитьСреду({ ua: UA.instagram, хост: 'aiustaz.pro' }), ВСЁ), 'нет-поддержки');
});

// ───────────── service worker в песочнице ─────────────
const кодSW = fs.readFileSync(path.join(корень, 'public', 'push-sw.js'), 'utf8');
function песочница() {
  const обработчики = {};
  const показано = [];
  const открыто = [];
  const навигация = [];
  const окна = [];
  const self = {
    location: { origin: 'https://aiustaz.pro' },
    addEventListener: (имя, ф) => {
      обработчики[имя] = ф;
    },
    skipWaiting: () => Promise.resolve(),
    registration: { showNotification: async (заголовок, параметры) => показано.push({ заголовок, параметры }) },
    clients: {
      claim: async () => {},
      matchAll: async () => окна,
      openWindow: async (адрес) => открыто.push(адрес),
    },
  };
  // Кэш и сеть — заглушки: в песочнице проверяем только, что worker перехватывает (offline — scripts/e2e-offline.mjs).
  const кэш = { match: async () => undefined, put: async () => {}, keys: async () => [], delete: async () => true };
  const caches = { open: async () => кэш, keys: async () => [], delete: async () => true };
  const fetch = async () => ({ ok: false, type: 'basic', clone() { return this; }, json: async () => ({}) });
  vm.runInNewContext(кодSW, { self, URL, Date, Number, Array, Object, Set, JSON, console, caches, fetch, Promise });
  const ждать = async (событие) => {
    const обещания = [];
    событие.waitUntil = (п) => обещания.push(п);
    return { событие, готово: () => Promise.all(обещания) };
  };
  return { обработчики, показано, открыто, навигация, окна, ждать, контекст: self };
}
const данные = (объект) => ({ json: () => (typeof объект === 'string' ? JSON.parse(объект) : объект) });

тест('SW: уведомления и без сети (27.11.2026) — install, activate, fetch, message, push, notificationclick; без импорта и внешних адресов', () => {
  const п = песочница();
  assert.deepEqual(Object.keys(п.обработчики).sort(), ['activate', 'fetch', 'install', 'message', 'notificationclick', 'push']);
  assert.ok(!/importScripts|XMLHttpRequest|indexedDB|https?:\/\//.test(кодSW.replace(/\/\*[\s\S]*?\*\//g, '')));
});

тест('SW fetch: перехватывает только свои GET в / — index.html и файлы с хэшем; api, media, чужие — мимо', () => {
  const п = песочница();
  const перехвачен = (url, метод = 'GET') => {
    let да = false;
    п.обработчики.fetch({ request: { url, method: метод, mode: 'cors' }, respondWith: () => (да = true) });
    return да;
  };
  assert.equal(перехвачен('https://aiustaz.pro/index.html'), true);
  assert.equal(перехвачен('https://aiustaz.pro/'), true);
  assert.equal(перехвачен('https://aiustaz.pro/quran/002.8ccaa993c357af391b0d.json'), true);
  assert.equal(перехвачен('https://aiustaz.pro/_expo/static/js/web/index-0123456789abcdef0123456789abcdef.js'), true);
  assert.equal(перехвачен('https://aiustaz.pro/hadith/ru/001.0123456789abcdef0123.json'), true);
  assert.equal(перехвачен('https://aiustaz.pro/api/push/key'), false);
  assert.equal(перехвачен('https://aiustaz.pro/media/lesson.mp4'), false);
  assert.equal(перехвачен('https://aiustaz.pro/privacy.html'), false);
  assert.equal(перехвачен('https://aiustaz.pro/push-sw.js'), false);
  assert.equal(перехвачен('https://batr.kz/aiustaz/quran/002.8ccaa993c357af391b0d.json'), false);
  assert.equal(перехвачен('https://aiustaz.pro/quran/002.8ccaa993c357af391b0d.json', 'POST'), false);
});

const НАГРУЗКА = {
  v: 1,
  kind: 'prayer',
  title: 'Аср · 14:39',
  body: 'Алматы',
  tag: 'aiustaz-asr-2026-11-20',
  url: '#/prayer',
  actions: [{ action: 'prayer', title: 'Время намаза' }, { action: 'qibla', title: 'Кибла' }, { action: 'evil', title: 'x' }],
  silent: false,
  lang: 'ru',
  ts: 1795167540000,
};

for (const [имя, ф] of Object.entries({
  'SW: push → уведомление с эмблемой, значком, тегом и двумя кнопками': async () => {
    const п = песочница();
    const { событие, готово } = await п.ждать({ data: данные(НАГРУЗКА) });
    п.обработчики.push(событие);
    await готово();
    assert.equal(п.показано.length, 1);
    const { заголовок, параметры } = п.показано[0];
    assert.equal(заголовок, 'Аср · 14:39');
    assert.equal(параметры.body, НАГРУЗКА.body);
    // Владелец 30.11.2026: одно живое уведомление — общий тег, замена со звуком (renotify).
    assert.equal(параметры.tag, 'aiustaz-namaz');
    assert.equal(параметры.icon, '__ЗНАЧОК__', 'исходник: метку подставит after-export');
    assert.equal(параметры.badge, '__ЗНАЧОК_МОНО__');
    assert.equal(параметры.silent, false);
    assert.equal(параметры.renotify, true);
    assert.equal(параметры.timestamp, НАГРУЗКА.ts);
    assert.deepEqual(параметры.actions.map((к) => к.action), ['prayer', 'qibla'], 'чужая кнопка отброшена');
    assert.deepEqual({ ...параметры.data }, { адрес: '#/prayer' });
  },
  'SW: одно живое уведомление — намаз, напоминание, «включены» под одним тегом; тихо; азан и такбир — метка для приложения': async () => {
    const п = песочница();
    const нагрузки = [
      { ...НАГРУЗКА, kind: 'soon', tag: 'aiustaz-soon-asr-2026-11-20' },
      { ...НАГРУЗКА, kind: 'test', tag: 'aiustaz-test', url: '#/notifications' },
      { ...НАГРУЗКА, silent: true, sound: 'silent' },
      { ...НАГРУЗКА, sound: 'adhan' },
      { ...НАГРУЗКА, kind: 'test', sound: 'takbir' },
      { ...НАГРУЗКА, kind: 'refresh', silent: true, tag: 'aiustaz-refresh' },
      { ...НАГРУЗКА, sound: 'evil' },
    ];
    for (const д of нагрузки) {
      const { событие, готово } = await п.ждать({ data: данные(д) });
      п.обработчики.push(событие);
      await готово();
    }
    assert.deepEqual(п.показано.map((у) => [у.параметры.tag, у.параметры.renotify, у.параметры.silent]), [
      ['aiustaz-namaz', true, false],
      ['aiustaz-namaz', true, false],
      ['aiustaz-namaz', false, true],
      ['aiustaz-namaz:adhan', true, false],
      ['aiustaz-namaz:takbir', true, false],
      ['aiustaz-refresh', false, true],
      ['aiustaz-namaz', true, false],
    ]);
  },
  'SW: браузер не принял параметры — уведомление всё равно показано (проще)': async () => {
    const п = песочница();
    let раз = 0;
    п.контекст.registration.showNotification = async (заголовок, параметры) => {
      раз += 1;
      if (раз === 1) throw new TypeError('renotify');
      п.показано.push({ заголовок, параметры });
    };
    const { событие, готово } = await п.ждать({ data: данные(НАГРУЗКА) });
    п.обработчики.push(событие);
    await готово();
    assert.equal(раз, 2);
    assert.deepEqual(Object.keys(п.показано[0].параметры).sort(), ['body', 'data', 'icon', 'tag']);
    assert.equal(п.показано[0].параметры.tag, 'aiustaz-namaz');
  },
  'SW: тихое «обновите время», чужой адрес → #/prayer, мусор не показывается': async () => {
    const п = песочница();
    for (const д of [{ ...НАГРУЗКА, kind: 'refresh', silent: true, url: '#/notifications', actions: [] }, { ...НАГРУЗКА, url: 'https://evil.kz/' }, { title: '' }, 'не json']) {
      const { событие, готово } = await п.ждать({ data: { json: () => (typeof д === 'string' ? JSON.parse(д) : д) } });
      п.обработчики.push(событие);
      await готово();
    }
    assert.equal(п.показано.length, 2);
    assert.equal(п.показано[0].параметры.silent, true);
    assert.equal(п.показано[0].параметры.data.адрес, '#/notifications');
    assert.equal(п.показано[1].параметры.data.адрес, '#/prayer');
  },
  'SW: нажатие — новое окно /index.html#/prayer; кнопка «Кибла» — #/qibla; открытое окно — фокус и переход': async () => {
    const п = песочница();
    let закрыто = 0;
    const уведомление = { data: { адрес: '#/prayer' }, close: () => (закрыто += 1) };
    let { событие, готово } = await п.ждать({ notification: уведомление, action: '' });
    п.обработчики.notificationclick(событие);
    await готово();
    assert.deepEqual(п.открыто, ['https://aiustaz.pro/index.html#/prayer']);
    ({ событие, готово } = await п.ждать({ notification: уведомление, action: 'qibla' }));
    п.обработчики.notificationclick(событие);
    await готово();
    assert.equal(п.открыто[1], 'https://aiustaz.pro/index.html#/qibla');
    let фокус = 0;
    const переходы = [];
    п.окна.push({ url: 'https://aiustaz.pro/index.html#/', focus: async () => (фокус += 1), navigate: async (а) => переходы.push(а) });
    ({ событие, готово } = await п.ждать({ notification: уведомление, action: 'prayer' }));
    п.обработчики.notificationclick(событие);
    await готово();
    assert.equal(фокус, 1);
    assert.deepEqual(переходы, ['https://aiustaz.pro/index.html#/prayer']);
    assert.equal(п.открыто.length, 2, 'новое окно не открывали');
    assert.equal(закрыто, 3);
  },
  'SW: экран «Азан» (владелец 02.12.2026) — адрес #/adhan?a=1&p=… из push сохраняется, нажатие открывает его; чужой — #/prayer': async () => {
    const п = песочница();
    const адреса = ['#/adhan?a=1&p=maghrib', '#/adhan?p=fajr', '#/adhan?p=sunrise', '#/adhan?a=2&p=asr', '#/adhan?p=maghrib&x=1', '#/adhan'];
    for (const url of адреса) {
      const { событие, готово } = await п.ждать({ data: данные({ ...НАГРУЗКА, url }) });
      п.обработчики.push(событие);
      await готово();
    }
    assert.deepEqual(п.показано.map((у) => у.параметры.data.адрес), ['#/adhan?a=1&p=maghrib', '#/adhan?p=fajr', '#/prayer', '#/prayer', '#/prayer', '#/prayer']);
    const уведомление = { data: { адрес: '#/adhan?a=1&p=maghrib' }, close: () => {} };
    let { событие, готово } = await п.ждать({ notification: уведомление, action: '' });
    п.обработчики.notificationclick(событие);
    await готово();
    assert.deepEqual(п.открыто, ['https://aiustaz.pro/index.html#/adhan?a=1&p=maghrib']);
    // Кнопка «Время намаза» под уведомлением — по-прежнему #/prayer; подменённые данные — #/prayer.
    ({ событие, готово } = await п.ждать({ notification: уведомление, action: 'prayer' }));
    п.обработчики.notificationclick(событие);
    await готово();
    ({ событие, готово } = await п.ждать({ notification: { data: { адрес: '#/adhan?p=evil' }, close: () => {} }, action: '' }));
    п.обработчики.notificationclick(событие);
    await готово();
    assert.deepEqual(п.открыто.slice(1), ['https://aiustaz.pro/index.html#/prayer', 'https://aiustaz.pro/index.html#/prayer']);
  },
  'SW: один телефон — одно уведомление (владелец 02.12.2026, Мекка: «Проверить уведомление» — два одинаковых)': async () => {
    // Шторка Android: тот же тег — замена; метку звука в теге приложение из Google Play не снимает (сборка PWABuilder).
    const п = песочница();
    const шторка = [];
    п.контекст.registration.showNotification = async (title, параметры) => {
      п.показано.push({ заголовок: title, параметры });
      const н = { title, body: параметры.body, tag: параметры.tag, timestamp: параметры.timestamp, close: () => шторка.splice(шторка.indexOf(н), 1) };
      const был = шторка.findIndex((х) => х.tag === н.tag);
      if (был >= 0) шторка.splice(был, 1, н);
      else шторка.push(н);
    };
    п.контекст.registration.getNotifications = async () => [...шторка];
    const послать = async (д) => {
      const { событие, готово } = await п.ждать({ data: данные(д) });
      п.обработчики.push(событие);
      await готово();
    };
    const ПРОВЕРКА = { ...НАГРУЗКА, v: 2, kind: 'test', title: 'Уведомления включены · AI Ustaz', body: 'Следующий намаз: Магриб · 17:38 · Мекка', tag: 'aiustaz-test', url: '#/notifications' };
    // уведомление прежнего worker'а (тег по намазу и дню) и «обновите время» — уже на экране
    шторка.push({ title: 'Аср · 14:39', body: 'Мекка', tag: 'aiustaz-asr-2026-12-02', timestamp: 1, close() { шторка.splice(шторка.indexOf(this), 1); } });
    await послать({ ...НАГРУЗКА, kind: 'refresh', silent: true, tag: 'aiustaz-refresh' });
    // «Уведомления включены» сразу после включения (звук «Часть азана»), затем «Проверить уведомление» (звук сменили)
    await послать({ ...ПРОВЕРКА, sound: 'takbir', ts: 1796315940000 });
    await послать({ ...ПРОВЕРКА, sound: 'adhan', ts: 1796315970000 });
    assert.deepEqual(шторка.map((н) => н.tag).sort(), ['aiustaz-namaz:adhan', 'aiustaz-refresh'], 'живое — одно, «обновите» не тронуто');
    await послать({ ...ПРОВЕРКА, ts: 1796315990000 }); // обычный звук — тег без метки
    assert.deepEqual(шторка.filter((н) => н.tag.startsWith('aiustaz-namaz')).map((н) => н.tag), ['aiustaz-namaz']);
    // тот же push второй раз (повтор доставки) — не показывается заново (без второго звука)
    const было = п.показано.length;
    await послать({ ...ПРОВЕРКА, ts: 1796315990000 });
    assert.equal(п.показано.length, было);
    // намаз после проверочного — замена в том же живом уведомлении (тег стабилен: aiustaz-namaz)
    await послать({ ...НАГРУЗКА, title: 'Магриб · 17:38', body: 'Далее: Иша 19:08 · Мекка', ts: 1796316280000 });
    assert.deepEqual(шторка.map((н) => [н.tag, н.title]).sort(), [['aiustaz-namaz', 'Магриб · 17:38'], ['aiustaz-refresh', НАГРУЗКА.title]]);
  },
  'SW: старый движок без getNotifications — как раньше (показ с тегом)': async () => {
    const п = песочница();
    п.контекст.registration.getNotifications = async () => {
      throw new TypeError('нет');
    };
    const { событие, готово } = await п.ждать({ data: данные({ ...НАГРУЗКА, kind: 'test', sound: 'adhan' }) });
    п.обработчики.push(событие);
    await готово();
    assert.deepEqual(п.показано.map((у) => у.параметры.tag), ['aiustaz-namaz:adhan']);
  },
})) {
  await ф();
  проверок += 1;
  console.log('  ✓ ' + имя);
}

тест('формат текстов сервера (server/push.py); экран — без текстов о сервере и хранении', () => {
  const сервер = fs.readFileSync(path.join(корень, '..', 'server', 'push.py'), 'utf8');
  const экран = fs.readFileSync(path.join(корень, 'src', 'screens', 'NotificationsScreen.tsx'), 'utf8');
  // Владелец 28.11.2026: как Sajda — заголовок «Намаз · время», текст — только место.
  assert.ok(сервер.includes('        текст = город\n'), 'server/push.py: текст уведомления — только место');
  assert.ok(!сервер.includes("'наступило'") && !сервер.includes("'следующий'"), 'server/push.py: без «Наступило…» и «Следующий…»');
  // Владелец 30.11.2026: «Убери вот этот лишний текст» — ни приватности, ни сервера, ни Казахстана, ни «30 дней» на экране.
  const строки = [...экран.matchAll(/^    (?:'[^']+'|[^\s:]+): ('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"),$/gm)].map((м) => м[1]);
  assert.ok(строки.length > 100, 'словарь экрана прочитан: ' + строки.length);
  const лишнее = строки.filter((с) => /сервер|Казахстан|удал|хранит|30 дней|координат|server|Kazakhstan|delet|stored|coordinat|серверге|Қазақстан|сақтал|server|Qozogʻiston|saqlan/i.test(с));
  assert.deepEqual(лишнее, [], 'экран без текстов о сервере, хранении и удалении');
  assert.ok(!/пояснение|приватность|неСейчас|разрешить:/.test(экран), 'экран: без карточки пояснения, «Не сейчас» и «Что хранится»');
});

тест('лицензии сервера: экран «Лицензии» = server/requirements.txt, тексты в licenses/server', () => {
  const пакеты = JSON.parse(fs.readFileSync(path.join(корень, 'src', 'legal', 'server-licenses.json'), 'utf8'));
  // requirements.txt — API; requirements-asr.txt — служба распознавания речи чата (владелец 27.11.2026); не-pip
  // зависимости сервера (веса Whisper, Tesseract) — тоже на экране, но без версии pip.
  const треб = ['requirements.txt', 'requirements-asr.txt'].map((ф) => fs.readFileSync(path.join(корень, '..', 'server', ф), 'utf8')).join('\n');
  const версии = Object.fromEntries([...треб.matchAll(/^([a-z0-9-]+)(?:\[[a-z]+\])?==([0-9.]+)/gim)].map((м) => [м[1].toLowerCase(), м[2]]));
  const неPip = new Set(['whisper-weights', 'whisper-small-ar-quran', 'tesseract', 'dbip-city-lite']);  // DB-IP — данные (30.11.2026); whisper-small-ar-quran — веса речевого сервиса (04.12.2026, до этого whisper-base-ar-quran)
  assert.deepEqual(Object.fromEntries(пакеты.filter((п) => !неPip.has(п.пакет)).map((п) => [п.пакет, п.версия])), версии);
  assert.equal(пакеты.find((п) => п.пакет === 'pywebpush').лицензия, 'MPL-2.0');
  const тексты = fs.readdirSync(path.join(корень, '..', 'licenses', 'server'));
  for (const п of пакеты.filter((п) => п.пакет !== 'http-ece')) assert.ok(тексты.some((т) => т.startsWith(п.пакет + '-')), 'нет текста лицензии ' + п.пакет);
});

// ── Запись азана (владелец 02.12.2026: «Проба 6 мединский оставляй по умолчанию на азан время намаза») ──
тест('азан: мединская запись в content/sounds (Android — полный, iPhone ≤ 30 с), CC BY 3.0 с атрибуцией, статус = плашка', () => {
  const папка = path.join(корень, '..', 'content', 'sounds');
  const з = JSON.parse(fs.readFileSync(path.join(папка, 'sources.json'), 'utf8'));
  const по = Object.fromEntries(з.файлы.map((ф) => [ф.файл, ф]));
  // adhan.mp3 (02.12.2026) — веб-копия той же записи для экрана «Азан» (Safari не играет Ogg).
  assert.deepEqual(Object.keys(по).sort(), ['adhan.caf', 'adhan.mp3', 'adhan.ogg', 'takbir.caf', 'takbir.ogg']);
  assert.ok(по['adhan.ogg'].секунд > 170, 'Android: «Полный азан» — полный (≈ 186 с)');
  assert.ok(Math.abs(по['adhan.mp3'].секунд - по['adhan.ogg'].секунд) < 0.1, 'экран «Азан»: веб-копия — та же длина');
  for (const ф of ['adhan.caf', 'takbir.caf', 'takbir.ogg']) assert.ok(по[ф].секунд <= 29.5, `${ф}: ≤ 29,5 с (iOS — не дольше 30 с; «Часть азана» — одинаковая везде)`);
  assert.equal(по['takbir.caf'].секунд, по['takbir.ogg'].секунд, '«Часть азана» — одна нарезка для iPhone и Android');
  for (const ф of з.файлы) {
    assert.ok(fs.statSync(path.join(папка, ф.файл)).size > 1000, ф.файл);
    assert.equal(ф.лицензия, 'CC BY 3.0');
    assert.match(ф.атрибуция, /ejaz215/);
    assert.match(ф.атрибуция, /commons\.wikimedia\.org\/wiki\/File:33937_ejaz215/);
    assert.match(ф.атрибуция, /Изменено: моно, фильтр низких частот.*выравнивание громкости.*обрезка для уведомления/);
  }
  // Правило 11: пока устаз не прослушал — «черновик» в данных и плашка под выбором звука.
  const выбор = fs.readFileSync(path.join(корень, 'src', 'notify', 'SoundPicker.tsx'), 'utf8');
  assert.match(выбор, /export const ЗАПИСЬ_ПРОВЕРЕНА = (true|false);/);
  const ЗАПИСЬ_ПРОВЕРЕНА = /export const ЗАПИСЬ_ПРОВЕРЕНА = true;/.test(выбор);
  const проверена = з.запись.статус === 'проверено' && !!з.запись.утверждено?.кем && !!з.запись.утверждено?.дата;
  assert.equal(ЗАПИСЬ_ПРОВЕРЕНА, проверена, 'SoundPicker ЗАПИСЬ_ПРОВЕРЕНА = content/sounds/sources.json «запись.статус»');
  if (!проверена) assert.ok(з.файлы.every((ф) => ф.статус === 'черновик'), 'файлы — «черновик», пока устаз не прослушал');
  // Экран «Лицензии» (content/sources.json, ссылки без схемы — сборка запрещает внешние URL) и licenses/.
  const ист = JSON.parse(fs.readFileSync(path.join(корень, '..', 'content', 'sources.json'), 'utf8')).источники.find((и) => и.id === 'adhan-medina');
  assert.ok(ист && ист.лицензия === 'CC BY 3.0' && ист.лицензияСсылка === 'creativecommons.org/licenses/by/3.0/' && /ejaz215/.test(ист.атрибуция));
  assert.ok(!/:\/\//.test(JSON.stringify(ист)), 'запись экрана «Лицензии» — без схем в адресах');
  assert.ok(fs.existsSync(path.join(корень, '..', 'licenses', 'data', 'Adhan-Medina-ejaz215-CC-BY-3.0.txt')));
  // По умолчанию — «Полный азан» (и в листе-приглашении: звук из настроек, пишется только по нажатию).
  assert.equal(р.ПО_УМОЛЧАНИЮ.звук, 'азан');
  const лист = fs.readFileSync(path.join(корень, 'src', 'notify', 'PromptLayer.tsx'), 'utf8');
  assert.match(лист, /useState<ЗвукУведомления>\(\(\) => \(настройки\.звук === 'тихо' \? 'обычный' : настройки\.звук\)\)/);
  assert.match(лист, /const выбор = нажат \? \{ звук, звукВыбран: true \} : \{\};/);
});

// ── Мягкие приглашения (владелец 02.12.2026: «Мы должны предложить ему автоматически. А потом, если не разрешил, ещё раз
// предложить»; notify/prompts.ts) ──
const пр = await import('../src/notify/prompts.ts');
{
  const Т0 = мс('2026-12-02T10:00:00+05:00');
  const факты = (ф = {}) => ({ сейчас: Т0, поддержка: 'можно', разрешение: 'default', подписан: false, включено: false, установка: null, ...ф });
  const визит = (с, сейчас) => пр.начатьВизит(с, сейчас);
  тест('приглашения: первый визит — лист уведомлений; «Не сейчас» — снова через 3 дня, потом через 7; не больше 3 раз', () => {
    let с = визит(пр.разобратьСостояние(null), Т0);
    assert.deepEqual(пр.решитьПриглашение(с, факты()), { лист: 'уведомления', строка: false });
    с = пр.отметитьЛист(с, 'уведомления', Т0);
    assert.equal(пр.решитьПриглашение(с, факты()).лист, null, 'в том же визите — не повторяем');
    с = визит(с, Т0 + 3_600_000);
    assert.equal(пр.решитьПриглашение(с, факты({ сейчас: Т0 + 2 * ДЕНЬ })).лист, null, 'через 2 дня — рано');
    assert.equal(пр.решитьПриглашение(с, факты({ сейчас: Т0 + 3 * ДЕНЬ })).лист, 'уведомления', 'через 3 дня — снова');
    с = пр.отметитьЛист(с, 'уведомления', Т0 + 3 * ДЕНЬ);
    с = визит(с, Т0 + 4 * ДЕНЬ);
    assert.equal(пр.решитьПриглашение(с, факты({ сейчас: Т0 + 9 * ДЕНЬ })).лист, null, '3-й показ — не раньше 7 дней после 2-го');
    assert.equal(пр.решитьПриглашение(с, факты({ сейчас: Т0 + 10 * ДЕНЬ })).лист, 'уведомления');
    с = пр.отметитьЛист(с, 'уведомления', Т0 + 10 * ДЕНЬ);
    с = визит(с, Т0 + 60 * ДЕНЬ);
    assert.equal(пр.решитьПриглашение(с, факты({ сейчас: Т0 + 60 * ДЕНЬ })).лист, null, 'после 3 показов — больше никогда');
    assert.equal(с.уведомления.показов, 3);
  });
  тест('приглашения: подписан (реальная подписка) или granted + «включено» — не показываем; флаг без подписки — показываем', () => {
    const с = визит(пр.разобратьСостояние(null), Т0);
    assert.equal(пр.решитьПриглашение(с, факты({ подписан: true, разрешение: 'granted', включено: true })).лист, null);
    assert.deepEqual(пр.решитьПриглашение(с, факты({ телефон: false })), { лист: null, строка: false }, 'компьютер — уведомления не предлагаем (владелец 02.12.2026)');
    assert.equal(пр.решитьПриглашение(с, факты({ телефон: false, разрешение: 'denied' })).строка, false, 'компьютер — без строки «выключены»');
    assert.equal(пр.решитьПриглашение(с, факты({ подписан: false, разрешение: 'granted', включено: true })).лист, null, 'подписку чинит синхронизация');
    assert.equal(пр.решитьПриглашение(с, факты({ подписан: false, разрешение: 'default', включено: true })).лист, 'уведомления', 'флаг «включено», но разрешения и подписки нет');
    assert.equal(пр.решитьПриглашение(с, факты({ подписан: false, разрешение: 'granted', включено: false })).лист, 'уведомления', 'разрешение есть, подписки нет');
  });
  тест('приглашения: denied — листа нет, строка «как включить» раз в 14 дней', () => {
    let с = визит(пр.разобратьСостояние(null), Т0);
    assert.deepEqual(пр.решитьПриглашение(с, факты({ разрешение: 'denied' })), { лист: null, строка: true });
    с = пр.отметитьСтроку(с, Т0);
    assert.equal(пр.решитьПриглашение(с, факты({ разрешение: 'denied', сейчас: Т0 + 13 * ДЕНЬ })).строка, false);
    assert.equal(пр.решитьПриглашение(с, факты({ разрешение: 'denied', сейчас: Т0 + 14 * ДЕНЬ })).строка, true);
  });
  тест('приглашения: iPhone в браузере — лист с App Store; batr.kz, iOS < 16.4, без Push — ничего', () => {
    const с = визит(пр.разобратьСостояние(null), Т0);
    assert.equal(пр.решитьПриглашение(с, факты({ поддержка: 'ios-домой', разрешение: 'нет' })).лист, 'уведомления-ios');
    for (const п of ['batr', 'ios-старый', 'нет-поддержки']) assert.deepEqual(пр.решитьПриглашение(с, факты({ поддержка: п })), { лист: null, строка: false }, п);
  });
  тест('приглашения: установка — со 2-го визита или через сутки, в другой визит, чем уведомления; не больше 2 раз', () => {
    let с = визит(пр.разобратьСостояние(null), Т0);
    const у = (ф) => факты({ подписан: true, установка: 'с-сайта', ...ф });
    assert.equal(пр.решитьПриглашение(с, у()).лист, null, '1-й визит, тот же день — рано');
    assert.equal(пр.решитьПриглашение(с, факты({ установка: 'с-сайта' })).лист, 'уведомления', 'в 1-м визите — уведомления, не установка');
    с = пр.отметитьЛист(с, 'уведомления', Т0);
    assert.equal(пр.решитьПриглашение(с, у({ сейчас: Т0 + 2 * ДЕНЬ })).лист, null, 'в визите, где был лист уведомлений, — нет');
    с = визит(с, Т0 + 600_000);
    assert.equal(пр.решитьПриглашение(с, у({ сейчас: Т0 + 600_000 })).лист, 'установка', '2-й визит — установка');
    assert.equal(пр.решитьПриглашение(с, факты({ сейчас: Т0 + 600_000, установка: 'с-сайта' })).лист, 'установка', 'уведомлениям рано (3 дня) — установка');
    с = пр.отметитьЛист(с, 'установка', Т0 + 600_000);
    с = визит(с, Т0 + ДЕНЬ);
    assert.equal(пр.решитьПриглашение(с, у({ сейчас: Т0 + ДЕНЬ })).лист, null, 'повтор установки — не раньше 3 дней');
    assert.equal(пр.решитьПриглашение(с, у({ сейчас: Т0 + 4 * ДЕНЬ })).лист, 'установка');
    с = пр.отметитьЛист(с, 'установка', Т0 + 4 * ДЕНЬ);
    с = визит(с, Т0 + 40 * ДЕНЬ);
    assert.equal(пр.решитьПриглашение(с, у({ сейчас: Т0 + 40 * ДЕНЬ })).лист, null, 'больше 2 раз — нет');
    const новый = визит(пр.разобратьСостояние(null), Т0);
    assert.equal(пр.решитьПриглашение(новый, у({ сейчас: Т0 + ДЕНЬ })).лист, 'установка', 'через сутки после первого визита — можно и в тот же визит');
    assert.equal(пр.решитьПриглашение(визит(новый, Т0), у({ установка: null })).лист, null, 'установлено / компьютер — нет');
  });
  тест('приглашения: кривое состояние — с начала; числа ограничены', () => {
    assert.deepEqual(пр.разобратьСостояние({ версия: 2 }), пр.НАЧАЛО);
    const с = пр.разобратьСостояние({ версия: 1, визит: 'x', первый: -5, уведомления: { показов: 1e9, последний: 'вчера' } });
    assert.equal(с.визит, 0);
    assert.equal(с.первый, null);
    assert.equal(с.уведомления.показов, 9);
    assert.equal(с.уведомления.последний, null);
    assert.ok(пр.ЗАДЕРЖКА_МС >= 2000 && пр.ЗАДЕРЖКА_МС <= 3000, 'через 2–3 секунды');
  });
}


// ───────────── экран «Азан» (владелец 02.12.2026: «…сразу на экране показывает, что говорит муэззин») ─────────────
{
  const аз = await import('../src/adhan/adhan.ts');
  const { АДРЕС_АЗАНА, адресУведомления, ближайшийАзан } = р;
  const разметка = JSON.parse(fs.readFileSync(path.join(корень, '..', 'content', 'sounds', 'adhan-phrases.json'), 'utf8'));
  const слова = JSON.parse(fs.readFileSync(path.join(корень, '..', 'content', 'adhan', 'adhan.json'), 'utf8'));
  тест('азан: адрес уведомления — #/adhan?a=1&p=… только у «Полного азана» в момент намаза; напоминание и восход — #/prayer', () => {
    assert.equal(адресУведомления('maghrib', 0, 'азан'), '#/adhan?a=1&p=maghrib');
    for (const з of ['такбир', 'обычный', 'тихо', undefined]) assert.equal(адресУведомления('maghrib', 0, з), '#/adhan?p=maghrib');
    assert.equal(адресУведомления('maghrib', 10, 'азан'), '#/prayer');
    assert.equal(адресУведомления('sunrise', 0, 'азан'), '#/prayer');
    for (const к of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) for (const з of ['азан', 'тихо']) assert.ok(АДРЕС_АЗАНА.test(адресУведомления(к, 0, з)));
    assert.ok(!АДРЕС_АЗАНА.test('#/adhan?p=sunrise') && !АДРЕС_АЗАНА.test('#/adhan?a=1&p=maghrib&n=1'));
    // Тот же образец — в push-sw.js (worker без импортов) и в server/push.py.
    const sw = fs.readFileSync(path.join(корень, 'public', 'push-sw.js'), 'utf8');
    assert.ok(sw.includes('const АЗАН = ' + String(АДРЕС_АЗАНА) + ';'), 'push-sw.js: тот же образец адреса');
  });
  тест('азан: ближайший намаз с азаном — выбранные, без восхода; после иши — фаджр завтра', () => {
    const сейчас = мс('2026-11-20T14:00:00+05:00');
    const с = ближайшийАзан(сейчас, времена, { ...р.НАМАЗЫ_ПО_УМОЛЧАНИЮ, asr: false });
    assert.equal(с.ключ, 'maghrib');
    assert.equal(с.момент, времена('2026-11-20').maghrib);
    const ночь = ближайшийАзан(мс('2026-11-20T23:30:00+05:00'), времена, р.НАМАЗЫ_ПО_УМОЛЧАНИЮ);
    assert.equal(ночь.ключ, 'fajr');
    assert.equal(ночь.момент, времена('2026-11-21').fajr);
    assert.equal(ближайшийАзан(сейчас, времена, { fajr: false, sunrise: true, dhuhr: false, asr: false, maghrib: false, isha: false })?.ключ ?? null, null, 'один восход — азана нет');
  });
  тест('азан: разметка — 15 фраз стандартного азана, по порядку, без наложений; 12 строк; конец ≤ длины записи', () => {
    const ф = разметка.фразы;
    assert.equal(ф.length, 15);
    assert.deepEqual(ф.map((х) => х.текст), ['такбир', 'такбир', 'такбир', 'такбир', 'шахада', 'шахада', 'расуль', 'расуль', 'салят', 'салят', 'фалях', 'фалях', 'такбир', 'такбир', 'тахлиль']);
    assert.deepEqual(ф.map((х) => х.строка), [1, 1, 2, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 11, 12]);
    for (let i = 0; i < ф.length; i++) {
      assert.ok(ф[i].начало < ф[i].конец && ф[i].конец - ф[i].начало >= 4, `фраза ${i + 1}: длина ≥ 4 с`);
      if (i) assert.ok(ф[i].начало >= ф[i - 1].конец, `фраза ${i + 1} не раньше конца ${i}`);
    }
    assert.ok(ф[14].конец <= аз.ДЛИНА_АЗАНА && разметка.секунд === аз.ДЛИНА_АЗАНА);
    const ogg = fs.readFileSync(path.join(корень, '..', 'content', 'sounds', 'adhan.ogg'));
    assert.equal(разметка.sha256, crypto.createHash('sha256').update(ogg).digest('hex'), 'разметка — к этой записи adhan.ogg');
    const mp3 = fs.readFileSync(path.join(корень, '..', 'content', 'sounds', 'adhan.mp3'));
    assert.equal(аз.ФАЙЛ_АЗАНА, '/media/adhan.' + crypto.createHash('sha256').update(mp3).digest('hex').slice(0, 20) + '.mp3');
    assert.equal(разметка.статус, 'черновик');
    assert.equal(слова.статус, 'черновик');
  });
  тест('азан: слова — у каждой строки арабский с огласовками, транскрипция и перевод на 8 языках (ar — только арабский)', () => {
    for (const к of new Set(разметка.фразы.map((х) => х.текст))) {
      const с = слова.строки[к];
      assert.ok(с && /[\u064B-\u0652]/.test(с.ar), `${к}: арабский с огласовками`);
      for (const я of ['ru', 'kk', 'uz', 'en', 'tr', 'id', 'ur', 'bn']) assert.ok(с.транскрипция[я]?.trim() && с.перевод[я]?.trim(), `${к}: ${я}`);
      assert.equal(с.транскрипция.ar ?? с.перевод.ar, undefined, `${к}: ar — без транскрипции и перевода`);
    }
    for (const я of ['ru', 'kk', 'uz', 'en', 'ar', 'tr', 'id', 'ur', 'bn']) assert.ok(слова.фаджр[я]?.trim(), `пометка фаджра: ${я}`);
    // ky, tt, az, zh (03.12.2026): слова азана не переводим (религиозный текст ждёт устаза) — экран берёт en (AdhanScreen своё()).
  });
  тест('азан: фраза по времени — до первой и в паузах держится прежняя; можноСразу и начальнаяПозиция', () => {
    const ф = разметка.фразы;
    assert.equal(аз.фразаВМомент(ф, 0), 0);
    assert.equal(аз.фразаВМомент(ф, 12), 1);
    assert.equal(аз.фразаВМомент(ф, 18.5), 1, 'пауза после фразы 2 — фраза 2');
    assert.equal(аз.фразаВМомент(ф, 40), 4);
    assert.equal(ф[аз.фразаВМомент(ф, 40)].строка, 3);
    assert.equal(аз.фразаВМомент(ф, 185), 14);
    const М = мс('2026-11-20T16:28:00+05:00');
    assert.equal(аз.можноСразу(М + 30_000, М), true);
    assert.equal(аз.можноСразу(М + 14 * 60_000, М), true);
    assert.equal(аз.можноСразу(М + 16 * 60_000, М), false, 'нажали через 16 мин — без автозапуска');
    assert.equal(аз.можноСразу(М - 5 * 60_000, М), false);
    assert.equal(аз.можноСразу(М, null), true);
    assert.equal(аз.начальнаяПозиция(42_300, аз.ДЛИНА_АЗАНА), 42.3, 'Android-приложение играло азан 42 с — продолжить');
    assert.equal(аз.начальнаяПозиция(42_300, аз.ДЛИНА_АЗАНА_IOS), 0, 'iPhone играл только 29,5 с — с начала');
    assert.equal(аз.начальнаяПозиция(12_000, 0), 0, 'сайт: звук уведомления — сигнал, азан с начала');
    assert.equal(аз.начальнаяПозиция(-5000, аз.ДЛИНА_АЗАНА), 0);
    assert.equal(аз.начальнаяПозиция(null, аз.ДЛИНА_АЗАНА), 0);
  });
}

console.log(`OK: ${проверок} проверок`);
