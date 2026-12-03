/**
 * Лист «Закладки» на вкладке «Коран»: все сохранённые закладки, нажатие — переход на аят, удаление с «Вернуть».
 *
 * Владелец 03.12.2026 (снимок вкладки «Коран» с одной карточкой «Закладка»): «Почему сохраняется только одна закладка?
 * Когда закладку нажимают, должны выходить все закладки, которые сохраненные. На каждую нажимаешь и переходишь на этот
 * аят. Сделай так.» Лист — как листы зикров (screens/dhikr/sheets.tsx Лист): снизу поверх экрана, затемнение и Escape —
 * закрыть, фокус при открытии — на «Закрыть». Свой (не импорт из зикров): иначе модуль зикров ушёл бы в общий чанк.
 *
 * Контракт: <ЛистЗакладок суры={ЗаписьСуры[]} закрыть открыть={(сура, аят) => …} />
 *   Строка (новые первыми): «Сура ат-Тауба (9), аят 2» (названиеСуры), начало аята, «Добавлена 3 дек. 2026».
 *   Начало аята — ТОЛЬКО дословно из нашей базы (правило 1): файл суры с проверкой sha256 (quran/data.ts загрузитьСуру),
 *     первые слова — quran/text.ts началоАята (префикс строки Tanzil по границе группы «слово + знаки»), «…» — отдельным
 *     элементом вне текста Корана (aria-hidden). Грузим суры только первых ЗАКЛАДОК_С_ТЕКСТОМ закладок, по одной;
 *     не загрузилась (нет связи) — строка без текста, ошибок не показываем.
 *   ⌫ «Удалить закладку: …» — удаляет сразу, внизу листа строка «Закладка удалена: 9:2» и «Вернуть» (role="status",
 *     ЗАДЕРЖКА_ВЕРНУТЬ_МС); вернуть — на своё место по времени. Последнюю удалили — «Закладок нет…».
 * Тексты — 9 языков: ru/kk/uz/en здесь, ar/tr/id/ur/bn — i18n/locales (кроме ru — черновик для редактора).
 * testID: коран-закладки (лист), коран-закладки-закрыть, коран-закладки-список, коран-закладки-пусто,
 *   коран-закладка-<с>-<а> (строка; -место, -текст (= префикс аята Tanzil), -ещё («…»), -дата, -удалить),
 *   коран-закладки-удалена, коран-закладки-вернуть.
 */
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, ScrollView, View } from 'react-native';
import { Значок, Текст } from '../../components';
import { НАЖАТИЕ_СРАЗУ } from '../../components/press';
import { ТекстАята } from '../../components/quran/AyahText';
import { РЯД_АРАБСКИЙ, создатьСловарь, useПеревод, useСловарь, type Язык } from '../../i18n';
import { датаДня, деньРК } from '../../prayer/day';
import type { Закладка } from '../../quran/bookmarks';
import { загрузитьСуру, сураИзКэша, type ЗаписьСуры, type СураКорана } from '../../quran/data';
import { началоАята } from '../../quran/text';
import { useЗакладки } from '../../quran/useBookmark';
import { ШИРИНА_КОЛОНКИ, useТема } from '../../theme';
import { вернутьЗакладкуВСписок, названиеСуры, убратьЗакладкуАята } from './common';

const ВЕБ = Platform.OS === 'web';
/** Сколько первых закладок показывают начало аята (каждая сура — отдельный файл ≈ 20 КБ). */
export const ЗАКЛАДОК_С_ТЕКСТОМ = 12;
const ЗАДЕРЖКА_ВЕРНУТЬ_МС = 8000;

export const СЛОВАРЬ_ЗАКЛАДОК = создатьСловарь(
  {
    ru: {
      заголовок: 'Закладки',
      закрыть: 'Закрыть',
      место: '{сура}, аят {аят}',
      добавлена: 'Добавлена {дата}',
      удалить: 'Удалить закладку: {место}',
      удалена: 'Закладка удалена: {сура}:{аят}',
      вернуть: 'Вернуть',
      пусто: 'Закладок нет. Чтобы добавить, нажмите на номер аята в суре и выберите «Сохранить закладку».',
    },
    kk: {
      заголовок: 'Бетбелгілер',
      закрыть: 'Жабу',
      место: '{сура}, {аят}-аят',
      добавлена: 'Қосылды: {дата}',
      удалить: 'Бетбелгіні өшіру: {место}',
      удалена: 'Бетбелгі өшірілді: {сура}:{аят}',
      вернуть: 'Қайтару',
      пусто: 'Бетбелгі жоқ. Қосу үшін сүредегі аят нөмірін басып, «Бетбелгі қою» таңдаңыз.',
    },
    uz: {
      заголовок: 'Xatchoʻplar',
      закрыть: 'Yopish',
      место: '{сура}, {аят}-oyat',
      добавлена: 'Qoʻshilgan: {дата}',
      удалить: 'Xatchoʻpni oʻchirish: {место}',
      удалена: 'Xatchoʻp oʻchirildi: {сура}:{аят}',
      вернуть: 'Qaytarish',
      пусто: 'Xatchoʻp yoʻq. Qoʻshish uchun suradagi oyat raqamini bosing va «Xatchoʻp qoʻyish»ni tanlang.',
    },
    en: {
      заголовок: 'Bookmarks',
      закрыть: 'Close',
      место: '{сура}, ayah {аят}',
      добавлена: 'Added {дата}',
      удалить: 'Delete bookmark: {место}',
      удалена: 'Bookmark deleted: {сура}:{аят}',
      вернуть: 'Undo',
      пусто: 'No bookmarks yet. To add one, tap an ayah number in a surah and choose “Bookmark ayah”.',
    },
  },
  'screens/quran/BookmarksSheet',
);

/** '19 ноября 2026' / '19 қараша 2026' / '19-noyabr 2026' — месяцы из prayer/day (Intl в браузере не знает kk: «2026 M11 19»). */
function датаДобавления(время: number, язык: Язык): string {
  const день = деньРК(время);
  return датаДня(день, язык) + ' ' + день.slice(0, 4);
}

/** Суры первых закладок — по одной, из кэша или файла с проверкой; неудача — без текста. */
function useСурыЗакладок(закладки: readonly Закладка[]): ReadonlyMap<number, СураКорана> {
  const нужны = [...new Set(закладки.slice(0, ЗАКЛАДОК_С_ТЕКСТОМ).map((з) => з.сура))];
  const ключ = нужны.join(',');
  const [суры, установить] = useState<ReadonlyMap<number, СураКорана>>(() => {
    const м = new Map<number, СураКорана>();
    for (const н of нужны) {
      const с = сураИзКэша(н);
      if (с) м.set(н, с);
    }
    return м;
  });
  useEffect(() => {
    let живой = true;
    void (async () => {
      for (const н of ключ ? ключ.split(',').map(Number) : []) {
        if (!живой) return;
        const с = сураИзКэша(н) ?? (await загрузитьСуру(н).then((р) => (р.ок ? р.данные : null)));
        if (живой && с) установить((было) => (было.get(н) === с ? было : new Map(было).set(н, с)));
      }
    })();
    return () => {
      живой = false;
    };
  }, [ключ]);
  return суры;
}

export function ЛистЗакладок({ суры, закрыть, открыть }: { суры: readonly ЗаписьСуры[]; закрыть: () => void; открыть: (сура: number, аят: number) => void }) {
  const т = useСловарь(СЛОВАРЬ_ЗАКЛАДОК);
  const { язык } = useПеревод();
  const { цвет, отступ, радиус } = useТема();
  const закладки = useЗакладки();
  const текстыСур = useСурыЗакладок(закладки);
  const [удалена, установитьУдалена] = useState<Закладка | null>(null);
  const кнопка = useRef<ComponentRef<typeof Pressable>>(null);
  // Только существующие места (индекс сур Tanzil): битая запись не показывается и не ломает лист.
  const видимые = закладки.filter((з) => суры[з.сура - 1] && з.аят <= суры[з.сура - 1].аятов);

  useEffect(() => {
    if (!ВЕБ || typeof document === 'undefined') return;
    const ф = (е: KeyboardEvent) => {
      if (е.key === 'Escape') закрыть();
    };
    document.addEventListener('keydown', ф);
    return () => document.removeEventListener('keydown', ф);
  }, [закрыть]);
  useEffect(() => {
    (кнопка.current as unknown as { focus?: () => void } | null)?.focus?.();
  }, []);
  useEffect(() => {
    if (!удалена) return;
    const таймер = setTimeout(() => установитьУдалена(null), ЗАДЕРЖКА_ВЕРНУТЬ_МС);
    return () => clearTimeout(таймер);
  }, [удалена]);

  const место = (з: Закладка) => т('место', { сура: названиеСуры(суры[з.сура - 1] ?? null, з.сура, язык), аят: з.аят });

  return (
    <View style={{ position: ВЕБ ? ('fixed' as 'absolute') : 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 50, justifyContent: 'flex-end', alignItems: 'center' }}>
      <Pressable accessibilityLabel={т('закрыть')} onPress={закрыть} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.45)' }} />
      <View
        testID="коран-закладки"
        {...(ВЕБ ? ({ role: 'dialog', 'aria-modal': true, 'aria-label': т('заголовок') } as object) : null)}
        style={{ width: '100%', maxWidth: ШИРИНА_КОЛОНКИ, maxHeight: '85%', backgroundColor: цвет.поверхность, borderTopLeftRadius: радиус.xl, borderTopRightRadius: радиус.xl, padding: отступ.l, gap: отступ.m }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: отступ.s }}>
          <Текст вид="подзаголовок" accessibilityRole="header" уровень={2} стиль={{ flex: 1 }}>
            {т('заголовок')}
          </Текст>
          <Pressable
            ref={кнопка}
            accessibilityRole="button"
            accessibilityLabel={т('закрыть')}
            onPress={закрыть}
            testID="коран-закладки-закрыть"
            hitSlop={4}
            style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? цвет.акцентМягкий : 'transparent' })}
          >
            <Значок имя="закрыть" размер={24} цвет={цвет.акцент} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ gap: отступ.s, paddingBottom: отступ.s }}>
          {видимые.length === 0 ? (
            <Текст вид="второй" testID="коран-закладки-пусто">
              {т('пусто')}
            </Текст>
          ) : (
            <View testID="коран-закладки-список" {...(ВЕБ ? ({ role: 'list' } as object) : null)} style={{ gap: отступ.s }}>
              {видимые.map((з, i) => {
                const id = `коран-закладка-${з.сура}-${з.аят}`;
                const сура = i < ЗАКЛАДОК_С_ТЕКСТОМ ? текстыСур.get(з.сура) : undefined;
                const аят = сура?.аяты[з.аят - 1];
                const начало = аят && аят.аят === з.аят ? началоАята(аят.текст) : null;
                const дата = т('добавлена', { дата: датаДобавления(з.время, язык) });
                return (
                  <View key={з.сура + ':' + з.аят} testID={id} {...(ВЕБ ? ({ role: 'listitem' } as object) : null)} style={{ flexDirection: 'row', alignItems: 'stretch', borderRadius: радиус.m, borderWidth: 1, borderColor: цвет.граница, backgroundColor: цвет.поверхность }}>
                    <Pressable
                      {...НАЖАТИЕ_СРАЗУ}
                      accessibilityRole="button"
                      accessibilityLabel={место(з) + ', ' + дата}
                      onPress={() => открыть(з.сура, з.аят)}
                      testID={id + '-открыть'}
                      style={({ pressed }) => ({ flex: 1, minHeight: 56, paddingVertical: отступ.s, paddingStart: отступ.m, paddingEnd: отступ.xs, gap: 4, borderTopStartRadius: радиус.m, borderBottomStartRadius: радиус.m, backgroundColor: pressed ? цвет.акцентМягкий : 'transparent' })}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: отступ.s }}>
                        <Значок имя="закладкаЕсть" размер={18} цвет={цвет.золотоДекор} />
                        <Текст вид="метка" testID={id + '-место'} стиль={{ flex: 1 }}>
                          {место(з)}
                        </Текст>
                      </View>
                      {начало ? (
                        // Начало аята — дословно (префикс строки Tanzil); «…» — отдельно, не часть текста Корана.
                        <View {...РЯД_АРАБСКИЙ} style={{ flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 4 }}>
                          {начало.обрезано ? (
                            <Текст вид="второй" testID={id + '-ещё'} {...((ВЕБ ? { 'aria-hidden': true } : { importantForAccessibility: 'no' }) as object)}>
                              …
                            </Текст>
                          ) : null}
                          <View style={{ flexShrink: 1 }}>
                            <ТекстАята текст={начало.начало} кегль={22} testID={id + '-текст'} />
                          </View>
                        </View>
                      ) : null}
                      <Текст вид="мелкий" цвет={цвет.текстВторой} testID={id + '-дата'}>
                        {дата}
                      </Текст>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={т('удалить', { место: место(з) })}
                      onPress={() => {
                        void убратьЗакладкуАята(з.сура, з.аят).then((было) => установитьУдалена(было));
                      }}
                      testID={id + '-удалить'}
                      hitSlop={4}
                      style={({ pressed }) => ({ width: 52, alignItems: 'center', justifyContent: 'center', borderTopEndRadius: радиус.m, borderBottomEndRadius: радиус.m, backgroundColor: pressed ? цвет.акцентМягкий : 'transparent' })}
                    >
                      <Значок имя="удалить" размер={22} цвет={цвет.текстВторой} />
                    </Pressable>
                  </View>
                );
              })}
            </View>
          )}
        </ScrollView>
        {/* «Вернуть» — в листе, вне прокрутки: видно сразу после удаления (role="status" — диктор объявит). */}
        <View {...(ВЕБ ? ({ role: 'status' } as object) : { accessibilityLiveRegion: 'polite' })}>
          {удалена ? (
            <View testID="коран-закладки-удалена" style={{ flexDirection: 'row', alignItems: 'center', gap: отступ.s, paddingStart: отступ.m, borderRadius: радиус.m, backgroundColor: цвет.поверхностьВторая }}>
              <Текст стиль={{ flex: 1 }}>{т('удалена', { сура: удалена.сура, аят: удалена.аят })}</Текст>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  const з = удалена;
                  установитьУдалена(null);
                  void вернутьЗакладкуВСписок(з);
                }}
                testID="коран-закладки-вернуть"
                style={({ pressed }) => ({ minHeight: 48, paddingHorizontal: отступ.m, alignItems: 'center', justifyContent: 'center', borderRadius: радиус.m, backgroundColor: pressed ? цвет.акцентМягкий : 'transparent' })}
              >
                <Текст вид="метка" цвет={цвет.акцент}>
                  {т('вернуть')}
                </Текст>
              </Pressable>
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}
