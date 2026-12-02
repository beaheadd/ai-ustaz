/**
 * ПриложениеIPhone — «Приложение AI Ustaz для iPhone»: кнопка «Скачать в App Store» (ссылка — install/links.ts).
 *
 * Владелец 02.12.2026: «iPhone Safari — зачем „Домой“? Им предлагай установить приложение. У нас уже вышло
 * приложение»; «айфонам сразу приложение». (С 30.11.2026 здесь была бета через TestFlight — приложение вышло в App Store.)
 * Главный вариант на iPhone/iPad в браузере — экран «Установить» (#/install), листы «Установить
 * приложение» и «Напоминать о времени намаза?» (notify/PromptLayer.tsx). Значок сайта на экране «Домой» — только мелкой
 * второй ссылкой (наСайт) или ниже на экране #/install. Показ решает вызывающий: показатьAppStore(среда, сценарий) из
 * install/platform.ts (внутри нашего iPhone-приложения, в установленном PWA, на Android и компьютере — не показывать).
 *
 * Контракт: <ПриложениеIPhone префикс компактно? заголовок? наСайт? />
 *   кнопка «Скачать в App Store» — на вебе <a href=ССЫЛКА_APP_STORE target="_blank" rel="noopener noreferrer"> (на iOS
 *   откроется App Store; переход, не загрузка); подпись «Бесплатно, без рекламы. Для iPhone и iPad.»;
 *   компактно (лист) — без своей шапки; заголовок={false} — без строки заголовка (у листа он свой);
 *   наСайт — мелкая ссылка «или добавить сайт на экран „Домой“» (обычно — переход на #/install).
 * testID: <префикс>-iphone, <префикс>-iphone-заголовок, <префикс>-appstore, <префикс>-appstore-подпись, <префикс>-iphone-сайт.
 * Правила: без счётчиков и рекламы; kk, uz, en (и ar, tr, id, ur — i18n/locales) — черновик для редактора-носителя.
 */
import { type ComponentType } from 'react';
import { Linking, Platform, Text, View, type TextProps } from 'react-native';
import { создатьСловарь, useСловарь, useЯзыкМягко } from '../i18n';
import { ССЫЛКА_APP_STORE } from '../install/links';
import { useТема } from '../theme';
import { Кнопка } from './Button';
import { Значок } from './Icon';
import { Текст, стильТекста, стильУрду } from './Text';

const СЛОВАРЬ = создатьСловарь({
  ru: {
    заголовок: 'Приложение AI Ustaz для iPhone',
    скачать: 'Скачать в App Store',
    подсказка: 'Откроется App Store',
    подпись: 'Бесплатно, без рекламы. Для iPhone и iPad.',
    сайт: 'или добавить сайт на экран «Домой»',
  },
  kk: {
    заголовок: 'iPhone-ға арналған AI Ustaz қолданбасы',
    скачать: 'App Store-дан жүктеу',
    подсказка: 'App Store ашылады',
    подпись: 'Тегін, жарнамасыз. iPhone мен iPad үшін.',
    сайт: 'немесе сайтты «Үй» экранына қосу',
  },
  uz: {
    заголовок: 'iPhone uchun AI Ustaz ilovasi',
    скачать: 'App Storeʼdan yuklab olish',
    подсказка: 'App Store ochiladi',
    подпись: 'Bepul, reklamasiz. iPhone va iPad uchun.',
    сайт: 'yoki saytni «Uy» ekraniga qoʻshish',
  },
  en: {
    заголовок: 'AI Ustaz app for iPhone',
    скачать: 'Download on the App Store',
    подсказка: 'Opens the App Store',
    подпись: 'Free, no ads. For iPhone and iPad.',
    сайт: 'or add the website to the Home Screen',
  },
}, 'components/InstallAppStore');

/** На вебе — <a href target=_blank rel="noopener noreferrer"> (react-native-web: Text с href и hrefAttrs). */
const ТекстСсылка = Text as unknown as ComponentType<TextProps & { href?: string; hrefAttrs?: { target?: string; rel?: string }; role?: string }>;
const ВЕБ = Platform.OS === 'web';
const ВНЕШНЯЯ = { target: '_blank', rel: 'noopener noreferrer' };

/**
 * Основная кнопка-ссылка во внешний магазин (вид как у <Кнопка вид="основная" крупная>): App Store, Google Play.
 * На вебе — <a href target=_blank>, нативно — Linking.openURL.
 */
export function КнопкаМагазина({ адрес, надпись, подсказка, testID }: { адрес: string; надпись: string; подсказка?: string; testID: string }) {
  const урду = useЯзыкМягко() === 'ur';
  const { цвет, радиус, отступ } = useТема();
  if (!ВЕБ) return <Кнопка надпись={надпись} значок="установить" крупная подсказка={подсказка} приНажатии={() => void Linking.openURL(адрес)} testID={testID} />;
  return (
    <View>
      <ТекстСсылка
        href={адрес}
        hrefAttrs={ВНЕШНЯЯ}
        role="link"
        accessibilityHint={подсказка}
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
        {надпись}
      </ТекстСсылка>
      <View style={{ position: 'absolute', start: отступ.l, top: 0, bottom: 0, justifyContent: 'center', pointerEvents: 'none' }}>
        <Значок имя="установить" размер={22} цвет={цвет.акцентТекст} толщина={2} />
      </View>
    </View>
  );
}

export function ПриложениеIPhone({ префикс, компактно = false, заголовок = true, наСайт }: { префикс: string; компактно?: boolean; заголовок?: boolean; наСайт?: () => void }) {
  const т = useСловарь(СЛОВАРЬ);
  const { цвет, отступ, радиус } = useТема();
  return (
    <View style={{ gap: компактно ? отступ.s : отступ.m }} testID={`${префикс}-iphone`}>
      {!заголовок ? null : компактно ? (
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
      <КнопкаМагазина адрес={ССЫЛКА_APP_STORE} надпись={т('скачать')} подсказка={т('подсказка')} testID={`${префикс}-appstore`} />
      <Текст вид="мелкий" цвет={цвет.текстВторой} testID={`${префикс}-appstore-подпись`}>
        {т('подпись')}
      </Текст>
      {наСайт ? (
        <Текст
          вид="мелкий"
          цвет={цвет.акцент}
          accessibilityRole="link"
          onPress={наСайт}
          стиль={{ textDecorationLine: 'underline', paddingVertical: отступ.xs, alignSelf: 'flex-start' }}
          testID={`${префикс}-iphone-сайт`}
        >
          {т('сайт')}
        </Текст>
      ) : null}
    </View>
  );
}
