/**
 * Счётчики умры и хаджа — только на этом устройстве (localStorage), чтобы счёт не терялся, если экран закрыли или телефон
 * перезагрузил страницу. Владелец 29.11.2026: счёт — только вручную (кнопка «Круг пройден»), GPS круги не считает. Без
 * наград и «хасанат» (правило 9). На сервер и в статистику не уходит ничего.
 * Хадж (владелец 01–02.12.2026, книга «Қажылық анықтамалығы»): свой счёт у каждого шага по ключу — «ифада», «хадж-саи»,
 * «вада» (круги 0…7) и камни джамаратов: «камни-10» — только большой столб, 0…7; «камни-11/12/13» — 3 столба по 7, 0…21.
 * Ключи умры — «таваф» и «саи» (как до 02.12.2026: сохранённый счёт не теряется).
 *
 * Контракт:
 *   прочитатьСчёт(ключ, макс = 7) → 0…макс; записатьСчёт(ключ, n, макс = 7) — n обрезается до 0…макс; ошибки хранилища —
 *     тихо (счёт живёт в памяти).
 *   следующийШаг(n, +1|-1, макс = 7) → 0…макс — чистая функция.
 *   камень(n, столбов) → { столб: 0…столбов-1, камень: 0…7, готово } — какой столб и сколько камней в нём брошено при n.
 *   useНеГаснуть(включено) — Wake Lock API (navigator.wakeLock), только пока экран со счётчиком открыт и виден; нет
 *     API — ничего. Возвращается при возврате на вкладку (блокировка снимается браузером, когда страница скрыта).
 *   вибрация() — короткий отклик: тактильный в iPhone-приложении (native/iosShell.ts), иначе navigator.vibrate, где есть.
 */
import { useEffect } from 'react';
import { отклик } from '../native/iosShell';

export type ВидСчёта = 'таваф' | 'саи' | 'камни';
export const КРУГОВ = 7;
export const КАМНЕЙ_НА_СТОЛБ = 7;
export const КЛЮЧ_СЧЁТА = 'aiustaz:umra-counter.v1';

const память: Record<string, number> = {};

function хранилище(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

const вПределах = (n: unknown, макс = КРУГОВ) => (typeof n === 'number' && Number.isInteger(n) ? Math.min(макс, Math.max(0, n)) : 0);

function всё(): Record<string, unknown> {
  try {
    const сырое = хранилище()?.getItem(КЛЮЧ_СЧЁТА);
    if (!сырое) return { ...память };
    const о = JSON.parse(сырое) as unknown;
    return о && typeof о === 'object' ? (о as Record<string, unknown>) : { ...память };
  } catch {
    return { ...память };
  }
}

export function прочитатьСчёт(ключ: string, макс = КРУГОВ): number {
  return вПределах(всё()[ключ] ?? память[ключ], макс);
}

export function записатьСчёт(ключ: string, n: number, макс = КРУГОВ): void {
  const значение = вПределах(n, макс);
  память[ключ] = значение;
  try {
    хранилище()?.setItem(КЛЮЧ_СЧЁТА, JSON.stringify({ ...всё(), [ключ]: значение, обновлено: Date.now() }));
  } catch {
    // приватный режим или полное хранилище — счёт остаётся в памяти до закрытия страницы
  }
}

export function следующийШаг(n: number, шаг: 1 | -1, макс = КРУГОВ): number {
  return вПределах(n + шаг, макс);
}

/** Сколько камней брошено в каждом столбе при общем счёте n (столбы по порядку: малый → средний → большой). */
export function камень(n: number, столбов: 1 | 3): { столб: number; камень: number; готово: boolean } {
  const всего = столбов * КАМНЕЙ_НА_СТОЛБ;
  const м = вПределах(n, всего);
  if (м >= всего) return { столб: столбов - 1, камень: КАМНЕЙ_НА_СТОЛБ, готово: true };
  return { столб: Math.floor(м / КАМНЕЙ_НА_СТОЛБ), камень: м % КАМНЕЙ_НА_СТОЛБ, готово: false };
}

export function вибрация(): void {
  if (отклик('нажатие')) return;
  try {
    (globalThis.navigator as Navigator | undefined)?.vibrate?.(30);
  } catch {
    // нет вибрации — ничего
  }
}

type Блокировка = { release: () => Promise<void>; released?: boolean };

export function useНеГаснуть(включено: boolean): void {
  useEffect(() => {
    if (!включено || typeof document === 'undefined') return;
    const н = globalThis.navigator as (Navigator & { wakeLock?: { request: (вид: 'screen') => Promise<Блокировка> } }) | undefined;
    if (!н?.wakeLock) return;
    let блок: Блокировка | null = null;
    let живой = true;
    const взять = () => {
      if (!живой || document.visibilityState !== 'visible' || (блок && !блок.released)) return;
      н.wakeLock!.request('screen').then(
        (б) => {
          if (живой) блок = б;
          else void б.release().catch(() => undefined);
        },
        () => undefined, // отказ (энергосбережение) — экран гаснет как обычно
      );
    };
    взять();
    document.addEventListener('visibilitychange', взять);
    return () => {
      живой = false;
      document.removeEventListener('visibilitychange', взять);
      if (блок) void блок.release().catch(() => undefined);
    };
  }, [включено]);
}
