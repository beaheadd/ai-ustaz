/**
 * Знак салавата «ﷺ» (U+FDFA) внутри строк интерфейса. В Inter и системных шрифтах телефонов его либо нет, либо он
 * нечитаемо мелкий (на снимке раздела «Умра и хадж» 02.12.2026 — квадратик). Глиф есть в Amiri Quran — он уже в
 * приложении (theme/fonts, ШРИФТ_АРАБСКИЙ), поэтому знак рисуем вложенным Text этим шрифтом (на вебе — <span>), чуть
 * крупнее строки. Остальной текст не меняется.
 *
 * Контракт: сЗнакомСалавата(строка) → строка без «ﷺ» как есть, иначе массив: части строки и <Text testID="знак-салавата">.
 * Только для ленивого чанка «Умра и хадж» (screens/UmraScreen.tsx, components/UmraSchemes.tsx) — главный чанк не растёт.
 */
import type { ReactNode } from 'react';
import { Platform, Text } from 'react-native';
import { ШРИФТ_АРАБСКИЙ } from '../theme/fonts';

export const ЗНАК_САЛАВАТА = 'ﷺ';
/** На вебе — на 15 % крупнее строки (em); в приложении — размер строки (вложенный Text наследует). */
const СТИЛЬ = { fontFamily: ШРИФТ_АРАБСКИЙ, fontWeight: '400' as const, ...(Platform.OS === 'web' ? { fontSize: '1.15em' as unknown as number } : null) };

export function сЗнакомСалавата(текст: string): ReactNode {
  if (!текст.includes(ЗНАК_САЛАВАТА)) return текст;
  return текст.split(ЗНАК_САЛАВАТА).flatMap((часть, i) =>
    i === 0
      ? [часть]
      : [
          <Text key={i} testID="знак-салавата" style={СТИЛЬ}>
            {ЗНАК_САЛАВАТА}
          </Text>,
          часть,
        ],
  );
}
