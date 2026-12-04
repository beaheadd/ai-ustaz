/**
 * Слежение за чтением на экране суры (quran/readAlong.ts): тексты кнопок 🎤 и глазка, всплывающие строки и лист
 * согласия перед первым включением микрофона.
 *
 * Владелец 03.12.2026: «Прям где мы читаем Коран, там же есть кнопка записи… Рядом поставь вот этот глазок» —
 * отдельного экрана «По памяти» нет.
 *
 * Контракт:
 *   <ЛистСогласияСлежения /> — показывается один раз, пока состояниеСлежения().согласие не null: только «Как это работает»
 *     — вы читаете, слово подсвечивается; закрыли текст глазком — аяты открываются (владелец 04.12.2026: «Не нужно вот
 *     это и предупреждение. Просто покажи, как он работает… Вот это только объясни, все»; раньше — про сервер в
 *     Казахстане и ИИ-предупреждение). Слежение — Whisper (Apache-2.0), не модель quran-muaalem: ИИ-предупреждение QML
 *     (правило 12) — в меню и перед проверкой таджвида, здесь не нужно. «Понятно, начать» — лист больше не показывается,
 *     микрофон включён; «Не сейчас», затемнение, Escape — закрыть.
 *   ЦВЕТ_ЗАПИСИ — красный кнопки 🎤 и точки записи (экран суры).
 *   useТекстыСлежения() → т(ключ) — подписи 🎤 и глазка, тексты сообщений ('с.<ВидСообщения>') и окошка записи ('панель.*').
 * Тексты: ru/kk/uz/en здесь; ar, az, bn, id, ky, tr, tt, ur, zh — i18n/locales (черновик, кроме ru).
 * testID: сура-лист-слежения, сура-слежение-предупреждение, сура-слежение-да, сура-слежение-нет.
 */
import { useEffect, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, View } from 'react-native';
import { Значок, Кнопка, Текст } from '../../components';
import { создатьСловарь, useСловарь } from '../../i18n';
import { отказаться, согласиться, useСлежение } from '../../quran/readAlong';
import { ШИРИНА_КОЛОНКИ, useТема } from '../../theme';

const ВЕБ = Platform.OS === 'web';

const СЛОВАРЬ = создатьСловарь({
  ru: {
    микрофон: 'Читать вслух — микрофон следит за словами',
    микрофонСтоп: 'Выключить микрофон',
    глазСкрыть: 'Скрыть текст — читать по памяти',
    глазПоказать: 'Показать текст',
    'с.скрыт': 'Текст скрыт. Нажмите микрофон и читайте по памяти — слова проявятся.',
    'с.тишина': 'Долго тихо — микрофон выключен.',
    'с.микрофон': 'Нет доступа к микрофону. Разрешите микрофон для этого сайта.',
    'с.сеть': 'Нет связи с сервером проверки. Проверьте интернет и прочитайте ещё раз.',
    'с.занят': 'Сервис проверки занят. Попробуйте через несколько секунд.',
    'с.недоступно': 'Проверка сейчас недоступна. Попробуйте позже.',
    'с.конец': 'Сура прочитана до конца.',
    'как.заголовок': 'Как это работает',
    'как.микрофон': 'Вы читаете — слово подсвечивается.',
    'как.глаз': 'Закрыли текст глазком — аяты открываются, пока вы читаете.',
    'как.да': 'Понятно, начать',
    'как.нет': 'Не сейчас',
    'панель.слушаю': 'Читайте — я слушаю',
    'панель.скрыт': 'Читайте по памяти — я слушаю',
    'панель.аят': 'Аят {аят}',
    'панель.запись': 'Идёт запись',
  },
  kk: {
    микрофон: 'Дауыстап оқу — микрофон сөздерді қадағалайды',
    микрофонСтоп: 'Микрофонды өшіру',
    глазСкрыть: 'Мәтінді жасыру — жатқа оқу',
    глазПоказать: 'Мәтінді көрсету',
    'с.скрыт': 'Мәтін жасырылды. Микрофонды басып, жатқа оқыңыз — сөздер көрінеді.',
    'с.тишина': 'Ұзақ үнсіздік — микрофон өшірілді.',
    'с.микрофон': 'Микрофонға рұқсат жоқ. Осы сайтқа микрофонды рұқсат етіңіз.',
    'с.сеть': 'Тексеру серверімен байланыс жоқ. Интернетті тексеріп, қайта оқыңыз.',
    'с.занят': 'Тексеру қызметі бос емес. Бірнеше секундтан кейін қайталаңыз.',
    'с.недоступно': 'Тексеру қазір қолжетімсіз. Кейінірек қайталаңыз.',
    'с.конец': 'Сүре соңына дейін оқылды.',
    'как.заголовок': 'Бұл қалай жұмыс істейді',
    'как.микрофон': 'Сіз оқисыз — сөз белгіленеді.',
    'как.глаз': 'Мәтінді көзшемен жапсаңыз — оқыған сайын аяттар ашылады.',
    'как.да': 'Түсінікті, бастау',
    'как.нет': 'Қазір емес',
    'панель.слушаю': 'Оқыңыз — тыңдап тұрмын',
    'панель.скрыт': 'Жатқа оқыңыз — тыңдап тұрмын',
    'панель.аят': 'Аят {аят}',
    'панель.запись': 'Жазу жүріп жатыр',
  },
  uz: {
    микрофон: 'Ovoz chiqarib oʻqish — mikrofon soʻzlarni kuzatadi',
    микрофонСтоп: 'Mikrofonni oʻchirish',
    глазСкрыть: 'Matnni yashirish — yoddan oʻqish',
    глазПоказать: 'Matnni koʻrsatish',
    'с.скрыт': 'Matn yashirildi. Mikrofonni bosing va yoddan oʻqing — soʻzlar paydo boʻladi.',
    'с.тишина': 'Uzoq jimlik — mikrofon oʻchirildi.',
    'с.микрофон': 'Mikrofonga ruxsat yoʻq. Ushbu sayt uchun mikrofonga ruxsat bering.',
    'с.сеть': 'Tekshiruv serveri bilan aloqa yoʻq. Internetni tekshiring va yana oʻqing.',
    'с.занят': 'Tekshiruv xizmati band. Bir necha soniyadan keyin urinib koʻring.',
    'с.недоступно': 'Tekshiruv hozir mavjud emas. Keyinroq urinib koʻring.',
    'с.конец': 'Sura oxirigacha oʻqildi.',
    'как.заголовок': 'Bu qanday ishlaydi',
    'как.микрофон': 'Siz oʻqiysiz — soʻz belgilanadi.',
    'как.глаз': 'Matnni koʻzcha bilan yopsangiz — oʻqiganingiz sari oyatlar ochiladi.',
    'как.да': 'Tushunarli, boshlash',
    'как.нет': 'Hozir emas',
    'панель.слушаю': 'Oʻqing — tinglayapman',
    'панель.скрыт': 'Yoddan oʻqing — tinglayapman',
    'панель.аят': 'Oyat {аят}',
    'панель.запись': 'Yozuv ketmoqda',
  },
  en: {
    микрофон: 'Recite aloud — the microphone follows the words',
    микрофонСтоп: 'Turn off the microphone',
    глазСкрыть: 'Hide the text — recite from memory',
    глазПоказать: 'Show the text',
    'с.скрыт': 'The text is hidden. Tap the microphone and recite from memory — the words will appear.',
    'с.тишина': 'It was quiet for a long time — the microphone is off.',
    'с.микрофон': 'No access to the microphone. Allow the microphone for this site.',
    'с.сеть': 'No connection to the check server. Check your internet and recite again.',
    'с.занят': 'The check service is busy. Try again in a few seconds.',
    'с.недоступно': 'The check is unavailable right now. Try again later.',
    'с.конец': 'The surah has been recited to the end.',
    'как.заголовок': 'How it works',
    'как.микрофон': 'You recite — the word lights up.',
    'как.глаз': 'Hide the text with the eye — the ayahs open as you recite.',
    'как.да': 'Got it, start',
    'как.нет': 'Not now',
    'панель.слушаю': 'Recite — I\'m listening',
    'панель.скрыт': 'Recite from memory — I\'m listening',
    'панель.аят': 'Ayah {аят}',
    'панель.запись': 'Recording',
  },
}, 'screens/quran/ReadAlongSheet');

export function useТекстыСлежения() {
  return useСловарь(СЛОВАРЬ);
}

/** Красный записи (владелец 04.12.2026: «во время записи… это красным гореть… чтобы человек понимал, что идёт запись»):
 *  только знак записи — не ошибка чтения (красный для ошибок не используем, theme/tokens.ts). Белый значок — 4,6:1. */
export const ЦВЕТ_ЗАПИСИ = '#D93025';

function Шаг({ значок, фон, рамка, children }: { значок: ReactNode; фон: string; рамка?: string; children: string }) {
  const { отступ } = useТема();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: отступ.m }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: фон, borderWidth: рамка ? 1.5 : 0, borderColor: рамка }}>{значок}</View>
      <Текст стиль={{ flex: 1 }}>{children}</Текст>
    </View>
  );
}

export function ЛистСогласияСлежения() {
  const т = useСловарь(СЛОВАРЬ);
  const { цвет, отступ, радиус } = useТема();
  const с = useСлежение();
  const открыт = с.согласие !== null;
  useEffect(() => {
    if (!открыт || !ВЕБ || typeof window === 'undefined') return;
    const приКлавише = (е: KeyboardEvent) => {
      if (е.key === 'Escape') отказаться();
    };
    window.addEventListener('keydown', приКлавише);
    return () => window.removeEventListener('keydown', приКлавише);
  }, [открыт]);
  if (!открыт) return null;
  return (
    <>
      <Pressable accessibilityLabel={т('как.нет')} onPress={отказаться} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.3)' }} {...((ВЕБ ? { tabIndex: -1 } : {}) as object)} />
      <View
        testID="сура-лист-слежения"
        {...((ВЕБ ? { role: 'dialog', 'aria-modal': true, 'aria-label': т('как.заголовок') } : {}) as object)}
        pointerEvents="box-none"
        style={{ position: 'absolute', left: 0, right: 0, bottom: 0, top: '8%', justifyContent: 'flex-end', alignItems: 'center' }}
      >
        <View style={{ width: '100%', maxWidth: ШИРИНА_КОЛОНКИ, backgroundColor: цвет.фон, borderTopLeftRadius: радиус.l, borderTopRightRadius: радиус.l, borderWidth: 1, borderBottomWidth: 0, borderColor: цвет.граница, maxHeight: '100%' }}>
          <ScrollView contentContainerStyle={{ padding: отступ.l, gap: отступ.m, paddingBottom: ВЕБ ? ('calc(24px + env(safe-area-inset-bottom))' as unknown as number) : 24 }}>
            <Текст вид="подзаголовок">{т('как.заголовок')}</Текст>
            <Шаг значок={<Значок имя="микрофон" размер={20} цвет={цвет.акцентТекст} толщина={2} />} фон={цвет.акцент}>
              {т('как.микрофон')}
            </Шаг>
            <Шаг значок={<Значок имя="глаз" размер={20} цвет={цвет.акцент} толщина={2} />} фон={цвет.поверхность} рамка={цвет.акцент}>
              {т('как.глаз')}
            </Шаг>
            <View style={{ gap: отступ.s, marginTop: отступ.s }}>
              <Кнопка
                надпись={т('как.да')}
                приНажатии={согласиться}
                testID="сура-слежение-да"
              />
              <Кнопка надпись={т('как.нет')} вид="тихая" приНажатии={отказаться} testID="сура-слежение-нет" />
            </View>
          </ScrollView>
        </View>
      </View>
    </>
  );
}
