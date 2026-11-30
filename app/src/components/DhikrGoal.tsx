/**
 * Карточка «Машаллах! Цель на сегодня выполнена» и лёгкий салют — счётчик зикра дошёл до цели за сегодня.
 *
 * Владелец 30.11.2026 (скриншот чужого приложения): «когда выполнил дневной план по зикру — напиши вот такое слово и
 * салют сделай… пусть получит обратную связь, приятно». Свой вид: галочка в круге цвета акцента, «Машаллах! Цель на
 * сегодня выполнена», мелко «Нажмите, чтобы продолжить» — нажатие возвращает счётчик (счёт идёт сверх цели). Без слов о
 * награде и «принятии» (правило 5), без очков и серий (правило 9). Без звука.
 *
 * Салют — ≈ 1,5 с: мягкие золотые восьмиконечные звёздочки разлетаются от галочки (CSS-анимация react-native-web, свой
 * SVG, без библиотек); вибрацию делает экран счётчика. Только при первом достижении цели за сутки у этого зикра (флаг на
 * устройстве — localStorage «aiustaz:dhikr-goal.v1» = { день, ids }; сутки — как у счёта, dhikr/data.ts деньСейчас).
 * «Уменьшить движение» — без салюта, только галочка.
 *
 * Контракт:
 *   салютБыл(id, день) → boolean; отметитьСалют(id, день) — флаг «салют уже был сегодня»;
 *   <КарточкаЦели салют={boolean} приНажатии={…} высота /> — testID зикр-цель-выполнена, зикр-цель-текст,
 *     зикр-цель-подсказка, зикр-салют (пока идёт анимация).
 * Тексты — 8 языков: ar, tr, id, ur — i18n/locales/lang-*.json («components/DhikrGoal»); кроме ru — черновик для редактора.
 */
import { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { создатьСловарь, useСловарь } from '../i18n';
import { useТема, useУменьшитьДвижение } from '../theme';
import { Значок } from './Icon';
import { Path, Svg } from './primitives/svg';
import { Текст } from './Text';

const ВЕБ = Platform.OS === 'web';
const КЛЮЧ = 'aiustaz:dhikr-goal.v1';
export const ДЛИТЕЛЬНОСТЬ_САЛЮТА = 1500;

const СЛОВАРЬ = создатьСловарь({
  ru: { готово: 'Машаллах! Цель на сегодня выполнена', дальше: 'Нажмите, чтобы продолжить' },
  kk: { готово: 'Машаллаһ! Бүгінгі мақсат орындалды', дальше: 'Жалғастыру үшін басыңыз' },
  uz: { готово: 'Mashaalloh! Bugungi maqsad bajarildi', дальше: 'Davom etish uchun bosing' },
  en: { готово: "Masha'Allah! Today's goal is done", дальше: 'Tap to continue' },
}, 'components/DhikrGoal');

type Флаг = { день: string; ids: string[] };

function прочитать(): Флаг | null {
  try {
    const з = localStorage.getItem(КЛЮЧ);
    const д = з ? (JSON.parse(з) as Флаг) : null;
    return д && typeof д.день === 'string' && Array.isArray(д.ids) ? д : null;
  } catch {
    return null;
  }
}

export function салютБыл(id: string, день: string): boolean {
  const ф = прочитать();
  return !!ф && ф.день === день && ф.ids.includes(id);
}

export function отметитьСалют(id: string, день: string): void {
  const ф = прочитать();
  const ids = ф && ф.день === день ? ф.ids.filter((и) => и !== id) : [];
  try {
    localStorage.setItem(КЛЮЧ, JSON.stringify({ день, ids: [...ids, id].slice(-200) }));
  } catch {
    // приватный режим — салют может повториться, не страшно
  }
}

// ── Салют (веб): 12 звёздочек по кругу, два радиуса ──
const ИСКР = 12;
const ИСКРЫ = Array.from({ length: ИСКР }, (_, i) => {
  const угол = (i / ИСКР) * Math.PI * 2 - Math.PI / 2;
  const р = i % 2 ? 62 : 96;
  // Вниз — короче: искры не ложатся на надпись «Машаллах!» под галочкой.
  const вниз = Math.sin(угол) > 0 ? 0.5 : 1;
  return { dx: Math.round(Math.cos(угол) * р), dy: Math.round(Math.sin(угол) * р * вниз), размер: i % 2 ? 12 : 16, задержка: (i % 3) * 60 };
});

// animationKeyframes есть только в StyleSheet.create react-native-web (в типах RN его нет) — как Breath.web.tsx.
const стилиИскр: ViewStyle[] | null = ВЕБ
  ? (ИСКРЫ.map((и) =>
      StyleSheet.create({
        с: {
          animationDuration: `${ДЛИТЕЛЬНОСТЬ_САЛЮТА - 200}ms`,
          animationDelay: `${и.задержка}ms`,
          animationTimingFunction: 'cubic-bezier(0.15, 0.7, 0.3, 1)',
          animationFillMode: 'both',
          animationKeyframes: [
            {
              '0%': { opacity: 0, transform: 'translate(0px, 0px) scale(0.3) rotate(0deg)' },
              '15%': { opacity: 1 },
              '70%': { opacity: 0.9 },
              '100%': { opacity: 0, transform: `translate(${и.dx}px, ${и.dy}px) scale(1) rotate(45deg)` },
            },
          ],
        } as unknown as ViewStyle,
      }).с,
    ) as ViewStyle[])
  : null;

/** Восьмиконечная звёздочка (два квадрата) — без лиц и фигур (правило 9). */
function Звёздочка({ размер, цвет }: { размер: number; цвет: string }) {
  return (
    <Svg width={размер} height={размер} viewBox="0 0 24 24">
      <Path d="M12 1.5L14.6 7.3L20.5 6.2L18.3 12L20.5 17.8L14.6 16.7L12 22.5L9.4 16.7L3.5 17.8L5.7 12L3.5 6.2L9.4 7.3Z" fill={цвет} />
    </Svg>
  );
}

function Салют() {
  const { цвет } = useТема();
  const [идёт, установить] = useState(true);
  useEffect(() => {
    const id = setTimeout(() => установить(false), ДЛИТЕЛЬНОСТЬ_САЛЮТА + 100);
    return () => clearTimeout(id);
  }, []);
  if (!идёт || !стилиИскр) return null;
  return (
    <View testID="зикр-салют" aria-hidden style={{ position: 'absolute', left: '50%', top: '50%', width: 0, height: 0, pointerEvents: 'none' }}>
      {ИСКРЫ.map((и, i) => (
        <View key={i} style={[{ position: 'absolute', left: -и.размер / 2, top: -и.размер / 2, width: и.размер, height: и.размер }, стилиИскр[i]]}>
          <Звёздочка размер={и.размер} цвет={i % 3 === 1 ? цвет.золотоДекор : цвет.золотоЗначок} />
        </View>
      ))}
    </View>
  );
}

export function КарточкаЦели({ салют, приНажатии, стиль }: { салют: boolean; приНажатии: () => void; стиль: ViewStyle }) {
  const т = useСловарь(СЛОВАРЬ);
  const { цвет, отступ } = useТема();
  const меньшеДвижения = useУменьшитьДвижение();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${т('готово')}. ${т('дальше')}`}
      onPress={приНажатии}
      testID="зикр-цель-выполнена"
      style={() => ({
        ...стиль,
        alignItems: 'center',
        justifyContent: 'center',
        gap: отступ.s,
        ...(ВЕБ ? ({ userSelect: 'none', touchAction: 'manipulation', cursor: 'pointer', WebkitTapHighlightColor: 'transparent' } as object) : null),
      })}
    >
      <View style={{ width: 84, height: 84, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 76, height: 76, borderRadius: 38, alignItems: 'center', justifyContent: 'center', backgroundColor: цвет.акцент }}>
          <Значок имя="галочка" размер={44} цвет={цвет.акцентТекст} толщина={3} />
        </View>
        {салют && !меньшеДвижения ? <Салют /> : null}
      </View>
      <Текст accessibilityLiveRegion="polite" testID="зикр-цель-текст" стиль={{ textAlign: 'center', fontSize: 20, lineHeight: 27, fontWeight: '700', color: цвет.акцент }}>
        {т('готово')}
      </Текст>
      <Текст вид="мелкий" testID="зикр-цель-подсказка" стиль={{ textAlign: 'center' }}>
        {т('дальше')}
      </Текст>
    </Pressable>
  );
}
