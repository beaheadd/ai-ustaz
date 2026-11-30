/**
 * О проекте: что такое AI Ustaz; что уже есть и что дальше; бесплатно, ради Аллаха (финансирует бизнес владельца), без
 * рекламы, трекинга и продажи данных; помощник, а не замена устаза — ИИ может ошибаться, без иджазы и фетв; линия ДУМК
 * (ханафитский мазхаб, матуридитская акыда), чтение Хафс от ‘Асыма; ИИ-предупреждение QML (всегда доступно здесь —
 * правило 12); приватность; материалы проверяет устаз; версия уроков; обратная связь; удаление локального прогресса;
 * ссылка на лицензии.
 * Владелец 30.11.2026: «Обнови информацию о проекте. Уже много изменений было. Приложение уже делаем, через 2 недели
 * будет. Коран добавили.» — карточка «Это прототип» убрана (тексты 'главная.прототип.*' — тоже), «Что есть и что дальше»
 * (components/info/Roadmap.tsx) — по фактам; приватность — вход по желанию, проверка голосом на своём сервере только по
 * «Проверить» с удалением после разбора; обратная связь — «Нашли ошибку?» / «Сообщить об ошибке». Плашки «Черновик» у
 * материалов остаются. «Разработано в Казахстане» — только здесь (правило 6). kk, uz и ar/tr/id/ur — черновик.
 *
 * Контракт: ПропсыЭкрана<'оПроекте'>.
 * Вид (дизайн-система 19.11.2026): шапка-«герой» с эмблемой AI Ustaz (фонарь-шырақ, без лица) и тремя
 * обещаниями; разделы — карточки со значком; настройки «Язык и тема»; ссылки — строки списка.
 * «Что уже есть и что дальше» — здесь (перенесено с главной 19.11.2026; карточки «Это прототип» с 30.11.2026 нет).
 * testID: экран-о-проекте, о-проекте-шапка, о-проекте-что-будет, о-проекте-бесплатно,
 *         о-проекте-приватность, о-проекте-оформление,
 *         версия-контента, предупреждение-ии, удалить-прогресс, о-проекте-лицензии, о-проекте-как.
 * Обязательная строка: казахские тексты — черновик для редактора-носителя ('оПроекте.казахский').
 * Обратная связь — пока лично через владельца: без форм, почты в коде и сбора данных.
 */
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import версияКонтента from '@content/version.json';
import {
  Карточка,
  Кнопка,
  ОрнаментПолоса,
  Плашка,
  ПереключательТемы,
  ПереключательЯзыка,
  СтрокаСписка,
  Текст,
  Значок,
  ЭмблемаУстаза,
  Экран,
  type ВидКарточки,
  type ИмяЗначка,
} from '../components';
import { ПредупреждениеИИИзКонтента, Пункты, ЧтоЕстьЧтоБудет } from '../components/info';
import type { ВерсияКонтента, СтатусКонтента } from '../content/types';
import { useНавигация } from '../engine/navigation';
import { useПрогресс } from '../engine/progress';
import type { ПропсыЭкрана } from '../engine/routes';
import { создатьСловарь, useПеревод, useСловарь } from '../i18n';
import { useТема } from '../theme';

const ВЕРСИЯ = версияКонтента as ВерсияКонтента;

const СЛОВАРЬ = создатьСловарь({
  ru: {
    девиз: 'ИИ-наставник по исламу. Начинаем с правильного чтения Корана',
    обещание1: 'Бесплатно',
    обещание2: 'Без рекламы',
    обещание3: 'Данные не продаём',
    оформление: 'Язык и тема',
    плашкаЧерновик: 'Черновик — проверяет устаз',
    оформлениеПояснение: 'Настройки хранятся только на этом устройстве.',
    чтоЭто: 'Что такое AI Ustaz',
    чтоЭтоТекст: 'Бесплатное приложение — ИИ-наставник по исламу. Главное — правильное чтение Корана: уроки таджвида по методике «Муаллим сани» Ахмадхади Максуди (буквы → слоги → слова → суры) и проверка чтения голосом. Рядом — то, что нужно каждый день: время намаза, Коран, зикры и дуа, хадисы.',
    бесплатно: 'Бесплатно, ради Аллаха',
    бесплатно1: 'Без подписок, платных функций и покупок.',
    бесплатно2: 'Проект полностью финансирует бизнес владельца.',
    бесплатно3: 'Без рекламы и рекламного трекинга. Своя анонимная статистика — без имени и телефона, выключается в «Ещё».',
    бесплатно4: 'Данные пользователей не продаются и не передаются третьим лицам.',
    помощник: 'Помощник, а не устаз',
    помощник1: 'AI Ustaz помогает между занятиями, но ИИ может ошибаться и не заменяет живого устаза: Коран передаётся устно, от учителя к ученику.',
    помощник2: 'Не выдаёт иджазу, статус хафиза или «засчитанный хатм».',
    помощник3: 'Не выносит фетв. Личные вопросы фикха — к имаму мечети или в духовное управление мусульман вашей страны.',
    линия: 'Линия',
    линия1: 'Ханафитский мазхаб и матуридитская акыда.',
    разработано: 'Разработано в Казахстане.',
    линия2: 'Чтение — Хафс от ‘Асыма (через аш-Шатибийю). Допустимые варианты чтения не считаем ошибкой.',
    линия3: 'Текст Корана — только дословно из проверенной базы Tanzil Uthmani v1.1. Коран звучит только в записях чтецов — без синтеза голоса.',
    линияШрифт: 'Шрифт: KFGQPC Hafs (Комплекс короля Фахда); подстройка знаков для шрифта — только при показе.',
    линия4: 'Объяснения ошибок — только из базы правил и шаблонов AI Ustaz (сейчас черновик, её проверяет устаз). Не уверен — не ругаем.',
    приватность: 'Приватность',
    приватность1: 'Вход — по желанию: чтобы прогресс был на всех ваших устройствах. Приложение отправляет данные только на свой сервер в Казахстане: анонимную статистику (какие экраны открывали и сколько времени, страна и город — без имени и телефона; выключается в «Ещё»), вопрос к AI Ustaz — без истории переписки и, если вы включили уведомления, подписку без координат. Данные никому не передаём и не продаём.',
    приватность2: 'Запись голоса — только по вашему нажатию. На наш сервер она уходит, только когда вы нажмёте «Проверить», и удаляется сразу после разбора.',
    приватность3: 'Без входа прогресс хранится только на этом устройстве: пройденные уроки, результаты, даты занятий и настройки.',
    приватность4: 'Разрешение на микрофон браузер даёт всему сайту. После занятия его можно отключить в настройках сайта (значок замка в адресной строке).',
    черновик: 'Материалы проверяет устаз',
    черновикТекст: 'Уроки, объяснения ошибок, переводы и другие религиозные тексты проверяет устаз. Пока проверка не закончена, у материала стоит плашка «Черновик».',
    связь: 'Обратная связь',
    связьТекст: 'Нашли ошибку в тексте, переводе или времени намаза — нажмите «Нашли ошибку?» на главной или «Сообщить об ошибке» в «Ещё». Мы быстро исправляем.',
    данные: 'Ваши данные на этом устройстве',
    'статус.черновик': 'черновик',
    'статус.проверен-устазом': 'проверено устазом',
    'статус.подписан-советом': 'подписано советом',
    как: 'Как AI Ustaz объясняет ошибку',
    лицензии: 'Лицензии и источники',
  },
  kk: {
    девиз: 'Ислам бойынша ЖИ-тәлімгер. Құранды дұрыс оқудан бастаймыз',
    обещание1: 'Тегін',
    обещание2: 'Жарнамасыз',
    обещание3: 'Деректерді сатпаймыз',
    оформление: 'Тіл және тақырып',
    плашкаЧерновик: 'Жоба — ұстаз тексеріп жатыр',
    оформлениеПояснение: 'Баптаулар тек осы құрылғыда сақталады.',
    чтоЭто: 'AI Ustaz деген не',
    чтоЭтоТекст: 'Тегін қосымша — ислам бойынша ЖИ-тәлімгер. Ең бастысы — Құранды дұрыс оқу: Ахмадхади Мақсұдидің «Муғаллим сани» әдістемесі бойынша тәжуид сабақтары (әріптер → буындар → сөздер → сүрелер) және оқуды дауыспен тексеру. Қасында — күнделікті керегі: намаз уақыты, Құран, зікірлер мен дұғалар, хадистер.',
    бесплатно: 'Тегін, Алла разылығы үшін',
    бесплатно1: 'Жазылымсыз, ақылы функцияларсыз және сатып алуларсыз.',
    бесплатно2: 'Жобаны толығымен иесінің бизнесі қаржыландырады.',
    бесплатно3: 'Жарнамасыз және жарнамалық бақылаусыз. Өз жасырын статистикамыз — атыңызсыз және телефонсыз, «Тағы» бөлімінде өшіріледі.',
    бесплатно4: 'Пайдаланушылардың деректері сатылмайды және үшінші тұлғаларға берілмейді.',
    помощник: 'Көмекші, ұстаз емес',
    помощник1: 'AI Ustaz сабақ арасында көмектеседі, бірақ ЖИ қателесуі мүмкін және тірі ұстаздың орнын баспайды: Құран ұстаздан шәкіртке ауызша беріледі.',
    помощник2: 'Ижаза, хафиз мәртебесін немесе «есептелген хатым» бермейді.',
    помощник3: 'Пәтуа бермейді. Жеке фиқһ сұрақтары — мешіт имамына немесе еліңіздің мұсылмандар діни басқармасына.',
    линия: 'Бағыт',
    линия1: 'Ханафи мазхабы және матуриди ақидасы.',
    разработано: 'Қазақстанда әзірленген.',
    линия2: 'Оқу — Хафс ‘Асым риуаяты (аш-Шатиби жолымен). Рұқсат етілген оқу нұсқаларын қате деп санамаймыз.',
    линия3: 'Құран мәтіні — тек тексерілген Tanzil Uthmani v1.1 базасынан, сөзбе-сөз. Құран тек қарилердің жазбаларында естіледі — дауыс синтезінсіз.',
    линияШрифт: 'Қаріп: KFGQPC Hafs (Фаһд патша кешені); белгілерді қаріпке бейімдеу — тек көрсеткенде.',
    линия4: 'Қателердің түсіндірмесі — тек AI Ustaz ережелері мен үлгілерінің базасынан (әзірге жоба, оны ұстаз тексереді). Сенімді болмасақ — ұрыспаймыз.',
    приватность: 'Құпиялылық',
    приватность1: 'Кіру — қалауыңыз бойынша: үлгерім барлық құрылғыңызда болуы үшін. Қосымша деректерді тек Қазақстандағы өз серверіне жібереді: жасырын статистика (қай беттер ашылды және қанша уақыт, ел мен қала — атыңызсыз және телефонсыз; «Тағы» бөлімінде өшіріледі), AI Ustaz-қа сұрақ — хат алмасу тарихынсыз және хабарландыруды қоссаңыз — координатсыз жазылым. Деректерді ешкімге бермейміз және сатпаймыз.',
    приватность2: 'Дауыс тек сіз басқанда жазылады. Біздің серверге ол тек «Тексеру» батырмасын басқанда жіберіледі және талдаудан кейін бірден өшіріледі.',
    приватность3: 'Кірусіз үлгерім тек осы құрылғыда сақталады: өтілген сабақтар, нәтижелер, сабақ күндері және баптаулар.',
    приватность4: 'Браузер микрофонға рұқсатты бүкіл сайтқа береді. Сабақтан кейін оны сайт баптауларынан өшіруге болады (мекенжай жолындағы құлып белгісі).',
    черновик: 'Материалдарды ұстаз тексереді',
    черновикТекст: 'Сабақтарды, қателердің түсіндірмесін, аудармаларды және басқа діни мәтіндерді ұстаз тексереді. Тексеру аяқталғанша материалда «Жоба» белгісі тұрады.',
    связь: 'Кері байланыс',
    связьТекст: 'Мәтінде, аудармада немесе намаз уақытында қате таптыңыз ба — басты беттегі «Қате таптыңыз ба?» немесе «Тағы» бөліміндегі «Қате туралы хабарлау» батырмасын басыңыз. Біз тез түзетеміз.',
    данные: 'Осы құрылғыдағы деректеріңіз',
    'статус.черновик': 'жоба',
    'статус.проверен-устазом': 'ұстаз тексерген',
    'статус.подписан-советом': 'кеңес бекіткен',
    как: 'AI Ustaz қатені қалай түсіндіреді',
    лицензии: 'Лицензиялар мен дереккөздер',
  },
  uz: {
    девиз: 'Islom boʻyicha SI-murabbiy. Qurʼonni toʻgʻri oʻqishdan boshlaymiz',
    обещание1: 'Bepul',
    обещание2: 'Reklamasiz',
    обещание3: 'Maʼlumotlarni sotmaymiz',
    оформление: 'Til va mavzu',
    плашкаЧерновик: 'Qoralama — ustoz tekshiryapti',
    оформлениеПояснение: 'Sozlamalar faqat shu qurilmada saqlanadi.',
    чтоЭто: 'AI Ustaz nima',
    чтоЭтоТекст: 'Bepul ilova — islom boʻyicha SI-murabbiy. Eng asosiysi — Qurʼonni toʻgʻri oʻqish: Ahmadhodiy Maqsudiyning «Muallimi soniy» uslubi boʻyicha tajvid darslari (harflar → boʻgʻinlar → soʻzlar → suralar) va oʻqishni ovoz bilan tekshirish. Yonida — har kuni kerak boʻladiganlar: namoz vaqti, Qurʼon, zikrlar va duolar, hadislar.',
    бесплатно: 'Bepul, Alloh roziligi uchun',
    бесплатно1: 'Obunalar, pullik funksiyalar va xaridlarsiz.',
    бесплатно2: 'Loyihani toʻliq egasining biznesi moliyalashtiradi.',
    бесплатно3: 'Reklama va reklama kuzatuvisiz. Oʻz anonim statistikamiz — ism va telefonsiz, «Yana» boʻlimida oʻchiriladi.',
    бесплатно4: 'Foydalanuvchilar maʼlumotlari sotilmaydi va uchinchi shaxslarga berilmaydi.',
    помощник: 'Ustoz emas, yordamchi',
    помощник1: 'AI Ustaz mashgʻulotlar orasida yordam beradi, lekin SI xato qilishi mumkin va tirik ustozning oʻrnini bosmaydi: Qurʼon ogʻzaki, ustozdan shogirdga oʻtadi.',
    помощник2: 'Ijoza, hofizlik maqomi yoki «hisobga olingan xatm» bermaydi.',
    помощник3: 'Fatvo chiqarmaydi. Shaxsiy fiqh savollari — masjid imomiga yoki mamlakatingiz musulmonlari diniy idorasiga.',
    линия: 'Yoʻnalish',
    линия1: 'Hanafiy mazhabi va moturidiy aqidasi.',
    разработано: 'Qozogʻistonda ishlab chiqilgan.',
    линия2: 'Qiroat — Osimdan Hafs rivoyati (ash-Shotibiya orqali). Joiz qiroat variantlarini xato deb hisoblamaymiz.',
    линия3: 'Qurʼon matni — faqat tekshirilgan Tanzil Uthmani v1.1 bazasidan, aynan. Qurʼon faqat qorilar yozuvlarida yangraydi — ovoz sintezisiz.',
    линияШрифт: 'Shrift: KFGQPC Hafs (Qirol Fahd majmuasi); belgilarni shriftga moslash — faqat koʻrsatishda.',
    линия4: 'Xatolarni tushuntirish — faqat AI Ustaz qoidalar va andozalar bazasidan (hozir qoralama, uni ustoz tekshiryapti). Ishonch boʻlmasa — tanbeh bermaymiz.',
    приватность: 'Maxfiylik',
    приватность1: 'Kirish — xohishingizga koʻra: natijalaringiz barcha qurilmalaringizda boʻlishi uchun. Ilova maʼlumotlarni faqat Qozogʻistondagi oʻz serveriga yuboradi: anonim statistika (qaysi sahifalar ochilgani va qancha vaqt, mamlakat va shahar — ism va telefonsiz; «Yana» boʻlimida oʻchiriladi), AI Ustazga savol — yozishmalar tarixisiz va bildirishnomalarni yoqsangiz — koordinatalarsiz obuna. Maʼlumotlarni hech kimga bermaymiz va sotmaymiz.',
    приватность2: 'Ovoz faqat siz bosganingizda yoziladi. U serverimizga faqat «Tekshirish»ni bosganingizda yuboriladi va tahlildan soʻng darhol oʻchiriladi.',
    приватность3: 'Kirishsiz natijalar faqat shu qurilmada saqlanadi: oʻtilgan darslar, natijalar, mashgʻulot sanalari va sozlamalar.',
    приватность4: 'Mikrofonga ruxsatni brauzer butun saytga beradi. Mashgʻulotdan keyin uni sayt sozlamalarida oʻchirib qoʻyish mumkin (manzil satridagi qulf belgisi).',
    черновик: 'Materiallarni ustoz tekshiradi',
    черновикТекст: 'Darslar, xatolar tushuntirishi, tarjimalar va boshqa diniy matnlarni ustoz tekshiradi. Tekshiruv tugaguncha materialda «Qoralama» yozuvi turadi.',
    связь: 'Fikr-mulohaza',
    связьТекст: 'Matnda, tarjimada yoki namoz vaqtida xato topdingizmi — bosh sahifadagi «Xato topdingizmi?» yoki «Yana» boʻlimidagi «Xato haqida xabar berish» tugmasini bosing. Tez tuzatamiz.',
    данные: 'Shu qurilmadagi maʼlumotlaringiz',
    'статус.черновик': 'qoralama',
    'статус.проверен-устазом': 'ustoz tekshirgan',
    'статус.подписан-советом': 'kengash imzolagan',
    как: 'AI Ustaz xatoni qanday tushuntiradi',
    лицензии: 'Litsenziyalar va manbalar',
  },
  en: {
    девиз: 'An AI mentor in Islam. We start with correct Quran reading',
    обещание1: 'Free',
    обещание2: 'No ads',
    обещание3: 'We never sell data',
    оформление: 'Language and theme',
    плашкаЧерновик: 'Draft — under review by an ustaz',
    оформлениеПояснение: 'Settings are stored only on this device.',
    чтоЭто: 'What AI Ustaz is',
    чтоЭтоТекст: 'A free app — an AI mentor in Islam. At its heart is correct Quran reading: tajweed lessons by the “Muallim Sani” method of Ahmadhadi Maksudi (letters → syllables → words → surahs) and a voice check of your reading. Alongside — what you need every day: prayer times, the Quran, dhikr and duas, hadith.',
    бесплатно: 'Free, for the sake of Allah',
    бесплатно1: 'No subscriptions, paid features or purchases.',
    бесплатно2: "The project is fully funded by the owner's business.",
    бесплатно3: 'No ads and no ad tracking. Our own anonymous statistics — no name or phone; can be turned off in “More”.',
    бесплатно4: 'User data is not sold and not shared with third parties.',
    помощник: 'A helper, not an ustaz',
    помощник1: 'AI Ustaz helps between classes, but AI can make mistakes and does not replace a living ustaz: the Quran is passed on orally, from teacher to student.',
    помощник2: 'It does not grant ijazah, hafiz status or a “completed khatm”.',
    помощник3: "It does not issue fatwas. Personal fiqh questions — to your mosque's imam or the Muslim religious authority of your country.",
    линия: 'Approach',
    линия1: 'The Hanafi madhhab and Maturidi aqidah.',
    разработано: 'Developed in Kazakhstan.',
    линия2: "Recitation — Hafs from 'Asim (via ash-Shatibiyyah). Acceptable recitation variants are not counted as mistakes.",
    линия3: "Quran text — only verbatim from the verified Tanzil Uthmani v1.1 database. The Quran is heard only in reciters' recordings — no synthesised voice.",
    линияШрифт: 'Font: KFGQPC Hafs (King Fahd Complex); marks are adapted for the font only on display.',
    линия4: 'Explanations of mistakes — only from the AI Ustaz base of rules and templates (a draft for now, an ustaz is reviewing it). Not sure — no scolding.',
    приватность: 'Privacy',
    приватность1: 'Sign-in is optional — so your progress is on all your devices. The app sends data only to its own server in Kazakhstan: anonymous statistics (which screens were opened and for how long, country and city — no name or phone; can be turned off in “More”), a question to AI Ustaz — without the chat history and, if you turned on notifications, a subscription without coordinates. We never share or sell data.',
    приватность2: 'Voice is recorded only when you tap. It goes to our server only when you press “Check”, and is deleted right after analysis.',
    приватность3: 'Without sign-in, progress is stored only on this device: completed lessons, results, study dates and settings.',
    приватность4: 'The browser gives microphone permission to the whole site. After the lesson you can turn it off in the site settings (the lock icon in the address bar).',
    черновик: 'An ustaz reviews the materials',
    черновикТекст: 'Lessons, explanations of mistakes, translations and other religious texts are reviewed by an ustaz. Until the review is finished, the material shows a “Draft” label.',
    связь: 'Feedback',
    связьТекст: 'Found a mistake in a text, translation or prayer time? Tap “Found a mistake?” on the home screen or “Report a mistake” in “More”. We fix things quickly.',
    данные: 'Your data on this device',
    'статус.черновик': 'draft',
    'статус.проверен-устазом': 'reviewed by an ustaz',
    'статус.подписан-советом': 'signed off by the council',
    как: 'How AI Ustaz explains a mistake',
    лицензии: 'Licenses and sources',
  },
}, 'screens/AboutScreen');

/** Раздел «О проекте»: карточка с заголовком и значком в изумрудной плитке. */
function Раздел({ значок, заголовок, вид, testID, children }: { значок?: ИмяЗначка; заголовок: string; вид?: ВидКарточки; testID?: string; children?: ReactNode }) {
  const { цвет, отступ, радиус } = useТема();
  return (
    <Карточка вид={вид} testID={testID}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: отступ.m }}>
        {значок ? (
          <View
            style={{ width: 36, height: 36, borderRadius: радиус.m, alignItems: 'center', justifyContent: 'center', backgroundColor: вид === 'акцент' ? цвет.поверхность : цвет.поверхностьАкцент }}
          >
            <Значок имя={значок} размер={20} цвет={цвет.акцент} />
          </View>
        ) : null}
        <Текст вид="подзаголовок" accessibilityRole="header" стиль={{ flex: 1 }}>
          {заголовок}
        </Текст>
      </View>
      {children}
    </Карточка>
  );
}

export function ОПроекте(_: ПропсыЭкрана<'оПроекте'>) {
  const { t } = useПеревод();
  const т = useСловарь(СЛОВАРЬ);
  const { перейти } = useНавигация();
  const { сбросить } = useПрогресс();
  const { отступ, цвет } = useТема();
  const [удалено, установитьУдалено] = useState(false);
  const статус = т(`статус.${ВЕРСИЯ.статус as СтатусКонтента}`);

  return (
    <Экран заголовок={t('экран.оПроекте')} testID="экран-о-проекте">
      <Карточка вид="герой" testID="о-проекте-шапка">
        <View style={{ alignItems: 'center', gap: отступ.s }}>
          <ЭмблемаУстаза размер={120} вариант="полный" />
          <Текст вид="заголовок" стиль={{ textAlign: 'center' }}>
            AI Ustaz
          </Текст>
          <Текст стиль={{ textAlign: 'center' }} цвет={цвет.геройВторой}>
            {т('девиз')}
          </Текст>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: отступ.xs, paddingTop: отступ.xs }}>
            <Плашка вид="инфо" значок="галочка" надпись={т('обещание1')} />
            <Плашка вид="инфо" значок="галочка" надпись={т('обещание2')} />
            <Плашка вид="инфо" значок="замок" надпись={т('обещание3')} />
          </View>
        </View>
      </Карточка>

      <Раздел значок="инфо" заголовок={т('чтоЭто')}>
        <Текст>{т('чтоЭтоТекст')}</Текст>
      </Раздел>

      <ЧтоЕстьЧтоБудет testID="о-проекте-что-будет" />

      <Раздел значок="галочка" вид="акцент" заголовок={т('бесплатно')} testID="о-проекте-бесплатно">
        <Пункты пункты={[т('бесплатно1'), т('бесплатно2'), т('бесплатно3'), т('бесплатно4')]} />
      </Раздел>

      <Раздел значок="урок" заголовок={т('помощник')}>
        <Пункты пункты={[т('помощник1'), т('помощник2'), т('помощник3')]} />
      </Раздел>

      <ПредупреждениеИИИзКонтента />

      <Раздел значок="коран" заголовок={т('линия')}>
        {/* Шрифт Корана (владелец 28.11.2026): одна строка — шрифт и подстройка знаков только при показе. */}
        <Пункты пункты={[т('линия1'), т('линия2'), т('линия3'), т('линияШрифт'), т('линия4')]} />
      </Раздел>

      <Раздел значок="замок" заголовок={т('приватность')} testID="о-проекте-приватность">
        <Пункты пункты={[т('приватность1'), т('приватность2'), т('приватность3'), т('приватность4')]} />
      </Раздел>

      <Раздел вид="песок" заголовок={т('черновик')}>
        <Плашка вид="черновик" значок="урок" надпись={ВЕРСИЯ.статус === 'черновик' ? т('плашкаЧерновик') : статус} />
        <Текст>{т('черновикТекст')}</Текст>
        <Текст testID="версия-контента">{t('оПроекте.версияКонтента', { версия: ВЕРСИЯ.версия, статус })}</Текст>
        <Текст>{t('оПроекте.казахский')}</Текст>
      </Раздел>

      <Раздел значок="тема" заголовок={т('оформление')} testID="о-проекте-оформление">
        <ПереключательЯзыка />
        <ПереключательТемы />
        <Текст вид="мелкий">{т('оформлениеПояснение')}</Текст>
      </Раздел>

      <Раздел заголовок={т('связь')}>
        <Текст>{т('связьТекст')}</Текст>
        {/* Владелец 28.11.2026: «разработка из Казахстана — в разделе о приложении» (только здесь). */}
        <Текст testID="о-проекте-разработано">{т('разработано')}</Текст>
      </Раздел>

      <Раздел заголовок={т('данные')}>
        <Кнопка
          надпись={t('оПроекте.удалитьДанные')}
          вид="вторичная"
          значок="удалить"
          приНажатии={() => {
            сбросить();
            установитьУдалено(true);
          }}
          testID="удалить-прогресс"
        />
        {удалено ? (
          <Текст вид="второй" accessibilityLiveRegion="polite">
            {t('оПроекте.данныеУдалены')}
          </Текст>
        ) : null}
      </Раздел>

      <ОрнаментПолоса />

      <View style={{ gap: отступ.s }}>
        <СтрокаСписка заголовок={т('как')} значок="нукта" приНажатии={() => перейти('какОбъясняем')} testID="о-проекте-как" />
        <СтрокаСписка заголовок={т('лицензии')} значок="инфо" приНажатии={() => перейти('лицензии')} testID="о-проекте-лицензии" />
      </View>
    </Экран>
  );
}
