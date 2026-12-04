/**
 * Окошко записи на экране суры — одно поле, как в Tarteel: пока микрофон слушает (quran/readAlong.ts), над кнопками
 * видно, что идёт запись и что узнано.
 *
 * Владелец 04.12.2026: «во время вот этой записи должно выходить секунды, и вот это красным гореть»; «должно выходить
 * вот маленькое окошко, одно поле. Поле распознавания. Так же, как тортиль».
 *
 * Контракт: <ОкошкоЗаписи сура={н} /> — показывать, пока useСлежение().идёт для этой суры. Слева: красная точка
 *   (мигает, если человек не просил меньше движения), время записи м:сс от сНачала, уровень звука (5 столбиков,
 *   уровеньМикрофона() раз в 100 мс). Справа: читаемое слово — слово Tanzil по номеру курсора (useСура →
 *   словаАята(текст)[слово − 1], шрифт Корана по выбору человека) и «Аят N»; пока ничего не узнано — «Читайте — я
 *   слушаю» (текст скрыт — «Читайте по памяти — я слушаю»).
 * Правило 8: услышанное моделью не показываем — только слово копии Tanzil по номеру из ответа сервиса.
 * testID: сура-окошко-записи, сура-окошко-время, сура-окошко-слово, сура-окошко-подсказка.
 */
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { АрабскийТекст, Текст } from '../../components';
import { useСура } from '../../quran/data';
import { уровеньМикрофона, useСлежение } from '../../quran/readAlong';
import { словаАята } from '../../quran/text';
import { useТема, useУменьшитьДвижение } from '../../theme';
import { ЦВЕТ_ЗАПИСИ, useТекстыСлежения } from './ReadAlongSheet';

const ВЕБ = Platform.OS === 'web';
const СТОЛБИКОВ = 5;

export function времяЗаписи(мс: number): string {
  const с = Math.max(0, Math.floor(мс / 1000));
  return `${Math.floor(с / 60)}:${String(с % 60).padStart(2, '0')}`;
}

export function ОкошкоЗаписи({ сура }: { сура: number }) {
  const т = useТекстыСлежения();
  const { цвет, отступ } = useТема();
  const меньше = useУменьшитьДвижение();
  const сл = useСлежение();
  const данные = useСура(сура);
  const [уровни, установитьУровни] = useState<number[]>(() => Array(СТОЛБИКОВ).fill(0));
  const [сейчас, установитьСейчас] = useState(() => performance.now());
  useEffect(() => {
    const т_ = setInterval(() => {
      установитьСейчас(performance.now());
      установитьУровни((п) => [...п.slice(1), уровеньМикрофона()]);
    }, 100);
    return () => clearInterval(т_);
  }, []);
  const курсор = сл.курсор;
  let слово: string | null = null;
  if (курсор && данные.состояние === 'есть') слово = словаАята(данные.данные.аяты[курсор.аят - 1]?.текст ?? '')[курсор.слово - 1] ?? null;
  const прошло = сл.сНачала === null ? 0 : сейчас - сл.сНачала;
  const точкаГорит = меньше || Math.floor(прошло / 600) % 2 === 0;
  const скрыт = сл.глаз === 'скрыт' && сл.сура === сура;
  return (
    <View
      testID="сура-окошко-записи"
      {...((ВЕБ ? { role: 'group', 'aria-label': т('панель.запись') } : { accessibilityLabel: т('панель.запись') }) as object)}
      style={{
        alignSelf: 'stretch',
        flexDirection: 'row',
        alignItems: 'center',
        gap: отступ.m,
        minHeight: 56,
        paddingHorizontal: отступ.m,
        paddingVertical: 6,
        borderRadius: 16,
        backgroundColor: цвет.поверхность,
        borderWidth: 1.5,
        borderColor: ЦВЕТ_ЗАПИСИ,
        ...(ВЕБ ? ({ boxShadow: '0 4px 14px rgba(0,0,0,0.18)' } as object) : { elevation: 4 }),
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: ЦВЕТ_ЗАПИСИ, opacity: точкаГорит ? 1 : 0.25 }} />
        <Текст вид="метка" табличные testID="сура-окошко-время" стиль={{ minWidth: 36 }}>
          {времяЗаписи(прошло)}
        </Текст>
        <View {...((ВЕБ ? { 'aria-hidden': true } : {}) as object)} style={{ flexDirection: 'row', alignItems: 'center', gap: 2, height: 20 }}>
          {уровни.map((у, i) => (
            <View key={i} style={{ width: 3, borderRadius: 1.5, height: 4 + Math.round(16 * Math.min(1, у)), backgroundColor: цвет.акцент, opacity: 0.85 }} />
          ))}
        </View>
      </View>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: отступ.s, minWidth: 0 }}>
        {слово && курсор ? (
          <>
            <Текст вид="мелкий" цвет={цвет.текстВторой} табличные>
              {т('панель.аят', { аят: курсор.аят })}
            </Текст>
            <АрабскийТекст коран размер="малый" выравнивание="right" выбираемый={false} testID="сура-окошко-слово" стиль={{ flexShrink: 1 }}>
              {слово}
            </АрабскийТекст>
          </>
        ) : (
          <Текст вид="второй" testID="сура-окошко-подсказка" numberOfLines={1} стиль={{ flexShrink: 1, textAlign: 'right' }}>
            {т(скрыт ? 'панель.скрыт' : 'панель.слушаю')}
          </Текст>
        )}
      </View>
    </View>
  );
}
