/**
 * Виджет «Время намаза» iPhone-приложения — расписание на 30 дней для экрана блокировки и рабочего стола.
 *
 * Владелец 30.11.2026: «Раз у нас приложение появилось, теперь нам нужно поставить время намаза, чтобы постоянно на
 * экране блокировки выходил. Как вот саджда и другие делают.» Виджет (ios-app/ios/App/PrayerWidget/, WidgetKit) сам
 * ничего не считает и в сеть не ходит: время считает здесь та же логика, что карточка намаза (prayer/hooks.ts
 * временаДняКэш — для КЗ/УЗ официальная таблица ДУМК/УМУз, если она на телефоне; иначе расчёт по методу страны места),
 * а модуль AiUstaz оболочки (App/AiUstazPlugin.swift writeWidget) кладёт JSON в общую группу group.pro.aiustaz.app и
 * перезагружает ленту виджета. Без интернета виджет живёт 30 дней.
 * Модуль грузится import() только внутри iPhone-приложения с модулем AiUstaz (notify/useNotify.ts) — в главный чанк
 * сайта не входит.
 *
 * Контракт:
 *   данныеВиджета({ сейчас, времена, пояс, язык, город, дней? }) → ДанныеВиджета — чистая функция:
 *     { v: 1, lang, rtl, city, names: {fajr…isha}, labels: {title, next, open}, days: [{ d, t: [6 × секунды UTC],
 *       hm: [6 × «05:59» по поясу места] }] } — дни с сегодняшнего (по поясу места) на ДНЕЙ_ВИДЖЕТА вперёд; день, для
 *     которого времени нет, пропускается. Названия — как на экране намаза (prayer/day.ts НАЗВАНИЯ), подписи — на языке
 *     приложения (kk, uz, ar, tr, id, ur — черновик для редактора-носителя); словари в Swift не дублируются.
 *     КООРДИНАТ НЕТ — только моменты, местное время строкой, город и подписи. Без текста Корана.
 *   записатьВиджет(данные) → 'записано' | 'нет-модуля' | 'ошибка' — вызов модуля AiUstaz (исключений не бросает).
 */
import type { Язык } from '../i18n/languages';
import { естьМодуль, вызвать } from '../native/iosShell.ts';
import { НАЗВАНИЯ, деньРК, сдвигДня, чч_мм } from '../prayer/day.ts';
import type { ВременаДня, КлючВремени } from '../prayer/times';
import { ТЕКСТЫ_УВЕДОМЛЕНИЙ } from './localPlan.ts';

export const ВЕРСИЯ_ВИДЖЕТА = 1;
export const ДНЕЙ_ВИДЖЕТА = 30;
export const ПОРЯДОК_ВИДЖЕТА: readonly КлючВремени[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];

type Подписи = { title: string; next: string; open: string };

/** open — как тихое уведомление «обновите» (notify/localPlan.ts ТЕКСТЫ_УВЕДОМЛЕНИЙ.обновить). */
const ПОДПИСИ: Record<Язык, Omit<Подписи, 'open'>> = {
  ru: { title: 'Время намаза', next: 'Следующий намаз' },
  kk: { title: 'Намаз уақыты', next: 'Келесі намаз' },
  uz: { title: 'Namoz vaqti', next: 'Keyingi namoz' },
  en: { title: 'Prayer times', next: 'Next prayer' },
  ar: { title: 'مواقيت الصلاة', next: 'الصلاة القادمة' },
  tr: { title: 'Namaz vakitleri', next: 'Sıradaki namaz' },
  id: { title: 'Waktu salat', next: 'Salat berikutnya' },
  ur: { title: 'نماز کے اوقات', next: 'اگلی نماز' },
  bn: { title: 'নামাজের সময়', next: 'পরবর্তী নামাজ' },
  ky: { title: 'Намаз убактысы', next: 'Кийинки намаз' },
  tt: { title: 'Намаз вакытлары', next: 'Киләсе намаз' },
  az: { title: 'Namaz vaxtları', next: 'Növbəti namaz' },
  zh: { title: '礼拜时间', next: '下一次礼拜' },
};

export type ДеньВиджета = { d: string; t: number[]; hm: string[] };
export type ДанныеВиджета = {
  v: typeof ВЕРСИЯ_ВИДЖЕТА;
  lang: Язык;
  rtl: boolean;
  city: string;
  names: Record<КлючВремени, string>;
  labels: Подписи;
  days: ДеньВиджета[];
};

function деньИлиNull(времена: (день: string) => ВременаДня | null, день: string): ВременаДня | null {
  try {
    return времена(день);
  } catch {
    return null; // нет таблицы или расчёт не вышел — день пропускаем
  }
}

const языкИли = (язык: string): Язык => (язык in ПОДПИСИ ? (язык as Язык) : 'ru');

export function данныеВиджета({
  сейчас,
  времена,
  пояс,
  язык,
  город,
  дней = ДНЕЙ_ВИДЖЕТА,
}: {
  сейчас: number;
  времена: (день: string) => ВременаДня | null;
  пояс: string;
  язык: string;
  город: string;
  дней?: number;
}): ДанныеВиджета {
  const я = языкИли(язык);
  const начало = деньРК(сейчас, пояс);
  const days: ДеньВиджета[] = [];
  for (let i = 0; i < дней; i++) {
    const d = сдвигДня(начало, i);
    const в = деньИлиNull(времена, d);
    if (!в || !ПОРЯДОК_ВИДЖЕТА.every((к) => Number.isFinite(в[к]))) continue;
    days.push({ d, t: ПОРЯДОК_ВИДЖЕТА.map((к) => Math.round(в[к] / 1000)), hm: ПОРЯДОК_ВИДЖЕТА.map((к) => чч_мм(в[к], пояс)) });
  }
  return {
    v: ВЕРСИЯ_ВИДЖЕТА,
    lang: я,
    rtl: я === 'ar' || я === 'ur',
    city: город.slice(0, 60),
    names: Object.fromEntries(ПОРЯДОК_ВИДЖЕТА.map((к) => [к, НАЗВАНИЯ[к][я]])) as Record<КлючВремени, string>,
    labels: { ...ПОДПИСИ[я], open: ТЕКСТЫ_УВЕДОМЛЕНИЙ[я].обновить },
    days,
  };
}

export async function записатьВиджет(данные: ДанныеВиджета): Promise<'записано' | 'нет-модуля' | 'ошибка'> {
  if (!естьМодуль('AiUstaz')) return 'нет-модуля';
  if (!данные.days.length) return 'ошибка';
  try {
    await вызвать('AiUstaz', 'writeWidget', { json: JSON.stringify(данные) });
    return 'записано';
  } catch {
    return 'ошибка';
  }
}
