/**
 * Выбор звука уведомления о намазе — «Полный азан», «Часть азана», «Обычное уведомление», «Без звука».
 *
 * Владелец 02.12.2026: «И поставь вариант уведомления: полный азан, часть азана и простое уведомление». Значения поля
 * настроек «звук» прежние (notify/schedule.ts; на сервер — sound): 'азан' (adhan) = «Полный азан», 'такбир' (takbir) =
 * «Часть азана» — начало той же записи, «Аллаху акбар» четыре раза, 'обычный' (phone) = «Обычное уведомление»,
 * 'тихо' (silent) = «Без звука». Старые подписки и настройки работают без миграции.
 * Где азан звучит на самом деле — только где есть запись живого муэдзина: Android-приложение со звуками (?snd=1,
 * notify/push.ts своиЗвуки) и iPhone-приложение с записями в сборке (notify/IosRows.tsx). В браузере, PWA и сборках без
 * записей свой звук недоступен — под выбором честная строка «На этом устройстве звучит стандартный сигнал» (свойЗвук=false).
 * Синтеза азана нет и не будет (CLAUDE.md, правило 3).
 *
 * Контракт: <ВыборЗвука варианты выбран приВыборе свойЗвук testID? заголовок? /> — radiogroup из строк role=radio
 *   (aria-checked), каждая ≥ 48 px; стрелки ↑↓ (веб) — соседний вариант. Используют экран «Уведомления о намазе»
 *   (4 варианта) и лист-приглашение на главной (3 — без «Без звука»).
 * testID: <testID> (группа), звук-<азан|такбир|обычный|тихо>, звук-стандартный.
 * kk, uz, en (и ar, tr, id, ur — i18n/locales) — черновик для редактора-носителя.
 */
import { Platform, Pressable, View } from 'react-native';
import { Текст } from '../components/Text';
import { создатьСловарь, useСловарь } from '../i18n';
import { useТема } from '../theme';
import type { ЗвукУведомления } from './schedule';

const СЛОВАРЬ = создатьСловарь({
  ru: {
    группа: 'Звук уведомления',
    азан: 'Полный азан',
    такбир: 'Часть азана',
    'такбир.подпись': 'Начало азана: «Аллаху акбар» четыре раза',
    обычный: 'Обычное уведомление',
    тихо: 'Без звука',
    стандартный: 'На этом устройстве звучит стандартный сигнал.',
  },
  kk: {
    группа: 'Хабарландыру дыбысы',
    азан: 'Толық азан',
    такбир: 'Азанның бір бөлігі',
    'такбир.подпись': 'Азанның басы: «Аллаһу акбар» төрт рет',
    обычный: 'Қалыпты хабарландыру',
    тихо: 'Дыбыссыз',
    стандартный: 'Бұл құрылғыда қалыпты сигнал естіледі.',
  },
  uz: {
    группа: 'Bildirishnoma ovozi',
    азан: 'Toʻliq azon',
    такбир: 'Azonning bir qismi',
    'такбир.подпись': 'Azon boshi: «Allohu akbar» toʻrt marta',
    обычный: 'Oddiy bildirishnoma',
    тихо: 'Ovozsiz',
    стандартный: 'Bu qurilmada oddiy signal chalinadi.',
  },
  en: {
    группа: 'Notification sound',
    азан: 'Full adhan',
    такбир: 'Part of the adhan',
    'такбир.подпись': 'The beginning: “Allahu akbar” four times',
    обычный: 'Standard notification',
    тихо: 'No sound',
    стандартный: 'This device plays the standard sound.',
  },
}, 'notify/SoundPicker');

const ВЕБ = Platform.OS === 'web';

export function ВыборЗвука({
  варианты,
  выбран,
  приВыборе,
  свойЗвук,
  testID = 'уведомления-звук',
  заголовок = false,
}: {
  варианты: readonly ЗвукУведомления[];
  выбран: ЗвукУведомления;
  приВыборе: (звук: ЗвукУведомления) => void;
  свойЗвук: boolean;
  testID?: string;
  заголовок?: boolean;
}) {
  const т = useСловарь(СЛОВАРЬ);
  const { цвет, отступ, радиус } = useТема();
  const текущий = варианты.includes(выбран) ? выбран : 'обычный';
  const стандартный = !свойЗвук && (текущий === 'азан' || текущий === 'такбир');
  const клавиша = (е: { key?: string; preventDefault?: () => void }, i: number) => {
    const шаг = е.key === 'ArrowDown' || е.key === 'ArrowRight' ? 1 : е.key === 'ArrowUp' || е.key === 'ArrowLeft' ? -1 : 0;
    if (!шаг) return;
    е.preventDefault?.();
    const к = варианты[(i + шаг + варианты.length) % варианты.length];
    приВыборе(к);
    if (ВЕБ && typeof document !== 'undefined') setTimeout(() => (document.querySelector(`[data-testid="звук-${к}"]`) as HTMLElement | null)?.focus(), 0);
  };
  return (
    <View style={{ gap: отступ.xs }}>
      {заголовок ? (
        <Текст вид="подзаголовок" accessibilityRole="header" уровень={2}>
          {т('группа')}
        </Текст>
      ) : null}
      <View accessibilityRole="radiogroup" accessibilityLabel={т('группа')} testID={testID} style={{ borderRadius: радиус.m, borderWidth: 1, borderColor: цвет.граница, overflow: 'hidden' }}>
        {варианты.map((з, i) => {
          const да = з === текущий;
          return (
            <Pressable
              key={з}
              accessibilityRole="radio"
              aria-checked={да}
              accessibilityState={{ checked: да }}
              onPress={() => приВыборе(з)}
              testID={'звук-' + з}
              {...((ВЕБ ? { onKeyDown: (е: KeyboardEvent) => клавиша(е, i), tabIndex: да ? 0 : -1 } : {}) as object)}
              style={({ pressed }) => ({
                minHeight: 48,
                flexDirection: 'row',
                alignItems: 'center',
                gap: отступ.s,
                paddingHorizontal: отступ.m,
                paddingVertical: отступ.s,
                borderTopWidth: i ? 1 : 0,
                borderTopColor: цвет.граница,
                backgroundColor: pressed ? цвет.акцентМягкий : да ? цвет.поверхностьАкцент : цвет.поверхность,
              })}
            >
              <View style={{ width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: да ? цвет.акцент : цвет.границаЭлемента, alignItems: 'center', justifyContent: 'center' }}>
                {да ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: цвет.акцент }} /> : null}
              </View>
              <View style={{ flex: 1 }}>
                <Текст вид={да ? 'кнопка' : 'обычный'}>{т(з)}</Текст>
                {з === 'такбир' ? (
                  <Текст вид="мелкий" цвет={цвет.текстВторой}>
                    {т('такбир.подпись')}
                  </Текст>
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </View>
      {стандартный ? (
        <Текст вид="мелкий" цвет={цвет.текстВторой} aria-live="polite" testID="звук-стандартный">
          {т('стандартный')}
        </Текст>
      ) : null}
    </View>
  );
}
