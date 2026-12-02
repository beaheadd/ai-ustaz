/**
 * ИллюстрацияДуа — картинка плитки раздела «Дуа» (владелец 02.12.2026: «картинки нужно поставить, картинка и название»).
 *
 * Та же отрисовка, что у плиток главной (components/SectionArt.tsx: общая арка-михраб и фигуры по ролям палитры), данные —
 * design/duaIllustrations.ts. Только в ленивом чанке экрана «Дуа» (screens/chunks/scr-dhikr.ts).
 * Контракт: <ИллюстрацияДуа имя размер testID? /> — inline SVG, viewBox 64×64, декоративная (aria-hidden): подпись даёт плитка.
 */
import { View } from 'react-native';
import { ФигурыИллюстрации } from '../../components/SectionArt';
import { Path, Svg } from '../../components/primitives/svg';
import { ИЛЛЮСТРАЦИИ_ДУА, type ИмяИллюстрацииДуа } from '../../design/duaIllustrations';
import { АРКА_ИЛЛЮСТРАЦИИ } from '../../design/illustrations';
import { ПАЛИТРА_ИЛЛЮСТРАЦИЙ, useТема } from '../../theme';

export function ИллюстрацияДуа({ имя, размер, testID }: { имя: ИмяИллюстрацииДуа; размер: number; testID?: string }) {
  const { тёмная } = useТема();
  const п = тёмная ? ПАЛИТРА_ИЛЛЮСТРАЦИЙ.тёмная : ПАЛИТРА_ИЛЛЮСТРАЦИЙ.светлая;
  return (
    <View testID={testID} {...({ 'aria-hidden': true } as object)} importantForAccessibility="no-hide-descendants" style={{ width: размер, height: размер }}>
      <Svg width={размер} height={размер} viewBox="0 0 64 64">
        <Path d={АРКА_ИЛЛЮСТРАЦИИ.фон} fill={п.арка} />
        <Path d={АРКА_ИЛЛЮСТРАЦИИ.линия} fill="none" stroke={п.основа} strokeWidth={1} opacity={0.18} />
        <ФигурыИллюстрации фигуры={ИЛЛЮСТРАЦИИ_ДУА[имя]} п={п} />
      </Svg>
    </View>
  );
}
