/**
 * Счётчики кругов умры (таваф 0…7, са‘й 0…7) — только на этом устройстве (localStorage), чтобы счёт не терялся, если
 * экран закрыли или телефон перезагрузил страницу. Владелец 29.11.2026: счёт — только вручную (кнопка «Круг пройден»),
 * GPS круги не считает. Без наград и «хасанат» (правило 9). На сервер и в статистику не уходит ничего.
 *
 * Контракт:
 *   прочитатьСчёт(вид) → 0…7; записатьСчёт(вид, n) — n обрезается до 0…7; ошибки хранилища — тихо (счёт живёт в памяти).
 *   следующийШаг(n, +1|-1) → 0…7 — чистая функция.
 *   useНеГаснуть(включено) — Wake Lock API (navigator.wakeLock), только пока экран со счётчиком открыт и виден; нет
 *     API — ничего. Возвращается при возврате на вкладку (блокировка снимается браузером, когда страница скрыта).
 *   вибрация() — короткий отклик: тактильный в iPhone-приложении (native/iosShell.ts), иначе navigator.vibrate, где есть.
 */
import { useEffect } from 'react';
import { отклик } from '../native/iosShell';

export type ВидСчёта = 'таваф' | 'саи';
export const КРУГОВ = 7;
export const КЛЮЧ_СЧЁТА = 'aiustaz:umra-counter.v1';

const память: Record<ВидСчёта, number> = { таваф: 0, саи: 0 };

function хранилище(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

const вПределах = (n: unknown) => (typeof n === 'number' && Number.isInteger(n) ? Math.min(КРУГОВ, Math.max(0, n)) : 0);

function всё(): Record<ВидСчёта, number> {
  try {
    const сырое = хранилище()?.getItem(КЛЮЧ_СЧЁТА);
    if (!сырое) return { ...память };
    const о = JSON.parse(сырое) as Record<string, unknown>;
    return { таваф: вПределах(о.таваф), саи: вПределах(о.саи) };
  } catch {
    return { ...память };
  }
}

export function прочитатьСчёт(вид: ВидСчёта): number {
  return всё()[вид];
}

export function записатьСчёт(вид: ВидСчёта, n: number): void {
  const новое = { ...всё(), [вид]: вПределах(n) };
  память[вид] = новое[вид];
  try {
    хранилище()?.setItem(КЛЮЧ_СЧЁТА, JSON.stringify({ ...новое, обновлено: Date.now() }));
  } catch {
    // приватный режим или полное хранилище — счёт остаётся в памяти до закрытия страницы
  }
}

export function следующийШаг(n: number, шаг: 1 | -1): number {
  return вПределах(n + шаг);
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
