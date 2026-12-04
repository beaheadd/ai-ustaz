/**
 * Слежение за чтением на экране суры (quran/readAlong.ts): тексты кнопок 🎤 и глазка, всплывающие строки и лист
 * согласия перед первым включением микрофона.
 *
 * Владелец 03.12.2026: «Прям где мы читаем Коран, там же есть кнопка записи… Рядом поставь вот этот глазок» —
 * отдельного экрана «По памяти» нет.
 *
 * Контракт:
 *   <ЛистСогласияСлежения /> — показывается, пока состояниеСлежения().согласие не null: ИИ-предупреждение QML (если ещё
 *     не показано, правило 12) и «Как это работает» — 🎤 подсвечивает читаемое слово, глазок скрывает текст (аяты
 *     проявляются), запись — красная кнопка и время (владелец 04.12.2026: «информацию… что мы отправляем в Казахстан на
 *     сервер… убери. Просто первый раз… предупреждай, что показывает, как это происходит»); «Понятно, начать» —
 *     отметка предупреждения в прогрессе, лист больше не показывается, микрофон включён; «Не сейчас», затемнение,
 *     Escape — закрыть. Где обрабатывается запись — в политике конфиденциальности («О приложении»).
 *   ЦВЕТ_ЗАПИСИ — красный кнопки 🎤 и точки записи (экран суры).
 *   useТекстыСлежения() → т(ключ) — подписи 🎤 и глазка, тексты сообщений ('с.<ВидСообщения>') и окошка записи ('панель.*').
 * Тексты: ru/kk/uz/en здесь; ar, az, bn, id, ky, tr, tt, ur, zh — i18n/locales (черновик, кроме ru).
 * testID: сура-лист-слежения, сура-слежение-предупреждение, сура-слежение-да, сура-слежение-нет.
 */
import { useEffect, type ReactNode } from 'react';
import { Platform, Pressable, ScrollView, View } from 'react-native';
import { Значок, Кнопка, Текст } from '../../components';
import { ПредупреждениеИИИзКонтента } from '../../components/info/AiNotice';
import { useПрогресс } from '../../engine/progress';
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
    ии: 'Распознавание ИИ — только слова; может ошибаться и не заменяет устаза.',
    'как.заголовок': 'Как это работает',
    'как.микрофон': 'Нажмите микрофон и читайте вслух — слово, которое вы читаете, подсвечивается.',
    'как.глаз': 'Глазок скрывает текст: читайте по памяти — аяты появляются по мере чтения.',
    'как.запись': 'Пока идёт запись, кнопка горит красным и идёт время. Нажмите её ещё раз — запись остановится.',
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
    ии: 'ЖИ тануы — тек сөздер; қателесуі мүмкін және ұстазды алмастырмайды.',
    'как.заголовок': 'Бұл қалай жұмыс істейді',
    'как.микрофон': 'Микрофонды басып, дауыстап оқыңыз — оқып жатқан сөзіңіз белгіленеді.',
    'как.глаз': 'Көзше мәтінді жасырады: жатқа оқыңыз — аяттар оқыған сайын көрінеді.',
    'как.запись': 'Жазу жүріп жатқанда батырма қызыл жанады және уақыт жүреді. Тоқтату үшін оны тағы басыңыз.',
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
    ии: 'SI tanishi — faqat soʻzlar; xato qilishi mumkin va ustozning oʻrnini bosmaydi.',
    'как.заголовок': 'Bu qanday ishlaydi',
    'как.микрофон': 'Mikrofonni bosing va ovoz chiqarib oʻqing — oʻqiyotgan soʻzingiz belgilanadi.',
    'как.глаз': 'Koʻzcha matnni yashiradi: yoddan oʻqing — oyatlar oʻqiganingiz sari paydo boʻladi.',
    'как.запись': 'Yozuv ketayotganda tugma qizil yonadi va vaqt hisoblanadi. Toʻxtatish uchun uni yana bosing.',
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
    ии: 'AI recognition — words only; it can make mistakes and does not replace an ustaz.',
    'как.заголовок': 'How it works',
    'как.микрофон': 'Tap the microphone and recite aloud — the word you are reading is highlighted.',
    'как.глаз': 'The eye hides the text: recite from memory — the ayahs appear as you recite.',
    'как.запись': 'While recording, the button glows red and a timer runs. Tap it again to stop.',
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
  const { прогресс, изменить } = useПрогресс();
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
            <Шаг значок={<View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: ЦВЕТ_ЗАПИСИ }} />} фон={цвет.поверхность} рамка={ЦВЕТ_ЗАПИСИ}>
              {т('как.запись')}
            </Шаг>
            <Текст вид="мелкий">{т('ии')}</Текст>
            {/* ИИ-предупреждение QML (правило 12) — до первого использования; ниже «Как это работает», чтобы суть была сверху. */}
            {!прогресс.предупреждениеПоказано ? <ПредупреждениеИИИзКонтента testID="сура-слежение-предупреждение" /> : null}
            <View style={{ gap: отступ.s, marginTop: отступ.s }}>
              <Кнопка
                надпись={т('как.да')}
                приНажатии={() => {
                  if (!прогресс.предупреждениеПоказано) изменить((п) => ({ ...п, предупреждениеПоказано: true }));
                  согласиться();
                }}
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
