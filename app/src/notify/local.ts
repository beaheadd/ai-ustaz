/**
 * Уведомления о намазе в iPhone-приложении — связь с модулем LocalNotifications оболочки (ios-app/, Capacitor).
 *
 * Решение владельца 30.11.2026: приложение для iPhone — оболочка над aiustaz.pro + нативные функции. Web Push внутри
 * WKWebView не работает, поэтому расписание ставит сам телефон: план из notify/localPlan.ts (те же пункты, что для
 * Web Push, notify/schedule.ts), без сервера — подписки, APNs-токена и расписания на сервере у iPhone-приложения НЕТ.
 * Тексты — как у сервера («Иша · 19:03», текст — город; владелец 28.11.2026 «как Sajda»).
 *
 * Контракт (как у notify/push.ts — push.ts сам зовёт эти функции внутри оболочки; исключений не бросают):
 *   можноЛокально() → boolean — внутри приложения и в сборке есть модуль LocalNotifications;
 *   разрешениеЛокально() → 'granted' | 'denied' | 'default' — последнее известное (синхронно, для экрана);
 *   обновитьРазрешениеЛокально() → то же, свежее (checkPermissions);
 *   включитьЛокально(данные) → ИтогВключения — по нажатию: системный запрос разрешения iOS (если ещё не спрашивали),
 *     затем план (кнопки под уведомлением → отмена прежних → новые ≤ 64);
 *   обновитьЛокально(данные) → ИтогВключения — без запроса разрешения ('нет-разрешения', если его нет);
 *   выключитьЛокально() → 'выключено' — все запланированные уведомления приложения снимаются (на сервер ничего не идёт);
 *   проверитьЛокально(данные) → 'отправлено' | 'нет-подписки' | 'ошибка' — «Уведомления включены» и следующий намаз
 *     (из данные.пункты, если есть) через 5 с;
 *   слушатьНажатияЛокально() → отписка — нажатие на уведомление / кнопку «Время намаза» / «Кибла» → location.hash;
 *   адресДействия(actionId, extra) → '#/prayer' | '#/qibla' | '#/notifications' | адрес экрана «Азан» (#/adhan?a=1&p=maghrib,
 *     владелец 02.12.2026; образец — notify/schedule.ts АДРЕС_АЗАНА) | null — куда вести по нажатию;
 *   концаПланаЛокально(пункты) → мс последнего уведомления о намазе, которое телефон держит (≤ ПРЕДЕЛ_IOS − 1), или null.
 * План и тексты (notify/localPlan.ts) грузятся import() только здесь — внутри приложения; сайту они не нужны.
 * данные = { язык, город, пункты, звук? } (notify/push.ts ДанныеРасписания) — координат нет.
 * Звук (владелец 30.11.2026, выбор «Азан / Такбир / Обычный звук»): файлы звуков сборки — файлыЗвуковIOS() (модуль
 * AiUstaz sounds(); старая сборка без модуля — {} и обычный звук iOS; localPlan.ts файлыЗвуковIOS), выбор → звукIOS().
 */
import { естьМодуль, вызвать, слушать } from '../native/iosShell.ts';
import type { УведомлениеIOS } from './localPlan';
import type { ДанныеРасписания, ИтогВключения } from './push';
import { АДРЕС_АЗАНА, type ПунктРасписания } from './schedule.ts';

/** Телефон держит не больше 64 запланированных уведомлений приложения (iOS). */
export const ПРЕДЕЛ_IOS = 64;
/** '#/prayer' | '#/qibla' | '#/notifications' или адрес экрана «Азан» (АДРЕС_АЗАНА). */
export type АдресУведомления = string;
const АДРЕСА = new Set<string>(['#/prayer', '#/qibla', '#/notifications']);

const план = () => import('./localPlan.ts');

export function адресДействия(actionId: unknown, extra: unknown): АдресУведомления | null {
  if (actionId === 'dismiss') return null;
  if (actionId === 'prayer') return '#/prayer';
  if (actionId === 'qibla') return '#/qibla';
  const адрес = (extra as { url?: unknown } | null)?.url;
  return typeof адрес === 'string' && (АДРЕСА.has(адрес) || АДРЕС_АЗАНА.test(адрес)) ? адрес : '#/prayer';
}

export function концаПланаЛокально(пункты: readonly ПунктРасписания[]): number | null {
  const ближайшие = [...пункты].sort((а, б) => а.at - б.at || б.before - а.before).slice(0, ПРЕДЕЛ_IOS - 1);
  return ближайшие.length ? ближайшие[ближайшие.length - 1].at : null;
}

type Разрешение = 'granted' | 'denied' | 'default';
let известное: Разрешение = 'default';

export function можноЛокально(): boolean {
  return естьМодуль('LocalNotifications');
}

function изОтвета(ответ: unknown): Разрешение {
  const д = (ответ as { display?: unknown } | null)?.display;
  return д === 'granted' ? 'granted' : д === 'denied' ? 'denied' : 'default';
}

export function разрешениеЛокально(): Разрешение {
  return известное;
}

export async function обновитьРазрешениеЛокально(): Promise<Разрешение> {
  if (!можноЛокально()) return известное;
  try {
    известное = изОтвета(await вызвать('LocalNotifications', 'checkPermissions'));
  } catch {
    // мост ответил отказом — остаётся последнее известное
  }
  return известное;
}

async function поставить(данные: ДанныеРасписания): Promise<ИтогВключения> {
  let м: Awaited<ReturnType<typeof план>>;
  try {
    м = await план();
  } catch {
    return 'нет-сети'; // чанк плана не загрузился (первый запуск без сети)
  }
  const уведомления: УведомлениеIOS[] = м.планIOS({ ...данные, файлы: await м.файлыЗвуковIOS() });
  try {
    await вызвать('LocalNotifications', 'registerActionTypes', м.категорииIOS(данные.язык));
  } catch {
    // без кнопок под уведомлением — не повод не ставить расписание
  }
  try {
    await вызвать('LocalNotifications', 'cancelAll');
    if (уведомления.length) await вызвать('LocalNotifications', 'schedule', { notifications: уведомления.map(м.параметрыМоста) });
    return 'включено';
  } catch {
    return 'ошибка';
  }
}

export async function включитьЛокально(данные: ДанныеРасписания): Promise<ИтогВключения> {
  if (!можноЛокально()) return 'нет-поддержки';
  let р = await обновитьРазрешениеЛокально();
  if (р === 'denied') return 'отказ';
  if (р !== 'granted') {
    try {
      р = изОтвета(await вызвать('LocalNotifications', 'requestPermissions'));
    } catch {
      return 'ошибка';
    }
    известное = р;
    if (р === 'denied') return 'отказ';
    if (р !== 'granted') return 'закрыто';
  }
  return поставить(данные);
}

export async function обновитьЛокально(данные: ДанныеРасписания): Promise<ИтогВключения> {
  if (!можноЛокально()) return 'нет-поддержки';
  if ((await обновитьРазрешениеЛокально()) !== 'granted') return 'нет-разрешения';
  return поставить(данные);
}

export async function выключитьЛокально(): Promise<'выключено'> {
  if (!можноЛокально()) return 'выключено';
  try {
    await вызвать('LocalNotifications', 'cancelAll');
  } catch {
    // нечего снимать
  }
  return 'выключено';
}

export async function проверитьЛокально(данные: Pick<ДанныеРасписания, 'язык' | 'город'> & Partial<Pick<ДанныеРасписания, 'пункты' | 'звук'>>): Promise<'отправлено' | 'нет-подписки' | 'ошибка'> {
  if (!можноЛокально()) return 'ошибка';
  if ((await обновитьРазрешениеЛокально()) !== 'granted') return 'нет-подписки';
  try {
    const м = await план();
    const у = м.проверочноеIOS(данные.язык, данные.город, Date.now(), данные.пункты, данные.звук, await м.файлыЗвуковIOS());
    await вызвать('LocalNotifications', 'schedule', { notifications: [м.параметрыМоста(у)] });
    return 'отправлено';
  } catch {
    return 'ошибка';
  }
}

export function слушатьНажатияЛокально(): () => void {
  if (!можноЛокально()) return () => {};
  return слушать('LocalNotifications', 'localNotificationActionPerformed', (данные) => {
    const д = данные as { actionId?: unknown; notification?: { extra?: unknown } } | null;
    const адрес = адресДействия(д?.actionId, д?.notification?.extra);
    if (!адрес || typeof window === 'undefined') return;
    try {
      if (window.location.hash !== адрес) window.location.hash = адрес;
    } catch {
      // нет location — ничего
    }
  });
}
