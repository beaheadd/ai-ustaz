/**
 * Викторина и конкурс приглашений — чистые функции для экранов (тест — scripts/test-game.mjs).
 * Решение владельца 29.11.2026: «Должны быть соревнования… список лидеров… у каждого будет своя ссылка».
 *
 * Контракт:
 *   доляВремени(прошлоМс, секунд) → 0…1 — сколько времени вопроса осталось (для тонкой полосы, без мигания);
 *   секундОсталось(прошлоМс, секунд) → целое ≥ 0;
 *   текстВарианта(вариант) → { текст, арабский } — вариант сервера: строка или { t?, ar? } (имя суры: транслитерация и
 *     арабское имя из Tanzil);
 *   призыНаЯзыке(призы, язык) → string | null — текст владельца на языке интерфейса, иначе ru, иначе en, иначе любой;
 *   периодПодписью(с, по, локаль) → «1–30 нояб.» / «15 нояб. – 15 дек. 2026» (Intl, сутки как есть);
 *   ссылкаСКодом(ссылка) → ссылка, только если это https://aiustaz.pro/?r=<код>, иначе адрес сайта;
 *   никЛокально(ник) → код | null — только длина и знаки (остальное проверяет сервер, server/nick.py).
 */
export const АДРЕС_ИГРЫ = 'https://aiustaz.pro/';

export function доляВремени(прошлоМс: number, секунд: number): number {
  const всего = Math.max(1, секунд * 1000);
  return Math.max(0, Math.min(1, 1 - прошлоМс / всего));
}

export function секундОсталось(прошлоМс: number, секунд: number): number {
  return Math.max(0, Math.ceil((секунд * 1000 - прошлоМс) / 1000));
}

export function текстВарианта(в: string | { t?: string; ar?: string }): { текст: string | null; арабский: string | null } {
  if (typeof в === 'string') return { текст: в, арабский: null };
  return { текст: в.t ?? null, арабский: в.ar ?? null };
}

export function призыНаЯзыке(призы: Partial<Record<string, string>> | null | undefined, язык: string): string | null {
  if (!призы) return null;
  const т = призы[язык] ?? призы.ru ?? призы.en ?? Object.values(призы).find((з) => typeof з === 'string' && з.trim());
  return т && т.trim() ? т.trim() : null;
}

export function периодПодписью(с: string, по: string, локаль: string): string {
  const д = (з: string) => new Date(з + 'T12:00:00Z');
  try {
    const а = д(с);
    const б = д(по);
    const тотЖеГод = а.getUTCFullYear() === б.getUTCFullYear();
    const ф = new Intl.DateTimeFormat(локаль, { day: 'numeric', month: 'short', timeZone: 'UTC', ...(тотЖеГод ? {} : { year: 'numeric' }) });
    const фГод = new Intl.DateTimeFormat(локаль, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
    return `${ф.format(а)} – ${фГод.format(б)}`;
  } catch {
    return `${с} – ${по}`;
  }
}

export function ссылкаСКодом(ссылка: string | null | undefined): string {
  return ссылка && /^https:\/\/aiustaz\.pro\/\?r=[a-z2-9]{6,10}$/.test(ссылка) ? ссылка : АДРЕС_ИГРЫ;
}

export function никЛокально(ник: string): 'nick_len' | 'nick_chars' | null {
  const н = ник.replace(/\s+/g, ' ').trim();
  if (н.length < 3 || н.length > 20) return 'nick_len';
  if (!/^[\p{L}\p{N} _ʻʼ‘’'-]+$/u.test(н) || !/\p{L}/u.test(н)) return 'nick_chars';
  return null;
}
