/**
 * Листы зикра и дуа — общие для списка (#/dhikr, #/dua/cat/…) и счётчика (#/dhikr/item?n=): ⓘ «Когда читать и источник»
 * и меню ⋮.
 *
 * Решение владельца 02.12.2026 (по снимкам Sajda, раздел «Зікір»): «в зикрах нужно добавить, когда поступил этот зикр
 * или это дуа… Там есть значок… нажимаешь и появляется информация касательно этого. Что сказал пророк, когда поступил
 * этот зикр. Эту информацию тоже нужно добавить»; меню «⋮» — Бөлісу / Таңдаулыларға қосу / Күндік мақсат 33 / Санақты
 * ноль қылу.
 *
 * Контракт:
 *   <Лист заголовок закрыть testID?>…</Лист> — лист снизу поверх экрана (role="dialog", aria-modal), затемнение и Escape —
 *     закрыть; фокус — на «Закрыть» при открытии. На вебе — position: fixed (внутри области экрана, над нижним меню —
 *     предок с transform; список прокручивается, лист — нет). Modal не берём — он
 *     вынес бы модуль в общий чанк и удлинил главный).
 *   <КнопкаЗначок значок подпись приНажатии отключена? развёрнута? testID /> — круглая кнопка 48 px.
 *   <ЛистИнфо зикр закрыть /> — ⓘ: подпись источника (как раньше: «Коран, 2:255» | «HadeethEnc № …, степень, передали»,
 *     «Хисн аль-муслим» № …); «Когда читать» (поле «время») и сколько раз; примечание («когда и в каком случае» — наш
 *     черновик); плашка «Огласовки ждут проверки устаза» (огласовки_ждут); хадис-основание (источник.hadeethenc) и
 *     хадисы о времени чтения (время_хадисы) — из нашей базы HadeethEnc (dhikr/hadith.ts): номер, заголовок, арабский
 *     текст, перевод на языке интерфейса (kk — русский, tr/id/ur — английский с пометкой языка; нет перевода — только
 *     арабский с пометкой), «Степень: … · по данным HadeethEnc.com», «Передали: …», ссылка «Источник: HadeethEnc.com».
 *     Хадис, скрытый до проверки устазом, — без текста: только степень, такхридж и ссылка. Ничего не генерируем
 *     (правило 2). ar — только арабское (без перевода и примечания).
 *   <МенюЗикра зикр закрыть /> — ⋮: «Поделиться» (системный лист; нет — копируем текст и ссылку, «Скопировано»),
 *     «В избранное» / «Убрать из избранного» (aria-pressed), «Цель на день: n» → 33 · 100 · «По умолчанию (раз)» · своя
 *     (1…1000), «Обнулить счёт» → подтверждение: «Обнулить за сегодня» / «Обнулить всё» / «Отмена».
 *   СЛОВАРЬ_ЛИСТОВ — строки на 8 языках (kk, uz, en, ar, tr, id, ur — черновики для редактора-носителя).
 * testID: зикр-лист, зикр-лист-закрыть; ⓘ: зикр-инфо, зикр-источник, зикр-инфо-время, зикр-инфо-раз,
 *   зикр-инфо-примечание, зикр-инфо-огласовки, зикр-хадис-<id> (-номер, -заголовок, -ar, -перевод, -язык, -нет-перевода,
 *   -скрыт, -степень, -передали, -ссылка, -загрузка, -нет-связи), зикр-инфо-черновик;
 *   ⋮: зикр-меню, зикр-меню-поделиться, зикр-меню-избранное, зикр-меню-цель, зикр-меню-обнулить, зикр-меню-итог,
 *   зикр-цель-<n>, зикр-цель-по-умолчанию, зикр-цель-своя, зикр-цель-своя-ок, зикр-сбросить, зикр-сбросить-всё,
 *   зикр-сброс-отмена, зикр-меню-назад.
 */
import { useEffect, useRef, useState, type ComponentRef, type ComponentType, type ReactNode } from 'react';
import { Linking, Pressable, ScrollView, Text, TextInput, View, type TextProps } from 'react-native';
import { Кнопка, Плашка, Значок, Текст } from '../../components';
import { useХадисыЗикров, type ФайлХадисов, type ХадисЗикра } from '../../dhikr/hadith';
import { переключитьИзбранное, сбросить, задатьЦель, текстЗикра, useСчётЗикров, цельЗикра, ЦЕЛИ, ЦЕЛЬ_МАКС, type Зикр } from '../../dhikr/data';
import { вХэш } from '../../engine/routes';
import { создатьСловарь, useПеревод, useСловарь, type Язык } from '../../i18n';
import { скопировать } from '../../install/browser';
import { АДРЕС_САЙТА } from '../../install/platform';
import { поделиться } from '../../native/iosShell';
import { ШИРИНА_КОЛОНКИ, ШРИФТ_ИНТЕРФЕЙСА, useТема } from '../../theme';
import { АРАБСКИЙ_ВЕБ, СЛОВАРЬ_ЗИКРОВ, ШРИФТ_АРАБСКИЙ_ТЕКСТ, ВЕБ, подписьИсточника } from './common';

export const СЛОВАРЬ_ЛИСТОВ = создатьСловарь({
  ru: {
    инфо: 'Когда читать и источник: {название}',
    меню: 'Действия: {название}',
    закрыть: 'Закрыть',
    когда: 'Когда читать',
    'в.утро': 'утром',
    'в.вечер': 'вечером',
    'в.после-намаза': 'после намаза',
    'в.любое': 'в любое время',
    раз: 'Сколько раз: {n}',
    основание: 'Хадис-основание',
    оВремени: 'Хадис о времени чтения',
    номер: 'HadeethEnc № {id}',
    загрузка: 'Загрузка…',
    нетСвязи: 'Нет связи — хадис не загрузился.',
    повторить: 'Повторить',
    скрыт: 'Текст этого хадиса покажем после проверки устазом. Степень и источник — ниже.',
    нетПеревода: 'Перевода этого хадиса в базе HadeethEnc пока нет — арабский текст.',
    переводRu: 'Перевод HadeethEnc — на русском языке',
    переводEn: 'Перевод HadeethEnc — на английском языке',
    степень: 'Степень: {степень} · по данным HadeethEnc.com',
    передали: 'Передали: {кто}',
    источник: 'Источник: HadeethEnc.com',
    огласовки: 'Огласовки в источнике неполные — ждут проверки устаза',
    примечание: 'Хадисы — дословно из HadeethEnc.com: текст, перевод, степень и источник. ИИ хадисы не пишет и не переводит.',
    поделиться: 'Поделиться',
    вИзбранное: 'В избранное',
    изИзбранного: 'Убрать из избранного',
    цельДня: 'Цель на день: {n}',
    цельЗаголовок: 'Цель на день',
    своя: 'Своя цель',
    свояПодсказка: 'Число от 1 до 1000',
    сохранить: 'Сохранить',
    поУмолчанию: 'По умолчанию ({раз})',
    обнулить: 'Обнулить счёт',
    обнулитьВопрос: 'Обнулить счёт за сегодня? «За всё время» останется.',
    обнулитьДа: 'Обнулить за сегодня',
    обнулитьВсё: 'Обнулить всё, и «за всё время»',
    отмена: 'Отмена',
    назад: 'Назад',
    скопировано: 'Скопировано — можно вставить в сообщение',
    неПоделиться: 'Не удалось поделиться на этом устройстве',
    действия: 'Ваши действия',
    действиеПодпись: '{название}. Сегодня {текущий} из {цель}',
    сейчас: 'Сейчас',
    избран: 'В избранном',
    звездаВ: 'Добавить в избранное: {название}',
    звездаИз: 'Убрать из избранного: {название}',
    плиткаИзбранное: 'Избранное',
    плиткаПодпись: 'Избранное: {n}. Показать только выбранные зикры',
    убрано: '«{название}» — убрано из избранного',
    вернуть: 'Вернуть',
  },
  kk: {
    инфо: 'Қашан оқылады және дереккөз: {название}',
    меню: 'Әрекеттер: {название}',
    закрыть: 'Жабу',
    когда: 'Қашан оқылады',
    'в.утро': 'таңертең',
    'в.вечер': 'кешке',
    'в.после-намаза': 'намаздан кейін',
    'в.любое': 'кез келген уақытта',
    раз: 'Неше рет: {n}',
    основание: 'Негіз болған хадис',
    оВремени: 'Оқу уақыты туралы хадис',
    номер: 'HadeethEnc № {id}',
    загрузка: 'Жүктелуде…',
    нетСвязи: 'Байланыс жоқ — хадис жүктелмеді.',
    повторить: 'Қайталау',
    скрыт: 'Бұл хадистің мәтінін ұстаз тексергеннен кейін көрсетеміз. Дәрежесі мен дереккөзі — төменде.',
    нетПеревода: 'Бұл хадистің HadeethEnc аудармасы әзірге жоқ — арабша мәтін.',
    переводRu: 'HadeethEnc аудармасы — орыс тілінде',
    переводEn: 'HadeethEnc аудармасы — ағылшын тілінде',
    степень: 'Дәрежесі: {степень} · HadeethEnc.com деректері бойынша',
    передали: 'Риуаят еткен: {кто}',
    источник: 'Дереккөз: HadeethEnc.com',
    огласовки: 'Дереккөздегі харакаттар толық емес — ұстаздың тексеруін күтуде',
    примечание: 'Хадистер HadeethEnc.com-нан сөзбе-сөз: мәтін, аударма, дәреже және дереккөз. ЖИ хадис жазбайды және аудармайды.',
    поделиться: 'Бөлісу',
    вИзбранное: 'Таңдаулыларға қосу',
    изИзбранного: 'Таңдаулылардан алып тастау',
    цельДня: 'Күндік мақсат: {n}',
    цельЗаголовок: 'Күндік мақсат',
    своя: 'Өз мақсатым',
    свояПодсказка: '1-ден 1000-ға дейінгі сан',
    сохранить: 'Сақтау',
    поУмолчанию: 'Әдепкі ({раз})',
    обнулить: 'Санақты нөлдеу',
    обнулитьВопрос: 'Бүгінгі санақты нөлдейміз бе? «Барлық уақытта» қалады.',
    обнулитьДа: 'Бүгінгісін нөлдеу',
    обнулитьВсё: 'Бәрін нөлдеу, «барлық уақытта» да',
    отмена: 'Бас тарту',
    назад: 'Артқа',
    скопировано: 'Көшірілді — хабарламаға қоюға болады',
    неПоделиться: 'Бұл құрылғыда бөлісу мүмкін болмады',
    действия: 'Сіздің әрекеттеріңіз',
    действиеПодпись: '{название}. Бүгін {текущий}/{цель}',
    сейчас: 'Қазір',
    избран: 'Таңдаулыларда',
    звездаВ: 'Таңдаулыларға қосу: {название}',
    звездаИз: 'Таңдаулылардан алып тастау: {название}',
    плиткаИзбранное: 'Таңдаулылар',
    плиткаПодпись: 'Таңдаулылар: {n}. Тек таңдалған зікірлерді көрсету',
    убрано: '«{название}» — таңдаулылардан алынды',
    вернуть: 'Қайтару',
  },
  uz: {
    инфо: 'Qachon oʻqiladi va manba: {название}',
    меню: 'Amallar: {название}',
    закрыть: 'Yopish',
    когда: 'Qachon oʻqiladi',
    'в.утро': 'ertalab',
    'в.вечер': 'kechqurun',
    'в.после-намаза': 'namozdan keyin',
    'в.любое': 'istalgan vaqtda',
    раз: 'Necha marta: {n}',
    основание: 'Asos boʻlgan hadis',
    оВремени: 'Oʻqish vaqti haqidagi hadis',
    номер: 'HadeethEnc № {id}',
    загрузка: 'Yuklanmoqda…',
    нетСвязи: 'Aloqa yoʻq — hadis yuklanmadi.',
    повторить: 'Qayta urinish',
    скрыт: 'Bu hadis matnini ustoz tekshirgandan keyin koʻrsatamiz. Darajasi va manbasi — pastda.',
    нетПеревода: 'Bu hadisning HadeethEnc tarjimasi hozircha yoʻq — arabcha matn.',
    переводRu: 'HadeethEnc tarjimasi — rus tilida',
    переводEn: 'HadeethEnc tarjimasi — ingliz tilida',
    степень: 'Darajasi: {степень} · HadeethEnc.com maʼlumotiga koʻra',
    передали: 'Rivoyat qilgan: {кто}',
    источник: 'Manba: HadeethEnc.com',
    огласовки: 'Manbadagi harakatlar toʻliq emas — ustoz tekshiruvini kutmoqda',
    примечание: 'Hadislar HadeethEnc.com dan soʻzma-soʻz: matn, tarjima, daraja va manba. SI hadis yozmaydi va tarjima qilmaydi.',
    поделиться: 'Ulashish',
    вИзбранное: 'Saralanganlarga qoʻshish',
    изИзбранного: 'Saralanganlardan olib tashlash',
    цельДня: 'Kunlik maqsad: {n}',
    цельЗаголовок: 'Kunlik maqsad',
    своя: 'Oʻz maqsadim',
    свояПодсказка: '1 dan 1000 gacha son',
    сохранить: 'Saqlash',
    поУмолчанию: 'Odatiy ({раз})',
    обнулить: 'Sanoqni nolga tushirish',
    обнулитьВопрос: 'Bugungi sanoq nolga tushirilsinmi? «Butun davrda» qoladi.',
    обнулитьДа: 'Bugungisini nolga tushirish',
    обнулитьВсё: 'Hammasini, «butun davrda»ni ham nolga tushirish',
    отмена: 'Bekor qilish',
    назад: 'Orqaga',
    скопировано: 'Nusxalandi — xabarga qoʻyish mumkin',
    неПоделиться: 'Bu qurilmada ulashib boʻlmadi',
    действия: 'Sizning amallaringiz',
    действиеПодпись: '{название}. Bugun {текущий}/{цель}',
    сейчас: 'Hozir',
    избран: 'Saralanganlarda',
    звездаВ: 'Saralanganlarga qoʻshish: {название}',
    звездаИз: 'Saralanganlardan olib tashlash: {название}',
    плиткаИзбранное: 'Saralanganlar',
    плиткаПодпись: 'Saralanganlar: {n}. Faqat tanlangan zikrlarni koʻrsatish',
    убрано: '«{название}» saralanganlardan olindi',
    вернуть: 'Qaytarish',
  },
  en: {
    инфо: 'When to read and source: {название}',
    меню: 'Actions: {название}',
    закрыть: 'Close',
    когда: 'When to read',
    'в.утро': 'in the morning',
    'в.вечер': 'in the evening',
    'в.после-намаза': 'after prayer',
    'в.любое': 'at any time',
    раз: 'How many times: {n}',
    основание: 'Source hadith',
    оВремени: 'Hadith on when to read it',
    номер: 'HadeethEnc No. {id}',
    загрузка: 'Loading…',
    нетСвязи: 'No connection — the hadith did not load.',
    повторить: 'Try again',
    скрыт: 'The text of this hadith will be shown after an ustaz reviews it. Its grade and source are below.',
    нетПеревода: 'HadeethEnc has no translation of this hadith yet — Arabic text.',
    переводRu: 'HadeethEnc translation — in Russian',
    переводEn: 'HadeethEnc translation — in English',
    степень: 'Grade: {степень} · according to HadeethEnc.com',
    передали: 'Reported by: {кто}',
    источник: 'Source: HadeethEnc.com',
    огласовки: 'The vowel marks in the source are incomplete — awaiting review by an ustaz',
    примечание: 'Hadiths are word for word from HadeethEnc.com: text, translation, grade and source. AI does not write or translate hadiths.',
    поделиться: 'Share',
    вИзбранное: 'Add to favourites',
    изИзбранного: 'Remove from favourites',
    цельДня: 'Daily goal: {n}',
    цельЗаголовок: 'Daily goal',
    своя: 'Custom goal',
    свояПодсказка: 'A number from 1 to 1000',
    сохранить: 'Save',
    поУмолчанию: 'Default ({раз})',
    обнулить: 'Reset count',
    обнулитьВопрос: "Reset today's count? “All time” stays.",
    обнулитьДа: 'Reset today',
    обнулитьВсё: 'Reset everything, including “all time”',
    отмена: 'Cancel',
    назад: 'Back',
    скопировано: 'Copied — you can paste it into a message',
    неПоделиться: 'Could not share on this device',
    действия: 'Your activity',
    действиеПодпись: '{название}. Today {текущий} of {цель}',
    сейчас: 'Now',
    избран: 'In favourites',
    звездаВ: 'Add to favourites: {название}',
    звездаИз: 'Remove from favourites: {название}',
    плиткаИзбранное: 'Favourites',
    плиткаПодпись: 'Favourites: {n}. Show only the chosen dhikr',
    убрано: '“{название}” removed from favourites',
    вернуть: 'Undo',
  },
  ar: {
    инфо: 'متى يُقرأ والمصدر: {название}',
    меню: 'إجراءات: {название}',
    закрыть: 'إغلاق',
    когда: 'متى يُقرأ',
    'в.утро': 'صباحًا',
    'в.вечер': 'مساءً',
    'в.после-намаза': 'بعد الصلاة',
    'в.любое': 'في أي وقت',
    раз: 'عدد المرات: {n}',
    основание: 'الحديث الأصل',
    оВремени: 'حديث وقت القراءة',
    номер: 'HadeethEnc رقم {id}',
    загрузка: 'جارٍ التحميل…',
    нетСвязи: 'لا يوجد اتصال — لم يُحمَّل الحديث.',
    повторить: 'أعد المحاولة',
    скрыт: 'سيُعرض نص هذا الحديث بعد مراجعة الأستاذ. الدرجة والمصدر أدناه.',
    нетПеревода: 'لا توجد ترجمة لهذا الحديث في HadeethEnc بعد — النص العربي.',
    переводRu: 'ترجمة HadeethEnc — باللغة الروسية',
    переводEn: 'ترجمة HadeethEnc — باللغة الإنجليزية',
    степень: 'الدرجة: {степень} · حسب HadeethEnc.com',
    передали: 'التخريج: {кто}',
    источник: 'المصدر: HadeethEnc.com',
    огласовки: 'التشكيل في المصدر غير كامل — بانتظار مراجعة الأستاذ',
    примечание: 'الأحاديث حرفيًّا من HadeethEnc.com: النص والدرجة والمصدر. الذكاء الاصطناعي لا يكتب الأحاديث ولا يترجمها.',
    поделиться: 'مشاركة',
    вИзбранное: 'إضافة إلى المفضلة',
    изИзбранного: 'إزالة من المفضلة',
    цельДня: 'هدف اليوم: {n}',
    цельЗаголовок: 'هدف اليوم',
    своя: 'هدف خاص',
    свояПодсказка: 'عدد من 1 إلى 1000',
    сохранить: 'حفظ',
    поУмолчанию: 'الافتراضي ({раз})',
    обнулить: 'تصفير العدّ',
    обнулитьВопрос: 'تصفير عدّ اليوم؟ يبقى «الإجمالي».',
    обнулитьДа: 'تصفير عدّ اليوم',
    обнулитьВсё: 'تصفير الكل مع «الإجمالي»',
    отмена: 'إلغاء',
    назад: 'رجوع',
    скопировано: 'نُسخ — يمكن لصقه في رسالة',
    неПоделиться: 'تعذّرت المشاركة على هذا الجهاز',
    действия: 'نشاطك',
    действиеПодпись: '{название}. اليوم {текущий} من {цель}',
    сейчас: 'الآن',
    избран: 'في المفضلة',
    звездаВ: 'إضافة إلى المفضلة: {название}',
    звездаИз: 'إزالة من المفضلة: {название}',
    плиткаИзбранное: 'المفضلة',
    плиткаПодпись: 'المفضلة: {n}. عرض الأذكار المختارة فقط',
    убрано: 'أُزيل «{название}» من المفضلة',
    вернуть: 'تراجع',
  },
  tr: {
    инфо: 'Ne zaman okunur ve kaynak: {название}',
    меню: 'İşlemler: {название}',
    закрыть: 'Kapat',
    когда: 'Ne zaman okunur',
    'в.утро': 'sabah',
    'в.вечер': 'akşam',
    'в.после-намаза': 'namazdan sonra',
    'в.любое': 'her zaman',
    раз: 'Kaç kez: {n}',
    основание: 'Dayanak hadis',
    оВремени: 'Okuma vaktiyle ilgili hadis',
    номер: 'HadeethEnc No. {id}',
    загрузка: 'Yükleniyor…',
    нетСвязи: 'Bağlantı yok — hadis yüklenmedi.',
    повторить: 'Tekrar dene',
    скрыт: 'Bu hadisin metni hoca kontrol ettikten sonra gösterilecek. Derecesi ve kaynağı aşağıda.',
    нетПеревода: 'Bu hadisin HadeethEnc çevirisi henüz yok — Arapça metin.',
    переводRu: 'HadeethEnc çevirisi — Rusça',
    переводEn: 'HadeethEnc çevirisi — İngilizce',
    степень: 'Derece: {степень} · HadeethEnc.com verilerine göre',
    передали: 'Rivayet: {кто}',
    источник: 'Kaynak: HadeethEnc.com',
    огласовки: 'Kaynaktaki harekeler eksik — hoca kontrolünü bekliyor',
    примечание: "Hadisler HadeethEnc.com'dan aynen alınmıştır: metin, çeviri, derece ve kaynak. Yapay zekâ hadis yazmaz ve çevirmez.",
    поделиться: 'Paylaş',
    вИзбранное: 'Favorilere ekle',
    изИзбранного: 'Favorilerden çıkar',
    цельДня: 'Günlük hedef: {n}',
    цельЗаголовок: 'Günlük hedef',
    своя: 'Kendi hedefiniz',
    свояПодсказка: '1 ile 1000 arası bir sayı',
    сохранить: 'Kaydet',
    поУмолчанию: 'Varsayılan ({раз})',
    обнулить: 'Sayacı sıfırla',
    обнулитьВопрос: 'Bugünkü sayı sıfırlansın mı? “Tüm zamanlar” kalır.',
    обнулитьДа: 'Bugünü sıfırla',
    обнулитьВсё: 'Hepsini sıfırla, “tüm zamanlar” dahil',
    отмена: 'İptal',
    назад: 'Geri',
    скопировано: 'Kopyalandı — mesaja yapıştırabilirsiniz',
    неПоделиться: 'Bu cihazda paylaşılamadı',
    действия: 'Son etkinlikleriniz',
    действиеПодпись: '{название}. Bugün {текущий}/{цель}',
    сейчас: 'Şimdi',
    избран: 'Favorilerde',
    звездаВ: 'Favorilere ekle: {название}',
    звездаИз: 'Favorilerden çıkar: {название}',
    плиткаИзбранное: 'Favoriler',
    плиткаПодпись: 'Favoriler: {n}. Yalnızca seçilen zikirleri göster',
    убрано: '“{название}” favorilerden çıkarıldı',
    вернуть: 'Geri al',
  },
  id: {
    инфо: 'Kapan dibaca dan sumber: {название}',
    меню: 'Tindakan: {название}',
    закрыть: 'Tutup',
    когда: 'Kapan dibaca',
    'в.утро': 'pagi',
    'в.вечер': 'petang',
    'в.после-намаза': 'setelah salat',
    'в.любое': 'kapan saja',
    раз: 'Berapa kali: {n}',
    основание: 'Hadis dasar',
    оВремени: 'Hadis tentang waktu membacanya',
    номер: 'HadeethEnc No. {id}',
    загрузка: 'Memuat…',
    нетСвязи: 'Tidak ada koneksi — hadis tidak termuat.',
    повторить: 'Coba lagi',
    скрыт: 'Teks hadis ini akan ditampilkan setelah diperiksa ustaz. Derajat dan sumbernya di bawah.',
    нетПеревода: 'Terjemahan HadeethEnc untuk hadis ini belum ada — teks Arab.',
    переводRu: 'Terjemahan HadeethEnc — bahasa Rusia',
    переводEn: 'Terjemahan HadeethEnc — bahasa Inggris',
    степень: 'Derajat: {степень} · menurut HadeethEnc.com',
    передали: 'Diriwayatkan: {кто}',
    источник: 'Sumber: HadeethEnc.com',
    огласовки: 'Harakat di sumber belum lengkap — menunggu pemeriksaan ustaz',
    примечание: 'Hadis diambil apa adanya dari HadeethEnc.com: teks, terjemahan, derajat, dan sumber. AI tidak menulis atau menerjemahkan hadis.',
    поделиться: 'Bagikan',
    вИзбранное: 'Tambah ke favorit',
    изИзбранного: 'Hapus dari favorit',
    цельДня: 'Target harian: {n}',
    цельЗаголовок: 'Target harian',
    своя: 'Target sendiri',
    свояПодсказка: 'Angka dari 1 sampai 1000',
    сохранить: 'Simpan',
    поУмолчанию: 'Bawaan ({раз})',
    обнулить: 'Atur ulang hitungan',
    обнулитьВопрос: 'Atur ulang hitungan hari ini? “Sepanjang waktu” tetap.',
    обнулитьДа: 'Atur ulang hari ini',
    обнулитьВсё: 'Atur ulang semua, termasuk “sepanjang waktu”',
    отмена: 'Batal',
    назад: 'Kembali',
    скопировано: 'Disalin — bisa ditempel ke pesan',
    неПоделиться: 'Tidak bisa membagikan di perangkat ini',
    действия: 'Aktivitas Anda',
    действиеПодпись: '{название}. Hari ini {текущий} dari {цель}',
    сейчас: 'Sekarang',
    избран: 'Di favorit',
    звездаВ: 'Tambah ke favorit: {название}',
    звездаИз: 'Hapus dari favorit: {название}',
    плиткаИзбранное: 'Favorit',
    плиткаПодпись: 'Favorit: {n}. Tampilkan hanya zikir pilihan',
    убрано: '“{название}” dihapus dari favorit',
    вернуть: 'Urungkan',
  },
  ur: {
    инфо: 'کب پڑھیں اور ماخذ: {название}',
    меню: 'اختیارات: {название}',
    закрыть: 'بند کریں',
    когда: 'کب پڑھیں',
    'в.утро': 'صبح',
    'в.вечер': 'شام',
    'в.после-намаза': 'نماز کے بعد',
    'в.любое': 'کسی بھی وقت',
    раз: 'کتنی بار: {n}',
    основание: 'بنیادی حدیث',
    оВремени: 'پڑھنے کے وقت کی حدیث',
    номер: 'HadeethEnc نمبر {id}',
    загрузка: 'لوڈ ہو رہا ہے…',
    нетСвязи: 'کنکشن نہیں — حدیث لوڈ نہیں ہوئی۔',
    повторить: 'دوبارہ کوشش کریں',
    скрыт: 'اس حدیث کا متن استاذ کی جانچ کے بعد دکھایا جائے گا۔ درجہ اور ماخذ نیچے ہیں۔',
    нетПеревода: 'اس حدیث کا HadeethEnc ترجمہ ابھی نہیں — عربی متن۔',
    переводRu: 'HadeethEnc ترجمہ — روسی زبان میں',
    переводEn: 'HadeethEnc ترجمہ — انگریزی زبان میں',
    степень: 'درجہ: {степень} · HadeethEnc.com کے مطابق',
    передали: 'روایت: {кто}',
    источник: 'ماخذ: HadeethEnc.com',
    огласовки: 'ماخذ میں اعراب نامکمل ہیں — استاذ کی جانچ کا انتظار',
    примечание: 'احادیث HadeethEnc.com سے لفظ بہ لفظ ہیں: متن، ترجمہ، درجہ اور ماخذ۔ مصنوعی ذہانت حدیث نہیں لکھتی اور نہ ترجمہ کرتی ہے۔',
    поделиться: 'شیئر کریں',
    вИзбранное: 'پسندیدہ میں شامل کریں',
    изИзбранного: 'پسندیدہ سے ہٹائیں',
    цельДня: 'روزانہ ہدف: {n}',
    цельЗаголовок: 'روزانہ ہدف',
    своя: 'اپنا ہدف',
    свояПодсказка: '1 سے 1000 تک کوئی عدد',
    сохранить: 'محفوظ کریں',
    поУмолчанию: 'طے شدہ ({раз})',
    обнулить: 'گنتی صفر کریں',
    обнулитьВопрос: 'آج کی گنتی صفر کریں؟ «کل» باقی رہے گا۔',
    обнулитьДа: 'آج کی گنتی صفر کریں',
    обнулитьВсё: 'سب صفر کریں، «کل» سمیت',
    отмена: 'منسوخ',
    назад: 'واپس',
    скопировано: 'کاپی ہو گیا — پیغام میں چسپاں کر سکتے ہیں',
    неПоделиться: 'اس آلے پر شیئر نہیں ہو سکا',
    действия: 'آپ کی سرگرمی',
    действиеПодпись: '{название}۔ آج {текущий} / {цель}',
    сейчас: 'ابھی',
    избран: 'پسندیدہ میں',
    звездаВ: 'پسندیدہ میں شامل کریں: {название}',
    звездаИз: 'پسندیدہ سے ہٹائیں: {название}',
    плиткаИзбранное: 'پسندیدہ',
    плиткаПодпись: 'پسندیدہ: {n}۔ صرف منتخب اذکار دکھائیں',
    убрано: '«{название}» پسندیدہ سے ہٹا دیا گیا',
    вернуть: 'واپس لائیں',
  },
});

/** Круглая кнопка шапки, строки навигации и карточки (≥ 48 px). */
export function КнопкаЗначок({
  значок,
  подпись,
  приНажатии,
  отключена,
  testID,
  развёрнута,
  размер = 48,
}: {
  значок: string;
  подпись: string;
  приНажатии: () => void;
  отключена?: boolean;
  testID: string;
  развёрнута?: boolean;
  размер?: number;
}) {
  const { цвет } = useТема();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={подпись}
      accessibilityState={{ disabled: !!отключена, ...(развёрнута !== undefined ? { expanded: развёрнута } : null) }}
      {...(ВЕБ ? ({ 'aria-haspopup': развёрнута !== undefined ? 'dialog' : undefined } as object) : null)}
      disabled={отключена}
      onPress={приНажатии}
      testID={testID}
      hitSlop={4}
      style={({ pressed }) => ({ width: размер, height: размер, borderRadius: размер / 2, alignItems: 'center', justifyContent: 'center', opacity: отключена ? 0.35 : 1, backgroundColor: pressed ? цвет.акцентМягкий : 'transparent' })}
    >
      <Значок имя={значок as never} размер={24} цвет={цвет.акцент} />
    </Pressable>
  );
}

/** Лист снизу поверх экрана: затемнение и Escape — закрыть; фокус при открытии — на «Закрыть». */
export function Лист({ заголовок, закрыть, children, testID = 'зикр-лист' }: { заголовок: string; закрыть: () => void; children: ReactNode; testID?: string }) {
  const т = useСловарь(СЛОВАРЬ_ЛИСТОВ);
  const { цвет, отступ, радиус } = useТема();
  const кнопка = useRef<ComponentRef<typeof Pressable>>(null);
  useEffect(() => {
    if (!ВЕБ) return;
    const ф = (е: KeyboardEvent) => {
      if (е.key === 'Escape') закрыть();
    };
    document.addEventListener('keydown', ф);
    return () => document.removeEventListener('keydown', ф);
  }, [закрыть]);
  useEffect(() => {
    // Чтец экрана и клавиатура — сразу внутри листа.
    (кнопка.current as unknown as { focus?: () => void } | null)?.focus?.();
  }, []);
  const содержимое = (
    <View style={{ position: ВЕБ ? ('fixed' as 'absolute') : 'absolute', left: 0, right: 0, top: 0, bottom: 0, zIndex: 50, justifyContent: 'flex-end', alignItems: 'center' }}>
      <Pressable accessibilityLabel={т('закрыть')} onPress={закрыть} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.45)' }} />
      <View
        testID={testID}
        {...(ВЕБ ? ({ role: 'dialog', 'aria-modal': true, 'aria-label': заголовок } as object) : null)}
        style={{ width: '100%', maxWidth: ШИРИНА_КОЛОНКИ, maxHeight: '85%', backgroundColor: цвет.поверхность, borderTopLeftRadius: радиус.xl, borderTopRightRadius: радиус.xl, padding: отступ.l, gap: отступ.m }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: отступ.s }}>
          <Текст вид="подзаголовок" accessibilityRole="header" уровень={2} стиль={{ flex: 1 }}>
            {заголовок}
          </Текст>
          <Pressable
            ref={кнопка}
            accessibilityRole="button"
            accessibilityLabel={т('закрыть')}
            onPress={закрыть}
            testID="зикр-лист-закрыть"
            hitSlop={4}
            style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? цвет.акцентМягкий : 'transparent' })}
          >
            <Значок имя="закрыть" размер={24} цвет={цвет.акцент} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ gap: отступ.s, paddingBottom: отступ.s }}>{children}</ScrollView>
      </View>
    </View>
  );
  return содержимое;
}

/** Звёздочка ☆/★ — одно избранное на зикры и дуа (как пункт меню ⋮). */
export function КнопкаЗвезда({ зикр, размер = 48, testID, приНажатии }: { зикр: Зикр; размер?: number; testID: string; приНажатии?: (зикр: Зикр) => void }) {
  const т = useСловарь(СЛОВАРЬ_ЛИСТОВ);
  const { язык } = useПеревод();
  const { цвет } = useТема();
  const счёт = useСчётЗикров();
  const избран = счёт.избранное.includes(зикр.id);
  const название = текстЗикра(зикр.название, язык);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={т(избран ? 'звездаИз' : 'звездаВ', { название })}
      accessibilityState={{ selected: избран }}
      {...(ВЕБ ? ({ 'aria-pressed': избран } as object) : null)}
      onPress={() => (приНажатии ? приНажатии(зикр) : void переключитьИзбранное(зикр.id))}
      testID={testID}
      hitSlop={4}
      style={({ pressed }) => ({ width: размер, minHeight: размер, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', borderRadius: размер / 2, backgroundColor: pressed ? цвет.акцентМягкий : 'transparent' })}
    >
      <Значок имя={избран ? 'избранноеЕсть' : 'избранное'} размер={26} цвет={избран ? цвет.золотоЗначок : цвет.текстВторой} />
    </Pressable>
  );
}

// ───────────────────────── ⓘ «Когда читать и источник» ─────────────────────────

const ТекстСсылка = Text as unknown as ComponentType<TextProps & { href?: string; hrefAttrs?: { target?: string; rel?: string }; role?: string }>;

/** Внешняя ссылка на страницу хадиса HadeethEnc.com: переход только по нажатию (само приложение туда не ходит — CSP). */
function СсылкаИсточника({ адрес, надпись, testID }: { адрес: string; надпись: string; testID: string }) {
  const { цвет, отступ } = useТема();
  if (!ВЕБ) return <Кнопка вид="вторичная" значок="внешняя" надпись={надпись} приНажатии={() => void Linking.openURL(адрес)} testID={testID} />;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: отступ.xs }}>
      <Значок имя="внешняя" размер={18} цвет={цвет.акцент} />
      <ТекстСсылка
        href={адрес}
        hrefAttrs={{ target: '_blank', rel: 'noopener noreferrer' }}
        role="link"
        testID={testID}
        style={{ fontFamily: ШРИФТ_ИНТЕРФЕЙСА, fontSize: 16, lineHeight: 24, fontWeight: '600', color: цвет.акцент, textDecorationLine: 'underline', flexShrink: 1 }}
      >
        {надпись}
      </ТекстСсылка>
    </View>
  );
}

/** Арабский текст хадиса — как есть, обычным арабским шрифтом (не шрифт Корана), справа налево. */
function АрабскийХадиса({ текст, testID }: { текст: string; testID: string }) {
  const { цвет } = useТема();
  return (
    <Text {...АРАБСКИЙ_ВЕБ} selectable testID={testID} style={{ fontFamily: ШРИФТ_АРАБСКИЙ_ТЕКСТ, fontSize: 20, lineHeight: 36, color: цвет.текст, textAlign: 'right', writingDirection: 'rtl' }}>
      {текст}
    </Text>
  );
}

type СостояниеФайла = ReturnType<typeof useХадисыЗикров>['ar'];

function БлокХадиса({ id, вид, ar, перевод, языкПеревода }: { id: number; вид: 'основание' | 'оВремени'; ar: СостояниеФайла; перевод: СостояниеФайла | null; языкПеревода: 'ru' | 'en' | 'uz' | null }) {
  const т = useСловарь(СЛОВАРЬ_ЛИСТОВ);
  const { язык } = useПеревод();
  const { цвет, отступ, радиус } = useТема();
  const п = `зикр-хадис-${id}`;
  const рамка = { gap: отступ.s, padding: отступ.m, borderRadius: радиус.l, borderWidth: 1, borderColor: цвет.граница, backgroundColor: цвет.фон };
  const шапка = (
    <View style={{ gap: 2 }}>
      <Текст вид="метка" accessibilityRole="header" уровень={3}>
        {т(вид)}
      </Текст>
      <Текст вид="мелкий" цвет={цвет.текстВторой} testID={п + '-номер'}>
        {т('номер', { id })}
      </Текст>
    </View>
  );
  // Перевод ждём только если он нужен (ar — без перевода); его отсутствие в файле — не ошибка (у HadeethEnc его нет).
  const ждём = ar.состояние === 'загрузка' || (перевод !== null && перевод.состояние === 'загрузка');
  const сбой = ar.состояние === 'нет' ? ar : перевод?.состояние === 'нет' ? перевод : null;
  if (ждём || сбой) {
    return (
      <View style={рамка} testID={п}>
        {шапка}
        {сбой ? (
          <View style={{ gap: отступ.s }}>
            <Текст вид="второй" testID={п + '-нет-связи'}>
              {т('нетСвязи')}
            </Текст>
            <Кнопка вид="вторичная" значок="повтор" надпись={т('повторить')} растянуть={false} приНажатии={() => { ar.повторить(); перевод?.повторить(); }} />
          </View>
        ) : (
          <Текст вид="второй" testID={п + '-загрузка'}>
            {т('загрузка')}
          </Текст>
        )}
      </View>
    );
  }
  const х: ХадисЗикра | undefined = ar.состояние === 'есть' ? (ar.данные as ФайлХадисов).хадисы[String(id)] : undefined;
  const хп: ХадисЗикра | undefined = перевод?.состояние === 'есть' ? (перевод.данные as ФайлХадисов).хадисы[String(id)] : undefined;
  if (!х) return null; // номер проверен сборкой и check_content — сюда не попадаем
  const толькоАр = язык === 'ar';
  const сПереводом = !толькоАр && хп && !хп.скрыт ? хп : null;
  const запасной = сПереводом && языкПеревода !== null && языкПеревода !== язык;
  const степень = !толькоАр && хп ? `${х.grade} — ${хп.grade}` : х.grade;
  const кто = !толькоАр && хп ? `${х.attribution} — ${хп.attribution}` : х.attribution;
  return (
    <View style={рамка} testID={п}>
      {шапка}
      {х.скрыт ? (
        <Текст вид="второй" testID={п + '-скрыт'}>
          {т('скрыт')}
        </Текст>
      ) : (
        <>
          {сПереводом?.title ? (
            <Текст стиль={{ fontWeight: '700' }} testID={п + '-заголовок'}>
              {сПереводом.title}
            </Текст>
          ) : null}
          {/* Арабский — той редакции, с которой сделан показанный перевод (HadeethEnc: hadeeth_ar перевода). */}
          <АрабскийХадиса текст={сПереводом?.hadeeth_ar ?? (х.hadeeth as string)} testID={п + '-ar'} />
          {сПереводом ? (
            <>
              {запасной ? (
                <Текст вид="мелкий" цвет={цвет.текстВторой} testID={п + '-язык'}>
                  {т(языкПеревода === 'ru' ? 'переводRu' : 'переводEn')}
                </Текст>
              ) : null}
              <Текст selectable testID={п + '-перевод'} {...(ВЕБ ? ({ lang: языкПеревода === 'uz' ? 'uz-Cyrl' : языкПеревода } as object) : null)}>
                {сПереводом.hadeeth}
              </Текст>
            </>
          ) : толькоАр ? null : (
            <Текст вид="мелкий" цвет={цвет.текстВторой} testID={п + '-нет-перевода'}>
              {т('нетПеревода')}
            </Текст>
          )}
        </>
      )}
      <Текст вид="мелкий" testID={п + '-степень'}>
        {т('степень', { степень })}
      </Текст>
      <Текст вид="мелкий" testID={п + '-передали'}>
        {т('передали', { кто })}
      </Текст>
      <СсылкаИсточника адрес={сПереводом?.link ?? хп?.link ?? х.link} надпись={т('источник')} testID={п + '-ссылка'} />
    </View>
  );
}

/** ⓘ: когда читать, примечание, хадис-основание и хадисы о времени — из нашей базы HadeethEnc; ничего не придумываем. */
export function ЛистИнфо({ зикр, закрыть }: { зикр: Зикр; закрыть: () => void }) {
  const т = useСловарь(СЛОВАРЬ_ЛИСТОВ);
  const тз = useСловарь(СЛОВАРЬ_ЗИКРОВ);
  const { язык } = useПеревод();
  const { цвет, отступ } = useТема();
  const основание = зикр.источник.hadeethenc;
  const ids: { id: number; вид: 'основание' | 'оВремени' }[] = [];
  if (основание) ids.push({ id: основание, вид: 'основание' });
  for (const н of зикр.время_хадисы ?? []) if (!ids.some((и) => и.id === н)) ids.push({ id: н, вид: 'оВремени' });
  const { ar, перевод, языкПеревода } = useХадисыЗикров(язык, ids.length > 0);
  const время = зикр.время.map((в) => т(`в.${в}` as 'в.утро')).join(', ');
  return (
    <Лист заголовок={текстЗикра(зикр.название, язык)} закрыть={закрыть}>
      <View testID="зикр-инфо" style={{ gap: отступ.s }}>
        <Текст testID="зикр-источник">{подписьИсточника(зикр, язык, тз)}</Текст>
        <Текст testID="зикр-инфо-время">
          <Текст стиль={{ fontWeight: '700' }}>{т('когда')}: </Текст>
          {время}
        </Текст>
        <Текст вид="второй" табличные testID="зикр-инфо-раз">
          {т('раз', { n: зикр.раз })}
        </Текст>
        {зикр.примечание && язык !== 'ar' ? (
          <Текст вид="второй" testID="зикр-инфо-примечание">
            {текстЗикра(зикр.примечание, язык)}
          </Текст>
        ) : null}
        {зикр.огласовки_ждут ? (
          <View style={{ alignItems: 'flex-start' }}>
            <Плашка вид="внимание" надпись={т('огласовки')} testID="зикр-инфо-огласовки" />
          </View>
        ) : null}
        {ids.map(({ id, вид }) => (
          <БлокХадиса key={id} id={id} вид={вид} ar={ar} перевод={перевод} языкПеревода={языкПеревода} />
        ))}
        <Текст вид="мелкий" цвет={цвет.текстВторой}>
          {т('примечание')}
        </Текст>
        <View style={{ alignItems: 'flex-start' }}>
          <Плашка вид="черновик" надпись={тз('черновик')} testID="зикр-инфо-черновик" />
        </View>
      </View>
    </Лист>
  );
}

// ───────────────────────── ⋮ меню зикра ─────────────────────────

/** Текст «Поделиться»: название, арабский дословно, произношение и перевод (ar — только арабский), источник, AI Ustaz. */
export function текстПоделиться(зикр: Зикр, язык: Язык, тз: Parameters<typeof подписьИсточника>[2]): string {
  const строки = [текстЗикра(зикр.название, язык), '', ...зикр.ar];
  if (язык !== 'ar') строки.push('', текстЗикра(зикр.произношение, язык), текстЗикра(зикр.перевод, язык));
  строки.push('', подписьИсточника(зикр, язык, тз), 'AI Ustaz');
  return строки.join('\n');
}

export function МенюЗикра({ зикр, закрыть }: { зикр: Зикр; закрыть: () => void }) {
  const т = useСловарь(СЛОВАРЬ_ЛИСТОВ);
  const тз = useСловарь(СЛОВАРЬ_ЗИКРОВ);
  const { язык } = useПеревод();
  const { цвет, отступ, радиус } = useТема();
  const счёт = useСчётЗикров();
  const запись = счёт.счёт[зикр.id];
  const избран = счёт.избранное.includes(зикр.id);
  const цель = цельЗикра(запись, зикр.раз);
  const [вид, установитьВид] = useState<'меню' | 'цель' | 'обнулить'>('меню');
  const [итог, установитьИтог] = useState<'скопировано' | 'неПоделиться' | null>(null);
  const [своя, установитьСвою] = useState('');
  const поле = useRef<ComponentRef<typeof TextInput>>(null);
  const числоСвоей = /^\d{1,4}$/.test(своя.trim()) ? Number(своя.trim()) : NaN;
  const свояГодится = Number.isInteger(числоСвоей) && числоСвоей >= 1 && числоСвоей <= ЦЕЛЬ_МАКС;

  const поделитьсяЗикром = async () => {
    const ссылка = АДРЕС_САЙТА + вХэш({ экран: 'зикр', параметры: { номер: зикр.номер } });
    const текст = текстПоделиться(зикр, язык, тз);
    установитьИтог(null);
    const р = await поделиться({ title: текстЗикра(зикр.название, язык), text: текст, url: ссылка });
    if (р === 'нет') установитьИтог((await скопировать(текст + '\n' + ссылка)) ? 'скопировано' : 'неПоделиться');
  };
  const выбратьЦель = (ц: number | null) => {
    задатьЦель(зикр.id, ц);
    закрыть();
  };
  const вариант = (ц: number | null, надпись: string, testID: string) => {
    const выбран = ц === null ? запись?.цель === undefined : цель === ц;
    return (
      <Pressable
        key={testID}
        accessibilityRole="button"
        accessibilityState={{ selected: выбран }}
        {...(ВЕБ ? ({ 'aria-pressed': выбран } as object) : null)}
        onPress={() => выбратьЦель(ц)}
        testID={testID}
        style={({ pressed }) => ({ minWidth: 64, minHeight: 48, paddingHorizontal: отступ.m, borderRadius: радиус.m, alignItems: 'center', justifyContent: 'center', borderWidth: выбран ? 2 : 1, borderColor: выбран ? цвет.акцент : цвет.границаЭлемента, backgroundColor: pressed ? цвет.акцентМягкий : цвет.поверхность })}
      >
        <Текст табличные стиль={{ fontWeight: '600' }}>
          {надпись}
        </Текст>
      </Pressable>
    );
  };

  return (
    <Лист заголовок={вид === 'цель' ? т('цельЗаголовок') : вид === 'обнулить' ? т('обнулить') : текстЗикра(зикр.название, язык)} закрыть={закрыть}>
      <View testID="зикр-меню" style={{ gap: отступ.s }}>
        {вид === 'меню' ? (
          <>
            <Кнопка вид="вторичная" значок="поделиться" надпись={т('поделиться')} приНажатии={() => void поделитьсяЗикром()} testID="зикр-меню-поделиться" />
            {итог ? (
              <Текст вид="мелкий" accessibilityLiveRegion="polite" testID="зикр-меню-итог">
                {т(итог)}
              </Текст>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: избран }}
              {...(ВЕБ ? ({ 'aria-pressed': избран } as object) : null)}
              onPress={() => переключитьИзбранное(зикр.id)}
              testID="зикр-меню-избранное"
              style={({ pressed }) => ({ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: отступ.s, paddingHorizontal: отступ.m, borderRadius: радиус.m, borderWidth: 1, borderColor: цвет.границаЭлемента, backgroundColor: pressed ? цвет.акцентМягкий : цвет.поверхность })}
            >
              <Значок имя={избран ? 'избранноеЕсть' : 'избранное'} размер={22} цвет={избран ? цвет.золотоЗначок : цвет.акцент} />
              <Текст стиль={{ fontWeight: '600', flex: 1 }}>{т(избран ? 'изИзбранного' : 'вИзбранное')}</Текст>
            </Pressable>
            <Кнопка вид="вторичная" значок="галочка" надпись={т('цельДня', { n: цель })} приНажатии={() => установитьВид('цель')} testID="зикр-меню-цель" />
            <Кнопка вид="тихая" значок="повтор" надпись={т('обнулить')} приНажатии={() => установитьВид('обнулить')} testID="зикр-меню-обнулить" />
          </>
        ) : вид === 'цель' ? (
          <>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: отступ.s }}>
              {ЦЕЛИ.map((ц) => вариант(ц, String(ц), 'зикр-цель-' + ц))}
              {ЦЕЛИ.includes(зикр.раз) ? null : вариант(null, т('поУмолчанию', { раз: зикр.раз }), 'зикр-цель-по-умолчанию')}
            </View>
            <Текст вид="метка" стиль={{ marginTop: отступ.s }}>
              {т('своя')}
            </Текст>
            <View style={{ flexDirection: 'row', gap: отступ.s, alignItems: 'center' }}>
              <TextInput
                ref={поле}
                value={своя}
                onChangeText={(с) => установитьСвою(с.replace(/[^\d]/g, '').slice(0, 4))}
                onSubmitEditing={() => (свояГодится ? выбратьЦель(числоСвоей) : undefined)}
                inputMode="numeric"
                keyboardType="number-pad"
                maxLength={4}
                placeholder={т('свояПодсказка')}
                placeholderTextColor={цвет.текстВторой}
                accessibilityLabel={`${т('своя')}. ${т('свояПодсказка')}`}
                testID="зикр-цель-своя"
                style={{ flex: 1, minWidth: 0, minHeight: 48, paddingHorizontal: отступ.m, borderRadius: радиус.m, borderWidth: 1, borderColor: цвет.границаЭлемента, backgroundColor: цвет.поверхность, color: цвет.текст, fontFamily: ШРИФТ_ИНТЕРФЕЙСА, fontSize: 17 }}
              />
              <Кнопка вид="основная" надпись={т('сохранить')} растянуть={false} отключена={!свояГодится} приНажатии={() => выбратьЦель(числоСвоей)} testID="зикр-цель-своя-ок" />
            </View>
            <Кнопка вид="тихая" значок="назад" надпись={т('назад')} приНажатии={() => установитьВид('меню')} testID="зикр-меню-назад" />
          </>
        ) : (
          <>
            <Текст accessibilityLiveRegion="polite">{т('обнулитьВопрос')}</Текст>
            <Кнопка вид="основная" значок="повтор" надпись={т('обнулитьДа')} приНажатии={() => { сбросить(зикр.id); закрыть(); }} testID="зикр-сбросить" />
            <Кнопка вид="тихая" значок="удалить" надпись={т('обнулитьВсё')} приНажатии={() => { сбросить(зикр.id, true); закрыть(); }} testID="зикр-сбросить-всё" />
            <Кнопка вид="тихая" надпись={т('отмена')} приНажатии={() => установитьВид('меню')} testID="зикр-сброс-отмена" />
          </>
        )}
      </View>
    </Лист>
  );
}
