/**
 * Ближайшее место по геолокации — общее для выбора города (components/prayer/CityPicker.tsx) и шага «Местоположение»
 * онбординга (screens/OnboardingScreen.tsx).
 *
 * Контракт:
 *   геолокацияЕсть() — есть ли navigator.geolocation в защищённом контексте (веб и iPhone-оболочка WKWebView);
 *   разрешениеГео() → Promise<{ состояние: 'granted' | 'denied' | 'prompt' | null; статус: PermissionStatus | null }>:
 *     null — браузер не умеет проверить (старый WKWebView); статус — для onchange (ждём, пока человек разрешит);
 *   определитьБлижайшее(места, таймаутМс = 10 000) → Promise<ИтогГео>: системный запрос позиции (низкая точность,
 *     кэш до 10 мин), затем ближайшее среди своих списков КЗ и УЗ (места или загрузитьМеста) и плиток мира 3×3 вокруг
 *     точки. Итог — { вид: 'найдено', точка, ближайшее: { место, км }, список } или { вид: 'ошибка', причина }:
 *     'отказ' (code 1), 'неУдалось' (нет позиции, таймаут), 'нетГео' (нет API / не https), 'нетСписка' (списки не
 *     загрузились). Точка запоминается для автообновления (autoLocation.запомнитьТочку).
 *   местоДляОнбординга(точка, ближайшее) — до 30 км — сам город (официальные таблицы КЗ/УЗ; дальше 30 км выбор города
 *     предупреждает о разнице 1–2 мин), дальше — «своя точка» (≈ 1 км) с поясом города (дальше 100 км — телефона).
 * Координаты в сеть не уходят: качаются только плитки мира по номеру (одни на квадрат 10°), без координат.
 */
import { Platform } from 'react-native';
import { запомнитьТочку } from './autoLocation';
import { ближайшееМесто, своёМесто, type Место } from './places';
import { ближайшееВМире, загрузитьМеста } from './store';

export type Точка = { широта: number; долгота: number };
export type Ближайшее = { место: Место; км: number };
export type ПричинаГео = 'отказ' | 'неУдалось' | 'нетГео' | 'нетСписка';
export type ИтогГео = { вид: 'найдено'; точка: Точка; ближайшее: Ближайшее; список: Место[] | null } | { вид: 'ошибка'; причина: ПричинаГео };

export function геолокацияЕсть(): boolean {
  if (Platform.OS !== 'web') return false;
  return !!globalThis.navigator?.geolocation && globalThis.isSecureContext !== false;
}

export async function разрешениеГео(): Promise<{ состояние: PermissionState | null; статус: PermissionStatus | null }> {
  try {
    const п = globalThis.navigator?.permissions;
    if (!п?.query) return { состояние: null, статус: null };
    const статус = await п.query({ name: 'geolocation' as PermissionName });
    return { состояние: статус.state, статус };
  } catch {
    return { состояние: null, статус: null };
  }
}

export function определитьБлижайшее(места: Место[] | null, таймаутМс = 10_000): Promise<ИтогГео> {
  if (!геолокацияЕсть()) return Promise.resolve({ вид: 'ошибка', причина: 'нетГео' });
  return new Promise((готово) => {
    globalThis.navigator.geolocation.getCurrentPosition(
      async (п) => {
        const точка = { широта: п.coords.latitude, долгота: п.coords.longitude };
        запомнитьТочку(точка);
        const [список, вМире] = await Promise.all([
          места?.length ? Promise.resolve(места) : загрузитьМеста().catch(() => null),
          ближайшееВМире(точка).catch(() => null),
        ]);
        const свой = список?.length ? ближайшееМесто(список, точка) : null;
        const ближ = свой && (!вМире || свой.км <= вМире.км) ? свой : вМире;
        готово(ближ ? { вид: 'найдено', точка, ближайшее: ближ, список } : { вид: 'ошибка', причина: 'нетСписка' });
      },
      (о) => готово({ вид: 'ошибка', причина: о.code === 1 ? 'отказ' : 'неУдалось' }),
      // Кэш позиции — до 10 мин: в дороге старое место дало бы чужой город.
      { enableHighAccuracy: false, maximumAge: 600_000, timeout: таймаутМс },
    );
  });
}

export function местоДляОнбординга(точка: Точка, ближайшее: Ближайшее): Место {
  if (ближайшее.км <= 30) return ближайшее.место;
  let пояс: string | undefined;
  if (ближайшее.км > 100) {
    try {
      пояс = Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
    } catch {
      пояс = undefined;
    }
  }
  return своёМесто(точка, ближайшее, пояс);
}
