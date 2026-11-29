/**
 * Каркас главной до загрузки JS — снимок (только веб).
 *
 * Владелец 29.11.2026 (скриншот: чёрный экран «AI Ustaz загружается…»): «долго грузится, нужно ускорить, может отдавать
 * по частям данные и догружать, подумай». Пока главный чанк качается и выполняется, страница уже показывает главную:
 *   1) первый визит — статичный каркас из index.html (public/index.html: шапка, арка дня, плитки, меню — цвета темы,
 *      подписи на языке устройства; без времени намаза — его ещё не считали);
 *   2) вернувшийся — СНИМОК своей главной: готовая разметка #root и её стили (react-native-web), сохранённые здесь же
 *      в прошлый раз. Встроенный скрипт index.html кладёт снимок в #root и обновляет в нём время намаза на сегодня, отсчёт
 *      «через …», вид плиток (следующий / идёт / прошёл / впереди) и дату — по таблице дней ниже, без бандла. Кадр
 *      совпадает с главной, поэтому при монтировании React (createRoot заменяет содержимое #root) «прыжка» нет.
 * Снимок не берём, если открыта панель языка; из него убираем полосу «Обновить», мини-плеер, чип «Ошибка» и скрытый
 * замер подписей; data-testid в нём — data-k-id, а верх — inert и aria-hidden (не нажимается, диктор и тесты его не видят). Не подходит (другая ширина окна, тема, язык или таблица дней кончилась) — встроенный скрипт показывает
 * статичный каркас (1).
 *
 * Хранение: localStorage «aiustaz:karkas.v1» = СнимокКаркаса (≈ 70–100 КБ: разметка, нужные правила CSS, 8 дней времени
 * намаза выбранного места). Только на устройстве, никуда не отправляется (CLAUDE.md, «Данные и приватность»); в
 * синхронизацию аккаунта не входит (account/merge.ts — список ключей). Нет места в хранилище — снимка нет, и только.
 *
 * Контракт:
 *   КЛЮЧ_КАРКАСА; type СнимокКаркаса, ДеньКаркаса, ВидПлиткиКаркаса;
 *   правилаДляКлассов(правила, классы) → string — чистая функция: CSS-правила, чьи классы все есть в разметке
 *     (@font-face, @keyframes и прочие @-правила — всегда);
 *   снятьКаркас(данные) → boolean — снять разметку #root и стили, записать снимок (false — не веб, нет #root, открыта
 *     панель языка, нет места);
 *   убратьСтильКаркаса() — снять <style id="aiustaz-karkas-css"> снимка (после первого кадра React — App.tsx).
 * Встроенный скрипт (public/index.html) читает ровно эти поля — меняя формат, поднимите версию ключа (v2) в обоих местах.
 */
import type { КлючВремени } from '../prayer/times';

export const КЛЮЧ_КАРКАСА = 'aiustaz:karkas.v1';
/** id <style> со стилями снимка, который вставляет встроенный скрипт index.html. */
export const ID_СТИЛЯ_КАРКАСА = 'aiustaz-karkas-css';

/** День места: с — начало суток места (мс UTC), дата — подпись в шапке, т — моменты, ч — «чч:мм» в поясе места. */
export type ДеньКаркаса = { с: number; дата: string; т: Record<КлючВремени, number>; ч: Record<КлючВремени, string> };
/** Вид плитки ряда: фон, рамка, толщина рамки, цвет текста (как ПлиткаРяда в components/prayer/PrayerCard.tsx). */
export type ВидПлиткиКаркаса = { фон: string; рамка: string; толщина: number; текст: string };
export type СнимокКаркаса = {
  в: 1;
  /** Ширина окна при снимке — другой ширине снимок не подходит (разметка с размерами под неё). */
  ширина: number;
  схема: 'light' | 'dark';
  язык: string;
  dir: 'ltr' | 'rtl';
  html: string;
  css: string;
  дни: ДеньКаркаса[];
  /** Названия намазов для строки «Фаджр через …» на языке снимка. */
  названия: Record<КлючВремени, string>;
  виды: Record<'следующий' | 'сейчас' | 'прошёл' | 'впереди', ВидПлиткиКаркаса>;
  сохранено: number;
};

/** Что убрать из снимка: полоса «Обновить», мини-плеер, чип «Ошибка», скрытый замер подписей карточки намаза. */
const ЛИШНЕЕ = ['обновление', 'мини-плеер', 'ошибка-чип', 'намаз-замер'].map((т) => `[data-testid="${т}"]`).join(',');

/** Правила CSS для снимка (чистая функция): обычные правила — только если все их классы есть в разметке. */
export function правилаДляКлассов(правила: readonly string[], классы: ReadonlySet<string>): string {
  const нужные: string[] = [];
  for (const п of правила) {
    if (п.startsWith('@')) {
      нужные.push(п);
      continue;
    }
    const селектор = п.slice(0, п.indexOf('{'));
    const свои = [...селектор.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((м) => м[1]);
    if (свои.length && свои.every((к) => классы.has(к))) нужные.push(п);
  }
  return нужные.join('\n');
}

function правилаСтраницы(): string[] {
  const итог: string[] = [];
  for (const лист of Array.from(document.styleSheets)) {
    const узел = лист.ownerNode as Element | null;
    // Свой снимок прошлого раза (если ещё не снят) и стиль фокуса — не берём; react-native-web и шрифты (expo-font) — да.
    if (!узел || узел.id === ID_СТИЛЯ_КАРКАСА || узел.id === 'aiustaz-focus' || узел.id === 'expo-reset') continue;
    let правила: CSSRuleList;
    try {
      правила = лист.cssRules;
    } catch {
      continue;
    }
    for (const п of Array.from(правила)) {
      // Шрифты — только интерфейсный Inter (Amiri и KFGQPC на главной не нужны).
      if (п.cssText.startsWith('@font-face') && !п.cssText.includes('AiUstazInter')) continue;
      итог.push(п.cssText);
    }
  }
  return итог;
}

export function снятьКаркас(данные: Omit<СнимокКаркаса, 'в' | 'ширина' | 'html' | 'css' | 'сохранено'>): boolean {
  if (typeof document === 'undefined' || typeof window === 'undefined') return false;
  try {
    const корень = document.getElementById('root');
    if (!корень || document.querySelector('[data-testid="главная-язык-панель"]')) return false;
    if (!корень.querySelector('[data-testid="главная-разделы"]')) return false;
    const копия = корень.cloneNode(true) as HTMLElement;
    for (const у of Array.from(копия.querySelectorAll(ЛИШНЕЕ))) у.remove();
    // data-testid → data-k-id: снимок — картинка, не приложение; тесты и диктор не должны находить в нём кнопки (встроенный
    // скрипт ищет время намаза по data-k-id, верх снимка — inert и aria-hidden).
    const html = копия.innerHTML.replace(/ data-testid="/g, ' data-k-id="');
    const классы = new Set<string>();
    for (const у of Array.from(копия.querySelectorAll('[class]'))) for (const к of Array.from(у.classList)) классы.add(к);
    const css = правилаДляКлассов(правилаСтраницы(), классы);
    const снимок: СнимокКаркаса = { в: 1, ширина: window.innerWidth, html, css, сохранено: Date.now(), ...данные };
    localStorage.setItem(КЛЮЧ_КАРКАСА, JSON.stringify(снимок));
    return true;
  } catch {
    // нет места в хранилище или оно закрыто — без снимка (будет статичный каркас)
    return false;
  }
}

export function убратьСтильКаркаса(): void {
  if (typeof document === 'undefined') return;
  document.getElementById(ID_СТИЛЯ_КАРКАСА)?.remove();
}
