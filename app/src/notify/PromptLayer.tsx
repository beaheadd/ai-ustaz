/**
 * Слой мягких приглашений на главной — ленивый чанк (App.tsx: только когда открыта главная, только веб).
 *
 * Владелец 02.12.2026: «Уведомление ты должен предложить в начале захода в приложение. У тебя он сам не запрашивает.
 * А просто стоит кнопка, куда человек должен нажать! Мы должны предложить ему автоматически. А потом, если не разрешил,
 * ещё раз предложить. Тем, кто уже зашёл и не подписан на уведомления, отправляй мягкий запрос». И мягко предлагать
 * «Установить приложение»; «iPhone Safari — зачем „Домой“? Им предлагай установить приложение» (App Store);
 * «Пока предлагай андроидам установку, пока не выйдет на Play Market» (install/links.ts ПЛЕЙ_ОПУБЛИКОВАН);
 * «И поставь вариант уведомления: полный азан, часть азана и простое уведомление» (notify/SoundPicker.tsx).
 *
 * Когда — notify/prompts.ts (решитьПриглашение; через ЗАДЕРЖКА_МС после показа главной, один лист за визит). Что:
 *   лист «уведомления» — колокол, «Напоминать о времени намаза?», пример «Аср · 14:28 · Алматы» (следующий намаз и город
 *     места), выбор звука из трёх (Полный азан · Часть азана · Обычное уведомление; по умолчанию — «Полный азан», владелец
 *     02.12.2026: «Проба 6 мединский оставляй по умолчанию на азан время намаза»; выбранное раньше — как было; «Без
 *     звука» и остальное — в «Уведомления о намазе»; нажатый вариант — выбор человека, звукВыбран), большая
 *     «Включить» → системный запрос → подписка тем же кодом, что у переключателя (notify/useNotify.ts
 *     включитьУведомления: сразу «Уведомления включены» со следующим намазом) и маленькая «Не сейчас»;
 *   лист «уведомления-ios» — iPhone/iPad в браузере: «Напоминания о намазе работают в приложении AI Ustaz для iPhone»,
 *     «Скачать в App Store» (components/InstallAppStore.tsx) и мелко «или добавить сайт на экран „Домой“» → #/install;
 *   лист «установка» — Android: Google Play первой (когда ПЛЕЙ_ОПУБЛИКОВАН), иначе «Установить» (beforeinstallprompt) или
 *     «⋮ → Установить приложение» и «Как установить»; iPhone/iPad в браузере — App Store;
 *   строка «Уведомления выключены в браузере — как включить» (разрешение 'denied') — над нижним меню, раскрывает шаги
 *     для этой системы (Android Chrome, приложение Android, iPhone, компьютер); «×» — скрыть.
 * Подписан ли человек — по реальной подписке (PushManager.getSubscription в worker'е «/»), в iPhone-приложении — по
 * разрешению iOS и «включено». Без давления и слова «обязательно». Escape и фон — «Не сейчас»; лист — role=dialog,
 * aria-modal, фокус на заголовке; при уменьшении движения — без выезда.
 * testID: приглашение-лист (data-prompt=<вид>), приглашение-заголовок, приглашение-пример, приглашение-включить,
 *   приглашение-не-сейчас, приглашение-итог, приглашение-готово, приглашение-установить, приглашение-меню,
 *   приглашение-как, приглашение-play, приглашение-iphone (-appstore, -iphone-сайт), уведомления-звук (лист: 3 варианта),
 *   приглашение-строка, приглашение-строка-как, приглашение-строка-шаги, приглашение-строка-скрыть.
 * kk, uz, en (и ar, tr, id, ur — i18n/locales) — черновик для редактора-носителя.
 */
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { Кнопка } from '../components/Button';
import { ВЫСОТА_МЕНЮ } from '../components/BottomNav';
import { Значок } from '../components/Icon';
import { КнопкаМагазина, ПриложениеIPhone } from '../components/InstallAppStore';
import { Текст } from '../components/Text';
import { useНавигация } from '../engine/navigation';
import { создатьСловарь, useПеревод, useСловарь } from '../i18n';
import { ПЛЕЙ_ОПУБЛИКОВАН, ССЫЛКА_GOOGLE_PLAY } from '../install/links';
import type { Среда, Сценарий } from '../install/platform';
import { useУстановка } from '../install/useInstall';
import { НАЗВАНИЯ, чч_мм } from '../prayer/day';
import { useДеньНамаза, useСейчас } from '../prayer/hooks';
import { названиеМеста } from '../prayer/places';
import { useМестоНамаза } from '../prayer/store';
import { ШИРИНА_КОЛОНКИ, useТема, useУменьшитьДвижение } from '../theme';
import { можноЛокально } from './local';
import { обновитьРазрешение, ОБЛАСТЬ_SW, своиЗвуки } from './push';
import { отметитьЛист, отметитьСтроку, решитьПриглашение, записатьСостояние, визитСтраницы, ЗАДЕРЖКА_МС, type ВидЛиста, type ФактыПриглашения } from './prompts';
import type { ЗвукУведомления } from './schedule';
import { useЗаписиЗвуковIOS } from './IosRows';
import { ВыборЗвука } from './SoundPicker';
import { useНастройкиУведомлений } from './store';
import { включитьУведомления, useПоддержкаУведомлений } from './useNotify';

const ВЕБ = Platform.OS === 'web';

const СЛОВАРЬ = создатьСловарь({
  ru: {
    заголовок: 'Напоминать о времени намаза?',
    текст: 'Короткое уведомление в начале времени каждого намаза.',
    включить: 'Включить',
    неСейчас: 'Не сейчас',
    ждём: 'Включаем…',
    включено: 'Уведомления включены. Проверочное придёт через несколько секунд.',
    закрыть: 'Закрыть',
    готово: 'Готово',
    отказ: 'Уведомления запрещены в настройках. Как включить — ниже.',
    ошибка: 'Сейчас не получилось. Включить можно позже: «Ещё» → «Уведомления о намазе».',
    iosТекст: 'Напоминания о намазе работают в приложении AI Ustaz для iPhone.',
    установкаЗаголовок: 'Установить AI Ustaz?',
    установкаТекст: 'Значок на экране телефона: время намаза, Коран и уроки — одним касанием. Бесплатно, без рекламы.',
    установить: 'Установить',
    сСайта: 'Установить с сайта',
    меню: 'Нажмите ⋮ вверху справа → «Установить приложение».',
    как: 'Как установить',
    плей: 'Скачать в Google Play',
    строка: 'Уведомления выключены в браузере — как включить',
    строкаСкрыть: 'Скрыть',
    'шаги.android': 'Нажмите значок слева от адреса сайта → «Разрешения» → «Уведомления» → «Разрешить». Потом: «Ещё» → «Уведомления о намазе».',
    'шаги.androidПриложение': 'Настройки телефона → «Приложения» → AI Ustaz → «Уведомления» → включить. Потом: «Ещё» → «Уведомления о намазе».',
    'шаги.iphone': '«Настройки» iPhone → «Уведомления» → AI Ustaz → «Допуск уведомлений». Потом: «Ещё» → «Уведомления о намазе».',
    'шаги.пк': 'Нажмите значок замка слева от адреса → «Уведомления» → «Разрешить» и обновите страницу. Потом: «Ещё» → «Уведомления о намазе».',
  },
  kk: {
    заголовок: 'Намаз уақытын еске салайық па?',
    текст: 'Әр намаз уақыты кірген кезде қысқа хабарландыру.',
    включить: 'Қосу',
    неСейчас: 'Қазір емес',
    ждём: 'Қосылуда…',
    включено: 'Хабарландыру қосылды. Тексеру хабарламасы бірнеше секундта келеді.',
    закрыть: 'Жабу',
    готово: 'Дайын',
    отказ: 'Хабарландыруға баптауларда тыйым салынған. Қалай қосу керектігі — төменде.',
    ошибка: 'Қазір болмады. Кейін қосуға болады: «Тағы» → «Намаз хабарландырулары».',
    iosТекст: 'Намаз туралы еске салу iPhone-ға арналған AI Ustaz қолданбасында жұмыс істейді.',
    установкаЗаголовок: 'AI Ustaz-ты орнатасыз ба?',
    установкаТекст: 'Телефон экранында белгіше: намаз уақыты, Құран және сабақтар — бір басуда. Тегін, жарнамасыз.',
    установить: 'Орнату',
    сСайта: 'Сайттан орнату',
    меню: 'Жоғарғы оң жақтағы ⋮ түймесін басыңыз → «Қолданбаны орнату».',
    как: 'Қалай орнатуға болады',
    плей: 'Google Play-ден жүктеу',
    строка: 'Браузерде хабарландыру өшірулі — қалай қосу керек',
    строкаСкрыть: 'Жасыру',
    'шаги.android': 'Сайт мекенжайының сол жағындағы белгішені басыңыз → «Рұқсаттар» → «Хабарландырулар» → «Рұқсат ету». Содан кейін: «Тағы» → «Намаз хабарландырулары».',
    'шаги.androidПриложение': 'Телефон баптаулары → «Қолданбалар» → AI Ustaz → «Хабарландырулар» → қосу. Содан кейін: «Тағы» → «Намаз хабарландырулары».',
    'шаги.iphone': 'iPhone «Баптаулары» → «Хабарландырулар» → AI Ustaz → «Хабарландыруға рұқсат». Содан кейін: «Тағы» → «Намаз хабарландырулары».',
    'шаги.пк': 'Мекенжайдың сол жағындағы құлып белгішесін басыңыз → «Хабарландырулар» → «Рұқсат ету» және бетті жаңартыңыз. Содан кейін: «Тағы» → «Намаз хабарландырулары».',
  },
  uz: {
    заголовок: 'Namoz vaqtini eslatib turaylikmi?',
    текст: 'Har bir namoz vaqti kirganda qisqa bildirishnoma.',
    включить: 'Yoqish',
    неСейчас: 'Hozir emas',
    ждём: 'Yoqilmoqda…',
    включено: 'Bildirishnomalar yoqildi. Tekshiruv xabari bir necha soniyada keladi.',
    закрыть: 'Yopish',
    готово: 'Tayyor',
    отказ: 'Bildirishnomalar sozlamalarda taqiqlangan. Qanday yoqish — pastda.',
    ошибка: 'Hozir boʻlmadi. Keyinroq yoqish mumkin: «Yana» → «Namoz haqida bildirishnomalar».',
    iosТекст: 'Namoz eslatmalari iPhone uchun AI Ustaz ilovasida ishlaydi.',
    установкаЗаголовок: 'AI Ustazni oʻrnatasizmi?',
    установкаТекст: 'Telefon ekranida belgi: namoz vaqti, Qurʼon va darslar — bir bosishda. Bepul, reklamasiz.',
    установить: 'Oʻrnatish',
    сСайта: 'Saytdan oʻrnatish',
    меню: 'Yuqori oʻng burchakdagi ⋮ ni bosing → «Ilovani oʻrnatish».',
    как: 'Qanday oʻrnatiladi',
    плей: 'Google Playʼdan yuklab olish',
    строка: 'Brauzerda bildirishnomalar oʻchirilgan — qanday yoqish mumkin',
    строкаСкрыть: 'Yashirish',
    'шаги.android': 'Sayt manzilining chap tomonidagi belgini bosing → «Ruxsatlar» → «Bildirishnomalar» → «Ruxsat berish». Keyin: «Yana» → «Namoz haqida bildirishnomalar».',
    'шаги.androidПриложение': 'Telefon sozlamalari → «Ilovalar» → AI Ustaz → «Bildirishnomalar» → yoqing. Keyin: «Yana» → «Namoz haqida bildirishnomalar».',
    'шаги.iphone': 'iPhone «Sozlamalar» → «Bildirishnomalar» → AI Ustaz → «Bildirishnomalarga ruxsat». Keyin: «Yana» → «Namoz haqida bildirishnomalar».',
    'шаги.пк': 'Manzil chap tomonidagi qulf belgisini bosing → «Bildirishnomalar» → «Ruxsat berish» va sahifani yangilang. Keyin: «Yana» → «Namoz haqida bildirishnomalar».',
  },
  en: {
    заголовок: 'Remind you of prayer times?',
    текст: 'A short notification when each prayer time begins.',
    включить: 'Turn on',
    неСейчас: 'Not now',
    ждём: 'Turning on…',
    включено: 'Notifications are on. A test one will arrive in a few seconds.',
    закрыть: 'Close',
    готово: 'Done',
    отказ: 'Notifications are blocked in the settings. How to turn them on is below.',
    ошибка: 'That did not work right now. You can turn them on later: “More” → “Prayer notifications”.',
    iosТекст: 'Prayer reminders work in the AI Ustaz app for iPhone.',
    установкаЗаголовок: 'Install AI Ustaz?',
    установкаТекст: 'An icon on your phone screen: prayer times, the Quran and lessons in one tap. Free, no ads.',
    установить: 'Install',
    сСайта: 'Install from the website',
    меню: 'Tap ⋮ at the top right → “Install app”.',
    как: 'How to install',
    плей: 'Get it on Google Play',
    строка: 'Notifications are off in the browser — how to turn them on',
    строкаСкрыть: 'Hide',
    'шаги.android': 'Tap the icon left of the website address → “Permissions” → “Notifications” → “Allow”. Then: “More” → “Prayer notifications”.',
    'шаги.androidПриложение': 'Phone settings → “Apps” → AI Ustaz → “Notifications” → turn on. Then: “More” → “Prayer notifications”.',
    'шаги.iphone': 'iPhone “Settings” → “Notifications” → AI Ustaz → “Allow Notifications”. Then: “More” → “Prayer notifications”.',
    'шаги.пк': 'Click the lock icon left of the address → “Notifications” → “Allow” and reload the page. Then: “More” → “Prayer notifications”.',
  },
}, 'notify/PromptLayer');

type КлючШагов = 'шаги.android' | 'шаги.androidПриложение' | 'шаги.iphone' | 'шаги.пк';

/** Какие шаги «как включить» показать для этой системы. */
function шагиДля(среда: Среда): КлючШагов {
  if (среда.ос === 'ios' || можноЛокально()) return 'шаги.iphone';
  if (среда.ос === 'android') return среда.установлено ? 'шаги.androidПриложение' : 'шаги.android';
  return 'шаги.пк';
}

/** Что можно предложить установить здесь (notify/prompts.ts ФактыПриглашения.установка). */
export function чтоУстановить(среда: Среда, сц: Сценарий): ФактыПриглашения['установка'] {
  if (среда.установлено || среда.оболочка || среда.хост !== 'свой' || среда.встроенный) return null;
  if (среда.ос === 'ios') return 'app-store';
  if (среда.ос !== 'android') return null;
  if (ПЛЕЙ_ОПУБЛИКОВАН) return 'play';
  return сц === 'кнопка' ? 'с-сайта' : 'android-меню';
}

/** Есть ли настоящая подписка: Web Push — PushManager.getSubscription() в worker'е «/»; iPhone-приложение — разрешение. */
async function подписан(включено: boolean): Promise<boolean> {
  if (можноЛокально()) return включено && (await обновитьРазрешение()) === 'granted';
  try {
    const рег = await navigator.serviceWorker?.getRegistration(ОБЛАСТЬ_SW);
    return !!(await рег?.pushManager?.getSubscription());
  } catch {
    return false;
  }
}

/** Решение принимается один раз за визит (между заходами на главную в этом визите — то же). */
let решено: { лист: ВидЛиста | null; строка: boolean } | null = null;

export default function СлойПриглашений() {
  const поддержка = useПоддержкаУведомлений();
  const { среда, сценарий } = useУстановка();
  const { настройки, загружено } = useНастройкиУведомлений();
  const [лист, установитьЛист] = useState<ВидЛиста | null>(null);
  const [строка, установитьСтроку] = useState(false);
  // Свежие значения на момент решения (beforeinstallprompt и настройки могут прийти за эти 2,5 с).
  const свежие = useRef({ поддержка, среда, сценарий, настройки });
  свежие.current = { поддержка, среда, сценарий, настройки };

  useEffect(() => {
    if (!ВЕБ || !загружено) return;
    if (решено) {
      установитьСтроку(решено.строка);
      return;
    }
    let живо = true;
    const таймер = setTimeout(() => {
      void (async () => {
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
        const сейчас = Date.now();
        const { поддержка, среда, сценарий, настройки } = свежие.current;
        const р = await обновитьРазрешение();
        const есть = поддержка === 'можно' && р !== 'denied' ? await подписан(настройки.включено) : false;
        if (!живо || решено) return;
        let с = визитСтраницы(сейчас);
        const итог = решитьПриглашение(с, { сейчас, поддержка, разрешение: р, подписан: есть, включено: настройки.включено, установка: чтоУстановить(среда, сценарий), телефон: среда.ос !== 'другая' });
        if (итог.лист) с = отметитьЛист(с, итог.лист, сейчас);
        if (итог.строка) с = отметитьСтроку(с, сейчас);
        записатьСостояние(с);
        решено = { лист: null, строка: итог.строка };
        установитьЛист(итог.лист);
        установитьСтроку(итог.строка);
      })();
    }, ЗАДЕРЖКА_МС);
    return () => {
      живо = false;
      clearTimeout(таймер);
    };
    // решение — один раз за визит; поддержка и среда к этому моменту известны
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [загружено]);

  const скрытьСтроку = () => {
    if (решено) решено.строка = false;
    установитьСтроку(false);
  };

  return (
    <>
      {строка && !лист ? <СтрокаВыключены среда={среда} скрыть={скрытьСтроку} /> : null}
      {лист ? <Лист вид={лист} среда={среда} закрыть={() => установитьЛист(null)} /> : null}
    </>
  );
}

function СтрокаВыключены({ среда, скрыть }: { среда: Среда; скрыть: () => void }) {
  const т = useСловарь(СЛОВАРЬ);
  const { цвет, отступ, радиус, тень } = useТема();
  const [открыта, установитьОткрыта] = useState(false);
  return (
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', left: 0, right: 0, bottom: ВЫСОТА_МЕНЮ + 8, alignItems: 'center', paddingHorizontal: отступ.m }}
    >
      <View
        testID="приглашение-строка"
        {...((ВЕБ ? { role: 'region', 'aria-label': т('строка') } : {}) as object)}
        style={[{ width: '100%', maxWidth: ШИРИНА_КОЛОНКИ - 2 * отступ.m, borderRadius: радиус.m, borderWidth: 1, borderColor: цвет.граница, backgroundColor: цвет.поверхность, paddingStart: отступ.m, paddingEnd: 4, paddingVertical: 4, gap: отступ.xs }, тень(2)]}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: отступ.s }}>
          <Значок имя="колоколВыкл" размер={20} цвет={цвет.текстВторой} />
          <Pressable
            accessibilityRole="button"
            aria-expanded={открыта}
            onPress={() => установитьОткрыта((о) => !о)}
            testID="приглашение-строка-как"
            style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}
          >
            <Текст вид="мелкий" цвет={цвет.акцент} стиль={{ textDecorationLine: 'underline' }}>
              {т('строка')}
            </Текст>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={т('строкаСкрыть')}
            onPress={скрыть}
            testID="приглашение-строка-скрыть"
            style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? цвет.акцентМягкий : 'transparent' })}
          >
            <Значок имя="закрыть" размер={18} цвет={цвет.текстВторой} />
          </Pressable>
        </View>
        {открыта ? (
          <Текст вид="мелкий" testID="приглашение-строка-шаги" стиль={{ paddingEnd: отступ.s, paddingBottom: отступ.s }}>
            {т(шагиДля(среда))}
          </Текст>
        ) : null}
      </View>
    </View>
  );
}

function Пример() {
  const { цвет, отступ, радиус } = useТема();
  const { язык } = useПеревод();
  const { место } = useМестоНамаза();
  const сейчас = useСейчас();
  const { день } = useДеньНамаза(место, сейчас);
  if (!день) return null;
  const { ключ, момент } = день.состояние.следующий;
  return (
    <View
      testID="приглашение-пример"
      style={{ flexDirection: 'row', alignItems: 'center', gap: отступ.s, padding: отступ.m, borderRadius: радиус.m, backgroundColor: цвет.поверхностьВторая }}
    >
      <Значок имя="колокол" размер={20} цвет={цвет.акцент} />
      <Текст вид="кнопка" стиль={{ flex: 1 }} numberOfLines={2}>
        {`${НАЗВАНИЯ[ключ][язык]} · ${чч_мм(момент, место.пояс)} · ${названиеМеста(место, язык)}`}
      </Текст>
    </View>
  );
}

function Лист({ вид, среда, закрыть }: { вид: ВидЛиста; среда: Среда; закрыть: () => void }) {
  const т = useСловарь(СЛОВАРЬ);
  const { язык } = useПеревод();
  const { цвет, отступ, радиус } = useТема();
  const тихо = useУменьшитьДвижение();
  const { перейти } = useНавигация();
  const { место } = useМестоНамаза();
  const { настройки, изменить } = useНастройкиУведомлений();
  const { естьПредложение, предложить } = useУстановка();
  // Свой звук (запись муэдзина) — Android-приложение со звуками или iPhone-приложение с записями в сборке.
  const записиIOS = useЗаписиЗвуковIOS();
  const локально = можноЛокально();
  const естьЗапись = (з: ЗвукУведомления) => (локально ? !!(з === 'такбир' ? записиIOS.takbir : записиIOS.azan) : своиЗвуки());
  // Отмечен звук из настроек: по умолчанию — «Полный азан» (notify/schedule.ts ЗВУК_ПО_УМОЛЧАНИЮ), выбранное раньше
  // человеком — как было («Без звука» в листе нет — отмечено «Обычное»). Звук пишется, только если человек нажал вариант
  // здесь (это его выбор, звукВыбран); не нажимал — настройки звука не трогаем.
  const [звук, установитьЗвук] = useState<ЗвукУведомления>(() => (настройки.звук === 'тихо' ? 'обычный' : настройки.звук));
  const [нажат, установитьНажат] = useState(false);
  const [этап, установитьЭтап] = useState<'выбор' | 'ждём' | 'включено' | 'отказ' | 'ошибка'>('выбор');
  // Выезд снизу — CSS-переходом (без Animated: он тянул бы в чанк ≈ 150 КБ); «уменьшить движение» — сразу на месте.
  const [выехал, установитьВыехал] = useState(тихо);

  useEffect(() => {
    const т9 = тихо ? 0 : setTimeout(() => установитьВыехал(true), 20);
    // Фокус — на заголовок листа (диктор прочитает вопрос), Escape — «Не сейчас».
    const т0 = setTimeout(() => (document.getElementById('приглашение-заголовок') as HTMLElement | null)?.focus?.(), 50);
    if (!ВЕБ || typeof document === 'undefined') return () => (clearTimeout(т0), clearTimeout(т9));
    const к = (е: KeyboardEvent) => {
      if (е.key === 'Escape') закрыть();
    };
    document.addEventListener('keydown', к);
    return () => {
      clearTimeout(т0);
      clearTimeout(т9);
      document.removeEventListener('keydown', к);
    };
    // один раз при показе
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (этап !== 'включено') return;
    const т1 = setTimeout(закрыть, 6000);
    return () => clearTimeout(т1);
  }, [этап, закрыть]);

  async function включитьСейчас() {
    установитьЭтап('ждём');
    const выбор = нажат ? { звук, звукВыбран: true } : {};
    const новые = { ...настройки, ...выбор };
    if (нажат) await изменить(выбор);
    const р = await включитьУведомления(место, язык, новые);
    if (р === 'включено' || р === 'включено-без-проверки') установитьЭтап('включено');
    else if (р === 'отказ') установитьЭтап('отказ');
    else if (р === 'закрыто') закрыть();
    else установитьЭтап('ошибка');
  }

  const наСайт = () => {
    закрыть();
    перейти('установка');
  };
  const установитьССайта = () => {
    void предложить().then(() => закрыть());
  };

  const уведомления = вид !== 'установка';
  let тело;
  if (вид === 'уведомления') {
    тело =
      этап === 'включено' || этап === 'отказ' || этап === 'ошибка' ? (
        <>
          <Текст testID="приглашение-итог" {...((ВЕБ ? { role: 'status' } : {}) as object)}>
            {т(этап === 'включено' ? 'включено' : этап === 'отказ' ? 'отказ' : 'ошибка')}
          </Текст>
          {этап === 'отказ' ? <Текст вид="мелкий">{т(шагиДля(среда))}</Текст> : null}
          <Кнопка надпись={т(этап === 'включено' ? 'готово' : 'закрыть')} вид="вторичная" приНажатии={закрыть} testID="приглашение-готово" />
        </>
      ) : (
        <>
          <ВыборЗвука
            варианты={['азан', 'такбир', 'обычный']}
            выбран={звук}
            приВыборе={(з) => (установитьЗвук(з), установитьНажат(true))}
            свойЗвук={естьЗапись(звук)}
            предел30={локально}
          />
          <Кнопка надпись={этап === 'ждём' ? т('ждём') : т('включить')} значок="колокол" крупная отключена={этап === 'ждём'} приНажатии={() => void включитьСейчас()} testID="приглашение-включить" />
        </>
      );
  } else if (вид === 'уведомления-ios') {
    тело = (
      <>
        <Текст>{т('iosТекст')}</Текст>
        <ПриложениеIPhone префикс="приглашение" компактно заголовок={false} наСайт={наСайт} />
      </>
    );
  } else if (среда.ос === 'ios') {
    тело = <ПриложениеIPhone префикс="приглашение" компактно заголовок={false} наСайт={наСайт} />;
  } else {
    тело = (
      <>
        {ПЛЕЙ_ОПУБЛИКОВАН ? <КнопкаМагазина адрес={ССЫЛКА_GOOGLE_PLAY} надпись={т('плей')} testID="приглашение-play" /> : null}
        {естьПредложение ? (
          <Кнопка
            надпись={т(ПЛЕЙ_ОПУБЛИКОВАН ? 'сСайта' : 'установить')}
            значок="установить"
            вид={ПЛЕЙ_ОПУБЛИКОВАН ? 'вторичная' : 'основная'}
            крупная={!ПЛЕЙ_ОПУБЛИКОВАН}
            приНажатии={установитьССайта}
            testID="приглашение-установить"
          />
        ) : ПЛЕЙ_ОПУБЛИКОВАН ? null : (
          <>
            <Текст testID="приглашение-меню">{т('меню')}</Текст>
            <Кнопка надпись={т('как')} вид="вторичная" значок="вперёд" приНажатии={наСайт} testID="приглашение-как" />
          </>
        )}
      </>
    );
  }
  const неСейчас = этап === 'выбор' || этап === 'ждём';

  return (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
      <Pressable
        accessibilityLabel={т('неСейчас')}
        onPress={закрыть}
        style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: цвет.наложение }}
        {...((ВЕБ ? { tabIndex: -1 } : {}) as object)}
      />
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, top: '8%', justifyContent: 'flex-end', alignItems: 'center' }}>
        <View
          testID="приглашение-лист"
          {...((ВЕБ ? { role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'приглашение-заголовок', dataSet: { prompt: вид } } : {}) as object)}
          style={{
            width: '100%',
            maxWidth: ШИРИНА_КОЛОНКИ,
            maxHeight: '100%',
            backgroundColor: цвет.фон,
            borderTopLeftRadius: радиус.l,
            borderTopRightRadius: радиус.l,
            borderWidth: 1,
            borderBottomWidth: 0,
            borderColor: цвет.граница,
            padding: отступ.l,
            paddingBottom: ВЕБ ? ('calc(16px + env(safe-area-inset-bottom))' as unknown as number) : отступ.l,
            gap: отступ.m,
            opacity: выехал ? 1 : 0,
            transform: [{ translateY: выехал ? 0 : 48 }],
            ...((тихо ? {} : { transitionProperty: 'transform, opacity', transitionDuration: '260ms', transitionTimingFunction: 'ease-out' }) as object),
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: отступ.m }}>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: цвет.поверхностьАкцент, alignItems: 'center', justifyContent: 'center' }}>
              <Значок имя={уведомления ? 'колокол' : 'телефон'} размер={26} цвет={цвет.акцент} />
            </View>
            <View
              style={{ flex: 1 }}
              {...((ВЕБ ? { tabIndex: -1, id: 'приглашение-заголовок', dataSet: { focus: 'heading' } } : {}) as object)}
            >
              <Текст вид="подзаголовок" accessibilityRole="header" уровень={2} testID="приглашение-заголовок">
                {т(уведомления ? 'заголовок' : 'установкаЗаголовок')}
              </Текст>
            </View>
          </View>
          {уведомления ? (
            <>
              {вид === 'уведомления' && этап !== 'выбор' && этап !== 'ждём' ? null : <Текст цвет={цвет.текстВторой}>{т('текст')}</Текст>}
              <Пример />
            </>
          ) : (
            <Текст цвет={цвет.текстВторой}>{т('установкаТекст')}</Текст>
          )}
          {тело}
          {неСейчас ? <Кнопка надпись={т('неСейчас')} вид="тихая" приНажатии={закрыть} отключена={этап === 'ждём'} testID="приглашение-не-сейчас" /> : null}
        </View>
      </View>
    </View>
  );
}
