/**
 * Учёт перехода по ссылке-приглашению на устройстве приглашённого (основной чанк, без React; ≈ 1 КБ).
 *
 * Решение владельца 29.11.2026 (конкурс приглашений): приглашённый засчитывается, если это новое устройство, впервые
 * открывшее AI Ustaz по ссылке, и вернувшееся на другой день (по Алматы); простые переходы не считаются.
 * Сервер — server/referral.py (/api/account/ref/visit и /return); логика — game/refLogic.ts (чистые функции). Только на
 * aiustaz.pro (или флаг тестов localStorage «aiustaz:account-test» = «1» — как у аккаунта).
 *   1. Первое открытие с ?r= на новом устройстве (game/firstRun.ts) → { к: код, д: день по Алматы } в aiustaz:ref.v1 и
 *      «визит»: код + случайный анонимный номер устройства (aiustaz:gdev.v1 — свой, не id статистики) → токен.
 *   2. При следующих открытиях, пока не засчитано: если сегодня по Алматы позже дня визита — «вернулся» (номер + токен).
 * IP, почта, имя, координаты, id статистики — не отправляются. Нет сети — попробуем при следующем открытии.
 *
 * Контракт: запуститьПриглашения(сейчас = Date.now) → Promise<void> — из App.tsx один раз; номерУстройства() → string —
 *   анонимный номер устройства для конкурса и для викторины без аккаунта (создаётся при первом вызове).
 */
import { входДоступен } from '../account/state';
import { снимокПервогоОткрытия } from './firstRun';
import { деньАлматы, начатьУчёт, послеВизита, послеВозврата, шагУчёта, type ОтветСервера, type УчётПриглашения } from './refLogic';

const КЛЮЧ = 'aiustaz:ref.v1';
const КЛЮЧ_УСТРОЙСТВА = 'aiustaz:gdev.v1';
const ЗАГОЛОВКИ = { 'Content-Type': 'application/json', 'X-Aiustaz-Account': '1' };

function прочитать(): УчётПриглашения | null {
  try {
    const з = JSON.parse(localStorage.getItem(КЛЮЧ) ?? 'null') as УчётПриглашения | null;
    return з && typeof з.к === 'string' && typeof з.д === 'string' ? з : null;
  } catch {
    return null;
  }
}

function записать(з: УчётПриглашения): void {
  try {
    localStorage.setItem(КЛЮЧ, JSON.stringify(з));
  } catch {
    // нет хранилища — учёт не продолжится
  }
}

export function номерУстройства(): string {
  try {
    const был = localStorage.getItem(КЛЮЧ_УСТРОЙСТВА) ?? '';
    if (/^[A-Za-z0-9_-]{16,40}$/.test(был)) return был;
  } catch {
    // ниже — новый на одну загрузку
  }
  const б = new Uint8Array(18);
  crypto.getRandomValues(б);
  const н = btoa(String.fromCharCode(...б)).replace(/\+/g, '-').replace(/\//g, '_');
  try {
    localStorage.setItem(КЛЮЧ_УСТРОЙСТВА, н);
  } catch {
    // без хранилища — номер на одну загрузку
  }
  return н;
}

async function отправить(путь: string, тело: object): Promise<ОтветСервера | null> {
  try {
    const о = await fetch('/api/account/ref/' + путь, { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: ЗАГОЛОВКИ, body: JSON.stringify(тело) });
    return о.ok ? ((await о.json()) as ОтветСервера) : null;
  } catch {
    return null;
  }
}

let запущено = false;

export async function запуститьПриглашения(сейчас: () => number = Date.now): Promise<void> {
  if (запущено || !входДоступен()) return;
  запущено = true;
  const сегодня = деньАлматы(сейчас());
  const было = прочитать();
  const учёт = начатьУчёт(было, снимокПервогоОткрытия(), сегодня);
  if (!учёт) return;
  if (учёт !== было) записать(учёт);
  const шаг = шагУчёта(учёт, сегодня);
  if (шаг === 'визит') записать(послеВизита(учёт, await отправить('visit', { code: учёт.к, dev: номерУстройства() }), сегодня));
  else if (шаг === 'возврат') записать(послеВозврата(учёт, await отправить('return', { dev: номерУстройства(), токен: учёт.т })));
}
