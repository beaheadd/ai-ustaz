/**
 * «Откуда пришли» для своей статистики — чистые функции без импортов (тест — scripts/test-stats-source.mjs).
 *
 * Решение владельца 29.11.2026: тег Google Analytics / gtag НЕ ставим (CLAUDE.md: без сторонней аналитики и рекламного
 * трекинга; QML; «трекинга нет» в анкетах магазинов). Вместо него — «Ок делай 3 пункта»: в нашей «Статистике» — откуда
 * пришли (группа источника) и кампании (UTM). Сервер — server/stats.py (группа_источника, метка_utm — те же правила).
 *
 * Приватность: с устройства уходит ТОЛЬКО группа (google, instagram, … или домен второго уровня другого сайта) и три
 * метки ссылки utm_source / utm_medium / utm_campaign в нашем виде. Полный адрес реферера, путь, параметры поиска (q=…),
 * прочие параметры и IP — не отправляются. После чтения метки убираются из адресной строки (адресБезМеток).
 *
 * Контракт:
 *   ГРУППЫ — известные группы: direct (прямой заход), google, yandex, bing, instagram, facebook, whatsapp, telegram,
 *     tiktok, youtube, vk, batr.kz, app (другое приложение Android), other (адрес без домена);
 *   группаХоста(хост) → группа или домен второго уровня (news.example.com → example.com, kaspi.com.kz → kaspi.com.kz);
 *   группаРеферера(реферер, встроенный?) → группа: document.referrer (http/https — по хосту, android-app://пакет — по
 *     пакету приложения); пусто — по встроенному браузеру соцсети (Instagram, Facebook, Telegram, WhatsApp, TikTok — они
 *     часто не передают реферер; имя — из install/platform.ts определитьСреду), иначе 'direct';
 *   меткаUTM(строка) → нижний регистр, пробелы → «_», только [a-z0-9_.-], ≤ 64 ('' — нет);
 *   меткиUTM(поиск) → { s?, m?, c? } из location.search (utm_source, utm_medium, utm_campaign) — только непустые;
 *   адресБезМеток(путь, поиск, хэш) → новый адрес для history.replaceState без utm_* и кликовых меток рекламы
 *     (fbclid, gclid, yclid, igshid, ttclid — их не читаем и не храним), или null — убирать нечего. Остальные параметры
 *     (?r= конкурса приглашений, ?source= — как открыли) и hash-маршрут (#/…) остаются как были.
 */
export const ГРУППЫ = ['direct', 'google', 'yandex', 'bing', 'instagram', 'facebook', 'whatsapp', 'telegram', 'tiktok', 'youtube', 'vk', 'batr.kz', 'app', 'other'] as const;
export type МеткиUTM = { s?: string; m?: string; c?: string };

const ХОСТЫ: [string, RegExp][] = [
  ['google', /(^|\.)google\.[a-z]{2,3}(\.[a-z]{2})?$/],
  ['yandex', /(^|\.)(yandex\.[a-z]{2,3}(\.[a-z]{2})?|ya\.ru|dzen\.ru)$/],
  ['bing', /(^|\.)bing\.com$/],
  ['instagram', /(^|\.)(instagram\.com|ig\.me)$/],
  ['facebook', /(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/],
  ['whatsapp', /(^|\.)(whatsapp\.com|whatsapp\.net|wa\.me)$/],
  ['telegram', /(^|\.)(t\.me|telegram\.org|telegram\.me)$/],
  ['tiktok', /(^|\.)tiktok\.com$/],
  ['youtube', /(^|\.)(youtube\.com|youtu\.be)$/],
  ['vk', /(^|\.)(vk\.com|vk\.ru|vk\.me|vkontakte\.ru)$/],
  ['batr.kz', /(^|\.)batr\.kz$/],
];
/** Пакеты Android-приложений (реферер android-app://<пакет>) → группа. Своё приложение из Google Play — прямой заход. */
const ПАКЕТЫ: Record<string, string> = {
  'pro.aiustaz.app': 'direct',
  'com.google.android.googlequicksearchbox': 'google',
  'com.google.android.youtube': 'youtube',
  'com.instagram.android': 'instagram',
  'com.facebook.katana': 'facebook',
  'com.facebook.orca': 'facebook',
  'com.facebook.lite': 'facebook',
  'com.whatsapp': 'whatsapp',
  'com.whatsapp.w4b': 'whatsapp',
  'org.telegram.messenger': 'telegram',
  'org.telegram.plus': 'telegram',
  'org.thunderdog.challegram': 'telegram',
  'com.zhiliaoapp.musically': 'tiktok',
  'com.ss.android.ugc.trill': 'tiktok',
  'com.vkontakte.android': 'vk',
  'ru.yandex.searchplugin': 'yandex',
  'com.yandex.browser': 'yandex',
};
/** Встроенные браузеры соцсетей (install/platform.ts ВСТРОЕННЫЕ) → группа, когда реферера нет. */
const ВСТРОЕННЫЕ: Record<string, string> = { Instagram: 'instagram', Facebook: 'facebook', Telegram: 'telegram', WhatsApp: 'whatsapp', TikTok: 'tiktok', VK: 'vk' };
const ВТОРОЙ_УРОВЕНЬ = new Set(['com', 'co', 'org', 'net', 'gov', 'edu', 'ac', 'or', 'ne', 'go', 'mil', 'nic']);
const ЛИШНИЕ = /^(utm_[a-z_]*|fbclid|gclid|gbraid|wbraid|yclid|igshid|ttclid|msclkid)$/i;

export function группаХоста(хост: string): string {
  let х = String(хост ?? '').trim().toLowerCase().replace(/\.+$/, '');
  if (х.startsWith('www.')) х = х.slice(4);
  if (!х) return 'direct';
  if ((ГРУППЫ as readonly string[]).includes(х)) return х;
  if (х.length > 253 || !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(х)) return 'other';
  if (/(^|\.)aiustaz\.pro$/.test(х)) return 'direct';
  for (const [группа, шаблон] of ХОСТЫ) if (шаблон.test(х)) return группа;
  const части = х.split('.');
  if (части.every((ч) => /^\d+$/.test(ч))) return 'other';
  const n = части.length >= 3 && части[части.length - 1].length === 2 && ВТОРОЙ_УРОВЕНЬ.has(части[части.length - 2]) ? 3 : 2;
  return части.slice(-n).join('.').slice(0, 40);
}

export function группаРеферера(реферер: string, встроенный?: string | null): string {
  const р = String(реферер ?? '').trim();
  if (р) {
    try {
      const u = new URL(р);
      if (u.protocol === 'android-app:') {
        // android-app://org.telegram.messenger/… — хост = пакет приложения.
        const пакет = (u.hostname || u.pathname.replace(/^\/\//, '').split('/')[0]).toLowerCase();
        return ПАКЕТЫ[пакет] ?? 'app';
      }
      if (u.protocol === 'http:' || u.protocol === 'https:') return группаХоста(u.hostname);
      return 'other';
    } catch {
      return 'other';
    }
  }
  return (встроенный && ВСТРОЕННЫЕ[встроенный]) || 'direct';
}

export function меткаUTM(з: unknown): string {
  if (typeof з !== 'string') return '';
  return з.trim().toLowerCase().replace(/\s+/g, '_').replace(/[^a-z0-9_.-]/g, '').slice(0, 64);
}

export function меткиUTM(поиск: string): МеткиUTM {
  const м: МеткиUTM = {};
  let п: URLSearchParams;
  try {
    п = new URLSearchParams(поиск || '');
  } catch {
    return м;
  }
  for (const [ключ, поле] of [['utm_source', 's'], ['utm_medium', 'm'], ['utm_campaign', 'c']] as const) {
    const з = меткаUTM(п.get(ключ) ?? '');
    if (з) м[поле] = з;
  }
  return м;
}

export function адресБезМеток(путь: string, поиск: string, хэш: string): string | null {
  let п: URLSearchParams;
  try {
    п = new URLSearchParams(поиск || '');
  } catch {
    return null;
  }
  const лишние = [...п.keys()].filter((к) => ЛИШНИЕ.test(к));
  if (!лишние.length) return null;
  for (const к of new Set(лишние)) п.delete(к);
  const остаток = п.toString();
  return (путь || '/') + (остаток ? '?' + остаток : '') + (хэш || '');
}
