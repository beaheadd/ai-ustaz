/**
 * Слежение за чтением на экране суры (quran/readAlong.ts): тексты кнопок 🎤 и глазка, всплывающие строки и лист
 * согласия перед первым включением микрофона.
 *
 * Владелец 03.12.2026: «Прям где мы читаем Коран, там же есть кнопка записи… Рядом поставь вот этот глазок» —
 * отдельного экрана «По памяти» нет.
 *
 * Контракт:
 *   <ЛистСогласияСлежения /> — показывается, пока состояниеСлежения().согласие не null: ИИ-предупреждение QML (если ещё
 *     не показано, правило 12), согласие на отправку записи кусками на сервер в РК; «Понятно, читать» — отметка
 *     предупреждения в прогрессе, согласие запомнено, микрофон включён; «Не сейчас», затемнение, Escape — закрыть.
 *   useТекстыСлежения() → т(ключ) — подписи 🎤 и глазка и тексты сообщений ('с.<ВидСообщения>').
 * Тексты: ru/kk/uz/en здесь; ar, az, bn, id, ky, tr, tt, ur, zh — i18n/locales (черновик, кроме ru).
 * testID: сура-лист-слежения, сура-слежение-предупреждение, сура-слежение-да, сура-слежение-нет.
 */
import { useEffect } from 'react';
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
    'с.слушаю': 'Слушаю… Читайте — прочитанные слова подсвечиваются.',
    'с.слушаюСкрыт': 'Слушаю… Читайте по памяти — слова проявляются.',
    'с.скрыт': 'Текст скрыт. Нажмите микрофон и читайте по памяти — слова проявятся.',
    'с.тишина': 'Долго тихо — микрофон выключен.',
    'с.микрофон': 'Нет доступа к микрофону. Разрешите микрофон для этого сайта.',
    'с.сеть': 'Нет связи с сервером проверки. Проверьте интернет и прочитайте ещё раз.',
    'с.занят': 'Сервис проверки занят. Попробуйте через несколько секунд.',
    'с.недоступно': 'Проверка сейчас недоступна. Попробуйте позже.',
    'с.конец': 'Сура прочитана до конца.',
    ии: 'Распознавание ИИ — только слова; может ошибаться и не заменяет устаза.',
    'согласие.заголовок': 'Перед чтением с проверкой голосом',
    'согласие.сервер': 'Пока вы читаете, запись кусочками по несколько секунд уходит на сервер AI Ustaz в Казахстане и удаляется сразу после распознавания.',
    'согласие.никому': 'Мы не храним записи и никому их не передаём. Распознаются только слова — без таджвида.',
    'согласие.да': 'Понятно, читать',
    'согласие.нет': 'Не сейчас',
  },
  kk: {
    микрофон: 'Дауыстап оқу — микрофон сөздерді қадағалайды',
    микрофонСтоп: 'Микрофонды өшіру',
    глазСкрыть: 'Мәтінді жасыру — жатқа оқу',
    глазПоказать: 'Мәтінді көрсету',
    'с.слушаю': 'Тыңдап тұрмын… Оқыңыз — оқылған сөздер белгіленеді.',
    'с.слушаюСкрыт': 'Тыңдап тұрмын… Жатқа оқыңыз — сөздер көрінеді.',
    'с.скрыт': 'Мәтін жасырылды. Микрофонды басып, жатқа оқыңыз — сөздер көрінеді.',
    'с.тишина': 'Ұзақ үнсіздік — микрофон өшірілді.',
    'с.микрофон': 'Микрофонға рұқсат жоқ. Осы сайтқа микрофонды рұқсат етіңіз.',
    'с.сеть': 'Тексеру серверімен байланыс жоқ. Интернетті тексеріп, қайта оқыңыз.',
    'с.занят': 'Тексеру қызметі бос емес. Бірнеше секундтан кейін қайталаңыз.',
    'с.недоступно': 'Тексеру қазір қолжетімсіз. Кейінірек қайталаңыз.',
    'с.конец': 'Сүре соңына дейін оқылды.',
    ии: 'ЖИ тануы — тек сөздер; қателесуі мүмкін және ұстазды алмастырмайды.',
    'согласие.заголовок': 'Дауыспен тексеріп оқу алдында',
    'согласие.сервер': 'Сіз оқып жатқанда жазба бірнеше секундтық бөліктермен Қазақстандағы AI Ustaz серверіне жіберіледі және танылған соң бірден өшіріледі.',
    'согласие.никому': 'Біз жазбаларды сақтамаймыз және ешкімге бермейміз. Тек сөздер танылады — тәжуидсіз.',
    'согласие.да': 'Түсінікті, оқу',
    'согласие.нет': 'Қазір емес',
  },
  uz: {
    микрофон: 'Ovoz chiqarib oʻqish — mikrofon soʻzlarni kuzatadi',
    микрофонСтоп: 'Mikrofonni oʻchirish',
    глазСкрыть: 'Matnni yashirish — yoddan oʻqish',
    глазПоказать: 'Matnni koʻrsatish',
    'с.слушаю': 'Tinglayapman… Oʻqing — oʻqilgan soʻzlar belgilanadi.',
    'с.слушаюСкрыт': 'Tinglayapman… Yoddan oʻqing — soʻzlar paydo boʻladi.',
    'с.скрыт': 'Matn yashirildi. Mikrofonni bosing va yoddan oʻqing — soʻzlar paydo boʻladi.',
    'с.тишина': 'Uzoq jimlik — mikrofon oʻchirildi.',
    'с.микрофон': 'Mikrofonga ruxsat yoʻq. Ushbu sayt uchun mikrofonga ruxsat bering.',
    'с.сеть': 'Tekshiruv serveri bilan aloqa yoʻq. Internetni tekshiring va yana oʻqing.',
    'с.занят': 'Tekshiruv xizmati band. Bir necha soniyadan keyin urinib koʻring.',
    'с.недоступно': 'Tekshiruv hozir mavjud emas. Keyinroq urinib koʻring.',
    'с.конец': 'Sura oxirigacha oʻqildi.',
    ии: 'SI tanishi — faqat soʻzlar; xato qilishi mumkin va ustozning oʻrnini bosmaydi.',
    'согласие.заголовок': 'Ovoz bilan tekshirib oʻqishdan oldin',
    'согласие.сервер': 'Siz oʻqiyotganingizda yozuv bir necha soniyalik boʻlaklarda Qozogʻistondagi AI Ustaz serveriga yuboriladi va tanilgandan soʻng darhol oʻchiriladi.',
    'согласие.никому': 'Biz yozuvlarni saqlamaymiz va hech kimga bermaymiz. Faqat soʻzlar taniladi — tajvidsiz.',
    'согласие.да': 'Tushunarli, oʻqish',
    'согласие.нет': 'Hozir emas',
  },
  en: {
    микрофон: 'Recite aloud — the microphone follows the words',
    микрофонСтоп: 'Turn off the microphone',
    глазСкрыть: 'Hide the text — recite from memory',
    глазПоказать: 'Show the text',
    'с.слушаю': 'Listening… Recite — the words you read are highlighted.',
    'с.слушаюСкрыт': 'Listening… Recite from memory — the words appear.',
    'с.скрыт': 'The text is hidden. Tap the microphone and recite from memory — the words will appear.',
    'с.тишина': 'It was quiet for a long time — the microphone is off.',
    'с.микрофон': 'No access to the microphone. Allow the microphone for this site.',
    'с.сеть': 'No connection to the check server. Check your internet and recite again.',
    'с.занят': 'The check service is busy. Try again in a few seconds.',
    'с.недоступно': 'The check is unavailable right now. Try again later.',
    'с.конец': 'The surah has been recited to the end.',
    ии: 'AI recognition — words only; it can make mistakes and does not replace an ustaz.',
    'согласие.заголовок': 'Before reciting with a voice check',
    'согласие.сервер': 'While you recite, the recording goes in pieces of a few seconds to the AI Ustaz server in Kazakhstan and is deleted right after recognition.',
    'согласие.никому': 'We do not store recordings and do not share them with anyone. Only the words are recognised — no tajweed.',
    'согласие.да': 'Got it, read',
    'согласие.нет': 'Not now',
  },
}, 'screens/quran/ReadAlongSheet');

export function useТекстыСлежения() {
  return useСловарь(СЛОВАРЬ);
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
      <Pressable accessibilityLabel={т('согласие.нет')} onPress={отказаться} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.3)' }} {...((ВЕБ ? { tabIndex: -1 } : {}) as object)} />
      <View
        testID="сура-лист-слежения"
        {...((ВЕБ ? { role: 'dialog', 'aria-modal': true, 'aria-label': т('согласие.заголовок') } : {}) as object)}
        pointerEvents="box-none"
        style={{ position: 'absolute', left: 0, right: 0, bottom: 0, top: '8%', justifyContent: 'flex-end', alignItems: 'center' }}
      >
        <View style={{ width: '100%', maxWidth: ШИРИНА_КОЛОНКИ, backgroundColor: цвет.фон, borderTopLeftRadius: радиус.l, borderTopRightRadius: радиус.l, borderWidth: 1, borderBottomWidth: 0, borderColor: цвет.граница, maxHeight: '100%' }}>
          <ScrollView contentContainerStyle={{ padding: отступ.l, gap: отступ.m, paddingBottom: ВЕБ ? ('calc(24px + env(safe-area-inset-bottom))' as unknown as number) : 24 }}>
            {!прогресс.предупреждениеПоказано ? <ПредупреждениеИИИзКонтента testID="сура-слежение-предупреждение" /> : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: отступ.s }}>
              <Значок имя="замок" размер={20} цвет={цвет.акцент} толщина={2} />
              <Текст вид="подзаголовок" стиль={{ flex: 1 }}>
                {т('согласие.заголовок')}
              </Текст>
            </View>
            <Текст>{т('согласие.сервер')}</Текст>
            <Текст>{т('согласие.никому')}</Текст>
            <Текст вид="мелкий">{т('ии')}</Текст>
            <View style={{ gap: отступ.s, marginTop: отступ.s }}>
              <Кнопка
                надпись={т('согласие.да')}
                приНажатии={() => {
                  if (!прогресс.предупреждениеПоказано) изменить((п) => ({ ...п, предупреждениеПоказано: true }));
                  согласиться();
                }}
                testID="сура-слежение-да"
              />
              <Кнопка надпись={т('согласие.нет')} вид="тихая" приНажатии={отказаться} testID="сура-слежение-нет" />
            </View>
          </ScrollView>
        </View>
      </View>
    </>
  );
}
