/**
 * Сжатие записи в Opus перед отправкой на речевой сервис — ИНТЕРФЕЙС (владелец 04.12.2026: «Можешь сжимать перед
 * отправкой. Это важно»). Реализации: opus.web.ts — браузер (WebCodecs AudioEncoder → Ogg, speech/oggOpus.ts);
 * opus.native.ts — Android/iOS: null (там пока WAV). Metro подставляет файл по расширению; TypeScript видит этот.
 *
 * Контракт:
 *   сжатьВOpus(отсчёты: Float32Array моно, частота, битрейт = 24000) → Promise<Blob | null> — audio/ogg (Opus) или null,
 *     если браузер не умеет (нет AudioEncoder, кодер не поддерживает Opus, ошибка, дольше 3 с) — тогда отправляем WAV.
 *   Битрейт: слежение (Whisper) — 24 кбит/с, проверка таджвида (фонемы quran-muaalem) — 32 кбит/с с запасом.
 *   Замер 04.12.2026 (speech/EVAL.md): слова Whisper и фонемы как у WAV, запрос в ~11 (24 к) / ~8 (32 к) раз меньше.
 *   Исключений не бросает. Сервер (speech/aiustaz_speech/audio.py) читает и WAV, и Ogg Opus.
 */
export declare function сжатьВOpus(отсчёты: Float32Array, частота: number, битрейт?: number): Promise<Blob | null>;
