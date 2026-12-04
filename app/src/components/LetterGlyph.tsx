/**
 * Знак буквы (буква, форма, слог с огласовкой — не Коран) в своей рамке, по центру по ВИДИМЫМ границам.
 *
 * Владелец 04.12.2026 (экран буквы «йа»): «на нижний контур упирается вот эта буква… Сделай, чтобы всегда стояла по
 * центру»; «касра налагает на нижний текст». У Amiri Quran глубокие выносы: ي, кясра под буквой уходят далеко вниз, ن и
 * ت — нет, поэтому единый сдвиг (раньше −0,1 кегля) одни буквы ставил по центру, а другие — на нижний край.
 *
 * Контракт: <ЗнакБуквы текст кегль цвет? testID? />. На вебе (сайт и приложения iPhone/Android — та же страница) знак
 * измеряется на canvas (measureText: actualBoundingBox — чернила, fontBoundingBox — строка шрифта) уже загруженным
 * шрифтом; сдвиг ставит середину чернил в середину рамки. Высота рамки всегда 1,6 кегля: самые высокие знаки (جُ, حَّ, مُ)
 * — 1,66 кегля чернил, свес ≈ 0,03 кегля с каждой стороны; от измерения меняется только сдвиг, не раскладка — плитки не
 * прыгают, когда шрифт догрузился. Без измерения (натив, старый браузер, шрифт ещё грузится) — прежнее правило (сдвиг
 * −0,1 кегля).
 * Знак не ловит нажатия (pointerEvents: 'none'): текстовый фрагмент Amiri Quran выше строки (большие ascent/descent
 * шрифта), и после сдвига вверх знак нижней плитки (م) перекрывал низ верхней (ر) — нажатие засчитывалось соседней
 * плитке (e2e-alifba, тренажёр «Найди букву»). Нажатие получает сама плитка (Pressable) под знаком.
 */
import { Platform } from 'react-native';

import { АрабскийТекст } from './ArabicText';
import { useШрифтКорана } from './quran/QuranFont';

type Метрики = { чернилаВверх: number; чернилаВниз: number; шрифтВверх: number; шрифтВниз: number };

const кэш = new Map<string, Метрики | null>();
let холст: CanvasRenderingContext2D | null | undefined;

function измерить(текст: string, кегль: number, семейство: string): Метрики | null {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return null;
  const шрифт = `${кегль}px "${семейство}"`;
  const ключ = `${шрифт}|${текст}`;
  const есть = кэш.get(ключ);
  if (есть !== undefined) return есть;
  try {
    // Пока шрифт не загружен, canvas мерит запасным — не запоминаем.
    if (document.fonts && !document.fonts.check(шрифт, текст)) return null;
    if (холст === undefined) холст = document.createElement('canvas').getContext('2d');
    if (!холст) return null;
    холст.font = шрифт;
    холст.direction = 'rtl';
    const м = холст.measureText(текст);
    const р: Метрики | null =
      м.fontBoundingBoxAscent > 0 && Number.isFinite(м.actualBoundingBoxAscent)
        ? { чернилаВверх: м.actualBoundingBoxAscent, чернилаВниз: м.actualBoundingBoxDescent, шрифтВверх: м.fontBoundingBoxAscent, шрифтВниз: м.fontBoundingBoxDescent }
        : null;
    кэш.set(ключ, р);
    return р;
  } catch {
    return null;
  }
}

/** Высота рамки и сдвиг по вертикали, чтобы середина чернил была в середине рамки (чистая функция — для тестов). */
export function раскладкаЗнака(м: Метрики, кегль: number): { высота: number; сдвиг: number } {
  const высота = Math.round(кегль * 1.6);
  // Одна строка: базовая линия — половина интерлиньяжа + верх шрифта (CSS line-height).
  const базовая = (высота - (м.шрифтВверх + м.шрифтВниз)) / 2 + м.шрифтВверх;
  const серединаЧернил = базовая + (м.чернилаВниз - м.чернилаВверх) / 2;
  return { высота, сдвиг: Math.round(высота / 2 - серединаЧернил) };
}

export function ЗнакБуквы({ текст, кегль, цвет, testID }: { текст: string; кегль: number; цвет?: string; testID?: string }) {
  const шрифт = useШрифтКорана(false);
  const м = шрифт.готов ? измерить(текст, кегль, шрифт.семейство) : null;
  const р = м ? раскладкаЗнака(м, кегль) : { высота: Math.round(кегль * 1.6), сдвиг: -Math.round(кегль * 0.1) };
  return (
    <АрабскийТекст
      размер="малый"
      цвет={цвет}
      выбираемый={false}
      testID={testID}
      стиль={{ fontSize: кегль, lineHeight: р.высота, height: р.высота, textAlign: 'center', transform: [{ translateY: р.сдвиг }], pointerEvents: 'none' }}
    >
      {текст}
    </АрабскийТекст>
  );
}
