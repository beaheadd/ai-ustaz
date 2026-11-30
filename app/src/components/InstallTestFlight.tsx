/**
 * ПриложениеIPhone — «Приложение для iPhone»: бета AI Ustaz через TestFlight (ссылки — install/links.ts).
 *
 * Владелец 30.11.2026: «Apple одобрила внешнее тестирование… Нужно, чтобы с сайта iPhone-пользователи могли скачать
 * приложение AI Ustaz». Главный вариант на iPhone/iPad в браузере — сверху на экране «Установить» (#/install) и в баннере
 * установки на главной; «На экран „Домой“» (PWA) — вторым, ниже. Показ решает вызывающий: показатьTestFlight(среда,
 * сценарий) из install/platform.ts (внутри нашего iPhone-приложения, на Android и компьютере — не показывать).
 *
 * Контракт: <ПриложениеIPhone префикс="установка" | "главная-установка" компактно? />
 *   кнопка «Скачать через TestFlight» — на вебе <a href=ССЫЛКА_TESTFLIGHT target="_blank" rel="noopener noreferrer">
 *   (переход во внешний TestFlight / Safari, не загрузка); шаги: 1) установите TestFlight из App Store (ссылка
 *   ССЫЛКА_TESTFLIGHT_APP_STORE), 2) откройте ссылку → «Принять» → «Установить»; подпись «Бета-версия; скоро — в App Store».
 *   компактно (баннер) — заголовок мелким жирным (крупный — у баннера), шаги мелким текстом, ниже — «Или без приложения…» перед шагами PWA.
 * testID: <префикс>-iphone, <префикс>-iphone-заголовок, <префикс>-testflight, <префикс>-testflight-шаг-<1|2>, <префикс>-testflight-appstore,
 *   <префикс>-testflight-подпись, <префикс>-testflight-или (только компактно).
 * Правила: без счётчиков и рекламы; kk/uz — черновик для редактора-носителя.
 */
import { type ComponentType, type ReactNode } from 'react';
import { Linking, Platform, Text, View, type TextProps } from 'react-native';
import { создатьСловарь, useСловарь, useЯзыкМягко } from '../i18n';
import { ССЫЛКА_TESTFLIGHT, ССЫЛКА_TESTFLIGHT_APP_STORE } from '../install/links';
import { useТема } from '../theme';
import { Кнопка } from './Button';
import { Значок } from './Icon';
import { Текст, стильТекста, стильУрду } from './Text';

const СЛОВАРЬ = создатьСловарь({
  ru: {
    заголовок: 'Приложение для iPhone',
    скачать: 'Скачать через TestFlight',
    подсказка: 'Откроется TestFlight или App Store',
    шаг1: 'Установите TestFlight из App Store — бесплатное приложение Apple для бета-версий.',
    appStore: 'TestFlight в App Store',
    шаг2: 'Откройте ссылку «Скачать через TestFlight» и нажмите «Принять» → «Установить».',
    подпись: 'Бета-версия; скоро — в App Store.',
    или: 'Или без приложения — значок сайта на экране «Домой»:',
  },
  kk: {
    заголовок: 'iPhone-ға арналған қолданба',
    скачать: 'TestFlight арқылы жүктеу',
    подсказка: 'TestFlight немесе App Store ашылады',
    шаг1: 'App Store-дан TestFlight қолданбасын орнатыңыз — бұл Apple-дың бета нұсқаларға арналған тегін қолданбасы.',
    appStore: 'App Store-дағы TestFlight',
    шаг2: '«TestFlight арқылы жүктеу» сілтемесін ашып, «Қабылдау» (Accept) → «Орнату» (Install) түймесін басыңыз.',
    подпись: 'Бета нұсқа; жақында — App Store-да.',
    или: 'Немесе қолданбасыз — сайт белгішесін «Үй» экранына қосыңыз:',
  },
  uz: {
    заголовок: 'iPhone uchun ilova',
    скачать: 'TestFlight orqali yuklab olish',
    подсказка: 'TestFlight yoki App Store ochiladi',
    шаг1: 'App Storeʼdan TestFlight ilovasini oʻrnating — bu Appleʼning beta versiyalar uchun bepul ilovasi.',
    appStore: 'App Storeʼdagi TestFlight',
    шаг2: '«TestFlight orqali yuklab olish» havolasini oching va «Qabul qilish» (Accept) → «Oʻrnatish» (Install) ni bosing.',
    подпись: 'Beta versiya; tez orada — App Storeʼda.',
    или: 'Yoki ilovasiz — sayt belgisini «Uy» ekraniga qoʻshing:',
  },
  en: {
    заголовок: 'iPhone app',
    скачать: 'Download via TestFlight',
    подсказка: 'Opens TestFlight or the App Store',
    шаг1: "Install TestFlight from the App Store — Apple's free app for beta versions.",
    appStore: 'TestFlight on the App Store',
    шаг2: 'Open the “Download via TestFlight” link and tap “Accept” → “Install”.',
    подпись: 'Beta version; coming soon to the App Store.',
    или: 'Or without the app — add the website icon to the Home Screen:',
  },
}, 'components/InstallTestFlight');

/** На вебе — <a href target=_blank rel="noopener noreferrer"> (react-native-web: Text с href и hrefAttrs). */
const ТекстСсылка = Text as unknown as ComponentType<TextProps & { href?: string; hrefAttrs?: { target?: string; rel?: string }; role?: string }>;
const ВЕБ = Platform.OS === 'web';
const ВНЕШНЯЯ = { target: '_blank', rel: 'noopener noreferrer' };

/** Основная кнопка-ссылка «Скачать через TestFlight» (вид как у <Кнопка вид="основная" крупная>). */
function КнопкаTestFlight({ testID }: { testID: string }) {
  const т = useСловарь(СЛОВАРЬ);
  const урду = useЯзыкМягко() === 'ur';
  const { цвет, радиус, отступ } = useТема();
  if (!ВЕБ) return <Кнопка надпись={т('скачать')} значок="установить" крупная подсказка={т('подсказка')} приНажатии={() => void Linking.openURL(ССЫЛКА_TESTFLIGHT)} testID={testID} />;
  return (
    <View>
      <ТекстСсылка
        href={ССЫЛКА_TESTFLIGHT}
        hrefAttrs={ВНЕШНЯЯ}
        role="link"
        accessibilityHint={т('подсказка')}
        testID={testID}
        style={[
          стильТекста('кнопка'),
          урду ? стильУрду('кнопка') : null,
          {
            minHeight: 56,
            paddingVertical: 15,
            paddingStart: отступ.l + 30,
            paddingEnd: отступ.l,
            borderRadius: радиус.m,
            backgroundColor: цвет.акцент,
            color: цвет.акцентТекст,
            textAlign: 'center',
            textDecorationLine: 'none',
          },
        ]}
      >
        {т('скачать')}
      </ТекстСсылка>
      <View style={{ position: 'absolute', start: отступ.l, top: 0, bottom: 0, justifyContent: 'center', pointerEvents: 'none' }}>
        <Значок имя="установить" размер={22} цвет={цвет.акцентТекст} толщина={2} />
      </View>
    </View>
  );
}

/** Ссылка «TestFlight в App Store» (подчёркнутый текст). */
function СсылкаAppStore({ testID, мелко }: { testID: string; мелко: boolean }) {
  const т = useСловарь(СЛОВАРЬ);
  const { цвет } = useТема();
  if (!ВЕБ)
    return (
      <Текст вид={мелко ? 'мелкий' : 'обычный'} цвет={цвет.акцент} accessibilityRole="link" onPress={() => void Linking.openURL(ССЫЛКА_TESTFLIGHT_APP_STORE)} стиль={{ textDecorationLine: 'underline' }} testID={testID}>
        {т('appStore')}
      </Текст>
    );
  return (
    <ТекстСсылка href={ССЫЛКА_TESTFLIGHT_APP_STORE} hrefAttrs={ВНЕШНЯЯ} role="link" testID={testID} style={[стильТекста(мелко ? 'мелкий' : 'обычный'), { color: цвет.акцент, textDecorationLine: 'underline', fontWeight: '600' }]}>
      {т('appStore')}
    </ТекстСсылка>
  );
}

export function ПриложениеIPhone({ префикс, компактно = false }: { префикс: string; компактно?: boolean }) {
  const т = useСловарь(СЛОВАРЬ);
  const { цвет, отступ, радиус } = useТема();
  const вид = компактно ? 'мелкий' : 'обычный';
  const шаг = (номер: 1 | 2, текст: string, ещё?: ReactNode) => (
    <View style={{ flexDirection: 'row', gap: отступ.s, alignItems: 'flex-start' }} testID={`${префикс}-testflight-шаг-${номер}`}>
      <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: цвет.акцентМягкий, alignItems: 'center', justifyContent: 'center' }}>
        <Текст вид="метка" цвет={цвет.акцент}>
          {String(номер)}
        </Текст>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Текст вид={вид}>{текст}</Текст>
        {ещё}
      </View>
    </View>
  );
  return (
    <View style={{ gap: компактно ? отступ.s : отступ.m }} testID={`${префикс}-iphone`}>
      {компактно ? (
        <Текст вид="мелкий" стиль={{ fontWeight: '700' }} testID={`${префикс}-iphone-заголовок`}>
          {т('заголовок')}
        </Текст>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: отступ.s }} testID={`${префикс}-iphone-заголовок`}>
          <View style={{ width: 40, height: 40, borderRadius: радиус.m, backgroundColor: цвет.поверхностьАкцент, alignItems: 'center', justifyContent: 'center' }}>
            <Значок имя="телефон" размер={24} цвет={цвет.акцент} />
          </View>
          <Текст вид="подзаголовок" accessibilityRole="header" уровень={2} стиль={{ flex: 1 }}>
            {т('заголовок')}
          </Текст>
        </View>
      )}
      <КнопкаTestFlight testID={`${префикс}-testflight`} />
      {шаг(1, т('шаг1'), <СсылкаAppStore testID={`${префикс}-testflight-appstore`} мелко={компактно} />)}
      {шаг(2, т('шаг2'))}
      <Текст вид="мелкий" цвет={цвет.текстВторой} testID={`${префикс}-testflight-подпись`}>
        {т('подпись')}
      </Текст>
      {компактно ? (
        <Текст вид="мелкий" стиль={{ fontWeight: '600', marginTop: отступ.xs }} testID={`${префикс}-testflight-или`}>
          {т('или')}
        </Текст>
      ) : null}
    </View>
  );
}
