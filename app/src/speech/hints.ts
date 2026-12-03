/**
 * Тексты итога проверки голосом — детерминированные шаблоны по коду и виду замечания (CLAUDE.md, правило 4).
 * ЧИСТЫЕ функции, без импортов (кроме типов и чистого i18n/translit.ts): тест — scripts/test-speech.mjs.
 *
 * Источник формулировок — docs/каталог-ошибок.md: §10.2 (S5.Тайиба), §10.3 (C1, C2, D2, E1, F1, F3, A1, A2, A3,
 * B1, B2), §5.11 и §10.3 K1–K3 (плохой звук — «это не ошибка»). Без {нужно}/{лестница} (клипов кари ещё нет).
 * Слоты (владелец 20.11.2026: «говорить, какая буква, где неправильно произнесли»; каталог §10.1, §10.4):
 *   {чтение} — «во втором чтении» / «в каждом чтении» (учебный текст ×2/×3); {где} — «во втором слоге «إِ»» (учебный
 *   текст, слог дословно с экрана) / «в слове «…»» (аят, слово копии для показа) / «в «фрагмент»» / «в одном месте»;
 *   {харакат} — «кясра — краткое „и“» (названия — content/harakat.json); {буква} — «ح» (х̣а) (названия —
 *   content/letters.json, таблица НАЗВАНИЯ_БУКВ; тест сверяет); {услышано} — ОПИСАНИЕ звука: «краткое „а“»,
 *   «звук „х“ (خ)», «протяжное „и“» — никогда не арабский текст слова (правило 8); {N}, {M} — счёта (M — «около»).
 * Новые шаблоны 20.11.2026 (A1, A2, A3, B1, B2 со слотами, {чтение}, {харакат}) — ЧЕРНОВИК, проверяет устаз.
 * TODO (владелец 20.11.2026): ссылка «Как произносить «ح»» → карточка махраджа буквы. С 26.11.2026 карточки есть:
 *   #/makharij/letter?n=<номерБуквы(з.буква.id)> (src/makharij/data.ts — номер по манифесту, без загрузки; индекс —
 *   tools/makharij/build_index.py). В итоге проверки ссылку пока НЕ ставим: в стеке смонтирован только верхний экран
 *   (App.tsx ТекущийЭкран) — переход из урока сбросил бы задание и запись. Нужно открыть карточку листом поверх урока
 *   (тот же индекс и <СхемаМахраджа>), не уходя с экрана.
 * Тон (каталог §10.1): «вы», без «ошибка/неправильно/неверно»; уровни на старте — только «Проверьте себя»
 * и «Подсказка» (правило 7). Если замечаний нет — «Мы не услышали расхождений…», без похвалы «верно».
 *
 * СТАТУС: ЧЕРНОВИК (правило 11) — шаблоны проверяет устаз; казахский, узбекский (латиница) и английский (владелец
 * 20.11.2026) — черновики для редактора-носителя. uz переведён с русского шаблона по смыслу; единица длительности —
 * «harakat», как в kk. en — с русского по смыслу; единица — «count», кавычки “…”, транскрипция — трEn (ḥ, kh, ʿ, ʾ).
 * После проверки устазом перенести в /content (генератор tools/build_content.py) с версией и хешем.
 *
 * Контракт:
 *   текстЗамечания(з, язык) → строка; текстБезЗамечаний(язык); текстПлохогоЗвука(причина, язык);
 *   текстОшибкиПроверки(ошибка, язык); подписьПодсветки(з, язык) — подпись к выделенному на экране (и для диктора);
 *   описаниеЗвука(звук, язык); НАЗВАНИЯ_БУКВ; ВЕРСИЯ_ШАБЛОНОВ, СТАТУС_ШАБЛОНОВ.
 */
import type { Замечание, ОшибкаПроверки, ПричинаПлохогоЗвука, Звук } from './answer';
import { звукОгласовкиKk } from '../i18n/translit.ts';

export type ЯзыкПодсказок = 'ru' | 'kk' | 'uz' | 'en';

export const ВЕРСИЯ_ШАБЛОНОВ = '0.2';
export const СТАТУС_ШАБЛОНОВ = 'черновик' as const;

/** 1 счёт, 2 счёта, 5 счётов (21 счёт, 12 счётов). */
export function счётаRu(n: number): string {
  const д = n % 100;
  const е = n % 10;
  if (д >= 11 && д <= 14) return `${n} счётов`;
  if (е === 1) return `${n} счёт`;
  if (е >= 2 && е <= 4) return `${n} счёта`;
  return `${n} счётов`;
}

/** 1 count, 2 counts. */
export function счётаEn(n: number): string {
  return `${n} ${n === 1 ? 'count' : 'counts'}`;
}

/** Названия букв и учебная транскрипция — как в content/letters.json (тест scripts/test-speech.mjs сверяет).
 * uz и трUz — латиница (черновик; названия — как в content/letters.json «название.uz»); en и трEn — английская
 * латиница (черновик; «название.en»; ʿ — ‘айн U+02BF, ʾ — хамза U+02BE, точка снизу — эмфатические ṣ ṭ ḍ ẓ, ḥ). */
export const НАЗВАНИЯ_БУКВ: Readonly<Record<string, { ru: string; kk: string; uz: string; en: string; тр: string; трUz: string; трEn: string }>> = {
  alif: { ru: 'алиф', kk: 'әлиф', uz: 'alif', en: 'alif', тр: '', трUz: '', трEn: '' },
  hamza: { ru: 'хамза', kk: 'хамза', uz: 'hamza', en: 'hamza', тр: '’', трUz: 'ʼ', трEn: 'ʾ' },
  ra: { ru: 'ра', kk: 'ра', uz: 'ro', en: 'ra', тр: 'р', трUz: 'r', трEn: 'r' },
  zay: { ru: 'зай', kk: 'зә', uz: 'zay', en: 'zay', тр: 'з', трUz: 'z', трEn: 'z' },
  mim: { ru: 'мим', kk: 'мим', uz: 'mim', en: 'mim', тр: 'м', трUz: 'm', трEn: 'm' },
  ta: { ru: 'та', kk: 'тә', uz: 'to', en: 'ta', тр: 'т', трUz: 't', трEn: 't' },
  nun: { ru: 'нун', kk: 'нун', uz: 'nun', en: 'nun', тр: 'н', трUz: 'n', трEn: 'n' },
  ya: { ru: 'йа', kk: 'йә', uz: 'yo', en: 'ya', тр: 'й', трUz: 'y', трEn: 'y' },
  ba: { ru: 'ба', kk: 'бә', uz: 'bo', en: 'ba', тр: 'б', трUz: 'b', трEn: 'b' },
  kaf: { ru: 'кяф', kk: 'кәф', uz: 'kof', en: 'kaf', тр: 'к', трUz: 'k', трEn: 'k' },
  lam: { ru: 'лям', kk: 'ләм', uz: 'lom', en: 'lam', тр: 'л', трUz: 'l', трEn: 'l' },
  waw: { ru: 'вав', kk: 'уау', uz: 'vov', en: 'waw', тр: 'в', трUz: 'v', трEn: 'w' },
  ha: { ru: 'ха', kk: 'һә', uz: 'ha', en: 'ha', тр: 'һ', трUz: 'h', трEn: 'h' },
  fa: { ru: 'фа', kk: 'фә', uz: 'fo', en: 'fa', тр: 'ф', трUz: 'f', трEn: 'f' },
  qaf: { ru: 'каф', kk: 'қаф', uz: 'qof', en: 'qaf', тр: 'қ', трUz: 'q', трEn: 'q' },
  shin: { ru: 'шин', kk: 'шин', uz: 'shin', en: 'shin', тр: 'ш', трUz: 'sh', трEn: 'sh' },
  sin: { ru: 'син', kk: 'син', uz: 'sin', en: 'sin', тр: 'с', трUz: 's', трEn: 's' },
  tha: { ru: 'с̱а', kk: 'с̱ә', uz: 's̱o', en: 'tha', тр: 'с̱', трUz: 's̱', трEn: 'th' },
  sad: { ru: 'с̣ад', kk: 'сод', uz: 'ṣod', en: 'ṣad', тр: 'с̣', трUz: 'ṣ', трEn: 'ṣ' },
  tta: { ru: 'т̣а', kk: 'та', uz: 'ṭo', en: 'ṭa', тр: 'т̣', трUz: 'ṭ', трEn: 'ṭ' },
  jim: { ru: 'джим', kk: 'жим', uz: 'jim', en: 'jim', тр: 'дж', трUz: 'j', трEn: 'j' },
  kha: { ru: 'хо', kk: 'хо', uz: 'xo', en: 'kha', тр: 'х', трUz: 'x', трEn: 'kh' },
  hha: { ru: 'х̣а', kk: 'х̱ә', uz: 'ḥo', en: 'ḥa', тр: 'х̣', трUz: 'ḥ', трEn: 'ḥ' },
  ghain: { ru: 'гайн', kk: 'ғайн', uz: 'gʻayn', en: 'ghayn', тр: 'ғ', трUz: 'gʻ', трEn: 'gh' },
  ain: { ru: '‘айн', kk: 'айн', uz: 'ayn', en: 'ʿayn', тр: '‘', трUz: '‘', трEn: 'ʿ' },
  dal: { ru: 'даль', kk: 'дәл', uz: 'dol', en: 'dal', тр: 'д', трUz: 'd', трEn: 'd' },
  dad: { ru: 'д̣ад', kk: 'дод', uz: 'ḍod', en: 'ḍad', тр: 'д̣', трUz: 'ḍ', трEn: 'ḍ' },
  dhal: { ru: 'з̱аль', kk: 'з̱әл', uz: 'ẕol', en: 'dhal', тр: 'з̱', трUz: 'ẕ', трEn: 'dh' },
  zza: { ru: 'з̣а', kk: 'за', uz: 'ẓo', en: 'ẓa', тр: 'з̣', трUz: 'ẓ', трEn: 'ẓ' },
};

/** Огласовки: название (content/harakat.json) и звук. Казахский, узбекский и английский — черновики. kk: фатха — «ә»
 * (владелец 03.12.2026: «Везде буква ә»), у толстых букв ر خ ص ض ط ظ غ ق пока «а» (i18n/translit.ts ТВЁРДЫЕ_KK). */
const ХАРАКАТ: Record<string, { ru: string; kk: string; uz: string; en: string; звукRu: string; звукKk: string; звукUz: string; звукEn: string }> = {
  fatha: { ru: 'фатха', kk: 'фатха', uz: 'fatha', звукRu: 'краткое „а“', звукKk: 'қысқа „ә“', звукUz: 'qisqa „a“', en: 'fatha', звукEn: 'short “a”' },
  kasra: { ru: 'кясра', kk: 'кәсра', uz: 'kasra', звукRu: 'краткое „и“', звукKk: 'қысқа „и“', звукUz: 'qisqa „i“', en: 'kasra', звукEn: 'short “i”' },
  damma: { ru: 'дамма', kk: 'дамма', uz: 'damma', звукRu: 'краткое „у“', звукKk: 'қысқа „у“', звукUz: 'qisqa „u“', en: 'damma', звукEn: 'short “u”' },
  sukun: { ru: 'сукун', kk: 'сукун', uz: 'sukun', звукRu: 'без гласного', звукKk: 'дауыссыз', звукUz: 'unlisiz', en: 'sukun', звукEn: 'no vowel' },
  shadda: { ru: 'шадда', kk: 'шәдда', uz: 'shadda', звукRu: 'буква дважды', звукKk: 'әріп екі рет', звукUz: 'harf ikki marta', en: 'shaddah', звукEn: 'letter doubled' },
  'tanwin-fath': { ru: 'танвин', kk: 'тәнуин', uz: 'tanvin', звукRu: '„ан“', звукKk: '„ән“', звукUz: '„an“', en: 'tanween', звукEn: '“an”' },
  'tanwin-kasr': { ru: 'танвин', kk: 'тәнуин', uz: 'tanvin', звукRu: '„ин“', звукKk: '„ин“', звукUz: '„in“', en: 'tanween', звукEn: '“in”' },
  'tanwin-damm': { ru: 'танвин', kk: 'тәнуин', uz: 'tanvin', звукRu: '„ун“', звукKk: '„ун“', звукUz: '„un“', en: 'tanween', звукEn: '“un”' },
};

const ПОРЯДКОВЫЕ_RU = ['первом', 'втором', 'третьем', 'четвёртом', 'пятом', 'шестом', 'седьмом', 'восьмом', 'девятом', 'десятом'];
const ПОРЯДКОВЫЕ_KK = ['бірінші', 'екінші', 'үшінші', 'төртінші', 'бесінші', 'алтыншы', 'жетінші', 'сегізінші', 'тоғызыншы', 'оныншы'];
const ПОРЯДКОВЫЕ_UZ = ['birinchi', 'ikkinchi', 'uchinchi', 'toʻrtinchi', 'beshinchi', 'oltinchi', 'yettinchi', 'sakkizinchi', 'toʻqqizinchi', 'oʻninchi'];
const ПОРЯДКОВЫЕ_EN = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth'];

/** Гласный от сервиса проверки (кириллица учебной транскрипции: а, и, у, а̄…) → латиница для uz и en. */
const ГЛАСНЫЕ_UZ: Record<string, string> = { а: 'a', и: 'i', у: 'u', 'а̄': 'ā', 'ӣ': 'ī', 'ӯ': 'ū' };
/** kk: фатха — «ә» (владелец 03.12.2026); буква здесь не известна — по умолчанию «ә». */
const ГЛАСНЫЕ_KK: Record<string, string> = { а: 'ә', 'а̄': 'ә̄' };
function гласныйЯзыка(г: string, язык: ЯзыкПодсказок): string {
  if (язык === 'kk') return ГЛАСНЫЕ_KK[г] ?? г;
  return язык === 'uz' || язык === 'en' ? (ГЛАСНЫЕ_UZ[г] ?? г) : г;
}
const ИМЕНИТ_RU = ['первый', 'второй', 'третий', 'четвёртый', 'пятый', 'шестой', 'седьмой', 'восьмой', 'девятый', 'десятый'];

/** «во втором», «в третьем», «в слоге №11» — предложный падеж порядкового (1–10). */
function вПорядковом(н: number): string | null {
  const с = ПОРЯДКОВЫЕ_RU[н - 1];
  return с ? `${н === 2 ? 'во' : 'в'} ${с}` : null;
}

function чтение(з: Замечание, язык: ЯзыкПодсказок): string {
  const п = з.повторы;
  if (!п || з.повторов < 2) return '';
  if (п.length >= з.повторов)
    return язык === 'kk' ? 'әр оқуда, ' : язык === 'uz' ? 'har bir oʻqishda, ' : язык === 'en' ? 'in every reading, ' : 'в каждом чтении, ';
  if (язык === 'kk') return `${п.map((н) => ПОРЯДКОВЫЕ_KK[н - 1]).join(' және ')} оқуда, `;
  if (язык === 'uz') return `${п.map((н) => ПОРЯДКОВЫЕ_UZ[н - 1]).join(' va ')} oʻqishda, `;
  if (язык === 'en') return `in the ${п.map((н) => ПОРЯДКОВЫЕ_EN[н - 1]).join(' and ')} reading, `;
  const [первый, ...ещё] = п.map((н) => ПОРЯДКОВЫЕ_RU[н - 1]);
  return `${п[0] === 2 ? 'во' : 'в'} ${[первый, ...ещё].join(' и ')} чтении, `;
}

/** {где}: слог учебного текста → слово аята → фрагмент → «в одном месте». С {чтение} впереди. */
function где(з: Замечание, язык: ЯзыкПодсказок): string {
  const ч = чтение(з, язык);
  if (з.слог && з.слогТекст) {
    if (язык === 'kk') {
      const п = з.слогов && з.слогов > 1 ? ПОРЯДКОВЫЕ_KK[з.слог - 1] : null;
      return `${ч}${п ? п + ' ' : ''}«${з.слогТекст}» буынында`;
    }
    if (язык === 'uz') {
      const п = з.слогов && з.слогов > 1 ? ПОРЯДКОВЫЕ_UZ[з.слог - 1] : null;
      return `${ч}${п ? п + ' ' : ''}«${з.слогТекст}» boʻgʻinida`;
    }
    if (язык === 'en') {
      const п = з.слогов && з.слогов > 1 ? ПОРЯДКОВЫЕ_EN[з.слог - 1] : null;
      return `${ч}in the ${п ? п + ' ' : ''}syllable “${з.слогТекст}”`;
    }
    const п = з.слогов && з.слогов > 1 ? вПорядковом(з.слог) : 'в';
    return `${ч}${п ?? `в слоге №${з.слог}`}${п ? ' слоге' : ''} «${з.слогТекст}»`;
  }
  if (язык === 'kk') {
    if (з.фрагмент) return `${ч}«${з.фрагмент}» ${з.слово ? 'сөзінде' : 'тұсында'}`;
    return `${ч}бір жерде`;
  }
  if (язык === 'uz') {
    if (з.фрагмент) return `${ч}«${з.фрагмент}» ${з.слово ? 'soʻzida' : 'joyida'}`;
    return `${ч}bir joyda`;
  }
  if (язык === 'en') {
    if (з.фрагмент) return `${ч}in ${з.слово ? 'the word ' : ''}“${з.фрагмент}”`;
    return `${ч}in one place`;
  }
  if (з.фрагмент) return `${ч}в ${з.слово ? 'слове ' : ''}«${з.фрагмент}»`;
  return `${ч}в одном месте`;
}

/** « (кясра — краткое „и“)» — огласовка буквы места, если она известна. */
function харакат(з: Замечание, язык: ЯзыкПодсказок): string {
  const о = з.огласовка ? ХАРАКАТ[з.огласовка.id] : null;
  if (!о || !з.огласовка) return '';
  const шадда =
    з.огласовка.шадда && з.огласовка.id !== 'shadda' ? { ru: 'шадда и ', kk: 'шәдда мен ', uz: 'shadda va ', en: 'shaddah and ' }[язык] : '';
  const звукKk = звукОгласовкиKk(о.звукKk, з.буква ? НАЗВАНИЯ_БУКВ[з.буква.id]?.тр : null);
  const звук = { ru: о.звукRu, kk: звукKk, uz: о.звукUz, en: о.звукEn }[язык];
  return ` (${шадда}${о[язык]} — ${звук})`;
}

/** «ح» (х̣а) — буква места с названием из глоссария. */
function буква(з: Замечание, язык: ЯзыкПодсказок): string | null {
  if (!з.буква) return null;
  const н = НАЗВАНИЯ_БУКВ[з.буква.id];
  const [о, з2] = язык === 'en' ? ['“', '”'] : ['«', '»'];
  return н ? `${о}${з.буква.знак}${з2} (${н[язык]})` : `${о}${з.буква.знак}${з2}`;
}

/** Согласный коротко: «„х“ (خ)» — если у буквы есть буквенная транскрипция, иначе «хамза (ء)». */
function короткийЗвук(звук: { буква: string; id: string }, язык: ЯзыкПодсказок): { текст: string; звучит: boolean } {
  const н = НАЗВАНИЯ_БУКВ[звук.id];
  const тр = (язык === 'uz' ? н?.трUz : язык === 'en' ? н?.трEn : н?.тр) ?? '';
  if (язык === 'en') {
    if (/[a-zḥṣṭḍẓ]/i.test(тр)) return { текст: `“${тр}” (${звук.буква})`, звучит: true };
    return { текст: `${н ? н.en + ' ' : ''}(${звук.буква})`, звучит: false };
  }
  if (/[а-яёәіңғүұқөһa-z]/i.test(тр)) return { текст: `„${тр}“ (${звук.буква})`, звучит: true };
  return { текст: `${н ? н[язык] + ' ' : ''}(${звук.буква})`, звучит: false };
}

/** Описание одного звука: «краткое „и“», «долгое „а“», «звук „х“ (خ)», «хамза (ء)» — без арабского текста слов. */
export function описаниеЗвука(звук: Звук, язык: ЯзыкПодсказок): string {
  if (язык === 'uz') return описаниеЗвукаUz(звук);
  if (язык === 'en') return описаниеЗвукаEn(звук);
  const kk = язык === 'kk';
  switch (звук.вид) {
    case 'гласный':
      if (звук.счёт <= 1) return kk ? `қысқа „${гласныйЯзыка(звук.гласный, 'kk')}“` : `краткое „${звук.гласный}“`;
      return kk ? `ұзын „${гласныйЯзыка(звук.гласный, 'kk')}“` : `долгое „${звук.гласный}“`;
    case 'продление':
      return kk ? `созылған „${гласныйЯзыка(звук.гласный, 'kk')}“` : `протяжное „${звук.гласный}“`;
    case 'согласный': {
      const к = короткийЗвук(звук, язык);
      const двойной = звук.удвоен ? (kk ? 'қос ' : 'двойной ') : '';
      if (к.звучит) return kk ? `${двойной}${к.текст} дыбысы` : `${двойной}звук ${к.текст}`;
      return `${двойной}${к.текст}`;
    }
    case 'гунна':
      return kk ? 'мұрын дыбысы (ғұнна)' : 'носовой звук (гунна)';
    case 'калькаля':
      return kk ? 'серпіліс (қалқала)' : 'отскок (калькаля)';
    default:
      return kk ? 'басқа дыбыс' : 'другой звук';
  }
}

function описаниеЗвукаUz(звук: Звук): string {
  switch (звук.вид) {
    case 'гласный':
      return звук.счёт <= 1 ? `qisqa „${гласныйЯзыка(звук.гласный, 'uz')}“` : `uzun „${гласныйЯзыка(звук.гласный, 'uz')}“`;
    case 'продление':
      return `choʻzilgan „${гласныйЯзыка(звук.гласный, 'uz')}“`;
    case 'согласный': {
      const к = короткийЗвук(звук, 'uz');
      const двойной = звук.удвоен ? 'qoʻsh ' : '';
      return к.звучит ? `${двойной}${к.текст} tovushi` : `${двойной}${к.текст}`;
    }
    case 'гунна':
      return 'burun tovushi (gʻunna)';
    case 'калькаля':
      return 'sapchish (qalqala)';
    default:
      return 'boshqa tovush';
  }
}

function описаниеЗвукаEn(звук: Звук): string {
  switch (звук.вид) {
    case 'гласный':
      return звук.счёт <= 1 ? `short “${гласныйЯзыка(звук.гласный, 'en')}”` : `long “${гласныйЯзыка(звук.гласный, 'en')}”`;
    case 'продление':
      return `drawn-out “${гласныйЯзыка(звук.гласный, 'en')}”`;
    case 'согласный': {
      const к = короткийЗвук(звук, 'en');
      const двойной = звук.удвоен ? 'doubled ' : '';
      return к.звучит ? `the ${двойной}sound ${к.текст}` : `${двойной}${к.текст}`;
    }
    case 'гунна':
      return 'a nasal sound (ghunnah)';
    case 'калькаля':
      return 'a bounce (qalqalah)';
    default:
      return 'another sound';
  }
}

type Согласный = Extract<Звук, { вид: 'согласный' }>;
type Гласный = Extract<Звук, { вид: 'гласный' | 'продление' }>;
const первыйСогласный = (з: Звук[]) => з.find((x): x is Согласный => x.вид === 'согласный');
const первыйГласный = (з: Звук[]) => з.find((x): x is Гласный => x.вид === 'гласный');
const продление = (з: Звук[]) => з.find((x): x is Гласный => x.вид === 'продление');

function начало(з: Замечание, язык: ЯзыкПодсказок): string {
  if (язык === 'kk') return з.уровень === 'подсказка' ? 'Кеңес: ' : 'Өзіңізді тексеріңіз: ';
  if (язык === 'uz') return з.уровень === 'подсказка' ? 'Maslahat: ' : 'Oʻzingizni tekshiring: ';
  if (язык === 'en') return з.уровень === 'подсказка' ? 'Hint: ' : 'Check yourself: ';
  return з.уровень === 'подсказка' ? 'Подсказка: ' : 'Проверьте себя: ';
}

type Тело = (з: Замечание, г: string) => string;

const ТЕЛА: Record<string, Record<ЯзыкПодсказок, Тело>> = {
  // C1.* (табии, муттасиль, лязим, ‘арид, лин; мунфасиль около 1) — каталог §10.3 «C1 (фар‘и)», пример из задания.
  мадд: {
    ru: (з, г) => {
      const N = з.счётОжидался;
      const M = з.счётУслышан;
      if (N && M != null) return `${г} мадд — тяните на ${счётаRu(N)}, у вас прозвучало около ${M}.`;
      if (N) return `${г} мадд — тяните на ${счётаRu(N)}.`;
      return `${г} мадд — гласный здесь тянется. Послушайте свою запись.`;
    },
    kk: (з, г) => {
      const N = з.счётОжидался;
      const M = з.счётУслышан;
      if (N && M != null) return `${г} мәд бар — ${N} харакатқа созыңыз, сізде шамамен ${M} харакат естілді.`;
      if (N) return `${г} мәд бар — ${N} харакатқа созыңыз.`;
      return `${г} мәд бар — мұнда дауысты созылады. Жазбаңызды тыңдаңыз.`;
    },
    uz: (з, г) => {
      const N = з.счётОжидался;
      const M = з.счётУслышан;
      if (N && M != null) return `${г} madd bor — ${N} harakatga choʻzing, sizda taxminan ${M} harakat eshitildi.`;
      if (N) return `${г} madd bor — ${N} harakatga choʻzing.`;
      return `${г} madd bor — bu yerda unli choʻziladi. Yozuvingizni tinglang.`;
    },
    en: (з, г) => {
      const N = з.счётОжидался;
      const M = з.счётУслышан;
      if (N && M != null) return `${г} there is a madd — hold it for ${счётаEn(N)}, yours sounded about ${M}.`;
      if (N) return `${г} there is a madd — hold it for ${счётаEn(N)}.`;
      return `${г} there is a madd — the vowel is lengthened here. Listen to your recording.`;
    },
  },
  // C2 — мадд длиннее нормы.
  C2: {
    ru: (з, г) => {
      const N = з.счётОжидался;
      const M = з.счётУслышан;
      if (N && M != null) return `${г} мадд — ${счётаRu(N)}, у вас дольше, около ${M}. Держите ровный темп, не распевайте.`;
      return `${г} гласный, похоже, протянут дольше нормы. Держите ровный темп, не распевайте.`;
    },
    kk: (з, г) => {
      const N = з.счётОжидался;
      const M = з.счётУслышан;
      if (N && M != null) return `${г} мәд — ${N} харакат, сізде ұзағырақ, шамамен ${M}. Қалыпты қарқынды сақтаңыз, әндетпеңіз.`;
      return `${г} дауысты қалыптан ұзағырақ созылған сияқты. Қалыпты қарқынды сақтаңыз, әндетпеңіз.`;
    },
    uz: (з, г) => {
      const N = з.счётОжидался;
      const M = з.счётУслышан;
      if (N && M != null) return `${г} madd — ${N} harakat, sizda uzunroq, taxminan ${M}. Bir tekis surʼatni saqlang, kuylab yubormang.`;
      return `${г} unli meʼyordan uzunroq choʻzilganga oʻxshaydi. Bir tekis surʼatni saqlang, kuylab yubormang.`;
    },
    en: (з, г) => {
      const N = з.счётОжидался;
      const M = з.счётУслышан;
      if (N && M != null) return `${г} the madd is ${счётаEn(N)}, yours is longer, about ${M}. Keep an even pace, do not sing it out.`;
      return `${г} the vowel seems to be held longer than normal. Keep an even pace, do not sing it out.`;
    },
  },
  // S5.Тайиба — мунфасиль около 2: мягкая подсказка без штрафа (каталог §10.2; кнопки «Не согласен» пока нет).
  'C1.мунфасиль/подсказка': {
    ru: () =>
      'вы читаете мунфасиль на 2 счёта. Так читают по некоторым путям «Тайибат ан-нашр», где действуют и другие условия. В нашем курсе (Шатибийя) — 4–5 счётов.',
    kk: () =>
      'сіз мунфасил мәдді 2 харакатқа оқисыз. Бұлай «Тайибат ан-нашр» бойынша кейбір жолдарда оқиды, онда басқа шарттар да бар. Біздің курста (Шатибия) — 4–5 харакат.',
    uz: () =>
      'siz munfasil maddni 2 harakatga oʻqiyapsiz. Bunday oʻqish «Tayyibat an-nashr»ning baʼzi yoʻllarida bor, u yerda boshqa shartlar ham amal qiladi. Bizning kursda (Shotibiya) — 4–5 harakat.',
    en: () =>
      'you read munfasil at 2 counts. This is how it is read in some routes of “Tayyibat an-Nashr”, where other conditions also apply. In our course (Shatibiyyah) — 4–5 counts.',
  },
  F1: {
    ru: (_, г) => `${г} калькаля — на букве с сукуном лёгкий отскок без гласного. Послушайте свою запись.`,
    kk: (_, г) => `${г} қалқала бар — сукунды әріпте дауыссыз жеңіл серпіліс. Жазбаңызды тыңдаңыз.`,
    uz: (_, г) => `${г} qalqala bor — sukunli harfda unlisiz yengil sapchish. Yozuvingizni tinglang.`,
    en: (_, г) => `${г} there is qalqalah — on a letter with sukun, a light bounce without a vowel. Listen to your recording.`,
  },
  F3: {
    ru: (_, г) => `${г} отскока нет — калькаля бывает только у букв ق ط ب ج د. Закройте слог спокойно.`,
    kk: (_, г) => `${г} серпіліс болмайды — қалқала тек ق ط ب ج د әріптерінде. Буынды тыныш жабыңыз.`,
    uz: (_, г) => `${г} sapchish boʻlmaydi — qalqala faqat ق ط ب ج د harflarida boʻladi. Boʻgʻinni xotirjam yoping.`,
    en: (_, г) => `${г} there is no bounce — qalqalah occurs only on the letters ق ط ب ج د. Close the syllable calmly.`,
  },
  D2: {
    ru: (з, г) => `${г} гунна — носовой звук держится 2 счёта.${з.счётУслышан != null ? ` У вас около ${з.счётУслышан}.` : ''}`,
    kk: (з, г) => `${г} ғұнна бар — мұрын дыбысы 2 харакат ұсталады.${з.счётУслышан != null ? ` Сізде шамамен ${з.счётУслышан}.` : ''}`,
    uz: (з, г) => `${г} gʻunna bor — burun tovushi 2 harakat ushlab turiladi.${з.счётУслышан != null ? ` Sizda taxminan ${з.счётУслышан}.` : ''}`,
    en: (з, г) => `${г} there is ghunnah — the nasal sound is held for 2 counts.${з.счётУслышан != null ? ` Yours is about ${з.счётУслышан}.` : ''}`,
  },
  E1: {
    ru: (_, г) => `${г} нун с сукуном (или танвин) переходит в следующую букву — «н» отдельно не звучит. Читайте слитно.`,
    kk: (_, г) => `${г} сукунды нун (не тәнуин) келесі әріпке кірігеді — «н» бөлек айтылмайды. Біріктіріп оқыңыз.`,
    uz: (_, г) => `${г} sukunli nun (yoki tanvin) keyingi harfga qoʻshilib ketadi — «n» alohida aytilmaydi. Qoʻshib oʻqing.`,
    en: (_, г) => `${г} nun with sukun (or tanween) merges into the next letter — the “n” is not pronounced separately. Read it joined.`,
  },
  // B1 / B1 (слог) — каталог §10.3: «на букве {буква_рус} — {харакат_ru}, а прозвучало «{услышано}»» (услышано — описание).
  B1: {
    ru: (з, г) => {
      const б = буква(з, 'ru');
      const о = з.огласовка ? ХАРАКАТ[з.огласовка.id] : null;
      const усл = первыйГласный(з.звукУслышан);
      const ожид = первыйГласный(з.звукОжидался);
      if (б && о && усл && !(ожид && ожид.гласный === усл.гласный && ожид.счёт === усл.счёт))
        return `${г} на букве ${б} — ${о.ru} (${о.звукRu}), а прозвучало ${описаниеЗвука(усл, 'ru')}. Посмотрите на знак и прочитайте ещё раз.`;
      return `${г}${харакат(з, 'ru')} огласовка прозвучала иначе. Посмотрите на знак над или под буквой и прочитайте ещё раз.`;
    },
    kk: (з, г) => {
      const б = буква(з, 'kk');
      const о = з.огласовка ? ХАРАКАТ[з.огласовка.id] : null;
      const усл = первыйГласный(з.звукУслышан);
      const ожид = первыйГласный(з.звукОжидался);
      if (б && о && усл && !(ожид && ожид.гласный === усл.гласный && ожид.счёт === усл.счёт))
        return `${г} ${б} әрпінде — ${о.kk} (${о.звукKk}), ал сізде ${описаниеЗвука(усл, 'kk')} естілді. Белгіге қарап, қайта оқыңыз.`;
      return `${г}${харакат(з, 'kk')} харакат басқаша естілді. Әріптің үстіндегі не астындағы белгіге қарап, қайта оқыңыз.`;
    },
    uz: (з, г) => {
      const б = буква(з, 'uz');
      const о = з.огласовка ? ХАРАКАТ[з.огласовка.id] : null;
      const усл = первыйГласный(з.звукУслышан);
      const ожид = первыйГласный(з.звукОжидался);
      if (б && о && усл && !(ожид && ожид.гласный === усл.гласный && ожид.счёт === усл.счёт))
        return `${г} ${б} harfida — ${о.uz} (${о.звукUz}), sizda esa ${описаниеЗвука(усл, 'uz')} eshitildi. Belgiga qarab, qayta oʻqing.`;
      return `${г}${харакат(з, 'uz')} harakat boshqacha eshitildi. Harfning ustidagi yoki ostidagi belgiga qarab, qayta oʻqing.`;
    },
    en: (з, г) => {
      const б = буква(з, 'en');
      const о = з.огласовка ? ХАРАКАТ[з.огласовка.id] : null;
      const усл = первыйГласный(з.звукУслышан);
      const ожид = первыйГласный(з.звукОжидался);
      if (б && о && усл && !(ожид && ожид.гласный === усл.гласный && ожид.счёт === усл.счёт))
        return `${г} on the letter ${б} — ${о.en} (${о.звукEn}), but we heard ${описаниеЗвука(усл, 'en')}. Look at the mark and read again.`;
      return `${г}${харакат(з, 'en')} the vowel mark sounded different. Look at the mark above or below the letter and read again.`;
    },
  },
  // B2 — каталог §10.3: краткий гласный протянут (1 счёт). Сервис: вставка букв мадда после своего гласного.
  B2: {
    ru: (з, г) => {
      const п = продление(з.звукУслышан);
      const около = п ? `, около ${счётаRu(п.счёт)}` : '';
      return `${г}${харакат(з, 'ru')} гласный прозвучал протяжно${около}. Это краткий гласный — 1 счёт, не тяните его.`;
    },
    kk: (з, г) => {
      const п = продление(з.звукУслышан);
      const около = п ? `, шамамен ${п.счёт} харакат` : '';
      return `${г}${харакат(з, 'kk')} дауысты созылып естілді${около}. Бұл қысқа дауысты — 1 харакат, оны созбаңыз.`;
    },
    uz: (з, г) => {
      const п = продление(з.звукУслышан);
      const около = п ? `, taxminan ${п.счёт} harakat` : '';
      return `${г}${харакат(з, 'uz')} unli choʻzilib eshitildi${около}. Bu qisqa unli — 1 harakat, uni choʻzmang.`;
    },
    en: (з, г) => {
      const п = продление(з.звукУслышан);
      const около = п ? `, about ${счётаEn(п.счёт)}` : '';
      return `${г}${харакат(з, 'en')} the vowel sounded drawn out${около}. This is a short vowel — 1 count, do not lengthen it.`;
    },
  },
  // A1 — каталог §10.3: «буква {буква_рус} прозвучала как «{услышано}»» (услышано — звук с буквой, не слово).
  A1: {
    ru: (з, г) => {
      const б = буква(з, 'ru');
      const усл = первыйСогласный(з.звукУслышан);
      const иначе = усл && усл.буква !== з.буква?.знак ? `как ${описаниеЗвука(усл, 'ru')}` : 'иначе';
      if (б) return `${г} буква ${б} прозвучала ${иначе}. Вспомните, как произносится эта буква, и прочитайте ещё раз.`;
      return `${г} буква прозвучала иначе. Вспомните подсказку по произношению из урока этой буквы и прочитайте ещё раз.`;
    },
    kk: (з, г) => {
      const б = буква(з, 'kk');
      const усл = первыйСогласный(з.звукУслышан);
      const иначе = усл && усл.буква !== з.буква?.знак ? `${описаниеЗвука(усл, 'kk')} болып` : 'басқаша';
      if (б) return `${г} ${б} әрпі ${иначе} естілді. Осы әріптің айтылуын еске алып, қайта оқыңыз.`;
      return `${г} әріп басқаша естілді. Осы әріп сабағындағы айту кеңесін еске алып, қайта оқыңыз.`;
    },
    uz: (з, г) => {
      const б = буква(з, 'uz');
      const усл = первыйСогласный(з.звукУслышан);
      const иначе = усл && усл.буква !== з.буква?.знак ? `${описаниеЗвука(усл, 'uz')} boʻlib` : 'boshqacha';
      if (б) return `${г} ${б} harfi ${иначе} eshitildi. Bu harf qanday talaffuz qilinishini eslang va qayta oʻqing.`;
      return `${г} harf boshqacha eshitildi. Shu harf darsidagi talaffuz maslahatini eslang va qayta oʻqing.`;
    },
    en: (з, г) => {
      const б = буква(з, 'en');
      const усл = первыйСогласный(з.звукУслышан);
      const иначе = усл && усл.буква !== з.буква?.знак ? `like ${описаниеЗвука(усл, 'en')}` : 'different';
      if (б) return `${г} the letter ${б} sounded ${иначе}. Recall how this letter is pronounced and read again.`;
      return `${г} the letter sounded different. Recall the pronunciation tip from this letter's lesson and read again.`;
    },
  },
  A2: {
    ru: (з, г) => {
      const б = буква(з, 'ru');
      return `${г} не прозвучала буква${б ? ' ' + б : ''} — без неё слово меняется. Прочитайте ещё раз, не пропуская её.`;
    },
    kk: (з, г) => {
      const б = буква(з, 'kk');
      return `${г} ${б ? б + ' әрпі' : 'бір әріп'} естілмеді — онсыз сөз өзгереді. Оны түсірмей, қайта оқыңыз.`;
    },
    uz: (з, г) => {
      const б = буква(з, 'uz');
      return `${г} ${б ? б + ' harfi' : 'bir harf'} eshitilmadi — usiz soʻz oʻzgaradi. Uni tushirib qoldirmasdan qayta oʻqing.`;
    },
    en: (з, г) => {
      const б = буква(з, 'en');
      return `${г} the letter${б ? ' ' + б : ''} was not heard — without it the word changes. Read again without skipping it.`;
    },
  },
  // A3 — каталог §10.3: «прозвучал лишний звук «{услышано}». Прочитайте без него». После гласного — «коротко».
  A3: {
    ru: (з, г) => {
      const усл = первыйСогласный(з.звукУслышан);
      const к = усл ? короткийЗвук(усл, 'ru') : null;
      const что = к ? (к.звучит ? ` ${к.текст}` : ` — ${к.текст} —`) : '';
      const после = з.вставка === 'после_гласного' ? ' после гласного' : з.вставка === 'после_согласного' ? ' после буквы' : '';
      const коротко = з.вставка === 'после_гласного' ? 'коротко, ' : '';
      return `${г}${харакат(з, 'ru')} прозвучал лишний звук${что}${после}. Прочитайте ${коротко}без него.`.replace(' —.', '.');
    },
    kk: (з, г) => {
      const усл = первыйСогласный(з.звукУслышан);
      const к = усл ? короткийЗвук(усл, 'kk') : null;
      const дыбыс = к ? (к.звучит ? `${к.текст} дыбысы` : `дыбыс — ${к.текст}`) : 'дыбыс';
      const после = з.вставка === 'после_гласного' ? 'дауыстыдан кейін ' : з.вставка === 'после_согласного' ? 'әріптен кейін ' : '';
      const коротко = з.вставка === 'после_гласного' ? 'Қысқа, онсыз' : 'Онсыз';
      return `${г}${харакат(з, 'kk')} ${после}артық ${дыбыс} естілді. ${коротко} оқыңыз.`;
    },
    uz: (з, г) => {
      const усл = первыйСогласный(з.звукУслышан);
      const к = усл ? короткийЗвук(усл, 'uz') : null;
      const товуш = к ? (к.звучит ? `${к.текст} tovushi` : `tovush — ${к.текст}`) : 'tovush';
      const после = з.вставка === 'после_гласного' ? 'unlidan keyin ' : з.вставка === 'после_согласного' ? 'harfdan keyin ' : '';
      const коротко = з.вставка === 'после_гласного' ? 'Qisqa, usiz' : 'Usiz';
      return `${г}${харакат(з, 'uz')} ${после}ortiqcha ${товуш} eshitildi. ${коротко} oʻqing.`;
    },
    en: (з, г) => {
      const усл = первыйСогласный(з.звукУслышан);
      const к = усл ? короткийЗвук(усл, 'en') : null;
      const что = к ? (к.звучит ? ` ${к.текст}` : ` — ${к.текст} —`) : '';
      const после = з.вставка === 'после_гласного' ? ' after the vowel' : з.вставка === 'после_согласного' ? ' after the letter' : '';
      const коротко = з.вставка === 'после_гласного' ? 'briefly, ' : '';
      return `${г}${харакат(з, 'en')} an extra sound${что} was heard${после}. Read it ${коротко}without it.`;
    },
  },
};

/** Общий шаблон (вид «таджвид», код T и всё незнакомое) — без утверждений о правиле. */
const ОБЩИЙ = {
  ru: (з: Замечание) =>
    з.фрагмент ? `прочитайте «${з.фрагмент}» ещё раз внимательно и послушайте свою запись.` : 'прочитайте ещё раз внимательно и послушайте свою запись.',
  kk: (з: Замечание) =>
    з.фрагмент ? `«${з.фрагмент}» тұсын мұқият қайта оқып, жазбаңызды тыңдаңыз.` : 'мұқият қайта оқып, жазбаңызды тыңдаңыз.',
  uz: (з: Замечание) =>
    з.фрагмент ? `«${з.фрагмент}» joyini diqqat bilan qayta oʻqing va yozuvingizni tinglang.` : 'diqqat bilan qayta oʻqing va yozuvingizni tinglang.',
  en: (з: Замечание) =>
    з.фрагмент ? `read “${з.фрагмент}” again carefully and listen to your recording.` : 'read again carefully and listen to your recording.',
};

function ключШаблона(з: Замечание): string | null {
  if (з.код === 'C1.мунфасиль' && з.уровень === 'подсказка') return 'C1.мунфасиль/подсказка';
  if (з.код === 'C2') return 'C2';
  if (з.код.startsWith('C1') || (з.вид === 'мадд' && !з.код)) return 'мадд';
  if (з.код in ТЕЛА) return з.код;
  if (з.вид === 'огласовка') return 'B1';
  if (з.вид === 'буква') return 'A1';
  if (з.вид === 'калькаля') return 'F1';
  if (з.вид === 'гунна') return 'D2';
  if (з.вид === 'идгам') return 'E1';
  return null;
}

export function текстЗамечания(з: Замечание, язык: ЯзыкПодсказок): string {
  const ключ = ключШаблона(з);
  const тело = ключ ? ТЕЛА[ключ][язык](з, где(з, язык)) : ОБЩИЙ[язык](з);
  return начало(з, язык) + тело;
}

/** Подпись к выделенному на экране месту (видна под текстом и читается диктором): «Выделено: второй слог «إِ»». */
export function подписьПодсветки(з: Замечание, язык: ЯзыкПодсказок): string | null {
  if (!з.фрагмент) return null;
  if (язык === 'uz') {
    const уровень = з.уровень === 'подсказка' ? 'maslahat' : 'oʻzingizni tekshiring';
    if (з.слог && з.слогТекст) {
      const п = ПОРЯДКОВЫЕ_UZ[з.слог - 1];
      return `Belgilandi: ${п ? п + ' ' : ''}«${з.слогТекст}» boʻgʻini — ${уровень}`;
    }
    return `Belgilandi: «${з.фрагмент}» — ${уровень}`;
  }
  if (язык === 'en') {
    const уровень = з.уровень === 'подсказка' ? 'hint' : 'check yourself';
    if (з.слог && з.слогТекст) {
      const п = ПОРЯДКОВЫЕ_EN[з.слог - 1];
      return `Highlighted: ${п ? п + ' ' : ''}syllable “${з.слогТекст}” — ${уровень}`;
    }
    return `Highlighted: “${з.фрагмент}” — ${уровень}`;
  }
  const kk = язык === 'kk';
  const уровень = з.уровень === 'подсказка' ? (kk ? 'кеңес' : 'подсказка') : kk ? 'өзіңізді тексеріңіз' : 'проверьте себя';
  if (з.слог && з.слогТекст) {
    const п = (kk ? ПОРЯДКОВЫЕ_KK : ИМЕНИТ_RU)[з.слог - 1];
    const что = kk ? `${п ? п + ' ' : ''}буын «${з.слогТекст}»` : `${п ? п + ' ' : ''}слог «${з.слогТекст}»`;
    return kk ? `Белгіленді: ${что} — ${уровень}` : `Выделено: ${что} — ${уровень}`;
  }
  return kk ? `Белгіленді: «${з.фрагмент}» — ${уровень}` : `Выделено: «${з.фрагмент}» — ${уровень}`;
}

export function текстБезЗамечаний(язык: ЯзыкПодсказок): string {
  return {
    ru: 'Мы не услышали расхождений. Проверка ИИ может ошибаться.',
    kk: 'Біз айырмашылық естімедік. ЖИ тексеруі қателесуі мүмкін.',
    uz: 'Biz farq eshitmadik. SI tekshiruvi xato qilishi mumkin.',
    en: 'We did not hear any differences. The AI check can make mistakes.',
  }[язык];
}

const ПЛОХОЙ_ЗВУК: Record<ПричинаПлохогоЗвука, Record<ЯзыкПодсказок, string>> = {
  коротко: {
    ru: 'Плохо слышно: запись слишком короткая. Это не ошибка — запишите ещё раз.',
    kk: 'Нашар естіледі: жазба тым қысқа. Бұл қате емес — қайта жазыңыз.',
    uz: 'Yaxshi eshitilmayapti: yozuv juda qisqa. Bu xato emas — qayta yozib oling.',
    en: 'Hard to hear: the recording is too short. This is not a mistake — record again.',
  },
  длинно: {
    ru: 'Запись длиннее 20 секунд — такую проверка не принимает. Это не ошибка — прочитайте задание и запишите ещё раз.',
    kk: 'Жазба 20 секундтан ұзын — тексеру мұндайды қабылдамайды. Бұл қате емес — тапсырманы оқып, қайта жазыңыз.',
    uz: 'Yozuv 20 soniyadan uzun — tekshiruv bunday yozuvni qabul qilmaydi. Bu xato emas — topshiriqni oʻqing va qayta yozib oling.',
    en: 'The recording is longer than 20 seconds — the check does not accept it. This is not a mistake — read the task and record again.',
  },
  тихо: {
    ru: 'Плохо слышно: слишком тихо. Это не ошибка — запишите ещё раз, чуть громче или ближе к микрофону.',
    kk: 'Нашар естіледі: дыбыс тым ақырын. Бұл қате емес — сәл қаттырақ не микрофонға жақынырақ болып, қайта жазыңыз.',
    uz: 'Yaxshi eshitilmayapti: juda past. Bu xato emas — biroz balandroq yoki mikrofonga yaqinroq boʻlib, qayta yozib oling.',
    en: 'Hard to hear: too quiet. This is not a mistake — record again, a little louder or closer to the microphone.',
  },
  перегруз: {
    ru: 'Плохо слышно: звук перегружен — слишком громко или близко. Это не ошибка — запишите ещё раз чуть дальше от микрофона.',
    kk: 'Нашар естіледі: дыбыс тым қатты не тым жақын. Бұл қате емес — микрофоннан сәл алысырақ болып, қайта жазыңыз.',
    uz: 'Yaxshi eshitilmayapti: ovoz haddan tashqari baland yoki juda yaqin. Bu xato emas — mikrofondan biroz uzoqroq boʻlib, qayta yozib oling.',
    en: 'Hard to hear: the sound is overloaded — too loud or too close. This is not a mistake — record again a little further from the microphone.',
  },
  испорчено: {
    ru: 'Плохо слышно: запись не разобрать. Это не ошибка — запишите ещё раз.',
    kk: 'Нашар естіледі: жазбаны тану мүмкін болмады. Бұл қате емес — қайта жазыңыз.',
    uz: 'Yaxshi eshitilmayapti: yozuvni tushunib boʻlmadi. Bu xato emas — qayta yozib oling.',
    en: 'Hard to hear: the recording could not be made out. This is not a mistake — record again.',
  },
  не_то: {
    ru: 'Похоже, прочитано не то, что в задании. Послушайте задание и запишите ещё раз.',
    kk: 'Тапсырмадағыдан басқа нәрсе оқылған сияқты. Тапсырманы тыңдап, қайта жазыңыз.',
    uz: 'Topshiriqdagidan boshqa narsa oʻqilganga oʻxshaydi. Topshiriqni tinglang va qayta yozib oling.',
    en: 'It seems something other than the task was read. Listen to the task and record again.',
  },
  другое: {
    ru: 'Плохо слышно. Это не ошибка — запишите ещё раз в тихом месте.',
    kk: 'Нашар естіледі. Бұл қате емес — тыныш жерде қайта жазыңыз.',
    uz: 'Yaxshi eshitilmayapti. Bu xato emas — tinch joyda qayta yozib oling.',
    en: 'Hard to hear. This is not a mistake — record again in a quiet place.',
  },
};

export function текстПлохогоЗвука(причина: ПричинаПлохогоЗвука, язык: ЯзыкПодсказок): string {
  return (ПЛОХОЙ_ЗВУК[причина] ?? ПЛОХОЙ_ЗВУК['другое'])[язык];
}

const ОШИБКИ: Record<ОшибкаПроверки, Record<ЯзыкПодсказок, string>> = {
  'нет-сети': {
    ru: 'Нет связи с сервером проверки. Проверьте интернет и нажмите «Проверить» ещё раз.',
    kk: 'Тексеру серверімен байланыс жоқ. Интернетті тексеріп, «Тексеру» түймесін қайта басыңыз.',
    uz: 'Tekshiruv serveri bilan aloqa yoʻq. Internetni tekshiring va «Tekshirish» tugmasini yana bosing.',
    en: 'No connection to the check server. Check your internet and tap “Check” again.',
  },
  занят: {
    ru: 'Сервис проверки сейчас занят. Попробуйте ещё раз через несколько секунд.',
    kk: 'Тексеру қызметі қазір бос емес. Бірнеше секундтан кейін қайталап көріңіз.',
    uz: 'Tekshiruv xizmati hozir band. Bir necha soniyadan keyin yana urinib koʻring.',
    en: 'The check service is busy right now. Try again in a few seconds.',
  },
  таймаут: {
    ru: 'Проверка не успела ответить за 20 секунд. Попробуйте ещё раз.',
    kk: 'Тексеру 20 секундта жауап бере алмады. Қайталап көріңіз.',
    uz: 'Tekshiruv 20 soniya ichida javob bera olmadi. Yana urinib koʻring.',
    en: 'The check did not respond within 20 seconds. Please try again.',
  },
  запись: {
    ru: 'Не получилось подготовить запись для проверки. Запишите ещё раз.',
    kk: 'Жазбаны тексеруге дайындау мүмкін болмады. Қайта жазыңыз.',
    uz: 'Yozuvni tekshiruvga tayyorlab boʻlmadi. Qayta yozib oling.',
    en: 'Could not prepare the recording for the check. Record again.',
  },
  большая: {
    ru: 'Запись слишком большая для проверки. Прочитайте короче и запишите ещё раз.',
    kk: 'Жазба тексеру үшін тым үлкен. Қысқарақ оқып, қайта жазыңыз.',
    uz: 'Yozuv tekshiruv uchun juda katta. Qisqaroq oʻqing va qayta yozib oling.',
    en: 'The recording is too large for the check. Read a shorter part and record again.',
  },
  недоступно: {
    ru: 'Проверка сейчас недоступна. Запись можно послушать самому.',
    kk: 'Тексеру қазір қолжетімсіз. Жазбаны өзіңіз тыңдай аласыз.',
    uz: 'Tekshiruv hozir mavjud emas. Yozuvni oʻzingiz tinglashingiz mumkin.',
    en: 'The check is unavailable right now. You can listen to the recording yourself.',
  },
  отменено: { ru: '', kk: '', uz: '', en: '' },
};

export function текстОшибкиПроверки(ошибка: ОшибкаПроверки, язык: ЯзыкПодсказок): string {
  return (ОШИБКИ[ошибка] ?? ОШИБКИ['недоступно'])[язык];
}
