/**
 * iPhone-приложение AI Ustaz — мост из веб-части к нативной оболочке (Capacitor, каталог ios-app/ в корне репозитория).
 *
 * Решение владельца 30.11.2026: приложение для iPhone (App Store) = наш сайт https://aiustaz.pro/ внутри WKWebView +
 * настоящие нативные функции iPhone (уведомления о намазе прямо на телефоне, тактильный отклик, системное «Поделиться»),
 * без переписывания приложения. Оболочка открывает https://aiustaz.pro/?source=ios и сама вставляет в страницу мост
 * Capacitor (window.Capacitor: nativePromise, addListener, Plugins). Пакет @capacitor/core в веб-бандл НЕ входит —
 * пользуемся только тем, что вставила оболочка; в браузере (Safari, Chrome, TWA) моста нет, и все функции молчат.
 *
 * Контракт (исключений не бросает, кроме вызвать()):
 *   мостIOS() → boolean — страница внутри iPhone-приложения и мост живой (Capacitor.isNativePlatform(), платформа ios,
 *     есть nativePromise). Только по нему включаются нативные пути (метка userAgent или ?source=ios — не довод).
 *   естьМодуль(имя) → boolean — нативный модуль есть в ЭТОЙ сборке оболочки (Capacitor.Plugins[имя]): старая версия
 *     приложения из App Store может не знать нового модуля — перед вызовом всегда проверять.
 *   естьМетод(модуль, метод) → boolean — у модуля этой сборки есть метод (Capacitor.Plugins[модуль][метод] — функция,
 *     которую оболочка создаёт по pluginMethods, или метод в Capacitor.PluginHeaders): модуль AiUstaz сборки 1.0.2 есть,
 *     а appleSignIn в нём — только с 1.0.3.
 *   вызвать<T>(модуль, метод, параметры?) → Promise<T> — нативный метод; нет моста или отказ — исключение.
 *   слушать(модуль, событие, обработчик) → отписка — событие нативного модуля (без моста — пустая отписка).
 *   отклик(вид) — тактильный отклик Haptics: 'нажатие' — лёгкий удар, 'готово' — «успех»; без моста — ничего
 *     (возвращает false — вызывающий может взять navigator.vibrate).
 *   поделиться({ title?, text?, url? }) → Promise<'ок' | 'отмена' | 'нет'> — системный лист «Поделиться» (Share);
 *     без моста — navigator.share браузера, если есть; иначе 'нет'.
 *   подготовитьОболочку() — один раз при запуске: класс aiustaz-ios на <html> (отступы под вырез и строку состояния —
 *     public/index.html), если страница внутри приложения (мост или метка userAgent).
 * Модули оболочки (ios-app/package.json): LocalNotifications (notify/local.ts), Haptics, Share; свой AiUstaz
 *   (ios-app/ios/App/App/AiUstazPlugin.swift, с 1.0.2): writeWidget — виджет «Время намаза» (notify/widget.ts), sounds —
 *   звуки уведомлений (notify/local.ts); с 1.0.3 — appleSignIn, вход через Apple в приложении (account/apple.ts).
 * Ничего не отправляет в сеть и не хранит.
 */
import { МЕТКА_UA_IOS } from '../install/platform.ts';

export type МодульОболочки = 'LocalNotifications' | 'Haptics' | 'Share' | 'AiUstaz';

type ПодпискаМоста = { remove?: () => Promise<void> | void };
type Мост = {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins?: Record<string, unknown>;
  PluginHeaders?: unknown;
  nativePromise?: (модуль: string, метод: string, параметры?: unknown) => Promise<unknown>;
  addListener?: (модуль: string, событие: string, обработчик: (данные: unknown) => void) => ПодпискаМоста | Promise<ПодпискаМоста> | undefined;
};

function мост(): Мост | null {
  const м = (globalThis as { Capacitor?: unknown }).Capacitor;
  return м && typeof м === 'object' ? (м as Мост) : null;
}

export function мостIOS(): boolean {
  const м = мост();
  if (!м) return false;
  try {
    return м.isNativePlatform?.() === true && м.getPlatform?.() === 'ios' && typeof м.nativePromise === 'function';
  } catch {
    return false;
  }
}

export function естьМодуль(имя: МодульОболочки): boolean {
  const модули = мост()?.Plugins;
  return мостIOS() && !!модули && typeof модули === 'object' && Object.prototype.hasOwnProperty.call(модули, имя);
}

export function естьМетод(модуль: МодульОболочки, метод: string): boolean {
  if (!естьМодуль(модуль)) return false;
  try {
    const м = мост();
    const объект = м?.Plugins?.[модуль] as Record<string, unknown> | undefined;
    if (объект && typeof объект[метод] === 'function') return true;
    const заголовки = Array.isArray(м?.PluginHeaders) ? (м.PluginHeaders as { name?: unknown; methods?: unknown }[]) : [];
    const з = заголовки.find((х) => х?.name === модуль);
    return Array.isArray(з?.methods) && з.methods.some((х) => (х as { name?: unknown })?.name === метод);
  } catch {
    return false;
  }
}

export async function вызвать<T = unknown>(модуль: МодульОболочки, метод: string, параметры: Record<string, unknown> = {}): Promise<T> {
  const м = мост();
  if (!мостIOS() || !м?.nativePromise) throw new Error('нет-моста');
  return (await м.nativePromise(модуль, метод, параметры)) as T;
}

export function слушать(модуль: МодульОболочки, событие: string, обработчик: (данные: unknown) => void): () => void {
  const м = мост();
  if (!мостIOS() || typeof м?.addListener !== 'function') return () => {};
  try {
    const подписка = м.addListener(модуль, событие, обработчик);
    return () => {
      void Promise.resolve(подписка)
        .then((п) => п?.remove?.())
        .catch(() => undefined);
    };
  } catch {
    return () => {};
  }
}

/** Тактильный отклик; true — отдали оболочке (тогда navigator.vibrate не нужен). */
export function отклик(вид: 'нажатие' | 'готово'): boolean {
  if (!естьМодуль('Haptics')) return false;
  const вызов = вид === 'готово' ? вызвать('Haptics', 'notification', { type: 'SUCCESS' }) : вызвать('Haptics', 'impact', { style: 'LIGHT' });
  void вызов.catch(() => undefined);
  return true;
}

export async function поделиться(данные: { title?: string; text?: string; url?: string }): Promise<'ок' | 'отмена' | 'нет'> {
  if (естьМодуль('Share')) {
    try {
      await вызвать('Share', 'share', { ...данные, dialogTitle: данные.title });
      return 'ок';
    } catch {
      return 'отмена'; // «Share canceled» и прочие отказы листа — для человека одно и то же
    }
  }
  const н = globalThis.navigator as (Navigator & { share?: (д: ShareData) => Promise<void> }) | undefined;
  if (typeof н?.share !== 'function') return 'нет';
  try {
    await н.share(данные);
    return 'ок';
  } catch {
    return 'отмена';
  }
}

/** Страница внутри приложения (мост или метка userAgent) — для оформления, не для нативных вызовов. */
export function внутриПриложенияIOS(): boolean {
  if (мостIOS()) return true;
  const ua = (globalThis.navigator as Navigator | undefined)?.userAgent ?? '';
  return ua.includes(МЕТКА_UA_IOS + '/');
}

let подготовлено = false;

export function подготовитьОболочку(): void {
  if (подготовлено || typeof document === 'undefined') return;
  подготовлено = true;
  try {
    if (внутриПриложенияIOS()) document.documentElement.classList.add('aiustaz-ios');
  } catch {
    // нет DOM (нативная сборка Expo) — нечего готовить
  }
}
