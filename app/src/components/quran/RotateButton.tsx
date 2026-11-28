/**
 * Кнопка «Повернуть экран» и подсказка для iOS — режим «Страницами» (quran/screenRotate.ts).
 *
 * Владелец 28.11.2026 (Android, Samsung, установленное PWA): «Экран не поворачивается, Коран в виде страниц не
 * поворачивается. Добавь, чтобы поворачивалось». Кнопка — в шапке экрана суры рядом с ⤢ и в тонкой строке «во весь
 * экран» (screens/quran/MushafPages.tsx); показывается, только где есть Screen Orientation API и Fullscreen API
 * (Android Chrome, установленное PWA). На iOS/iPadOS API нет — кнопки нет, в листе вида суры одна строка, как
 * повернуть самому (ПодсказкаПоворотаIOS; не всплывает и не повторяется).
 *
 * Контракт:
 *   <КнопкаПоворота размер?={44} цвет мини? доступна?={true} testID? /> — ничего не рисует, если поворота нет; нажатие —
 *     переключитьПоворот(); повёрнут — aria-pressed=true и подпись «Повернуть экран обратно».
 *   <ПодсказкаПоворотаIOS /> — только на iOS/iPadOS (веб), иначе ничего (testID поворот-подсказка-ios).
 * kk, uz — черновик для редактора-носителя; ar, tr, id, ur — src/i18n/locales/lang-*.json (черновик).
 */
import { Platform, Pressable } from 'react-native';
import { создатьСловарь, useСловарь } from '../../i18n';
import { этоIOS } from '../../quran/pagesFullscreen';
import { переключитьПоворот, useПоворотЭкрана } from '../../quran/screenRotate';
import { Значок } from '../Icon';
import { Текст } from '../Text';

const СЛОВАРЬ = создатьСловарь({
  ru: { повернуть: 'Повернуть экран', обратно: 'Повернуть экран обратно', ios: 'Повернуть экран: снимите блокировку поворота в Пункте управления и поверните телефон.' },
  kk: { повернуть: 'Экранды бұру', обратно: 'Экранды кері бұру', ios: 'Экранды бұру: Басқару орталығында бұру құлпын өшіріп, телефонды бұрыңыз.' },
  uz: { повернуть: 'Ekranni burish', обратно: 'Ekranni qaytarish', ios: 'Ekranni burish: Boshqaruv markazida burish qulfini oʻchiring va telefonni buring.' },
  en: { повернуть: 'Rotate screen', обратно: 'Rotate screen back', ios: 'To rotate: turn off Portrait Orientation Lock in Control Center and turn your phone.' },
}, 'components/quran/RotateButton');

export function КнопкаПоворота({ размер = 44, цвет, мини = false, доступна = true, testID = 'сура-повернуть' }: { размер?: number; цвет: string; мини?: boolean; доступна?: boolean; testID?: string }) {
  const т = useСловарь(СЛОВАРЬ);
  const { можно, повёрнут } = useПоворотЭкрана();
  if (!можно) return null;
  return (
    <Pressable
      focusable={доступна}
      accessibilityRole="button"
      accessibilityLabel={т(повёрнут ? 'обратно' : 'повернуть')}
      accessibilityState={{ selected: повёрнут }}
      {...((Platform.OS === 'web' ? { 'aria-pressed': повёрнут } : {}) as object)}
      onPress={переключитьПоворот}
      testID={testID}
      hitSlop={4}
      style={({ pressed }) => ({ width: размер, height: размер, borderRadius: размер / 2, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.5 : мини ? 0.85 : 1 })}
    >
      <Значок имя="повернуть" размер={мини ? 18 : 24} цвет={цвет} толщина={2} />
    </Pressable>
  );
}

export function ПодсказкаПоворотаIOS() {
  const т = useСловарь(СЛОВАРЬ);
  if (Platform.OS !== 'web' || !этоIOS()) return null;
  return (
    <Текст вид="мелкий" testID="поворот-подсказка-ios">
      {т('ios')}
    </Текст>
  );
}
