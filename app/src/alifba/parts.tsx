/**
 * «Әліппе»: общие части шага буквы (screens/AlifbaScreen.tsx) и тренажёра (screens/AlifbaTrainerScreen.tsx) —
 * учебное слово с подсвеченной буквой и схема махраджа «откуда звук».
 *
 * Решения: владелец 01.12.2026 — план docs/исследование/17-семья-и-тренажёр-план.md, этап 1, и дополнение по разбору
 * «Второго учителя»: 1) в карточке буквы и в задании «Скажи вслух» — схема махраджа (голова в профиль с подсвеченной
 * зоной звука): переиспользуем готовые схемы «Как произносить буквы» (app/public/makharij/*.svg, индекс
 * makharij-index — src/makharij/data.ts, <СхемаМахраджа> из screens/makharij/common.tsx), своих не рисуем; 2) в учебных
 * словах изучаемая буква — своим цветом внутри связного слова (alifba/words.ts: куски-span, соединение букв не рвётся —
 * проверяет e2e-alifba: ширина слова с подсветкой = ширине без неё; на WebKit — ZWJ на стыках).
 *
 * Контракт:
 *   СЛОВА_БУКВ — учебные слова букв (content/alifba/words.json через alifba/words.ts проверитьСлова);
 *   ТРАНСКРИПЦИИ_СЛОВ — как читается слово (учебная кириллица из уроков; на язык экрана — транскрипцияЯзыка);
 *   <СловоСБуквой слово знак подсветить кегль testID? /> — учебное слово шрифтом Amiri; подсветить — буква знак золотым
 *     цветом (золотоТекст: ≥ 4,5:1 на поверхности, заметно отличается от чёрного арабского и зелёного акцента; testID
 *     куска — <testID>-буква); без подсветки — то же слово одной строкой;
 *   <СхемаЗвука id testID? /> — схема махраджа буквы id (alifba/scheme.tsx из чанка scr-learn, лениво); индекс махраджей —
 *     статический файл своего сайта (не /api); нет индекса, связи или буквы — ничего не рисует (схема — подспорье).
 * Тексты махраджей — ru и kk (как в content/makharij.json), остальные языки — русский (как на экранах махраджей).
 */
import { createElement, useEffect, useState, type ReactElement } from 'react';
import { Platform, Text } from 'react-native';
import { useШрифтКорана } from '../components/quran/QuranFont';
import { useТема } from '../theme';
import словаСырые from '@content/alifba/words.json';
import { нужныСвязки, проверитьСлова, проверитьТранскрипции, раскраситьСлово } from './words';

/** Учебные слова букв (content/alifba/words.json, черновик): id буквы → слова. */
export const СЛОВА_БУКВ = проверитьСлова(словаСырые);
export const ТРАНСКРИПЦИИ_СЛОВ = проверитьТранскрипции(словаСырые);

/** WebKit (iPhone, iPad, Safari) — ZWJ на стыках кусков (alifba/words.ts); Chromium и Firefox — без них. */
const СВЯЗКИ = Platform.OS === 'web' ? typeof navigator !== 'undefined' && нужныСвязки(navigator.userAgent || '') : Platform.OS === 'ios';
const ВЕБ_АТРИБУТЫ = (Platform.OS === 'web' ? { lang: 'ar', dir: 'rtl' } : {}) as object;

export function СловоСБуквой({ слово, знак, подсветить, кегль, testID }: { слово: string; знак: string; подсветить: boolean; кегль: number; testID?: string }) {
  const { цвет } = useТема();
  const шрифт = useШрифтКорана(false);
  const куски = подсветить ? раскраситьСлово(слово, знак, СВЯЗКИ) : [{ текст: слово, своя: false }];
  return (
    <Text
      {...ВЕБ_АТРИБУТЫ}
      accessibilityLanguage="ar"
      selectable={false}
      testID={testID}
      style={{
        fontFamily: шрифт.семейство,
        fontSize: кегль,
        lineHeight: Math.round(кегль * 1.7),
        color: цвет.арабский,
        writingDirection: 'rtl',
        textAlign: 'center',
        opacity: шрифт.готов ? 1 : 0,
      }}
    >
      {куски.map((к, i) =>
        к.своя ? (
          <Text key={i} testID={testID ? testID + '-буква' : undefined} style={{ color: цвет.золотоТекст }}>
            {к.текст}
          </Text>
        ) : (
          к.текст
        ),
      )}
    </Text>
  );
}

/**
 * Схема махраджа буквы — компонент из чанка «Как произносить буквы» (screens/chunks/scr-learn.ts → alifba/scheme.tsx):
 * модули махраджей остаются в своём чанке, а главный чанк не получает адреса нового общего чанка. Пока чанк грузится
 * или его нет (нет связи) — ничего не рисуем.
 */
type ВидСхемы = (с: { id: string; testID?: string }) => ReactElement | null;
let схемаГотова: ВидСхемы | null = null;
export function СхемаЗвука(с: { id: string; testID?: string }) {
  const [, перерисовать] = useState(0);
  useEffect(() => {
    if (схемаГотова) return;
    let жив = true;
    import('../screens/chunks/scr-learn').then(
      (м) => {
        схемаГотова = м.СхемаЗвука;
        if (жив) перерисовать((н) => н + 1);
      },
      () => undefined,
    );
    return () => {
      жив = false;
    };
  }, []);
  return схемаГотова ? createElement(схемаГотова, с) : null;
}
