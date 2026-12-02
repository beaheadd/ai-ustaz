/**
 * Уведомления о времени намаза — связь с браузером и своим сервером: service worker, PushManager, /api/push/….
 *
 * Владелец 20.11.2026: «правильные, красивые уведомления время намаза приходило к клиенту». docs/дизайн/07-уведомления.md.
 *
 * Контракт (все функции исключений не бросают — итог строкой):
 *   естьВБраузере() → { sw, push, уведомления } — для notify/support.ts.
 *   разрешение() → 'granted' | 'denied' | 'default' | 'нет' — Notification.permission.
 *   включить(данные) → ИтогВключения — вызывать ТОЛЬКО из нажатия: сразу системный запрос разрешения (владелец 30.11.2026:
 *     «Нажимает просто, спроси разрешить» — без нашего пояснения перед ним), затем:
 *     запрос разрешения → service worker /push-sw.js (scope «/») → публичный ключ GET /api/push/key →
 *     PushManager.subscribe (userVisibleOnly) → POST /api/push/subscribe { subscription, lang, city, items } (у пункта —
 *     off: смещение пояса места в минутах, владелец 20.11.2026: время намаза для любой страны).
 *   обновить(данные) → ИтогВключения — то же без запроса разрешения (уже 'granted'): при открытии приложения и смене
 *     города/настроек; подписки нет — подписаться заново (разрешение уже есть, окна не будет).
 *   выключить() → 'выключено' | 'нет-сети' — отписка в браузере, POST /api/push/unsubscribe (сервер удаляет подписку и
 *     расписание сразу); service worker остаётся — он же работает без сети (offline/offline.ts, 27.11.2026).
 *   проверить() → 'отправлено' | 'нет-подписки' | 'часто' | 'нет-сети' | 'ошибка' — POST /api/push/test: сервер сразу
 *     шлёт «Уведомления включены» и следующий намаз своего расписания (владелец 30.11.2026).
 *   device — меткаУстройства(): случайные 16 байт этой установки (localStorage «aiustaz:push-device»; не из железа и не из
 *     аккаунта, в синхронизацию аккаунта не входит). Сервер хранит её хэш и при подписке с новым адресом удаляет прежние
 *     подписки той же установки (владелец 02.12.2026, скрин в Мекке: «Проверить уведомление» — два одинаковых на одном
 *     Android). Старый сервер ответит 400 'fields' — повтор без device, затем без sound.
 *   данные = { язык, город, пункты, звук? } — пункты из notify/schedule.ts; КООРДИНАТ НЕТ. звук (notify/schedule.ts:
 *     'азан' | 'такбир' | 'обычный' | 'тихо') уходит полем sound = ЗВУК_СЕРВЕРА[звук] ('adhan' | 'takbir' | 'silent';
 *     'phone' — без поля); сервер до 01.12.2026 ответит 400 'fields' — повтор без него.
 *   своиЗвуки() → есть ли на телефоне Android-приложение AI Ustaz со звуками азана и такбира: его сборка со звуками
 *     открывает сайт с ?snd=1 (twa/ci/twa-ci.mjs манифест) — метка запоминается (aiustaz:twa-sounds). Уведомления
 *     сайта Chrome отдаёт этому приложению (делегирование), поэтому и вкладке Chrome на том же телефоне — тоже да.
 *   причина() → { шаг, ошибка } | null — где не вышло последнее включение/обновление (владелец 01.12.2026: «уведомление не
 *     приходит… реши этот вопрос»): шаг 'разрешение' | 'sw' | 'subscribe' | 'ключ' | 'сеть' | 'сервер', ошибка — имя
 *     исключения (DOMException.name), код ответа сервера или 'sw-timeout'. Тот же итог анонимно уходит на сервер:
 *     POST /api/push/diag { step, error, browser: видБраузера(), perm } (без адреса подписки; сервер не хранит IP).
 *   видБраузера() → 'twa' | 'pwa-chrome' | 'pwa-samsung' | 'samsung' | 'chrome-android' | 'firefox-android' | 'other-android'
 *     | 'ios' | 'desktop' — для диагностики и подсказки на экране.
 *   Особые случаи: worker ещё ставится (первый запуск: install кэширует оболочку ≈ 3 МБ) — ждём его активации до
 *     ЖДАТЬ_SW_МС; подписка с другим ключом (InvalidStateError) — отписаться и подписаться снова; AbortError push-сервиса
 *     (бывает на Samsung и при первом подключении к FCM) — ещё одна попытка через 2 с.
 *   снятьСтарыйWorker() → число снятых — переезд на корень (владелец 29.11.2026: приложение на https://aiustaz.pro/, без
 *     /aiustaz): регистрации worker'а со scope …/aiustaz/ (прежние сборки) снимаются; если у такой была push-подписка —
 *     отписка в браузере и POST /api/push/unsubscribe (иначе сервер слал бы каждое уведомление дважды). Новую подписку
 *     на worker'е «/» делает обычная синхронизация (<СинхронизацияУведомлений> → обновить(), разрешение уже есть).
 *     Кэш (CacheStorage — общий у origin) не трогаем: старые файлы уберёт activate нового worker'а, скачанные аяты
 *     «aiustaz-аудио-v1» остаются. localStorage — тот же origin, на месте.
 * iPhone-приложение (оболочка ios-app/, решение владельца 30.11.2026): Web Push в WKWebView не работает — внутри
 *   оболочки с модулем LocalNotifications каждая функция ниже отдаёт работу notify/local.ts (локальные уведомления
 *   по расписанию на самом телефоне; на сервер ничего не уходит). проверить(данные) — там нужны язык и город.
 *   обновитьРазрешение() → свежее разрешение (в оболочке — асинхронный запрос к iOS; в браузере — то же, что разрешение()).
 * Адреса относительные (/api/push/…, CSP connect-src 'self'): только свой домен aiustaz.pro; без cookie и Referer.
 * Service worker — только на своём домене (на batr.kz у сайта свой SW со scope «/»: наш там не регистрируем — экран и
 * синхронизация вызывают эти функции только при поддержкаУведомлений() === 'можно').
 */
import {
  включитьЛокально,
  выключитьЛокально,
  можноЛокально,
  обновитьЛокально,
  обновитьРазрешениеЛокально,
  проверитьЛокально,
  разрешениеЛокально,
} from './local';
import { языкСервера } from '../i18n/languages';
import { ЗВУК_СЕРВЕРА, type ЗвукУведомления, type ПунктРасписания } from './schedule';
import type { ЕстьВБраузере } from './support';

export const АДРЕС_SW = '/push-sw.js';
export const ОБЛАСТЬ_SW = '/';
/** Область worker'а сборок до переезда на корень (до 29.11.2026). */
export const СТАРАЯ_ОБЛАСТЬ_SW = '/aiustaz/';
const API = '/api/push/';
const ТАЙМАУТ_МС = 15_000;

/** звук — выбор человека (notify/schedule.ts ЗвукУведомления): Web Push — полем sound (ЗВУК_СЕРВЕРА), iPhone-приложение — само. */
export type ДанныеРасписания = { язык: import('../i18n/languages').Язык; город: string; пункты: readonly ПунктРасписания[]; звук?: ЗвукУведомления };
export type ИтогВключения = 'включено' | 'отказ' | 'закрыто' | 'нет-поддержки' | 'нет-сети' | 'ошибка' | 'нет-разрешения';
export type ШагОшибки = 'разрешение' | 'sw' | 'subscribe' | 'ключ' | 'сеть' | 'сервер';
export type Причина = { шаг: ШагОшибки; ошибка: string };
/** Сколько ждать активации worker'а: при первом запуске он сначала кэширует оболочку (≈ 3 МБ) — на мобильной сети это дольше 10 с. */
const ЖДАТЬ_SW_МС = 45_000;

type Окно = typeof globalThis & { PushManager?: unknown; Notification?: { permission: string; requestPermission: () => Promise<string> } };

function окно(): Окно | null {
  return typeof window !== 'undefined' && typeof navigator !== 'undefined' ? (window as Окно) : null;
}

export function естьВБраузере(): ЕстьВБраузере {
  const о = окно();
  if (!о) return { sw: false, push: false, уведомления: false };
  return { sw: 'serviceWorker' in navigator, push: 'PushManager' in о, уведомления: 'Notification' in о, локальные: можноЛокально() };
}

export function разрешение(): 'granted' | 'denied' | 'default' | 'нет' {
  if (можноЛокально()) return разрешениеЛокально();
  const п = окно()?.Notification?.permission;
  return п === 'granted' || п === 'denied' || п === 'default' ? п : 'нет';
}

export async function обновитьРазрешение(): Promise<'granted' | 'denied' | 'default' | 'нет'> {
  if (можноЛокально()) return обновитьРазрешениеЛокально();
  return разрешение();
}

async function запрос(путь: string, тело?: unknown): Promise<Response> {
  const отмена = new AbortController();
  const таймер = setTimeout(() => отмена.abort(), ТАЙМАУТ_МС);
  try {
    return await fetch(API + путь, {
      method: тело === undefined ? 'GET' : 'POST',
      headers: тело === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: тело === undefined ? undefined : JSON.stringify(тело),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      signal: отмена.signal,
    });
  } finally {
    clearTimeout(таймер);
  }
}

function изBase64url(строка: string): Uint8Array<ArrayBuffer> {
  const б = строка.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (строка.length % 4)) % 4);
  const сырое = atob(б);
  const байты = new Uint8Array(new ArrayBuffer(сырое.length));
  for (let i = 0; i < сырое.length; i++) байты[i] = сырое.charCodeAt(i);
  return байты;
}

function тотЖеКлюч(подписка: PushSubscription, ключ: Uint8Array): boolean {
  const был = подписка.options?.applicationServerKey;
  if (!был) return true; // браузер не сообщает ключ — не трогаем (InvalidStateError ниже переподпишет)
  const б = new Uint8Array(был);
  return б.length === ключ.length && б.every((х, i) => х === ключ[i]);
}

let последняя: Причина | null = null;

/** Где не вышло последнее включение или обновление (null — вышло). */
export function причина(): Причина | null {
  return последняя;
}

const МЕТКА_ЗВУКОВ = 'aiustaz:twa-sounds';
const МЕТКА_УСТРОЙСТВА = 'aiustaz:push-device';

/** Случайная метка этой установки для сервера (одна подписка на установку); нет localStorage или crypto — null. */
export function меткаУстройства(): string | null {
  try {
    let м = localStorage.getItem(МЕТКА_УСТРОЙСТВА);
    if (!м || !/^[\w-]{16,64}$/.test(м)) {
      const б = new Uint8Array(16);
      crypto.getRandomValues(б);
      м = btoa(String.fromCharCode(...б)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
      localStorage.setItem(МЕТКА_УСТРОЙСТВА, м);
    }
    return м;
  } catch {
    return null;
  }
}

export function своиЗвуки(): boolean {
  try {
    if (/[?&]snd=1(?:&|$)/.test(location.search)) localStorage.setItem(МЕТКА_ЗВУКОВ, '1');
    return localStorage.getItem(МЕТКА_ЗВУКОВ) === '1';
  } catch {
    return false;
  }
}

/** Вид браузера для диагностики (без версии и модели телефона). */
export function видБраузера(): string {
  if (typeof navigator === 'undefined') return 'other';
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua)) return 'ios';
  if (!/Android/.test(ua)) return 'desktop';
  let пв = false;
  try {
    if (/source=twa/.test(location.search) || document.referrer.startsWith('android-app://')) return 'twa';
    пв = matchMedia('(display-mode: standalone)').matches;
  } catch {
    // нет matchMedia — обычный браузер
  }
  const б = /SamsungBrowser/.test(ua) ? 'samsung' : /Firefox/.test(ua) ? 'firefox' : /Chrome\//.test(ua) ? 'chrome' : 'other';
  return пв ? 'pwa-' + б : б + '-android';
}

function имя(е: unknown): string {
  const и = (е as { name?: unknown })?.name;
  const м = (е as { message?: unknown })?.message;
  return м === 'sw-timeout' ? м : typeof и === 'string' && /^[A-Za-z]\w{0,39}$/.test(и) ? и : 'Error';
}

/** Запомнить, где не вышло, и анонимно сообщить серверу (ответ не ждём). Возвращает итог для экрана. */
function не_вышло(шаг: ШагОшибки, ошибка: string, итог: ИтогВключения): ИтогВключения {
  последняя = { шаг, ошибка };
  const perm = окно()?.Notification?.permission ?? 'нет';
  void запрос('diag', { step: шаг, error: ошибка, browser: видБраузера(), perm }).catch(() => null);
  return итог;
}

class ОшибкаШага extends Error {
  шаг: ШагОшибки;
  код: string;
  итог: ИтогВключения;
  constructor(шаг: ШагОшибки, код: string, итог: ИтогВключения = 'ошибка') {
    super(код);
    this.шаг = шаг;
    this.код = код;
    this.итог = итог;
  }
}

/** Активный worker регистрации: ждём установку и активацию (не дольше ЖДАТЬ_SW_МС). */
function активный(рег: ServiceWorkerRegistration): Promise<ServiceWorkerRegistration> {
  if (рег.active) return Promise.resolve(рег);
  return new Promise((готово, нет) => {
    const таймер = setTimeout(() => нет(new Error('sw-timeout')), ЖДАТЬ_SW_МС);
    const w = рег.installing ?? рег.waiting;
    w?.addEventListener('statechange', () => {
      if (рег.active) {
        clearTimeout(таймер);
        готово(рег);
      } else if (w.state === 'redundant') {
        clearTimeout(таймер);
        нет(new Error('sw-timeout'));
      }
    });
    // На случай, если worker сменился, пока ставились слушатели, — общий ready (у страницы он тот же «/»).
    void navigator.serviceWorker.ready.then(() => {
      if (рег.active) {
        clearTimeout(таймер);
        готово(рег);
      }
    });
  });
}

async function регистрация(): Promise<ServiceWorkerRegistration> {
  const sw = navigator.serviceWorker;
  let рег = await sw.getRegistration(ОБЛАСТЬ_SW);
  const скрипт = рег && (рег.active || рег.waiting || рег.installing)?.scriptURL;
  // Нет нашего worker'а в области «/» (или там чужой скрипт) — ставим свой; он заменит прежний.
  if (!рег || !скрипт?.endsWith(АДРЕС_SW)) рег = await sw.register(АДРЕС_SW, { scope: ОБЛАСТЬ_SW, updateViaCache: 'none' });
  return активный(рег);
}

const пауза = (мс: number) => new Promise((готово) => setTimeout(готово, мс));

async function подписка(рег: ServiceWorkerRegistration): Promise<PushSubscription> {
  let ответ: Response;
  try {
    ответ = await запрос('key');
  } catch {
    throw new ОшибкаШага('сеть', 'key', 'нет-сети');
  }
  if (!ответ.ok) throw new ОшибкаШага('ключ', 'http-' + ответ.status);
  const { key } = (await ответ.json().catch(() => ({}))) as { key?: string };
  if (typeof key !== 'string' || key.length < 80) throw new ОшибкаШага('ключ', 'bad-key');
  const ключ = изBase64url(key);
  const pm = рег.pushManager;
  let п = await pm.getSubscription().catch(() => null);
  if (п && !тотЖеКлюч(п, ключ)) {
    await п.unsubscribe().catch(() => false); // ключ сервера сменился — старая подписка недействительна
    п = null;
  }
  if (п) return п;
  const новая = () => pm.subscribe({ userVisibleOnly: true, applicationServerKey: ключ });
  try {
    return await новая();
  } catch (е) {
    const и = имя(е);
    // Подписка с другим ключом (браузер не сообщил его выше) — снять и подписаться заново; AbortError push-сервиса — ещё раз.
    if (и === 'InvalidStateError') await (await pm.getSubscription().catch(() => null))?.unsubscribe().catch(() => false);
    else if (и === 'AbortError') await пауза(2000);
    else throw new ОшибкаШага('subscribe', и);
    try {
      return await новая();
    } catch (е2) {
      throw new ОшибкаШага('subscribe', имя(е2));
    }
  }
}

async function отправить(п: PushSubscription, данные: ДанныеРасписания): Promise<ИтогВключения> {
  const json = п.toJSON();
  const тело: Record<string, unknown> = {
    subscription: { endpoint: json.endpoint, keys: json.keys, expirationTime: json.expirationTime ?? null },
    lang: языкСервера(данные.язык), // bn — сервер пока не знает: уведомление по-английски (languages.ts)
    city: данные.город,
    items: данные.пункты,
  };
  const звук = данные.звук ? ЗВУК_СЕРВЕРА[данные.звук] : 'phone';
  if (звук !== 'phone') тело.sound = звук;
  const метка = меткаУстройства();
  if (метка) тело.device = метка;
  let ответ: Response;
  try {
    ответ = await запрос('subscribe', тело);
    // Сервер до 02.12.2026 не знает поля device, до 01.12.2026 — sound (400 'fields'): повтор без device, затем без sound.
    for (const поле of ['device', 'sound']) {
      if (ответ.status !== 400 || !(поле in тело) || (await ответ.clone().json().catch(() => ({}))).ошибка !== 'fields') continue;
      delete тело[поле];
      ответ = await запрос('subscribe', тело);
    }
  } catch {
    return не_вышло('сеть', 'subscribe', 'нет-сети');
  }
  if (ответ.ok) {
    последняя = null;
    return 'включено';
  }
  const код = String(((await ответ.json().catch(() => ({}))) as { ошибка?: unknown }).ошибка ?? '');
  return не_вышло('сервер', /^[a-z][a-z._]{0,30}$/.test(код) ? код : 'http-' + ответ.status, 'ошибка');
}

async function подписатьИОтправить(данные: ДанныеРасписания): Promise<ИтогВключения> {
  let рег: ServiceWorkerRegistration;
  try {
    рег = await регистрация();
  } catch (е) {
    return не_вышло('sw', имя(е), 'ошибка');
  }
  try {
    return await отправить(await подписка(рег), данные);
  } catch (е) {
    return е instanceof ОшибкаШага ? не_вышло(е.шаг, е.код, е.итог) : не_вышло('subscribe', имя(е), 'ошибка');
  }
}

export async function включить(данные: ДанныеРасписания): Promise<ИтогВключения> {
  if (можноЛокально()) return включитьЛокально(данные);
  const о = окно();
  const есть = естьВБраузере();
  if (!о || !есть.sw || !есть.push || !есть.уведомления || !о.Notification) return 'нет-поддержки';
  if (о.Notification.permission === 'denied') return не_вышло('разрешение', 'denied-before', 'отказ');
  if (о.Notification.permission !== 'granted') {
    let ответ: string;
    try {
      ответ = await о.Notification.requestPermission();
    } catch (е) {
      return не_вышло('разрешение', имя(е), 'ошибка');
    }
    // TWA (Android 13+): ответ даёт приложение (делегирование, POST_NOTIFICATIONS) — 'denied' бывает и без окна.
    if (ответ === 'denied') return не_вышло('разрешение', 'denied', 'отказ');
    if (ответ !== 'granted') return не_вышло('разрешение', ответ || 'default', 'закрыто');
  }
  return подписатьИОтправить(данные);
}

export async function обновить(данные: ДанныеРасписания): Promise<ИтогВключения> {
  if (можноЛокально()) return обновитьЛокально(данные);
  const есть = естьВБраузере();
  if (!есть.sw || !есть.push || !есть.уведомления) return 'нет-поддержки';
  if (разрешение() !== 'granted') return 'нет-разрешения';
  return подписатьИОтправить(данные);
}

async function текущаяПодписка(): Promise<{ рег: ServiceWorkerRegistration | undefined; п: PushSubscription | null }> {
  if (!естьВБраузере().sw) return { рег: undefined, п: null };
  const рег = await navigator.serviceWorker.getRegistration(ОБЛАСТЬ_SW).catch(() => undefined);
  const п = рег ? await рег.pushManager.getSubscription().catch(() => null) : null;
  return { рег, п };
}

export async function выключить(): Promise<'выключено' | 'нет-сети'> {
  if (можноЛокально()) return выключитьЛокально();
  try {
    const { п } = await текущаяПодписка();
    let итог: 'выключено' | 'нет-сети' = 'выключено';
    if (п) {
      const endpoint = п.endpoint;
      await п.unsubscribe().catch(() => false);
      try {
        const ответ = await запрос('unsubscribe', { endpoint });
        if (!ответ.ok && ответ.status >= 500) итог = 'нет-сети';
      } catch {
        итог = 'нет-сети'; // в браузере отписка уже есть: push-сервис ответит серверу 410, и он удалит данные сам
      }
    }
    // Worker не снимаем: он же держит приложение без сети (владелец 27.11.2026); push без подписки не придёт.
    return итог;
  } catch {
    return 'выключено';
  }
}

export async function проверить(данные?: Pick<ДанныеРасписания, 'язык' | 'город'> & { пункты?: ДанныеРасписания['пункты'] }): Promise<'отправлено' | 'нет-подписки' | 'часто' | 'нет-сети' | 'ошибка'> {
  if (можноЛокально()) return данные ? проверитьЛокально(данные) : 'ошибка';
  try {
    const { п } = await текущаяПодписка();
    if (!п) return 'нет-подписки';
    const ответ = await запрос('test', { endpoint: п.endpoint });
    if (ответ.ok) return 'отправлено';
    if (ответ.status === 404 || ответ.status === 410) return 'нет-подписки';
    if (ответ.status === 429) return 'часто';
    return 'ошибка';
  } catch {
    return 'нет-сети';
  }
}

/** Переезд с /aiustaz/ на корень (29.11.2026): снять прежние регистрации worker'а и их push-подписки (см. шапку). */
export async function снятьСтарыйWorker(): Promise<number> {
  if (!естьВБраузере().sw) return 0;
  let снято = 0;
  try {
    const все = await navigator.serviceWorker.getRegistrations();
    for (const рег of все) {
      let область: string;
      try {
        область = new URL(рег.scope).pathname;
      } catch {
        continue;
      }
      if (область !== СТАРАЯ_ОБЛАСТЬ_SW) continue;
      const п = await рег.pushManager?.getSubscription().catch(() => null);
      if (п) {
        const endpoint = п.endpoint;
        await п.unsubscribe().catch(() => false);
        // Нет сети — не страшно: push-сервис ответит серверу 410 на старый адрес, и сервер удалит его сам.
        await запрос('unsubscribe', { endpoint }).catch(() => null);
      }
      if (await рег.unregister().catch(() => false)) снято += 1;
    }
  } catch {
    // getRegistrations недоступен (приватный режим и т. п.) — нечего снимать
  }
  return снято;
}
