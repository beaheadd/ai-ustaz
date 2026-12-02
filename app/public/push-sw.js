/*
 * AI Ustaz — service worker: уведомления о намазе и работа без сети. Область «/» aiustaz.pro (29.11.2026; прежний
 * /aiustaz/ снимает страница — notify/push.ts снятьСтарыйWorker). Перехватывает ТОЛЬКО свою страницу (/, /index.html),
 * свои файлы с хэшем (С_ХЭШЕМ) и скачанные аяты /aiustaz-audio/…; /api/, /admin/ и прочее — мимо. На batr.kz не ставится.
 * 1) Уведомления (20.11.2026; docs/дизайн/07-уведомления.md): текст собирает сервер (server/push.py), по нажатию —
 *    #/prayer, #/qibla, #/notifications или экран «Азан» #/adhan?a=1&p=… (02.12.2026). Без звука от себя, без текста Корана (правило 9). «Одно живое уведомление»
 *    (владелец 30.11.2026: «постоянно на экране блокировки… как саджда»): намаз, напоминание и «Уведомления включены»
 *    (kind prayer|soon|test) — под одним тегом ЖИВОЙ: новое заменяет прежнее, со звуком (renotify), «Тихо» (silent) —
 *    тихо. Азан и такбир (владелец 01.12.2026; sound adhan|takbir) — метка «:adhan»/«:takbir» в конце тега: по ней
 *    Android-приложение выбирает канал со своим звуком и снимает метку (twa/ci/twa-ci.mjs звуки). Сервер до 30.11 шлёт
 *    тот же kind — тоже живое. 02.12.2026 (два одинаковых на Android): сборка из Google Play метку не снимает — живые с
 *    другим вариантом тега перед показом закрываем; повтор того же push не показываем.
 * 2) Без сети (27.11.2026): список файлов — offline/files.<хэш>.json (подставляет after-export); оболочка — при
 *    установке, группы — по «докачать» со страницы; cache-first только для файлов с хэшем; index.html — сеть, без неё
 *    (или дольше 2,5 с) — копия; копии нет — страница «Нет связи» (НЕТ_СВЯЗИ). Внешних адресов нет (check-dist, п. 10).
 * 3) Скачанное чтение кари и записи зикров (27.11 и 30.11.2026): кэш «aiustaz-аудио-v1» кладёт страница
 *    (src/audio/download.ts); worker отдаёт оттуда (с Range), чего нет — из сети. Этот кэш при обновлении не чистит.
 */
'use strict';

const ЗНАЧОК = '__ЗНАЧОК__';
const ЗНАЧОК_МОНО = '__ЗНАЧОК_МОНО__';
const ОБЛАСТЬ = '/';
const АДРЕСА = { prayer: '#/prayer', qibla: '#/qibla', notifications: '#/notifications' };
const КНОПКИ = new Set(['prayer', 'qibla']);
const АЗАН = /^#\/adhan\?(?:a=1&)?p=(?:fajr|dhuhr|asr|maghrib|isha)$/;
const свой = (а) => Object.values(АДРЕСА).includes(а) || АЗАН.test(а);
const ЖИВОЙ = 'aiustaz-namaz';
const ЖИВЫЕ = new Set(['prayer', 'soon', 'test']);
const СВОИ_ЗВУКИ = new Set(['adhan', 'takbir']);
// Живые теги: общий (с меткой звука), «включены» и по намазу и дню (worker'ы до 30.11.2026).
const ЖИВЫЕ_ТЕГИ = /^aiustaz-(?:namaz(?::[a-z]+)?|test|(?:soon-)?[a-z]+-\d{4}-\d{2}-\d{2})$/;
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
// Аяты зеркала (/aiustaz-audio/<битрейт>/<издание>/<n>.mp3) и зикры (/aiustaz-audio/hisn/<n>.mp3).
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

/** Ждёт ли новый worker своей очереди (тогда загрузки этого — прервать). */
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
 * Страница: сеть; копия — если сети нет или она молчит дольше ТЕРПЕНИЕ_СТРАНИЦЫ_МС (владелец 29.11.2026: «долго
 * грузится»). Поздний ответ сети всё равно кладётся в кэш; новую версию предложит полоса «Обновить» (app/src/update).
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
        // Первый запуск без сети: своя страница «Нет связи» (TWA, 29.11.2026).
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
  const адрес = свой(д.url) ? д.url : АДРЕСА.prayer;
  const кнопки = Array.isArray(д.actions)
    ? д.actions
        .filter((к) => к && КНОПКИ.has(к.action) && typeof к.title === 'string')
        .slice(0, 2)
        .map((к) => ({ action: к.action, title: строка(к.title, 40) }))
    : [];
  const живое = ЖИВЫЕ.has(д.kind);
  const тихо = д.silent === true;
  return {
    заголовок,
    живое,
    параметры: {
      body: строка(д.body, 240),
      tag: живое ? ЖИВОЙ + (СВОИ_ЗВУКИ.has(д.sound) ? ':' + д.sound : '') : строка(д.tag, 80) || 'aiustaz',
      icon: ЗНАЧОК,
      badge: ЗНАЧОК_МОНО,
      lang: д.lang === 'kk' ? 'kk' : д.lang === 'uz' ? 'uz-Latn' : д.lang === 'en' ? 'en' : 'ru',
      dir: 'ltr',
      silent: тихо,
      renotify: живое && !тихо,
      requireInteraction: false,
      timestamp: Number.isFinite(д.ts) ? д.ts : Date.now(),
      actions: кнопки,
      data: { адрес },
    },
  };
}

/** Закрыть живые с другим тегом; true — это же уведомление уже на экране. */
async function прибрать(у) {
  const п = у.параметры;
  let есть = [];
  try {
    есть = (await self.registration.getNotifications()) || [];
  } catch (_) {
    return false; // старый движок — как раньше
  }
  let уже = false;
  for (const н of есть) {
    if (н.tag === п.tag) уже = уже || (н.title === у.заголовок && н.body === п.body && н.timestamp === п.timestamp);
    else if (у.живое && ЖИВЫЕ_ТЕГИ.test(н.tag || '')) н.close();
  }
  return уже;
}

async function показать(у) {
  if (await прибрать(у)) return;
  const п = у.параметры;
  // Не принял параметры (старый движок) — показать проще: уведомление о намазе важнее кнопок.
  await self.registration.showNotification(у.заголовок, п).catch(() => self.registration.showNotification(у.заголовок, { body: п.body, tag: п.tag, icon: п.icon, data: п.data }));
}

self.addEventListener('push', (событие) => {
  const у = разобрать(событие.data);
  if (у) событие.waitUntil(показать(у));
});

self.addEventListener('notificationclick', (событие) => {
  событие.notification.close();
  const данные = событие.notification.data || {};
  const хэш = КНОПКИ.has(событие.action) ? АДРЕСА[событие.action] : свой(данные.адрес) ? данные.адрес : АДРЕСА.prayer;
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
