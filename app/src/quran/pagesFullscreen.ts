/**
 * «Во весь экран» в режиме «Страницами» — выбор человека, только на устройстве (как вид чтения, quran/readingView.ts).
 *
 * Владелец 28.11.2026 (снимок 412×915, «как книга»): «шрифт очень мелкий, шрифт нужно увеличить. Возможно, за счёт
 * сокращения футера, шапки… чтобы шрифт увеличился и чтобы больше места освободить». Во весь экран шапка экрана суры и
 * нижняя полоса страницы спрятаны, лист — на всю высоту, кегль подбирается заново (screens/quran/MushafPages.tsx).
 *
 * Контракт:
 *   useВесьЭкранСтраниц() → boolean; установитьВесьЭкранСтраниц(вкл, браузер = false).
 *   браузер = true — ещё и Fullscreen API (document.documentElement.requestFullscreen) — только по явному нажатию
 *     человека (кнопка ⤢): прячет и строку адреса Android Chrome. Не на iOS/iPadOS (Safari и PWA с экрана «Домой» —
 *     без него: там API нет или он ведёт себя иначе) и не там, где document.fullscreenEnabled = false. Ошибка — молча
 *     (режим всё равно включён: панели спрятаны). Выход из полноэкранного браузером (кнопка «Назад», Esc) — выход и
 *     из режима. Выключение режима — выход из полноэкранного, если мы в него входили.
 *   Хранение: localStorage «aiustaz:quran-pages-full.v1» = { версия: 1, вкл } (в try/catch: приватный режим — до
 *   перезагрузки). При следующем открытии режим включён, но без Fullscreen API (нужно нажатие). Нативно — в памяти.
 *
 * Полноэкранный браузера держат «хозяева» (владелец 28.11.2026: «Экран не поворачивается… Добавь, чтобы
 *   поворачивалось» — кнопка поворота, quran/screenRotate.ts, тоже входит в полноэкранный): 'режим' (этот модуль) и
 *   'поворот'. войтиВПолноэкранный(кто) — синхронно из нажатия, запрос — только если ещё не полноэкранный;
 *   отпуститьПолноэкранный(кто) — выход, когда не держит никто и входили мы. Браузер вышел сам — хозяева сброшены,
 *   режим выключен (если держал), подписчики приВыходеИзПолноэкранного узнают об этом.
 * Без импортов кода, кроме React.
 */
import { useSyncExternalStore } from 'react';

const КЛЮЧ = 'aiustaz:quran-pages-full.v1';

let сейчас: boolean | null = null;
/** Кто держит полноэкранный браузера; входилиМы — запрос делали мы (чужой полноэкранный не закрываем). */
type Хозяин = 'режим' | 'поворот';
const держат = new Set<Хозяин>();
let входилиМы = false;
const слушатели = new Set<() => void>();
const приВыходе = new Set<() => void>();

function текущий(): boolean {
  if (сейчас === null) {
    try {
      const с = globalThis.localStorage?.getItem(КЛЮЧ);
      const д = с ? (JSON.parse(с) as { версия?: unknown; вкл?: unknown } | null) : null;
      сейчас = !!д && д.версия === 1 && д.вкл === true;
    } catch {
      сейчас = false;
    }
  }
  return сейчас;
}

type Док = { fullscreenEnabled?: boolean; fullscreenElement?: unknown; exitFullscreen?: () => Promise<void>; documentElement?: { requestFullscreen?: (о?: { navigationUI?: string }) => Promise<void> }; addEventListener?: (т: string, ф: () => void) => void };
const док = (): Док | null => (typeof document !== 'undefined' ? (document as unknown as Док) : null);

/** iPhone, iPod и iPad (в том числе iPadOS, который называет себя Macintosh, но с касанием). */
export function этоIOS(): boolean {
  const н = globalThis.navigator as (Navigator & { standalone?: boolean }) | undefined;
  if (!н) return false;
  if (н.standalone !== undefined) return true;
  return /iPad|iPhone|iPod/.test(н.userAgent ?? '') || (/Macintosh/.test(н.userAgent ?? '') && (н.maxTouchPoints ?? 0) > 1);
}

/** Fullscreen API есть и разрешён (не iOS). */
export function полноэкранныйДоступен(): boolean {
  const д = док();
  return !!д && !!д.fullscreenEnabled && !!д.documentElement?.requestFullscreen && !этоIOS();
}

let слушаемЭкран = false;
function слушатьЭкран(): void {
  const д = док();
  if (слушаемЭкран || !д?.addEventListener) return;
  слушаемЭкран = true;
  // Браузер вышел из полноэкранного сам («Назад», Esc) — хозяева сброшены; режим, если держал, выключен.
  д.addEventListener('fullscreenchange', () => {
    if (док()?.fullscreenElement) return;
    const былРежим = держат.has('режим');
    const былиМы = входилиМы;
    держат.clear();
    входилиМы = false;
    if (былРежим && былиМы && текущий()) сохранить(false);
    for (const ф of [...приВыходе]) ф();
  });
}

/** Подписка на выход браузера из полноэкранного (кнопка поворота сбрасывает состояние). */
export function приВыходеИзПолноэкранного(ф: () => void): () => void {
  слушатьЭкран();
  приВыходе.add(ф);
  return () => {
    приВыходе.delete(ф);
  };
}

/**
 * Войти в полноэкранный от имени хозяина — синхронно из нажатия (браузер разрешает полноэкранный только из жеста).
 * Обещание: true — полноэкранный включён (уже был или вошли), false — нельзя или отказ (молча).
 */
export function войтиВПолноэкранный(кто: Хозяин): Promise<boolean> {
  const д = док();
  if (!д || !полноэкранныйДоступен()) return Promise.resolve(false);
  слушатьЭкран();
  держат.add(кто);
  if (д.fullscreenElement) return Promise.resolve(true);
  входилиМы = true;
  return д.documentElement!.requestFullscreen!({ navigationUI: 'hide' }).then(
    () => true,
    () => {
      держат.delete(кто);
      if (!держат.size) входилиМы = false;
      return false;
    },
  );
}

/** Хозяин больше не держит полноэкранный; не держит никто и входили мы — выход. */
export function отпуститьПолноэкранный(кто: Хозяин): void {
  держат.delete(кто);
  const д = док();
  if (держат.size || !входилиМы) return;
  входилиМы = false;
  if (д?.fullscreenElement && д.exitFullscreen) void д.exitFullscreen().catch(() => undefined);
}

/** Полноэкранный держит кто-то ещё, кроме этого хозяина. */
export function полноэкранныйДержитЕщё(кто: Хозяин): boolean {
  return !!док()?.fullscreenElement && [...держат].some((х) => х !== кто);
}

function сохранить(вкл: boolean): void {
  if (текущий() === вкл) return;
  сейчас = вкл;
  try {
    globalThis.localStorage?.setItem(КЛЮЧ, JSON.stringify({ версия: 1, вкл }));
  } catch {
    // приватный режим или переполнено — выбор живёт до перезагрузки
  }
  for (const ф of [...слушатели]) ф();
}

export function установитьВесьЭкранСтраниц(вкл: boolean, браузер = false): void {
  if (вкл && браузер) void войтиВПолноэкранный('режим');
  if (!вкл) отпуститьПолноэкранный('режим');
  сохранить(вкл);
}

/** Уход с экрана суры: выйти из полноэкранного браузера (режим помним). Поворот отпускает сам (screenRotate). */
export function выйтиИзПолноэкранного(): void {
  отпуститьПолноэкранный('режим');
}

function подписаться(ф: () => void): () => void {
  слушатели.add(ф);
  return () => {
    слушатели.delete(ф);
  };
}

export function useВесьЭкранСтраниц(): boolean {
  return useSyncExternalStore(подписаться, текущий, текущий);
}
