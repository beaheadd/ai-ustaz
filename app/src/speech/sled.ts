/**
 * Клиент слежения за чтением Корана по словам — Whisper без таджвида (владелец 03.12.2026: «в Коране подключи обычный
 * Whisper», как в Tarteel). Нарезка и разбор ответа — speech/sledCore.ts (чистые), микрофон — speech/stream.ts.
 *
 * Контракт:
 *   отправитьКусок(отсчёты: Float32Array 16 кГц, запрос: { сура, якорь, доАята, окончательный }, опции?: { сигнал? })
 *     → Promise<ОтветСлежения> — исключений не бросает.
 * Сервис: POST /api/speech/v1/sled — ОТНОСИТЕЛЬНЫЙ адрес, только свой домен (CSP connect-src 'self'); multipart: audio
 *   (Ogg Opus ≈ 24 кбит/с — speech/opus.ts, владелец 04.12.2026: «сжимать перед отправкой»; браузер без WebCodecs —
 *   WAV 16 кГц моно PCM16), sura, aya, word, final, to_aya, search (место ещё ищем). Таймаут 10 с. 503 — занят или Whisper не подключён.
 * Правила (CLAUDE.md «Данные и приватность»; QML — только свой домен): только при проверкаГолосомВключена(); кусок
 *   уходит только на свой сервер в РК, без cookie и Referer, и забывается после ответа; ответ — только номера слов.
 */
import { проверкаГолосомВключена } from './flag';
import { поляСлежения, разобратьОтветСлежения, ЧАСТОТА_СЛЕЖЕНИЯ, type МестоЧтения, type ОтветСлежения } from './sledCore';
import { сжатьВOpus } from './opus';
import { закодироватьWav } from './wavEncode';

export type { МестоЧтения, ОтветСлежения } from './sledCore';

export const АДРЕС_СЛЕЖЕНИЯ = '/api/speech/v1/sled';
const ТАЙМАУТ_МС = 10_000;

export type ЗапросСлежения = { сура: number; якорь: МестоЧтения; доАята: number | null; окончательный: boolean; поиск?: boolean };

export async function отправитьКусок(отсчёты: Float32Array, запрос: ЗапросСлежения, опции: { сигнал?: AbortSignal } = {}): Promise<ОтветСлежения> {
  if (!проверкаГолосомВключена()) return { вид: 'ошибка', ошибка: 'недоступно' };
  const { сигнал } = опции;
  if (сигнал?.aborted) return { вид: 'ошибка', ошибка: 'отменено' };
  const форма = new FormData();
  const сжатый = await сжатьВOpus(отсчёты, ЧАСТОТА_СЛЕЖЕНИЯ);
  if (сигнал?.aborted) return { вид: 'ошибка', ошибка: 'отменено' };
  if (сжатый) форма.append('audio', сжатый, 'kusok.ogg');
  else форма.append('audio', new Blob([закодироватьWav(отсчёты, ЧАСТОТА_СЛЕЖЕНИЯ)], { type: 'audio/wav' }), 'kusok.wav');
  for (const [имя, значение] of поляСлежения(запрос.сура, запрос.якорь, запрос.доАята, запрос.окончательный, запрос.поиск)) форма.append(имя, значение);

  const управление = new AbortController();
  let вышлоВремя = false;
  const таймер = setTimeout(() => {
    вышлоВремя = true;
    управление.abort();
  }, ТАЙМАУТ_МС);
  const отменить = () => управление.abort();
  сигнал?.addEventListener('abort', отменить);
  try {
    const ответ = await fetch(АДРЕС_СЛЕЖЕНИЯ, {
      method: 'POST',
      body: форма,
      signal: управление.signal,
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
    });
    if (ответ.status === 503) return { вид: 'ошибка', ошибка: 'занят' };
    if (ответ.status === 400 || ответ.status === 413) return { вид: 'ошибка', ошибка: 'запись' };
    if (!ответ.ok) return { вид: 'ошибка', ошибка: 'недоступно' };
    try {
      return разобратьОтветСлежения(await ответ.json());
    } catch {
      return { вид: 'ошибка', ошибка: 'недоступно' };
    }
  } catch (е) {
    if (вышлоВремя) return { вид: 'ошибка', ошибка: 'таймаут' };
    if (сигнал?.aborted) return { вид: 'ошибка', ошибка: 'отменено' };
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return { вид: 'ошибка', ошибка: 'нет-сети' };
    return { вид: 'ошибка', ошибка: (е as { name?: string } | null)?.name === 'TypeError' ? 'нет-сети' : 'недоступно' };
  } finally {
    clearTimeout(таймер);
    сигнал?.removeEventListener('abort', отменить);
  }
}
