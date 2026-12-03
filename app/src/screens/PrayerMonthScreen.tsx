/**
 * Экран «Месяц» (#/prayer/month, #/prayer/month?n=ГГГГММ): время намаза на каждый день месяца и печать.
 *
 * Владелец 02.12.2026: «Да делай месячную таблицу!» — самое частое пожелание в отзывах Sajda («верните месячную
 * таблицу», печать). Вход — строка «Таблица на месяц» под таблицей недели экрана «Время намаза» (testID намаз-месяц).
 *
 * Контракт: ПропсыЭкрана<'месяцНамаза'> — { номер?: ГГГГММ } (нет или неверный — текущий месяц в поясе места). Свой ленивый чанк
 *   PrayerMonthScreen (screens/lazy.ts): главный чанк и чанк «Времени намаза» не растут (check-dist — свой бюджет).
 * - Данные: prayer/month.ts месяцНамаза → prayer/official.ts временаМеста — та же функция, что у карточки и недели, то же
 *   округление и пояс (чч_мм(мс, место.пояс)), поэтому таблица и экран дня не расходятся. КЗ/УЗ — официальная таблица
 *   года, уже лежащая на телефоне (officialStore.ts таблицаОфициальная); экран НЕ просит таблиц у сервера (владелец
 *   спрашивал о нагрузке — новых запросов ноль). Нет таблицы (следующий год, batr.kz, шафиитский аср) — расчёт тем же
 *   методом и подпись «Расчёт по методу …». Пришла таблица (карточка главной) — перерисовка (useВерсияОфициальных).
 * - Шапка: ‹ месяц › (значки отражаются в RTL), город, откуда время — нейтрально, как карточка дня
 *   (владелец 28.11.2026: «По официальным данным вашей страны · обновлено …» / «Расчёт по официальному ведомству вашей
 *   страны (±1 мин)»; другие страны — «Расчёт по методу …»), правило асра, пояс места. Полностью («По данным ДУМК ·
 *   обновлено …», «Расчёт по методу ДУМК (±1 мин)») — в карточке «Как считаем» внизу.
 * - Таблица (role table/row/columnheader/rowheader/cell): дата и день недели, шесть
 *   времён (13 px — минимум шкалы). Сегодня — фон акцентМягкий, aria-current="date", прокрутка к нему при открытии
 *   (block 'nearest'); пятница — день недели акцентом и тонкий фон. С 360 px влезает без прокрутки вбок (ru, kk, ar);
 *   уже — вбок прокручивается только таблица, не страница.
 * - «Печать» (только веб, где есть window.print): <div id="aiustaz-print"> — настоящая <table> вне дерева React,
 *   видна только при печати (@media print: всё остальное в <body> скрыто, A4, чёрно-белая, город, месяц, источник
 *   (кратко, как шапка), «aiustaz.pro»); работает и Ctrl+P. Нативно (нет печати) кнопки нет.
 * - «Как считаем»: откуда время — полностью (ведомство) и что для таблицы ничего не скачивается. Плашки «Черновик» нет:
 *   времена те же, что у карточки дня (утверждена владельцем 28.11.2026). Фетв и слов о действительности нет.
 * - Хиджры НЕТ: решение владельца в prayer/day.ts — «хиджру не показываем (до дат ДУМК)» (ведущий 02.12.2026).
 * testID: экран-месяц, месяц-пред, месяц-след, месяц-название, месяц-город, месяц-источник, месяц-расчёт,
 *   месяц-аср, месяц-печать, месяц-текущий, месяц-таблица, месяц-<ГГГГ-ММ-ДД>, месяц-<день>-<ключ>,
 *   месяц-как, месяц-как-источник, месяц-как-расчёт.
 * Строки — 9 языков здесь же (ar/tr/id/ur/bn — в чанке экрана, не в lang-*.json); kk, uz и др. — черновики.
 */
import { memo, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, ScrollView, View } from 'react-native';
import { Карточка, Кнопка, Текст, Значок, Экран, useПрокрутка } from '../components';
import { useНавигация } from '../engine/navigation';
import type { ПропсыЭкрана } from '../engine/routes';
import { создатьСловарь, useПеревод, useСловарь, справаНалево, type Язык } from '../i18n';
import { НАЗВАНИЯ, деньРК, короткийДень, подписьСмещения, смещениеПояса, чч_мм } from '../prayer/day';
import { useЧасы } from '../prayer/hooks';
import { методСтраны, подписьАсра, подписьМетода } from '../prayer/methods';
import { месяцДня, месяцИзЧисла, месяцНамаза, названиеМесяца, сдвигМесяца, числоМесяца, type МесяцНамаза as ДанныеМесяца } from '../prayer/month';
import { подписьОфициального } from '../prayer/official';
import { таблицаОфициальная, useВерсияОфициальных } from '../prayer/officialStore';
import { названиеМеста } from '../prayer/places';
import { useМазхаб, useМестоНамаза } from '../prayer/store';
import { КЛЮЧИ_ВРЕМЁН } from '../prayer/times';
import { useТема } from '../theme';

const СЛОВАРЬ = создатьСловарь({
  ru: {
    заголовок: 'Таблица на месяц',
    пред: 'Предыдущий месяц',
    след: 'Следующий месяц',
    кТекущему: 'К текущему месяцу',
    печать: 'Печать',
    дата: 'Дата',
    сегодня: 'сегодня',
    пятница: 'пятница',
    пояс: 'Время — по месту ({смещение}), 24 часа.',
    какСчитаем: 'Как считаем',
    пояснение:
      'Время в таблице — то же, что на экране «Время намаза»: из официальной таблицы, уже сохранённой на телефоне, а без неё — расчёт на телефоне тем же методом. Для таблицы ничего не скачивается.',
    полярные: 'В дни с «—» солнце не садится или не встаёт — время не посчитать. Сверяйтесь с мечетью.',
    таблица: 'Время намаза на месяц: {месяц}',
  },
  kk: {
    заголовок: 'Айлық кесте',
    пред: 'Алдыңғы ай',
    след: 'Келесі ай',
    кТекущему: 'Ағымдағы айға',
    печать: 'Басып шығару',
    дата: 'Күні',
    сегодня: 'бүгін',
    пятница: 'жұма',
    пояс: 'Уақыт — жергілікті ({смещение}), 24 сағат.',
    какСчитаем: 'Қалай есептейміз',
    пояснение:
      'Кестедегі уақыт «Намаз уақыты» экранындағымен бірдей: телефонда сақталған ресми кестеден, ал ол жоқ болса — телефонда сол әдіспен есептеледі. Кесте үшін ештеңе жүктелмейді.',
    полярные: '«—» белгісі бар күндері күн батпайды немесе шықпайды — уақытты есептеу мүмкін емес. Мешітпен салыстырыңыз.',
    таблица: 'Айлық намаз уақыты: {месяц}',
  },
  uz: {
    заголовок: 'Oylik jadval',
    пред: 'Oldingi oy',
    след: 'Keyingi oy',
    кТекущему: 'Joriy oyga',
    печать: 'Chop etish',
    дата: 'Sana',
    сегодня: 'bugun',
    пятница: 'juma',
    пояс: 'Vaqt — joyga koʻra ({смещение}), 24 soatlik.',
    какСчитаем: 'Qanday hisoblaymiz',
    пояснение:
      'Jadvaldagi vaqt «Namoz vaqti» ekranidagi bilan bir xil: telefonda saqlangan rasmiy jadvaldan, u boʻlmasa — telefonda xuddi shu usul bilan hisoblanadi. Jadval uchun hech narsa yuklab olinmaydi.',
    полярные: '«—» belgili kunlarda quyosh botmaydi yoki chiqmaydi — vaqtni hisoblab boʻlmaydi. Masjid bilan solishtiring.',
    таблица: 'Bir oylik namoz vaqti: {месяц}',
  },
  en: {
    заголовок: 'Monthly timetable',
    пред: 'Previous month',
    след: 'Next month',
    кТекущему: 'Back to this month',
    печать: 'Print',
    дата: 'Date',
    сегодня: 'today',
    пятница: 'Friday',
    пояс: 'Local time of the place ({смещение}), 24-hour clock.',
    какСчитаем: 'How we calculate',
    пояснение:
      'The times in the table are the same as on the “Prayer times” screen: from the official table already saved on this phone, or, without it, calculated on the phone by the same method. Nothing is downloaded for the table.',
    полярные: 'On days marked “—” the sun does not set or rise, so the time cannot be calculated. Follow your mosque.',
    таблица: 'Prayer times for the month: {месяц}',
  },
  ar: {
    заголовок: 'جدول الشهر',
    пред: 'الشهر السابق',
    след: 'الشهر التالي',
    кТекущему: 'إلى الشهر الحالي',
    печать: 'طباعة',
    дата: 'التاريخ',
    сегодня: 'اليوم',
    пятница: 'الجمعة',
    пояс: 'التوقيت المحلي للمكان ({смещение})، بنظام 24 ساعة.',
    какСчитаем: 'كيف نحسب',
    пояснение:
      'المواقيت في الجدول هي نفسها في شاشة «مواقيت الصلاة»: من الجدول الرسمي المحفوظ على هذا الهاتف، وإن لم يوجد فتُحسب على الهاتف بالطريقة نفسها. لا يُنزَّل شيء من أجل الجدول.',
    полярные: 'في الأيام المعلَّمة بـ «—» لا تغرب الشمس أو لا تشرق، فلا يمكن حساب الوقت. راجع المسجد.',
    таблица: 'مواقيت الصلاة للشهر: {месяц}',
  },
  tr: {
    заголовок: 'Aylık vakitler',
    пред: 'Önceki ay',
    след: 'Sonraki ay',
    кТекущему: 'Bu aya dön',
    печать: 'Yazdır',
    дата: 'Tarih',
    сегодня: 'bugün',
    пятница: 'Cuma',
    пояс: 'Yerin yerel saati ({смещение}), 24 saat düzeninde.',
    какСчитаем: 'Nasıl hesaplıyoruz',
    пояснение:
      'Tablodaki vakitler “Namaz vakitleri” ekranındakilerle aynıdır: bu telefonda kayıtlı resmî tablodan, o yoksa telefonda aynı yöntemle hesaplanır. Tablo için hiçbir şey indirilmez.',
    полярные: '“—” işaretli günlerde güneş batmaz ya da doğmaz; vakit hesaplanamaz. Caminize danışın.',
    таблица: 'Aylık namaz vakitleri: {месяц}',
  },
  id: {
    заголовок: 'Jadwal bulanan',
    пред: 'Bulan sebelumnya',
    след: 'Bulan berikutnya',
    кТекущему: 'Ke bulan ini',
    печать: 'Cetak',
    дата: 'Tanggal',
    сегодня: 'hari ini',
    пятница: 'Jumat',
    пояс: 'Waktu setempat ({смещение}), format 24 jam.',
    какСчитаем: 'Cara kami menghitung',
    пояснение:
      'Waktu di tabel sama dengan di layar “Waktu salat”: dari tabel resmi yang sudah tersimpan di ponsel ini, atau jika tidak ada — dihitung di ponsel dengan metode yang sama. Tidak ada yang diunduh untuk tabel ini.',
    полярные: 'Pada hari bertanda “—” matahari tidak terbenam atau tidak terbit, sehingga waktu tidak dapat dihitung. Ikuti masjid Anda.',
    таблица: 'Jadwal salat sebulan: {месяц}',
  },
  ur: {
    заголовок: 'ماہانہ جدول',
    пред: 'پچھلا مہینہ',
    след: 'اگلا مہینہ',
    кТекущему: 'موجودہ مہینے پر',
    печать: 'پرنٹ',
    дата: 'تاریخ',
    сегодня: 'آج',
    пятница: 'جمعہ',
    пояс: 'مقام کا مقامی وقت ({смещение})، 24 گھنٹے کی گھڑی۔',
    какСчитаем: 'ہم حساب کیسے کرتے ہیں',
    пояснение:
      'جدول میں اوقات وہی ہیں جو «نماز کے اوقات» کی اسکرین پر ہیں: اس فون پر محفوظ سرکاری جدول سے، اور اس کے بغیر — فون پر اسی طریقے سے حساب۔ جدول کے لیے کچھ ڈاؤن لوڈ نہیں ہوتا۔',
    полярные: '«—» والے دنوں میں سورج غروب یا طلوع نہیں ہوتا، اس لیے وقت کا حساب ممکن نہیں۔ مسجد سے رجوع کریں۔',
    таблица: 'مہینے کے نماز کے اوقات: {месяц}',
  },
  bn: {
    заголовок: 'মাসিক সময়সূচি',
    пред: 'আগের মাস',
    след: 'পরের মাস',
    кТекущему: 'এই মাসে ফিরুন',
    печать: 'প্রিন্ট',
    дата: 'তারিখ',
    сегодня: 'আজ',
    пятница: 'শুক্রবার',
    пояс: 'স্থানের স্থানীয় সময় ({смещение}), 24-ঘণ্টার ঘড়ি।',
    какСчитаем: 'আমরা কীভাবে হিসাব করি',
    пояснение:
      'সারণির সময় “নামাজের সময়” স্ক্রিনের মতোই: এই ফোনে সংরক্ষিত সরকারি সারণি থেকে, না থাকলে — ফোনেই একই পদ্ধতিতে হিসাব। সারণির জন্য কিছু ডাউনলোড হয় না।',
    полярные: '“—” চিহ্নিত দিনে সূর্য অস্ত যায় না বা ওঠে না, তাই সময় হিসাব করা যায় না। মসজিদের সঙ্গে মিলিয়ে নিন।',
    таблица: 'মাসের নামাজের সময়: {месяц}',
  },
}, 'screens/PrayerMonthScreen');

type Т = (ключ: keyof (typeof СЛОВАРЬ)['ru'], параметры?: Record<string, string | number>) => string;

/** Печать есть только в браузере (и в приложении Google Play — это Chrome). Нативно — нет: кнопку не показываем. */
const можноПечатать = () => Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.print === 'function';

/** Строки источника месяца: таблица ведомства и/или расчёт (январь без таблицы нового года — только расчёт). */
/**
 * Откуда время: официальная таблица и/или расчёт (если часть дней посчитана на телефоне — обе строки).
 * кратко — без имени ведомства (владелец 28.11.2026: «в интерфейсе — нейтрально… ведомство — на экране „Как считаем“»):
 * шапка и печать — кратко, как карточка дня; полное имя (ДУМК, УМУз) — в карточке «Как считаем» этого же экрана.
 */
function строкиИсточника(данные: ДанныеМесяца, страна: string, язык: Язык, кратко: boolean): { официально: string | null; расчёт: string | null } {
  const о = данные.официальный;
  return {
    официально: о ? подписьОфициального(о.src, о.обновлено, язык, { кратко }) : null,
    расчёт: данные.расчётом > 0 ? подписьМетода(методСтраны(страна), язык, { кратко }) : null,
  };
}


export function МесяцНамаза({ параметры }: ПропсыЭкрана<'месяцНамаза'>) {
  const { язык } = useПеревод();
  const т = useСловарь(СЛОВАРЬ);
  const { обновитьПараметры } = useНавигация();
  const { цвет, отступ, радиус } = useТема();
  const { место } = useМестоНамаза();
  const { мазхаб } = useМазхаб();
  const версия = useВерсияОфициальных(); // таблица пришла (карточка главной) — перерисовать; сами не просим
  const сегодня = useЧасы((мс) => деньРК(мс, место.пояс));
  const текущий = месяцДня(сегодня);
  const месяц = месяцИзЧисла(параметры.номер) ?? текущий;

  const данные = useMemo(
    () => месяцНамаза(место, месяц, мазхаб, таблицаОфициальная),
    // версия — пришла официальная таблица
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [место, месяц, мазхаб, версия],
  );
  const источник = строкиИсточника(данные, место.страна, язык, true);
  const источникПолно = строкиИсточника(данные, место.страна, язык, false);
  const город = названиеМеста(место, язык);
  const имяМесяца = названиеМесяца(месяц, язык);
  const пояс = т('пояс', { смещение: подписьСмещения(смещениеПояса(место.пояс, Date.parse(`${месяц}-15T12:00:00Z`))) });
  const печать = можноПечатать();
  const перейтиК = (м: string) => обновитьПараметры('месяцНамаза', { номер: числоМесяца(м) });

  // Печатная копия (веб): настоящая <table> вне React, видна только при печати (@media print) — и для Ctrl+P.
  useEffect(() => {
    if (!печать) return;
    обновитьПечать({ данные, язык, т, город, имяМесяца, источник, аср: подписьАсра(мазхаб, язык), пояс, часовой: место.пояс });
  });
  useEffect(() => (печать ? убратьПечать : undefined), [печать]);

  const кнопкаМесяца = (куда: -1 | 1) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={т(куда < 0 ? 'пред' : 'след')}
      testID={куда < 0 ? 'месяц-пред' : 'месяц-след'}
      onPress={() => перейтиК(сдвигМесяца(месяц, куда))}
      hitSlop={4}
      style={({ pressed }) => ({ width: 48, height: 48, borderRadius: радиус.l, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? цвет.акцентМягкий : цвет.поверхность, borderWidth: 1, borderColor: цвет.граница })}
    >
      <Значок имя={куда < 0 ? 'назад' : 'вперёд'} размер={22} цвет={цвет.акцент} толщина={2} />
    </Pressable>
  );

  return (
    <Экран заголовок={т('заголовок')} testID="экран-месяц">
      <View style={{ gap: отступ.s }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: отступ.s }}>
          {кнопкаМесяца(-1)}
          <View style={{ flex: 1, alignItems: 'center' }}>
            <Текст вид="подзаголовок" accessibilityRole="header" стиль={{ textAlign: 'center' }} testID="месяц-название">
              {имяМесяца}
            </Текст>
          </View>
          {кнопкаМесяца(1)}
        </View>
        <View style={{ gap: 2 }}>
          <Текст стиль={{ fontWeight: '600' }} testID="месяц-город">
            {город}
          </Текст>
          {источник.официально ? (
            <Текст вид="мелкий" testID="месяц-источник">
              {источник.официально}
            </Текст>
          ) : null}
          {источник.расчёт ? (
            <Текст вид="мелкий" testID="месяц-расчёт">
              {источник.расчёт}
            </Текст>
          ) : null}
          <Текст вид="мелкий" testID="месяц-аср">
            {подписьАсра(мазхаб, язык)}
          </Текст>
          <Текст вид="мелкий" цвет={цвет.текстВторой}>
            {пояс}
          </Текст>
        </View>
        {печать || месяц !== текущий ? (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: отступ.s }}>
            {печать ? <Кнопка вид="вторичная" растянуть={false} надпись={т('печать')} приНажатии={() => window.print()} testID="месяц-печать" /> : null}
            {месяц !== текущий ? <Кнопка вид="тихая" растянуть={false} надпись={т('кТекущему')} приНажатии={() => перейтиК(текущий)} testID="месяц-текущий" /> : null}
          </View>
        ) : null}
      </View>

      <ТаблицаМесяца данные={данные} сегодня={сегодня} пояс={место.пояс} подпись={т('таблица', { месяц: `${имяМесяца}, ${город}` })} т={т} />

      <Карточка вид="акцент" заголовок={т('какСчитаем')} testID="месяц-как">
        {источникПолно.официально ? <Текст testID="месяц-как-источник">{источникПолно.официально}</Текст> : null}
        {источникПолно.расчёт ? <Текст testID="месяц-как-расчёт">{источникПолно.расчёт}</Текст> : null}
        <Текст>{т('пояснение')}</Текст>
        {данные.строки.some((с) => !с.времена) ? <Текст>{т('полярные')}</Текст> : null}
      </Карточка>
    </Экран>
  );
}

/** Столбец времени не уже этого: «чч:мм» табличными цифрами 13 px ≈ 37 px + промежуток (при 14 px соседние времена
 * сливались: «12:0914:28»). 13 px — минимум шкалы тем (theme/tokens.ts), мельче не делаем: в узком окне таблица
 * прокручивается вбок. */
const МИН_СТОЛБЕЦ = 42;
/** Ячейки таблицы — 13/18 (метка шкалы, обычное начертание). */
const ЯЧЕЙКА = { fontSize: 13, lineHeight: 18 } as const;
/** Число месяца (жирное, 2 цифры) и промежуток до дня недели. */
const ЧИСЛО_ПХ = 21;

/**
 * Таблица месяца. Строка — день; столбцы — дата (число и день недели), шесть времён по порядку дня. Ширины — как у таблицы недели: столбец не уже
 * МИН_СТОЛБЕЦ и самого длинного слова заголовка (скрытый замер тем же шрифтом), дата — по самому длинному дню недели
 * языка; остаток делится поровну. Таблица — во всю ширину колонки (ширина свитка — onLayout); не влезает (окно < 360 px,
 * длинные дни недели) — вбок прокручивается только таблица (ScrollView), а не страница. С 360 px (колонка 328) влезает.
 */
const ТаблицаМесяца = memo(function ТаблицаМесяца({ данные, сегодня, пояс, подпись, т }: { данные: ДанныеМесяца; сегодня: string; пояс: string; подпись: string; т: Т }) {
  const { язык } = useПеревод();
  const { цвет, отступ, радиус } = useТема();
  const { к } = useПрокрутка();
  const мин = МИН_СТОЛБЕЦ;
  const мелко = ЯЧЕЙКА;
  const строкаСегодня = useRef<ComponentRef<typeof View>>(null);
  const блокY = useRef<number | null>(null);
  const [строкаY, установитьСтрокуY] = useState<number | null>(null);
  const [ширинаСвитка, установитьШиринуСвитка] = useState(0);
  const [слова, установитьСлова] = useState<Partial<Record<string, number>>>({});
  const естьСегодня = данные.строки.some((с) => с.день === сегодня);

  // Сегодня — в поле зрения при открытии месяца (block 'nearest': если строка уже видна, страница не прыгает):
  // веб — scrollIntoView (и вбок), нативно — по onLayout.
  useEffect(() => {
    if (!естьСегодня || Platform.OS !== 'web') return;
    const узел = строкаСегодня.current as unknown as HTMLElement | null;
    узел?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }, [естьСегодня, данные.месяц]);
  useEffect(() => {
    if (Platform.OS === 'web' || строкаY === null || блокY.current === null) return;
    к(блокY.current + строкаY - 160);
  }, [строкаY, к]);

  const стильЗаголовка = { textAlign: 'center' as const };
  const длинноеСлово = (кл: (typeof КЛЮЧИ_ВРЕМЁН)[number]) => НАЗВАНИЯ[кл][язык].split(' ').reduce((а, б) => (б.length > а.length ? б : а), '');
  const дниНедели = useMemo(() => Array.from({ length: 7 }, (_, i) => короткийДень(`2026-11-${String(i + 1).padStart(2, '0')}`, язык).деньНедели), [язык]);
  const основа = (кл: (typeof КЛЮЧИ_ВРЕМЁН)[number]) => Math.max(мин, Math.ceil((слова[кл] ?? 0) + 4));
  const ширинаДаты = Math.max(42, Math.ceil(ЧИСЛО_ПХ + (слова.день ?? 0) + 8));
  const ширинаМин = ширинаДаты + КЛЮЧИ_ВРЕМЁН.reduce((с, кл) => с + основа(кл), 0) + 2;
  const столбецДаты = { width: ширинаДаты, paddingStart: отступ.xs, justifyContent: 'center' as const, paddingVertical: 6 };
  const столбец = (кл: (typeof КЛЮЧИ_ВРЕМЁН)[number]) => ({ flexGrow: 1, flexShrink: 1, flexBasis: основа(кл), minWidth: мин, alignItems: 'center' as const, justifyContent: 'center' as const, paddingVertical: 6 });

  return (
    <View onLayout={(е) => (блокY.current = е.nativeEvent.layout.y)}>
      {/* Скрытый замер: самое длинное слово заголовка каждого времени и самый длинный день недели — тем же шрифтом. */}
      <View aria-hidden style={{ position: 'absolute', left: 0, top: 0, opacity: 0, flexDirection: 'row', pointerEvents: 'none' }}>
        {[...КЛЮЧИ_ВРЕМЁН.map((кл) => [кл, длинноеСлово(кл)] as const), ...дниНедели.map((д, i) => ['день' + i, д] as const)].map(([ключ, текст]) => (
          <Текст
            key={ключ + язык}
            вид="метка"
            numberOfLines={1}
            onLayout={(е) => {
              const ш = е.nativeEvent.layout.width;
              const к_ = ключ.startsWith('день') ? 'день' : ключ;
              установитьСлова((с) => {
                if (к_ === 'день' && (с.день ?? 0) >= ш) return с;
                return Math.abs((с[к_] ?? 0) - ш) < 0.5 ? с : { ...с, [к_]: ш };
              });
            }}
          >
            {текст}
          </Текст>
        ))}
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={ширинаМин > ширинаСвитка}
        onLayout={(е) => установитьШиринуСвитка(е.nativeEvent.layout.width)}
        testID="месяц-прокрутка"
      >
        <View
          role="table"
          aria-label={подпись}
          testID="месяц-таблица"
          style={{ width: Math.max(ширинаМин, ширинаСвитка), borderRadius: радиус.l, borderWidth: 1, borderColor: цвет.граница, backgroundColor: цвет.поверхность, overflow: 'hidden' }}
        >
          <View role="row" style={{ flexDirection: 'row', backgroundColor: цвет.поверхностьВторая }}>
            <View role="columnheader" style={столбецДаты}>
              <Текст вид="метка" numberOfLines={1}>
                {т('дата')}
              </Текст>
            </View>
            {КЛЮЧИ_ВРЕМЁН.map((кл) => (
              <View key={кл} role="columnheader" style={[столбец(кл), { paddingHorizontal: 1 }]}>
                <Текст вид="метка" numberOfLines={2} цвет={кл === 'sunrise' ? цвет.текстВторой : цвет.текст} стиль={стильЗаголовка} testID={'месяц-заголовок-' + кл}>
                  {НАЗВАНИЯ[кл][язык]}
                </Текст>
              </View>
            ))}
          </View>
          {данные.строки.map((с) => {
            const этоСегодня = с.день === сегодня;
            const кд = короткийДень(с.день, язык);
            const метка = [этоСегодня ? т('сегодня') : '', `${кд.деньНедели} ${кд.дата}`, с.пятница ? т('пятница') : ''].filter(Boolean).join(', ');
            const выделить = с.пятница || этоСегодня;
            return (
              <View
                key={с.день}
                ref={этоСегодня ? строкаСегодня : undefined}
                role="row"
                testID={'месяц-' + с.день}
                onLayout={этоСегодня ? (е) => установитьСтрокуY(е.nativeEvent.layout.y) : undefined}
                {...(этоСегодня && Platform.OS === 'web' ? ({ 'aria-current': 'date' } as object) : null)}
                style={{
                  flexDirection: 'row',
                  borderTopWidth: 1,
                  borderTopColor: цвет.граница,
                  backgroundColor: этоСегодня ? цвет.акцентМягкий : с.пятница ? цвет.поверхностьВторая : 'transparent',
                }}
              >
                <View role="rowheader" aria-label={метка} style={столбецДаты}>
                  <View aria-hidden style={{ flexDirection: 'row', alignItems: 'baseline' }}>
                    <Текст вид="мелкий" табличные стиль={[{ fontWeight: '600', minWidth: ЧИСЛО_ПХ - 3 }, мелко]} цвет={этоСегодня ? цвет.акцент : цвет.текст}>
                      {с.число}
                    </Текст>
                    <Текст вид="метка" numberOfLines={1} стиль={{ fontWeight: выделить ? '600' : '400', marginStart: 3 }} цвет={выделить ? цвет.акцент : цвет.текстВторой}>
                      {кд.деньНедели}
                    </Текст>
                  </View>
                </View>
                {КЛЮЧИ_ВРЕМЁН.map((кл) => (
                  <View key={кл} role="cell" style={столбец(кл)}>
                    <Текст вид="мелкий" табличные стиль={мелко} цвет={кл === 'sunrise' ? цвет.текстВторой : цвет.текст} testID={`месяц-${с.день}-${кл}`}>
                      {с.времена ? чч_мм(с.времена[кл], пояс) : '—'}
                    </Текст>
                  </View>
                ))}
              </View>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
});

// ───────────── печать (веб) ─────────────

const ИД_ПЕЧАТИ = 'aiustaz-print';
const ИД_СТИЛЯ = 'aiustaz-print-css';

/**
 * Печать: A4, чёрно-белая; на бумаге — только #aiustaz-print (всё остальное в <body> скрыто), на экране его не видно.
 * Месяц (до 31 строки + шапка) помещается на одну страницу A4. thead повторяется, если страниц станет больше.
 */
const CSS_ПЕЧАТИ = `@media screen{#${ИД_ПЕЧАТИ}{display:none!important}}
@media print{@page{size:A4 portrait;margin:12mm}
html,body{background:#fff!important;color:#000!important;height:auto!important;overflow:visible!important}
body>*:not(#${ИД_ПЕЧАТИ}){display:none!important}
#${ИД_ПЕЧАТИ}{display:block!important;color:#000;font:9.5pt/1.25 Inter,Arial,"Noto Sans",sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact}
#${ИД_ПЕЧАТИ} h1{font-size:15pt;margin:0 0 1mm}
#${ИД_ПЕЧАТИ} p{margin:0 0 .8mm}
#${ИД_ПЕЧАТИ} .p-brand{float:inline-end;font-weight:600}
#${ИД_ПЕЧАТИ} table{width:100%;border-collapse:collapse;margin:2.5mm 0;font-variant-numeric:tabular-nums}
#${ИД_ПЕЧАТИ} th,#${ИД_ПЕЧАТИ} td{border:.5pt solid #000;padding:.9mm 1.2mm;text-align:center}
#${ИД_ПЕЧАТИ} th{font-weight:600}
#${ИД_ПЕЧАТИ} td:first-child{white-space:nowrap}
#${ИД_ПЕЧАТИ} thead{display:table-header-group}
#${ИД_ПЕЧАТИ} tr{break-inside:avoid}
#${ИД_ПЕЧАТИ} tr.fri td{font-weight:600}
#${ИД_ПЕЧАТИ} .p-note{font-size:8pt}}`;

type ДанныеПечати = {
  данные: ДанныеМесяца;
  язык: Язык;
  т: Т;
  город: string;
  имяМесяца: string;
  источник: { официально: string | null; расчёт: string | null };
  аср: string;
  пояс: string;
  часовой: string;
};

function элемент<K extends keyof HTMLElementTagNameMap>(тег: K, текст?: string, класс?: string): HTMLElementTagNameMap[K] {
  const э = document.createElement(тег);
  if (текст !== undefined) э.textContent = текст;
  if (класс) э.className = класс;
  return э;
}

/** Пересобрать печатную копию (textContent — без разметки из данных). */
function обновитьПечать(п: ДанныеПечати) {
  if (typeof document === 'undefined') return;
  if (!document.getElementById(ИД_СТИЛЯ)) {
    const стиль = элемент('style', CSS_ПЕЧАТИ);
    стиль.id = ИД_СТИЛЯ;
    document.head.appendChild(стиль);
  }
  let корень = document.getElementById(ИД_ПЕЧАТИ);
  if (!корень) {
    корень = элемент('div');
    корень.id = ИД_ПЕЧАТИ;
    document.body.appendChild(корень);
  }
  корень.setAttribute('lang', п.язык);
  корень.setAttribute('dir', справаНалево(п.язык) ? 'rtl' : 'ltr');
  корень.replaceChildren();
  корень.append(
    элемент('div', 'AI Ustaz · aiustaz.pro', 'p-brand'),
    элемент('h1', `${п.город} — ${п.имяМесяца}`),
    элемент('p', [п.источник.официально, п.источник.расчёт, п.аср].filter(Boolean).join(' · ')),
    элемент('p', п.пояс),
  );
  const таблица = элемент('table');
  const шапка = элемент('tr');
  for (const з of [п.т('дата'), ...КЛЮЧИ_ВРЕМЁН.map((кл) => НАЗВАНИЯ[кл][п.язык])]) шапка.append(элемент('th', з));
  const thead = элемент('thead');
  thead.append(шапка);
  const tbody = элемент('tbody');
  п.данные.строки.forEach((с) => {
    const кд = короткийДень(с.день, п.язык);
    const tr = элемент('tr', undefined, с.пятница ? 'fri' : undefined);
    tr.append(
      элемент('td', `${с.число} ${кд.деньНедели}`),
      ...КЛЮЧИ_ВРЕМЁН.map((кл) => элемент('td', с.времена ? чч_мм(с.времена[кл], п.часовой) : '—')),
    );
    tbody.append(tr);
  });
  таблица.append(thead, tbody);
  корень.append(таблица, элемент('p', 'aiustaz.pro', 'p-note'));
}

function убратьПечать() {
  if (typeof document === 'undefined') return;
  document.getElementById(ИД_ПЕЧАТИ)?.remove();
  document.getElementById(ИД_СТИЛЯ)?.remove();
}
