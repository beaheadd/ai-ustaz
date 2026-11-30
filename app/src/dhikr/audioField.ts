/**
 * Поле «аудио» зикра или дуа умры — форма и строгая проверка (без импортов кода: проверяется в node, scripts/test-audio.mjs).
 *
 * Владелец 30.11.2026: «На все зикры нужно добавить произношение. То есть аудио нужно добавить с чтецом, чтобы могли
 * прослушать и за ним говорить». Какое аудио к какому тексту — решает сборка (tools/dhikr/dhikr_audio.py):
 *   { вид: 'хисн', хисн: n, файл: 'hisn/<n>.mp3', sha256?, байт? } — запись чтеца «Хисн аль-муслим» (hisnmuslim.com),
 *     ТОЛЬКО когда показанный текст = вся запись с огласовками; файл — на своём сервере (/aiustaz-audio/hisn/<n>.mp3);
 *   { вид: 'коран', части: [{ сура, аят, слова?: [от, до], слов?, издания? }] } — чтение кари плеера; часть аята —
 *     только у изданий из «издания» (у них есть пословная разметка этого аята).
 * Синтеза нет (правила 3 и 7). Кривое поле — зикр без аудио (остальное показываем).
 * Список готовых файлов «Хисн» на сервере (/aiustaz-audio/hisn/index.json: { version: 1, files: [{ id, bytes, sha256 }] })
 * — разобратьИндексХисн(сырые) → Map<номер, { sha256, байт }> (кривые записи отбрасываются).
 */

export type ЧастьКорана = { сура: number; аят: number; слова?: readonly [number, number]; слов?: number; издания?: readonly string[] };

export type АудиоЗикра =
  | { вид: 'хисн'; хисн: number; файл: string; sha256?: string; байт?: number }
  | { вид: 'коран'; части: readonly ЧастьКорана[] };

const целое = (з: unknown, мин: number, макс: number): з is number => typeof з === 'number' && Number.isInteger(з) && з >= мин && з <= макс;

/** Проверенное поле или null (нет поля или оно кривое). */
export function проверитьАудиоЗикра(з: unknown): АудиоЗикра | null {
  if (!з || typeof з !== 'object' || Array.isArray(з)) return null;
  const а = з as Record<string, unknown>;
  if (а.вид === 'хисн') {
    if (!целое(а.хисн, 1, 9999) || а.файл !== `hisn/${а.хисн}.mp3`) return null;
    if (а.sha256 !== undefined && !(typeof а.sha256 === 'string' && /^[0-9a-f]{64}$/.test(а.sha256))) return null;
    if (а.байт !== undefined && !целое(а.байт, 1000, 20_000_000)) return null;
    return { вид: 'хисн', хисн: а.хисн, файл: а.файл, ...(а.sha256 ? { sha256: а.sha256 as string } : null), ...(а.байт ? { байт: а.байт as number } : null) };
  }
  if (а.вид !== 'коран' || !Array.isArray(а.части) || а.части.length === 0 || а.части.length > 300) return null;
  const части: ЧастьКорана[] = [];
  for (const ч of а.части as unknown[]) {
    if (!ч || typeof ч !== 'object') return null;
    const { сура, аят, слова, слов, издания } = ч as Record<string, unknown>;
    if (!целое(сура, 1, 114) || !целое(аят, 1, 286)) return null;
    if (слова === undefined) {
      части.push({ сура, аят });
      continue;
    }
    if (!Array.isArray(слова) || слова.length !== 2 || !целое(слов, 1, 200) || !целое(слова[0], 1, слов) || !целое(слова[1], слова[0] as number, слов)) return null;
    if (!Array.isArray(издания) || издания.length === 0 || !издания.every((и) => typeof и === 'string' && /^[a-z]{2}\.[a-z0-9-]+$/.test(и))) return null;
    части.push({ сура, аят, слова: [слова[0] as number, слова[1] as number], слов, издания: [...(издания as string[])] });
  }
  if (части.some((ч) => ч.слова) && части.length !== 1) return null;
  return { вид: 'коран', части };
}
export type ЗаписьИндекса = { sha256: string; байт: number };

/** Список сервера → номер → { sha256, байт }; кривые записи отбрасываются. */
export function разобратьИндексХисн(сырые: unknown): Map<number, ЗаписьИндекса> {
  const итог = new Map<number, ЗаписьИндекса>();
  const файлы = сырые && typeof сырые === 'object' ? (сырые as { files?: unknown }).files : null;
  if (!Array.isArray(файлы)) return итог;
  for (const ф of файлы) {
    if (!ф || typeof ф !== 'object') continue;
    const { id, sha256, bytes } = ф as { id?: unknown; sha256?: unknown; bytes?: unknown };
    if (typeof id !== 'number' || !Number.isInteger(id) || id < 1 || id > 9999) continue;
    if (typeof sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(sha256) || typeof bytes !== 'number' || bytes < 1000) continue;
    итог.set(id, { sha256, байт: bytes });
  }
  return итог;
}

