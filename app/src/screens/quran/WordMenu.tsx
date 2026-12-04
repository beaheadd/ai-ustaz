/**
 * Долгое нажатие на слово Корана на экране суры — меню слова: «Кари читает отсюда» и «Я читаю отсюда».
 *
 * Владелец 04.12.2026: «Добавить читать отсюда, да. Это очень важно, мне тоже нужно. Где-то ты не знаешь, например,
 * как читать… Вот это зажимаешь и нажимаешь, чтобы Кары чтец читал оттуда».
 *
 * Как находим слово (веб): у слов уже есть узлы span[data-group] (группа i — слово i + 1) внутри аята ([data-ayah="с:а"]
 *   в мусхафе, «Сплошном» и «Страницами»; [data-testid="коран-аят-с-а-текст"] в «Аят за аятом») — как пословная
 *   подсветка (quran/wordHighlight.ts) и слежение (quran/readAlong.ts). React-дерево текста не трогаем, текст Корана
 *   не меняется (правило 1).
 * Жест: палец (или мышь) держит слово ≥ ДОЛГО_МС и не сдвигается дальше СДВИГ_PX — меню; сдвиг (прокрутка, свайп
 *   страницы), отпускание раньше — обычное поведение (тап выбирает аят, как было). Правая кнопка мыши (contextmenu) на
 *   слове — то же меню. После меню следующий click подавляется (иначе тап выбрал бы аят и открыл его лист). На сенсорном
 *   экране долгое нажатие на слове больше не выделяет текст (выделение мышью, протягиванием — как было).
 * Контракт:
 *   useДолгоеНажатиеСлова(вкл, приСлове) — один раз на экране суры; приСлове({ сура, аят, слово }) — слово с 1;
 *   <ЛистСлова сура аятов аят слово закрыть /> — лист: заголовок «Слово N · аят с:а», «Кари читает отсюда» (выбранный
 *     чтец с начала этого слова — по пословным таймингам, как жёлтая подсветка; нет таймингов у чтеца или аята — с
 *     начала аята и строка об этом; нет разрешённого источника — строка причины плеера, без синтеза — правило 3),
 *     «Я читаю отсюда» (только где есть слежение — свой домен: микрофон слушает с этого слова, место без поиска —
 *     quran/readAlong.ts читатьОтсюда).
 * testID: слово-меню, слово-заголовок, слово-кари, слово-кари-сначала, слово-нет-записи, слово-я, слово-закрыть.
 */
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { доступныйИсточник, плеер, установитьЯзыкПлеера } from '../../audio/player';
import { Значок, Текст } from '../../components';
import { СтрокаБезЗвука } from '../../components/quran/PlayerBar';
import { создатьСловарь, useПеревод, useСловарь } from '../../i18n';
import { читатьОтсюда, слежениеДоступно } from '../../quran/readAlong';
import { таймингиСлов } from '../../quran/wordHighlight';
import { ШИРИНА_КОЛОНКИ, useТема } from '../../theme';

const ВЕБ = Platform.OS === 'web';
export const ДОЛГО_МС = 500;
const СДВИГ_PX = 10;
const ID_ТЕКСТА = /^коран-аят-(\d+)-(\d+)-текст$/;

export type СловоЭкрана = { сура: number; аят: number; слово: number };

/** Слово под узлом (span[data-group] внутри аята) или null. Чистая работа с DOM — проверяется в e2e. */
export function словоУзла(цель: EventTarget | null): СловоЭкрана | null {
  const э = цель as Element | null;
  const группа = э?.closest?.('[data-group]');
  if (!группа) return null;
  const аят = группа.closest('[data-ayah], [data-testid^="коран-аят-"]');
  if (!аят) return null;
  let сура = 0;
  let номер = 0;
  const к = аят.getAttribute('data-ayah');
  if (к) [сура, номер] = к.split(':').map(Number);
  else {
    const м = ID_ТЕКСТА.exec(аят.getAttribute('data-testid') ?? '');
    if (м) [сура, номер] = [Number(м[1]), Number(м[2])];
  }
  if (!сура || !номер) return null;
  const слово = Array.from(аят.querySelectorAll('[data-group]')).indexOf(группа) + 1;
  return слово >= 1 ? { сура, аят: номер, слово } : null;
}

export function useДолгоеНажатиеСлова(вкл: boolean, приСлове: (с: СловоЭкрана) => void): void {
  const обработчик = useRef(приСлове);
  обработчик.current = приСлове;
  useEffect(() => {
    if (!ВЕБ || !вкл || typeof document === 'undefined') return;
    let таймер: ReturnType<typeof setTimeout> | null = null;
    let старт: { x: number; y: number; слово: СловоЭкрана; касание: boolean } | null = null;
    let подавитьДо = 0;
    const наЭкране = (ц: EventTarget | null) => !!(ц as Element | null)?.closest?.('[data-testid="экран-сура"]');
    const отменить = () => {
      if (таймер) clearTimeout(таймер);
      таймер = null;
      старт = null;
    };
    const сработать = (слово: СловоЭкрана) => {
      отменить();
      подавитьДо = Date.now() + 1500;
      try {
        globalThis.getSelection?.()?.removeAllRanges();
      } catch {
        // нет выделения
      }
      обработчик.current(слово);
    };
    const вниз = (е: PointerEvent) => {
      отменить();
      if (е.button !== 0 || !е.isPrimary || !наЭкране(е.target)) return;
      const слово = словоУзла(е.target);
      if (!слово) return;
      старт = { x: е.clientX, y: е.clientY, слово, касание: е.pointerType !== 'mouse' };
      таймер = setTimeout(() => старт && сработать(старт.слово), ДОЛГО_МС);
    };
    const движение = (е: PointerEvent) => {
      if (старт && Math.hypot(е.clientX - старт.x, е.clientY - старт.y) > СДВИГ_PX) отменить();
    };
    const клик = (е: MouseEvent) => {
      if (Date.now() < подавитьДо) {
        подавитьДо = 0;
        е.preventDefault();
        е.stopPropagation();
      }
    };
    const меню = (е: MouseEvent) => {
      if (!наЭкране(е.target)) return;
      // Сенсорное долгое нажатие (Android шлёт contextmenu) и правая кнопка мыши на слове — наше меню.
      if (Date.now() < подавитьДо) return е.preventDefault();
      const слово = словоУзла(е.target);
      if (!слово) return;
      е.preventDefault();
      сработать(слово);
      подавитьДо = Date.now() + 600;
    };
    // Сенсорное долгое нажатие начинает выделение слова — у слова Корана вместо него меню.
    const выделение = (е: Event) => {
      if ((старт?.касание || Date.now() < подавитьДо) && словоУзла(е.target instanceof Node && !(е.target instanceof Element) ? е.target.parentElement : е.target)) е.preventDefault();
    };
    document.addEventListener('pointerdown', вниз, true);
    document.addEventListener('pointermove', движение, true);
    document.addEventListener('pointerup', отменить, true);
    document.addEventListener('pointercancel', отменить, true);
    document.addEventListener('scroll', отменить, true);
    document.addEventListener('click', клик, true);
    document.addEventListener('contextmenu', меню, true);
    document.addEventListener('selectstart', выделение, true);
    return () => {
      отменить();
      document.removeEventListener('pointerdown', вниз, true);
      document.removeEventListener('pointermove', движение, true);
      document.removeEventListener('pointerup', отменить, true);
      document.removeEventListener('pointercancel', отменить, true);
      document.removeEventListener('scroll', отменить, true);
      document.removeEventListener('click', клик, true);
      document.removeEventListener('contextmenu', меню, true);
      document.removeEventListener('selectstart', выделение, true);
    };
  }, [вкл]);
}

const СЛОВАРЬ = создатьСловарь(
  {
    ru: {
      заголовок: 'Слово {слово} · аят {сура}:{аят}',
      кари: 'Кари читает отсюда',
      сНачала: 'У этого чтеца нет разметки по словам — он начнёт с начала аята.',
      я: 'Я читаю отсюда',
      яПодсказка: 'Микрофон слушает с этого слова',
      закрыть: 'Закрыть',
    },
    kk: {
      заголовок: 'Сөз {слово} · аят {сура}:{аят}',
      кари: 'Қари осы жерден оқысын',
      сНачала: 'Бұл қаридің сөздер бойынша белгісі жоқ — аяттың басынан бастайды.',
      я: 'Мен осы жерден оқимын',
      яПодсказка: 'Микрофон осы сөзден бастап тыңдайды',
      закрыть: 'Жабу',
    },
    uz: {
      заголовок: 'Soʻz {слово} · oyat {сура}:{аят}',
      кари: 'Qori shu yerdan oʻqisin',
      сНачала: 'Bu qorida soʻzlar boʻyicha belgi yoʻq — oyat boshidan boshlaydi.',
      я: 'Men shu yerdan oʻqiyman',
      яПодсказка: 'Mikrofon shu soʻzdan tinglaydi',
      закрыть: 'Yopish',
    },
    en: {
      заголовок: 'Word {слово} · ayah {сура}:{аят}',
      кари: 'Reciter reads from here',
      сНачала: 'This reciter has no word timings — playback starts at the beginning of the ayah.',
      я: 'I read from here',
      яПодсказка: 'The microphone listens from this word',
      закрыть: 'Close',
    },
    ar: {
      заголовок: 'الكلمة {слово} · الآية {сура}:{аят}',
      кари: 'القارئ يقرأ من هنا',
      сНачала: 'لا توجد توقيتات للكلمات عند هذا القارئ — يبدأ من أول الآية.',
      я: 'أقرأ من هنا',
      яПодсказка: 'الميكروفون يستمع من هذه الكلمة',
      закрыть: 'إغلاق',
    },
    tr: {
      заголовок: 'Kelime {слово} · ayet {сура}:{аят}',
      кари: 'Kâri buradan okusun',
      сНачала: 'Bu kârinin kelime zamanlaması yok — ayetin başından başlar.',
      я: 'Buradan ben okuyorum',
      яПодсказка: 'Mikrofon bu kelimeden itibaren dinler',
      закрыть: 'Kapat',
    },
    id: {
      заголовок: 'Kata {слово} · ayat {сура}:{аят}',
      кари: 'Qari membaca dari sini',
      сНачала: 'Qari ini tidak punya penanda waktu per kata — mulai dari awal ayat.',
      я: 'Saya membaca dari sini',
      яПодсказка: 'Mikrofon mendengarkan mulai kata ini',
      закрыть: 'Tutup',
    },
    ur: {
      заголовок: 'لفظ {слово} · آیت {сура}:{аят}',
      кари: 'قاری یہاں سے پڑھے',
      сНачала: 'اس قاری کے الفاظ کے اوقات موجود نہیں — آیت کے شروع سے پڑھے گا۔',
      я: 'میں یہاں سے پڑھتا ہوں',
      яПодсказка: 'مائیکروفون اس لفظ سے سنے گا',
      закрыть: 'بند کریں',
    },
    bn: {
      заголовок: 'শব্দ {слово} · আয়াত {сура}:{аят}',
      кари: 'ক্বারী এখান থেকে পড়বেন',
      сНачала: 'এই ক্বারীর শব্দভিত্তিক সময়চিহ্ন নেই — আয়াতের শুরু থেকে পড়বেন।',
      я: 'আমি এখান থেকে পড়ছি',
      яПодсказка: 'মাইক্রোফোন এই শব্দ থেকে শুনবে',
      закрыть: 'বন্ধ করুন',
    },
  },
  'screens/quran/WordMenu',
);

export function ЛистСлова({ сура, аятов, аят, слово, закрыть }: { сура: number; аятов: number; аят: number; слово: number; закрыть: () => void }) {
  const т = useСловарь(СЛОВАРЬ);
  const { язык } = useПеревод();
  const { цвет, отступ, радиус } = useТема();
  const [нетЗаписи, установитьНетЗаписи] = useState(false);
  // Тайминги слова у выбранного чтеца: undefined — грузятся, null — нет (кари начнёт с начала аята).
  const [начало, установитьНачало] = useState<number | null | undefined>(undefined);
  const источник = доступныйИсточник();
  const издание = источник?.cdn?.издание ?? null;
  useEffect(() => {
    let живой = true;
    if (!издание || слово <= 1) {
      установитьНачало(слово <= 1 ? 0 : null);
      return;
    }
    void таймингиСлов(издание, сура).then((т2) => {
      if (!живой) return;
      const отрезок = т2?.аят(аят)?.[слово - 1];
      установитьНачало(отрезок ? Math.max(0, отрезок[0] - 80) : null);
    });
    return () => {
      живой = false;
    };
  }, [издание, сура, аят, слово]);

  useEffect(() => {
    if (!ВЕБ || typeof document === 'undefined') return;
    const ф = (е: KeyboardEvent) => {
      if (е.key === 'Escape') закрыть();
    };
    document.addEventListener('keydown', ф);
    return () => document.removeEventListener('keydown', ф);
  }, [закрыть]);

  function кари() {
    if (!доступныйИсточник()) {
      установитьНетЗаписи(true);
      return;
    }
    установитьЯзыкПлеера(язык);
    // Синхронно из нажатия (первый play() — только из жеста); дальше — по порядку до конца суры, как «Слушать».
    плеер.играть({ сура, сАята: аят, ...(начало ? { сМс: начало } : {}) });
    закрыть();
  }
  function я() {
    закрыть();
    читатьОтсюда({ сура, аятов, сАята: аят, сСлова: слово });
  }

  return (
    <>
      <Pressable accessibilityLabel={т('закрыть')} onPress={закрыть} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.3)' }} {...((ВЕБ ? { tabIndex: -1 } : {}) as object)} />
      <View
        testID="слово-меню"
        {...((ВЕБ ? { role: 'dialog', 'aria-modal': true, 'aria-label': т('заголовок', { слово, сура, аят }) } : {}) as object)}
        pointerEvents="box-none"
        style={{ position: 'absolute', left: 0, right: 0, bottom: 0, top: '8%', justifyContent: 'flex-end', alignItems: 'center' }}
      >
        <View style={{ width: '100%', maxWidth: ШИРИНА_КОЛОНКИ, backgroundColor: цвет.фон, borderTopLeftRadius: радиус.l, borderTopRightRadius: радиус.l, borderWidth: 1, borderBottomWidth: 0, borderColor: цвет.граница }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', paddingStart: отступ.l, paddingEnd: отступ.s, paddingTop: отступ.xs, borderBottomWidth: 1, borderBottomColor: цвет.граница }}>
            <Текст вид="подзаголовок" табличные стиль={{ flex: 1 }} testID="слово-заголовок">
              {т('заголовок', { слово, сура, аят })}
            </Текст>
            <Pressable accessibilityRole="button" accessibilityLabel={т('закрыть')} onPress={закрыть} testID="слово-закрыть" style={{ width: 48, height: 48, alignItems: 'center', justifyContent: 'center' }}>
              <Значок имя="закрыть" размер={22} цвет={цвет.текстВторой} />
            </Pressable>
          </View>
          <View style={{ padding: отступ.l, gap: отступ.s }}>
            <Кнопка значок="играть" надпись={т('кари')} приНажатии={кари} testID="слово-кари" />
            {начало === null && источник ? (
              <Текст вид="второй" testID="слово-кари-сначала" стиль={{ paddingHorizontal: отступ.s }}>
                {т('сНачала')}
              </Текст>
            ) : null}
            {нетЗаписи ? (
              <View testID="слово-нет-записи">
                <СтрокаБезЗвука />
              </View>
            ) : null}
            {слежениеДоступно() ? <Кнопка значок="микрофон" надпись={т('я')} подпись={т('яПодсказка')} приНажатии={я} testID="слово-я" /> : null}
          </View>
        </View>
      </View>
    </>
  );
}

function Кнопка({ значок, надпись, подпись, приНажатии, testID }: { значок: string; надпись: string; подпись?: string; приНажатии: () => void; testID: string }) {
  const { цвет, отступ, радиус } = useТема();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={приНажатии}
      testID={testID}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: отступ.m,
        minHeight: 56,
        paddingHorizontal: отступ.m,
        paddingVertical: отступ.xs,
        borderRadius: радиус.m,
        borderWidth: 1,
        borderColor: цвет.граница,
        backgroundColor: pressed ? цвет.акцентМягкий : цвет.поверхность,
      })}
    >
      <Значок имя={значок as never} размер={22} цвет={цвет.акцент} толщина={2} />
      <View style={{ flex: 1 }}>
        <Текст стиль={{ fontWeight: '600' }}>{надпись}</Текст>
        {подпись ? <Текст вид="мелкий" цвет={цвет.текстВторой}>{подпись}</Текст> : null}
      </View>
    </Pressable>
  );
}
