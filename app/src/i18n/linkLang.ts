/**
 * Язык из ссылки (?lang=<код>) — один раз при загрузке страницы, до приложения (импортируется в index.ts после
 * game/firstRun.ts и stats/landing.ts).
 *
 * Владелец 02.12.2026: короткие ссылки из описаний роликов на YouTube (scripts/short-links.mjs, aiustaz.pro/a/<серия>/
 * <язык>.html) ведут сразу на задания урока «на том языке, на котором ты выкладываешь видео». Человек пришёл с ролика
 * на этом языке — включаем его и сохраняем как выбор (сменить можно в «Ещё» и на главной). Код — только из ВСЕ_ЯЗЫКИ
 * ровно (ru, kk, uz, en, ar, tr, id, ur, bn, ky, tt, az, zh); любой другой — не трогаем язык. ?lang= убираем из адресной строки
 * (history.replaceState, как utm в stats/landing.ts) — дальше ссылку пересылают без него; #/маршрут и прочее не трогаем.
 *
 * Онбординг (4 шага с главной) такой человек увидит, когда сам вернётся на главную: язык из ссылки — не «человек сам
 * выбрал язык» (HomeScreen первыйВход). Отметка «язык пришёл по ссылке» — на устройстве, ключ aiustaz:lang-link.v1
 * (не синхронизируется, не уходит на сервер); ставится, только если язык ещё не был выбран и онбординг не пройден.
 *
 * Контракт:
 *   языкИзАдреса(поиск) → Язык | null — чистая функция (?lang=en → 'en'; 'EN', 'xx', '' → null);
 *   адресБезЯзыка(путь, поиск, хэш) → новый адрес без lang или null (lang не было);
 *   языкИзСсылки() → Язык | null — снимок этой загрузки страницы;
 *   языкПоСсылке() → true, если язык поставила ссылка при первом заходе (только веб, синхронно; после онбординга не
 *     важна — главная смотрит и на прогресс.онбордингПройден);
 *   отметитьЯзыкПоСсылке(да) — поставить / снять отметку.
 */
import { ВСЕ_ЯЗЫКИ, type Язык } from './languages';

const КЛЮЧ_ОТМЕТКИ = 'aiustaz:lang-link.v1';

export function языкИзАдреса(поиск: string): Язык | null {
  try {
    const код = new URLSearchParams(поиск || '').get('lang');
    return (ВСЕ_ЯЗЫКИ as readonly string[]).includes(код ?? '') ? (код as Язык) : null;
  } catch {
    return null;
  }
}

export function адресБезЯзыка(путь: string, поиск: string, хэш: string): string | null {
  let п: URLSearchParams;
  try {
    п = new URLSearchParams(поиск || '');
  } catch {
    return null;
  }
  if (!п.has('lang')) return null;
  п.delete('lang');
  const остаток = п.toString();
  return (путь || '/') + (остаток ? '?' + остаток : '') + (хэш || '');
}

function снять(): Язык | null {
  if (typeof window === 'undefined' || typeof location === 'undefined') return null;
  const язык = языкИзАдреса(location.search);
  try {
    const новый = адресБезЯзыка(location.pathname, location.search, location.hash);
    if (новый !== null) history.replaceState(history.state, '', новый);
  } catch {
    // без истории — адрес остаётся как был
  }
  return язык;
}

const СНИМОК = снять();

export function языкИзСсылки(): Язык | null {
  return СНИМОК;
}

export function языкПоСсылке(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(КЛЮЧ_ОТМЕТКИ) === '1';
  } catch {
    return false;
  }
}

export function отметитьЯзыкПоСсылке(да: boolean): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (да) localStorage.setItem(КЛЮЧ_ОТМЕТКИ, '1');
    else localStorage.removeItem(КЛЮЧ_ОТМЕТКИ);
  } catch {
    // нет хранилища — онбординг просто не откладывается
  }
}
