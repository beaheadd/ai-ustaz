/**
 * Главная: тихая строка «Када: осталось N · +1» под карточкой намаза — ТОЛЬКО если человек начал учёт пропущенных
 * намазов (src/qada/store.ts, ключ aiustaz:qada.v1). Без учёта на главной ничего нет.
 *
 * Решение владельца 29.11.2026: «…мы ему считаем, сколько у него пропущенных намазов. Вот мусульмане пропущенные намазы
 * читают, и такая функция тоже должна быть … расположили где-то в удобное место». Главную не перегружаем: одна строка
 * высотой с «Нашли ошибку?» — слева «Када: осталось N» и тонкая полоса «Восполнено X %» (нажатие → #/qada), справа —
 * кнопка «+1 <намаз>»: отметить один восполненный намаз того, где осталось больше всего (tracker.ts следующийНамаз).
 * Личный учёт долга (CLAUDE.md, правило 9): без наград, серий, конфетти, звука и «хасанат»; цвет полосы — спокойный акцент.
 * Всё восполнено — строки нет (учёт остаётся на экране «Пропущенные намазы»).
 *
 * Контракт: <СтрокаКадаГлавной /> — без пропсов. testID: главная-када, главная-када-открыть, главная-када-осталось,
 *   главная-када-прогресс (role progressbar), главная-када-плюс.
 */
import { Pressable, View } from 'react-native';
import { useНавигация } from '../engine/navigation';
import { ЛОКАЛЬ_INTL, useПеревод, useСловарь } from '../i18n';
import { СЛОВАРЬ_ВХОДА_КАДА, названиеНамазаКада } from '../qada/entry';
import { useУчётКада } from '../qada/store';
import { доляВосполнено, осталосьВсего, отметить, процент, следующийНамаз } from '../qada/tracker';
import { useТема } from '../theme';
import { НАЖАТИЕ_СРАЗУ } from './press';
import { Текст } from './Text';

export function СтрокаКадаГлавной() {
  const { учёт, задать } = useУчётКада();
  const т = useСловарь(СЛОВАРЬ_ВХОДА_КАДА);
  const { язык } = useПеревод();
  const { перейти } = useНавигация();
  const { цвет, отступ, радиус } = useТема();
  if (!учёт) return null;
  const следующий = следующийНамаз(учёт);
  if (!следующий) return null;
  const осталось = new Intl.NumberFormat(ЛОКАЛЬ_INTL[язык]).format(осталосьВсего(учёт));
  const доля = доляВосполнено(учёт);
  const намаз = названиеНамазаКада(следующий, язык, т('витр'));
  return (
    <View
      testID="главная-када"
      style={{ flexDirection: 'row', alignItems: 'center', gap: отступ.s, minHeight: 56, paddingStart: отступ.m, paddingEnd: отступ.xs, borderRadius: радиус.l, borderWidth: 1, borderColor: цвет.граница, backgroundColor: цвет.поверхность }}
    >
      <Pressable
        {...НАЖАТИЕ_СРАЗУ}
        accessibilityRole="link"
        accessibilityLabel={`${т('название')}. ${т('карточка', { n: осталось })}. ${т('карточкаПодпись', { п: процент(доля) })}`}
        onPress={() => перейти('када')}
        testID="главная-када-открыть"
        style={({ pressed }) => ({ flex: 1, minWidth: 0, minHeight: 48, justifyContent: 'center', gap: 4, opacity: pressed ? 0.7 : 1 })}
      >
        <Текст вид="метка" testID="главная-када-осталось">
          {т('карточка', { n: осталось })}
        </Текст>
        <View aria-hidden style={{ flexDirection: 'row', alignItems: 'center', gap: отступ.s }}>
          <View
            testID="главная-када-прогресс"
            {...({ role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': процент(доля) } as object)}
            style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: цвет.поверхностьВторая, overflow: 'hidden' }}
          >
            <View style={{ width: `${Math.round(доля * 1000) / 10}%`, height: 4, borderRadius: 2, backgroundColor: цвет.акцент }} />
          </View>
          <Текст вид="мелкий" цвет={цвет.текстВторой} табличные>
            {т('карточкаПодпись', { п: процент(доля) })}
          </Текст>
        </View>
      </Pressable>
      <Pressable
        {...НАЖАТИЕ_СРАЗУ}
        accessibilityRole="button"
        accessibilityLabel={т('плюсДиктор', { намаз })}
        onPress={() => задать(отметить(учёт, следующий, 1))}
        testID="главная-када-плюс"
        style={({ pressed }) => ({
          minHeight: 44,
          minWidth: 44,
          paddingHorizontal: отступ.s,
          borderRadius: радиус.m,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: pressed ? цвет.акцентМягкий : цвет.поверхностьАкцент,
        })}
      >
        <Текст вид="метка" цвет={цвет.акцент} numberOfLines={1}>
          {т('плюс', { намаз })}
        </Текст>
      </Pressable>
    </View>
  );
}
