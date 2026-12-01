/**
 * Запросы викторины и конкурса приглашений к своему серверу (server/quiz.py, server/referral.py) — ленивый чанк игр.
 * Под /api/account/ (кука аккаунта HttpOnly живёт на Path=/api/account; без входа — тоже можно: раунд без рейтинга).
 * Свой маленький помощник, не account/api.ts: иначе Metro вынес бы общее в __common, который грузится всем (account.ts).
 *
 * Контракт: каждый запрос → Promise<Ответ<T>>: { ок: true, данные } | { ок: false, код, данные? } — код ошибки сервера
 * ('day_limit', 'rate', 'login', 'nick_taken', …) или 'нет-сети'. Изменения — POST с X-Aiustaz-Account: 1.
 */
export type Ответ<T> = { ок: true; данные: T } | { ок: false; код: string; данные?: Record<string, unknown> };

export type Вариант = string | { t?: string; ar?: string };
export type Вопрос = { i: number; из: number; q: string; n?: string; ar?: string; o: Вариант[]; секунд: number; уровень?: number; база?: number; серия?: number; прошло_мс?: number; счёт?: number; верных?: number; черновик?: boolean };
export type Начало = { раунд: string; рейтинг: boolean; осталось: number; вопрос: Вопрос; тема?: string | null; тренировка?: boolean };
/** Тема Состязания (server/quiz.py GET quiz/topics): рейтинг — проверенных ≥ 10; можно — всего ≥ 10 (иначе тренировка). */
export type Тема = { id: string; всего: number; в_игре: number; рейтинг: boolean; можно: boolean };
export type ИтогУровня = { из: number; верных: number; очки: number };
export type ИтогРаунда = { счёт: number; верных: number; из: number; рейтинг: boolean; тренировка?: boolean; ник?: boolean; место_недели?: number | null; по_уровням?: Partial<Record<'1' | '2' | '3', ИтогУровня>> };
export type ОтветНаВопрос = { верно: boolean; правильный: number; очки: number; база: number; скорость: number; серия: number; уровень: number; мс: number; счёт: number; верных: number; ист?: string; ссылки?: string[]; далее: number | null; итог: ИтогРаунда | null };
export type СтрокаЛидера = { место: number; ник: string; очки?: number; верных?: number; приглашено?: number; я: boolean };
export type Лидеры = { период: 'week' | 'all'; с?: string; по?: string; топ: СтрокаЛидера[]; я: { место: number | null; очки: number; верных: number; ник: string | null } | null };
export type Конкурс = { с: string; по: string; вид: string; мест: number; призы: Partial<Record<string, string>>; дней_осталось: number; идёт: boolean; условия: string };
export type МоёПриглашение = { код: string; ссылка: string; засчитано: number; всего: number; ждут: number; конкурс: Конкурс };
export type ЛидерыКонкурса = { конкурс: Конкурс; топ: СтрокаЛидера[]; я: { место: number | null; приглашено: number; ник: string | null } | null };
export type Профиль = { ник: string | null; ник_скрыт: boolean; дисквалифицирован: boolean };

const ЗАГОЛОВКИ = { 'Content-Type': 'application/json', 'X-Aiustaz-Account': '1' };

async function запрос<T>(путь: string, тело?: unknown): Promise<Ответ<T>> {
  try {
    const о = await fetch('/api/account/' + путь, {
      method: тело === undefined ? 'GET' : 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: ЗАГОЛОВКИ,
      body: тело === undefined ? undefined : JSON.stringify(тело),
    });
    const д = (await о.json().catch(() => null)) as (T & { ошибка?: string }) | null;
    if (!о.ok) return { ок: false, код: д?.ошибка ?? (о.status === 401 ? 'login' : 'ошибка'), данные: (д ?? undefined) as Record<string, unknown> | undefined };
    return { ок: true, данные: д as T };
  } catch {
    return { ок: false, код: 'нет-сети' };
  }
}

export const начатьРаунд = (lang: string, dev: string, topic: string | null = null) => запрос<Начало>('quiz/start', topic ? { lang, dev, topic } : { lang, dev });
export const темыСостязания = () => запрос<{ темы: Тема[] }>('quiz/topics');
export const ответить = (раунд: string, i: number, выбор: number) => запрос<ОтветНаВопрос>('quiz/answer', { раунд, i, выбор });
export const следующийВопрос = (раунд: string) => запрос<{ вопрос: Вопрос }>('quiz/next', { раунд });
export const лидерыВикторины = (период: 'week' | 'all') => запрос<Лидеры>('quiz/leaders?period=' + период);
export const профильИгры = () => запрос<Профиль>('game/me');
export const моёПриглашение = () => запрос<МоёПриглашение>('ref/me');
export const лидерыКонкурса = () => запрос<ЛидерыКонкурса>('ref/leaders');
