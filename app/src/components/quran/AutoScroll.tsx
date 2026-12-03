/**
 * «Автопрокрутка» суры: текст сам медленно идёт вверх, пока человек читает.
 *
 * Владелец 02.12.2026: «Я сейчас вижу одного брата, он читает Коран, а Коран сам двигается постепенно. Можем ли мы такое
 * настроить? Он не успел, взял и чуть-чуть прокрутил, и обратно он постепенно двигается. Экран не затухает, он двигается,
 * а он читает.»
 *
 * Где: экран суры (screens/SuraScreen.tsx) — «Аят за аятом» (обычный вид и мусхаф) и «Страницами» в альбомной на
 * телефоне (там страница прокручивается; в книжной страница целиком — пилюли нет). Только веб: нативно — ничего.
 * Как:
 * - Плавно: requestAnimationFrame, шаг — по времени кадра (не больше 100 мс: вкладку вернули — без прыжка), позиция —
 *   дробная своя (scrollTop браузер округляет). Скорость — 5 ступеней СКОРОСТИ (px/с), по умолчанию 2-я.
 * - Палец на тексте, кнопка мыши, колесо, клавиши — стоим; отпустили — через ПАУЗА_МС (1,5 с) дальше с нового места;
 *   инерция после свайпа продлевает паузу. Чужой сдвиг (порция аятов сверху, переход к аяту) — едем с нового места.
 * - Конец: «Аят за аятом» — низ суры (все аяты дорисованы): стоп, на экране — строка «Следующая сура» конца списка
 *   (переход — едет дальше: «вкл» помнится); «Страницами» — низ страницы: через 1,5 с следующая (дальше), последняя — стоп.
 * - Плеер кари играет — автопрокрутка уступает (экран сам следит за читаемым аятом); пауза или стоп — через 1,5 с дальше.
 *   «Автопрокрутка» нажата во время чтения — чтение на паузу. Открыт лист или меню (ждёт) — стоим.
 * - «Уменьшить движение»: кнопка есть, но включённая с прошлого раза сама не стартует.
 * - Экран не гаснет: пока едет (идёт) — Screen Wake Lock (navigator.wakeLock.request('screen')); вкладка снова видна —
 *   взять заново; пауза, конец, уход с экрана — отпустить. Нет API или отказ — ничего. В iPhone-оболочке (ios-app) моста
 *   «не гасить экран» нет — тот же веб-API WKWebView.
 * - Выбор (вкл и ступень) — на устройстве (quran/readingView.ts: useАвтопрокрутка).
 *
 * Контракт: <Автопрокрутка узел={() => HTMLElement | null} конец={() => boolean} дальше?={() => boolean}
 *   ждёт видна низ приСмене?(идёт) приШаге?() фон чернила акцент />
 *   конец — всё ли дорисовано (низ прокрутки — настоящий конец); дальше — на конце перелистнуть (true — едем дальше);
 *   приШаге — перед каждым сдвигом (экран не считает его ручной прокруткой).
 * testID: авто (data-state: выкл | идёт | конец), авто-кнопка («Автопрокрутка», aria-pressed = идёт), авто-скорость
 *   («Скорость прокрутки: N из 5»; нажатие — следующая ступень по кругу).
 * kk, uz — черновик для редактора-носителя; ur — здесь же (чанк lang-ur у предела), ar, tr, id, bn — locales/lang-*.json.
 */
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { плеер, useПлеер } from '../../audio/player';
import { создатьСловарь, useСловарь } from '../../i18n';
import { установитьАвтопрокрутку, useАвтопрокрутка } from '../../quran/readingView';
import { ШИРИНА_КОЛОНКИ, useТема, useУменьшитьДвижение } from '../../theme';
import { Значок } from '../Icon';

const СЛОВАРЬ = создатьСловарь({
  ru: { авто: 'Автопрокрутка', скорость: 'Скорость прокрутки: {н} из 5' },
  kk: { авто: 'Автоайналдыру', скорость: 'Айналдыру жылдамдығы: 5-тен {н}' },
  uz: { авто: 'Avtosiljitish', скорость: 'Siljitish tezligi: 5 dan {н}' },
  en: { авто: 'Auto-scroll', скорость: 'Scroll speed: {н} of 5' },
  ur: { авто: 'خودکار اسکرول', скорость: 'اسکرول کی رفتار: 5 میں سے {н}' },
}, 'components/quran/AutoScroll');

const ВЕБ = Platform.OS === 'web';
/** Ступени скорости, px/с: очень медленно … быстро (строка арабского ~60 px: 2-я — строка за ~4 с). */
const СКОРОСТИ = [8, 15, 24, 36, 54];
const ПАУЗА_МС = 1500;

type Свойства = {
  узел: () => HTMLElement | null;
  конец: () => boolean;
  дальше?: () => boolean;
  ждёт: boolean;
  видна: boolean;
  /** Низ пилюли от низа экрана (px, плюс safe-area; наПолосе — без safe-area, как кнопки нижней полосы страниц). */
  низ: number;
  /** «Страницами» в альбомной: пилюля стоит в нижней полосе страницы, рядом с ▶/🎤 (владелец 03.12.2026: «Поставь на нижнюю панель»). */
  наПолосе?: boolean;
  /** Высота пилюли (px), по умолчанию ВЫСОТА_ПИЛЮЛИ; «во весь экран» — 32, как мини-кнопки его полосы. */
  высота?: number;
  приСмене?: (идёт: boolean) => void;
  приШаге?: () => void;
  фон: string;
  чернила: string;
  акцент: string;
};

/** Высота пилюли (px) — для места в нижней полосе страниц. */
export const ВЫСОТА_ПИЛЮЛИ = 44;

export function Автопрокрутка(с: Свойства) {
  const в = с.высота ?? ВЫСОТА_ПИЛЮЛИ;
  const т = useСловарь(СЛОВАРЬ);
  const { цвет } = useТема();
  const уменьшить = useУменьшитьДвижение();
  const { вкл, скорость } = useАвтопрокрутка();
  const { состояние } = useПлеер();
  const играет = состояние === 'играет' || состояние === 'загрузка';
  const [идёт, установитьИдёт] = useState(false);
  const [вКонце, установитьВКонце] = useState(false);
  // Включена с прошлого раза — едет сама (через 1,5 с), кроме «уменьшить движение» (пока неизвестно — считается включённым).
  const автостарт = useRef(ВЕБ && вкл);
  useEffect(() => {
    if (автостарт.current && !уменьшить) установитьИдёт(true);
    автостарт.current = автостарт.current && уменьшить;
  }, [уменьшить]);
  const сразу = useRef(false);
  const св = useRef({ ...с, скорость, играет });
  св.current = { ...с, скорость, играет };

  useEffect(() => {
    св.current.приСмене?.(идёт);
  }, [идёт]);

  // Ход — кадр за кадром, пока идёт.
  useEffect(() => {
    if (!идёт) return;
    let кадр = 0;
    let прошлое = 0;
    let эл: HTMLElement | null = null;
    let поз = -1;
    let былоY = -1;
    let держит = false;
    let ждатьДо = performance.now() + (сразу.current ? 0 : ПАУЗА_МС);
    сразу.current = false;
    const ждать = () => {
      ждатьДо = Math.max(ждатьДо, performance.now() + ПАУЗА_МС);
    };
    // Нажатие (pointerdown, touchstart) — держит; колесо и клавиши — пауза 1,5 с. Отпустил (pointerup, touchend) — 1,5 с.
    const тронул = (е: Event) => {
      if (!эл?.contains(е.target as Node)) return;
      держит = /^[pt]/.test(е.type);
      ждать();
    };
    const отпустил = () => {
      if (держит) ждать();
      держит = false;
    };
    const события = [...'pointerdown touchstart wheel keydown'.split(' ').map((и) => [и, тронул]), ...'pointerup touchend touchcancel'.split(' ').map((и) => [и, отпустил])] as [string, (е: Event) => void][];
    for (const [и, ф] of события) document.addEventListener(и, ф, true);
    const шаг = (t: number) => {
      кадр = requestAnimationFrame(шаг);
      const dt = прошлое ? Math.min(100, t - прошлое) : 0;
      прошлое = t;
      const п = св.current;
      // Каждый кадр заново: «Страницами» после листания область прокрутки — у другой страницы.
      эл = п.узел();
      if (!эл) return;
      const y = эл.scrollTop;
      // Палец, лист, плеер — стоим; текст ещё едет сам (инерция после свайпа) — ждём дальше.
      const стой = держит || п.ждёт || п.играет;
      if (стой || (t < ждатьДо && Math.abs(y - былоY) > 0.5)) ждатьДо = Math.max(ждатьДо, t + (стой ? ПАУЗА_МС : 500));
      былоY = y;
      if (t < ждатьДо) {
        поз = -1;
        return;
      }
      // Чужой сдвиг (порция аятов сверху, переход к аяту) — едем с нового места.
      if (Math.abs(y - поз) > 3) поз = y;
      if (поз >= эл.scrollHeight - эл.clientHeight - 1) {
        if (!п.конец()) return; // порция аятов дорисуется
        if (п.дальше?.()) {
          ждатьДо = t + ПАУЗА_МС;
          return;
        }
        установитьВКонце(true);
        установитьИдёт(false);
        return;
      }
      поз += (СКОРОСТИ[п.скорость] * dt) / 1000;
      п.приШаге?.();
      эл.scrollTop = поз;
      былоY = эл.scrollTop;
    };
    кадр = requestAnimationFrame(шаг);
    return () => {
      cancelAnimationFrame(кадр);
      for (const [и, ф] of события) document.removeEventListener(и, ф, true);
    };
  }, [идёт]);

  // Экран не гаснет, пока едет: браузер сам отпускает блокировку, когда вкладка скрыта, — вернулась, берём снова.
  useEffect(() => {
    const н = navigator as Navigator & { wakeLock?: { request: (вид: 'screen') => Promise<{ release: () => Promise<void> }> } };
    if (!идёт || !н.wakeLock) return;
    let блок: { release: () => Promise<void> } | null = null;
    let живой = true;
    const взять = () => {
      if (document.visibilityState === 'visible')
        н.wakeLock!.request('screen').then(
          (б) => void (живой ? (блок = б) : б.release()),
          () => undefined, // отказ (энергосбережение) — экран гаснет как обычно
        );
    };
    взять();
    document.addEventListener('visibilitychange', взять);
    return () => {
      живой = false;
      document.removeEventListener('visibilitychange', взять);
      void блок?.release();
    };
  }, [идёт]);

  if (!ВЕБ || !(с.видна || идёт)) return null;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: с.наПолосе ? с.низ : (`calc(${с.низ}px + env(safe-area-inset-bottom))` as unknown as number), alignItems: 'center' }}>
      <View pointerEvents="box-none" style={{ width: '100%', maxWidth: ШИРИНА_КОЛОНКИ, paddingHorizontal: 16, alignItems: 'flex-start' }}>
        <View
          testID="авто"
          {...({ dataSet: { state: идёт ? 'идёт' : вКонце ? 'конец' : 'выкл' } } as object)}
          style={{ height: в, borderRadius: в / 2, borderWidth: 1, borderColor: цвет.граница, backgroundColor: с.фон, flexDirection: 'row', alignItems: 'center' }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={т('авто')}
            {...({ 'aria-pressed': идёт } as object)}
            onPress={() => {
              автостарт.current = false;
              сразу.current = true;
              установитьАвтопрокрутку({ вкл: !идёт });
              установитьВКонце(false);
              if (!идёт && играет) плеер.пауза();
              установитьИдёт(!идёт);
            }}
            testID="авто-кнопка"
            style={({ pressed }) => ({ width: в, height: в, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}
          >
            <Значок имя={идёт ? 'пауза' : 'автопрокрутка'} размер={в >= 40 ? 22 : 18} цвет={с.акцент} толщина={2} />
          </Pressable>
          {идёт ? (
            // Ступень — столбики по росту, заполнены до неё (не только цветом; подпись «N из 5»); нажатие — следующая по кругу.
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={т('скорость', { н: скорость + 1 })}
              onPress={() => установитьАвтопрокрутку({ скорость: (скорость + 1) % 5 })}
              testID="авто-скорость"
              style={{ height: в, paddingStart: 2, paddingEnd: в >= 40 ? 14 : 10, paddingBottom: Math.round((в - 18) / 2), flexDirection: 'row', alignItems: 'flex-end', gap: 3 }}
            >
              {СКОРОСТИ.map((_, i) => (
                <View key={i} style={{ width: 4, height: 6 + i * 3, borderRadius: 2, backgroundColor: i > скорость ? с.чернила : с.акцент, opacity: i > скорость ? 0.3 : 1 }} />
              ))}
            </Pressable>
          ) : null}
        </View>
      </View>
    </View>
  );
}
