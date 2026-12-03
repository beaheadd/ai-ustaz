/**
 * Экран «Азан» (#/adhan, #/adhan?p=maghrib, #/adhan?a=1&p=maghrib) — во весь экран, без нижнего меню (routes.ts ФОКУСНЫЕ:
 * чтение кари на паузу).
 *
 * Владелец 02.12.2026 (в Мекке, Android, скрины Sajda): «Когда включено звук телефона, видишь, какое уведомление выходит у
 * азан, у саджда. Такое же нам нужно сделать, чтобы можно было остановить и сразу на экране показывает, что говорит
 * муэззин. Когда без звука стоит просто уведомление приходит.»
 *
 * Что на экране (образец — Sajda):
 * - Фон — вечернее небо и силуэт минарета (рисунок SVG ниже, без людей и лиц; правило 9). Музыки нет: звучит только
 *   запись живого муэдзина (мединский азан, content/sounds/adhan.*, CC BY 3.0 — атрибуция на экране «Лицензии»).
 * - Вверху: плашка «Черновик» (правило 11: слова, транскрипции, переводы и разметку фраз проверяет устаз), зелёный круг с
 *   полумесяцем, «СЕЙЧАС · <город>» и «<намаз> · <время>» (время — тем же расчётом, что карточка намаза; без p — «Азан»).
 * - Посередине — фраза, которую сейчас произносит муэдзин (разметка content/sounds/adhan-phrases.json — по currentTime):
 *   арабский с огласовками, ниже транскрипция и жирно перевод на языке интерфейса (content/adhan/adhan.json; ar — только
 *   арабский). Два такбира одного дыхания — одна строка. Для p=fajr — пометка: в записи нет «ас-саляту хайрун
 *   мина-н-наум» (запись не для фаджра; не подделываем — играет та же запись).
 * - «Азан дұғасы» — дуа после азана ТОЛЬКО из проверенной базы зикров (content/dhikr/dhikr.json, id dua-after-adhan;
 *   HadeethEnc 10635, аль-Бухари): переход на её карточку (#/dhikr/item?n=<номер>). Нет её в базе — кнопки нет (правило 2).
 * - Внизу — круглая ▶/❚❚ с кольцом хода записи и × справа (закрыть: звук стоп и назад).
 * Звук (только веб; нативной сборки RN нет — iPhone-приложение — тот же сайт в WKWebView):
 * - ОДИН элемент <audio id="aiustaz-azan"> на приложение (вне экранов), файл ФАЙЛ_АЗАНА (media/…mp3 сборки, не JS).
 * - авто (#/adhan?a=1…: нажали на уведомление с «Полным азаном» или экран открылся сам в момент намаза) — сразу play(),
 *   если с начала намаза прошло не больше 15 мин (adhan/adhan.ts можноСразу). Браузер не дал играть без нажатия —
 *   большая кнопка ▶, без текста ошибки. Уведомление само играло азан (Android-приложение со звуками, iPhone-приложение)
 *   — продолжить с того же места (начальнаяПозиция): звук уведомления при нажатии смолкает.
 * - Без «a=1» (уведомление «Без звука», «Обычное», «Часть азана», вход «▶ Азан») — без автозапуска.
 * - Ушли на дуа и вернулись «Назад» (та же запись стека) — с того же места; играло — играет дальше. Другой уход — пауза.
 * - Media Session: «Азан · Ақшам 17:38» и AI Ustaz на экране блокировки, ▶/❚❚ и «стоп»; после экрана — кнопки чтения
 *   кари возвращаются ему (audio/core.ts вернутьСессию).
 * testID: экран-азан, азан-черновик, азан-сейчас, азан-намаз, азан-фраза, азан-арабский, азан-транскрипция, азан-перевод,
 *   азан-фаджр, азан-дуа, азан-играть (aria-pressed — играет), азан-ход, азан-закрыть; <audio id="aiustaz-azan">.
 * kk, uz, en, ar, tr, id, ur, bn — черновики для редактора-носителя.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import словаСырые from '@content/adhan/adhan.json';
import разметка from '@content/sounds/adhan-phrases.json';
import { АрабскийТекст, Значок, Плашка, Текст } from '../components';
import { Circle, Path, Rect, Defs, RadialGradient, Stop, Svg } from '../components/primitives/svg';
import { ДЛИНА_АЗАНА, ДЛИНА_АЗАНА_IOS, ФАЙЛ_АЗАНА, можноСразу, начальнаяПозиция, фразаВМомент, type Фраза } from '../adhan/adhan';
import { плеерЗагружен } from '../audio/presence';
import { useЗикры } from '../dhikr/data';
import { useНавигация } from '../engine/navigation';
import type { ПропсыЭкрана } from '../engine/routes';
import { создатьСловарь, useПеревод, useСловарь, type Язык } from '../i18n';
import { можноЛокально } from '../notify/local';
import { своиЗвуки } from '../notify/push';
import { НАЗВАНИЯ, деньРК, чч_мм } from '../prayer/day';
import { временаДняКэш } from '../prayer/hooks';
import { названиеМеста } from '../prayer/places';
import { useМестоНамаза } from '../prayer/store';
import { ШИРИНА_КОЛОНКИ } from '../theme';

const СЛОВАРЬ = создатьСловарь(
  {
    ru: { азан: 'Азан', сейчас: 'Сейчас', дуа: 'Дуа после азана', играть: 'Слушать азан', пауза: 'Пауза', закрыть: 'Закрыть', черновик: 'Черновик: слова и запись азана проверяет устаз' },
    kk: { азан: 'Азан', сейчас: 'Қазір', дуа: 'Азан дұғасы', играть: 'Азанды тыңдау', пауза: 'Кідірту', закрыть: 'Жабу', черновик: 'Жоба: азан сөздері мен жазбасын ұстаз тексереді' },
    uz: { азан: 'Azon', сейчас: 'Hozir', дуа: 'Azon duosi', играть: 'Azonni tinglash', пауза: 'Pauza', закрыть: 'Yopish', черновик: 'Qoralama: azon soʻzlari va yozuvini ustoz tekshiradi' },
    en: { азан: 'Adhan', сейчас: 'Now', дуа: 'Dua after the adhan', играть: 'Listen to the adhan', пауза: 'Pause', закрыть: 'Close', черновик: 'Draft: an ustaz is checking the adhan words and recording' },
    ar: { азан: 'الأذان', сейчас: 'الآن', дуа: 'دعاء بعد الأذان', играть: 'استمع إلى الأذان', пауза: 'إيقاف مؤقت', закрыть: 'إغلاق', черновик: 'مسودة: يراجع الأستاذ كلمات الأذان والتسجيل' },
    tr: { азан: 'Ezan', сейчас: 'Şimdi', дуа: 'Ezan duası', играть: 'Ezanı dinle', пауза: 'Duraklat', закрыть: 'Kapat', черновик: 'Taslak: ezanın sözlerini ve kaydını bir hoca kontrol ediyor' },
    id: { азан: 'Azan', сейчас: 'Sekarang', дуа: 'Doa setelah azan', играть: 'Dengarkan azan', пауза: 'Jeda', закрыть: 'Tutup', черновик: 'Draf: kata-kata dan rekaman azan sedang diperiksa ustaz' },
    ur: { азан: 'اذان', сейчас: 'اب', дуа: 'اذان کے بعد کی دعا', играть: 'اذان سنیں', пауза: 'روکیں', закрыть: 'بند کریں', черновик: 'مسودہ: اذان کے الفاظ اور ریکارڈنگ استاذ جانچ رہے ہیں' },
    bn: { азан: 'আজান', сейчас: 'এখন', дуа: 'আজানের পরের দোয়া', играть: 'আজান শুনুন', пауза: 'বিরতি', закрыть: 'বন্ধ করুন', черновик: 'খসড়া: আজানের শব্দ ও রেকর্ডিং উস্তাজ যাচাই করছেন' },
  },
  'screens/AdhanScreen',
);

type ЯзыкСлов = Exclude<Язык, 'ar'>;
type Строка = { ar: string; транскрипция: Partial<Record<ЯзыкСлов, string>> & { en: string }; перевод: Partial<Record<ЯзыкСлов, string>> & { en: string } };
const СЛОВА = словаСырые as unknown as { строки: Record<string, Строка>; фаджр: Partial<Record<Язык, string>> & { en: string } };
/** Слова азана (перевод смысла — религиозный текст) на ky, tt, az, zh не переводим (владелец 03.12.2026: переводим только
 * интерфейс): английские транскрипция и перевод из content/adhan/adhan.json (как запасной en у содержимого). */
const своё = (поле: Partial<Record<string, string>> & { en: string }, язык: string) => поле[язык] ?? поле.en;
const ФРАЗЫ = разметка.фразы as Фраза[];
/** id дуа после азана в базе зикров (content/dhikr/dhikr.json). */
const ID_ДУА = 'dua-after-adhan';

// Неизменный вечерний фон: экран один и тот же в светлой и тёмной теме (как у Sajda).
const НОЧЬ = '#0B1426';
const СИЛУЭТ = '#070C18';
const БЕЛЫЙ = '#FFFFFF';
const МЯГКИЙ = 'rgba(255,255,255,0.78)';
const ЗОЛОТО = '#F2C66D';
const ЗВЁЗДЫ: readonly [number, number, number][] = [
  [40, 60, 1.4], [120, 40, 1], [180, 110, 1.2], [250, 50, 1], [330, 90, 1.5], [370, 30, 1], [300, 170, 1], [210, 200, 0.9],
  [140, 180, 1.1], [30, 220, 1], [360, 230, 1.2], [90, 260, 0.8],
];

/** Вечернее небо, полумесяц, мечеть и минарет — только силуэты (правило 9: без людей и лиц). */
function Фон() {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }}>
      <Svg width="100%" height="100%" viewBox="0 0 400 800" preserveAspectRatio="xMidYMax slice">
        <Defs>
          <RadialGradient id="азан-небо" cx="0.5" cy="1" r="0.95">
            <Stop offset="0" stopColor="#F4A259" stopOpacity="0.95" />
            <Stop offset="0.2" stopColor="#C8696B" stopOpacity="0.8" />
            <Stop offset="0.45" stopColor="#4A3C72" stopOpacity="0.6" />
            <Stop offset="0.8" stopColor="#16213D" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="400" height="800" fill={НОЧЬ} />
        <Rect x="0" y="0" width="400" height="800" fill="url(#азан-небо)" />
        {ЗВЁЗДЫ.map(([x, y, r]) => (
          <Circle key={x * 1000 + y} cx={x} cy={y} r={r} fill={БЕЛЫЙ} opacity={0.7} />
        ))}
        <Path d="M69 112A18 18 0 1 0 87 136A15 15 0 0 1 69 112Z" fill="#F6E7BF" opacity={0.9} />
        {/* Земля и мечеть с куполом слева, минарет справа. */}
        <Path d="M0 800V742Q100 728 200 744T400 736V800Z" fill={СИЛУЭТ} />
        <Path d="M36 800V706H64V694Q112 628 160 694V706H188V800Z" fill={СИЛУЭТ} />
        <Path d="M14 800V662H22V648L26 636L30 648V662H38V800Z" fill={СИЛУЭТ} />
        <Path d="M286 800V632H283V620H321V632H318V800ZM290 620V542H287V532H317V542H314V620ZM292 532V502Q302 468 312 502V532ZM301 470V456H303V470Z" fill={СИЛУЭТ} />
        <Rect x="80" y="726" width="6" height="12" rx="3" fill={ЗОЛОТО} opacity={0.55} />
        <Rect x="109" y="726" width="6" height="12" rx="3" fill={ЗОЛОТО} opacity={0.55} />
        <Rect x="138" y="726" width="6" height="12" rx="3" fill={ЗОЛОТО} opacity={0.55} />
      </Svg>
    </View>
  );
}

/** Зелёный круг с полумесяцем (как значок Sajda). */
function ЗначокАзана() {
  return (
    <Svg width={52} height={52} viewBox="0 0 52 52">
      <Circle cx={26} cy={26} r={26} fill="#1F7A5C" />
      <Path d="M24.9 14A12 12 0 1 0 37.4 29.7A10 10 0 0 1 24.9 14Z" fill={БЕЛЫЙ} />
    </Svg>
  );
}

// ───────────── звук: один элемент на приложение ─────────────

let элемент: HTMLAudioElement | null = null;
/** Ушли с экрана на дуа (или ещё куда-то) — где была запись, чтобы «Назад» вернул на то же место. */
let память: { ключ: string; позиция: number; играла: boolean } | null = null;

function аудио(): HTMLAudioElement | null {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return null;
  if (!элемент) {
    элемент = document.createElement('audio');
    элемент.id = 'aiustaz-azan';
    элемент.preload = 'auto';
    элемент.hidden = true;
    document.body.appendChild(элемент);
  }
  if (!элемент.getAttribute('src')) элемент.src = ФАЙЛ_АЗАНА;
  return элемент;
}

function стоп() {
  if (!элемент) return;
  элемент.pause();
  элемент.removeAttribute('src');
  элемент.load();
}

type СессияМедиа = {
  metadata: unknown;
  playbackState?: string;
  setActionHandler(д: string, о: (() => void) | null): void;
};
const ДЕЙСТВИЯ = ['play', 'pause', 'stop'] as const;

function сессияМедиа(): СессияМедиа | null {
  const н = typeof navigator !== 'undefined' ? (navigator as unknown as { mediaSession?: СессияМедиа }).mediaSession : undefined;
  return н ?? null;
}

/** Экран блокировки: «Азан · Ақшам 17:38», AI Ustaz; ▶/❚❚ и «стоп». */
function занятьСессию(заголовок: string, о: Record<(typeof ДЕЙСТВИЯ)[number], () => void>) {
  const с = сессияМедиа();
  if (!с) return;
  try {
    const М = (globalThis as unknown as { MediaMetadata?: new (д: object) => unknown }).MediaMetadata;
    с.metadata = М ? new М({ title: заголовок, artist: 'AI Ustaz' }) : null;
  } catch {
    // без подписи
  }
  for (const д of ДЕЙСТВИЯ) {
    try {
      с.setActionHandler(д, о[д]);
    } catch {
      // действие не поддерживается
    }
  }
}

/** После экрана: кнопки чтения кари — ему (если плеер загружен), иначе — пусто. */
function отдатьСессию() {
  const с = сессияМедиа();
  if (!с) return;
  for (const д of ДЕЙСТВИЯ) {
    try {
      с.setActionHandler(д, null);
    } catch {
      // не ставили
    }
  }
  try {
    с.metadata = null;
    с.playbackState = 'none';
  } catch {
    // нет metadata
  }
  if (плеерЗагружен()) void import('../audio/player').then((м) => м.плеер.вернутьСессию()).catch(() => undefined);
}

// ───────────── экран ─────────────

export function Азан({ параметры }: ПропсыЭкрана<'азан'>) {
  const { язык } = useПеревод();
  const т = useСловарь(СЛОВАРЬ);
  const { текущий, назад, перейти } = useНавигация();
  const { место } = useМестоНамаза();
  const ключНамаза = параметры.намаз;
  const [сейчас] = useState(() => Date.now());
  const момент = useMemo(() => {
    if (!ключНамаза) return null;
    return временаДняКэш(место, деньРК(сейчас, место.пояс))?.[ключНамаза] ?? null;
  }, [ключНамаза, место, сейчас]);
  const город = названиеМеста(место, язык);
  const название = ключНамаза ? `${НАЗВАНИЯ[ключНамаза][язык]}${момент != null ? ' · ' + чч_мм(момент, место.пояс) : ''}` : т('азан');

  const [играет, установитьИграет] = useState(false);
  const [время, установитьВремя] = useState(0);
  const [длина, установитьДлину] = useState(ДЛИНА_АЗАНА);
  const ключЗаписи = текущий.ключ;
  const наДуа = useRef(false);
  const заголовокСессии = ключНамаза ? `${т('азан')} · ${название.replace(' · ', ' ')}` : т('азан');
  const заголовокСсылка = useRef(заголовокСессии);
  заголовокСсылка.current = заголовокСессии;

  const играть = () => {
    const э = аудио();
    if (!э) return;
    if (э.ended) э.currentTime = 0;
    занятьСессию(заголовокСсылка.current, { play: играть, pause: () => э.pause(), stop: закрыть });
    // Браузер не дал играть без нажатия (NotAllowedError) или нет связи — остаётся кнопка ▶, без текста ошибки.
    void э.play()?.catch(() => установитьИграет(false));
  };
  const закрыть = () => {
    стоп();
    память = null;
    назад();
  };

  useEffect(() => {
    const э = аудио();
    if (!э) return;
    const обновить = () => {
      установитьВремя(э.currentTime || 0);
      if (Number.isFinite(э.duration) && э.duration > 0) установитьДлину(э.duration);
    };
    const вкл = () => {
      установитьИграет(true);
      const с = сессияМедиа();
      if (с) с.playbackState = 'playing';
    };
    const выкл = () => {
      установитьИграет(false);
      const с = сессияМедиа();
      if (с) с.playbackState = 'paused';
    };
    const события: [string, () => void][] = [['timeupdate', обновить], ['durationchange', обновить], ['seeked', обновить], ['play', вкл], ['playing', вкл], ['pause', выкл], ['ended', выкл]];
    for (const [и, о] of события) э.addEventListener(и, о);
    // Вернулись с дуа (та же запись стека) — с того же места; иначе — свежий запуск.
    const было = память && память.ключ === ключЗаписи ? память : null;
    память = null;
    if (было) {
      э.currentTime = было.позиция;
      обновить();
      if (было.играла) играть();
    } else {
      э.pause();
      э.currentTime = 0;
      обновить();
      if (параметры.авто && можноСразу(Date.now(), момент)) {
        const предел = своиЗвуки() ? ДЛИНА_АЗАНА : можноЛокально() ? ДЛИНА_АЗАНА_IOS : 0;
        const с = начальнаяПозиция(момент == null ? null : Date.now() - момент, предел);
        if (с) э.currentTime = с;
        играть();
      }
    }
    return () => {
      for (const [и, о] of события) э.removeEventListener(и, о);
      память = { ключ: ключЗаписи, позиция: э.currentTime || 0, играла: наДуа.current && !э.paused };
      э.pause();
      отдатьСессию();
    };
    // один раз на запись стека; играть/закрыть читают свежий заголовок через ссылку
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ключЗаписи]);

  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') document.title = `${название} — AI Ustaz`;
  }, [название]);

  const номер = фразаВМомент(ФРАЗЫ, время);
  const строка = СЛОВА.строки[ФРАЗЫ[номер].текст];
  const доля = Math.min(1, Math.max(0, время / (длина || ДЛИНА_АЗАНА)));
  const толькоАрабский = язык === 'ar';

  const зикры = useЗикры();
  const дуа = зикры.состояние === 'есть' ? зикры.данные.зикры.find((з) => з.id === ID_ДУА) : undefined;

  const R = 38;
  const окружность = 2 * Math.PI * R;
  return (
    <View testID="экран-азан" style={{ flex: 1, backgroundColor: НОЧЬ, overflow: 'hidden' }}>
      <Фон />
      <View style={{ flex: 1, width: '100%', maxWidth: ШИРИНА_КОЛОНКИ, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 16, paddingBottom: 20 }}>
        <View style={{ alignItems: 'center', gap: 10 }}>
          <View style={{ alignSelf: 'center' }}>
            <Плашка вид="черновик" малая надпись={т('черновик')} testID="азан-черновик" />
          </View>
          <ЗначокАзана />
          <Текст вид="метка" цвет={МЯГКИЙ} стиль={{ textTransform: 'uppercase', letterSpacing: 1.5, textAlign: 'center' }} testID="азан-сейчас">
            {ключНамаза ? `${т('сейчас')} · ${город}` : город}
          </Текст>
          <Текст вид="подзаголовок" цвет={БЕЛЫЙ} стиль={{ textTransform: 'uppercase', letterSpacing: 1, textAlign: 'center' }} testID="азан-намаз" уровень={1} accessibilityRole="header">
            {название}
          </Текст>
        </View>

        <View testID="азан-фраза" accessibilityLiveRegion="polite" style={{ flex: 1, justifyContent: 'center', alignItems: 'stretch', gap: 12, paddingVertical: 16 }}>
          <АрабскийТекст размер="крупный" цвет={БЕЛЫЙ} testID="азан-арабский" стиль={{ fontSize: 38, lineHeight: 72 }}>
            {строка.ar}
          </АрабскийТекст>
          {толькоАрабский ? null : (
            <>
              <Текст вид="обычный" цвет={МЯГКИЙ} стиль={{ textAlign: 'center' }} testID="азан-транскрипция">
                {своё(строка.транскрипция, язык)}
              </Текст>
              <Текст вид="подзаголовок" цвет={БЕЛЫЙ} стиль={{ textAlign: 'center' }} testID="азан-перевод">
                {своё(строка.перевод, язык)}
              </Текст>
            </>
          )}
          {ключНамаза === 'fajr' ? (
            <Текст вид="мелкий" цвет={МЯГКИЙ} стиль={{ textAlign: 'center', marginTop: 8 }} testID="азан-фаджр">
              {своё(СЛОВА.фаджр, язык)}
            </Текст>
          ) : null}
        </View>

        <View style={{ alignItems: 'center', gap: 20 }}>
          {дуа ? (
            <Pressable
              testID="азан-дуа"
              accessibilityRole="button"
              onPress={() => {
                наДуа.current = true;
                перейти('зикр', { номер: дуа.номер });
              }}
              style={({ pressed }) => ({
                minHeight: 44,
                paddingHorizontal: 20,
                justifyContent: 'center',
                borderRadius: 999,
                borderWidth: 1,
                borderColor: 'rgba(255,255,255,0.55)',
                backgroundColor: pressed ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.06)',
              })}
            >
              <Текст вид="кнопка" цвет={БЕЛЫЙ}>
                {т('дуа')}
              </Текст>
            </Pressable>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', alignSelf: 'stretch' }}>
            <View style={{ width: 48 }} />
            <Pressable
              testID="азан-играть"
              accessibilityRole="button"
              accessibilityLabel={играет ? т('пауза') : т('играть')}
              {...((Platform.OS === 'web' ? { 'aria-pressed': играет } : {}) as object)}
              onPress={() => (играет ? элемент?.pause() : играть())}
              style={{ width: 84, height: 84, alignItems: 'center', justifyContent: 'center' }}
            >
              <View testID="азан-ход" style={{ position: 'absolute', left: 0, top: 0 }}>
                <Svg width={84} height={84} viewBox="0 0 84 84">
                  <Circle cx={42} cy={42} r={R} fill="rgba(255,255,255,0.12)" stroke="rgba(255,255,255,0.28)" strokeWidth={3} />
                  <Circle
                    cx={42}
                    cy={42}
                    r={R}
                    fill="none"
                    stroke={ЗОЛОТО}
                    strokeWidth={3}
                    strokeLinecap="round"
                    strokeDasharray={`${окружность} ${окружность}`}
                    strokeDashoffset={окружность * (1 - доля)}
                    transform="rotate(-90 42 42)"
                  />
                </Svg>
              </View>
              <Значок имя={играет ? 'пауза' : 'играть'} размер={34} цвет={БЕЛЫЙ} />
            </Pressable>
            <Pressable
              testID="азан-закрыть"
              accessibilityRole="button"
              accessibilityLabel={т('закрыть')}
              onPress={закрыть}
              style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? 'rgba(255,255,255,0.24)' : 'rgba(255,255,255,0.12)' })}
            >
              <Значок имя="закрыть" размер={24} цвет={БЕЛЫЙ} />
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
}
