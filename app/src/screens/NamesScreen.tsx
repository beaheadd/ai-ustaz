/**
 * «99 имён Аллаха» (#/names) и экран одного имени (#/names/item?n=<1…99>) — из «Ещё» и из «Зикров».
 *
 * Решение владельца 29.11.2026: «Нам нужно добавить 99 имён Аллаха … расположили где-то в удобное место». Данные —
 * src/names/data.ts (арабские имена — дословно из «Джами‘ ат-Тирмизи» № 3507, с огласовками источника). Экран —
 * отдельным ленивым чанком (screens/lazy.ts); чанк и данные заранее подгружают «Ещё» и «Зикры» (в простое).
 *
 * Контракт: ПропсыЭкрана<'именаАллаха'> и ПропсыЭкрана<'имяАллаха'> ({ номер } 1…99; нет такого — «Такого имени нет»).
 * - Список: плашка «Черновик» (правило 11: произношение и значения проверяет устаз), «Список — по передаче ат-Тирмизи
 *   (№ 3507)» (без своих оценок хадиса — правило 2), поиск (номер, произношение, значение, арабское без огласовок),
 *   строки «номер · произношение и значение · арабское имя» → #/names/item?n=. Строки — частями (engine/smooth.ts
 *   useПостепенно: владелец 30.11.2026 «Сайт не должен зависать вообще»), пока дорисовывается — aria-busy у «имена-список».
 * - Имя: ‹ n / 99 › (и стрелки ← → клавиатуры) — соседнее имя без новой записи в истории (обновитьПараметры), арабское
 *   крупно, произношение, значение, «Поделиться» (native/iosShell.ts поделиться: лист iPhone-приложения или
 *   navigator.share; нет — копируем текст и пишем «Скопировано»). В тексте «Поделиться» — имя, произношение, значение и
 *   ссылка; текста Корана нет.
 * - Арабское имя — обычным арабским шрифтом системы (как хадисные зикры: это не Коран; screens/dhikr/common.tsx),
 *   lang="ar", dir="rtl". Без звука: синтез арабского и транслитерации запрещён (правило 7), записей кари нет.
 * - ar — только арабские имена (без произношения и значения); tr, id, ur — английские произношение и значение и
 *   «Перевод на ваш язык готовится». Без счётчиков, наград и рейтингов (правило 9).
 * Строки интерфейса на 8 языках — здесь же (чанк ленивый; kk, uz, en, ar, tr, id, ur — черновики для редактора-носителя).
 * testID: экран-имена, имена-черновик, имена-источник, имена-поиск, имена-найдено, имена-ничего, имена-список,
 *   имена-строка-<n> (-ar, -произношение, -значение), имена-загрузка, имена-нет-связи, имена-повторить, имена-нет-файла,
 *   имена-нет-сверки, имена-текст-источника;
 *   экран-имя, имя-пред, имя-позиция, имя-след, имя-черновик, имя-ar, имя-произношение, имя-значение, имя-источник,
 *   имя-поделиться, имя-скопировано, имя-нет, имя-к-списку.
 */
import { memo, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';
import { НАЖАТИЕ_СРАЗУ } from '../components/press';
import { Кнопка, ПереводГотовится, Плашка, Значок, Текст, Экран } from '../components';
import { useНавигация } from '../engine/navigation';
import { useПостепенно } from '../engine/smooth';
import { вХэш, type ПропсыЭкрана } from '../engine/routes';
import { создатьСловарь, этоНовый, useПеревод, useСловарь, type Язык } from '../i18n';
import { АДРЕС_САЙТА } from '../install/platform';
import { скопировать } from '../install/browser';
import { поделиться } from '../native/iosShell';
import { найтиИмена, текстИмени, useИмена, type Имя } from '../names/data';
import type { ПричинаОтказа } from '../quran/data';
import { ШИРИНА_КОЛОНКИ, ШРИФТ_ИНТЕРФЕЙСА, useТема } from '../theme';
import { АРАБСКИЙ_ВЕБ, ШРИФТ_АРАБСКИЙ_ТЕКСТ } from './dhikr/common';

export { загрузитьИмена } from '../names/data';

const ВЕБ = Platform.OS === 'web';

const СЛОВАРЬ = создатьСловарь({
  ru: {
    заголовок: '99 имён Аллаха',
    имя: 'Имя Аллаха',
    черновик: 'Черновик: произношение и значения проверяет устаз',
    источник: 'Список — по передаче ат-Тирмизи (№ 3507)',
    текстИсточника: 'Арабский текст имён — дословно из «Джами‘ ат-Тирмизи» (издание sunnah.com), огласовки — как в источнике.',
    поиск: 'Номер, имя или значение',
    поискПодпись: 'Найти имя',
    найдено: 'Найдено: {н}',
    ничего: 'Ничего не нашлось. Попробуйте номер (1–99) или часть имени.',
    пред: 'Предыдущее имя',
    след: 'Следующее имя',
    позиция: '{n} / {N}',
    поделиться: 'Поделиться',
    скопировано: 'Скопировано — можно вставить в сообщение',
    неПоделиться: 'Не удалось поделиться на этом устройстве',
    нет: 'Такого имени нет.',
    кСписку: 'К списку имён',
    нетСвязи: 'Нет связи — не загрузилось. Проверьте интернет и нажмите «Повторить».',
    повторить: 'Повторить',
    нетФайла: 'Файл не найден — возможно, вышла новая версия. Обновите страницу.',
    нетСверки: 'Файл имён не прошёл сверку — не показываем.',
  },
  kk: {
    заголовок: 'Алланың 99 есімі',
    имя: 'Алланың есімі',
    черновик: 'Жоба: оқылуы мен мағыналарын ұстаз тексеріп жатыр',
    источник: 'Тізім — Тирмизи риуаяты бойынша (№ 3507)',
    текстИсточника: 'Есімдердің арабша мәтіні — «Жәмиғ әт-Тирмизиден» (sunnah.com басылымы) сөзбе-сөз, харакаттары — дереккөздегідей.',
    поиск: 'Нөмір, есім немесе мағына',
    поискПодпись: 'Есімді табу',
    найдено: 'Табылды: {н}',
    ничего: 'Ештеңе табылмады. Нөмірді (1–99) немесе есімнің бір бөлігін жазып көріңіз.',
    пред: 'Алдыңғы есім',
    след: 'Келесі есім',
    позиция: '{n} / {N}',
    поделиться: 'Бөлісу',
    скопировано: 'Көшірілді — хабарламаға қоюға болады',
    неПоделиться: 'Бұл құрылғыда бөлісу мүмкін болмады',
    нет: 'Мұндай есім жоқ.',
    кСписку: 'Есімдер тізіміне',
    нетСвязи: 'Байланыс жоқ — жүктелмеді. Интернетті тексеріп, «Қайталау» түймесін басыңыз.',
    повторить: 'Қайталау',
    нетФайла: 'Файл табылмады — жаңа нұсқа шыққан болуы мүмкін. Бетті жаңартыңыз.',
    нетСверки: 'Есімдер файлы салыстырудан өтпеді — көрсетпейміз.',
  },
  uz: {
    заголовок: 'Allohning 99 ismi',
    имя: 'Allohning ismi',
    черновик: 'Qoralama: oʻqilishi va maʼnolarini ustoz tekshiryapti',
    источник: 'Roʻyxat — Termiziy rivoyati boʻyicha (№ 3507)',
    текстИсточника: 'Ismlarning arabcha matni — «Jomeʼ at-Termiziy»dan (sunnah.com nashri) aynan, harakatlari — manbadagidek.',
    поиск: 'Raqam, ism yoki maʼno',
    поискПодпись: 'Ismni topish',
    найдено: 'Topildi: {н}',
    ничего: 'Hech narsa topilmadi. Raqam (1–99) yoki ismning bir qismini yozib koʻring.',
    пред: 'Oldingi ism',
    след: 'Keyingi ism',
    позиция: '{n} / {N}',
    поделиться: 'Ulashish',
    скопировано: 'Nusxa olindi — xabarga qoʻyish mumkin',
    неПоделиться: 'Bu qurilmada ulashib boʻlmadi',
    нет: 'Bunday ism yoʻq.',
    кСписку: 'Ismlar roʻyxatiga',
    нетСвязи: 'Aloqa yoʻq — yuklanmadi. Internetni tekshirib, «Qayta urinish» tugmasini bosing.',
    повторить: 'Qayta urinish',
    нетФайла: 'Fayl topilmadi — ehtimol, yangi versiya chiqqan. Sahifani yangilang.',
    нетСверки: 'Ismlar fayli solishtiruvdan oʻtmadi — koʻrsatmaymiz.',
  },
  en: {
    заголовок: '99 Names of Allah',
    имя: 'Name of Allah',
    черновик: 'Draft: pronunciation and meanings are being reviewed by an ustaz',
    источник: 'List as narrated by at-Tirmidhi (No. 3507)',
    текстИсточника: 'The Arabic text of the names is verbatim from Jami‘ at-Tirmidhi (sunnah.com edition), vowel marks as in the source.',
    поиск: 'Number, name or meaning',
    поискПодпись: 'Find a name',
    найдено: 'Found: {н}',
    ничего: 'Nothing found. Try a number (1–99) or part of a name.',
    пред: 'Previous name',
    след: 'Next name',
    позиция: '{n} / {N}',
    поделиться: 'Share',
    скопировано: 'Copied — you can paste it into a message',
    неПоделиться: 'Sharing is not available on this device',
    нет: 'There is no such name.',
    кСписку: 'Back to the list',
    нетСвязи: 'No connection — nothing loaded. Check the internet and press “Try again”.',
    повторить: 'Try again',
    нетФайла: 'File not found — perhaps a new version has been released. Refresh the page.',
    нетСверки: 'The names file did not pass verification — not shown.',
  },
  ar: {
    заголовок: 'أسماء الله الحسنى',
    имя: 'من أسماء الله الحسنى',
    черновик: 'مسودة: يراجعها أستاذ',
    источник: 'القائمة برواية الترمذي (رقم 3507)',
    текстИсточника: 'نص الأسماء منقول حرفيًا من جامع الترمذي (طبعة sunnah.com) بتشكيله كما في المصدر.',
    поиск: 'الرقم أو الاسم',
    поискПодпись: 'ابحث عن اسم',
    найдено: 'النتائج: {н}',
    ничего: 'لا نتائج. جرّب رقمًا (1–99) أو جزءًا من الاسم.',
    пред: 'الاسم السابق',
    след: 'الاسم التالي',
    позиция: '{n} / {N}',
    поделиться: 'مشاركة',
    скопировано: 'تم النسخ — يمكنك لصقه في رسالة',
    неПоделиться: 'المشاركة غير متاحة على هذا الجهاز',
    нет: 'لا يوجد هذا الاسم.',
    кСписку: 'إلى القائمة',
    нетСвязи: 'لا يوجد اتصال — لم يتم التحميل. تحقق من الإنترنت واضغط «إعادة المحاولة».',
    повторить: 'إعادة المحاولة',
    нетФайла: 'الملف غير موجود — ربما صدر إصدار جديد. حدّث الصفحة.',
    нетСверки: 'لم يجتز ملف الأسماء التحقق — لا نعرضه.',
  },
  tr: {
    заголовок: "Allah'ın 99 İsmi",
    имя: "Allah'ın ismi",
    черновик: 'Taslak: okunuş ve anlamları bir hoca inceliyor',
    источник: 'Liste Tirmizî rivayetine göre (No. 3507)',
    текстИсточника: "İsimlerin Arapça metni Câmiu't-Tirmizî'den (sunnah.com baskısı) aynen alınmıştır; harekeler kaynaktaki gibidir.",
    поиск: 'Numara, isim veya anlam',
    поискПодпись: 'İsim bul',
    найдено: 'Bulunan: {н}',
    ничего: 'Sonuç yok. Bir numara (1–99) veya ismin bir kısmını deneyin.',
    пред: 'Önceki isim',
    след: 'Sonraki isim',
    позиция: '{n} / {N}',
    поделиться: 'Paylaş',
    скопировано: 'Kopyalandı — mesaja yapıştırabilirsiniz',
    неПоделиться: 'Bu cihazda paylaşım kullanılamıyor',
    нет: 'Böyle bir isim yok.',
    кСписку: 'Listeye dön',
    нетСвязи: 'Bağlantı yok — yüklenemedi. İnterneti kontrol edip “Tekrar dene”ye dokunun.',
    повторить: 'Tekrar dene',
    нетФайла: 'Dosya bulunamadı — yeni bir sürüm çıkmış olabilir. Sayfayı yenileyin.',
    нетСверки: 'İsimler dosyası doğrulamadan geçmedi — gösterilmiyor.',
  },
  id: {
    заголовок: '99 Nama Allah',
    имя: 'Nama Allah',
    черновик: 'Draf: pelafalan dan makna sedang diperiksa ustaz',
    источник: 'Daftar menurut riwayat at-Tirmidzi (No. 3507)',
    текстИсточника: 'Teks Arab nama-nama ini dikutip apa adanya dari Jami‘ at-Tirmidzi (edisi sunnah.com), harakat sesuai sumber.',
    поиск: 'Nomor, nama, atau makna',
    поискПодпись: 'Cari nama',
    найдено: 'Ditemukan: {н}',
    ничего: 'Tidak ditemukan. Coba nomor (1–99) atau sebagian nama.',
    пред: 'Nama sebelumnya',
    след: 'Nama berikutnya',
    позиция: '{n} / {N}',
    поделиться: 'Bagikan',
    скопировано: 'Disalin — bisa ditempel ke pesan',
    неПоделиться: 'Berbagi tidak tersedia di perangkat ini',
    нет: 'Nama ini tidak ada.',
    кСписку: 'Kembali ke daftar',
    нетСвязи: 'Tidak ada koneksi — gagal memuat. Periksa internet lalu tekan “Coba lagi”.',
    повторить: 'Coba lagi',
    нетФайла: 'Berkas tidak ditemukan — mungkin ada versi baru. Muat ulang halaman.',
    нетСверки: 'Berkas nama tidak lolos verifikasi — tidak ditampilkan.',
  },
  ur: {
    заголовок: 'اللہ کے 99 نام',
    имя: 'اللہ کا نام',
    черновик: 'مسودہ: تلفظ اور معانی استاد جانچ رہے ہیں',
    источник: 'فہرست ترمذی کی روایت کے مطابق (نمبر 3507)',
    текстИсточника: 'ناموں کا عربی متن جامع ترمذی (sunnah.com ایڈیشن) سے بعینہٖ لیا گیا ہے، اعراب ماخذ کے مطابق ہیں۔',
    поиск: 'نمبر، نام یا معنی',
    поискПодпись: 'نام تلاش کریں',
    найдено: 'ملے: {н}',
    ничего: 'کچھ نہیں ملا۔ نمبر (1–99) یا نام کا کچھ حصہ لکھیں۔',
    пред: 'پچھلا نام',
    след: 'اگلا نام',
    позиция: '{n} / {N}',
    поделиться: 'شیئر کریں',
    скопировано: 'کاپی ہو گیا — پیغام میں چسپاں کر سکتے ہیں',
    неПоделиться: 'اس ڈیوائس پر شیئر ممکن نہیں',
    нет: 'ایسا کوئی نام نہیں۔',
    кСписку: 'فہرست پر واپس',
    нетСвязи: 'رابطہ نہیں — لوڈ نہیں ہوا۔ انٹرنیٹ دیکھ کر «دوبارہ کوشش» دبائیں۔',
    повторить: 'دوبارہ کوشش',
    нетФайла: 'فائل نہیں ملی — شاید نیا ورژن آیا ہے۔ صفحہ تازہ کریں۔',
    нетСверки: 'ناموں کی فائل تصدیق میں ناکام رہی — نہیں دکھا رہے۔',
  },
}, 'screens/NamesScreen');

/** Имён в первом кадре: на телефоне 390×844 под поиском видно 7–8. */
const СНАЧАЛА_СТРОК = 12;

const стильСкрытого = { position: 'absolute' as const, width: 1, height: 1, overflow: 'hidden' as const, opacity: 0 };

/** Арабское имя: обычный арабский шрифт системы (не Amiri Quran — это не Коран), lang="ar", dir="rtl". */
function АрабскоеИмя({ текст, размер, testID }: { текст: string; размер: number; testID?: string }) {
  const { цвет } = useТема();
  return (
    <Text
      {...АРАБСКИЙ_ВЕБ}
      selectable
      testID={testID}
      style={{ fontFamily: ШРИФТ_АРАБСКИЙ_ТЕКСТ, fontSize: размер, lineHeight: Math.round(размер * 1.7), color: цвет.текст, writingDirection: 'rtl', textAlign: 'center' }}
    >
      {текст}
    </Text>
  );
}

function ИменаНедоступны({ состояние }: { состояние: { нетСвязи: boolean; причина: ПричинаОтказа; повторить: () => void } }) {
  const т = useСловарь(СЛОВАРЬ);
  const { отступ } = useТема();
  if (состояние.нетСвязи) {
    return (
      <View style={{ gap: отступ.s }}>
        <Текст вид="второй" testID="имена-нет-связи" accessibilityLiveRegion="polite">
          {т('нетСвязи')}
        </Текст>
        <Кнопка вид="вторичная" значок="повтор" надпись={т('повторить')} растянуть={false} приНажатии={состояние.повторить} testID="имена-повторить" />
      </View>
    );
  }
  return (
    <Текст вид="второй" testID={состояние.причина === 'нет-файла' ? 'имена-нет-файла' : 'имена-нет-сверки'} accessibilityLiveRegion="polite">
      {т(состояние.причина === 'нет-файла' ? 'нетФайла' : 'нетСверки')}
    </Текст>
  );
}

const СтрокаИмени = memo(function СтрокаИмени({ имя, язык }: { имя: Имя; язык: Язык }) {
  const { перейти } = useНавигация();
  const { цвет, отступ, радиус } = useТема();
  const толькоАрабский = язык === 'ar';
  const произношение = текстИмени(имя.произношение, язык);
  const значение = текстИмени(имя.значение, язык);
  const ссылка = вХэш({ экран: 'имяАллаха', параметры: { номер: имя.номер } });
  const открыть = () => перейти('имяАллаха', { номер: имя.номер });
  return (
    <Pressable
      {...НАЖАТИЕ_СРАЗУ}
      accessibilityRole="link"
      accessibilityLabel={толькоАрабский ? `${имя.номер}. ${имя.ar}` : `${имя.номер}. ${произношение}. ${значение}`}
      {...(ВЕБ
        ? ({
            role: 'listitem',
            href: ссылка,
            onKeyDown: (е: { key: string; preventDefault: () => void }) => {
              if (е.key === ' ' || е.key === 'Spacebar') {
                е.preventDefault();
                открыть();
              }
            },
          } as object)
        : null)}
      onPress={(е) => {
        const с = е as unknown as { metaKey?: boolean; ctrlKey?: boolean; shiftKey?: boolean; altKey?: boolean; preventDefault?: () => void };
        if (с.metaKey || с.ctrlKey || с.shiftKey || с.altKey) return;
        с.preventDefault?.();
        открыть();
      }}
      testID={'имена-строка-' + имя.номер}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: отступ.m,
        minHeight: 64,
        paddingVertical: отступ.s,
        paddingHorizontal: отступ.m,
        borderRadius: радиус.l,
        borderWidth: 1,
        borderColor: цвет.граница,
        backgroundColor: pressed ? цвет.акцентМягкий : hovered ? цвет.поверхностьВторая : цвет.поверхность,
        ...(ВЕБ ? ({ textDecorationLine: 'none' } as object) : null),
      })}
    >
      <View style={{ minWidth: 40, height: 40, paddingHorizontal: 6, borderRadius: радиус.m, alignItems: 'center', justifyContent: 'center', backgroundColor: цвет.акцентМягкий }}>
        <Текст вид="метка" цвет={цвет.акцент} табличные>
          {String(имя.номер)}
        </Текст>
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        {толькоАрабский ? null : (
          <>
            <Текст numberOfLines={1} стиль={{ fontWeight: '700', fontSize: 17 }} testID={`имена-строка-${имя.номер}-произношение`}>
              {произношение}
            </Текст>
            <Текст вид="второй" numberOfLines={2} testID={`имена-строка-${имя.номер}-значение`}>
              {значение}
            </Текст>
          </>
        )}
      </View>
      <View style={{ flexShrink: 0, maxWidth: '45%' }}>
        <АрабскоеИмя текст={имя.ar} размер={26} testID={`имена-строка-${имя.номер}-ar`} />
      </View>
    </Pressable>
  );
});

export function ИменаАллаха(_: ПропсыЭкрана<'именаАллаха'>) {
  const { t, язык } = useПеревод();
  const т = useСловарь(СЛОВАРЬ);
  const { цвет, отступ, радиус } = useТема();
  const набор = useИмена();
  const [запрос, установитьЗапрос] = useState('');
  const [вФокусе, установитьФокус] = useState(false);
  const поле = useRef<ComponentRef<typeof TextInput>>(null);
  const все = набор.состояние === 'есть' ? набор.данные.имена : null;
  const найдено = useMemo(() => (все ? найтиИмена(все, запрос, язык) : []), [все, запрос, язык]);
  // Частями (владелец 30.11.2026: «Сайт не должен зависать вообще»): первые строки сразу, остальные после кадра.
  const сколько = useПостепенно(найдено.length, { сначала: СНАЧАЛА_СТРОК, шаг: 24, ключ: запрос.trim() + ':' + язык });

  return (
    <Экран заголовок={т('заголовок')} testID="экран-имена">
      <Плашка вид="черновик" надпись={т('черновик')} testID="имена-черновик" />
      <Текст вид="второй" testID="имена-источник">
        {т('источник')}
      </Текст>
      {набор.состояние === 'загрузка' ? (
        <Текст вид="второй" testID="имена-загрузка">
          {t('общее.загрузка')}
        </Текст>
      ) : набор.состояние === 'нет' ? (
        <ИменаНедоступны состояние={набор} />
      ) : (
        <View style={{ gap: отступ.m }}>
          <Pressable
            // Нажатие по всему полю (и по значку) ставит курсор в поиск.
            onPress={() => поле.current?.focus()}
            accessible={false}
            {...(ВЕБ ? ({ tabIndex: -1 } as object) : null)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: отступ.s,
              minHeight: 52,
              paddingHorizontal: вФокусе ? отступ.m - 1 : отступ.m,
              borderRadius: радиус.m,
              borderWidth: вФокусе ? 2 : 1,
              borderColor: вФокусе ? цвет.фокус : цвет.границаЭлемента,
              backgroundColor: цвет.поверхность,
            }}
          >
            <Значок имя="поиск" размер={20} цвет={цвет.текстВторой} />
            <TextInput
              ref={поле}
              value={запрос}
              onChangeText={установитьЗапрос}
              onFocus={() => установитьФокус(true)}
              onBlur={() => установитьФокус(false)}
              placeholder={т('поиск')}
              placeholderTextColor={цвет.текстВторой}
              accessibilityLabel={т('поискПодпись')}
              autoCorrect={false}
              autoCapitalize="none"
              inputMode="search"
              testID="имена-поиск"
              style={{ flex: 1, minWidth: 0, minHeight: 48, fontFamily: ШРИФТ_ИНТЕРФЕЙСА, fontSize: 16, color: цвет.текст, ...(ВЕБ ? ({ outlineStyle: 'none' } as object) : null) }}
            />
          </Pressable>
          {/* Диктору — сколько нашлось (только при запросе); глазами это видно по списку. */}
          <Текст testID="имена-найдено" accessibilityLiveRegion="polite" {...(ВЕБ ? ({ role: 'status' } as object) : null)} стиль={стильСкрытого}>
            {запрос.trim() ? т('найдено', { н: найдено.length }) : ''}
          </Текст>
          <ПереводГотовится показать={этоНовый(язык) && язык !== 'ar'} testID="имена-перевод-готовится" />
          {найдено.length === 0 ? (
            <Текст вид="второй" testID="имена-ничего">
              {т('ничего')}
            </Текст>
          ) : (
            <View testID="имена-список" aria-busy={сколько < найдено.length} {...(ВЕБ ? { role: 'list' as const } : {})} style={{ gap: отступ.s }}>
              {найдено.slice(0, сколько).map((и) => (
                <СтрокаИмени key={и.номер} имя={и} язык={язык} />
              ))}
            </View>
          )}
          <Текст вид="мелкий" testID="имена-текст-источника">
            {т('текстИсточника')}
          </Текст>
        </View>
      )}
    </Экран>
  );
}

function КнопкаЗначок({ значок, подпись, приНажатии, отключена, testID }: { значок: 'назад' | 'вперёд'; подпись: string; приНажатии: () => void; отключена?: boolean; testID: string }) {
  const { цвет } = useТема();
  return (
    <Pressable
      {...НАЖАТИЕ_СРАЗУ}
      accessibilityRole="button"
      accessibilityLabel={подпись}
      accessibilityState={{ disabled: !!отключена }}
      disabled={отключена}
      onPress={приНажатии}
      testID={testID}
      hitSlop={4}
      style={({ pressed }) => ({ width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', opacity: отключена ? 0.35 : 1, backgroundColor: pressed ? цвет.акцентМягкий : 'transparent' })}
    >
      <Значок имя={значок} размер={24} цвет={цвет.акцент} />
    </Pressable>
  );
}

export function ИмяАллаха({ параметры }: ПропсыЭкрана<'имяАллаха'>) {
  const { t, язык } = useПеревод();
  const т = useСловарь(СЛОВАРЬ);
  const { обновитьПараметры, заменить } = useНавигация();
  const { цвет, отступ, радиус } = useТема();
  const набор = useИмена();
  const [итогПоделиться, установитьИтог] = useState<'скопировано' | 'неПоделиться' | null>(null);
  const имена = набор.состояние === 'есть' ? набор.данные.имена : null;
  const N = имена?.length ?? 0;
  const номер = параметры.номер;
  const имя = имена && номер >= 1 && номер <= N ? имена[номер - 1] : null;
  const толькоАрабский = язык === 'ar';

  const кСоседу = (шаг: number) => {
    const н = номер + шаг;
    if (н < 1 || н > N) return;
    установитьИтог(null);
    обновитьПараметры('имяАллаха', { номер: н });
  };
  const кСоседуСсылка = useRef(кСоседу);
  кСоседуСсылка.current = кСоседу;
  // ← → — соседнее имя (когда фокус не в поле и не на кнопке).
  useEffect(() => {
    if (!ВЕБ) return;
    const ф = (е: KeyboardEvent) => {
      const ц = е.target as HTMLElement | null;
      const свободно = !ц || ц === document.body || ц.tagName === 'HTML' || ц.getAttribute?.('data-focus') === 'heading';
      if (!свободно || е.altKey || е.ctrlKey || е.metaKey) return;
      if (е.key === 'ArrowRight') кСоседуСсылка.current(1);
      else if (е.key === 'ArrowLeft') кСоседуСсылка.current(-1);
    };
    document.addEventListener('keydown', ф);
    return () => document.removeEventListener('keydown', ф);
  }, []);

  if (набор.состояние !== 'есть' || !имя) {
    return (
      <Экран заголовок={т('имя')} testID="экран-имя">
        {набор.состояние === 'загрузка' ? (
          <Текст вид="второй" testID="имена-загрузка">
            {t('общее.загрузка')}
          </Текст>
        ) : набор.состояние === 'нет' ? (
          <ИменаНедоступны состояние={набор} />
        ) : (
          <View style={{ gap: отступ.m }}>
            <Текст testID="имя-нет">{т('нет')}</Текст>
            <Кнопка вид="вторичная" надпись={т('кСписку')} приНажатии={() => заменить('именаАллаха')} testID="имя-к-списку" />
          </View>
        )}
      </Экран>
    );
  }

  const произношение = текстИмени(имя.произношение, язык);
  const значение = текстИмени(имя.значение, язык);
  const поделитьсяИменем = async () => {
    const ссылка = АДРЕС_САЙТА + вХэш({ экран: 'имяАллаха', параметры: { номер: имя.номер } });
    const строки = толькоАрабский ? [имя.ar, '', `${т('заголовок')} · AI Ustaz`] : [имя.ar, `${произношение} — ${значение}`, '', `${т('заголовок')} · AI Ustaz`];
    const текст = строки.join('\n');
    установитьИтог(null);
    const итог = await поделиться({ title: т('заголовок'), text: текст, url: ссылка });
    if (итог === 'нет') установитьИтог((await скопировать(текст + '\n' + ссылка)) ? 'скопировано' : 'неПоделиться');
  };

  return (
    <Экран заголовок={т('имя')} testID="экран-имя">
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: отступ.s }}>
        <КнопкаЗначок значок="назад" подпись={т('пред')} приНажатии={() => кСоседу(-1)} отключена={номер <= 1} testID="имя-пред" />
        <Текст вид="метка" цвет={цвет.текстВторой} табличные testID="имя-позиция" стиль={{ minWidth: 72, textAlign: 'center' }}>
          {т('позиция', { n: номер, N })}
        </Текст>
        <КнопкаЗначок значок="вперёд" подпись={т('след')} приНажатии={() => кСоседу(1)} отключена={номер >= N} testID="имя-след" />
      </View>
      <View
        style={{ width: '100%', maxWidth: ШИРИНА_КОЛОНКИ, alignSelf: 'center', alignItems: 'center', gap: отступ.m, padding: отступ.l, borderRadius: радиус.l, borderWidth: 1, borderColor: цвет.граница, backgroundColor: цвет.поверхность }}
      >
        <View style={{ alignSelf: 'stretch' }}>
          <Плашка вид="черновик" надпись={т('черновик')} testID="имя-черновик" />
        </View>
        <АрабскоеИмя текст={имя.ar} размер={52} testID="имя-ar" />
        {толькоАрабский ? null : (
          <>
            <Текст testID="имя-произношение" стиль={{ fontSize: 22, lineHeight: 30, fontWeight: '700', textAlign: 'center' }}>
              {произношение}
            </Текст>
            <Текст testID="имя-значение" стиль={{ textAlign: 'center' }}>
              {значение}
            </Текст>
          </>
        )}
        <ПереводГотовится показать={этоНовый(язык) && !толькоАрабский} testID="имя-перевод-готовится" />
      </View>
      <Текст вид="мелкий" testID="имя-источник">
        {т('источник')}
      </Текст>
      <Кнопка вид="вторичная" значок="поделиться" надпись={т('поделиться')} приНажатии={() => void поделитьсяИменем()} testID="имя-поделиться" />
      {итогПоделиться ? (
        <Текст вид="мелкий" testID="имя-скопировано" accessibilityLiveRegion="polite">
          {т(итогПоделиться)}
        </Текст>
      ) : null}
    </Экран>
  );
}
