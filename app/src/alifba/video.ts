/**
 * Видеоуроки «Арабский алфавит»: какие ролики есть, какой файл показать на языке интерфейса и на этой сети.
 *
 * Решения владельца 01.12.2026: видеоуроки снимаются вертикально 9:16 (720×1280, ~2:15, H.264/AAC), по одному на букву и
 * на язык — оригинал на русском, kk/uz/en — дубляж поверх того же видео; «Делай вертикальный блок видео на сайте».
 * Файлы — только со своего домена: /aiustaz-media/alifba/<id>-<язык>[-480].<sha256[:8]>.mp4 и постер .jpg/.webp
 * (nginx aiustaz.pro, batr-world deploy/aiustaz-app.nginx.conf; CSP media-src и img-src 'self'). Запись готовит
 * tools/alifba/publish_video.py (перекодирует, считает sha256, пишет сюда), файлы на сервер кладёт workflow
 * batr-world «AI Ustaz media».
 *
 * Данные: content/alifba/videos.json
 *   { "<id буквы>": { "<язык>": { src, src480?, poster?, длительность?, sha256?, байт? }, … }, … }
 *   src — 720p, src480 — облегчённый 480p (по желанию), длительность — секунды; sha256/байт — для сверки при выкладке;
 *   youtube — id того же ролика на канале AI Ustaz: только для обратной ссылки из описаний на YouTube, в приложение не
 *   идёт. В приложение импортируется облегчённая копия app/src/alifba/videos.generated.json — только src, src480, poster,
 *   длительность (tools/alifba/build_videos.py): sha256/байт не раздувают чанк (бюджет JS check-dist), ссылок на YouTube
 *   в JS нет. Владелец 02.12.2026: «Нам не нужно людей отправлять наоборот на YouTube… мы с YouTube должны к нам
 *   отправлять. Там не должно быть такой кнопки. Пусть человек смотрит у нас видео… и дальше выполняет задание» —
 *   ни кнопки YouTube, ни встраивания (iframe — трекинг, cookies, реклама); играет только свой файл.
 *
 * Контракт (чистые функции, без React — проверяются в node, scripts/e2e-alifba.mjs):
 *   проверитьВидео(сырые) → Record<id, ВидеоБуквы> — только свои файлы (/aiustaz-media/… или media/…, mp4/webm; постер —
 *     jpg/png/webp), только 28 букв и языки интерфейса; кривые записи и поля отбрасываются;
 *   выбратьВидео(видео буквы, язык) → { файл, язык, другойЯзык } | null — ролик на языке интерфейса; нет его — русский
 *     оригинал (другойЯзык = true, экран пишет «Видео на русском»); нет и русского — null (заглушка «Видеоурок скоро»);
 *   медленнаяСеть(связь) — navigator.connection: saveData или effectiveType slow-2g/2g/3g;
 *   адресВидео(файл, связь) → src480 на медленной сети (если есть), иначе src;
 *   длительностьТекстом(секунды) → «2:15»;
 *   проверитьДосмотрено(сырые) / отметитьДосмотрено(список, id) — «досмотрел» только на устройстве (alifba/store.ts,
 *     ключ «aiustaz:alifba.video.v1»): без аналитики, на сервер не уходит;
 *   КЛЮЧ_ТЕСТА_ВИДЕО — только для тестов на localhost: localStorage «aiustaz:alifba-videos-test» подменяет список роликов
 *     (на aiustaz.pro и batr.kz не читается).
 */
import { ВСЕ_ЯЗЫКИ, type Язык } from '../i18n/languages.ts';
import { ПОРЯДОК_АЛФАВИТА } from './data.ts';

export type ФайлВидео = { src: string; src480: string | null; poster: string | null; длительность: number | null };
export type ВидеоБуквы = Partial<Record<Язык, ФайлВидео>>;
export type ВыборВидео = { файл: ФайлВидео; язык: Язык; другойЯзык: boolean };
export type Связь = { saveData?: boolean; effectiveType?: string } | null | undefined;

/** Язык оригинала: остальные — дубляж; нет дубляжа — показываем оригинал с подписью. */
export const ЯЗЫК_ОРИГИНАЛА: Язык = 'ru';
/** Ключ «досмотрел» в engine/storage.ts (с префиксом «aiustaz:»). */
export const КЛЮЧ_ДОСМОТРЕНО = 'alifba.video.v1';
export const КЛЮЧ_ТЕСТА_ВИДЕО = 'aiustaz:alifba-videos-test';

/** Свой файл видео: /aiustaz-media/… или media/…, без «..» и «//», mp4/webm. */
export const ЭТО_ВИДЕО_АЛИФБЫ = /^(\/aiustaz-media\/|media\/)(?!.*\.\.)(?!.*\/\/)[A-Za-z0-9_./-]+\.(mp4|webm)$/;
export const ЭТО_ПОСТЕР_АЛИФБЫ = /^(\/aiustaz-media\/|media\/)(?!.*\.\.)(?!.*\/\/)[A-Za-z0-9_./-]+\.(jpg|jpeg|png|webp)$/;

function проверитьФайл(з: unknown): ФайлВидео | null {
  if (!з || typeof з !== 'object' || Array.isArray(з)) return null;
  const в = з as Record<string, unknown>;
  if (typeof в.src !== 'string' || !ЭТО_ВИДЕО_АЛИФБЫ.test(в.src)) return null;
  const д = в['длительность'];
  return {
    src: в.src,
    src480: typeof в.src480 === 'string' && ЭТО_ВИДЕО_АЛИФБЫ.test(в.src480) ? в.src480 : null,
    poster: typeof в.poster === 'string' && ЭТО_ПОСТЕР_АЛИФБЫ.test(в.poster) ? в.poster : null,
    длительность: typeof д === 'number' && д > 0 && д < 3600 ? Math.round(д) : null,
  };
}

export function проверитьВидео(сырые: unknown): Record<string, ВидеоБуквы> {
  const итог: Record<string, ВидеоБуквы> = {};
  if (!сырые || typeof сырые !== 'object' || Array.isArray(сырые)) return итог;
  for (const [id, языки] of Object.entries(сырые as Record<string, unknown>)) {
    if (!ПОРЯДОК_АЛФАВИТА.includes(id) || !языки || typeof языки !== 'object' || Array.isArray(языки)) continue;
    const набор: ВидеоБуквы = {};
    for (const я of ВСЕ_ЯЗЫКИ) {
      const ф = проверитьФайл((языки as Record<string, unknown>)[я]);
      if (ф) набор[я] = ф;
    }
    if (Object.keys(набор).length) итог[id] = набор;
  }
  return итог;
}

export function выбратьВидео(видео: ВидеоБуквы | undefined, язык: Язык): ВыборВидео | null {
  if (!видео) return null;
  const свой = видео[язык];
  if (свой) return { файл: свой, язык, другойЯзык: false };
  const оригинал = видео[ЯЗЫК_ОРИГИНАЛА];
  return оригинал ? { файл: оригинал, язык: ЯЗЫК_ОРИГИНАЛА, другойЯзык: true } : null;
}

export function медленнаяСеть(связь: Связь): boolean {
  if (!связь) return false;
  return связь.saveData === true || ['slow-2g', '2g', '3g'].includes(String(связь.effectiveType ?? ''));
}

export function адресВидео(файл: ФайлВидео, связь: Связь): string {
  return файл.src480 && медленнаяСеть(связь) ? файл.src480 : файл.src;
}

export function длительностьТекстом(секунды: number): string {
  const с = Math.max(0, Math.round(секунды));
  return Math.floor(с / 60) + ':' + String(с % 60).padStart(2, '0');
}

export function проверитьДосмотрено(сырые: unknown): string[] {
  return Array.isArray(сырые) ? [...new Set(сырые.filter((id): id is string => typeof id === 'string' && ПОРЯДОК_АЛФАВИТА.includes(id)))] : [];
}

export function отметитьДосмотрено(список: string[], id: string): string[] {
  return список.includes(id) || !ПОРЯДОК_АЛФАВИТА.includes(id) ? список : [...список, id];
}
