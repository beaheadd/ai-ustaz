/**
 * SEO-страницы группы 2 — алфавит и таджвид (scripts/seo-pages.mjs):
 *   /<я>/alphabet/            — 28 букв по порядку «Муаллим сани» и видеоуроки (9 языков);
 *   /<я>/alphabet/<буква>     — буква: формы, соединение, произношение, огласовки, учебные слова, похожие буквы, махрадж,
 *                               видеоурок (если есть на языке страницы) с VideoObject, кнопка «Перейти к заданиям» (9 языков);
 *   /<я>/tajweed/             — цвета таджвида: 11 правил приложения, уроки курса (ru, kk, uz, en — языки правил);
 *   /<я>/tajweed/makharij/    — 17 махраджей Ибн аль-Джазари; /<я>/tajweed/makharij/<id> — махрадж (ru, kk — языки
 *                               описаний content/makharij.json; на остальных в приложении описание по-русски — не дублируем).
 *
 * Данные — только свои проверенные, те же, что в приложении (ничего не сочиняем):
 *   буквы — content/letters.json (kk-названия — таблица владельца «Араб әрпі»), названия — alifba/data.ts названиеБуквы
 *   (ar, ur — арабские; tr, id, bn — en, как в приложении); огласовки — content/harakat.json; учебные слова —
 *   content/alifba/words.json (не Коран, черновик) через alifba/words.ts; ролики — content/alifba/videos.json через
 *   alifba/video.ts проверитьВидео (только свои файлы /aiustaz-media/…), серии — content/alifba/episodes.json, даты
 *   роликов — content/alifba/video-dates.json; строки экрана — словари приложения (AlifbaScreen, TajweedLegend,
 *   makharij/common); правила таджвида и цвета — quran/tajweed.ts; махраджи — content/makharij.json.
 * Ведущий 02.12.2026: видео уроков 1–5 (8 языков, без ar), серии 1–7 (03.12.2026: + уроки 6 и 7); у серий без ролика — страница буквы с
 *   заданиями без видео. Задания — ссылка в приложение (#/alifba/train?n=<номер>) с utm_source=seo и кампанией серии
 *   alifba-sNN, как у коротких ссылок /a/<серия>/<язык>.html: сами короткие ссылки помечены utm_source=youtube (для
 *   описаний роликов) — с SEO-страницы они записали бы переход в YouTube.
 * Правила CLAUDE.md: в роликах «Әліппе» голос синтезирован — подпись на странице и в описании VideoObject (правило 7);
 *   ни YouTube, ни встраивания — играет свой файл (владелец 02.12.2026); арабские учебные записи — класс uc (check-seo:
 *   без знаков мусхафа); бейт «Мукаддимы» не публикуем (в content/makharij.json помечен «сверить с изданием»);
 *   плашки «черновик» — там же, где в приложении (буквы, цвета таджвида, махраджи).
 *
 * Контракт: страницыАлфавита({ вид }) → { страницы, блокХаба(язык), предупреждения }; ЯЗЫКИ_ТАДЖВИДА, ЯЗЫКИ_МАХРАДЖЕЙ;
 *   словарьИзTsx(файл, имя) → объект словаря экрана (литерал создатьСловарь в исходнике приложения).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ТЕКСТЫ, подставить } from './seo-texts.mjs';
import { ЯЗЫКИ_SEO, ДОМЕН, ЯЗЫК_HTML, адрес, экр, оболочка, ссылкаПриложения } from './seo-shell.mjs';

const корень = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const контент = path.join(корень, '..', 'content');
const json = (ф) => JSON.parse(fs.readFileSync(ф, 'utf8'));

export const ЯЗЫКИ_ТАДЖВИДА = ['ru', 'kk', 'uz', 'en'];
export const ЯЗЫКИ_МАХРАДЖЕЙ = ['ru', 'kk'];
const ЛОКАЛЬ = { ru: 'ru', kk: 'kk', uz: 'uz', en: 'en', ar: 'ar', tr: 'tr', id: 'id', ur: 'ur', bn: 'bn' };

/** Словарь экрана приложения: литерал после «<имя> = создатьСловарь(» (строки — свои, из исходника; не чужой код). */
export function словарьИзTsx(файл, имя) {
  const с = fs.readFileSync(path.join(корень, файл), 'utf8');
  const м = с.indexOf(`${имя} = создатьСловарь(`);
  if (м < 0) throw new Error(`seo-alphabet: нет «${имя} = создатьСловарь(» в ${файл}`);
  const начало = с.indexOf('{', м);
  let глубина = 0;
  let кавычка = null;
  for (let i = начало; i < с.length; i++) {
    const ч = с[i];
    if (кавычка) {
      if (ч === '\\') i++;
      else if (ч === кавычка) кавычка = null;
      continue;
    }
    if (ч === "'" || ч === '"' || ч === '`') кавычка = ч;
    else if (ч === '{') глубина++;
    else if (ч === '}' && --глубина === 0) {
      const литерал = с.slice(начало, i + 1);
      if (/\$\{|=>|\bfunction\b|\(/.test(литерал.replace(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"/g, "''"))) throw new Error(`seo-alphabet: словарь ${имя} в ${файл} — не простой литерал`);
      return new Function(`return ${литерал}`)();
    }
  }
  throw new Error(`seo-alphabet: словарь ${имя} в ${файл} не закрыт`);
}

/** Строки страниц группы 2 (ru — основной; остальные — черновики для редактора-носителя, как все тексты SEO). */
const Т = {
  ru: {
    раздел: 'Алфавит', h1: 'Арабский алфавит',
    титул: 'Арабский алфавит: 28 букв, видеоуроки и задания | AI Ustaz',
    описание: 'Все 28 букв арабского алфавита по порядку «Муаллим сани»: как пишется каждая буква, огласовки, примеры слов и видеоуроки. Бесплатно и без рекламы.',
    видеоуроки: 'Видеоуроки', урок: 'Урок {n}',
    бТитул: 'Буква {N} ({z}) — арабский алфавит | AI Ustaz', бH1: 'Буква {N} — {z}',
    бОписание: 'Буква {N} ({z}) арабского алфавита: как пишется отдельно, в начале, середине и конце слова, огласовки и примеры слов{видео}. Бесплатно и без рекламы.',
    сВидео: ', видеоурок', вНазвание: 'Арабский алфавит, урок {n}: буква {N}',
    синтез: 'В видео — синтезированный голос.', кУроку: 'Урок {n} курса «Арабский алфавит»',
    махрадж: 'Откуда звук: махрадж № {n} — {название}',
    раздТ: 'Таджвид', тТитул: 'Цвета таджвида: 11 правил чтения Корана | AI Ustaz', тH1: 'Таджвид по цветам',
    тОписание: 'Что значат цвета таджвида в AI Ustaz: гунна, идгам, ихфа, икляб, калькаля и мадды — с длительностью в счётах и уроком курса. Бесплатно.',
    тВступление: 'В приложении AI Ustaz текст Корана (Tanzil) можно показать с цветами таджвида: сами буквы не меняются, меняется только цвет. Ниже — что значит каждый цвет и в каком уроке курса разбирается правило.',
    мРаздел: 'Махраджи', мТитул: 'Махраджи: 17 мест выхода звуков арабских букв | AI Ustaz', мH1: 'Махраджи — откуда выходит звук',
    мОписание: '17 махраджей по Ибн аль-Джазари: откуда выходит звук каждой арабской буквы — полость, горло, язык, губы и нос. Бесплатно в AI Ustaz.',
    мПТитул: 'Махрадж № {n}: {название} | AI Ustaz', мПH1: 'Махрадж № {n}: {название}', буквы: 'Буквы', область: 'Область',
    мВсе: 'Все 17 махраджей', мСсылка: 'Как произносить буквы — 17 махраджей',
  },
  kk: {
    раздел: 'Араб әліппесі', h1: 'Араб әліппесі',
    титул: 'Араб әліппесі: 28 әріп және бейнесабақтар | AI Ustaz',
    описание: 'Араб әліппесінің 28 әрпі «Муаллим сани» ретімен: әр әріптің жазылуы, қозғалыс белгілері, сөз мысалдары және бейнесабақтар. Тегін, жарнамасыз.',
    видеоуроки: 'Бейнесабақтар', урок: '{n}-сабақ',
    бТитул: '{N} әрпі ({z}) — Араб әліппесі | AI Ustaz', бH1: '{N} әрпі — {z}',
    бОписание: '{N} әрпі ({z}): сөздің басында, ортасында және соңында қалай жазылады, қозғалыс белгілері мен сөз мысалдары{видео}. Тегін, жарнамасыз.',
    сВидео: ', бейнесабақ', вНазвание: 'Араб әліппесі, {n}-сабақ: {N} әрпі',
    синтез: 'Бейнеде — синтезделген дауыс.', кУроку: '«Араб әліппесі» курсының {n}-сабағы',
    махрадж: 'Дыбыс шығатын жер: {n}-махраж — {название}',
    раздТ: 'Тәжуид', тТитул: 'Тәжуид түстері: Құран оқудың 11 ережесі | AI Ustaz', тH1: 'Тәжуид түстері',
    тОписание: 'AI Ustaz-тағы тәжуид түстерінің мағынасы: ғұнна, идғам, ихфа, иқлаб, қалқала және мәдтер — санақ ұзақтығы мен курс сабағы. Тегін.',
    тВступление: 'AI Ustaz қосымшасында Құран мәтінін (Tanzil) тәжуид түстерімен көрсетуге болады: әріптердің өзі өзгермейді, тек түсі өзгереді. Төменде — әр түстің мағынасы және ереже курстың қай сабағында өтетіні.',
    мРаздел: 'Махраждар', мТитул: 'Махраждар: араб әріптерінің 17 шығу орны | AI Ustaz', мH1: 'Махраждар — дыбыс қайдан шығады',
    мОписание: 'Ибн әл-Жазари бойынша 17 махраж: әр араб әрпінің дыбысы қайдан шығады — ауыз қуысы, жұтқыншақ, тіл, ерін және мұрын. AI Ustaz-та тегін.',
    мПТитул: '{n}-махраж: {название} | AI Ustaz', мПH1: '{n}-махраж: {название}', буквы: 'Әріптер', область: 'Аймақ',
    мВсе: 'Барлық 17 махраж', мСсылка: 'Әріптер қалай айтылады — 17 махраж',
  },
  uz: {
    раздел: 'Arab alifbosi', h1: 'Arab alifbosi',
    титул: 'Arab alifbosi: 28 harf va videodarslar | AI Ustaz',
    описание: 'Arab alifbosining 28 harfi «Muallimi soniy» tartibida: har bir harfning yozilishi, harakatlar, soʻz misollari va videodarslar. Bepul, reklamasiz.',
    видеоуроки: 'Videodarslar', урок: '{n}-dars',
    бТитул: '{N} harfi ({z}) — Arab alifbosi | AI Ustaz', бH1: '{N} harfi — {z}',
    бОписание: '{N} harfi ({z}): alohida, soʻz boshida, oʻrtasida va oxirida qanday yoziladi, harakatlar va soʻz misollari{видео}. Bepul, reklamasiz.',
    сВидео: ', videodars', вНазвание: 'Arab alifbosi, {n}-dars: {N} harfi',
    синтез: 'Videoda sintez qilingan ovoz ishlatilgan.', кУроку: '«Arab alifbosi» kursining {n}-darsi',
    махрадж: '',
    раздТ: 'Tajvid', тТитул: 'Tajvid ranglari: Qurʼon oʻqishning 11 qoidasi | AI Ustaz', тH1: 'Tajvid ranglari',
    тОписание: 'AI Ustazdagi tajvid ranglari nimani bildiradi: gʻunna, idgʻom, ixfo, iqlob, qalqala va maddlar — harakat soni va kurs darsi bilan. Bepul.',
    тВступление: 'AI Ustaz ilovasida Qurʼon matnini (Tanzil) tajvid ranglari bilan koʻrsatish mumkin: harflarning oʻzi oʻzgarmaydi, faqat rangi oʻzgaradi. Quyida — har bir rang nimani bildiradi va qoida kursning qaysi darsida oʻtiladi.',
  },
  en: {
    раздел: 'Alphabet', h1: 'Arabic Alphabet',
    титул: 'Arabic Alphabet: 28 letters with video lessons | AI Ustaz',
    описание: 'All 28 letters of the Arabic alphabet in “Muallim Sani” order: how each letter is written, vowel marks, example words and video lessons. Free, no ads.',
    видеоуроки: 'Video lessons', урок: 'Lesson {n}',
    бТитул: 'The letter {N} ({z}) — Arabic Alphabet | AI Ustaz', бH1: 'The letter {N} — {z}',
    бОписание: 'The Arabic letter {N} ({z}): how it is written alone, at the start, middle and end of a word, vowel marks, example words{видео}. Free, no ads.',
    сВидео: ', plus a video lesson', вНазвание: 'Arabic Alphabet, lesson {n}: the letter {N}',
    синтез: 'The video uses a synthesized voice.', кУроку: 'Lesson {n} of the “Arabic Alphabet” course',
    махрадж: '',
    раздТ: 'Tajweed', тТитул: 'Tajweed colours: 11 rules of Quran recitation | AI Ustaz', тH1: 'Tajweed colours',
    тОписание: 'What the tajweed colours in AI Ustaz mean: ghunnah, idgham, ikhfa, iqlab, qalqalah and madd — with counts and the course lesson. Free.',
    тВступление: 'In the AI Ustaz app the text of the Quran (Tanzil) can be shown with tajweed colours: the letters themselves do not change, only their colour. Below is what each colour means and which lesson of the course covers the rule.',
  },
  ar: {
    раздел: 'الحروف', h1: 'الحروف العربية',
    титул: 'الحروف العربية: 28 حرفًا بأشكالها وحركاتها | AI Ustaz',
    описание: 'الحروف العربية الثمانية والعشرون بترتيب «المعلم الثاني»: كيف يُكتب كل حرف، والحركات، وأمثلة الكلمات، ومهام قصيرة. مجانًا وبلا إعلانات.',
    видеоуроки: 'الدروس المرئية', урок: 'الدرس {n}',
    бТитул: 'حرف {N} ({z}) — الحروف العربية | AI Ustaz', бH1: 'حرف {N} — {z}',
    бОписание: 'حرف {N} ({z}): كيف يُكتب منفصلًا وفي أول الكلمة ووسطها وآخرها، مع الحركات وأمثلة الكلمات{видео}. مجانًا وبلا إعلانات.',
    сВидео: '، ودرس مرئي', вНазвание: 'الحروف العربية، الدرس {n}: حرف {N}',
    синтез: 'الصوت في الفيديو مُركَّب آليًا.', кУроку: 'الدرس {n} من دورة «الحروف العربية»',
    махрадж: '',
  },
  tr: {
    раздел: 'Elif Ba', h1: 'Elif Ba',
    титул: 'Elif Ba: 28 harf ve video dersler | AI Ustaz',
    описание: 'Arap alfabesinin 28 harfi “Muallim Sani” sırasıyla: her harfin yazılışı, harekeler, örnek kelimeler ve video dersler. Ücretsiz, reklamsız.',
    видеоуроки: 'Video dersler', урок: '{n}. ders',
    бТитул: '{N} harfi ({z}) — Elif Ba | AI Ustaz', бH1: '{N} harfi — {z}',
    бОписание: '{N} harfi ({z}): tek başına, kelimenin başında, ortasında ve sonunda nasıl yazılır; harekeler ve örnek kelimeler{видео}. Ücretsiz, reklamsız.',
    сВидео: ', video ders', вНазвание: 'Elif Ba, {n}. ders: {N} harfi',
    синтез: 'Videoda sentezlenmiş ses kullanılmıştır.', кУроку: '“Elif Ba” kursunun {n}. dersi',
    махрадж: '',
  },
  id: {
    раздел: 'Hijaiyah', h1: 'Huruf Hijaiyah',
    титул: 'Huruf Hijaiyah: 28 huruf dan video pelajaran | AI Ustaz',
    описание: '28 huruf hijaiyah sesuai urutan “Muallim Sani”: cara menulis tiap huruf, harakat, contoh kata, dan video pelajaran. Gratis, tanpa iklan.',
    видеоуроки: 'Video pelajaran', урок: 'Pelajaran {n}',
    бТитул: 'Huruf {N} ({z}) — Huruf Hijaiyah | AI Ustaz', бH1: 'Huruf {N} — {z}',
    бОписание: 'Huruf {N} ({z}): cara menulis sendiri, di awal, tengah, dan akhir kata, dengan harakat dan contoh kata{видео}. Gratis, tanpa iklan.',
    сВидео: ', serta video pelajaran', вНазвание: 'Huruf Hijaiyah, pelajaran {n}: huruf {N}',
    синтез: 'Video ini memakai suara sintetis.', кУроку: 'Pelajaran {n} kursus “Huruf Hijaiyah”',
    махрадж: '',
  },
  ur: {
    раздел: 'حروف تہجی', h1: 'عربی حروفِ تہجی',
    титул: 'عربی حروفِ تہجی: 28 حروف اور ویڈیو اسباق | AI Ustaz',
    описание: 'عربی حروفِ تہجی کے 28 حروف «معلم ثانی» کی ترتیب سے: ہر حرف کیسے لکھا جاتا ہے، حرکات، الفاظ کی مثالیں اور ویڈیو اسباق۔ مفت، اشتہارات کے بغیر۔',
    видеоуроки: 'ویڈیو اسباق', урок: 'سبق {n}',
    бТитул: 'حرف {N} ({z}) — عربی حروفِ تہجی | AI Ustaz', бH1: 'حرف {N} — {z}',
    бОписание: 'حرف {N} ({z}): الگ، لفظ کے شروع، درمیان اور آخر میں کیسے لکھا جاتا ہے، حرکات اور الفاظ کی مثالیں{видео}۔ مفت، اشتہارات کے بغیر۔',
    сВидео: '، ویڈیو سبق', вНазвание: 'عربی حروفِ تہجی، سبق {n}: حرف {N}',
    синтез: 'ویڈیو میں مصنوعی (سنتھیسائزڈ) آواز ہے۔', кУроку: 'کورس «عربی حروفِ تہجی» کا سبق {n}',
    махрадж: '',
  },
  bn: {
    раздел: 'আরবি বর্ণমালা', h1: 'আরবি বর্ণমালা',
    титул: 'আরবি বর্ণমালা: 28টি হরফ ও ভিডিও পাঠ | AI Ustaz',
    описание: 'আরবি বর্ণমালার 28টি হরফ “মুআল্লিম সানি” ক্রমে: প্রতিটি হরফ কীভাবে লেখা হয়, হরকত, শব্দের উদাহরণ ও ভিডিও পাঠ। বিনামূল্যে, বিজ্ঞাপন ছাড়া।',
    видеоуроки: 'ভিডিও পাঠ', урок: 'পাঠ {n}',
    бТитул: 'হরফ {N} ({z}) — আরবি বর্ণমালা | AI Ustaz', бH1: 'হরফ {N} — {z}',
    бОписание: 'হরফ {N} ({z}): আলাদা, শব্দের শুরুতে, মাঝে ও শেষে কীভাবে লেখা হয়, হরকত ও শব্দের উদাহরণ{видео}। বিনামূল্যে, বিজ্ঞাপন ছাড়া।',
    сВидео: ', ভিডিও পাঠ', вНазвание: 'আরবি বর্ণমালা, পাঠ {n}: হরফ {N}',
    синтез: 'ভিডিওতে সংশ্লেষিত কণ্ঠ ব্যবহার করা হয়েছে।', кУроку: '“আরবি বর্ণমালা” কোর্সের পাঠ {n}',
    махрадж: '',
  },
};
export const ТЕКСТЫ_АЛФАВИТА = Т;

/** uploadDate VideoObject: дата выкладки (ГГГГ-ММ-ДД, content/alifba/video-dates.json) — полночь по Алматы (UTC+5). */
export function датаВидео(дата) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(дата)) throw new Error(`seo-alphabet: дата ролика «${дата}» — не ГГГГ-ММ-ДД`);
  return `${дата}T00:00:00+05:00`;
}

/** id буквы → махрадж: связь content/makharij.json буквы[id].махрадж (как alifba/scheme.tsx); у каждой буквы — своя. */
export function махраджиБукв(махраджи, буквы) {
  const связи = Array.isArray(махраджи.буквы) ? Object.fromEntries(махраджи.буквы.map((з) => [з.id, з])) : махраджи.буквы ?? {};
  const итог = new Map();
  for (const б of буквы) {
    const м = махраджи.махраджи.find((х) => х.id === связи[б.id]?.махрадж);
    if (!м) throw new Error(`seo-alphabet: у буквы ${б.id} нет махраджа в content/makharij.json → буквы`);
    итог.set(б.id, м);
  }
  return итог;
}

const заглавная = (с, я) => (с ? с[0].toLocaleUpperCase(ЛОКАЛЬ[я]) + с.slice(1) : с);
/** Заголовок ≤ 60 знаков (check-seo): длинный — без « | AI Ustaz»; всё равно длинный — ошибка сборки. */
function титулНе60(титул, где) {
  if ([...титул].length <= 60) return титул;
  const без = титул.replace(/ \| AI Ustaz$/, '');
  if ([...без].length > 60) throw new Error(`seo-alphabet: title ${[...без].length} знаков (${где}): «${без}»`);
  return без;
}
/** ISO 8601 длительность: 135 → PT2M15S. */
const длительностьISO = (с) => `PT${Math.floor(с / 60) ? `${Math.floor(с / 60)}M` : ''}${с % 60}S`;
const длительностьТекстом = (с) => `${Math.floor(с / 60)}:${String(с % 60).padStart(2, '0')}`;
/** Арабская учебная запись (буква, форма, слог, слово — не Коран): класс uc, check-seo не путает её с аятом. */
const уч = (т, доп = '') => `<span class="uc${доп}" lang="ar" dir="rtl">${экр(т)}</span>`;

export async function страницыАлфавита({ вид }) {
  const { буквыАлифбы, названиеБуквы, слогиБуквы, звукДляБуквы, ПОРЯДОК_АЛФАВИТА } = await import('../src/alifba/data.ts');
  const { проверитьВидео } = await import('../src/alifba/video.ts');
  const { проверитьСлова, раскраситьСлово } = await import('../src/alifba/words.ts');
  const { КОДЫ_ТАДЖВИДА, ПРАВИЛА_ТАДЖВИДА, ЦВЕТА_ТАДЖВИДА } = await import('../src/quran/tajweed.ts');
  const предупреждения = [];

  const всеБуквы = json(path.join(контент, 'letters.json'));
  const буквы = буквыАлифбы(всеБуквы);
  if (буквы.length !== 28) throw new Error('seo-alphabet: буквыАлифбы — не 28 букв (content/letters.json)');
  const поId = new Map(буквы.map((б) => [б.id, б]));
  const знаки = json(path.join(контент, 'harakat.json'));
  const видео = проверитьВидео(json(path.join(контент, 'alifba', 'videos.json')));
  const сырыеВидео = json(path.join(контент, 'alifba', 'videos.json'));
  for (const [id, языки] of Object.entries(сырыеВидео)) {
    if (id.startsWith('_')) continue;
    for (const я of Object.keys(языки)) if (!видео[id]?.[я]) throw new Error(`seo-alphabet: ролик ${id}/${я} не прошёл проверитьВидео (alifba/video.ts)`);
  }
  const даты = json(path.join(контент, 'alifba', 'video-dates.json'));
  const серии = json(path.join(контент, 'alifba', 'episodes.json')).серии;
  const серияБуквы = new Map();
  for (const с of серии) {
    if (!поId.has(с.буква)) throw new Error(`seo-alphabet: серия ${с.номер} — буквы ${с.буква} нет`);
    if (!серияБуквы.has(с.буква)) серияБуквы.set(с.буква, с.номер);
  }
  const слова = проверитьСлова(json(path.join(контент, 'alifba', 'words.json')));
  const махраджи = json(path.join(контент, 'makharij.json'));
  // Махрадж буквы — как в приложении (alifba/scheme.tsx СхемаЗвука): content/makharij.json → буквы[id].махрадж, а не
  // первый махрадж, в списке которого есть буква (و и ي есть и в «полости» — как буквы мадда, — но их махрадж — губы и
  // середина языка). Нет связи у буквы алфавита — ошибка сборки.
  const махраджБуквы = махраджиБукв(махраджи, буквы);

  const А = словарьИзTsx('src/screens/AlifbaScreen.tsx', 'СЛОВАРЬ');
  const Л = словарьИзTsx('src/components/quran/TajweedLegend.tsx', 'СЛОВАРЬ');
  const М = словарьИзTsx('src/screens/makharij/common.tsx', 'СЛОВАРЬ_МАХРАДЖЕЙ');
  for (const я of ЯЗЫКИ_SEO) if (!А[я]?.черновик || !А[я]?.кТренажёру) throw new Error(`seo-alphabet: нет строк AlifbaScreen для ${я}`);

  const имя = (б, я) => названиеБуквы(б, я);
  const путьБуквы = (я, б) => `${я}/alphabet/${б.id}`;
  const хабА = (я) => `${я}/alphabet/`;
  const хабТ = (я) => `${я}/tajweed/`;
  const хабМ = (я) => `${я}/tajweed/makharij/`;
  const путьМ = (я, м) => `${я}/tajweed/makharij/${м.id}`;
  const языкИмени = (я) => (['tr', 'id', 'bn'].includes(я) ? 'en' : ['ar', 'ur'].includes(я) ? 'ar' : ЯЗЫК_HTML[я]);
  /** Название буквы в тексте: на bn — латиницей (en, как в приложении) — с lang="en". */
  const имяHtml = (б, я) => (я === 'bn' ? `<span lang="en">${экр(имя(б, я))}</span>` : экр(имя(б, я)));
  const подставитьHtml = (шаблон, значения) => экр(шаблон).replace(/\{([^{}]+)\}/g, (_, к) => значения[к]);

  const страницы = [];
  const блоки = {};
  for (const я of ЯЗЫКИ_SEO) {
    const т = Т[я];
    const а = А[я];
    const хаб = хабА(я);
    const крошкиХаба = [{ имя: 'AI Ustaz', путь: `${я}/` }, { имя: т.раздел, путь: хаб }];
    const роликиЯзыка = буквы.filter((б) => видео[б.id]?.[я] && серияБуквы.has(б.id)).sort((x, y) => серияБуквы.get(x.id) - серияБуквы.get(y.id));

    for (const [i, б] of буквы.entries()) {
      const путь = путьБуквы(я, б);
      const N = имя(б, я);
      const серия = серияБуквы.get(б.id);
      const ролик = видео[б.id]?.[я] ?? null;
      const дата = даты[б.id]?.[я];
      if (ролик && !серия) предупреждения.push(`${путь}: ролик ${б.id}/${я} без серии в episodes.json — урок не подписан`);
      if (ролик && !дата) предупреждения.push(`${путь}: нет даты ролика в content/alifba/video-dates.json — без VideoObject`);
      if (ролик && !ролик.poster) предупреждения.push(`${путь}: у ролика нет постера — без VideoObject`);
      const приложение = ссылкаПриложения(я, `alifba/letter?n=${б.порядок}`, серия ? `alifba-s${String(серия).padStart(2, '0')}` : `alifba-${б.id}`);
      const задания = ссылкаПриложения(я, `alifba/train?n=${б.порядок}`, серия ? `alifba-s${String(серия).padStart(2, '0')}` : `alifba-${б.id}`);
      const з = { N: заглавная(N, я), z: б.знак };
      const титул = титулНе60(подставить(т.бТитул, з), путь);
      const описание = подставить(т.бОписание, { ...з, видео: ролик ? т.сВидео : '' });
      const ld = [];
      let блокВидео = '';
      if (ролик) {
        // Название буквы — как в H1 («Буква Зай»; bn — латиницей, как есть).
        const вНазвание = заглавная(подставить(т.вНазвание, { n: серия ?? '', N: я === 'bn' ? N : з.N }), я);
        блокВидео =
          `<section class="k vd"><h2>${экр(а.видео)}${серия ? ` · ${экр(подставить(т.урок, { n: серия }))}` : ''}</h2>` +
          `<video controls playsinline preload="none" width="720" height="1280"${ролик.poster ? ` poster="${экр(ролик.poster)}"` : ''} aria-label="${экр(вНазвание)}">` +
          // Сначала облегчённый 480p (страница открывается и с телефона), 720p — запасной и в VideoObject contentUrl.
          (ролик.src480 ? `<source src="${экр(ролик.src480)}" type="video/mp4">` : '') +
          `<source src="${экр(ролик.src)}" type="video/mp4"></video>` +
          `<p class="m">${ролик.длительность ? `${длительностьТекстом(ролик.длительность)} · ` : ''}${экр(т.синтез)}</p></section>`;
        if (дата && ролик.poster && серия)
          ld.push({
            '@context': 'https://schema.org',
            '@type': 'VideoObject',
            name: вНазвание,
            description: `${вНазвание}. ${т.синтез}`,
            thumbnailUrl: ДОМЕН + ролик.poster,
            uploadDate: датаВидео(дата),
            contentUrl: ДОМЕН + ролик.src,
            ...(ролик.длительность ? { duration: длительностьISO(ролик.длительность) } : {}),
            inLanguage: я,
            isFamilyFriendly: true,
            publisher: { '@type': 'Organization', name: 'AI Ustaz', url: `${ДОМЕН}/` },
          });
      }
      const формы =
        `<h2>${экр(а.формы)}</h2><ul class="fm">` +
        ['отдельная', 'начальная', 'срединная', 'конечная'].map((в) => `<li>${уч(б.формы?.[в] ?? б.знак, ' g')}<small>${экр(а[в])}</small></li>`).join('') +
        `</ul><p>${экр(а[б.соединяетсяСлева ? 'соединяется' : 'неСоединяется'])}</p>`;
      const подсказка = б.подсказка?.[я];
      const махрадж = махраджБуквы.get(б.id);
      const произношение =
        (подсказка ? `<h2>${экр(а.произношение)}</h2><p>${['ru', 'kk'].includes(я) ? экр(подсказка).replace(/[A-Za-z]+/g, (л) => `<span lang="en">${л}</span>`) : экр(подсказка)}</p>` : '') +
        (махрадж && ЯЗЫКИ_МАХРАДЖЕЙ.includes(я) ? `<p><a href="${адрес(путьМ(я, махрадж), вид)}">${экр(подставить(т.махрадж, { n: махрадж.номер, название: махрадж.название[я] }))}</a></p>` : '');
      const слоги = слогиБуквы(б, знаки);
      const огласовки =
        `<h2>${экр(а.огласовки)}</h2>` +
        (слоги.length
          ? `<ul class="sy">` +
            слоги.map(({ знак, запись }) => `<li>${уч(запись, ' g')}${знак.название?.[я] && знак.звук?.[я] ? `<small>${экр(подставить(а.огласовка, { название: знак.название[я], звук: звукДляБуквы(знак.звук[я], б, я) }))}</small>` : ''}</li>`).join('') +
            `</ul>`
          : `<p>${экр(а.алиф)}</p>`);
      const своиСлова = (слова[б.id] ?? []).slice(0, 3);
      const вСловах = своиСлова.length
        ? `<h2>${экр(а.вСловах)}</h2><ul class="sy">` +
          своиСлова.map((с) => `<li><span class="uc g" lang="ar" dir="rtl">${раскраситьСлово(с, б.знак).map((к) => (к.своя ? `<b>${экр(к.текст)}</b>` : экр(к.текст))).join('')}</span></li>`).join('') +
          `</ul>`
        : '';
      const ссылкиБукв = (список) => `<ul class="lt">${список.map((x) => `<li><a href="${адрес(путьБуквы(я, x), вид)}">${уч(x.знак)} ${имяHtml(x, я)}</a></li>`).join('')}</ul>`;
      const начертание = б.группаНачертания ? буквы.filter((x) => x.группаНачертания === б.группаНачертания && x.id !== б.id) : [];
      const звуки = (б.похожиеЗвуки ?? []).map((id) => поId.get(id)).filter(Boolean);
      const соседи =
        `<nav class="ps np">` +
        (i > 0 ? `<a rel="prev" href="${адрес(путьБуквы(я, буквы[i - 1]), вид)}">${экр(а.пред)} · ${имяHtml(буквы[i - 1], я)}</a>` : '<span></span>') +
        (i < 27 ? `<a rel="next" href="${адрес(путьБуквы(я, буквы[i + 1]), вид)}">${имяHtml(буквы[i + 1], я)} · ${экр(а.след)}</a>` : '') +
        `</nav>`;
      const тело =
        `<h1>${подставитьHtml(т.бH1, { N: я === 'bn' ? имяHtml(б, я) : экр(з.N), z: уч(б.знак) })}</h1>` +
        `<p class="m">${экр(подставить(а.позиция, { n: б.порядок, N: 28 }))} · ${экр(а.муаллим)}${серия ? ` · ${экр(подставить(т.кУроку, { n: серия }))}` : ''}</p>` +
        `<span class="pl">${экр(а.черновик)}</span>` +
        `<p class="big">${уч(б.знак)}</p>` +
        блокВидео +
        `<p class="np"><a class="btn" href="${экр(задания)}">${экр(а.кТренажёру)}</a></p>` +
        формы + произношение + огласовки + вСловах +
        (начертание.length ? `<h2>${экр(а.начертание)}</h2>${ссылкиБукв(начертание)}` : '') +
        (звуки.length ? `<h2>${экр(а.звуки)}</h2>${ссылкиБукв(звуки)}` : '') +
        соседи +
        `<p><a href="${адрес(хаб, вид)}">${экр(а.всеБуквы)}</a></p>`;
      страницы.push({
        путь,
        язык: я,
        группа: `alphabet/${б.id}`,
        раздел: 'alphabet',
        html: оболочка({
          язык: я, путь, вид, титул, описание,
          крошки: [...крошкиХаба, { имя: заглавная(N, я), путь }],
          тело, ld,
          альтернативы: ЯЗЫКИ_SEO.map((яз) => ({ язык: яз, путь: путьБуквы(яз, б) })),
          стиль: СТИЛЬ,
          приложение,
          медиа: !!ролик,
        }),
      });
    }

    // Хаб алфавита.
    const плитки = (список) => `<ul class="lt">${список.map((б) => `<li><a href="${адрес(путьБуквы(я, б), вид)}">${уч(б.знак)} ${имяHtml(б, я)}</a></li>`).join('')}</ul>`;
    const уроки = роликиЯзыка.length
      ? `<h2>${экр(т.видеоуроки)}</h2><ul class="lt">` +
        роликиЯзыка.map((б) => `<li><a href="${адрес(путьБуквы(я, б), вид)}">${экр(подставить(т.урок, { n: серияБуквы.get(б.id) }))}: ${уч(б.знак)} ${имяHtml(б, я)}</a></li>`).join('') +
        `</ul>`
      : '';
    const приложениеХаба = ссылкаПриложения(я, 'alifba', 'alifba');
    страницы.push({
      путь: хаб,
      язык: я,
      группа: 'alphabet',
      раздел: 'alphabet',
      html: оболочка({
        язык: я, путь: хаб, вид,
        титул: титулНе60(т.титул, хаб),
        описание: т.описание,
        крошки: крошкиХаба,
        тело:
          `<h1>${экр(т.h1)}</h1><p>${экр(а.вступление)}</p><span class="pl">${экр(а.черновик)}</span>` +
          `<p class="np"><a class="btn" href="${экр(приложениеХаба)}">${экр(а.тренажёр)}</a></p>` +
          уроки +
          `<h2>${экр(а.порядок)} · ${экр(а.муаллим)}</h2>${плитки(буквы)}` +
          `<h2>${экр(а.алфавит)}</h2>${плитки(ПОРЯДОК_АЛФАВИТА.map((id) => поId.get(id)).filter(Boolean))}`,
        альтернативы: ЯЗЫКИ_SEO.map((яз) => ({ язык: яз, путь: хабА(яз) })),
        стиль: СТИЛЬ,
        приложение: приложениеХаба,
      }),
    });
    блоки[я] = [{ хаб, заголовок: т.h1, html: плитки(буквы) }];

    // Таджвид (языки правил) и махраджи (языки описаний).
    if (ЯЗЫКИ_ТАДЖВИДА.includes(я)) {
      const л = Л[я];
      const путьТ = хабТ(я);
      const крошкиТ = [{ имя: 'AI Ustaz', путь: `${я}/` }, { имя: т.раздТ, путь: путьТ }];
      const правила =
        `<ul class="tj">` +
        КОДЫ_ТАДЖВИДА.map((к) => {
          const п = ПРАВИЛА_ТАДЖВИДА[к];
          const уроки = п.уроки.map((н) => подставить(л.урок, { н })).join(', ');
          return `<li><i class="c c-${к}" aria-hidden="true"></i><span class="tjr">${экр(п[я].replace(/[⁨⁩]/g, ''))}<small>${экр(уроки)}</small></span></li>`;
        }).join('') +
        `</ul>`;
      const цветаДень = ЦВЕТА_ТАДЖВИДА.традиционные.день;
      const цветаНочь = ЦВЕТА_ТАДЖВИДА.традиционные.ночь;
      const стильЦветов =
        КОДЫ_ТАДЖВИДА.map((к) => `.c-${к}{background:${цветаДень[к]}}`).join('') +
        `@media (prefers-color-scheme:dark){${КОДЫ_ТАДЖВИДА.map((к) => `.c-${к}{background:${цветаНочь[к]}}`).join('')}}`;
      const ссылкаМ = ЯЗЫКИ_МАХРАДЖЕЙ.includes(я) ? `<h2><a href="${адрес(хабМ(я), вид)}">${экр(т.мСсылка)}</a></h2>` : '';
      const приложениеТ = ссылкаПриложения(я, 'quran', 'tajweed');
      страницы.push({
        путь: путьТ,
        язык: я,
        группа: 'tajweed',
        раздел: 'tajweed',
        html: оболочка({
          язык: я, путь: путьТ, вид,
          титул: титулНе60(т.тТитул, путьТ),
          описание: т.тОписание,
          крошки: крошкиТ,
          тело:
            `<h1>${экр(т.тH1)}</h1><p>${экр(т.тВступление)}</p><span class="pl">${экр(л.черновик)}</span>` +
            `<h2>${экр(л.легенда)}</h2>${правила}<p class="m">${экр(л.линия)}</p>` +
            `<p class="np"><a class="btn" href="${экр(приложениеТ)}">${экр(ТЕКСТЫ[я].открыть)}</a></p>` +
            ссылкаМ,
          альтернативы: ЯЗЫКИ_ТАДЖВИДА.map((яз) => ({ язык: яз, путь: хабТ(яз) })),
          стиль: СТИЛЬ + стильЦветов,
          приложение: приложениеТ,
        }),
      });
      блоки[я].push({
        хаб: путьТ,
        заголовок: т.тH1,
        html: `<p>${экр(т.тОписание)}</p>` + (ЯЗЫКИ_МАХРАДЖЕЙ.includes(я) ? `<p><a href="${адрес(хабМ(я), вид)}">${экр(т.мСсылка)}</a></p>` : ''),
      });

      if (ЯЗЫКИ_МАХРАДЖЕЙ.includes(я)) {
        const м = М[я];
        const крошкиМ = [...крошкиТ, { имя: т.мРаздел, путь: хабМ(я) }];
        const буквыМ = (мх) => (мх.буквы ?? []).map((id) => поId.get(id)).filter(Boolean);
        const плиткиМ = (мх) => `<ul class="lt">${буквыМ(мх).map((б) => `<li><a href="${адрес(путьБуквы(я, б), вид)}">${уч(б.знак)} ${имяHtml(б, я)}</a></li>`).join('')}</ul>`;
        const приложениеМ = ссылкаПриложения(я, 'makharij', 'makharij');
        for (const [k, мх] of махраджи.махраджи.entries()) {
          const путьП = путьМ(я, мх);
          const область = махраджи.области.find((о) => о.id === мх.область);
          const название = мх.название[я];
          const описаниеП = мх.описание[я];
          if (!название || !описаниеП) throw new Error(`seo-alphabet: махрадж ${мх.id} без текста ${я}`);
          const соседиМ =
            `<nav class="ps np">` +
            (k > 0 ? `<a rel="prev" href="${адрес(путьМ(я, махраджи.махраджи[k - 1]), вид)}">№ ${махраджи.махраджи[k - 1].номер} · ${экр(махраджи.махраджи[k - 1].название[я])}</a>` : '<span></span>') +
            (k < махраджи.махраджи.length - 1 ? `<a rel="next" href="${адрес(путьМ(я, махраджи.махраджи[k + 1]), вид)}">№ ${махраджи.махраджи[k + 1].номер} · ${экр(махраджи.махраджи[k + 1].название[я])}</a>` : '') +
            `</nav>`;
          страницы.push({
            путь: путьП,
            язык: я,
            группа: `makharij/${мх.id}`,
            раздел: 'tajweed',
            html: оболочка({
              язык: я, путь: путьП, вид,
              титул: титулНе60(подставить(т.мПТитул, { n: мх.номер, название }), путьП),
              описание: `${краткое(описаниеП, 146)} — AI Ustaz`,
              крошки: [...крошкиМ, { имя: `№ ${мх.номер}`, путь: путьП }],
              тело:
                `<h1>${экр(подставить(т.мПH1, { n: мх.номер, название }))}</h1>` +
                `<p class="ni">${уч(мх.арабский.название)}</p>` +
                (область ? `<p class="m">${экр(т.область)}: ${экр(область.название[я])}</p>` : '') +
                `<span class="pl">${экр(м.черновик)}</span>` +
                `<p>${экр(описаниеП)}</p>` +
                (мх.условие?.[я] ? `<p>${экр(мх.условие[я])}</p>` : '') +
                (буквыМ(мх).length ? `<h2>${экр(т.буквы)}</h2>${плиткиМ(мх)}` : '') +
                `<p class="np"><a class="btn" href="${экр(приложениеМ)}">${экр(Т[я].мСсылка)}</a></p>` +
                соседиМ +
                `<p><a href="${адрес(хабМ(я), вид)}">${экр(т.мВсе)}</a></p>`,
              альтернативы: ЯЗЫКИ_МАХРАДЖЕЙ.map((яз) => ({ язык: яз, путь: путьМ(яз, мх) })),
              стиль: СТИЛЬ,
              приложение: приложениеМ,
            }),
          });
        }
        const списокМ = махраджи.области
          .map((о) => `<h2>${экр(о.название[я])} ${уч(о.арабский)}</h2><ol class="mk">` +
            о.махраджи.map((id) => махраджи.махраджи.find((мх) => мх.id === id)).filter(Boolean)
              .map((мх) => `<li value="${мх.номер}"><a href="${адрес(путьМ(я, мх), вид)}">${экр(мх.название[я])}</a> ${буквыМ(мх).map((б) => уч(б.знак)).join(' ')}</li>`).join('') +
            `</ol>`)
          .join('');
        страницы.push({
          путь: хабМ(я),
          язык: я,
          группа: 'makharij',
          раздел: 'tajweed',
          html: оболочка({
            язык: я, путь: хабМ(я), вид,
            титул: титулНе60(т.мТитул, хабМ(я)),
            описание: т.мОписание,
            крошки: крошкиМ,
            тело:
              `<h1>${экр(т.мH1)}</h1><p>${экр(махраджи.чтение[я])}</p><span class="pl">${экр(м.черновик)}</span>` +
              `<p class="np"><a class="btn" href="${экр(приложениеМ)}">${экр(т.мСсылка)}</a></p>` + списокМ,
            альтернативы: ЯЗЫКИ_МАХРАДЖЕЙ.map((яз) => ({ язык: яз, путь: хабМ(яз) })),
            стиль: СТИЛЬ,
            приложение: приложениеМ,
          }),
        });
      }
    }
  }
  return { страницы, блокХаба: (я) => блоки[я] ?? [], предупреждения };
}

/** Описание ≤ предел знаков: до конца предложения, иначе — по слову с «…». */
function краткое(текст, предел) {
  if ([...текст].length <= предел) return текст;
  const до = [...текст].slice(0, предел).join('');
  const точка = до.lastIndexOf('. ');
  if (точка > предел / 2) return до.slice(0, точка + 1);
  return до.slice(0, до.lastIndexOf(' ')).replace(/[,;:—-]$/, '') + '…';
}

const СТИЛЬ = `.uc{font-family:"Noto Naskh Arabic","Amiri","Geeza Pro","Segoe UI","Noto Sans Arabic",serif}
.g{font-size:2.2rem;line-height:1.6}.big{text-align:center;margin:8px 0}.big .uc{font-size:5rem;line-height:1.4}
h1 .uc{font-size:1.1em}
ul.fm,ul.sy{list-style:none;padding:0;margin:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(76px,1fr));gap:8px}
ul.fm li,ul.sy li{background:var(--п);border:1px solid var(--г);border-radius:12px;padding:6px;text-align:center;display:flex;flex-direction:column;align-items:center}
ul.fm small,ul.sy small{font-size:.8rem;color:var(--т2)}ul.sy b{color:var(--а)}
ul.lt{list-style:none;padding:0;margin:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:6px 12px}
ul.lt a{text-decoration:none}ul.lt .uc{font-size:1.5rem}
.vd video{display:block;width:100%;max-width:360px;height:auto;aspect-ratio:9/16;margin:0 auto;border-radius:12px;background:#000}
.ps{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin:18px 0}
ul.tj{list-style:none;padding:0;margin:0}ul.tj li{display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-bottom:1px solid var(--г)}
ul.tj .c{flex:none;width:18px;height:18px;border-radius:50%;margin-top:4px}ul.tj small{display:block;color:var(--т2);font-size:.85rem}
.ni{font-size:1.4rem;margin:0;color:var(--т2)}ol.mk li{margin:4px 0}ol.mk .uc{font-size:1.3rem}`;
