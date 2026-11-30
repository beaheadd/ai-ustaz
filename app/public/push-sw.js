/*
 * AI Ustaz — service worker: уведомления о времени намаза и работа без сети. Область — корень «/» aiustaz.pro (владелец
 * 29.11.2026: приложение на https://aiustaz.pro/, без /aiustaz; прежний worker /aiustaz/ снимает страница —
 * снятьСтарыйWorker() в app/src/notify/push.ts). Перехватывает ТОЛЬКО свою страницу (/, /index.html), свои файлы с хэшем
 * (С_ХЭШЕМ) и скачанные аяты /aiustaz-audio/…; /api/, /admin/, /.well-known/, privacy.html и прочее — мимо. Регистрируется
 * только на aiustaz.pro (app/src/offline/offline.ts и app/src/notify/push.ts; на batr.kz у сайта свой service worker со
 * scope «/» — там наш не ставим).
 *
 * 1) Уведомления (владелец 20.11.2026: «правильные, красивые уведомления время намаза приходило к клиенту»;
 *    docs/дизайн/07-уведомления.md): показывает уведомление из push (текст собирает сервер AI Ustaz — server/push.py) и
 *    по нажатию открывает приложение (#/prayer, #/qibla или #/notifications). Значки подставляет after-export.mjs.
 *    Звука от себя нет; текст Корана в уведомлениях не показываем (правило 9).
 * 2) Без сети (владелец 27.11.2026: «пусть все суры и другая информация сохраняются, чтобы не грузить заново каждый
 *    раз и чтобы можно было пользоваться офлайн»). Список файлов сборки — offline/files.<хэш>.json (адрес подставляет
 *    after-export): «оболочка» (JS, шрифты, значки) кэшируется при установке worker'а; группы данных (коран, зикры,
 *    махраджи, хадисы, намаз) — по сообщению «докачать» со страницы (с ходом загрузки) и по мере открытия.
 *    Кэшируются ТОЛЬКО свои файлы с хэшем в имени (они не меняются) — cache-first; index.html — сеть, при её отсутствии
 *    (или если сеть молчит дольше 2,5 с — 29.11.2026) сохранённая копия. Копии ещё нет (первый запуск приложения из Google Play без сети) — короткая страница «Нет
 *    связи» с «Повторить» (НЕТ_СВЯЗИ, владелец 29.11.2026: «сначала Google Play»). Остальное (api/, media/, аудио кари, privacy.html) — мимо worker'а, как раньше. Ничего не
 *    отправляет и не хранит, кроме этих файлов; внешних адресов нет (scripts/check-dist.mjs, п. 10).
 * 3) Скачанное чтение кари (владелец 27.11.2026: «кнопка „Скачать“ по каждому аяту… без интернета слушать»): страница
 *    (src/audio/download.ts) кладёт файлы аятов своего зеркала /aiustaz-audio/… в кэш «aiustaz-аудио-v1»; worker отдаёт
 *    их оттуда (с Range — перемотка и Safari), не скачанные — из сети как раньше. Сам аудио не кэширует и этот кэш при
 *    обновлении не чистит (удаляет только человек: «Ещё» → «Скачанное чтение»). Туда же страница кладёт записи зикров,
 *    которые уже звучали (/aiustaz-audio/hisn/<n>.mp3 и аяты своего зеркала; владелец 30.11.2026: произношение зикров).
 */
'use strict';

const ЗНАЧОК = '__ЗНАЧОК__';
const ЗНАЧОК_МОНО = '__ЗНАЧОК_МОНО__';
const ОБЛАСТЬ = '/';
const АДРЕСА = { prayer: '#/prayer', qibla: '#/qibla', notifications: '#/notifications' };
const КНОПКИ = new Set(['prayer', 'qibla']);
const ОФЛАЙН = '__ОФЛАЙН__';
const СТРАНИЦА = ОБЛАСТЬ + 'index.html';
const НЕТ_СВЯЗИ =
  '<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AI Ustaz</title>' +
  '<body style="margin:0;padding:48px 24px;font:17px/1.5 system-ui,sans-serif;background:#F5EFE2;color:#1B2623;text-align:center">' +
  '<h1 style="font-size:22px">Нет связи</h1><p>Байланыс жоқ · No connection</p><p><a href="/" style="color:#0F4C45">Повторить · Қайталау · Retry</a></p>';
const КЭШ_ФАЙЛОВ = 'aiustaz-файлы-v1';
const КЭШ_СТРАНИЦЫ = 'aiustaz-страница-v1';
const С_ХЭШЕМ = /^\/(?:_expo|assets|pwa|quran|quran-words|quran-trans|fonts|hadith|dhikr|names|umra|makharij|makharij-index|prayer|offline)\/[^?#]*[.-][0-9a-f]{16,}\.[a-z0-9]+$/i;
const ПОТОКОВ = 4;
const КЭШ_АУДИО = 'aiustaz-аудио-v1';
// Аяты зеркала (/aiustaz-audio/<битрейт>/<издание>/<n>.mp3) и записи «Хисн аль-муслим» зикров (/aiustaz-audio/hisn/<n>.mp3, 30.11.2026).
const АУДИО = /^\/aiustaz-audio\/(?:\d+\/[a-z]{2}\.[a-z0-9-]+|hisn)\/\d+\.mp3$/;

// ── Без сети ──

let списокОбещание = null;

/** Список файлов сборки (offline/files.<хэш>.json): из кэша, иначе из сети. */
function список() {
  if (!списокОбещание) {
    списокОбещание = (async () => {
      const кэш = await caches.open(КЭШ_ФАЙЛОВ);
      let ответ = await кэш.match(ОФЛАЙН);
      if (!ответ) {
        ответ = await fetch(ОФЛАЙН, { cache: 'no-cache', credentials: 'omit' });
        if (!ответ.ok) throw new Error('нет списка');
        await кэш.put(ОФЛАЙН, ответ.clone());
      }
      return ответ.json();
    })().catch((ошибка) => {
      списокОбещание = null;
      throw ошибка;
    });
  }
  return списокОбещание;
}

/** Ждёт ли новый worker (не этот) своей очереди — тогда долгие загрузки этого worker'а надо прервать. */
function заменяют() {
  const ждёт = self.registration && self.registration.waiting;
  return !!ждёт && ждёт !== self.serviceWorker;
}

/** Положить в кэш недостающие файлы (по ПОТОКОВ сразу); ход(готово) — после каждого файла. */
async function положить(кэш, адреса, ход) {
  let готово = 0;
  const очередь = [];
  for (const а of адреса) {
    if (await кэш.match(а)) готово += 1;
    else очередь.push(а);
  }
  if (ход) ход(готово);
  let ошибок = 0;
  // Новый worker ждёт — обрываем и идущие загрузки (проверка раз в секунду).
  const отмена = new AbortController();
  const сторож = setInterval(() => заменяют() && отмена.abort(), 1000);
  async function поток() {
    while (очередь.length) {
      // Новая версия ждёт («Обновить») — докачку прерываем; недокачанное догрузит новый worker.
      if (заменяют() || отмена.signal.aborted) break;
      const а = очередь.shift();
      try {
        const ответ = await fetch(а, { credentials: 'omit', signal: отмена.signal });
        if (ответ.ok) await кэш.put(а, ответ);
        else ошибок += 1;
      } catch (_) {
        ошибок += 1;
      }
      готово += 1;
      if (ход) ход(готово);
    }
  }
  try {
    await Promise.all(Array.from({ length: ПОТОКОВ }, поток));
  } finally {
    clearInterval(сторож);
  }
  return ошибок;
}

async function состояние() {
  const с = await список();
  const кэш = await caches.open(КЭШ_ФАЙЛОВ);
  const есть = new Set((await кэш.keys()).map((з) => new URL(з.url).pathname));
  const группы = {};
  for (const [имя, г] of Object.entries(с.группы)) {
    группы[имя] = { есть: г.файлы.filter((ф) => есть.has(ф)).length, всего: г.файлы.length, байт: г.байт };
  }
  return { тип: 'состояние', группы, оболочка: с.оболочка.every((ф) => есть.has(ф)) };
}

async function докачать(группа, порт) {
  try {
    const с = await список();
    const г = с.группы[группа];
    if (!г) throw new Error('нет группы');
    const кэш = await caches.open(КЭШ_ФАЙЛОВ);
    await положить(кэш, г.файлы, (готово) => порт && порт.postMessage({ тип: 'ход', группа, готово, всего: г.файлы.length }));
    const итог = (await состояние()).группы[группа];
    if (порт) порт.postMessage({ тип: 'готово', группа, ...итог });
  } catch (_) {
    if (порт) порт.postMessage({ тип: 'ошибка', группа });
  }
}

self.addEventListener('install', (событие) => {
  self.skipWaiting();
  событие.waitUntil(
    (async () => {
      try {
        const с = await список();
        await положить(await caches.open(КЭШ_ФАЙЛОВ), с.оболочка);
        const страница = await fetch(СТРАНИЦА, { cache: 'no-cache', credentials: 'omit' });
        if (страница.ok) await (await caches.open(КЭШ_СТРАНИЦЫ)).put(СТРАНИЦА, страница);
      } catch (_) {
        // нет сети при установке — оболочка докачается по мере открытия
      }
    })(),
  );
});

self.addEventListener('activate', (событие) => {
  событие.waitUntil(
    (async () => {
      // Старые кэши и файлы прежних сборок (имена с другим хэшем) — удалить.
      for (const имя of await caches.keys()) if (имя.startsWith('aiustaz-') && имя !== КЭШ_ФАЙЛОВ && имя !== КЭШ_СТРАНИЦЫ && имя !== КЭШ_АУДИО) await caches.delete(имя);
      // Копия страницы сборок до переезда на корень (29.11.2026) — больше не нужна.
      await (await caches.open(КЭШ_СТРАНИЦЫ)).delete('/aiustaz/index.html').catch(() => false);
      try {
        const с = await список();
        const нужны = new Set([ОФЛАЙН, ...с.оболочка, ...Object.values(с.группы).flatMap((г) => г.файлы)]);
        const кэш = await caches.open(КЭШ_ФАЙЛОВ);
        for (const з of await кэш.keys()) if (!нужны.has(new URL(з.url).pathname)) await кэш.delete(з);
      } catch (_) {
        // нет списка — чистим в следующий раз
      }
      await self.clients.claim();
    })(),
  );
});

/**
 * Страница: сеть, а сохранённая копия — если сети нет или она молчит дольше ТЕРПЕНИЕ_СТРАНИЦЫ_МС (быстрая первая
 * загрузка, владелец 29.11.2026: «долго грузится»; слабая связь — например, в роуминге). Пришедший позже ответ сети всё
 * равно кладётся в кэш (следующее открытие — уже с ним), а полоса «Обновить» (app/src/update) сравнивает метку сборки
 * страницы с version.json и предложит новую версию. При обычной связи — как раньше, всегда свежая страница из сети.
 */
const ТЕРПЕНИЕ_СТРАНИЦЫ_МС = 2500;
const НЕТ_СВЯЗИ_ОТВЕТ = () => new Response(НЕТ_СВЯЗИ, { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });

function страница(запрос, событие) {
  const сеть = fetch(запрос).then(async (ответ) => {
    if (ответ.ok && ответ.type === 'basic') await (await caches.open(КЭШ_СТРАНИЦЫ)).put(СТРАНИЦА, ответ.clone());
    return ответ;
  });
  // Сеть кладёт свежую копию в кэш и после того, как страница уже отдана из кэша.
  if (событие && typeof событие.waitUntil === 'function') событие.waitUntil(сеть.catch(() => undefined));
  return (async () => {
    const сохранённая = await (await caches.open(КЭШ_СТРАНИЦЫ)).match(СТРАНИЦА);
    if (!сохранённая) {
      try {
        return await сеть;
      } catch (ошибка) {
        // Первый запуск без сети (копии ещё нет): своя страница «Нет связи» вместо ошибки браузера (TWA, 29.11.2026).
        if (запрос.mode === 'navigate') return НЕТ_СВЯЗИ_ОТВЕТ();
        throw ошибка;
      }
    }
    let таймер;
    const ждать = new Promise((готово) => (таймер = setTimeout(() => готово(сохранённая), ТЕРПЕНИЕ_СТРАНИЦЫ_МС)));
    try {
      return await Promise.race([сеть.catch(() => сохранённая), ждать]);
    } finally {
      clearTimeout(таймер);
    }
  })();
}

async function файл(запрос, путь) {
  const кэш = await caches.open(КЭШ_ФАЙЛОВ);
  const есть = await кэш.match(путь);
  if (есть) return есть;
  const ответ = await fetch(запрос);
  if (ответ.ok && ответ.type === 'basic') await кэш.put(путь, ответ.clone());
  return ответ;
}

/** Скачанный аят из кэша (Range → 206 с куском), иначе — сеть, как без worker'а. */
async function аудио(запрос, путь) {
  const есть = await (await caches.open(КЭШ_АУДИО)).match(путь);
  if (!есть) return fetch(запрос);
  const диапазон = /^bytes=(\d*)-(\d*)$/.exec(запрос.headers.get('range') || '');
  if (!диапазон) return есть;
  const тело = await есть.blob();
  const размер = тело.size;
  const начало = диапазон[1] === '' ? Math.max(0, размер - Number(диапазон[2] || 0)) : Number(диапазон[1]);
  const конец = диапазон[1] !== '' && диапазон[2] !== '' ? Math.min(Number(диапазон[2]), размер - 1) : размер - 1;
  if (начало >= размер || начало > конец) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + размер } });
  return new Response(тело.slice(начало, конец + 1), {
    status: 206,
    headers: {
      'Content-Type': есть.headers.get('content-type') || 'audio/mpeg',
      'Content-Range': 'bytes ' + начало + '-' + конец + '/' + размер,
      'Content-Length': String(конец - начало + 1),
      'Accept-Ranges': 'bytes',
    },
  });
}

self.addEventListener('fetch', (событие) => {
  const запрос = событие.request;
  if (запрос.method !== 'GET') return;
  const адрес = new URL(запрос.url);
  if (адрес.origin === self.location.origin && АУДИО.test(адрес.pathname)) {
    событие.respondWith(аудио(запрос, адрес.pathname));
    return;
  }
  if (адрес.origin !== self.location.origin) return;
  if (адрес.pathname === СТРАНИЦА || адрес.pathname === ОБЛАСТЬ) событие.respondWith(страница(запрос, событие));
  else if (С_ХЭШЕМ.test(адрес.pathname)) событие.respondWith(файл(запрос, адрес.pathname));
});

self.addEventListener('message', (событие) => {
  const данные = событие.data || {};
  const порт = событие.ports && событие.ports[0];
  if (!порт) return;
  if (данные.тип === 'состояние') событие.waitUntil(состояние().then((р) => порт.postMessage(р), () => порт.postMessage({ тип: 'ошибка' })));
  else if (данные.тип === 'докачать' && typeof данные.группа === 'string') событие.waitUntil(докачать(данные.группа, порт));
});

// ── Уведомления ──

function строка(значение, предел) {
  return typeof значение === 'string' ? значение.slice(0, предел) : '';
}

/** Полезная нагрузка сервера → заголовок и параметры showNotification (всё лишнее отбрасывается). */
function разобрать(данные) {
  let д = null;
  try {
    д = данные ? данные.json() : null;
  } catch (_) {
    д = null;
  }
  if (!д || typeof д !== 'object') return null;
  const заголовок = строка(д.title, 120);
  if (!заголовок) return null;
  const адрес = Object.values(АДРЕСА).includes(д.url) ? д.url : АДРЕСА.prayer;
  const кнопки = Array.isArray(д.actions)
    ? д.actions
        .filter((к) => к && КНОПКИ.has(к.action) && typeof к.title === 'string')
        .slice(0, 2)
        .map((к) => ({ action: к.action, title: строка(к.title, 40) }))
    : [];
  return {
    заголовок,
    параметры: {
      body: строка(д.body, 240),
      tag: строка(д.tag, 80) || 'aiustaz',
      icon: ЗНАЧОК,
      badge: ЗНАЧОК_МОНО,
      lang: д.lang === 'kk' ? 'kk' : д.lang === 'uz' ? 'uz-Latn' : д.lang === 'en' ? 'en' : 'ru',
      dir: 'ltr',
      silent: д.silent === true,
      renotify: false,
      requireInteraction: false,
      timestamp: Number.isFinite(д.ts) ? д.ts : Date.now(),
      actions: кнопки,
      data: { адрес },
    },
  };
}

self.addEventListener('push', (событие) => {
  const у = разобрать(событие.data);
  if (!у) return;
  событие.waitUntil(self.registration.showNotification(у.заголовок, у.параметры));
});

self.addEventListener('notificationclick', (событие) => {
  событие.notification.close();
  const данные = событие.notification.data || {};
  const хэш = КНОПКИ.has(событие.action) ? АДРЕСА[событие.action] : Object.values(АДРЕСА).includes(данные.адрес) ? данные.адрес : АДРЕСА.prayer;
  const цель = new URL(ОБЛАСТЬ + 'index.html' + хэш, self.location.origin).href;
  событие.waitUntil(
    (async () => {
      const окна = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const окно of окна) {
        const путь = new URL(окно.url).pathname;
        if ((путь === ОБЛАСТЬ || путь === СТРАНИЦА) && 'focus' in окно) {
          await окно.focus();
          try {
            await окно.navigate(цель);
          } catch (_) {
            // окно не под этим worker'ом — оставляем его как есть, оно уже на экране
          }
          return;
        }
      }
      await self.clients.openWindow(цель);
    })(),
  );
});
