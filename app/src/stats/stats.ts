/**
 * Своя статистика посещений: какие экраны открывали и сколько времени. Только на aiustaz.pro, только своему серверу.
 *
 * Владелец 27.11.2026: «Сколько человек зашло, сколько человек пользовались, какие страницы смотрели, сколько времени
 * находились на сайте… начнем уже фиксировать людей». Сервер и админка — server/stats.py, admin/;
 * docs/дизайн/12-админка-и-статистика.md. CLAUDE.md: без рекламы, рекламного трекинга и сторонней аналитики.
 * Владелец 30.11.2026 (закрытое тестирование Google Play): «сколько скачали приложение с сайта, сколько пользуются, что
 * смотрят… из каких городов, стран» → как открыли (src: web / pwa — с сайта / twa — Google Play, source.ts), событие
 * «установлено» (appinstalled), действия (actions.ts: проверка голосом, «Страницами»), коммит сборки (ver). Страну и
 * город определяет сервер по IP (server/geo.py) — с устройства ни места, ни координат не уходит.
 * Владелец 29.11.2026 (Google Analytics не ставим — «Ок делай 3 пункта»): откуда пришли — только ГРУППА источника
 * (google, instagram, … или домен второго уровня, stats/referrer.ts) и метки ссылки utm_source / utm_medium / utm_campaign
 * (снимок при загрузке — stats/landing.ts, метки сразу убираются из адреса); iPhone-приложение — src ios.
 * Владелец 02.12.2026 («Реально 100 человек пользуются?» → отсеять ботов и наши автоматические проверки — «Да»): wd: 1, если
 * navigator.webdriver === true (браузер под управлением Playwright / Selenium и т. п.) — сервер не считает такой заход
 * человеком; у людей поля нет. Персональных данных в нём нет. Строку браузера по-прежнему не шлём (заголовок запроса
 * сервер сводит у себя к «автомат / встроенный браузер мессенджера» — server/stats.py).
 *
 * Что уходит (POST /api/stats/e, свой домен, без cookie): случайный анонимный id устройства (localStorage
 * aiustaz:sid.v1) и сеанса, язык, класс устройства (phone/tablet/desktop, семейство ОС — без строки браузера),
 * открыто ли как установленное приложение и как (src), флаг автоматизации (wd, только если есть), откуда пришли (только группа источника и UTM-метки, один раз за
 * загрузку страницы — в первом пакете), коммит сборки,
 * путь экрана латиницей (quran/sura) и номер (сура, хадис, урок), пульс раз в 30 с, пока страница видна, действия.
 * Ни координат, ни текста поиска, ни записей голоса.
 * Не отправляем: не веб; не aiustaz.pro (batr.kz, тесты) — кроме флага localStorage «aiustaz:stats-test» = «1» для
 * e2e; при «Не отслеживать» (doNotTrack / globalPrivacyControl); когда человек выключил в «Ещё» → «Статистика».
 *
 * Контракт:
 *   статистикаВключена() / задатьСтатистику(вкл) — переключатель (localStorage aiustaz:stats-off.v1 = «1» — выключено)
 *   можноСчитать() — все условия выше
 *   запуститьСтатистику(язык: () => string) → стоп()  — из App.tsx один раз: пульс, отправка при скрытии,
 *     appinstalled → {t:'i'}, событие окна «aiustaz:действие» (actions.ts) → {t:'a', s}
 *   отметитьЭкран(хэш) — при смене верхнего экрана ('#/quran/sura?n=2&a=5' → экран quran/sura, номер 2)
 *   ключЭкрана(хэш) → { s, n? } — чистая
 */
import { Platform } from 'react-native';
import { МЕТКА_UA_IOS, видХоста } from '../install/platform';
import { СОБЫТИЕ_ДЕЙСТВИЯ } from './actions';
import { взятьСнимокВхода } from './landing';
import type { МеткиUTM } from './referrer';
import { источникЗапуска, type ИсточникЗапуска } from './source';

const КЛЮЧ_ID = 'aiustaz:sid.v1';
const КЛЮЧ_ВЫКЛ = 'aiustaz:stats-off.v1';
const КЛЮЧ_ТЕСТА = 'aiustaz:stats-test';
const КЛЮЧ_ИСТОЧНИКА = 'aiustaz:source.v1';
const ДЕЙСТВИЯ = new Set(['check', 'pages']);
const АДРЕС = '/api/stats/e';
const ПУЛЬС_МС = 30_000;
const ТИШИНА_МС = 30 * 60_000;

type Событие = { t: 'o' | 'v' | 'b' | 'i' | 'a'; s?: string; n?: number; d?: number };

let очередь: Событие[] = [];
let сеанс = '';
let последняя = 0;
let экран = '';
let отсчёт = 0;
let язык: () => string = () => '-';
let откуда = '';
let метки: МеткиUTM | null = null;
let источник: ИсточникЗапуска | null = null;

function хранилище(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function случайный(): string {
  const б = new Uint8Array(15);
  crypto.getRandomValues(б);
  return btoa(String.fromCharCode(...б)).replace(/\+/g, '-').replace(/\//g, '_');
}

export function статистикаВключена(): boolean {
  return хранилище()?.getItem(КЛЮЧ_ВЫКЛ) !== '1';
}

export function задатьСтатистику(вкл: boolean): void {
  const х = хранилище();
  try {
    if (вкл) х?.removeItem(КЛЮЧ_ВЫКЛ);
    else х?.setItem(КЛЮЧ_ВЫКЛ, '1');
  } catch {
    // нет хранилища — останется как было
  }
  if (!вкл) очередь = [];
}

export function можноСчитать(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  if (!статистикаВключена()) return false;
  const н = navigator as Navigator & { globalPrivacyControl?: boolean };
  if (н.doNotTrack === '1' || н.globalPrivacyControl === true) return false;
  if (видХоста(window.location?.hostname) === 'свой') return true;
  return хранилище()?.getItem(КЛЮЧ_ТЕСТА) === '1';
}

export function ключЭкрана(хэш: string): { s: string; n?: number } {
  const [путь, запрос = ''] = хэш.replace(/^#\/?/, '').split('?');
  const части = путь.split('/').filter(Boolean);
  let n: number | undefined;
  const м = /(?:^|&)n=(\d{1,6})(?:&|$)/.exec(запрос);
  if (м) n = Number(м[1]);
  else if (части.length > 1 && /^\d{1,6}$/.test(части[части.length - 1])) n = Number(части.pop());
  const s = части.join('/').toLowerCase().replace(/[^a-z0-9/-]/g, '').slice(0, 40);
  return n === undefined ? { s } : { s, n };
}

function устройство(): { dev: string; os: string } {
  const u = navigator.userAgent || '';
  const os = /Android/i.test(u) ? 'android' : /iPhone|iPad|iPod/i.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1) ? 'ios'
    : /Windows/i.test(u) ? 'windows' : /Macintosh/i.test(u) ? 'mac' : /Linux/i.test(u) ? 'linux' : 'other';
  const dev = /iPad|Tablet/i.test(u) || (os === 'android' && !/Mobile/i.test(u)) || (os === 'ios' && !/iPhone|iPod/.test(u)) ? 'tablet'
    : /Mobi|iPhone|Android/i.test(u) ? 'phone' : 'desktop';
  return { dev, os };
}

function установлено(): boolean {
  try {
    return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  } catch {
    return false;
  }
}

/** Как открыли — один раз за запуск страницы; явную метку (?source=, реферер TWA) запоминаем на устройстве и во вкладке. */
function какОткрыли(): ИсточникЗапуска {
  if (источник) return источник;
  const х = хранилище();
  let вкладка: Storage | null = null;
  try {
    вкладка = window.sessionStorage ?? null;
  } catch {
    вкладка = null;
  }
  let р = { источник: 'web' as ИсточникЗапуска, явный: null as 'pwa' | 'twa' | null };
  try {
    р = источникЗапуска({
      поиск: window.location?.search ?? '',
      реферер: document.referrer ?? '',
      автономно: установлено(),
      оболочкаIOS: (navigator.userAgent || '').includes(МЕТКА_UA_IOS),
      запомнено: х?.getItem(КЛЮЧ_ИСТОЧНИКА) ?? null,
      вкладка: вкладка?.getItem(КЛЮЧ_ИСТОЧНИКА) ?? null,
    });
  } catch {
    // нет хранилища — как вкладка браузера
  }
  if (р.явный) {
    try {
      х?.setItem(КЛЮЧ_ИСТОЧНИКА, р.явный);
      вкладка?.setItem(КЛЮЧ_ИСТОЧНИКА, р.явный);
    } catch {
      // не запомнили — определим заново при следующем запуске
    }
  }
  источник = р.источник;
  return источник;
}

/** Коммит сборки из <meta name="aiustaz-commit"> (ставит after-export) — 7 знаков; нет метки — ''. */
function версияСборки(): string {
  try {
    const з = document.querySelector('meta[name="aiustaz-commit"]')?.getAttribute('content')?.trim().toLowerCase() ?? '';
    return /^[0-9a-f]{7,40}$/.test(з) ? з.slice(0, 7) : '';
  } catch {
    return '';
  }
}

function sid(): string {
  const х = хранилище();
  let з = х?.getItem(КЛЮЧ_ID) ?? '';
  if (!/^[A-Za-z0-9_-]{16,32}$/.test(з)) {
    з = случайный();
    try {
      х?.setItem(КЛЮЧ_ID, з);
    } catch {
      // без хранилища — id на один заход
    }
  }
  return з;
}

/** Новый сеанс после 30 минут тишины (и при первом событии). */
function продлить(сейчас: number): void {
  if (!сеанс || сейчас - последняя > ТИШИНА_МС) {
    сеанс = случайный();
    очередь.push({ t: 'o' });
    // Откуда пришли — один раз за загрузку страницы (следующий сеанс в той же вкладке — уже не «с Google»).
    const вход = взятьСнимокВхода();
    if (вход.группа !== 'direct') откуда = вход.группа;
    if (Object.keys(вход.utm).length) метки = вход.utm;
  }
  последняя = сейчас;
}

function отправить(при_уходе: boolean): void {
  if (!очередь.length || !можноСчитать()) {
    очередь = [];
    return;
  }
  const { dev, os } = устройство();
  const тело = JSON.stringify({
    v: 1, sid: sid(), sess: сеанс, lang: язык(), dev, os, st: установлено() ? 1 : 0, src: какОткрыли(), ref: откуда, ver: версияСборки(),
    ...(метки ? { utm: метки } : {}),
    ...(navigator.webdriver === true ? { wd: 1 } : {}),
    ev: очередь.splice(0, 60),
  });
  откуда = '';
  метки = null;
  try {
    if (при_уходе && typeof navigator.sendBeacon === 'function') {
      navigator.sendBeacon(АДРЕС, new Blob([тело], { type: 'application/json' }));
    } else {
      void fetch(АДРЕС, { method: 'POST', body: тело, headers: { 'Content-Type': 'application/json' }, credentials: 'omit', keepalive: true })
        .catch(() => undefined);
    }
  } catch {
    // статистика не должна мешать приложению
  }
}

function пульс(при_уходе = false): void {
  const сейчас = Date.now();
  if (отсчёт) {
    const d = Math.min(60, Math.round((сейчас - отсчёт) / 1000));
    if (d > 0) {
      продлить(сейчас);
      очередь.push({ t: 'b', s: экран, d });
    }
  }
  отсчёт = document.visibilityState === 'visible' && !при_уходе ? сейчас : 0;
  отправить(при_уходе);
}

export function отметитьЭкран(хэш: string): void {
  if (!можноСчитать()) return;
  const сейчас = Date.now();
  if (отсчёт) пульс(); // время — прежнему экрану
  const к = ключЭкрана(хэш);
  экран = к.s;
  продлить(сейчас);
  очередь.push({ t: 'v', ...к });
  if (!отсчёт && document.visibilityState === 'visible') отсчёт = сейчас;
  отправить(false);
}

export function запуститьСтатистику(получитьЯзык: () => string): () => void {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return () => undefined;
  язык = получитьЯзык;
  отсчёт = document.visibilityState === 'visible' ? Date.now() : 0;
  const таймер = setInterval(() => {
    if (можноСчитать() && document.visibilityState === 'visible') пульс();
  }, ПУЛЬС_МС);
  const видимость = () => {
    if (!можноСчитать()) return;
    if (document.visibilityState === 'hidden') пульс(true);
    else {
      отсчёт = Date.now();
      if (Date.now() - последняя > ТИШИНА_МС) {
        продлить(Date.now());
        очередь.push({ t: 'v', s: экран });
        отправить(false);
      }
    }
  };
  const уход = () => можноСчитать() && пульс(true);
  // Отдельные события: браузер поставил приложение (appinstalled) и действия без экрана (actions.ts).
  const отдельно = (е: Событие) => {
    if (!можноСчитать()) return;
    продлить(Date.now());
    очередь.push(е);
    отправить(false);
  };
  const установили = () => отдельно({ t: 'i' });
  const действие = (е: Event) => {
    const имя = (е as CustomEvent<unknown>).detail;
    if (typeof имя === 'string' && ДЕЙСТВИЯ.has(имя)) отдельно({ t: 'a', s: имя });
  };
  document.addEventListener('visibilitychange', видимость);
  window.addEventListener('pagehide', уход);
  window.addEventListener('appinstalled', установили);
  window.addEventListener(СОБЫТИЕ_ДЕЙСТВИЯ, действие);
  return () => {
    clearInterval(таймер);
    document.removeEventListener('visibilitychange', видимость);
    window.removeEventListener('pagehide', уход);
    window.removeEventListener('appinstalled', установили);
    window.removeEventListener(СОБЫТИЕ_ДЕЙСТВИЯ, действие);
  };
}
