/**
 * Уведомления о намазе в iPhone-приложении — план ЛОКАЛЬНЫХ уведомлений (чистые функции, без React, сети и часов).
 *
 * Решение владельца 30.11.2026: приложение для iPhone — оболочка над aiustaz.pro + нативные функции. Web Push внутри
 * WKWebView не работает, поэтому в приложении расписание ставит САМ ТЕЛЕФОН (модуль LocalNotifications оболочки):
 * без сервера, без подписки и без APNs — ничего, кроме самого расписания на телефоне, никуда не уходит.
 * Модуль грузится ТОЛЬКО внутри iPhone-приложения (import() в notify/local.ts) — в веб-бандл сайта не входит.
 * Тексты — как у сервера Web Push (server/push.py ТЕКСТЫ, НАЗВАНИЯ, ДЖУМА; тест scripts/test-notify.mjs сверяет таблицы):
 * владелец 28.11.2026 («как Sajda») — заголовок «Иша · 19:03», текст — только город; без текста Корана, без эмодзи,
 * без призывов; восход — не намаз. kk, uz, en, ar, tr, id, ur — черновик для редактора-носителя.
 *
 * Ограничение iOS: телефон держит не больше 64 запланированных уведомлений приложения (остальные молча отбрасывает).
 * Поэтому в план идут ближайшие ПРЕДЕЛ_IOS − 1 пунктов (5 намазов — ≈ 12 суток, с напоминанием заранее — ≈ 6) и одно
 * тихое «Откройте AI Ustaz, чтобы обновить время намаза» — через минуту после первого пункта последних суток плана.
 * Каждое открытие приложения (notify/useNotify.ts) ставит план заново — расписание сдвигается вперёд само.
 *
 * Контракт:
 *   текстПункта(пункт, язык, город) → { title, body, kind: 'prayer' | 'soon', url } — как server/push.py уведомление();
 *   планIOS({ пункты, язык, город }) → УведомлениеIOS[] (≤ ПРЕДЕЛ_IOS, по возрастанию at, id 1…64, без координат);
 *   проверочноеIOS(язык, город, сейчас, пункты?) → УведомлениеIOS — «Уведомления включены» и следующий намаз через 5 с
 *     (id ID_ПРОВЕРКИ; владелец 30.11.2026 — сразу после включения и по «Проверить уведомление»);
 *   ближайшийНамаз(пункты, после) → следующий намаз плана (не восход, не напоминание) или null;
 *   категорииIOS(язык) → кнопки под уведомлением: «Время намаза», «Кибла» (registerActionTypes);
 *   адресДействия, ПРЕДЕЛ_IOS — из notify/local.ts (они нужны и без этого модуля);
 *   параметрыМоста(у) → объект для LocalNotifications.schedule (schedule.at — Date: WKWebView передаёт его как NSDate).
 *   файлыЗвуковIOS() → Promise<ФайлыЗвуков> — что есть в сборке (AiUstaz.sounds(), один раз за запуск страницы);
 *   звукIOS(звук, файлы) → имя файла звука — владелец 30.11.2026: «Азан», «Такбир», «Обычный звук». файлы — записи в
 *     сборке приложения (модуль AiUstaz sounds(), ios-app/ios/App/App/AiUstazPlugin.swift; живой муэдзин, открытая
 *     лицензия — content/sounds/sources.json): 'азан' → namaz-azan.* (≤ 30 с), 'такбир' → namaz-takbir.*, 'обычный' и
 *     нет записи (старая сборка, запись ещё не добавлена) → обычный звук iOS (ЗВУК). Напоминание «через N мин» — всегда
 *     обычным звуком: азан и такбир — только в само время намаза.
 */
import type { Язык } from '../i18n/languages';
import type { КлючВремени } from '../prayer/times';
import { естьМодуль, вызвать } from '../native/iosShell.ts';
import { ПРЕДЕЛ_IOS, адресДействия, type АдресУведомления } from './local.ts';
import type { ЗвукУведомления, ПунктРасписания } from './schedule';

export { ПРЕДЕЛ_IOS, адресДействия };
export const ID_ПРОВЕРКИ = 9001;
export const КАТЕГОРИЯ = 'aiustaz-namaz';
export const НИТЬ = 'aiustaz-namaz';
/** Нет такого файла звука → iOS играет обычный звук уведомлений (без поля sound модуль ставит беззвучное). */
export const ЗВУК = 'default';
const МИНУТА = 60_000;
const СУТКИ = 86_400_000;

// = server/push.py НАЗВАНИЯ, ДЖУМА, ТЕКСТЫ (сверяет scripts/test-notify.mjs).
export const НАЗВАНИЯ_УВЕДОМЛЕНИЙ: Record<Язык, Record<КлючВремени, string>> = {
  ru: { fajr: 'Фаджр', sunrise: 'Восход', dhuhr: 'Зухр', asr: 'Аср', maghrib: 'Магриб', isha: 'Иша' },
  kk: { fajr: 'Таң', sunrise: 'Күн шығуы', dhuhr: 'Бесін', asr: 'Екінті', maghrib: 'Ақшам', isha: 'Құптан' },
  uz: { fajr: 'Bomdod', sunrise: 'Quyosh', dhuhr: 'Peshin', asr: 'Asr', maghrib: 'Shom', isha: 'Xufton' },
  en: { fajr: 'Fajr', sunrise: 'Sunrise', dhuhr: 'Dhuhr', asr: 'Asr', maghrib: 'Maghrib', isha: 'Isha' },
  ar: { fajr: 'الفجر', sunrise: 'الشروق', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' },
  tr: { fajr: 'İmsak', sunrise: 'Güneş', dhuhr: 'Öğle', asr: 'İkindi', maghrib: 'Akşam', isha: 'Yatsı' },
  id: { fajr: 'Subuh', sunrise: 'Terbit', dhuhr: 'Zuhur', asr: 'Asar', maghrib: 'Magrib', isha: 'Isya' },
  ur: { fajr: 'فجر', sunrise: 'طلوع آفتاب', dhuhr: 'ظہر', asr: 'عصر', maghrib: 'مغرب', isha: 'عشاء' },
};

export const ДЖУМА: Record<Язык, string> = {
  ru: 'Джума',
  kk: 'Жұма намазы',
  uz: 'Juma namozi',
  en: "Jumu'ah prayer",
  ar: 'صلاة الجمعة',
  tr: 'Cuma namazı',
  id: 'Salat Jumat',
  ur: 'جمعہ کی نماز',
};

type Тексты = { напоминание: string; обновить_заголовок: string; обновить: string; проверка_заголовок: string; проверка: string; кнопка_намаз: string; кнопка_кибла: string };

export const ТЕКСТЫ_УВЕДОМЛЕНИЙ: Record<Язык, Тексты> = {
  ru: {
    напоминание: 'Через {мин} мин — {намаз} ({время})',
    обновить_заголовок: 'AI Ustaz',
    обновить: 'Откройте AI Ustaz, чтобы обновить время намаза',
    проверка_заголовок: 'Уведомления включены · AI Ustaz',
    проверка: 'Следующий намаз: {намаз} · {время} · {город}',
    кнопка_намаз: 'Время намаза',
    кнопка_кибла: 'Кибла',
  },
  kk: {
    напоминание: '{мин} минуттан кейін — {намаз} ({время})',
    обновить_заголовок: 'AI Ustaz',
    обновить: 'Намаз уақытын жаңарту үшін AI Ustaz-ты ашыңыз',
    проверка_заголовок: 'Хабарландыру қосулы · AI Ustaz',
    проверка: 'Келесі намаз: {намаз} · {время} · {город}',
    кнопка_намаз: 'Намаз уақыты',
    кнопка_кибла: 'Құбыла',
  },
  uz: {
    напоминание: '{мин} daqiqadan keyin — {намаз} ({время})',
    обновить_заголовок: 'AI Ustaz',
    обновить: 'Namoz vaqtini yangilash uchun AI Ustazni oching',
    проверка_заголовок: 'Bildirishnomalar yoqildi · AI Ustaz',
    проверка: 'Keyingi namoz: {намаз} · {время} · {город}',
    кнопка_намаз: 'Namoz vaqti',
    кнопка_кибла: 'Qibla',
  },
  en: {
    напоминание: 'In {мин} min — {намаз} ({время})',
    обновить_заголовок: 'AI Ustaz',
    обновить: 'Open AI Ustaz to update the prayer times',
    проверка_заголовок: 'Notifications are on · AI Ustaz',
    проверка: 'Next prayer: {намаз} · {время} · {город}',
    кнопка_намаз: 'Prayer times',
    кнопка_кибла: 'Qibla',
  },
  ar: {
    напоминание: 'بعد {мин} د — {намаз} ({время})',
    обновить_заголовок: 'AI Ustaz',
    обновить: 'افتح AI Ustaz لتحديث مواقيت الصلاة',
    проверка_заголовок: 'تم تفعيل التنبيهات · AI Ustaz',
    проверка: 'الصلاة القادمة: {намаз} · {время} · {город}',
    кнопка_намаз: 'مواقيت الصلاة',
    кнопка_кибла: 'القبلة',
  },
  tr: {
    напоминание: '{мин} dk sonra — {намаз} ({время})',
    обновить_заголовок: 'AI Ustaz',
    обновить: "Namaz vakitlerini güncellemek için AI Ustaz'ı açın",
    проверка_заголовок: 'Bildirimler açık · AI Ustaz',
    проверка: 'Sıradaki namaz: {намаз} · {время} · {город}',
    кнопка_намаз: 'Namaz vakitleri',
    кнопка_кибла: 'Kıble',
  },
  id: {
    напоминание: '{мин} menit lagi — {намаз} ({время})',
    обновить_заголовок: 'AI Ustaz',
    обновить: 'Buka AI Ustaz untuk memperbarui waktu salat',
    проверка_заголовок: 'Notifikasi aktif · AI Ustaz',
    проверка: 'Salat berikutnya: {намаз} · {время} · {город}',
    кнопка_намаз: 'Waktu salat',
    кнопка_кибла: 'Kiblat',
  },
  ur: {
    напоминание: '{мин} منٹ بعد — {намаз} ({время})',
    обновить_заголовок: 'AI Ustaz',
    обновить: 'نماز کے اوقات تازہ کرنے کے لیے AI Ustaz کھولیں',
    проверка_заголовок: 'اطلاعات آن ہیں · AI Ustaz',
    проверка: 'اگلی نماز: {намаз} · {время} · {город}',
    кнопка_намаз: 'نماز کے اوقات',
    кнопка_кибла: 'قبلہ',
  },
};

export type ВидУведомления = 'prayer' | 'soon' | 'refresh' | 'test';
/** Файлы звуков в сборке приложения (модуль AiUstaz sounds()); пусто — файла нет. */
export type ФайлыЗвуков = { azan?: string; takbir?: string };

let файлы: Promise<ФайлыЗвуков> | null = null;

/** Файлы звуков этой сборки (модуль AiUstaz sounds()) — один раз за запуск страницы; старая сборка — {}. */
export function файлыЗвуковIOS(): Promise<ФайлыЗвуков> {
  if (!естьМодуль('AiUstaz')) return Promise.resolve({});
  файлы ??= вызвать<{ azan?: unknown; takbir?: unknown }>('AiUstaz', 'sounds')
    .then((о) => ({
      ...(typeof о?.azan === 'string' && о.azan ? { azan: о.azan } : {}),
      ...(typeof о?.takbir === 'string' && о.takbir ? { takbir: о.takbir } : {}),
    }))
    .catch(() => ({}));
  return файлы;
}

export function звукIOS(звук: ЗвукУведомления | undefined, файлы: ФайлыЗвуков = {}): string {
  if (звук === 'азан' && файлы.azan) return файлы.azan;
  if (звук === 'такбир' && файлы.takbir) return файлы.takbir;
  return ЗВУК;
}

export type УведомлениеIOS = {
  id: number;
  title: string;
  body: string;
  /** Момент показа, мс UTC. */
  at: number;
  kind: ВидУведомления;
  url: АдресУведомления;
  /** Обычный звук уведомлений; у тихого «обновить» звука нет. */
  sound?: string;
  actionTypeId?: string;
};

const языкИли = (язык: string): Язык => (язык in ТЕКСТЫ_УВЕДОМЛЕНИЙ ? (язык as Язык) : 'ru');

function подставить(шаблон: string, значения: Record<string, string | number>): string {
  return шаблон.replace(/\{([^{}]+)\}/g, (весь, имя: string) => (имя in значения ? String(значения[имя]) : весь));
}

/** Пятница по местному времени места (off — смещение пояса места в минутах), как server/push.py пятница(). */
function пятница(момент: number, off: number): boolean {
  return new Date(момент + off * МИНУТА).getUTCDay() === 5;
}

function названиеНамаза(пункт: ПунктРасписания, я: Язык): string {
  return пункт.key === 'dhuhr' && пятница(пункт.at + пункт.before * МИНУТА, пункт.off) ? ДЖУМА[я] : НАЗВАНИЯ_УВЕДОМЛЕНИЙ[я][пункт.key];
}

export function текстПункта(пункт: ПунктРасписания, язык: string, город: string): { title: string; body: string; kind: 'prayer' | 'soon'; url: АдресУведомления } {
  const я = языкИли(язык);
  const т = ТЕКСТЫ_УВЕДОМЛЕНИЙ[я];
  const название = названиеНамаза(пункт, я);
  if (пункт.before) return { title: подставить(т.напоминание, { мин: пункт.before, намаз: название, время: пункт.time }), body: город, kind: 'soon', url: '#/prayer' };
  return { title: `${название} · ${пункт.time}`, body: город, kind: 'prayer', url: '#/prayer' };
}

export function планIOS({ пункты, язык, город, звук, файлы }: { пункты: readonly ПунктРасписания[]; язык: string; город: string; звук?: ЗвукУведомления; файлы?: ФайлыЗвуков }): УведомлениеIOS[] {
  const я = языкИли(язык);
  const по = [...пункты].sort((а, б) => а.at - б.at || б.before - а.before).slice(0, ПРЕДЕЛ_IOS - 1);
  const файлЗвука = звукIOS(звук, файлы);
  // Азан и такбир — только в само время намаза; напоминание «через 10 мин» — обычным звуком.
  const план: УведомлениеIOS[] = по.map((п, i) => ({ id: i + 1, at: п.at, ...текстПункта(п, я, город), sound: п.before ? ЗВУК : файлЗвука, actionTypeId: КАТЕГОРИЯ }));
  if (по.length) {
    const конец = по[по.length - 1].at;
    // Через минуту после первого пункта последних суток плана: днём, рядом с обычным уведомлением, а не ночью.
    const опора = по.find((п) => п.at >= конец - СУТКИ) ?? по[по.length - 1];
    const т = ТЕКСТЫ_УВЕДОМЛЕНИЙ[я];
    план.push({ id: план.length + 1, at: опора.at + МИНУТА, title: т.обновить_заголовок, body: т.обновить, kind: 'refresh', url: '#/notifications' });
  }
  return план.sort((а, б) => а.at - б.at);
}

/** Следующий намаз плана (не восход, не напоминание) после момента — как server/db.py ближайший(). */
export function ближайшийНамаз(пункты: readonly ПунктРасписания[], после: number): ПунктРасписания | null {
  return [...пункты].filter((п) => !п.before && п.key !== 'sunrise' && п.at > после).sort((а, б) => а.at - б.at)[0] ?? null;
}

/** «Уведомления включены · AI Ustaz» — «Следующий намаз: Аср · 14:39 · Алматы» (как server/push.py уведомление_проверка). */
export function проверочноеIOS(язык: string, город: string, сейчас: number, пункты: readonly ПунктРасписания[] = [], звук?: ЗвукУведомления, файлы?: ФайлыЗвуков): УведомлениеIOS {
  const я = языкИли(язык);
  const т = ТЕКСТЫ_УВЕДОМЛЕНИЙ[я];
  const п = ближайшийНамаз(пункты, сейчас + 5000);
  const body = п ? подставить(т.проверка, { намаз: названиеНамаза(п, я), время: п.time, город }) : город;
  // Проверочное — выбранным звуком: человек сразу слышит свой выбор.
  return { id: ID_ПРОВЕРКИ, at: сейчас + 5000, title: т.проверка_заголовок, body, kind: 'test', url: '#/notifications', sound: звукIOS(звук, файлы), actionTypeId: КАТЕГОРИЯ };
}

export function категорииIOS(язык: string): { types: { id: string; actions: { id: string; title: string; foreground: boolean }[] }[] } {
  const т = ТЕКСТЫ_УВЕДОМЛЕНИЙ[языкИли(язык)];
  return {
    types: [
      {
        id: КАТЕГОРИЯ,
        actions: [
          { id: 'prayer', title: т.кнопка_намаз, foreground: true },
          { id: 'qibla', title: т.кнопка_кибла, foreground: true },
        ],
      },
    ],
  };
}

export function параметрыМоста(у: УведомлениеIOS): Record<string, unknown> {
  return {
    id: у.id,
    title: у.title,
    body: у.body,
    schedule: { at: new Date(у.at) },
    threadIdentifier: НИТЬ,
    extra: { v: 1, kind: у.kind, url: у.url },
    ...(у.sound ? { sound: у.sound } : {}),
    ...(у.actionTypeId ? { actionTypeId: у.actionTypeId } : {}),
  };
}
