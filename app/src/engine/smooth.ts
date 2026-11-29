/**
 * Плавность: «нажал — экран сразу отозвался», тяжёлое — после первого кадра и частями.
 *
 * Владелец 30.11.2026 (Android, приложение из Google Play): «Почему зависает сайт у нас? Нажимаешь на Зикры, он
 * зависает, только заходит потом. Сайт не должен зависать вообще». Причина: нажатие плитки синхронно рисовало весь
 * новый экран (59 карточек зикров, 114 сур с арабскими именами) одной длинной задачей — до её конца браузер не
 * показывал ни нажатия, ни нового экрана. Теперь экран меняется сразу (шапка и заглушка, components/Screen.tsx),
 * содержимое монтируется после первого кадра переходом React (startTransition — прерываемо, не мешает касаниям),
 * длинные списки — частями (useПостепенно), данные разделов главной — заранее, в простое (engine/prefetch.ts).
 *
 * Контракт:
 *   послеОтрисовки(ф) → отмена — вызвать ф после того, как браузер показал текущий кадр (requestAnimationFrame →
 *     setTimeout 0; страховка ЗАПАС_МС, если кадров нет — фоновая вкладка). Нативно — следующий тик.
 *   useПослеОтрисовки(сразу) → boolean — false в первом рендере (если сразу=false), true после первого кадра
 *     (startTransition); сразу=true — всегда true (первый экран при загрузке страницы ждать нечего).
 *   useПостепенно(всего, { сначала, шаг, ключ, минимум }) → сколько элементов списка рисовать сейчас: сначала —
 *     сколько видно на телефоне сразу; дальше после каждого кадра +шаг (startTransition), пока не дойдёт до всего;
 *     смена ключа (фильтр, тема) — снова с «сначала»; минимум — нарисовать не меньше (возврат к суре 100 —
 *     строка должна быть в DOM сразу). В итоге в DOM весь список (поиск по странице, диктор, тесты).
 *   вПростое(ф, запасМс?) → отмена — requestIdleCallback (запасной путь — setTimeout).
 */
import { startTransition, useEffect, useState } from 'react';
import { Platform } from 'react-native';

/** Если кадров нет (вкладка в фоне, rAF не вызывается) — не ждать дольше этого (мс). */
const ЗАПАС_МС = 120;

export function послеОтрисовки(ф: () => void): () => void {
  let отменено = false;
  let сделано = false;
  const один = () => {
    if (отменено || сделано) return;
    сделано = true;
    ф();
  };
  if (Platform.OS !== 'web' || typeof requestAnimationFrame !== 'function') {
    const т = setTimeout(один, 0);
    return () => {
      отменено = true;
      clearTimeout(т);
    };
  }
  let т2: ReturnType<typeof setTimeout> | null = null;
  const кадр = requestAnimationFrame(() => {
    // rAF — перед отрисовкой кадра; setTimeout 0 из него — уже после неё.
    т2 = setTimeout(один, 0);
  });
  const запас = setTimeout(один, ЗАПАС_МС);
  return () => {
    отменено = true;
    cancelAnimationFrame(кадр);
    clearTimeout(запас);
    if (т2) clearTimeout(т2);
  };
}

export function useПослеОтрисовки(сразу = false): boolean {
  const [готово, установить] = useState(сразу);
  useEffect(() => {
    if (готово) return;
    return послеОтрисовки(() => startTransition(() => установить(true)));
  }, [готово]);
  return готово;
}

export function useПостепенно(
  всего: number,
  { сначала = 12, шаг = 24, ключ = '', минимум = 0 }: { сначала?: number; шаг?: number; ключ?: string | number; минимум?: number } = {},
): number {
  const [с, установить] = useState({ ключ, показано: Math.max(сначала, минимум) });
  // Новый ключ (другой фильтр) — с начала, в том же рендере (без кадра со старым числом).
  const показано = с.ключ === ключ ? с.показано : Math.max(сначала, минимум);
  if (с.ключ !== ключ) установить({ ключ, показано });
  useEffect(() => {
    if (показано >= всего) return;
    return послеОтрисовки(() => startTransition(() => установить((п) => (п.ключ === ключ ? { ключ, показано: п.показано + шаг } : п))));
  }, [показано, всего, ключ, шаг]);
  return Math.min(всего, Math.max(показано, минимум));
}

type ОкноСПростоем = { requestIdleCallback?: (ф: () => void, о?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };

export function вПростое(ф: () => void, запасМс = 3000): () => void {
  const о = (typeof window !== 'undefined' ? window : {}) as ОкноСПростоем;
  if (typeof о.requestIdleCallback === 'function') {
    const id = о.requestIdleCallback(ф, { timeout: запасМс });
    return () => о.cancelIdleCallback?.(id);
  }
  const т = setTimeout(ф, 200);
  return () => clearTimeout(т);
}
